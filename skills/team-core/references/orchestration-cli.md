# Coordinating a dispatch with the Board

Lead-only, on demand. For task selection and failure return use [orchestration](orchestration.md). For the credential envelope, private stdin and binding see [Board CLI](board-operations.md#task-synchronization-cli). Never pass credentials in prompts or examples. Keep the authenticated Lead in control. Every CLI operation ends after one bounded request.

## Coordinated execution

For new authorized multi-package work, use the following bounded operations. Read the installed CLI help for the exact envelope and supported fields. Solo work stays direct. The goal groups packages without reserving the whole project. Existing tasks retain their original contracts.

1. `orchestrate-start` takes `goalId`, `contractApproved:true` and topologically ordered `packages` containing a `task` contract, `kind` (`development`, `integration`, `verification`, `repair` or `design`) and optional `interruptible:true`. Supply observed `slots`, `leadAvailable` and `wipLimit` when applicable. An initial single package needs a concrete `serialReason` and `recheckAt`. Development WIP defaults to six. When released submissions fill that budget, one ready prerequisite of their independent verification may use an otherwise free seat (`verification-prerequisite`). Use `verification` for a frozen subject check and retain its independent acceptance contract. Allow Lead-inline work explicitly on the task only where useful.
2. `orchestrate-status` reads the goal with `goalId` and optional capacity observations. `orchestrate-next` takes the current `expectedRevision`, `slots`, `evidenceRefs`, optional `leadAvailable`, a private `leadClaimToken` when selecting the Lead and `workspaceChecks` keyed by task ID for every required checkout. It reserves a compatible batch and can claim one selected Lead task. Reconcile an uncertain response before retrying.
3. Invoke the host's native named agents for the selected delegated work. Bind each confirmed handle with `orchestrate-bind` using the dispatch-bind fields and `goalId`. Read back the assignment before authorizing writes. A stopped or released assignment can still consume a host thread. Verify capacity, reuse an idle compatible agent or close a confirmed finished thread if supported before spawning its replacement. No CLI operation spawns an agent or guarantees background continuation.
4. Report actual results with `orchestrate-result` using `goalId` and a nested `report` with `workerId`, `taskId`, `taskRevision`, `assignmentId`, private `claimToken`, `action` (`report`, `block` or `submit`) and the normal action evidence including `reportEvidenceRefs` for recorded writers. Direct workers retain their authenticated transport. Use `release:true` only after confirming writes and processes stopped. The response previews next actions. Evaluate and accept or return results through the existing gates. Recheck changed inputs and use [returning checker](#returning-checker) for eligible retests.
5. Read back status and retain pending human acceptance and cleanup. Optional `orchestrate-arm` and `orchestrate-disarm` require explicit opt-in and a bound Board. Use `turnId`, `goalId`, `expectedRevision`, `agentIds`, optional `allowStop` for explicitly eligible agents, and the absolute `observerConfig` path as documented by CLI help. Enable only by explicit consent through `configure-team-observer.ps1 -Action Enable -DispatchSignals` and host trust. Arm after binding and refresh after each Board revision or ten minutes. Use exact native identifiers, never a display alias. A known child stop can prompt the Lead at the next tool boundary once per wave. Stop can request at most one continuation per turn with observed slots and ready work. Revoke before pause or exit. Without a trusted hook or exact IDs, reconcile directly at the next native completion or checkpoint. Never promise automatic continuation or stop an active worker to free a slot.

Use the following lower-level operations for retained contracts and recovery when applicable. Only the Lead calls the host. A view or a reservation cannot replace actual native dispatch.

## Schedule and dispatch

Use this lower-level route for retained delegated packages except a [returning checker](#returning-checker) on an already observed host. Successful `sync-task prepare` or `dispatch-next` enables managed dispatch for subsequent tasks on this Board, even via raw `add`. A prepared task retains this requirement after release or amendment. A grant, manual dispatch log or old assign command cannot replace a confirmed invitation. For a new delegated owner stop and release safely, then redispatch. Keep explicit Lead-inline approval and existing legacy task contracts intact. Never switch to a fresh legacy board to evade checks.

1. Prepare approved work with `sync-task` action `prepare`. Use narrow paths and named resources. Include the actual dependency gate. Use the registered execution workspace. Explicit, positive integer priorities run in ascending order. Unspecified or other priorities follow. Ties favor more direct open consumers, then longer known total effort, then stable task ID. Unknown estimates follow known totals within the same tier. This heuristic does not forecast completion.
2. Call `dispatch-plan` (`schedule` plus registered idle candidates) with the normal Lead query credentials. Omit `slots` for discovery before capacity is known. An empty array means no available seats. Each of at most six entries represents one currently observed opportunity to start or reuse a named role. Include `workerId` only for a verified free registered worker with a known host principal. Never count a configured ceiling as availability. Repeated roles are distinct seats. This sample shows the fields **in addition** to the private envelope.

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
5. Only the Lead calls the host. Spawn the selected named role or contact the exact existing one. Have the worker wait for verified assignment before writes. Reconcile uncertain outcomes before trying again.
6. [Bind the actual worker](#bind-and-observe-dispatch) and read back the assignment. Recompute with remaining live capacity after each transition. Lost ownership goes through [safe recovery](task-coordination.md#state-questions-and-safety).

Host seats, running assignments and outstanding invitations are separate. The Board holds at most 100 **outstanding** invitations across all goals. Planned, unknown and known managed handoffs awaiting claim count until resolved. Claims still hold assignment and resource guards. Completed and failed history remains queryable without consuming invitations. Existing v4 Boards resume in place, including those with 100 retained attempts. No reset, pruning, ID reuse or maintenance is needed. Older 2.9.0 writers still enforce the lifetime cap.

Read `capacity` (limit, used, remaining, retained) on schedule, goal previews and dispatch-status. At `dispatch-capacity` or `LIMIT_EXCEEDED` for invitations, inspect `dispatch-status.pendingIds` without a task filter. Reconcile the actual host outcomes under those same IDs, then refresh. Never invent a failure to free space. Eligible local work may continue without an invitation. For older evidence use exact `attemptId` or pass `nextBefore` as `before` with the same task filter until null. The latest 100 matches appear first, with page-specific timings and anomalies; counts and pending IDs cover all matches. Board capacity is always unfiltered.

Never reset a live board. A direct claim still checks its own grant, reservations and observed executor. Managed invitations and live scheduled assignments also protect their checkout and integration destinations against manual claims. The protection follows a transferred writer and the retained checkout after amendment or cancellation until release. Two older manual assignments retain the [physical path rules](task-coordination.md#executor-identity-lead-inline-work-and-registered-workspaces).

## Delivery fields

Keep disposable outputs out of source grants. Use `task-output` with current actor authentication, generation, task ID/revision, assignment ID and private claim token. Use its Board-project-relative root and only the generated `logs`, `screenshots`, `artifacts` and `runtime` folders. Never share them between assignments or store secrets. Preserve referenced evidence, then clean only owned disposable outputs after all readers stop. Real deliverables still need explicit write paths. Output provisioning grants no product or OS permission.

If a report returns `blocked`, pause writes. Inspect `blockedReason` or goal `holds`. For `SHARED_WRITE_NOT_FILE` inspect the zero-based `scopeIndex` in the approved write list. Use a separate output allocation or stop, release and amend the source contract. Never delete an unexpected directory to clear a hold.

- On coordinated implementation set `task.acceptancePolicy.developerChecks` alongside `requiredChecks` to the distinct applicable boundaries (`backend`, `frontend`, `logic`, `ai`, `integration`). New and materially amended backend, frontend, AI and database writer contracts default to backend, frontend, ai and logic respectively when omitted. Set the actual checks explicitly for mixed or Lead-owned work. When changing a role with existing checks, resupply acceptancePolicy, retaining due independent gates and selecting the new boundaries or applicable defaults. A writer contract offering `team-fullstack-engineer` must declare both frontend and backend. At submit, including Lead reports, supply one row per boundary in `selfTests`, e.g. `{"boundary":"backend","outcome":"passed","inputRevision":"build-42","evidenceRef":"verification/api"}`. Match the immutable submission revision and include the reference in `evidenceRefs`. Inspect the linked results. The Board checks binding, not execution. Report blocked or failed work before submission. Older tasks without this field retain their existing contract.
- Optional `task.estimateMinutes` uses nonnegative integer minutes for implementation, selfTest, integration and independentTest, optionally design, handoff, rework and resourceWait. Omit the object when unknown. Zero means genuinely absent. Use phase reports for actual checkpoints (self-test, integration-smoke, user-trial, impact-test, rework, handoff, waiting-tool, waiting-human, waiting-resource).
- Only after the [shared checkout checks](isolated-worktrees.md#choose-the-execution-mode), set `task.sharedCheckoutWrites:true` on **each** participating main-only writer at creation. Declare disjoint exact files and every read and named mutable resource. The option changes only the checkout-wide exclusion. Overlapping paths, checkpoints and exclusive resources still block. Omission keeps default scheduling. To change consent, release stopped work, amend the workspace and shared flag together, reapprove and bind afresh. Compare goal `writerModes` against the plan. A registered checkout still needs a physical binding check. These planning options confer no Git permission.

## Repair and retest

1. Use `show` on the failed task. A submitted writer retaining its assignment and all reservations uses `return`. With confirmed release, use the supplied `task.repair` or `RESOURCE_REACQUIRE_REQUIRED.details.repair` when present. Supply its current task/input/approval revisions, worker, role and host plus a fresh private claim token, reason and failure references to `resume-repair`. A missing hint means check the input, actual worker, approval and resource holds first.
2. For managed repairs add a fresh attempt ID, actual idle capacity evidence (`capacityObservation.available:true`), current Board revision and exact checkout pins. Goal repairs also require the Board revision for inline Lead work. The original author must still be eligible under the same grant, sources, scope, WIP and host identity. A direct worker requiring personal authentication follows the separate claim protocol. On conflict read back state, resolve the named hold or replan. Never recycle an invitation, token or approval across a changed contract.
3. Only a fresh active assignment permits resuming the actual author via the host. Retest the corrected freeze and affected consumers. Preserve pending manual gates. In `orchestrate-status`, `superseded` links an old released check to a matching accepted replacement on a newer freeze. It neither authorizes acceptance nor rewrites history. An unresolved dependency, missing proof or invalidated replacement keeps or returns the obligation to `reconcile`.

## Returning checker

After a fix, prepare a fresh read-only verification task against the new frozen submission. For the same available, observed `lead-proxy` checker with a prior submitted and released check on that subject and kind, use `recheck-start` instead of separate dispatch-next and dispatch-bind. Give the normal private mutation envelope, previousTaskId, current taskId, taskRevision, approvalRevision, expectedRevision, fresh attemptId and claimToken, confirmed capacityObservation and evidenceRefs. Include current subjectFreezeRevision, workerId, role and hostId on both calls. Supply required workspaceChecks. Read back the new assignment before handing over. No spawn, role change or blind trial through this shortcut.

After actual retest, `recheck-finish` takes the new assignmentId, claimToken, taskRevision, taskId, immutable inputRevision, evidenceRefs and both stop flags. This submits and releases together. Read back state and accept separately after evaluating the result. On uncertainty inspect show and dispatch-status before further action. Use normal dispatch for a new worker, direct transport, writing tests or a different risk. Never use prior evidence to pass a new freeze.

## Bind and observe dispatch

- Before freezing resumed work for independent review, check the actual executor identity. If the old Lead allocation lacks it or scheduling reports `SUBJECT_IDENTITY_UNKNOWN`, follow [forward-only binding](board-operations.md#forward-only-lead-identity-binding). Verify a fresh allocation and submission before inviting a reviewer. Never relabel an old freeze.
- For a **known** planned or previously unknown managed invitation, use `dispatch-bind` with the mutation envelope, original `attemptId`, `taskId`, `role`, current `taskRevision` and `approvalRevision`, observed `hostId`, `workerId`, `status:"known"`, `evidenceRefs` and `capacityObservation:{"available":true,"evidenceRefs":["host observation"]}`. Supply the normal `worker` registration only for a new observed principal. Proxy and recorded modes require a private `claimToken`. Registration, confirmation and assignment succeed or roll back together. A direct worker gets only a grant and must claim from its bound checkout.
- For uncertainty use `record-dispatch` with `unknown` on the **same attempt**. It blocks invitations for that role until resolved. Record confirmed failure as `failed`. Withdraw a known unclaimed handoff only with evidence and both stop flags. Availability is a JSON boolean or `null` for unknown, never a count. For rejected input correct the field on the same attempt. Do not spawn again. If already recorded as known, finish the existing grant/claim or `sync-task` assign path instead of rebinding.
- After a lost reply query `dispatch-status` by attempt or task, reconcile host state, then read back the current assignment. Idle candidates are Board hints, never proof of host capacity. Counts cover retained invitations. `inviteToClaimMs` measures elapsed time between matched Board events, including human and host delays. Missing, mismatched or expired evidence yields null. This does not measure CPU, token use or productive overlap.

The optional status summary filters the latest 600 Board events. `observation.scope`, `eventCount` and `windowMs` describe usable matching observations; `eventLimit` and `truncated` describe the bounded Board source. `phaseMs` pairs consecutive reports for the same assignment. Report `waiting-resource` for a verified resource wait. `assignmentCount`, `pairedAssignmentCount` and `workingExecutorCount` describe coverage. `overlapState` distinguishes observed declared overlap, none observed with sufficient coverage, and unknown. Gaps and unfinished intervals cannot establish zero overlap. `boardTimings` separates invitation, binding, claim and first phase report; same-commit events do not establish elapsed time. Host timing and model usage remain unknown. Never equate Board observations with actual productivity or whole-project cost.

## Split a running task

First follow [checkpoint preparation](orchestration.md#replanning-active-work). `replan-preview` takes Lead query credentials and a proposal like this one. Use real task and assignment revisions, reviewed file evidence and approved child contracts.

```json
{
  "taskId": "catalog", "taskRevision": 8, "assignmentId": "current-assignment",
  "checkpoint": {
    "revision": "snapshot-3", "evidenceRefs": ["verified change manifest"],
    "protectedPaths": ["src/index.ts"]
  },
  "remaining": { "scope": { "read": [], "write": ["src/index.ts"] }, "resources": [] },
  "children": [{
    "id": "lookup", "title": "Lookup", "outcome": "Resolve a known item",
    "sourceRefs": ["catalog contract"], "acceptanceRefs": ["lookup cases"],
    "eligibleRoles": ["team-backend-engineer"],
    "scope": { "read": [], "write": ["src/lookup.ts"] }
  }]
}
```

1. Specify 1–12 new contracts in dependency order. Original prerequisites are inherited. Keep destinations disjoint within the old write scope, account for named resources without weakening them, and keep protected files on the original checkout. Inspect affected tasks and serialization. Same-checkout writers serialize unless both new contracts meet the shared-write conditions. Give parallel writers distinct registered workspaces and preflight their actual inputs. The checkpoint is a Lead declaration, not an automatic Git inventory.
2. Repeat the exact proposal with `replan-apply`, private mutation envelope, `expectedRevision` from preview `revision`, `previewHash`, reason and verified `contractApproved:true`, `writesStopped:true`, `processStopped:true`. A conflict requires a new preview. Failure rolls back Board changes only. After a lost reply read back parent, children and reservations before proceeding. Never infer permission to resume a stopped writer.
3. Keep required child IDs stable. Amend and reapprove a child when its implementation changes. A required child cannot be canceled while the original integration still relies on it. Check the old grants are revoked and the original task waits for accepted results. Schedule ready children normally. After acceptance, `reconcile` the original inputs. Use decision `amend` with reviewed integration scope when bringing files back, retaining protected destinations. Approve and assign anew before merging. Canceling protected integration requires explicit abandonment authority and `handoffRefs` proving preservation. No command copies files, starts agents or confirms acceptance for the user.

## Managed workspaces

Use `workspace-manage` with authenticated Lead, generation, latest Board `expectedRevision`, explicit `approved` and `action`. These local effects have no replay guarantee. After interruption inspect real refs, checkout ownership and registrations first. A success envelope alone does not confirm the requested effect.

- `plan` before `prepare` takes a full `baseCommit`, observed `hostSupported`, and `writers` with distinct IDs, `writePaths`, necessary `requiredInputs` and optional resources. Require Git exclusion of managed output. On non-isolated mode record `reasonCode` and apply [fallback checks](isolated-worktrees.md#choose-the-execution-mode). On partial creation preserve and reconcile each result.
- For `PREPARED`, register each returned root and bind it to its own task. Declare public `resources.assets` such as Demo, Skills and schemas. Route build, cache, database and named directories to the returned isolated locations. Port zero instructs the actual service to bind a free port and report it. Verify startup and dependencies in each checkout. Never copy private environment files.
- `integrate` requires a stopped, released writer's current `taskId`, `taskRevision`, workspace `id`, exact frozen `commit`, checked-out `targetBranch` and fresh `targetCommit`. Confirm both stops. Review the whole history. Set `allowMerge:true` only for authorized non-fast-forward integration. Re-read target HEAD and test the joint result. Preserve divergent or conflicting refs.
- After acceptance and registration retirement, `cleanup` takes id, commit, targetBranch and both stops. Check retained aliases first. This operation leaves the feature branch and runtime evidence intact.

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

A preview selects candidates without running Git. At `dispatch-next` supply `workspaceChecks` without credentials:

- Pin every secondary execution, read, typed source or write root. Include `main` when referenced from another checkout. Split packages requiring more than six checks. A main-only job may use a non-Git directory or coexist with user edits. Pin `main` if cleanliness matters.
- A read or typed input in another checkout requires managed dispatch even for a direct claim. At claim replay and new evidence submission, recheck the revision, branch and declared assets. Keep foreign inputs clean. Only paths explicitly assigned for output may be dirty after claim. A historical submission receipt records the original result, not a fresh check. A changed input or missing historical pin stops affected work. Reconcile the actual host, confirm writes and processes stopped, release an active assignment and dispatch afresh instead of transferring it.
- For an older unclaimed invitation missing pins, withdraw only when stopped. Use `record-dispatch` with the same attempt, `failed`, `writesStopped:true`, `processStopped:true` and evidence. Preview again with the current revision.
- Declare only dependencies the job needs. Checking a directory proves neither its contents nor the user's ability to run the program.

Require `ready: true`. A problem index refers to the zero-based input order. Missing assets, dirty state, an unverifiable Git configuration and mismatched pins stop affected work. The isolated status probe honors the scalar Git `core.autocrlf` setting without loading global filters or config includes into status. Inspect private or generated prerequisites through approved project checks. A successful observation establishes no port, database, process, content or execution guarantee. Keep credentials local.

To retire a finished secondary binding, verify integrated recovery evidence, ignored artifacts and all related tasks first. Use `workspace-retire` with the Lead mutation envelope, current `expectedRevision`, `workspaceId`, exact head and branch as above, `writesStopped: true`, `processStopped: true` and `evidenceRefs`. The checkout must still exist and be clean. A live consumer of an accepted independent check can also keep the checkout in use. This retires only the Board id. Old evidence is historical and cannot authorize new work. Use a fresh id on an integrated baseline for further work. A stopped process is an evidence-backed Lead declaration. The CLI does not scan for processes. Read back `retainedBindings` and the live registry. If another ID points at this physical checkout, preserve the directory. File removal is a separate authorized Git action.
