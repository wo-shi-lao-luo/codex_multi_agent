# Coordinating a dispatch with the Board

Lead-only, on demand. For task selection and failure return use [orchestration](orchestration.md). For the credential envelope, private stdin and binding see [Board CLI](task-coordination.md#task-synchronization-cli). Never pass credentials in prompts or examples. Keep the authenticated Lead in control. Every CLI operation ends after one bounded request.

## Schedule and dispatch

1. Prepare approved work with `sync-task` action `prepare`. Use narrow paths and named resources. Include the actual dependency gate. Use the registered execution workspace. Explicit, positive integer priorities run in ascending order. Unspecified or other priorities follow. Ties favor more direct open consumers, then stable task ID. This is a deterministic heuristic, not an estimate of duration.
2. Call `schedule` with the normal Lead query credentials. Omit `slots` for discovery before capacity is known. An empty array means no available seats. Each of at most six entries represents one currently observed opportunity to start or reuse a named role. Include `workerId` only for a verified free registered worker with a known host principal. Never count a configured ceiling as availability. Repeated roles are distinct seats. This sample shows the fields **in addition** to the private envelope.

```json
{
  "taskIds": ["data-check", "editor-check", "next-slice"],
  "slots": [
    { "role": "team-tester", "workerId": "returning-tester" },
    { "role": "team-tester" },
    { "role": "team-backend-engineer" }
  ]
}
```

3. Read `revision`, `pending`, `selected`, `deferred` and `blocked`. A candidate can lack a grant. `spawn` proposes a new instance, `grant` an existing one still needing authorization, and `assign` a currently granted one. No selection reserves work. `ready` retains its actual grant rules. Blocked and deferred lists default to 20 entries each with a maximum of 100. Narrow a truncated result with 1–100 distinct `taskIds`. Unlisted active owners, dependencies and invitations still matter.
4. For one selected dispatch call `dispatch-next` with the normal mutation envelope, fresh `attemptId`, `expectedRevision` from the preview, the same `slots` and optional `taskIds`, selected `taskId` (from `id`), zero-based `slot`, `role`, and `evidenceRefs` for the capacity observation. For every ID listed in `selected[].requiredWorkspaces`, include a matching entry in `workspaceChecks` as described below. The command recomputes the plan, checks the supplied pins and records one planned invitation. Stale or replayed requests require reconciliation. If the response is lost, read `schedule.pending` and host state. Never repeat a spawn from an old receipt.
5. Only the Lead calls the host. Spawn the selected named role or contact the exact existing one. Require the worker to wait for the binding before writes. Register a new actual worker with observed principal, role, mode and permissions. For the same `attemptId`, `taskId` and `role`, call `record-dispatch` with observed `status`, `capacityObservation` and evidence. `known` requires matching `hostId`, `workerId` and available capacity. Use `unknown` for uncertainty, then reconcile to `known` or `failed`. An unknown outcome blocks new invitations for the same role, including reuse. Reconcile the invitation before changing its task. Confirmed failure requeues eligible work. Withdraw a known but unclaimed handoff as failed only with proof of stopped processes and writes, both stop flags and evidence.
6. Re-read the task and check real access. Grant and claim through the normal authorized transport. For Lead-recorded work use `sync-task` action `assign` with current task and approval revisions. A direct worker claims from its bound checkout. Assignment checks the pinned inputs again. Only a successful assignment and readback allow work. A blocked claim leaves the invitation intact for reconciliation. Recompute after each transition with remaining live capacity. Lost ownership goes through [safe recovery](task-coordination.md#state-questions-and-safety), never blind retry.

Capacity is host-observed. The existing journal accepts at most 100 distinct attempts per board. Resolve pending attempts within the same IDs. If the journal is full, stop creating invitations and report the limit. Never reset a live board. A direct claim still checks its own grant, reservations and observed executor. Managed invitations and live scheduled assignments also protect their checkout and integration destinations against manual claims. The protection follows a transferred writer and the retained checkout after amendment or cancellation until release. Two older manual assignments retain the [physical path rules](task-coordination.md#executor-identity-lead-inline-work-and-registered-workspaces).

## Check and retire workspaces

Use [isolated worktrees](isolated-worktrees.md) for the Git lifecycle. Register verified linked roots using `workspace-register`. Use `workspace-preflight` before a writer starts or a frozen check runs. Supply the registered `workspaceId`, full `expectedHead`, `expectedBranch` (null for a deliberately detached version) and explicit `required` array. Use at most 64 project-relative, non-private file or directory declarations. Check required examples, product Skills and run assets; an empty list checks Git only.

```json
{
  "workspaceId": "slice-a",
  "expectedHead": "<full pinned commit>",
  "expectedBranch": "work/slice-a",
  "required": [
    { "path": "demo/fixtures", "kind": "directory" },
    { "path": "skills/product/SKILL.md", "kind": "file" }
  ]
}
```

A preview selects candidates without running Git. At `dispatch-next` send the same check object (without credentials) for each secondary execution or write root in `workspaceChecks`, with up to six entries total. A main-only job can run in a non-Git directory or alongside user edits. Include a `main` check when that task requires a clean version. Declare only the dependencies the job actually needs. A directory check proves neither its contents nor the user's ability to run the program.

Require `ready: true`. A problem index refers to the zero-based input order. Missing assets, dirty state, an unverifiable Git configuration and mismatched pins stop affected work. The isolated status probe honors the scalar Git `core.autocrlf` setting without loading global filters or config includes into status. Inspect private or generated prerequisites through approved project checks. A successful observation establishes no port, database, process, content or execution guarantee. Keep credentials local.

To retire a finished secondary binding, verify integrated recovery evidence, ignored artifacts and all related tasks first. Use `workspace-retire` with the Lead mutation envelope, current `expectedRevision`, `workspaceId`, exact head and branch as above, `writesStopped: true`, `processStopped: true` and `evidenceRefs`. The checkout must still exist and be clean. A live consumer of an accepted independent check can also keep the checkout in use. This retires only the Board id. Old evidence is historical and cannot authorize new work. Use a fresh id on an integrated baseline for further work. A stopped process is an evidence-backed Lead declaration. The CLI does not scan for processes. Read back `retainedBindings` and the live registry. If another ID points at this physical checkout, preserve the directory. File removal is a separate authorized Git action.
