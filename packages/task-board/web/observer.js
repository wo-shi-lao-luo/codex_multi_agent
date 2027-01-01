/**
 * Render the current session's authorized task snapshot and activity over local HTTP.
 * The view can refresh data and preview supplied text. Task state changes happen elsewhere.
 */
'use strict';

const dom = Object.fromEntries([
  'session-label', 'connection', 'sync-time', 'retry', 'task-title', 'task-summary',
  'task-notice', 'task-list', 'activity-notice', 'activity-list', 'preview',
  'preview-title', 'preview-content',
].map(id => [id, document.getElementById(id)]));

const statusNames = new Map([
  ['running', '进行中'],
  ['dispatched', '已派工，待领取'],
  ['queued', '待派工'],
  ['planned', '待批准'],
  ['blocked', '受阻'],
  ['releasing', '等待释放'],
  ['verify', '待核验'],
  ['manual', '待人工确认'],
  ['unknown', '状态未知'],
  ['done', '已完成'],
]);
const statusOrder = new Map([...statusNames.keys()].map((status, order) => [status, order]));

const roleNames = new Map([
  ['lead', '主 Agent'],
  ['main', '主 Agent'],
  ['agent', '子 Agent'],
  ['subagent', '子 Agent'],
  ['unknown', '未知 Agent'],
  ['team-architect', '架构师'],
  ['team-ai-architect', 'AI 架构师'],
  ['team-frontend-engineer', '前端工程师'],
  ['team-backend-engineer', '后端工程师'], ['team-fullstack-engineer', '全栈工程师'],
  ['team-ai-engineer', 'AI 工程师'],
  ['team-database-specialist', '数据库工程师'],
  ['team-data-scientist', '数据科学家'],
  ['team-designer', '界面设计'],
  ['team-explorer', '代码探索'],
  ['team-tester', '测试工程师'],
  ['team-ai-tester', 'AI 测试'],
  ['team-reviewer', '代码审查'],
  ['team-delivery-checker', '交付检查'],
  ['team-docs-maintainer', '文档维护'],
  ['team-code-maintainer', '代码整理'],
  ['team-researcher', '资料研究'],
  ['team-ai-simulation-actor-basic', '模拟 Agent'],
  ['team-ai-simulation-actor-advanced', '模拟 Agent'],
]);
const suppliedRoleNames = new Set(roleNames.values());

const eventNames = new Map([
  ['SessionStart', '会话开始'],
  ['UserPromptSubmit', '收到本轮输入'],
  ['PreToolUse', '开始调用工具'],
  ['PostToolUse', '工具调用返回'],
  ['PostToolUseFailure', '工具调用返回错误'],
  ['SubagentStart', '开始运行'],
  ['SubagentStop', '停止运行'],
  ['Stop', '本轮结束'],
  ['Interrupt', '本轮中断'],
  ['SessionEnd', '会话结束'],
]);

const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'short',
  timeStyle: 'short',
});
const clockFormat = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const pollIntervalMs = 2_000;
const requestTimeoutMs = 6_000;

const view = {
  snapshot: null,
  snapshotFailed: false,
  request: null,
  refreshAgain: false,
  pollTimer: null,
  stream: null,
  streamOpen: false,
  closed: false,
  cards: new Map(),
  activitySignature: null,
  preview: null,
};

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function displayText(value) {
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string').join('\n');
  return typeof value === 'string' ? value.trim() : '';
}

function timeValue(value) {
  return Number.isFinite(Date.parse(value)) ? new Date(value) : null;
}

function roleLabel(value) {
  if (suppliedRoleNames.has(value)) return value;
  return typeof value === 'string' ? roleNames.get(value.toLowerCase()) : undefined;
}

function showText(node, value) {
  node.hidden = !value;
  if (node.textContent !== value) node.textContent = value;
}

function setConnection(state, label) {
  dom.connection.dataset.state = state;
  if (dom.connection.textContent !== label) dom.connection.textContent = label;
}

function renderConnection() {
  const timestamp = timeValue(view.snapshot?.updatedAt);
  showText(dom['sync-time'], timestamp ? `数据更新 ${timeFormat.format(timestamp)}` : '');
  dom.retry.hidden = !view.snapshotFailed;
  if (view.snapshotFailed) {
    const label = view.snapshot ? '连接中断 · 显示上次结果' : '暂时无法读取';
    setConnection(view.snapshot ? 'stale' : 'unavailable', label);
  } else if (view.snapshot) {
    setConnection(view.streamOpen ? 'live' : 'polling', view.streamOpen ? '实时更新' : '定时刷新');
  } else {
    setConnection('loading', '正在连接');
  }
}

function addField(list, label, value) {
  list.append(element('dt', '', label), element('dd', '', value));
}

/** Keep the concrete instructions visible so reviewers can work directly from the card. */
function manualInstructions(task) {
  const panel = element('section', 'manual');
  const fields = element('dl', 'fields');
  const instructions = task.manual ?? {};
  const entries = [
    ['起点', instructions.start],
    ['操作', instructions.action],
    ['预期结果', instructions.expected],
    ['尚未核验', instructions.pending],
  ];
  for (const [label, value] of entries) addField(fields, label, displayText(value) || '未提供');
  panel.append(element('h4', '', '人工核验'), fields);
  return panel;
}

function authorizedRefs(task) {
  if (!Array.isArray(task.refs)) return [];
  return task.refs.filter(ref => ref && typeof ref.label === 'string');
}

function hasPreview(ref) {
  return typeof ref?.preview === 'string' && ref.preview.trim().length > 0;
}

/** References contain pre-authorized text. The browser never resolves or reads a file path. */
function taskReferences(task) {
  const section = element('section', 'references');
  const list = element('ul', 'reference-list');
  for (const [index, ref] of authorizedRefs(task).entries()) {
    const row = element('li');
    const label = displayText(ref.label) || '引用';
    if (hasPreview(ref)) {
      const button = element('button', 'button reference', label);
      button.type = 'button';
      button.dataset.control = `ref-${index}`;
      button.addEventListener('click', () => openPreview(task.id, ref.label));
      row.append(button);
    } else {
      row.append(element('p', 'reference-unavailable', `${label} · 未提供预览`));
    }
    list.append(row);
  }
  section.append(element('h4', '', '引用与证据'), list);
  return section;
}

function createTaskCard(task) {
  const item = element('li', 'task');
  const header = element('div', 'task-header');
  const title = displayText(task.title) || '任务名称未记录';
  const status = element('span', 'task-status', statusNames.get(task.status) ?? '状态未知');
  status.dataset.status = task.status ?? 'unknown';
  header.append(element('h3', '', title), status);
  item.append(header);

  const role = roleLabel(task.role);
  const updatedAt = timeValue(task.updatedAt);
  if (role) item.append(element('p', 'task-role secondary', role));
  if (updatedAt) {
    const time = element('time', 'task-updated secondary', timeFormat.format(updatedAt));
    time.dateTime = task.updatedAt;
    item.append(time);
  }

  const progress = displayText(task.progress);
  if (progress) item.append(element('p', 'task-progress', progress));
  const next = displayText(task.next);
  if (next || task.status === 'blocked' || task.status === 'manual') {
    const fields = element('dl', 'fields task-next');
    addField(fields, '下一步', next || '未提供');
    item.append(fields);
  }
  if (task.manual || task.status === 'manual') item.append(manualInstructions(task));
  if (authorizedRefs(task).length) item.append(taskReferences(task));

  const details = element('details', 'diagnostics');
  const disclosure = element('summary', '', '诊断信息');
  disclosure.dataset.control = 'diagnostics';
  const code = element('code', 'task-code', String(task.id));
  const detailText = element('p', '', '任务 ID ');
  detailText.append(code);
  details.append(disclosure, detailText);
  item.append(details);

  return item;
}

function sortTasks(tasks) {
  return tasks
    .filter(task => task && ['string', 'number'].includes(typeof task.id))
    .sort((left, right) => {
      const order = (statusOrder.get(left.status) ?? statusOrder.get('unknown')) -
        (statusOrder.get(right.status) ?? statusOrder.get('unknown'));
      return order || (Date.parse(right.updatedAt) || 0) - (Date.parse(left.updatedAt) || 0);
    });
}

/**
 * Reconcile each task independently. Unchanged cards keep their DOM while the view is live.
 * If a card changes or moves, preserve its disclosure state and sensible keyboard focus.
 */
function renderTasks(tasks) {
  const sorted = sortTasks(tasks);
  const focused = document.activeElement;
  const priorFocus = [...view.cards].find(([, card]) => card.item.contains(focused));
  const nextCards = new Map();
  const list = dom['task-list'];

  for (const task of sorted) {
    if (nextCards.has(task.id)) continue;
    const signature = JSON.stringify(task);
    const previous = view.cards.get(task.id);
    const item = previous?.signature === signature ? previous.item : createTaskCard(task);
    if (previous && item !== previous.item) {
      item.querySelector('details').open = previous.item.querySelector('details').open;
      previous.item.replaceWith(item);
    }
    nextCards.set(task.id, { signature, item });
  }
  for (const [id, card] of view.cards) {
    if (!nextCards.has(id)) card.item.remove();
  }

  let cursor = list.firstElementChild;
  for (const { item } of nextCards.values()) {
    if (item !== cursor) list.insertBefore(item, cursor);
    cursor = item.nextElementSibling;
  }
  view.cards = nextCards;

  list.hidden = nextCards.size === 0;
  showText(dom['task-notice'], nextCards.size ? '' : '当前会话还没有任务记录。');
  showText(dom['task-summary'], nextCards.size ? `${nextCards.size} 项任务` : '');
  if (priorFocus && document.activeElement !== focused) {
    const item = view.cards.get(priorFocus[0])?.item;
    const control = [...(item?.querySelectorAll('[data-control]') ?? [])].find(
      node => node.dataset.control === focused.dataset.control,
    );
    (control ?? dom['task-title']).focus({ preventScroll: true });
  }
}

function newestObservation(left, right) {
  return (Date.parse(right.at) || 0) - (Date.parse(left.at) || 0);
}

/**
 * A child stop takes priority within the same known turn, even when its start arrives late.
 * Incomplete identities remain individual observations rather than inferred matches.
 */
function selectActivity(activity) {
  const sorted = activity.filter(entry => entry && eventNames.has(entry.event))
    .sort(newestObservation);
  const observations = [];
  const childLifecycles = new Map();
  for (const entry of sorted) {
    const childLifecycle = entry.event === 'SubagentStart' || entry.event === 'SubagentStop';
    if (!childLifecycle || !entry.turnKey || !entry.agentKey) {
      observations.push(entry);
      continue;
    }
    const key = JSON.stringify([entry.turnKey, entry.agentKey]);
    const previous = childLifecycles.get(key);
    if (!previous || (entry.event === 'SubagentStop' && previous.event === 'SubagentStart')) {
      childLifecycles.set(key, entry);
    }
  }
  return observations.concat([...childLifecycles.values()]).sort(newestObservation);
}

/** Present recent lifecycle signals and the latest tool signal without claiming a result. */
function renderActivity(snapshot) {
  const activity = snapshot.hooks ? selectActivity(snapshot.activity) : [];
  const latestTool = activity.find(entry => entry.event.includes('ToolUse'));
  const visible = activity.filter(entry => !entry.event.includes('ToolUse') || entry === latestTool)
    .slice(0, 10);
  const signature = JSON.stringify(visible);

  if (signature !== view.activitySignature) {
    const rows = visible.map(entry => {
      const childLifecycle = entry.event === 'SubagentStart' || entry.event === 'SubagentStop';
      const role = roleLabel(entry.role) ?? (childLifecycle ? '子 Agent' : '未知 Agent');
      const row = element('li', 'activity-row');
      const text = element('p');
      text.append(element('span', 'activity-actor', role), ` · ${eventNames.get(entry.event)}`);
      const when = timeValue(entry.at);
      const timestamp = element('time', 'activity-time', when ? clockFormat.format(when) : '');
      if (when) timestamp.dateTime = entry.at;
      row.append(text, timestamp);
      if (entry === latestTool) {
        const tool = displayText(entry.tool);
        const result = entry.event === 'PostToolUseFailure' ? '工具报告错误' : '任务结果未知';
        row.append(element('p', 'activity-tool', tool ? `${tool} · ${result}` : result));
      }
      return row;
    });
    dom['activity-list'].replaceChildren(...rows);
    view.activitySignature = signature;
  }

  let notice = '尚未收到 Agent 活动。';
  if (!snapshot.hooks) notice = '未接入实时 Agent 活动。';
  if (visible.length) notice = '最近观察到的活动';
  showText(dom['activity-notice'], notice);
  dom['activity-list'].hidden = visible.length === 0;
}

function currentReference(taskId, label) {
  const task = view.snapshot?.tasks.find(item => item?.id === taskId);
  return task && authorizedRefs(task).find(ref => ref.label === label);
}

function syncPreview() {
  if (!view.preview) return;
  const { taskId, label } = view.preview;
  const ref = currentReference(taskId, label);
  if (!hasPreview(ref)) {
    dom.preview.close();
    return;
  }
  if (dom['preview-content'].textContent !== ref.preview) {
    dom['preview-content'].textContent = ref.preview;
  }
}

function openPreview(taskId, label) {
  const ref = currentReference(taskId, label);
  if (!hasPreview(ref)) return;
  view.preview = { taskId, label };
  dom['preview-title'].textContent = displayText(label) || '引用预览';
  dom['preview-content'].scrollTop = 0;
  dom.preview.showModal();
  syncPreview();
}

dom.preview.addEventListener('close', () => {
  const selection = view.preview;
  view.preview = null;
  dom['preview-content'].textContent = '';
  if (!selection) return;
  const { taskId, label } = selection;
  const card = view.cards.get(taskId);
  const task = view.snapshot?.tasks.find(item => item?.id === taskId);
  const index = task ? authorizedRefs(task).findIndex(ref => ref.label === label) : -1;
  const button = card?.item.querySelector(`[data-control="ref-${index}"]`);
  (button ?? dom['task-title']).focus({ preventScroll: true });
});

function renderSnapshot(snapshot) {
  const labels = [snapshot.projectName, snapshot.sessionName].map(displayText).filter(Boolean);
  showText(dom['session-label'], labels.join(' / '));
  renderTasks(snapshot.tasks);
  renderActivity(snapshot);
  syncPreview();
}

/** While the event stream is unavailable, poll without accumulating overlapping requests. */
function updatePolling() {
  const needed = !view.closed && (!view.streamOpen || view.snapshotFailed);
  if (needed && view.pollTimer === null) {
    view.pollTimer = setInterval(() => void refreshSnapshot(), pollIntervalMs);
  }
  if (!needed && view.pollTimer !== null) {
    clearInterval(view.pollTimer);
    view.pollTimer = null;
  }
}

async function loadSnapshot() {
  try {
    const response = await fetch('./snapshot', {
      cache: 'no-store',
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    if (view.closed) return;
    if ([401, 403, 404, 410].includes(response.status)) {
      // An unavailable view capability must not leave a previously authorized preview open.
      view.snapshot = null;
      showText(dom['session-label'], '');
      renderTasks([]);
      renderActivity({ hooks: false, activity: [] });
      syncPreview();
    }
    if (!response.ok) throw new Error('Snapshot unavailable.');
    const snapshot = await response.json();
    if (!snapshot || !Array.isArray(snapshot.tasks) || !Array.isArray(snapshot.activity)) {
      throw new Error('Invalid snapshot.');
    }
    if (view.closed) return;
    view.snapshot = snapshot;
    view.snapshotFailed = false;
    renderSnapshot(snapshot);
  } catch {
    if (view.closed) return;
    view.snapshotFailed = true;
    if (!view.snapshot) {
      showText(dom['task-notice'], '本会话的任务暂时无法读取。');
      showText(dom['activity-notice'], '暂时无法读取活动数据。');
    }
  } finally {
    renderConnection();
    updatePolling();
  }
}

/**
 * Read one snapshot at a time. A stream update arriving during the read gets a follow-up,
 * because the in-flight read may have captured the preceding revision.
 */
async function refreshSnapshot(followUp = false) {
  if (view.closed) return;
  if (view.request) {
    view.refreshAgain ||= followUp;
    return view.request;
  }
  view.request = loadSnapshot();
  try {
    await view.request;
  } finally {
    view.request = null;
  }
  if (view.refreshAgain) {
    view.refreshAgain = false;
    await refreshSnapshot();
  }
}

function connect() {
  if (view.closed) return;
  updatePolling();
  void refreshSnapshot();
  if (typeof EventSource !== 'function') return;
  view.stream = new EventSource('./events');
  view.stream.addEventListener('open', () => {
    view.streamOpen = true;
    renderConnection();
    updatePolling();
    void refreshSnapshot(true);
  });
  view.stream.addEventListener('change', () => void refreshSnapshot(true));
  view.stream.addEventListener('error', () => {
    view.streamOpen = false;
    renderConnection();
    updatePolling();
  });
}

// A browser can leave an established event stream open when its network goes offline.
// Recheck the actual loopback route instead of inferring reachability from navigator.onLine.
window.addEventListener('offline', () => void refreshSnapshot(true));
window.addEventListener('online', () => void refreshSnapshot(true));

dom.retry.addEventListener('click', async () => {
  dom.retry.disabled = true;
  try {
    await refreshSnapshot(true);
  } finally {
    dom.retry.disabled = false;
    if (dom.retry.hidden && document.activeElement === document.body) dom['task-title'].focus();
  }
});
window.addEventListener('pagehide', () => {
  view.closed = true;
  view.stream?.close();
  view.stream = null;
  view.streamOpen = false;
  updatePolling();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  view.closed = false;
  connect();
});

connect();
