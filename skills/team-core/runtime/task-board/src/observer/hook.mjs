/** Receive one bounded native Codex Hook object and record only advisory activity. */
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

/** Do no work for an unavailable or disabled configuration and never create an observer store. */
async function observe() {
  let store;
  try {
    const config = readConfig(process.argv[2]);
    if (!config.enabled) return;
    const event = await readEvent();
    if (!event) return;
    store = openStore(config.home, { existingOnly: true });
    store?.event(event);
  } catch {
    // This command cannot approve, deny, or delay work based on observation failures.
    // Never emit a raw error: exceptions may include configuration paths or fragments of stdin.
  } finally {
    store?.close();
  }
}

await observe();
