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
      const body = JSON.stringify(snapshot());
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
        const signal = changed ? 'event: change\ndata: ' + current + '\n\n' : ': alive\n\n';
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
