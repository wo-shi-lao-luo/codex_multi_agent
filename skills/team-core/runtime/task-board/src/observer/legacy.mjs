/** Read one exact v1 binding. Never scan other projects, adopt old cards or issue credentials. */
import fs from 'node:fs';
import path from 'node:path';
import { sessionLocation } from '../domain/session.mjs';
import { inFlight } from '../domain/dispatch-state.mjs';
import { openBoard } from '../storage/index.mjs';
import { inspectPath } from '../storage/paths.mjs';
import { dashboardTasks } from '../server/dashboard-card-projection.mjs';

// Only explicit phases receive a label. A worker's role or an idle interval cannot establish activity.
const phases = new Map([
  ['design', '设计'], ['implementation', '开发'], ['test-authoring', '编写测试'],
  ['self-test', '开发自测'], ['integration-smoke', '集成冒烟'], ['user-trial', '用户体验走查'],
  ['impact-test', '影响回归'], ['rework', '返修'], ['handoff', '交接'],
  ['waiting-resource', '等待资源'], ['waiting-human', '等待人工'], ['waiting-tool', '等待工具'],
  ['testing', '执行测试'], ['verification', '验证'], ['review', '审查'],
  ['integration', '集成'], ['waiting', '等待'], ['retest', '复测'],
]);

function reportedProgress(card) {
  const phase = phases.get(card.phase);
  if (!phase) return card.progress;
  return card.progress ? phase + ' · ' + card.progress : phase;
}

// Display only Board facts. Do not turn a grant, an invitation or a capacity estimate into progress.
function queueStatus(card) {
  if (card.cleanupPending || card.dispatchState === 'releasing') return 'releasing';
  if (card.state === 'submitted' || card.state === 'blocked') return 'blocked';
  if (card.state === 'planned') return 'planned';
  if (card.state === 'running') return 'running';
  if (card.state === 'open') return card.dispatchState ?? 'queued';
  return 'unknown';
}

const dispatchReasons = new Map([
  ['SCOPE_CONFLICT', '文件或运行资源仍被占用'],
  ['DISPATCH_CONFLICT', '其他派工正在占用相同范围'],
  ['UNKNOWN_DISPATCH', '等待核对派工结果'],
  ['PENDING_DISPATCH', '任务已结束，派工仍待核对'],
  ['DEPENDENCY_BLOCKED', '等待上游结果'],
]);

function projectCard(card) {
  const step = card.humanStep?.state === 'pending' ? card.humanStep : null;
  const approval = card.manualConfirmation?.state === 'ready' ? card.manualConfirmation : null;
  const guide = (step ?? approval)?.guide;
  // Submission retains the writer's allocation until explicit release. A valid current freeze
  // is ready to be checked even while cleanup is pending. An invalidated one is never ready.
  const frozen = card.state === 'submitted' && card.details.submissions.some(row => row.kind === 'current');
  const status = step || approval ? 'manual'
    : card.needsReconcile ? 'blocked'
    : frozen ? 'verify'
    : queueStatus(card);
  const reason = dispatchReasons.get(card.dispatchReason);
  return {
    id: card.id, title: card.title, role: card.responsibility.person?.role ?? '',
    authority: 'board', phaseReported: phases.has(card.phase),
    status, progress: reason || reportedProgress(card),
    next: card.dispatchReason === 'PENDING_DISPATCH' ? '核对原派工是否启动，确认停止后再撤回' :
      status === 'releasing' ? '确认写入和进程已停止后释放资源' : card.nextCheckpoint,
    updatedAt: card.lastReportAt || card.updatedAt,
    ...((step || approval) && { manual: {
      start: guide?.setup,
      action: guide?.steps.map(item => item.action).join('\n') ?? step?.instruction,
      expected: guide?.steps.map(item => item.expected).join('\n') ?? step?.expected,
      pending: step?.resultPrompt ?? '请在原验收入口确认，观察台不会提交结果。',
    } }),
    // Only reference labels cross over. The observer never serves arbitrary files from disk.
    refs: [...card.details.sourceRefs, ...card.details.acceptanceRefs].map(label => ({ label })),
  };
}

export function legacySource(input) {
  const { projectRoot, sessionId: mainSessionId, hostId, projectId } = input;
  const base = inspectPath(path.join(projectRoot, '_work/task-board/sessions/v1'));
  if (!hostId || !projectId) {
    if (input.existing || input.coordinated || fs.existsSync(base)) throw new Error('Missing binding');
    return null;
  }
  const binding = sessionLocation({ mainSessionId, hostId, projectId });
  const waiting = { revision: 'unbound', tasks: [], ids: new Set() };
  let previous;
  return () => {
    // The first view can precede the first claim. Only watch this exact session path.
    const file = inspectPath(path.join(projectRoot, binding.boardPath, 'board.sqlite'));
    if (!fs.existsSync(file)) {
      if (previous || input.existing) throw new Error('Retained board unavailable');
      return waiting;
    }
    const board = openBoard({ projectRoot, ...binding, readOnly: true });
    try {
      const { generation, boardRevision, eventSeq } = board.read(tx => tx.board);
      const revision = [generation, boardRevision, eventSeq].join(':');
      if (revision !== previous?.revision) {
        const snapshot = board.snapshot();
        const tasks = dashboardTasks(snapshot)
          .filter(card => card.cleanupPending || card.dispatchState === 'releasing' ||
            !['closed', 'canceled'].includes(card.state))
          .map(projectCard);
        // Closed, archived, and canceled IDs still belong to v1. Never resurrect a shadow card.
        const hasHolds = snapshot.reservations.some(row => row.active) ||
          snapshot.assignments.some(row => row.active) || (snapshot.board.dispatchAttempts ?? []).some(inFlight);
        previous = { revision, tasks, hasHolds, ids: new Set(snapshot.tasks.map(task => task.id)) };
      }
      return previous;
    } finally {
      board.close();
    }
  };
}
