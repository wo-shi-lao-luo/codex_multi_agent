# On-demand isolated worktrees

Apply to parallel production writers and explicitly registered linked worktrees. Ordinary child agents share the task filesystem by default. Give concurrent writers separate verified worktrees when authorized. Otherwise apply the following choice before assigning work. Read-only checks may reuse a frozen snapshot with separate mutable fixtures. Registration alone grants no write authority or ownership.

## Choose the execution mode

1. Prefer isolated worktrees when the approved base contains the required inputs. Include the integration target, its owner and exact verification input.
2. For disjoint changes in the existing main checkout, allow shared writers only with verified host permissions, a reviewed baseline including dirty/untracked content, recorded per-file ownership, declared reads, independent mutable resources and explicit mutual [Board consent](orchestration-cli.md#delivery-fields). Stop affected work on drift. No concurrent index/ref operations, whole-tree formatters, dependency installs, destructive builds or unreserved output. Keep changed user files with their original owner. Confirm the actual directory and check the combined diff before releasing.
3. If a safe shared checkout is unavailable, delegate a bounded patch proposal against an exact approved input. Keep it read-only in the target. The sole authorized writer checks applicability, applies, exercises and owns the actual edit. If inputs, authority or overlap are uncertain, serialize affected writes and identify the next safe split point. Never manufacture a clean base by committing, stashing, resetting or copying the dirty tree.

## Plan and bind

For two or more production writers, run the Lead's [workspace decision](orchestration-cli.md#managed-workspaces) before the first broad claim when available. A callable Git executable and a working root do not establish that the host can bind a child to another checkout. Probe the actual writer context. Record the chosen mode, reason, integration owner and next split point in the current dispatch or handoff. A fallback result proposes a mode only. Recheck consent and resources before using it.

If a task already owns uncommitted work, [identify which outputs can move](orchestration.md#replanning-active-work) before creating another checkout. A matching HEAD alone does not reproduce local edits.

- In isolated mode give each parallel production writer a managed worktree and branch, using the Kit's authorized local Git manager or an equivalent supported host operation. Reuse a suitable existing checkout when possible. Bind the writer to the exact checkout path, branch, task, and one pinned common base commit before any writes. Confirm the checkout ancestry and inspect dirty/untracked state; never assume caller changes were copied. Unexpected state or unsupported binding means stop and use a safe sequential workflow.
- For isolated checkouts require a clean pinned base and agreed dependencies/API before parallel edits. Assign one owner to each shared API, schema, migration, generated client, lockfile, and concrete path. Parallelize only independent packages with disjoint write paths and resources; separate checkouts do not grant overlapping path ownership.
- For coordinated execution, register verified linked worktrees from the same Git common directory and bind every claim to the registry snapshot. Follow the [workspace protocol](task-coordination.md#executor-identity-lead-inline-work-and-registered-workspaces). Run the [checkout and runtime checks](orchestration-cli.md#check-and-retire-workspaces) before work. Verify required Demo assets, product Skills, build outputs, caches, isolated ports, disposable databases and runner access without copying private configuration. A compile alone cannot establish runtime readiness.
- Allocate ports, databases, caches, environment files, credentials, and generated/build outputs separately when concurrent work could collide. A worktree provides a separate checkout, index and working files; refs and commit objects live in shared Git metadata. It is not a security sandbox or container, and permissions/resources may remain shared.
- Keep read-only research and review on a stable snapshot. A Tester running mutable tools may need a separate approved environment for the integrated revision.

## Freeze and hand off

Before submission, stop the writer and any process it started that can still write. For shared or uncommitted edits freeze the approved manifest and hashes, including required untracked inputs and changes since the baseline. For an authorized committed handoff freeze the exact commit and report its checkout, branch, commit SHA, pinned base SHA, changed paths, unresolved dirty/untracked paths, dependencies, and commands/results actually observed. Do not claim tests or checks that did not run. A worktree or branch label alone is not evidence of checkout binding.

The handoff is local and PR-like: it does not authorize push, external PR creation, installation, or a commit beyond the Lead's specific task authority. The Lead reviews each submitted commit against the pinned base and its complete incoming history before integration.

## Integrate and recover

- The designated integrator (default Lead) integrates committed work only into the named integration checkout/branch after review and required gates. Before each integration, compare its actual target HEAD and incoming history with the pinned base and any earlier integrations; do not assume the original common base is still current. Ensure affected target paths are ready and clean. Preserve unrelated dirty work by using a suitable separate integration checkout; if affected paths are dirty or target state is uncertain, stop and resolve the state before integrating. Integrate commits in dependency order, one at a time. Do not assume a clean merge proves semantic compatibility.
- On conflict, unexpected files, or uncertain ancestry, stop the affected integration and preserve all refs and changes for recovery. Escalate substantive choices. Do not force-overwrite, reset, autostash, or use a destructive abort.
- Run due verification against the actual integrated snapshot. Any changed input invalidates affected earlier evidence; report the integrated revision and refreshed results.
- Archive or remove a managed worktree only after acceptance, recoverable commits, and evidence are established, and after checking for needed ignored artifacts. For a registered checkout, [retire its binding](orchestration-cli.md#check-and-retire-workspaces) and verify that no alias or consumer still needs the checkout. Use the host's supported archive/cleanup operation. Never delete a managed directory directly.

If isolation fails, apply the explicit fallback checks above. Serialize affected writers whenever exact binding or resource separation is uncertain. No runtime isolation, automatic scheduler, merge, or token-saving guarantee is implied.
