/** Per-session read-only loopback view. A browser has no path to the MCP write operations. */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http from 'node:http';

const assets = new Map([
  ['', ['observer.html', 'text/html']],
  ['observer.css', ['observer.css', 'text/css']],
  ['observer.js', ['observer.js', 'text/javascript']],
]);
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; "
    + "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

const startEvents = new Set(['UserPromptSubmit', 'SubagentStart']);
const endEvents = new Set(['Stop', 'Interrupt', 'SubagentStop']);
const boundaryEvents = new Set(['SessionStart', 'SessionEnd']);
const pointEvents = new Set(['SessionStart', 'SessionEnd', 'PreToolUse', 'PostToolUse',
  'PostToolUseFailure']);
const timelineLimit = 12;

/** Sum wall time shared by at least two distinct executors, regardless of how many overlap. */
function overlappingTime(endpoints) {
  endpoints.sort((left, right) => left.at - right.at);
  const active = new Map();
  let last = endpoints[0]?.at;
  let overlap = 0;
  for (const { actor, at, delta } of endpoints) {
    if (active.size >= 2) overlap += at - last;
    const count = (active.get(actor) ?? 0) + delta;
    if (count) active.set(actor, count);
    else active.delete(actor);
    last = at;
  }
  return overlap || null;
}

/** Pair only observed starts and ends. Missing endpoints and session breaks stay unknown. */
export function projectTimeline(activity, limited = false) {
  const windows = [];
  const endpoints = [];
  const workers = new Map();
  const pending = new Map();
  const unmatchedStops = new Map();
  const closed = new Set();
  const flush = status => {
    for (const row of pending.values()) windows.push({ ...row, status });
    pending.clear();
  };

  // The store returns newest receipts first, breaking equal timestamps by receipt order.
  for (let index = activity.length - 1; index >= 0; index--) {
    const { event, agentKey, turnKey, at } = activity[index];
    if (boundaryEvents.has(event) && !agentKey) {
      flush('gap');
      unmatchedStops.clear();
      closed.clear();
      continue;
    }
    if (!startEvents.has(event) && !endEvents.has(event)) continue;
    if (!Number.isFinite(Date.parse(at))) continue;
    if (agentKey && !['SubagentStart', 'SubagentStop'].includes(event)) continue;
    if (agentKey && !workers.has(agentKey)) workers.set(agentKey, workers.size + 1);
    const actor = agentKey ? '子 Agent ' + workers.get(agentKey) : '主 Agent';
    // A child can stop in a different turn from the one in its parent's start receipt.
    const key = agentKey ? actor : turnKey && 'main:' + turnKey;
    const prior = pending.get(key);

    if (startEvents.has(event)) {
      const row = { actor, startedAt: at, endedAt: null };
      if (!key || closed.has(key) || (turnKey && unmatchedStops.get(key) === turnKey)) {
        windows.push({ ...row, status: 'gap' });
        continue;
      }
      if (prior) {
        windows.push({ ...prior, status: 'gap' });
        row.status = 'gap'; // An intervening start makes the next stop ambiguous.
      }
      pending.set(key, row);
      continue;
    }

    if (key && closed.has(key)) continue;
    if (key) pending.delete(key);
    const interrupted = event === 'Interrupt';
    if (!prior || prior.status === 'gap') {
      if (prior) windows.push(prior);
      windows.push({ actor, startedAt: null, endedAt: at, status: 'gap', interrupted });
      if (key) unmatchedStops.set(key, turnKey);
      continue;
    }

    const start = Date.parse(prior.startedAt);
    const end = Date.parse(at);
    windows.push({ ...prior, endedAt: at, status: interrupted ? 'interrupted' : 'ended' });
    // Zero-length receipts show no measurable overlap. A main turn cannot close twice.
    if (!agentKey) closed.add(key);
    if (start < end) endpoints.push({ actor, at: start, delta: 1 }, { actor, at: end, delta: -1 });
  }
  for (const row of pending.values()) windows.push({ ...row, status: row.status ?? 'open' });
  windows.sort((left, right) => (right.endedAt ?? right.startedAt)
    .localeCompare(left.endedAt ?? left.startedAt));
  return {
    windows: windows.slice(0, timelineLimit),
    overlapMs: overlappingTime(endpoints),
    gaps: windows.filter(row => row.status === 'gap' || row.status === 'open').length,
    limited: limited || windows.length > timelineLimit,
  };
}

/** Remove correlation identifiers and raw tool names before any activity reaches the browser. */
function publicSnapshot(snapshot) {
  if (!snapshot) return snapshot;
  const { activity, lifecycle = activity, lifecycleLimited, ...display } = snapshot;
  return {
    ...display,
    timeline: projectTimeline(lifecycle, lifecycleLimited),
    activity: activity.filter(entry => pointEvents.has(entry.event)).slice(0, 3)
      .map(({ event, role, at }) => ({ event, role, at })),
  };
}

export async function createView({ snapshot, revision, allowed, connected, idleMs = 15 * 60_000,
  lifetimeMs = 8 * 3600_000 }) {
  const streams = new Set();
  const prefix = '/view/' + randomBytes(32).toString('hex') + '/';
  const expires = Date.now() + lifetimeMs;
  let origin;
  let lastRead = Date.now();
  let lastRevision;
  let lastPing = lastRead;
  let closed = false;
  const available = () => !closed && Date.now() < expires && allowed();

  function handle(req, res) {
    const deny = () => res.writeHead(404, headers).end();
    if (req.method !== 'GET' || 'http://' + req.headers.host !== origin ||
        (req.headers.origin !== undefined && req.headers.origin !== origin) ||
        ![undefined, 'none', 'same-origin'].includes(req.headers['sec-fetch-site']) ||
        !req.url.startsWith(prefix) || !available()) return deny();

    const name = req.url.slice(prefix.length);
    if (assets.has(name)) {
      const [file, type] = assets.get(name);
      const bytes = readFileSync(new URL('../../web/' + file, import.meta.url));
      lastRead = Date.now();
      res.writeHead(200, { ...headers, 'Content-Type': type + '; charset=utf-8' }).end(bytes);
    } else if (name === 'snapshot') {
      const body = JSON.stringify(publicSnapshot(snapshot()));
      lastRead = Date.now();
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      res.once('finish', connected);
      res.end(body);
    } else if (name === 'events' && streams.size < 6) {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream' });
      res.write('retry: 3000\n\n');
      streams.add(res);
      res.once('close', () => streams.delete(res));
    } else deny();
  }

  const server = http.createServer((req, res) => {
    try { handle(req, res); }
    catch { res.writeHead(503, headers).end(); }
  });
  server.maxConnections = 16;
  server.headersTimeout = 10000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + server.address().port;

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    for (const stream of streams) stream.end();
    server.close();
    server.closeAllConnections();
  }

  const timer = setInterval(() => {
    try {
      if (!available() || (!streams.size && Date.now() - lastRead > idleMs)) return close();
      if (!streams.size) return;
      lastRead = Date.now();
      const current = revision();
      const changed = current !== lastRevision;
      if (!changed && Date.now() - lastPing < 15000) return;
      lastRevision = current;
      lastPing = Date.now();
      for (const stream of streams) {
        const signal = changed ? 'event: change\ndata: {}\n\n' : ': alive\n\n';
        if (!stream.write(signal)) stream.end();
      }
    } catch {
      // Signal disconnect so the UI cannot continue reporting a live stream on store failure.
      for (const stream of streams) stream.end();
    }
  }, 1000);
  timer.unref();
  return { url: origin + prefix, close, get closed() { return closed; } };
}
