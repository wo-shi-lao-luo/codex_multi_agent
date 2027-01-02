/** Coordinate presentation only. No worker grant, ownership change or acceptance is possible here. */
import fs from 'node:fs';
import path from 'node:path';
import { inspectPath } from '../storage/paths.mjs';
import { readConfig } from './config.mjs';
import { resolveBoardPolicy } from './policy.mjs';
import { createView } from './view.mjs';
import { openStore } from './store.mjs';
import { legacySource } from './legacy.mjs';

function identity(input) {
  if (!path.isAbsolute(input.projectRoot) || !/^[a-z0-9_.:-]{1,200}$/i.test(input.sessionId ?? '')) {
    throw new Error('Missing identity');
  }
  const projectRoot = fs.realpathSync(inspectPath(input.projectRoot));
  return { projectRoot, sessionId: input.sessionId };
}

/** Keep legacy work authoritative even when a newer observation has the same identifier. */
function mergeSnapshot(observed, source) {
  if (!source) return observed;
  let legacy;
  try { legacy = source(); }
  catch {
    legacy = { revision: 'unavailable', tasks: [{ id: 'legacy:unavailable', status: 'blocked',
      title: '原任务记录暂不可用', progress: '需要核对原有会话和资源占用。' }] };
  }
  const tasks = legacy.ids ? observed.tasks.filter(task => !legacy.ids.has(task.id)) : [];
  return { ...observed, tasks: [...tasks, ...legacy.tasks] };
}

export function createObserver(configPath, workspace = process.cwd()) {
  const nativeRoot = fs.realpathSync.native(inspectPath(workspace));
  const panels = new Map();
  const sources = new Map();
  // Reopening another task in this session cannot turn a missing retained ID into direct work.
  const unresolved = new Map();
  let store;
  let home;

  function active() {
    const config = readConfig(configPath);
    if (home && config.home !== home) throw new Error('Observer configuration changed');
    return config;
  }

  function stopPanel(id) {
    panels.get(id)?.close();
    panels.delete(id);
  }

  async function call(name, input, hostThread) {
    const config = active();
    const key = identity(input);
    // Bind to the host's MCP envelope and launch directory, never just the model's arguments.
    if (!hostThread || hostThread !== key.sessionId ||
        fs.realpathSync.native(key.projectRoot) !== nativeRoot) throw new Error('Wrong session');
    const id = JSON.stringify(key);
    home = config.home;
    store ??= openStore(home);
    if (name === 'stop_observing') {
      store.unregister(key);
      sources.delete(id);
      unresolved.delete(id);
      stopPanel(id);
      return { mode: 'off', shouldOpen: false };
    }
    if (name === 'report_task') {
      if (!sources.has(id)) throw new Error('Register the current view first');
      const source = sources.get(id);
      // Only a verified retained ID makes this an expected no-op. Read failures still fail closed.
      if (source?.().ids.has(input.taskId)) {
        return {
          changed: false,
          reason: 'LEGACY_AUTHORITY',
          authority: 'task-board',
          actionRequired: false,
          retryable: false,
          nextStep: 'Use the bound Task Board for task progress and verification.',
        };
      }
      if (unresolved.get(id)?.has(input.taskId)) throw new Error('Reconcile legacy binding');
      return { changed: store.record(input) };
    }
    if (name === 'report_view') {
      if (!['queued', 'opened', 'unknown', 'failed'].includes(input.outcome)) {
        throw new Error('Unknown host outcome');
      }
      store.reportOpen(key, input.outcome);
      return { connection: store.presentation(key) };
    }
    if (name !== 'ensure_view') throw new Error('Unknown operation');
    const policy = resolveBoardPolicy(config, input);
    if (policy.mode === 'off') {
      if (input.optOut === true && input.child === false) {
        store.unregister(key);
        stopPanel(id);
      }
      return policy;
    }

    let legacy;
    let seed = true;
    try {
      legacy = legacySource({ ...input, ...key });
      if (legacy) {
        const retained = legacy();
        seed = !retained.ids.has(input.taskId);
        // A sibling's activity does not establish ownership of this task. Report
        // outstanding holds separately so the Lead can check overlap before writing.
        if (!seed) Object.assign(policy, {
          execution: 'legacy', authority: 'task-board', actionRequired: false,
          nextStep: 'Use the bound Board CLI for progress. Read show for ownership and cleanup. Skip report_task.',
        });
        if (seed && input.existing) throw new Error('Missing retained task');
        if (retained.hasHolds) policy.checkReservations = true;
      } else if (input.existing) throw new Error('Unresolved legacy identity');
    } catch {
      policy.execution = 'legacy';
      policy.reason = 'RECONCILE_EXISTING_BINDING';
      policy.authority = 'unresolved';
      policy.actionRequired = true;
      policy.nextStep = 'Verify session-path and task ID with show. Check holds before dispatch. Do not reset or duplicate.';
      seed = false;
      legacy ??= () => { throw new Error('Reconcile legacy binding'); };
    }
    if (!store.register(input, { seed, pending: policy.execution === 'coordinate' })) {
      return { ...policy, mode: 'off', presentation: 'off', reason: 'STOPPED' };
    }
    sources.set(id, legacy);
    if (policy.reason === 'RECONCILE_EXISTING_BINDING') {
      if (!unresolved.has(id)) unresolved.set(id, new Set());
      unresolved.get(id).add(input.taskId);
    } else {
      unresolved.get(id)?.delete(input.taskId);
    }
    if (policy.presentation === 'off') {
      store.invalidateView(key);
      stopPanel(id);
    }
    const previous = store.presentation(key);
    if (policy.presentation === 'off' || (input.reopen !== true &&
      (policy.presentation !== 'auto' || previous !== 'new'))) {
      return { ...policy, connection: previous };
    }

    for (const [panelId, view] of panels) if (view.closed) panels.delete(panelId);
    if (panels.size >= 16 && !panels.has(id)) return { ...policy, reason: 'VIEW_LIMIT' };
    let epoch;
    let panel;
    let connected = false;
    try {
      panel = await createView({
        allowed: () => {
          try { return active().presentation !== 'off' && store.viewerEpoch(key) === epoch; }
          catch { return false; }
        },
        revision: () => {
          const current = store.revision(key);
          const source = sources.get(id);
          if (!source) return current;
          try { return current + ':' + source().revision; }
          catch { return current + ':unavailable'; }
        },
        snapshot: () => mergeSnapshot(store.snapshot(key, { withTimeline: true }), sources.get(id)),
        connected: () => {
          if (connected) return;
          try {
            store.reportOpen(key, 'connected', epoch);
            connected = true;
          } catch { /* A later snapshot can provide the missing receipt. */ }
        },
      });
    } catch {
      return { ...policy, reason: 'LOOPBACK_UNAVAILABLE' };
    }
    // Reserve only after a listener is ready. Cross-process contenders never get a second URL.
    try {
      epoch = store.claimView(key, input.reopen === true);
      if (!epoch) return { ...policy, connection: store.presentation(key) };
      stopPanel(id);
      panels.set(id, panel);
      return { ...policy, shouldOpen: true, url: panel.url, connection: 'requested' };
    } finally {
      if (!epoch) panel.close();
    }
  }

  function close() {
    for (const view of panels.values()) view.close();
    panels.clear();
    store?.close();
  }
  return { call, close };
}
