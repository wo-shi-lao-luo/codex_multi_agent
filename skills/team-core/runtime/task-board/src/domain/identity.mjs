import { createHash } from 'node:crypto';

/** Composite identities preserve component boundaries even when callers use punctuation in IDs. */
/** Encode ordered string components unambiguously; persisted old encodings require migration. */
export function compositeId(...parts) {
  return JSON.stringify(parts);
}

/** Object property order must not affect a receipt or a reviewed plan fingerprint. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

// Derive the same bounded path for claims, transfers and pre-upgrade assignment rows.
export function assignmentOutput(board, row) {
  const key = value => createHash('sha256').update(value).digest('hex').slice(0, 24);
  return '_work/team/' + key(canonical([board.boardId, board.generation, row.taskId])) + '/' + key(row.id);
}
