/** Readiness observations for a checkout whose registration the caller already verified. */
import { spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import path from 'node:path';
import { BoardError } from '../domain/errors.mjs';
import { normalizeScope } from '../domain/workspace-scope.mjs';

const OBJECT_ID_LENGTHS = [40, 64];

function hasFields(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every(field => Object.hasOwn(value, field));
}

function isBranch(value) {
  return typeof value === 'string' && value.length <= 255
    && value !== 'HEAD' && !value.startsWith('-') && !value.endsWith('.')
    && !/[\x00-\x20\x7f~^:?*\[\\]|\.\.|@\{/.test(value)
    && value.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'));
}

/** Validate the declaration before probing. Hidden and known credential paths are ineligible. */
function validateRequest(request) {
  if (!hasFields(request, ['expectedHead', 'expectedBranch', 'required'])
      || typeof request.expectedHead !== 'string'
      || !OBJECT_ID_LENGTHS.includes(request.expectedHead.length)
      || /[^a-f0-9]/i.test(request.expectedHead)
      || (request.expectedBranch !== null && !isBranch(request.expectedBranch))
      || !Array.isArray(request.required) || request.required.length > 64) {
    throw new BoardError('INVALID_INPUT', 'Invalid workspace preflight request.');
  }
  for (const asset of request.required) {
    if (!hasFields(asset, ['path', 'kind']) || !['file', 'directory'].includes(asset.kind)
        || typeof asset.path !== 'string' || asset.path.length > 1024
        || asset.path.split('/').some(part => !part || part.startsWith('.')
          || /^(?:credentials?|secrets?|id_[a-z0-9]+)(?:\.|$)|\.(?:key|pem|pfx|p12)$/i.test(part))) {
      throw new BoardError('INVALID_INPUT', 'Invalid workspace runtime asset declaration.');
    }
  }
}

/** Resolve only safe path components and report existence/type by index, never by name. */
function inspectAsset(root, asset, index) {
  try {
    const relative = normalizeScope(root, asset.path);
    const stat = lstatSync(path.join(root, relative));
    const matchesKind = asset.kind === 'file' ? stat.isFile() : stat.isDirectory();
    return matchesKind ? null : { code: 'ASSET_TYPE_MISMATCH', index };
  } catch (error) {
    if (error.code === 'UNSAFE_PATH' || error.code === 'ELOOP') {
      throw new BoardError('INVALID_INPUT', 'Unsafe workspace runtime asset path.');
    }
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return { code: 'ASSET_MISSING', index };
    return { code: 'ASSET_UNAVAILABLE', index };
  }
}

/** Invoke bounded Git reads with a fixed command set. Outputs stay within the probe. */
function gitProbe(root) {
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !key.toUpperCase().startsWith('GIT_')));
  const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const isolated = {
    ...env,
    GIT_CONFIG_GLOBAL: nullDevice,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
  };

  function probe(args, allowed = [0], settings = isolated) {
    const result = spawnSync('git', ['--no-optional-locks', '--no-lazy-fetch',
      '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false',
      '-c', 'core.ignoreStat=false', '-c', 'core.hooksPath=' + nullDevice,
      '-c', 'core.attributesFile=' + nullDevice, '-c', 'protocol.allow=never',
      '-C', root, '--work-tree=' + root, ...args], {
      env: settings,
      encoding: 'utf8',
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (result.error || !allowed.includes(result.status)) {
      throw new Error('Git probe failed.');
    }
    return result.stdout;
  }

  return {
    git: probe,
    // Read one scalar without includes. Only its normalized value may enter the isolated status.
    newlineMode() {
      const mode = probe(['config', '--no-includes', '--type=bool-or-str', '--get',
        'core.autocrlf'], [0, 1], env).replace(/\r?\n$/, '').toLowerCase();
      if (!['', 'true', 'false', 'input'].includes(mode)) throw new Error('Unsupported newline mode.');
      return mode || 'false';
    },
  };
}

// Porcelain v1 -z with renames disabled gives one literal path per entry. An output
// directory never excuses a sibling with a similar prefix, or a changed HEAD or branch.
function outsideOutputs(status, outputs) {
  if (!status || !outputs.length) return Boolean(status);
  return status.split('\0').some(entry => {
    if (!entry) return false;
    const file = entry.slice(3);
    return !outputs.some(dir => file === dir || file.startsWith(dir + '/'));
  });
}

/** Block ambiguous or executable checkout configurations before asking Git for status. */
function inspectGit(root, request, outputs) {
  const { git, newlineMode } = gitProbe(root);
  try {
    // A status refresh may invoke a clean filter. Refuse these and config includes before refresh.
    const executableConfig = git(['config', '--no-includes', '--name-only', '--get-regexp',
      '^(filter\\..*\\.(clean|process)|include(if\\..*)?\\.path)$'], [0, 1]);
    if (executableConfig.length) return [{ code: 'GIT_UNAVAILABLE' }];

    const head = git(['rev-parse', '--verify', 'HEAD^{commit}']).trimEnd();
    const branch = git(['symbolic-ref', '--quiet', 'HEAD'], [0, 1]).trimEnd();
    const problems = [];
    if (head !== request.expectedHead.toLowerCase()) problems.push({ code: 'HEAD_MISMATCH' });
    const expectedRef = request.expectedBranch === null ? '' : 'refs/heads/' + request.expectedBranch;
    if (branch !== expectedRef) problems.push({ code: 'BRANCH_MISMATCH' });

    // Do not recurse into a submodule's Git configuration or claim checks skipped by index flags.
    const entries = git(['ls-files', '--stage', '-v', '-z']).split('\0');
    if (entries.some(entry => /^(?:[a-zS] |. 160000 )/.test(entry))) {
      return [...problems, { code: 'GIT_UNAVAILABLE' }];
    }

    const status = git(['-c', 'core.autocrlf=' + newlineMode(), 'status', '--porcelain=v1', '-z',
      '--untracked-files=all', '--ignore-submodules=all', '--no-renames']);
    if (outsideOutputs(status, outputs)) problems.push({ code: 'DIRTY_WORKTREE' });
    return problems;
  } catch {
    return [{ code: 'GIT_UNAVAILABLE' }];
  }
}

/**
 * Observe a registered root's branch, pinned commit, clean status, and declared runtime assets.
 * The caller verifies root identity and authorization. Malformed and unsafe declarations throw
 * INVALID_INPUT. Environmental blockers return a bounded list of codes and optional asset indexes.
 * Results describe this invocation and confer no authority or reservation over later changes.
 */
export function preflightWorkspace(root, request, outputs = []) {
  validateRequest(request);
  const assets = request.required.map((asset, index) => inspectAsset(root, asset, index));
  const problems = [...inspectGit(root, request, outputs), ...assets.filter(Boolean)];
  return { ready: problems.length === 0, problems };
}
