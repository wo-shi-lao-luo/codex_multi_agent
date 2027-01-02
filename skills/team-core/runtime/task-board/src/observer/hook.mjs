/** Record bounded native activity and serve explicitly armed scheduling hints to the main turn. */
import { readConfig } from './config.mjs';
import { openStore } from './store.mjs';

// Tool outputs can be large. A skipped observation costs less than reading them without a cap.
const maxInputBytes = 1024 * 1024;

/** Read one strictly decoded UTF-8 object without logging the supplied content. */
async function readEvent() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxInputBytes) return null;
    chunks.push(chunk);
  }
  if (!size) return null;
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}

/** Existing observation remains independent of the optional, turn-bound delivery path. */
async function observe() {
  let store;
  try {
    const config = readConfig(process.argv[2]);
    if (!config.enabled) return;
    const event = await readEvent();
    if (!event || typeof event !== 'object' || Array.isArray(event)) return;
    store = openStore(config.home, { existingOnly: true });
    if (config.dispatchSignals === true && store) {
      try {
        const binding = { projectRoot: event.cwd, sessionId: event.session_id };
        const presentation = store.presentation(binding);
        if (presentation !== 'stopped' && presentation !== 'missing') {
          const { dispatchSignal } = await import('./dispatch-signal.mjs');
          const output = dispatchSignal(config.home, event);
          if (output && store.presentation(binding) === presentation) {
            process.stdout.write(JSON.stringify(output) + '\n');
          }
        }
      } catch {
        // A stale authorization, unavailable Board or failed claim cannot stop the turn.
      }
    }
    store?.event(event);
  } catch {
    // Never emit a raw error: exceptions may include configuration paths or fragments of stdin.
  } finally {
    store?.close();
  }
}

await observe();
