/** The installation selects the private store, never MCP input or a project's hook payload. */
import fs from 'node:fs';
import path from 'node:path';
import { inspectPath } from '../storage/paths.mjs';

export function readConfig(file) {
  if (!path.isAbsolute(file) || fs.statSync(inspectPath(file)).size > 8192) {
    throw new Error('Invalid observer configuration');
  }
  const config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (config?.schema !== 1 || config.enabled !== true ||
      !['auto', 'manual', 'off'].includes(config.presentation) || !path.isAbsolute(config.home)
      || (config.dispatchSignals !== undefined && config.dispatchSignals !== true)) {
    throw new Error('Observer unavailable');
  }
  return { ...config, home: inspectPath(config.home) };
}
