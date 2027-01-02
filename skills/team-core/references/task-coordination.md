# Task visibility and coordination

For an active [improvement objective](improvement-loop.md#checkpoint-and-resume), show the current investigation and outstanding coverage in the existing progress report.

## Default activation checkpoint

Apply the [development observer](#development-observer) to authorized execution, including single-Agent work. Planning, ordinary questions and standalone consultation or review remain exempt unless the user requests a view. Reassess when authorization changes. A child inherits the main session and never opens its own panel.

### Development observer

This section owns the default presentation policy. Use the installed, explicitly enabled observer when available. Resolve installation and project restrictions and the user's current choice before requesting a view. Respect opt-out. Auto, manual and off control presentation independently of execution coordination. An explicit close or a queued/unknown first request does not authorize another automatic opening.

At execution start or resume, the current main Lead calls the available `team_observer` `ensure_view` with `projectRoot` (absolute launch directory), `projectName`, `sessionName`, bounded `title` and `taskId`, `execution:true`, `child:false`, and truthful `coordinated` and `existing` flags. All observer tools bind to the host thread. Omit the optional `sessionId` cross-check when unknown. Never guess identity or reuse another session's view. Provide a presentation override only when authorized. A requested reopen may use `reopen:true`.

Supply verified `hostId` and `projectId` whenever available. They are required before claiming for coordinated or retained work and even for solo work when `_work/task-board/sessions/v1` exists. Match the current thread in host metadata (e.g. Codex `list_threads`). Use `existing:true` only for retained v1 work on this task in this exact session. Use `existing:false` for a verified new task. Other boards, an Observer registration, a panel or a retry do not establish retained work.

Treat `RECONCILE_EXISTING_BINDING` as unresolved ownership independent of presentation. Verify the exact host, project and thread with the read-only `session-path` lookup and check any matching legacy task before dependent dispatch. Retry `ensure_view` once with corrected evidence, without reopening the panel. Never clear a flag to bypass unknown ownership. Honor `execution:legacy` or `execution:coordinate` through the [existing activation entry](#unified-activation-entry). A `direct` result grants no authority. A sibling card never selects a route. For `checkReservations:true`, or when observation is off or uncertain, inspect current holds and pending invitations before overlapping writes. Continue independent work only after excluding conflicts.

For `shouldOpen:true` with a valid returned loopback URL, immediately request the current session's right-side panel using `open_in_codex` with `placement:right` and a browser target. Record the observed result with `report_view` for the same project and session, using `queued`, `opened`, `failed` or `unknown`. Queued and unknown do not prove the user saw the panel. Continue the work without waiting for display. Do not retry an uncertain request or reopen on child dispatch, status updates or routine resume. Provide a safe returned link when the host cannot display it and state the limitation once.

When `ensure_view` already confirms `authority:task-board`, skip `report_task` and read the bound Board. Connection, presentation, evidence and resource release are separate observations. A verified `LEGACY_AUTHORITY` with `authority:task-board` is a successful no-op. Read progress from the bound Board. Do not retry the report or create a direct copy. Missing or unreadable task identity still requires reconciliation.

For direct observations only, use `report_task` at meaningful milestones with the same project, session and task identity, a readable title and role, actual status, progress and next step. Include manual start/action/expected/pending and authorized references when available. Send only approved concise summaries and safe previews. Never send credentials, private reasoning, raw tool arguments or source contents. A stopped agent or completed tool call does not prove task success. Use actual test or acceptance evidence; mark unknown otherwise. For coordinated work retain one stable task ID from request to claim. The observer may display a waiting placeholder, but only Board operations supply progress, acceptance or release.

If the user asks to stop observing this session, call `stop_observing` with the project root and session ID. Resume only on explicit request through `ensure_view` with `resume:true`. Closing a panel alone does not revoke collection. Observer failure never blocks independently safe work. If no Observer opt-in is confirmed and the MCP is unavailable, preserve the installed v1 record-only presentation convention. Do not automatically open the legacy dashboard. For an enabled Observer that fails, disclose the visibility limit and continue independently safe serial work where permitted. New concurrent work uses coordinated execution. Retained tasks keep their original coordination protocol. Unknown ownership or conflicting scopes stop affected writes until reconciled. Never invent progress or create extra cards for a serial Lead. Reuse one task card and report actual milestones. Do not install, register or trust hooks, change permissions, or start a background service on the user's behalf. Missing observation does not grant write authority or remove existing coordination constraints.

### Coordination and legacy compatibility

Use the coordination protocol when actual concurrent ownership, a required independent gate, or retained work needs it. Preserve claims, scope checks, evidence freeze, human decisions and safe release. A healthy observer can display a blocker before a claim succeeds. Direct serial work needs no legacy request, grant or claim solely for visibility. Existing work remains bound to its original protocol until a safe explicit handoff. Never dual-write or reset old records.

## Unified activation entry

Choose the work owner **before** activation. Use the [split decision](orchestration.md#split-decision) before reserving paths. Retain a single authority for each task.

| Actual situation | Action |
| --- | --- |
| Direct work with no retained claim or required coordination | Observer only. Respect opt-out. Keep one task card with actual milestones. Never invent progress. |
| New coordinated session | Verify [main-session identity](board-operations.md#main-session-binding-and-labels). Bootstrap with a real, narrow Lead integration or coordination assignment. Never claim the children's destinations. An active bootstrap occupies the Lead. Finish and release it before declaring the Lead free for a package. |
| Lead-owned work or resume | [Lead activation](board-operations.md#unified-activation-entry) uses the retained private request. `-TaskPath` selects a new **Lead-only** outcome. Require actual execution read-back. |
| Delegated work, including an independent check | [Prepare and dispatch](orchestration-cli.md#coordinated-execution) with the approved roles. Never use Lead activation for this package. |
| Serial work grows | Freeze affected paths and stop their writers, amend the existing scope or release stopped work and redispatch with renewed approvals and grants, then verify released reservations before dispatch. Keep unaffected work live. |
| Missing prerequisites or `activation-pending` | Preserve the existing Board. Unknown ownership or conflicting scopes stop affected writes. Report the blocker and next step. Do not fabricate assignments. |

Use [Board operations](board-operations.md) for credential transport, schema, commands and maintenance. Load [legacy display](board-presentation.md) only on an explicit panel request, supported recovery or hook setup. Never dual-write automatic presentation.

## New-instruction synchronization checkpoint

For active coordination, synchronize through authenticated operations on each new instruction, including mid-turn, before dependent work. For observation alone use [milestones](#development-observer) without queue cards.

- Give a new independent outcome its own bounded card. Approve only authorized scope.
- For the same outcome keep the same task ID and history. Amend changed contracts, reconcile and renew approvals and grants before resuming. Progress never grants authority.
- Reflect priority changes in focus and next checkpoint. Answer a status-only question without creating work or switching focus. Preserve in-flight facts on pause or cancellation.
- Require verified read-back of task, executor, state, phase and next step. On failure disclose pending synchronization and apply safe degradation.

Only assign the Lead to authorized Lead-inline work. Verify actual assignment and first milestone. If `taskExecution` is `not-resumed`, report the task blocker separately from viewer errors. An enabled viewer grants no claim. Reconcile `SCOPE_CONFLICT` against actual reservations and stopped writers before retrying.

Repeat on meaningful phase changes, child handoffs and final delivery. Keep one task authority.

### Executor focus and truthful progress

Mark only actual work running. Keep future tasks unclaimed. On switching, record the real waiting reason or safely release after confirming writes and processes stopped. Retain other reservations until safe release. Resume via authenticated report or reassignment.

Multiple running cards need distinct live executors or evidenced concurrent operations, such as a running build with a recorded owner and checkpoint.

### Delegated work visibility

For each delegated gate on an enabled Board create a separate check task before spawn or follow-up. Likewise bind other distinct outputs to bounded tasks. Reuse the same main-session Board and link related task IDs, frozen revision, scope and expected result. Avoid circular dependencies.

Follow the [dispatch loop](orchestration.md#dispatch-loop). The session Board is the user's single observation surface and its storage remains authoritative for coordination records. The Lead performs actual native dispatch, then binds the actual host handle and requires verified read-back of task, executor, state and next step. The view does not launch agents or gate independently safe direct work. Preserve uncertain invitations for reconciliation.

An independent checker may be the only active child. Explain the gate on the card and in the update. Show the Lead as waiting unless actually advancing distinct work. For omitted history report the gap and observed result, do not backdate dispatch or invent or repeat work to fill a card.

### Previous-task reconciliation

When starting or resuming an authorized execution turn on an existing Board, take a bounded pass
over the current session's unresolved work. Start with the previous handoff and the cards that can
affect the new work: running or submitted cards, blockers, dependencies, and retained allocations
or cleanup. Read current `status` and targeted `show`/history as needed. Compare them with the
actual outputs, acceptance evidence and owner or host information. Recheck affected cards at
handoff. Ordinary status questions and unrelated archives do not require this execution pass.

| What the evidence establishes | What the Lead records |
| --- | --- |
| Work finished, but its card did not advance because a report or transition was missed | Repair the existing card through its supported report, submission and acceptance steps using the real executor and available evidence. Close only after all due gates pass. If a required check, valid submission or authority cannot be established, record the missing item and who can resolve it. |
| An authorized decision dropped or superseded the work | Use `cancel` on the existing card with the current revision and a reason that identifies the decision and any follow-on task. The standalone dashboard puts it under **已放弃**. Preserve history and check affected dependencies; cancellation does not satisfy a dependency or prove cleanup. |
| Work is still needed | Preserve its real state. Identify the current executor if active, or the blocker, missing input or next activation trigger if waiting. Reuse the same card when work continues. |
| The evidence is insufficient | Keep the recorded state and identify the missing evidence or decision in the current handoff. Age, silence or a new priority alone cannot justify closure, cancellation or resource release. |

On canceled or stopped work, check both assignment and resource ownership. Use `release` only
after confirming writes and related processes have stopped. Read back the card and allocations
before claiming overlapping work. If canceled work is later explicitly approved again, create a
new bounded task linked to the old card and retain the original cancellation. Apply changes only
with current Lead authority on this Board. Keep the pass focused on the work at hand, with no
global sweep or bulk reclassification of historical cards.

### Related-task closeout

At handoff and delivery revisit related task IDs, including prior fixes affected by later installs. Update factual progress and pending items via supported operations. Preserve immutable submissions. If a submitted task needs correction, use authorized Return/report/resubmit with valid ownership, or report the gap. Never edit SQLite directly or reopen for cosmetics.

Separate source, tests, review, publication, installation, loaded behavior and manual acceptance. Close only outcomes satisfying due gates. Keep unverified acceptance pending with an owner and next trigger. Never create work solely to clear badges.

Before handoff or overlapping work inspect active assignments, reservations and cleanupPending, including missed reports. Closure alone never releases ownership. Confirm writes and processes stopped, Release where applicable, then verify by read-back. Pending manual acceptance can remain submitted without retaining resources. Keep active or uncertain allocations with owner and checkpoint. Report cleanup separately.

## Executor identity, Lead-inline work, and registered workspaces

For schema 4 and upgrades see [Board operations](board-operations.md#protocol-and-source-reconciliation). Distinguish executor from recorder. `direct` runs under a worker grant. `lead-inline` uses the actual Lead's `leadId` for explicitly authorized self-work. `lead-proxy` records a read-only role's findings through the Lead. `lead-recorded` records a production worker's evidence through the Lead. Neither delegated mode grants database access to the worker.

Do not fabricate independence or runtime identity. Label Lead checks self-check. Preserve unknown role, model and effort as null. Use observed `principal` fields (`hostId`, `agentId`, `evidenceRefs`) for server-derived `executorKey`. Declare `requiredSkills[]`, `responsibilities[]`, `allowLeadInline` (default false on add) and `workspaceId` (default `main`). Scope accepts strings or `{workspaceId, path}`. Source references may specify workspaceId.

Declare independent check IDs and kinds. Use `team-reviewer` for `independent-review`, `team-ai-tester` for `independent-evaluation`, and either Tester for `independent-test`. Bind the exact frozen subject. Each ID in `checkResults` needs its own closed task and current accepted submission from a matching registered role and known principal distinct from the producer, excluding aliases and Lead-inline. Group cases before approval. The same tester may perform separate runs unless explicitly prohibited. Checker evidence links are not graph edges. Reopening or invalidating a checker withdraws producer and downstream eligibility until renewed acceptance. Preserve history.

Register up to 100 workspaces including main. Verify additional linked worktrees by common Git directory and `git worktree list` membership. Reject clones. Revalidate registry and source bindings at claim and replay. Multi-workspace direct execution requires actual process CWD in the bound checkout. Retain legacy main-only semantics except for [explicit shared writers](orchestration-cli.md#delivery-fields), whose direct workers also prove the checkout CWD.

For [authorized local workspace operations](orchestration-cli.md#managed-workspaces) confirm the actual Git outcome separately from the Board receipt. Physical aliases conflict across checkouts. Logical resources are global. Enforce scope, grants, reservations and evidence against the registered workspace snapshot. Checkouts do not isolate OS permissions. A cross-checkout read needs a managed invitation. Release stopped work and redispatch for a different owner. Follow [dispatch pinning](orchestration-cli.md#check-and-retire-workspaces) for read and write roots.

## Sources of truth

Keep requirements, design, tests and acceptance at their established authorities. For opted-in OpenSpec use `tasks.md` as the sole implementation list. Map IDs without editing checkboxes or implying automatic synchronization. Otherwise keep the current Work record. Use the existing packet for human evidence.

Store assignment history, claim and grant versions, reservations, phase, blockers, questions, references and audit in the queue. Never reconstruct ownership from a task list or duplicate it in a dashboard.

Use [source reconciliation](board-operations.md#source-reconciliation) when adopting or changing typed inputs.

## Package and assignment rules

Only the Lead approves the package, scope and authorization changes. Record outcome, source revisions, acceptance, dependencies, eligible roles and workers, paths, resources and integration owner. Verify current grant, identity, checkout, dependencies, conflicts and capacity before claiming.

`planned` awaits approval. `ready` is derived for an unclaimed `open` task with current input, decisions, resources and eligible grant. It proves neither host capacity nor assignment. The Plan lane may include unknown readiness. Inspect the reason. Claim or assignment starts `running`.

Keep one current Lead and one owner per shared contract and concrete write path. Dispatch independently ready packages under the [orchestration contract](orchestration.md). Observe [file ownership](file-ownership.md) for path-level freezes and safe writer transfers. Board state never launches an agent or authorizes restructuring unrelated code.

Read-only Architects and Reviewers report via the Lead, preserving actual reporter and recorder. Simulation actors receive only their case packet, without Board state, queue questions, other cases or scoring criteria. The outer Lead records facts separately from product acceptance.

## State, questions, and safety

Use `accepted-result` for production dependencies. This requires a closed, still-valid result. A `submitted` writer is not accepted. Only explicitly scoped checks may use `frozen-submission`. Limit every eligible role to `team-tester`, `team-ai-tester` or `team-reviewer` with Lead-inline disabled. Independent checks require exactly one frozen subject and only roles matching their kind. Use accepted results for their other prerequisites. A checker role does not authorize implementation changes. A test report can itself be an accepted input. Any consumer using the implementation must also declare its producer’s `accepted-result` directly. Reconcile incompatible historical tasks before continuing, preserving prior evidence.

Only the Lead closes work after applicable gates. Stop affected work on input changes, reopening, cancellation or returned implementation. Reconcile invalidated evidence. Only the Lead may change authorization, release, cancel, reopen or transfer. For goal packages use stopped release and fresh selection instead of manual transfer. For retained transfer confirm writer and process stop, invalidate the old assignment and record the successor atomically. Silence or elapsed time never releases ownership.

Ask about the current assignment and blocked step only. Preserve question holds until resolved, acknowledged and explicitly resumed. Follow [operation boundaries](board-operations.md#operation-boundaries) for authority, transitions, questions and reporting.

## Queries and context

For discovery before grants and single-step invitations use the [Lead command guide](orchestration-cli.md#schedule-and-dispatch). `schedule` provides choices. A planned invitation confers no assignment or write access.

Compare the same task across Lead `show`, `status` and the observer. `dispatchState` describes the queue, while readiness checks an actual grant. A managed invitation can be awaiting pickup without a running worker. A raw log alone cannot establish a managed invitation. After cancellation, check both retained reservations and unclaimed dispatches. Resolve a pending host attempt by its original ID with evidence. Releasing a reservation does not withdraw an invitation. If coordination ends before a task exists, explicitly recheck the task identity and scope before returning to direct observation.

Use bounded Ready, Status and current-task summaries filtered to actual grants, assignments and direct dependencies. Paginate with cursor/`hasMore`. Request history by task ID (20 default, 100 maximum), checking revisions. Reserve full Inspect for authenticated Lead diagnosis. Never load browser snapshots or SSE into Agent context automatically.

For an assigned package, read the current assignment, its accepted brief, and only task-relevant sections of its linked authorities and references. Reuse still-valid accepted context; fetch more when scope, evidence, or an observed mismatch requires it. Do not sweep every linked document by default, impose a hard token cap, or require a second context ledger.
