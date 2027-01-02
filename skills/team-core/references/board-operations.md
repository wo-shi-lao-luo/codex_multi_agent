# Board operations for the Lead

Use only the operation needed for [active coordination](task-coordination.md). Use [coordinated execution](orchestration-cli.md#coordinated-execution) for new goals and [single dispatch](orchestration-cli.md#schedule-and-dispatch) for retained packages. For legacy display or a service outage see [presentation and recovery](board-presentation.md).

## Authority and activation

The Lead controls approvals, host calls and integration. The Board is a passive local record. Recheck the coordination root and [registered checkout bindings](task-coordination.md#executor-identity-lead-inline-work-and-registered-workspaces) before mutation. Keep queue data ignored.

Verify the generated payload and manifest. Use Node.js >=26.13.0 and <27 with built-in `node:sqlite` and SQLite >=3.54.0. Tested on Windows x64 only. Apply the [activation checkpoint](task-coordination.md#default-activation-checkpoint) if prerequisites are missing. Preserve inaccessible, incompatible or unknown existing state. Stop dependent claims and mutations until safe handoff. Never initialize over it.

Use the installed launcher `skills/team-core/scripts/task-board.ps1 [-AgentsHome <path>] -BoardArguments <CLI arguments>` rather than invoking `node` directly. It selects the managed runtime and forwards stdin/stdout/stderr to the CLI. Development may invoke `node packages/task-board/src/cli/cli.mjs`; installed diagnosis uses `task-board.ps1 -BoardArguments @('runtime-doctor')`. `BoardDoctor` is informational and selects the managed runtime when available; `-BoardNodePath` is only a one-shot diagnostic override. Full install/update is strict and must finish with launcher doctor `available: true`. Run `help --operation <command>` for current operation fields. Help and the pure `session-path` operation are data-only and need no Board. Retained `service-status`, `service-stop`, and `service-open` use confirmed flat service identity without database access or project/board paths. Database operations require explicit `--project-root` and `--board-path`, plus `--session-key` for a bound Board; send bounded JSON through `--stdin` or `--input` as help specifies. Prefer protected stdin for caller-held credentials; do not put credentials in task text, logs or arguments. Generate and retain required random tokens; callers never submit their own digest or SQL. Do not guess fields or invoke operations absent from verified package help.

## Main-session binding and labels

One Board per main chat. Children inherit the main session. Reuse the binding across pauses. Never automatically adopt or merge another session's Board. Separate Boards cannot coordinate file reservations.

Resolve `session-path` using verified host and main session IDs for the directory, plus project ID for the session key. Initialize only in that canonical directory with matching profile. Use `--session-key` on bound operations. Missing or mismatched stable identity stops affected work. Never bind or rename older unbound Boards automatically. Those require an explicit legacy path without a session key.

At start, resume, explicit reopen and handoff, check current project and chat metadata. Display untrusted labels as text (`projectName + " + " + sessionName`). Only on normalized changes use Lead-only `session-sync`. If unavailable retain labels and report pending. Never poll a model, rename a project or use names for identity, paths or commands.

Before reusing services or minting a URL compare current session key and canonical project root with the retained selection. Reject mismatches. A URL proves no binding. Session separation does not protect against other local processes.

## Unified activation entry

The [Observer](task-coordination.md#development-observer) needs no task claim.

At authorized execution start or resume apply [owner selection](task-coordination.md#unified-activation-entry) first. Use [activate-board.ps1](../scripts/activate-board.ps1) only for Lead-inline work. Successful help or runtime-doctor is not activation. Report actual `enabled`, `exempt` or `activation-pending`, reason and next step.

Use `-Help` for current fields. Supply `activate` or `resume`, approved task, exact scope and references, `executionApproved: true`, current profile and actor, and caller-held `leadToken`, `claimToken`, `serviceControlToken` privately. Reuse task ID and credentials on retry. No production writes under an empty scope. After the first milestone use authenticated operations for later progress, submission, release and acceptance.

When supplied, `eligibleRoles` must be exactly `["lead"]` and `allowLeadInline` true. Delegated or mixed-role work, verification, frozen inputs and cross-checkout reads require [prepare and dispatch](orchestration-cli.md#coordinated-execution). On `LEAD_INLINE_TASK_REQUIRED` preserve restrictions. Check historical cards against original approval before a supported amendment. Never erase fields to pass validation.

### Preparing a complete request

For a **new Lead-inline outcome on an existing Board**, reuse the private authority but select new
work explicitly: `activate-board.ps1 -ProjectRoot <project> -RequestPath <retained-file>
-TaskPath <approved-public-task.json>`. The public file contains `executionApproved: true`,
`task` with a new ID and the approved contract, and optional `phase`, `progress`,
`nextCheckpoint`; it cannot replace action, identity or credentials. The CLI
`prepare-next-task` performs preparation only; the wrapper combines preparation with
activation and returns the derived private `requestPath`. Retain that exact file for
resume/report handoff. Lead/service credentials stay unchanged; the new task gets a
new claim. Matching preparation retries reuse the same file; conflicting specs or an
unrelated existing task ID are rejected. Do not overwrite the old request or restore
old write scopes. Before starting new work, safely release/transfer an actual prior
executor through the normal lifecycle; preparation does not bypass single-executor rules.

`activation-pending` exits **2**, including wrapper failures. A parseable `ok: true`
envelope is transport acknowledgment only. Inspect `state`, `activationScope` and
`taskExecution`; prepared, service-only and presentation-only results do not authorize
production work. TASK_CONTRACT_CHANGED is a stop for dependent execution, not a reason
to continue without a card. Reconcile the same outcome explicitly, or prepare a genuinely
new task. No helper can prevent an agent from ignoring this contract and writing directly.

If a valid task claim encounters `SCOPE_CONFLICT`, the entry can start or reuse the
authenticated read-only service and return `enabled` with `activationScope: presentation-only`,
`taskExecution: not-resumed` and `reasonCode: SCOPE_CONFLICT`. Show the usual first-entry
URL if provided, reusing the current panel rules. The task remains open and unassigned.
Inspect the blocking reservation and apply [related-task closeout](task-coordination.md#related-task-closeout)
before retrying the same task. If the service itself remains pending, its failure is
reported separately from `taskBlockReasonCode: SCOPE_CONFLICT`.

Use verified native main chat, host and project metadata matching the canonical root. An unassigned chat may use a uniquely matched record. Ambiguous or missing identity remains `SESSION_CONTEXT_UNAVAILABLE`. Never infer IDs from titles or child sessions.

Supply all five `sessionProfile` fields: `hostId`, `mainSessionId`, `projectId`, `projectName`, `sessionName`. Task `scope` is an object with `read` and `write` arrays, not an array of paths. Pass `action: prepare-request`, the actual `actorId`, explicit `executionApproved: true`, and the approved task through UTF-8 stdin to create a new canonical `request.private.json` with random caller-owned credentials. Preparation returns `prepared`, not `enabled`; it creates no database or service. It refuses existing database/sidecar/journal/request state rather than replacing credentials. Retain that file privately and never paste it into chat.

Then invoke `activate-board.ps1 -ProjectRoot <project> -RequestPath <returned-private-request-path>`. This is the preferred file transport; the wrapper reads raw bytes and preserves UTF-8 Chinese regardless of the Windows console code page. Native OS stdin is also supported when the producer sends UTF-8. Do not pipe PowerShell objects directly to `& activate-board.ps1`; this script does not bind pipeline objects. Use `-RequestPath` or a native subprocess with explicit UTF-8 stdin. No credential belongs in command arguments.

`REQUEST_INVALID` reports only `missingFields` and `invalidFields` paths, never values. Correct resolvable request mistakes and retry before dependent execution; an empty identity or missing credentials is not evidence of a broken runtime. Only genuinely unavailable prerequisites permit the documented pending/degraded path. On an existing Board, reuse authenticated private handoff and current metadata; request preparation does not recover lost authority, automatically amend scopes, or generate replacement tokens.

Activation authenticates existing state before mutation and initializes only absent Boards. SQLite owns assignments and reservations. The private journal holds receipts and service intent. Preserve both on identity, credential, schema, policy or interruption errors. Resume after reconciling prerequisites. Never expire locks by age, migrate, install or take over automatically.

For authorized legacy display only, record the first observed outcome with `action: record-open-result` and `presentationOutcome` (`queued`, `opened`, `link-only`, `unknown`). A lost response remains unknown. Healthy resume never reissues a ticket. Only a verified replacement may restore the same view once. Follow [legacy presentation](board-presentation.md#browser-presentation).

Missing matching private handoff or unreachable retained service requires explicit reconciliation, even with valid credentials. Use [service recovery](board-presentation.md#service-execution-and-recovery) when appropriate. Never rotate credentials, delete state, kill a guessed PID or replace an uncertain service.

## Task synchronization CLI

For implementation contracts and submissions follow the [delivery fields](orchestration-cli.md#delivery-fields). The [returning checker](orchestration-cli.md#returning-checker) commands combine existing transitions only for a verified read-only retest.

The Board already has a local JSON CLI. The browser displays its records and can confirm a
Lead-prepared result through the dedicated manual confirmation action. After activation,
use the finite `sync-task` operation for routine teamwork updates instead of rerunning activation
or manually assembling a sequence of low-level commands. Keep the existing raw operations for
explicit lifecycle, submission, independent acceptance and maintenance actions.

| Action | Explicit input and effect |
| --- | --- |
| `prepare` | `contractApproved:true` and the complete approved `task`; atomically add and approve a bounded outcome. Candidate `eligibleRoles` do not create an executor. Dependencies may still prevent readiness. |
| `assign` | Require the [confirmed invitation](orchestration-cli.md#coordinated-execution) for managed delegation. Supply current numeric `taskRevision` and `approvalRevision`, actual registered `workerId`, caller-held `claimToken` and applicable `approvedResponsibilities`. Atomically grant and assign without implicit registration or spawn. |
| `report` | Current numeric `taskRevision`, actual `workerId`, `assignmentId`, `claimToken` and the milestone fields; route through its registered inline, read-only proxy or lead-recorded mode. Recorded work still requires `reportEvidenceRefs`. Direct workers use their own authenticated `report` transport. |

All three require the usual mutation envelope and current Lead credentials. Each commits one
SQLite receipt or rolls back entirely. Save the exact private request and its `operationId` before
calling; an uncertain response is not permission to create another operation ID. Retry only the
same request through the supported receipt flow, then read current state on conflict or revoked
replay. Do not blindly replay old dispatch or progress intents after a restore, transfer, scope
change or interrupted handoff. Keep unresolved synchronization as a concise, current item in the
existing Work record until actual Board state is reconciled; no background retry or second task list.

Use `help --operation sync-task` for the current shapes and `help --operation submit` for the
immutable string evidence fingerprint. The numeric `task.inputRevision` is a server-owned contract
counter, not a submission fingerprint. Dependencies use `{taskId, gate}` and acceptance check
references use `{checkId, taskId, submissionId}`. Approval, authorization to an executor, assignment,
submission and independent acceptance remain distinct facts even when routine commands are composed.
If the installed CLI lacks managed dispatch, preserve retained ownership and use only compatible recovery operations. Defer new delegated claims
and disclose the capability gap. Source edits never update the installed runtime or authorize installation.
An exact receipt retry returns historical success, not a fresh ready/running observation; read
current state before dispatching further work or relying on an old revision.

Create a new card when a new independently acceptable outcome, owner or required check appears,
before doing or dispatching that work. Report commands/tests and intermediate milestones on the
current card. Preserve an overall goal as context/dependency without leaving it falsely running;
one serial executor advances one current implementation card. A sole required independent checker
is a check gate, not evidence of parallel implementation.

### Task description on new cards

Give the card a short title and write its task introduction in `task.outcome`, which the dashboard
shows in the expanded detail. For small tasks, one sentence stating the intended result is enough.
For work that needs context, use short paragraphs or lines explaining why the work is needed, what
it covers, the expected deliverable, and how the Lead will tell it is done. Include relevant scope
exclusions or prerequisites when they change how the task is carried out. Reference the authoritative
plan or evidence through `sourceRefs` and `acceptanceRefs`. Put later updates and next checkpoints in
the progress fields. Apply this when creating new cards. Preserve historical descriptions and use
the ordinary amendment path only when a live task's approved contract actually changes.

### Forward-only Lead identity binding

New activation requests may supply `leadPrincipal: {hostId, agentId, evidenceRefs}` obtained from
actual native metadata. Its host and agent must match the bound session's host and main-session
IDs. Omitted identity remains unknown; a session label, actor alias or role is never independence proof.

For an already registered unknown inline Lead, explicitly call `bind-lead-principal` with the
current `expectedBoardRevision` and observed `principal`. This fills only the worker's future
identity, never changes role/capabilities/tokens/grants and never rewrites historical assignments,
submissions or check records. Existing allocations keep their holds and old unknown snapshots;
their execution and successful-execution receipt replays cannot become current merely by binding.
Use the existing stopped-owner `transfer` with current authorization to create a fresh allocation,
then a fresh submission and independently bound checks. Old checks remain tied to the old freeze.
Resume does not perform this repair automatically. A known principal cannot be replaced.

Principal evidence remains an authenticated Lead declaration of observed native facts. Matching
the stored session establishes internal consistency, not a host signature or cryptographic attestation.

## Protocol and source reconciliation

The execution protocol is schema 4. Migration is explicit: schema 3 to 4 requires the dedicated migration operation; historical schema 2 to 3 remains a separate legacy route. Restore-new-target preserves the backup schema. Never auto-migrate, reset, or relabel an older Board as schema 4. The 3-to-4 migration preserves declared eligible roles and named logical resource keys, and rebuilds legacy path-resource keys against the registered `main` checkout so they continue to conflict with new physical-path reservations. It invalidates pre-4 executor/evidence authority and revokes old grants; preserved contract data does not preserve stale authorization.

Canonical Board operations include `lead-inline-assign`, `lead-inline-report`, `lead-proxy-report`, `lead-record-report`, `workspace-register`, and `workspaces`. Use the current package's operation help for fields and invocation; this document states behavior and field contracts, not a substitute CLI schema.

## Source reconciliation

Use `source-check` for an authenticated, read-only candidate observation. Legacy string references remain explicitly `declared-unverified`; their presence is not filesystem proof. Typed references use `schemaVersion: 1`, a `kind` of `work` or `openspec`, `nativeTaskId`, and either `path` or `changeId`. A Work ID is a Lead declaration, not a parsed native task identity. OpenSpec requires its existing supported opt-in marker and an unambiguous native task ID; never create a marker just to make observation pass.

Review the actual authority before adopting a candidate digest. The Lead explicitly amends typed references with the observed semantic `expectedRevision`, approves the changed contract, reconciles the matched source, then grants execution. A hash is not user approval. Unpinned, changed, missing or ambiguous typed sources cannot authorize execution or accepted-result consumption. Reconcile observes actual files itself: caller-provided availability cannot override a mismatch. A negative reconciliation commits blocked/invalidation facts and retains existing allocations/history; it does not silently adopt a new pin, clear an owner or restore stale evidence. Normal OpenSpec checkbox progress preserves the semantic pin; changed wording or applicable source material requires reconciliation. Observations are bounded over the whole operation, including lineage: 32 typed references, 256 files, 1 MiB per file and 4 MiB total data read; after a limit, narrow the authorized source mapping rather than bypassing the cap. A single typed source, including an OpenSpec task's required snapshot, may exceed these limits; OpenSpec references have no generic file filter. Stop the affected claim and ask for a bounded mapping or design decision that preserves required source coverage; never truncate authority, hide files, switch to an opaque reference, or disable an active OpenSpec adapter just to fit the cap. Query candidates from a fresh checkout cannot reconstruct claims or acceptance.

## Operation boundaries

Use the operation boundaries below; every logical mutation must authenticate the actor and compare current board generation, task revision, active assignment/worker where required, caller-held current credentials, and a unique `operationId`. The same `operationId` with an identical request returns the original result; reuse with different request content conflicts. Current credentials may be reused across distinct operations until revoked. Stale generation, task, assignment, authorization, or credential is a conflict; never silently refresh it. The database records immutable audit history alongside current state.

| Operation | Authority and effect |
| --- | --- |
| `assign`, `record-dispatch`, `claim` | Use [managed dispatch](orchestration-cli.md#coordinated-execution) for new delegated work. Raw operations are transports for confirmed assignments, prior contracts and recovery. A worker may claim only its authorized package. Dispatch states are `planned`, `known`, `failed`, `unknown`; planned/unknown is not a created worker. Reconcile an unknown host outcome before retry. Bind every claim to current generation, task revision, assignment and credential. |
| `report`, `block`, `submit` | Current assigned writer reports its own progress, blocker or evidence against the current execution. Only progress reporting may change the active execution state; it cannot accept, close, release or broaden authorization. |
| `lead-proxy-report` | Lead records a readonly worker's report with both actual reporter and Lead recorder in audit history. The proxy worker has no board write credential and cannot gain write paths from proxying. |
| `ask` | Current assigned writer may ask only about its current task/assignment and current source/authorization revision. It cannot create a grant or change scope. |
| `inbox` | Lead-only read. Reading lists questions but does not consume, acknowledge, or answer them. `ack-inbox` is a separate explicit Lead mutation and audit event. |
| `answer`, `ack-answer` | Lead answers the current assignment-bound question; the current owner separately acknowledges the answer. An approval-dependent answer remains blocking through answer and acknowledgement. Only an explicit Lead resolution backed by the required approval/source reference and current approval chain may clear the hold; if scope or contract changed, amend and reapprove it, then issue a new grant. Do not resume work automatically. |
| `inspect`, `show` | `inspect` is a full diagnostic snapshot available only to an authenticated Lead. Workers and anonymous callers use compact scoped queries; they cannot use Inspect to bypass context bounds. `show` retrieves one explicit task; optional history is bounded and carries the read revision metadata needed to detect a concurrent change. |

Only a Lead-authorized `report` for the current executing assignment may restore the executing state after a resolved hold, and only after the required approval is resolved and acknowledged. Answering or acknowledging a question alone never resumes execution. An old `Return`/`Reopen` phase may permit a new write only through its Lead-controlled transition, with prior frozen evidence invalidated as specified; question handling cannot simulate Return/Reopen.

Authorization is versioned and bound immutably to the board generation, package, worker, and approved scope. A stale authorization or generation cannot be refreshed by a worker or silently reused. There is no TTL-based lease, timeout-based takeover, automatic liveness inference, or elapsed-time authority. Progress estimates are informational; conditions that need a human decision remain pending until the Lead records an explicit answer or approval.

Questions are tied to the current package, assignment, source/authorization revision, and blocked step. Keep a thread limited to tightly related questions; do not broadcast across the project. A question or answer does not grant new scope. An answer that needs approval remains `approval-pending` until the authorized Lead records that approval and the current owner acknowledges the applicable answer; it does not itself change permissions, source intent, acceptance criteria, or task state. Inbox queries return up to 10 items by default (maximum 50); current Status returns 20 items by default (maximum 100); the fixed pending-question threshold is 10 and has no initialization override. At that threshold the assignment latch pauses new assignments until the Lead resolves the backlog. This threshold is a pending-work latch, not a 10-question notification batch or a time budget. It does not limit or suppress host-provided automatic messages/inbox behavior. Human and manual acceptance gates remain independent of queue state.

Successful `report` and `block` actions set server-owned `lastReportAt` in all supported execution modes: direct, Lead-proxy, Lead-inline, and Lead-recorded. The Lead-recorded report uses `lead-record-report`; callers cannot supply the timestamp. Submission alone is not a report. Exact receipt replay and all other mutations leave it unchanged. When a compact task summary includes a legacy task with no value, it returns `null`; a public legacy snapshot may omit the field. The UI must present either form as unknown, not infer a time from an older timestamp.

## Status and maintenance

The read-only `Status` scheduling summary is computed for the requesting actor before task pagination and reports `totalTasks`, `readyTasks`, `stateCounts`, `activeAssignments`, and `unknownDispatches` within that actor's visibility. Workers receive `null` for `unknownDispatches`; the Lead receives the current count of unknown dispatch intents. This is an operational summary, not host capacity or liveness evidence: `hostCapacity` remains `null` for every caller, and a role match does not resolve an unknown dispatch. Keep the summary visible before the paginated task list so it remains useful when the current page has no ready task. It never creates assignments or schedules work.

Logical archive hides eligible work from default Status/Ready and browser views; explicit `show`/Lead `inspect` retain it. Unarchive is explicit and uses the current preview/classification/approval contract; reopen retains its normal gates and clears archived visibility. Neither operation erases history or shrinks SQLite. Revalidate current read/write scopes when claiming or transferring: a path that was safe before it existed can later become a link or alias. Queue checks do not lock the filesystem or prevent arbitrary direct writes.

For existing Board maintenance, begin with `maintenance-status` and `diagnose` for the explicitly selected Board. Use the existing preview and approval flow for each authorized archive, prune, restore, backup, or physical maintenance operation; do not invent a generic inventory action, run unattended cleanup, or infer deletion from age or space pressure.

## Failure, maintenance, and distribution

On database, integrity, backup, migration, generation, or schema uncertainty, fail closed: preserve the original database and recovery evidence, stop affected writes and claims, and have the Lead establish a safe continuation or recovery. Never delete and recreate, silently downgrade, auto-repair ambiguous state, release uncertain resources, or rebuild assignment facts from OpenSpec/Work. Maintenance and cleanup protect active assignments, dependencies, unanswered questions, evidence, idempotency records and recovery points. Use the following boundaries only when the current verified package advertises the operation; help supplies the wire fields, not authority to maintain a project.

| Operation family | Required boundary |
| --- | --- |
| `preview-archive` / `archive` | Explicit IDs, current classification, preview, revision and approval; `action: unarchive` uses the same reviewed contract. Unknown references remain protected. No automatic age-based deletion. |
| `preview-prune` / `apply-prune` | Only an approved exact prefix of transport change events. Preserve tasks, audit, receipts and protected references; older SSE cursors resync. Physical task deletion is unsupported. |
| `checkpoint` | One PASSIVE observation; actual busy/deferred counters, no business receipt. Never delete WAL/SHM files to force it. |
| `compress-backup` / `decompress-backup` | Closed independent backup only, pinned hashes, bounded expansion, integrity/identity verification and a new destination. Original retained; no compression of a live DB. SQLite inspection uses private copies so it cannot create sidecars beside the sealed source. |
| `preview-vacuum` / `vacuum` | Current Lead and active maintenance session; explicit stopped-writer/service evidence, zero retained holders, matching verified backup, window approval and fresh space checks. Space is observed, not reserved. Preview hashes exclude changing time/space observations. |
| `resolve-maintenance-operation` | Unknown VACUUM remains pending and blocks retry/exit. Only an explicit matching stopped-process observation plus actual integrity checks can abandon it; this does not certify completion, and the old operation ID remains retired. No automatic takeover or retry. |
| `restore` / `restore-migration-backup-2-to-3` | New target only. Ordinary restore-new-target preserves source schema; current restore is schema 4. Historical schema 2 uses the explicit 2-to-3 conversion route, and schema 3 requires an explicit 3-to-4 migration. Neither migration runs automatically. Verify backup authority/hash and retained allocations, rotate generation, revoke obsolete execution authority and require reconciliation. Never inherit an old maintenance session as current permission. |

Archive/prune/schema transitions use atomic business receipts. Checkpoint and backup compression/expansion return `receiptCommitted: false`; repeated IDs are not exactly-once guarantees for physical filesystem effects. Existing destinations conflict. After a lost response, inspect retained artifacts and hashes before deciding on another attempt. VACUUM commits a durable start before the physical call and records its observed final result afterward; interruption between them remains unknown. A nonzero CLI exit can accompany a retained failed maintenance receipt, so preserve that result rather than retrying it blindly.

Protect generated local scopes before disk writes. In Git projects initialization can append the portable `_work/` directory rule after checking for conflicting content and policy. Write authority remains limited to the declared session or task; existing effective in-project literal policy may be reused. Existing-board maintenance/restore and their output scopes are audit-only and must already be protected. An authenticated ordinary backup can protect its new bounded Work destination. Custom paths need an effective literal policy; global/private excludes and wildcard-only coverage are insufficient. Stop for tracked/include conflicts without untracking. Non-Git projects are not initialized as Git. These checks complement [artifact protection](generated-artifacts.md), not permission to modify arbitrary ignore policy. Private inspection scratch is cleaned on normal success/rejection; forced termination can leave a private directory, never authority to scan/delete unknown temporary files.

The installable Skill runtime is a generated package artifact, not hand-maintained source. Deployment consumes the selected GitRef's already-built runtime only after validating the source/runtime manifest and artifact correspondence. The payload-only deployer remains offline and never executes a selected GitRef build or acquires dependencies. Full install/update prepares required dependencies under the installation guide; Board activation itself never installs them. Unknown or mismatched artifacts fail closed; deployment does not delete or migrate project queue data. Runtime availability, command names, query bounds, and supported platforms are limited to facts verified by the current implementation and packet, not examples or planned work.

When running the package test suite against `CurrentPayload`, provide `-TaskBoardManifestSha256` and `-TaskBoardAppSha256` using hashes approved after review of that candidate payload. Do not derive expected hashes automatically from unreviewed source; see [setup and diagnostics](../../../docs/setup.md) for the opt-in runner command.
