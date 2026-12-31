# Task visibility and coordination

## Default activation checkpoint

Apply the [development observer](#development-observer) to authorized execution, including single-Agent work. Planning, ordinary questions and standalone consultation or review remain exempt unless the user requests a view. Reassess when authorization changes. A child inherits the main session and never opens its own panel.

### Development observer

This section owns the default presentation policy. Use the installed, explicitly enabled observer when available. Resolve installation and project restrictions and the user's current choice before requesting a view. Respect opt-out. Auto, manual and off control presentation independently of execution coordination. An explicit close or a queued/unknown first request does not authorize another automatic opening.

At execution start or resume, the current main Lead calls the available `team_observer` `ensure_view` with `projectRoot` (absolute launch directory), `projectName`, `sessionName`, bounded `title` and `taskId`, `execution:true`, `child:false`, and truthful `coordinated` and `existing` flags. All observer tools bind to the host thread. Omit the optional `sessionId` cross-check when unknown. Never guess identity or reuse another session's view. Provide a presentation override only when authorized. A requested reopen may use `reopen:true`.

Supply verified `hostId` and `projectId` whenever available. They are required before claiming for coordinated or retained work and even for solo work when `_work/task-board/sessions/v1` exists. Match the current thread in host metadata (e.g. Codex `list_threads`). Use `existing:true` only for retained v1 work on this task in this exact session. Use `existing:false` for a verified new task. Other boards, an Observer registration, a panel or a retry do not establish retained work.

Treat `RECONCILE_EXISTING_BINDING` as unresolved ownership independent of presentation. Verify the exact host, project and thread with the read-only `session-path` lookup and check any matching legacy task before dependent dispatch. Retry `ensure_view` once with corrected evidence, without reopening the panel. Never clear a flag to bypass unknown ownership. Honor `execution:legacy` or `execution:coordinate` through the [existing activation entry](#unified-activation-entry). A `direct` result grants no authority.

For `shouldOpen:true` with a valid returned loopback URL, immediately request the current session's right-side panel using `open_in_codex` with `placement:right` and a browser target. Record the observed result with `report_view` for the same project and session, using `queued`, `opened`, `failed` or `unknown`. Queued and unknown do not prove the user saw the panel. Continue the work without waiting for display. Do not retry an uncertain request or reopen on child dispatch, status updates or routine resume. Provide a safe returned link when the host cannot display it and state the limitation once.

Use `report_task` at meaningful milestones with the same project, session and task identity, a readable title and role, actual status, progress and next step. Include manual start/action/expected/pending and authorized references when available. Send only approved concise summaries and safe previews. Never send credentials, private reasoning, raw tool arguments or source contents. A stopped agent or completed tool call does not prove task success. Use actual test or acceptance evidence; mark unknown otherwise.

If the user asks to stop observing this session, call `stop_observing` with the project root and session ID. Resume only on explicit request through `ensure_view` with `resume:true`. Closing a panel alone does not revoke collection. Observer failure never blocks independently safe work. If no Observer opt-in is confirmed and the MCP is unavailable, preserve the installed v1 record-only presentation convention. Do not automatically open the legacy dashboard. For an enabled Observer that fails, disclose the visibility limit and continue independently safe serial work where permitted. Existing tasks and new concurrent work still require the legacy coordination protocol. Unknown ownership or conflicting scopes stop affected writes until reconciled. Never invent progress or create extra cards for a serial Lead. Reuse one task card and report actual milestones. Do not install, register or trust hooks, change permissions, or start a background service on the user's behalf. Missing observation does not grant write authority or remove existing coordination constraints.

### Coordination and legacy compatibility

Use the legacy coordination sections below only when actual concurrent ownership, a required independent gate, or retained legacy work needs the task protocol. Preserve its claims, scope checks, evidence freeze, human decisions and safe release. A healthy observer can display a blocker before a claim succeeds. Direct serial work needs no legacy request, grant or claim solely for visibility. Existing work remains bound to its original protocol until a safe explicit handoff. Never dual-write or reset old records.

The sections that follow describe the legacy task coordination protocol and its optional dashboard. Its activation, synchronization, assignment and recovery rules apply when that protocol is in use. The legacy launcher may return record-only and external presentation. Use its `-LegacyPanel` path only for an explicit legacy panel request. Its authentication, preservation and conflict protections remain in force. The observer policy above governs new automatic presentation.

## New-instruction synchronization checkpoint

This section governs active legacy coordination. For observation-only work, update meaningful milestones through [the development observer](#development-observer). Do not create queue cards solely to display progress.

Apply this checkpoint on every new user instruction, including messages received during an active turn. Classify the delta against the current authorized outcomes and synchronize the enabled Board through its authenticated operations before dependent work:

- A new independent outcome gets a separate bounded task card on the same main-session Board. Approve and assign only the work actually authorized; do not hide a second user task inside an unrelated card.
- A refinement of the same outcome keeps the same task ID and history. If the approved contract changes, use Amend, reconciliation, approval and grants as required before affected execution resumes; a progress report cannot amend authority.
- A priority change updates the active focus and next checkpoint. A status-only question receives the current factual status without creating another task or restarting work. Cancellation/pause follows the existing safe lifecycle and preserves in-flight facts.
- Before continuing, use a verified read-back to confirm the task identity, actual executor, state, phase and next step. If synchronization fails, report the exact pending condition and follow safe degradation; do not report that the task is reflected on the Board when only a command was attempted.

When the Lead starts materially advancing a ready task, complete its Lead-inline assignment and
record the first actual milestone. Add, approve and grant can leave a card ready with no executor.
If read-back still shows ready/open while work is underway, resume the same task's missing
assignment or report through the supported path. When safe synchronization remains unavailable,
state which step is pending and that the dashboard will not show the work as running.
Check `taskExecution` as well as `state`: an enabled Board can return `not-resumed` for its task.
Report `taskBlockReasonCode` or the task-level `reasonCode` separately from viewer errors. On
`SCOPE_CONFLICT`, reconcile the conflicting reservation and its actual executor before retrying
the same task. Release only when stopped writes and processes are confirmed, or use a genuinely
separate approved scope for independent work.

Task synchronization is a database operation. The external dashboard refreshes on committed changes. Apply the same checkpoint after a child handoff, a meaningful phase change and before final handoff. Keep one task authority; do not create a second checklist or update after every shell command.

### Executor focus and truthful progress

Task state must reflect actual execution, not merely unfinished ownership. For one serial executor, show only the task currently being advanced as running. Keep not-yet-started work open/planned without claiming it. When switching away from an already assigned task, explicitly record a waiting phase and blocked reason such as waiting for the Lead's current priority, or safely Release after confirming stopped writes/processes. Retain reservations until safe release; never invent an external technical blocker. Resume through the ordinary authenticated report/reassignment conditions when actual work restarts. A brief status reply does not require changing focus.

Multiple running cards require genuinely concurrent work by distinct actual executors, or explicitly evidenced concurrent operations with clear ownership. Several task titles, role labels or intentions do not prove parallel execution. An asynchronous test/build can remain running while the Lead handles independent work only when that process is actually running and its status/checkpoint is recorded. Do not create a child merely to justify two running cards.

At the checkpoint use the [split decision](orchestration.md#split-decision) before reserving broad scope. Record the next unblocking event for serial work. Apply [delegation necessity](role-routing.md#delegation-necessity-checkpoint) and the [dispatch loop](orchestration.md#dispatch-loop) as capacity and dependencies change. Mark running only after confirmed dispatch and assignment. Silence supplies no liveness or transfer evidence.

### Delegated work visibility

On an enabled Board, create a separate check task for each delegated independent gate, and a separate bounded task for other delegated outputs, before spawn or follow-up that starts/resumes that work. Keep it on the same main-session Board and link the related task IDs, frozen input/evidence revision, scope and expected result. Use existing dependency and verification contracts where applicable; do not introduce circular dependencies or duplicate the authoritative implementation checklist. One user outcome may have an execution card and a check card; agent count alone does not require splitting a serial Lead task.

Before dispatch, approve the bounded work and prepare the actual known worker's authorization, or retain a planned dispatch when the host handle is not yet known. After host confirmation, bind the actual host handle and selected role to the task, register/grant/assign using the existing execution mode, and perform a verified read-back of task, executor, state and next step before dependent work. Unknown role/model telemetry remains unknown. A planned or uncertain dispatch is not a running child. Read-only checkers use Lead-proxy reporting; neither a role label nor the Lead recorder may replace the actual checker identity.

A required independent gate may be the only active child. Explain the gate on its check card and in the Lead update; do not call this parallel implementation. If the Lead only waits for the check, record the parent task's waiting phase/reason through its valid lifecycle instead of claiming ongoing Lead implementation. If the Lead has real independent work, show its own task and distinct scope. Do not spawn a child to fill a card. When historical work was omitted, record the omission and the actual observed outcome; do not backdate dispatch, fabricate an assignment, or replay a completed check solely to make the Board look complete.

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

At meaningful handoffs and before final delivery, revisit the related task IDs already linked by source, dependency or check evidence, including earlier repair cards affected by a later install. Update completed facts, obsolete next steps, blockers and remaining acceptance through supported lifecycle operations; a later closed delivery card does not update an earlier card automatically. Preserve immutable submissions and historical evidence. If a submitted card needs a new factual report, use its valid Return/report/resubmit path only with applicable ownership/resources, or retain a reconciliation gap; never edit the database directly or reopen work merely for cosmetic consistency.

Keep source/test/review success, publication, installation verification and manual acceptance distinct. Close only the bounded outcome whose due gates actually passed. For unobserved acceptance, retain its pending state with an owner and next trigger; installation success cannot prove that an old chat loaded new rules. Do not require a fresh verification task solely to remove a pending badge, and do not make a status question create new execution work.

For each completed or submitted task whose executor has stopped, inspect active assignments, reservations and cleanupPending before final handoff or before claiming overlapping follow-up work. This includes work that finished outside the Board while its card remained running. Confirm the relevant writes and processes have stopped, then use Release where applicable and verify the resulting ownership/cleanup state by read-back. Acceptance/Closed alone does not release allocations. Pending manual acceptance can remain submitted after safe release; it does not require retaining write resources while awaiting a future observation. Keep a genuinely active or uncertain allocation, explain its owner and next checkpoint, and never infer stopped work from silence or release unrelated tasks. Final handoff reports unresolved acceptance and cleanup separately.

## Standalone browser dashboard

The user can launch the dashboard in a normal PowerShell terminal after installing the Board runtime:

```powershell
& "$HOME/.agents/skills/team-core/scripts/task-board.ps1" -BoardArguments @(
  'dashboard', '--project-root', '<absolute project checkout>',
  '--project-root', '<another checkout>', '--port', '43180'
)
```

Open the local URL printed by that process. The browser establishes view access automatically on the same origin. Only register project data that may be viewed from this machine. Project roots are explicitly selected by the user at launch; the dashboard discovers bound session databases only under their canonical Board directories. It uses one loopback listener and does not start Agents or claim tasks. Closing or stopping the viewer leaves task recording available. “Running” reflects recorded task state; the viewer does not observe host presence.

### Manual confirmation in the standalone dashboard

When only the user's manual acceptance remains, submit the actual result, finish the applicable
software and independent checks, then use the Lead-only `request-manual-acceptance` operation.
Use `help --operation request-manual-acceptance` for current inputs. Prepare the current result with
its verification references and applicable independent check bindings. Include `guide` for new
requests so the user can start from the card. In `guide.setup`, state the actual entry point,
account or data needed, when applicable. Use one to eight `guide.steps`, each with the user's
`action` and observable `expected` result. Each step should be concrete enough for a person
without implementation context. Keep file links for supporting detail. If the instructions are
too long for a card, put the complete procedure in the verification guide and make the inline
steps sufficient to start and recognize the expected outcome. A prepared final result appears as
**待人工确认** in **需要人工进行**. A legacy `awaiting-manual-acceptance` label or a stale
preparation still needs the Lead to prepare a valid result from real evidence. Keep that work in
the Agent queue and retain the same card.

The user can open a prepared card and select **确认完成**, or drag it to **已结束**. Both actions
confirm the same exact result. Separately recheck and release stopped execution's reservations
under the normal cleanup rules. A manual decision cannot submit work, satisfy a technical check,
release a running process, modify scope, or authorize work on another Board.

If a person needs to act before the task can continue, use the Lead-only
`request-human-step` operation. Select `verification` (待人工核验), `test` (待人工测试), or
`operation` (待人工操作), identify who should act, and record the concrete action and what
to observe or return. Use current task and Board revisions from the CLI. Safely pause the
current executor before placing active work in the human column. Keep the real assignment,
dependencies, technical blockers and reservations. For an ordinary technical check that an
Agent can run, keep the card in the Agent queue.

For `verification`, name the exact screen, artifact, or sample and the version or reference needed
to locate it in `instruction`. Define the overall pass condition in `expected`. Supply `guide.steps`
in order, each with an `action` and an observable `expected` result. Use `guide.setup` for any
prerequisite. In `resultPrompt`, say which actual values, observations, or evidence references to
return, including what to record if a check fails. For example, identify sample order A-17, explain
where to compare its two dates, and ask for both observed values and a screenshot link if they differ.
Older cards with only the original instructions still display them.

The person enters the observed result and selects **提交结果**. Record failures and partial
results as they were observed. This returns the same task to the Agent queue without starting
it or accepting the whole task. The Agent reads the result, checks its assignment and remaining
dependencies, and reports actual resumption through the usual lifecycle. Prepare final human
confirmation separately when the current frozen result satisfies the remaining gates.

Agents use the normal activation wrapper and coordination CLI, with no dashboard credential or viewer process dependency. An activation failure may include a bounded `diagnostic` (phase, operation, path category) and verified completed steps. A viewer failure is reported separately from recording or authority failures.

## Unified activation entry

This entry is for legacy coordination and retained tasks. The [development observer](#development-observer) can start independently of this entry and must not require a task claim.

At an authorized execution start or resume, use [activate-board.ps1](../scripts/activate-board.ps1) instead of assembling ad-hoc initialization and service commands. Reassess when discussion or planning becomes execution, including in an old chat. Reading this reference, successful help, or runtime-doctor is not activation. Require the actual `enabled`, `exempt`, or `activation-pending` decision, reason and next step; do not silently continue after a probe-only success. The Lead determines exemptions before invoking the execution entry; a pending/exempt result grants no additional authority.

Invoke the installed script with `-ProjectRoot <target-project>` and send bounded JSON through stdin; use `-Help` for its request fields. The request uses `action: activate` or `resume`, `executionApproved: true`, reliable current `sessionProfile` metadata, the actual `actorId`, an explicit approved `task` contract, and caller-held `leadToken`, `claimToken`, `serviceControlToken`. Source/acceptance references and exact scopes come from the approved work, not invented defaults. Preserve the same task ID and credentials across retries. Use a new task ID for a new outcome. A progress-only card with empty write scope does not replace production assignment/resource ownership. Keep credentials in the existing private handoff, never chat, arguments, task text, operation journals or normal logs. Titles, session age and hook events do not establish user approval. The helper records an initial real milestone; later milestones, submission, resource release and acceptance still use the existing authenticated Board operations rather than automatic closure.

### Preparing a complete request

For a **new outcome on an existing Board**, reuse the private authority but select new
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
Inspect the blocking reservation and apply [related-task closeout](#related-task-closeout)
before retrying the same task. If the service itself remains pending, its failure is
reported separately from `taskBlockReasonCode: SCOPE_CONFLICT`.

Complete this caller sequence before dependent work, rather than repeatedly sending an incomplete request:

1. Resolve fresh native main-chat, host and project identity. When available, `CODEX_THREAD_ID`/`CODEX_SESSION_ID` are lookup hints to verify against native chat/project metadata, not substitutes for the full profile or permission to use a child's ID.
2. Check for retained Board/request state. Reuse and authenticate an existing private handoff; only a genuinely new scope may run `prepare-request` to generate its credentials. Missing first-use tokens are not an unavailable runtime or a reason to ask the user to invent secrets.
3. Supply the approved task using `task.scope.read` and `task.scope.write`; `task.writeScope`/`task.readScope` are rejected rather than silently becoming a progress-only card. Never erase a production scope to make activation pass.
4. After `prepared`, invoke the returned private file with `-RequestPath`. Read the structured result: exit code 0, `ok: true`, and `prepared` do not mean `enabled`. Resolve listed request errors with available evidence before declaring prerequisite degradation; if actual context/access is unavailable, report that exact blocker and next step without blind retry.
5. Only after `enabled`, perform the authorized first presentation action and record its observed result. `queued` remains different from a visible Board. Report unresolved activation to the user at the handoff, not only in an internal backlog; preserve state on authority/policy conflicts and do not turn this into a retry loop or a new approval gate for already-authorized work.

Before the first activation, obtain current host metadata with the available native chat/project queries (for example `list_threads` and `list_projects`). Use the actual main chat ID and host ID; match the native project record to the canonical project root. An unassigned chat may use a uniquely verified native project record for its root, but an ambiguous/missing match remains `SESSION_CONTEXT_UNAVAILABLE`. Never substitute a folder-name slug, mutable title, child ID, empty object or fabricated project ID. Read current names as labels, not identities.

Supply all five `sessionProfile` fields: `hostId`, `mainSessionId`, `projectId`, `projectName`, `sessionName`. Task `scope` is an object with `read` and `write` arrays, not an array of paths. Pass `action: prepare-request`, the actual `actorId`, explicit `executionApproved: true`, and the approved task through UTF-8 stdin to create a new canonical `request.private.json` with random caller-owned credentials. Preparation returns `prepared`, not `enabled`; it creates no database or service. It refuses existing database/sidecar/journal/request state rather than replacing credentials. Retain that file privately and never paste it into chat.

Then invoke `activate-board.ps1 -ProjectRoot <project> -RequestPath <returned-private-request-path>`. This is the preferred file transport; the wrapper reads raw bytes and preserves UTF-8 Chinese regardless of the Windows console code page. Native OS stdin is also supported when the producer sends UTF-8. Do not pipe PowerShell objects directly to `& activate-board.ps1`; this script does not bind pipeline objects. Use `-RequestPath` or a native subprocess with explicit UTF-8 stdin. No credential belongs in command arguments.

`REQUEST_INVALID` reports only `missingFields` and `invalidFields` paths, never values. Correct resolvable request mistakes and retry before dependent execution; an empty identity or missing credentials is not evidence of a broken runtime. Only genuinely unavailable prerequisites permit the documented pending/degraded path. On an existing Board, reuse authenticated private handoff and current metadata; request preparation does not recover lost authority, automatically amend scopes, or generate replacement tokens.

The entry derives the canonical session path, checks the runtime, authenticates an existing Board before changing it, and initializes only a genuinely absent Board. It reuses existing add/approve/grant/Lead-inline and service protocols with the actual Lead as executor. Its ignored activation journal retains orchestration receipts and service/presentation intent only; SQLite remains the task, assignment and reservation authority. Preserve the database and journal on unknown schema, mismatched identity, lost credentials, unsafe artifact policy, interrupted operations or uncertain service launch. Never remove locks by TTL, replace/migrate a Board, install dependencies or take over ownership automatically. Retry after restored prerequisites reconciles retained facts rather than creating a second Board.

Activation and panel presentation are separate. The entry prepares at most the first browser action and durably marks the attempt uncertain before returning a URL. Use the host panel capability, then invoke `action: record-open-result` with the actual `presentationOutcome` of `queued`, `opened`, `link-only` or `unknown`. Healthy resume never reissues a ticket or opens a panel after an attempted/uncertain first action. A verified service replacement may return one new first-entry URL: restore the owned same-session view once, preferably reusing its existing panel, and record the actual result. This does not authorize repeated navigation after a queued/unknown result. Preserve the Browser presentation rules and explicit reopen authorization below. Service timeout is not evidence of process death; never stop by guessed PID or replace an uncertain service.

Existing Boards without the helper's matching private handoff require explicit reconciliation; authentication alone does not authorize adopting unrelated task history. A lost first response leaves presentation unknown even if no URL was observed. An unreachable retained service remains pending until its ownership and actual outcome can be reconciled under the service recovery procedure below. Do not rotate caller credentials, remove the activation journal, clear locks or create replacement services to bypass these conditions.

### Service execution and recovery

For an expired browser entry with a healthy service, use explicit `reopen-service` with
the retained actor/session/Lead/service credentials and
`servicePresentation: { expectedServiceId, evidenceRefs: [...] }`. It authenticates the
Board and exact service, issues a fresh one-use ticket and returns
`activationScope: presentation-only`, `taskExecution: not-resumed`, plus a presentation
`attemptId`. It needs no task or claim and does not resume tasks, recover processes or
relax the two-minute ticket expiry. Record the actual host result with this
`presentationAttemptId`; older results cannot overwrite a newer attempt. A queued or
expired entry remains presentation pending; an explicitly authorized retry obtains a
new ticket rather than replaying the expired URL. Never report queued as visible.

Shared pages keep the Board view capability in the current tab's `history.state`, bound
to the exact route, so a reload can restore it after clearing the fragment. Both the
HttpOnly cookie and per-Board header remain required; cookie-only access is denied.
401 clears the saved capability. No localStorage or origin-wide sessionStorage is used.
Browser history state is not an isolation boundary against arbitrary same-origin code
and may be persisted by the browser; do not describe it as memory-only or never stored.

The legacy panel flow uses a shared local service: one process/listener per selected trusted
Agents runtime home, with each session mounted at `/boards/<sessionKey>/`. Each Board keeps its
own SQLite, generation, service credential, browser capability and event cursor. Child agents of
one main chat still share that chat's Board. Shared bindings carry `serviceMode: shared-v1`,
`hubId` and `routeBase`; retain these with the original flat control identity. `service-stop`
detaches only the selected Board. It never stops unrelated Boards or the whole Hub.

The private runtime registry lives outside installed Skill discovery at
`<AgentsHome>/codex-multi-agent/board-service-v1`. Only the trusted launcher selects it. Task JSON
and browser URLs cannot choose filesystem attachments. Manager authority and Board credentials
are distinct; descriptors retain hashes, not Lead/service-control secrets. Startup is bounded and
serialized; unknown launch, running-code mismatch, inaccessible owner or occupied stable port is
an explicit reconciliation state, never permission to spawn a second Hub or kill another process.

Use `migrate-service` with native session identity, retained Lead/service credentials and
`serviceMigration: {expectedServiceId, evidenceRefs}` to adopt an existing legacy listener without
resuming a task. An already refused legacy endpoint additionally requires fresh host-confirmed
`confirmedStopped:true`. The new shared binding is made durable before stopping the exact old
listener. `legacyCleanup: pending` is partial completion, not proof the old listener ended; keep
its private identity for bounded follow-up. Other legacy sessions are not swept or reset. They
transition through an authenticated shared-aware activation or explicit migration; direct legacy
`serve` remains a supported compatibility path.

An uncredentialed shared URL returns a generic HTTP200 page, never Board names/tasks or a Board
list. API access still requires the selected Board's capability, bound to its generation. Open
through a fresh one-use ticket for a new browser entry. The page clears the fragment and
retains the capability in the current route-bound history entry, as described above; a reload
can restore that entry. Browser history may persist, so this is not memory-only storage.
Missing or rejected saved authority requires a fresh authorized entry. Cookie alone cannot
read another Board. Shared origin
is not an independent browser-origin sandbox; do not describe cookie Path as a security boundary.
Keep CSP/static-only trusted scripts and the explicit request capability. Fresh bootstrap issuance,
host queued, opened and actual rendered content remain separate observations. Never tell the user
to enter only a naked URL as proof of authorized access, or label HTTP401 as a dead service.

`recover-service` is a service-only operation on an existing authenticated Board. Supply the
current native session profile, actor/Lead credential, retained service-control credential and
`serviceRecovery` with exact expected service ID and fresh host-confirmed stop evidence. It does
not require a task, claim token or execution approval. Its `activationScope: service-only` and
`taskExecution: not-resumed` response describe only display availability; no task is created,
approved, assigned or resumed. Ordinary activate/resume keep all execution/contract guards.
On `TASK_CONTRACT_CHANGED`, reconcile task execution separately; use this explicit display path
when needed instead of repeatedly submitting stale task scope. Legacy missing PID still requires
explicit host evidence and retained credential continuity, never a synthesized PID or a reset.

Treat service activation as a host operation with both network and process-lifetime requirements. A detached child is not a guarantee that it survives a command's containment boundary. In particular, a Windows job with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` can terminate its children when the command finishes. After starting a long-lived service, verify its authenticated `service-status` in a separate completed command before reporting durable availability or presenting it. The in-process first status check alone is insufficient evidence of survival.

The launcher probes its own temporary loopback connection before a new service launch. `SERVICE_UNAVAILABLE` with `transportCode: EACCES` or `EPERM` identifies a permission failure; it does not prove the retained process stopped. Use the host's normal explicit approval mechanism for a permitted local-service command when available and authorized, and then recheck. Never self-elevate, disable containment/security settings, alter firewall policy, or repeat the same restricted launch in the background. A timeout, invalid service identity or unknown launch outcome also remains unresolved; none permits a replacement.

New launches retain the actual spawned child's process ID separately from its public HTTP identity. During ordinary `activate`/`resume`, automatically recover a refused retained service only when its actor/session/Board/generation, known launch intent and control credential all match, and the recorded process ID is positively absent (`process.kill(pid, 0)` reports `ESRCH`). The zero signal only checks existence; it does not terminate a process. An alive or reused PID, missing legacy PID, permission failure, timeout or uncertain outcome never authorizes automatic replacement. PID reuse may conservatively defer recovery. Record the actual machine proof in the retained recovery history; do not invent caller confirmation or evidence references for automatic mode. This repairs the display service within already-authorized execution and does not broaden task authority.

When attaching to a shared runtime after an update, a retained `running` registry from an older fingerprint may be replaced only after a credential-free TCP probe of the exact retained endpoint is refused and its recorded PID is positively absent. Reuse the retained port and authenticated Board descriptors. An occupied port, live incompatible runtime or uncertain record requires reconciliation. Existing panels that carry a prior service binding still use the ordinary recovery and presentation procedures.

For legacy receipts without this machine proof, use the explicit `action: recover-service` with the existing approved private request and `serviceRecovery: { expectedServiceId, confirmedStopped: true, evidenceRefs: [...] }`. Confirm the exact retained endpoint refuses connections from the host and the matching owned process has exited. A replaced shared runtime can reject the old service binding on the same port. Use explicit shared recovery in that case only with positive evidence that the prior owned runner has exited and the replacement is the verified shared runtime. A connection refusal or control rejection alone cannot establish that the prior runner stopped. Inspect the exact installed runner path and bound the absence check to that execution context. Put the actual checks and limitations in the existing ignored verification/handoff record and reference it. The confirmation/evidence fields declare the caller's verified facts; they are not independent machine proof or substitute user authorization.

Recovery authenticates the retained Board, checks the expected service identity and independently verifies the applicable refusal or shared-binding rejection described above. It preserves task state, assignments, credentials, database identity and generation. Only the display service and its presentation attempt are replaced; the old identity and recovery evidence remain in a bounded journal history. Persisted unknown launch intent still prevents blind retry. Do not use recovery to take over another session, reset tasks, rewrite ownership or reopen an already visible panel without authority. Verify the replacement from a separate command, then use and record the actual authorized presentation result.

### Optional start/resume hook

Current Codex supports `SessionStart` (`startup`, `resume`, `clear`, `compact`, `fork`) and `UserPromptSubmit`. The optional [board-session-hook.ps1](../scripts/board-session-hook.ps1) supplies bounded checkpoint context only. It does not classify user intent, initialize a Board, read transcripts, copy prompts, spawn Agents or change configuration. Children inherit the main Board; the main Lead decides whether execution is authorized.

On a supporting host, configure the installed adapter through the host's existing hook settings, then review and trust the exact definition. Replace the generic script path with a quoted absolute installed path for that host:

```json
{
  "hooks": {
    "SessionStart": [{
      "matcher": "startup|resume|clear|compact|fork",
      "hooks": [{"type": "command", "command": "pwsh -NoProfile -File /path/to/team-core/scripts/board-session-hook.ps1", "timeout": 10, "additionalContextLimit": 1000}]
    }],
    "UserPromptSubmit": [{
      "hooks": [{"type": "command", "command": "pwsh -NoProfile -File /path/to/team-core/scripts/board-session-hook.ps1", "timeout": 10, "additionalContextLimit": 1000}]
    }]
  }
}
```

Kit installation does not install, enable or trust hooks. Never merge these settings into user/project configuration automatically or bypass trust review. Unsupported/disabled/untrusted hooks leave the explicit Lead checkpoint in force. See the [official hook contract](https://learn.chatgpt.com/docs/hooks). Helper and hook-output tests do not prove native routing, current-session loading, visible panel rendering or automatic activation in an old chat; retain separate live acceptance outcomes.

## Task synchronization CLI

The Board already has a local JSON CLI. The browser displays its records and can confirm a
Lead-prepared result through the dedicated manual confirmation action. After activation,
use the finite `sync-task` operation for routine teamwork updates instead of rerunning activation
or manually assembling a sequence of low-level commands. Keep the existing raw operations for
explicit lifecycle, submission, independent acceptance and maintenance actions.

| Action | Explicit input and effect |
| --- | --- |
| `prepare` | `contractApproved:true` and the complete approved `task`; atomically add and approve a bounded outcome. Candidate `eligibleRoles` do not create an executor. Dependencies may still prevent readiness. |
| `assign` | Current numeric `taskRevision` and `approvalRevision`, actual registered `workerId`, caller-held `claimToken`, and applicable `approvedResponsibilities`; atomically grant and assign that known executor. Never register or spawn implicitly. |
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
If the selected installed CLI does not advertise `sync-task`, use its supported raw operations
and report that capability gap. Source changes do not update an installed runtime or authorize installation.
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

## Authority and activation

The Lead applies the default activation checkpoint, creates and approves packages, chooses eligible work, starts or resumes host agents, answers questions, reconciles evidence, and integrates results. The queue is a passive record and query interface: it never calls a model, creates or wakes an agent, retries business work, or schedules work by itself. A local board is bound to one explicit coordination root, one current Lead, and supported local storage. It registers the main checkout plus explicitly verified linked worktrees from the same Git common directory; another clone, repository name, matching relative paths, or machine does not establish shared identity. Board workspaces share task state, while each retains its own execution-root binding. Treat project queue data as local and ignored. Recheck the root binding before any operation that can claim or mutate a package.

Activation requires the generated runtime and verified manifest/source correspondence; missing prerequisites follow the checkpoint above. Board operations require Node.js >=26.13.0 and <27 with built-in `node:sqlite` and SQLite >=3.54.0. Windows x64 is the only tested platform; other operating systems remain unverified. A source checkout or a planned runtime path does not establish an installable artifact, installation, or active-session loading. If the runtime is absent and there is no active board, keep using the existing direct workflow. If an existing board is unavailable, incompatible, or has an unknown schema, stop new claims and mutations, preserve the database and in-flight facts, and arrange a safe handoff through the Lead. Never initialize over it, assume it is empty, or silently create a replacement queue.

Use the installed launcher `skills/team-core/scripts/task-board.ps1 [-AgentsHome <path>] -BoardArguments <CLI arguments>` rather than invoking `node` directly. It selects the managed runtime and forwards stdin/stdout/stderr to the CLI. Development may invoke `node packages/task-board/src/cli/cli.mjs`; installed diagnosis uses `task-board.ps1 -BoardArguments @('runtime-doctor')`. `BoardDoctor` is informational and selects the managed runtime when available; `-BoardNodePath` is only a one-shot diagnostic override. Full install/update is strict and must finish with launcher doctor `available: true`. Run `help --operation <command>` for current operation fields. Help and the pure `session-path` operation are data-only and need no Board. Retained `service-status`, `service-stop`, and `service-open` use confirmed flat service identity without database access or project/board paths. Database operations require explicit `--project-root` and `--board-path`, plus `--session-key` for a bound Board; send bounded JSON through `--stdin` or `--input` as help specifies. Prefer protected stdin for caller-held credentials; do not put credentials in task text, logs or arguments. Generate and retain required random tokens; callers never submit their own digest or SQL. Do not guess fields or invoke operations absent from verified package help.

## Executor identity, Lead-inline work, and registered workspaces

The execution protocol is schema 4. Migration is explicit: schema 3 to 4 requires the dedicated migration operation; historical schema 2 to 3 remains a separate legacy route. Restore-new-target preserves the backup schema. Never auto-migrate, reset, or relabel an older Board as schema 4. The 3-to-4 migration preserves declared eligible roles and named logical resource keys, and rebuilds legacy path-resource keys against the registered `main` checkout so they continue to conflict with new physical-path reservations. It invalidates pre-4 executor/evidence authority and revokes old grants; preserved contract data does not preserve stale authorization.

A registered worker/assignment has an execution mode and authorization separate from the actor performing it; task fields separately opt into Lead-inline and bind a workspace. `direct` authorizes its registered worker to execute under the worker grant. `lead-proxy` lets a read-only role report evidence for the Lead to record; the proxy itself cannot claim, submit, or mutate Board state. `lead-inline` records work performed serially by the actual current Lead, using Board `leadId` as the executor identity; it never creates or wakes a child. `lead-recorded` records an actual production worker's result through a Lead record operation and does not grant that worker database write permission. Board protocol pass-through never auto-spawns.

Responsibilities and process identity are distinct. The main Lead may read the applicable Skills, own assigned production work, perform coverage planning, create or complete the required packet, and run required checks serially. Report those checks as Lead self-check. Do not fabricate a specialist, child, role, model, reasoning effort, host identity, or independent evidence. Keep required independent review/evaluation gates genuinely independent. If host metadata does not establish an identity, represent it as unknown. Optional `principal` data may contain `hostId`, `agentId`, and `evidenceRefs`; the server derives `executorKey`. Observed runtime identity fields (`role`, `model`, `reasoningEffort`) remain null when unobserved. Task fields include `requiredSkills[]`, `responsibilities[]`, `allowLeadInline` (default false), and `workspaceId` (default `main`). A work scope may be a legacy string or typed `{workspaceId, path}`; source refs may optionally specify `workspaceId`.

Independent policies identify required checks by ID and exact kind (`independent-review`, `independent-evaluation`, or `independent-test`), mapped respectively to `team-reviewer`, `team-ai-tester`, and `team-tester` or `team-ai-tester`. A verification task binds its exact subject to a frozen submission. Acceptance `checkResults` satisfy only a current, closed check result from a known distinct principal with the correct registered role. Bind a different checker task and accepted submission to each required ID. If one report covers multiple cases, group those cases in one declared check before approval. Multiple checker tasks may use the same tester across separate runs unless the contract requires distinct people. Same-actor aliases, self-checks, unknown principals, and Lead-inline results cannot satisfy an independent gate. Never infer independence from different task labels, role labels, or agent IDs alone. Required-check bindings are durable evidence relationships, not dependency-graph edges. Reopening or invalidating a required checker after producer acceptance withdraws the producer result and its downstream consumption under normal invalidation rules, while retaining closed checker history; the check must be current and closed again before the producer can be accepted again. These evidence bindings must not introduce a dependency-graph cycle.

The Board has a bounded registered workspace list (maximum 100); the main checkout is registered by default. Additional workspaces must be actual Git linked worktrees in the same repository, verified through common Git directory and `git worktree list` membership. A separate clone or matching repository name is rejected. At claim and replay, bind workspace IDs and source refs to the current registry snapshot and revalidate. For multi-workspace direct execution, the worker's actual CWD must be inside its bound execution workspace, conveyed as trusted process context rather than caller JSON; legacy main-only operation preserves its prior path behavior. Workspaces are execution roots, not OS security sandboxes.

Path conflicts are checkout-aware: claims in different worktrees may write their distinct physical files, while physical path aliases still conflict. Named logical resources remain global across workspaces. Enforce resource, read/write scope, source, grant, replay, and evidence bindings against the registered workspace snapshot. Board database mutation permissions remain separate from filesystem write permissions in a workspace; a recorded Lead action cannot claim OS-level proof that was not observed.

Canonical Board operations include `lead-inline-assign`, `lead-inline-report`, `lead-proxy-report`, `lead-record-report`, `workspace-register`, and `workspaces`. Use the current package's operation help for fields and invocation; this document states behavior and field contracts, not a substitute CLI schema.
## Sources of truth

Keep requirements, approved intent, architecture, implementation task authority, and acceptance in their established sources. In an opted-in OpenSpec change, `tasks.md` remains the sole implementation task and progress list; a board does not copy or replace it. The board may map native task IDs to execution package IDs, but it does not edit native checkboxes or claim automatic synchronization. Work and other existing task authorities remain authoritative when OpenSpec is not active. Stage packets and verification records remain authoritative for test evidence and human acceptance.

The queue stores only coordination facts that cannot be reconstructed losslessly from those sources: package identity and mapping, Lead-approved assignment, eligible worker references, claim and authorization versions, reservations, execution phase/progress, blocker and question state, handoff/release history, evidence references, and audit facts. Do not copy requirements, native task wording/progress, test results, or acceptance outcomes as a competing authority. The human-readable board is a projection and can be rebuilt; claims, reservations, and in-flight coordination facts cannot be inferred from a source task list after queue loss.

Use `source-check` for an authenticated, read-only candidate observation. Legacy string references remain explicitly `declared-unverified`; their presence is not filesystem proof. Typed references use `schemaVersion: 1`, a `kind` of `work` or `openspec`, `nativeTaskId`, and either `path` or `changeId`. A Work ID is a Lead declaration, not a parsed native task identity. OpenSpec requires its existing supported opt-in marker and an unambiguous native task ID; never create a marker just to make observation pass.

Review the actual authority before adopting a candidate digest. The Lead explicitly amends typed references with the observed semantic `expectedRevision`, approves the changed contract, reconciles the matched source, then grants execution. A hash is not user approval. Unpinned, changed, missing or ambiguous typed sources cannot authorize execution or accepted-result consumption. Reconcile observes actual files itself: caller-provided availability cannot override a mismatch. A negative reconciliation commits blocked/invalidation facts and retains existing allocations/history; it does not silently adopt a new pin, clear an owner or restore stale evidence. Normal OpenSpec checkbox progress preserves the semantic pin; changed wording or applicable source material requires reconciliation. Observations are bounded over the whole operation, including lineage: 32 typed references, 256 files, 1 MiB per file and 4 MiB total data read; after a limit, narrow the authorized source mapping rather than bypassing the cap. A single typed source, including an OpenSpec task's required snapshot, may exceed these limits; OpenSpec references have no generic file filter. Stop the affected claim and ask for a bounded mapping or design decision that preserves required source coverage; never truncate authority, hide files, switch to an opaque reference, or disable an active OpenSpec adapter just to fit the cap. Query candidates from a fresh checkout cannot reconstruct claims or acceptance.

## Package and assignment rules

The Lead defines each package's bounded outcome, source references/revisions, acceptance references, dependencies, eligible roles and authorized worker set, read/write paths, shared or exclusive resources, owner, and integration responsibility. Only the Lead approves scope and authorization changes. Ready is a computed query result; it is not a stored state or a permission grant. Claim only a Lead-approved eligible package after checking its current dependencies, authorization revision, worker identity, checkout binding, path/resource conflicts, and capacity.

`planned` means a registered task that has not completed current execution approval. `ready` is derived for an unclaimed `open` task only when the current input, eligible worker grant, decisions and declared resources permit claiming. Neither approval alone nor host-agent capacity is implied by a Ready count. Claim/assignment starts `running`; the Board does not dispatch automatically. The current browser also places open tasks with unknown readiness in the Plan lane, so that lane alone does not prove missing approval; inspect the task state and readiness reason.

Keep one current Lead and one owner per shared contract and concrete write path. Dispatch independently ready packages under the [orchestration contract](orchestration.md). Observe [file ownership](file-ownership.md) for path-level freezes and safe writer transfers. Board state never launches an agent or authorizes restructuring unrelated code.

Keep role-selection and creation evidence distinct from runtime identity: an exact role selector and returned host handle prove only what was requested and created. Record any host-resolved role, model, and reasoning effort separately; leave each unknown when the host does not report it. Registering the selected role must not be presented as an independently resolved runtime identity. Do not infer capacity or successful dispatch from source configuration or a requested role label. Host dispatch outcomes that are unknown must be reconciled with the host before retrying; do not create a second worker or assignment blindly. The Lead owns capacity decisions and worker lifecycle. The board cannot establish that an agent is alive, stopped, or safe to replace.

Read-only Architects and Reviewers report findings to the Lead and never write directly to the board database. When a board operation is needed for their work, the Lead may record it as a proxy, preserving both the actual reporter and the Lead as recorder. A proxy write does not change the reporter's role or grant database access. Bounded simulation actors receive only their defined case packet: no board state, queue questions, unrelated case data, or scoring criteria. The outer Lead records actual execution facts; a simulation result is not product acceptance.

## State, questions, and safety

Use the implemented state transitions and evidence contract. In particular, `submitted` is not accepted completion; only the Lead closes a package after its applicable checks and gates are satisfied. For dependencies, `accepted-result` requires a closed package with still-valid evidence; `frozen-submission` is only for test/review work against a submitted, explicitly frozen writer scope and bound input/evidence revisions. A source/input change, reopen, cancellation, or returned implementation can invalidate downstream evidence: preserve history, stop affected work for Lead reconciliation, and do not unlock dependents from stale freezes. The Lead alone may release, cancel, reopen, transfer, or change a package's authorization. A transfer first establishes that the previous writer and its processes have stopped writing, invalidates the old assignment, and records the new owner atomically. Do not release a path or resource because an agent is quiet, a timeout elapsed, or a status appears stale.

Use the operation boundaries below; every logical mutation must authenticate the actor and compare current board generation, task revision, active assignment/worker where required, caller-held current credentials, and a unique `operationId`. The same `operationId` with an identical request returns the original result; reuse with different request content conflicts. Current credentials may be reused across distinct operations until revoked. Stale generation, task, assignment, authorization, or credential is a conflict; never silently refresh it. The database records immutable audit history alongside current state.

| Operation | Authority and effect |
| --- | --- |
| `assign`, `record-dispatch`, `claim` | Lead approves eligible worker/scope and records dispatch intent. A worker may claim only its authorized package. Dispatch states are `planned`, `known`, `failed`, `unknown`; planned/unknown is not a created worker. Reconcile an unknown host outcome before retry. Bind every claim to current generation, task revision, assignment and credential. |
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

## Queries and context

For discovery before grants and single-step invitations use the [Lead command guide](orchestration-cli.md#schedule-and-dispatch). `schedule` provides choices. A planned invitation confers no assignment or write access.

Use compact, bounded summaries for Agent-facing Ready, Status, and current-task queries. Ready is filtered to the actor's current grants; current-task status is scoped to its owned task and direct dependencies. Paginate larger results with the supported cursor/`hasMore` mechanism, and fetch details or history by explicit package ID when needed. `show` history is separately bounded (20 default, maximum 100) and includes revision metadata so callers can detect a concurrent change. Do not treat a storage row cap as an Agent context budget. Only authenticated Lead Inspect returns a full diagnostic snapshot; it is not the routine Agent status response. Browser snapshots, subscriptions, and SSE refresh the human-readable projection only; they are never added to Agent context automatically.

For an assigned package, read the current assignment, its accepted brief, and only task-relevant sections of its linked authorities and references. Reuse still-valid accepted context; fetch more when scope, evidence, or an observed mismatch requires it. Do not sweep every linked document by default, impose a hard token cap, or require a second context ledger.

The read-only `Status` scheduling summary is computed for the requesting actor before task pagination and reports `totalTasks`, `readyTasks`, `stateCounts`, `activeAssignments`, and `unknownDispatches` within that actor's visibility. Workers receive `null` for `unknownDispatches`; the Lead receives the current count of unknown dispatch intents. This is an operational summary, not host capacity or liveness evidence: `hostCapacity` remains `null` for every caller, and a role match does not resolve an unknown dispatch. Keep the summary visible before the paginated task list so it remains useful when the current page has no ready task. It never creates assignments or schedules work.

Logical archive hides eligible work from default Status/Ready and browser views; explicit `show`/Lead `inspect` retain it. Unarchive is explicit and uses the current preview/classification/approval contract; reopen retains its normal gates and clears archived visibility. Neither operation erases history or shrinks SQLite. Revalidate current read/write scopes when claiming or transferring: a path that was safe before it existed can later become a link or alias. Queue checks do not lock the filesystem or prevent arbitrary direct writes.

For existing Board maintenance, begin with `maintenance-status` and `diagnose` for the explicitly selected Board. Use the existing preview and approval flow for each authorized archive, prune, restore, backup, or physical maintenance operation; do not invent a generic inventory action, run unattended cleanup, or infer deletion from age or space pressure.

`serve` opens a read-only browser view. Retain its one-use bootstrap link privately. Optional service control uses a separate caller-held `serviceControlToken` and the returned service/board/generation/URL/port identity; keep these outside ordinary task context. `service-status`, `service-stop`, and `service-open` accept that flat identity without a usable database or Lead credential. `service-open` obtains a fresh one-use browser URL; use current operation help for exact fields and limits. Never infer an owned service from a PID, port alone or repository name. A stop result of `stopping` is acceptance, not proof of completed cleanup. Close only the confirmed owned listener; it must not change worker, assignment or reservation state. Different services use independent browser cookies. These controls are not browser task-write endpoints.

## Browser presentation

Present a board only after the Lead has selected and authorized it. Start or reuse only the service whose ownership and identity are confirmed. Keep its service identity and control token private in the existing Work record or handoff; never place the control token in chat, logs, URLs, or board records.

For an explicit legacy panel request (using `-LegacyPanel` on activation), inspect the target chat's existing tabs when the host permits it. Reuse a confirmed healthy Board view; otherwise use `service-open` to obtain a fresh one-use browser URL, then use the available `open_in_codex` host tool with the explicit bound MAIN-session `threadId` and `placement: right`. Never rely on its default recipient when displaying another chat's Board. Follow the current operation help for exact input fields. Record the observed opening outcome and any confirmed tab identity in the existing private handoff as `not-attempted`, `queued`, `opened`, `link-only`, or `unknown`; do not create a separate registry. A successful `service-open` only mints a URL. A host result of `queued` means the request has not yet opened the panel; it is not evidence of an opened tab or visible rendering.

Do not open the panel again for subtasks, progress updates, or resume after a completed or unknown first attempt. If the host reports `queued`, wait for the user to return to the chat or check the owned tab later; do not reissue the link, invoke automatic navigation, or bring the chat to the foreground unless the user explicitly asks. If the host reports an unknown outcome, inspect or confirm the owned tab before retrying. Closing the panel must not take focus back from the user or stop work. Only an explicit user request to open or reopen the board authorizes another fresh one-use URL; reuse a verified tab when the host supports it. If a one-use URL expires or ticket capacity prevents minting, do not replay it or fall back to a permanent unauthenticated URL; wait for an explicit open/reopen request before obtaining a fresh ticket. If the host tool is unavailable, provide a readable ephemeral browser link and record `link-only`. Do not force an external browser or promise a permanent native sidebar.

### Target-session panel verification

At an authorized opening/reopening, and before claiming success at handoff, check
the following separately using available native panel/tab metadata and, where
needed, a bounded actual UI observation:

| Check | Evidence needed | Insufficient alone |
| --- | --- | --- |
| Correct session and placement | Bound main-chat identity and its actual right-side panel containing the expected Board view | The calling chat, another chat's working tab, a mutable title, or navigation acknowledgment |
| Correct Board and connection | Expected session route and retained Board/generation where exposed, rendered current task snapshot, and the page's live connection state | A listening port, HTTP 200, minted ticket, host `opened`, or a shell/error page |
| One matching Board tab | Inventory of the target chat's matching Board tabs, with one retained tab and its observed identity | One selected tab while other tabs were not inspected |

Keep the host receipt separate from these observations. For example, `queued` may
later become visibly connected; record the later evidence without pretending the
original receipt was `opened`. Compare the stable session/Board route and available
generation/service binding, not titles or whole one-use URLs: different tickets
can open the same Board. Do not count a Board displayed in the Lead's own chat as
success for a request to show it in another chat.

Prefer selecting/reusing an existing healthy matching tab. For an authenticated
reopen, navigate that same owned tab with the fresh authorized entry if the host
supports it. Copying the cleaned address-bar URL into another tab does not carry
the per-tab capability; an authorization error requires the retained-authority
entry flow, not a permanent link or weaker authentication. If in-place recovery is
unavailable, inspect the result of one bounded new opening before dealing with a
confirmed stale duplicate. Close only an identified task-owned redundant Board
tab when within the authorized presentation/cleanup scope; preserve unrelated tabs,
user work and ambiguous matches. Never close the healthy view on a title guess.

For a 401, the page provides **Copy recovery request** with explicit instructions
to paste/send it in the owning Codex chat, plus selectable text if clipboard access
fails. The request contains the cleaned Board route, never credentials. The Lead
resolves and authenticates that Board's owner before reopening; a pasted route is
not authority to adopt another Board. Copying does not restore access or resume
synchronization. A transient network failure retains the separate **Reconnect**
action using existing credentials in the same tab. There is no web-to-native
authorization bridge: do not promise one-click restoration after credentials are
lost, or introduce Cookie-only recovery to bypass the per-tab capability.

After each navigation or close, obtain a fresh observation of the settled result
before another mutation. Native accessibility state can lag the pixels: disagreement
leaves the affected check unknown until resolved; it is not permission to repeat a
click or close another tab using stale indexes or coordinates. A navigation tool's
acknowledgment does not prove the user's active chat changed.

Retain the expected session/Board binding, host result, confirmed tab identity,
observed placement, connection and matching-tab count (or `unknown`), evidence
reference and observation time in the existing private Work/handoff. Keep tokens
and bootstrap URLs out of ordinary reports. If the host cannot inspect the target
chat, report exactly which checks remain unverified; do not open it elsewhere and
claim success. A pending presentation does not block an otherwise enabled Board's
coordination or authorize another opening attempt.

Use event-triggered checks at opening/reopening, an observed connection/panel
failure, and an applicable handoff when inspection is available. Reuse still-valid
same-tab evidence with its observation time, without claiming it is a fresh health
check. Do not add a background watcher, screenshot/model polling, or a UI check to
every task progress report. SSE remains responsible for ordinary live updates;
these are caller verification rules, not a native always-on host monitor.

SSE refreshes the human-readable view without agent screenshots, screen-reading, or model rounds. A closed panel does not stop the service or agents and is not cleanup authority. When the task ends, stop only the confirmed owned service as appropriate; preserve the board database and assignments. Host opening and visible rendering are conditional client capabilities, not guarantees for every Codex client.

## Main-session binding and labels

Use one Board for one MAIN user chat. Child agents inherit that main session's Board context and path; they do not select a Board from their own task or agent IDs. Pause and restart in the same chat reuses its bound Board. A new chat selects a separate Board; never adopt, merge, or share another session's Board automatically. Board separation does not coordinate file reservations between sessions.

Derive a new session Board's canonical directory from stable host and MAIN-session IDs, and its session key from host, MAIN-session, and project IDs, using the data-only `session-path` operation. Use current help for exact inputs and output. Project and session names are display labels only, shown as `projectName + " + " + sessionName`: never use names or titles as identifiers, path components, instructions, or as a reason to use random IDs or select an older Board. Require `--session-key` for new session-bound operations, and initialize only in the canonical session directory with the matching profile. A missing, malformed, or mismatched stable identity stops the affected new session workflow; do not fall back to a mutable title or legacy Board. Keep existing unbound Boards available only through deliberate legacy operations with an explicit path and no session key. Never auto-bind or rename them; new session-keyed flows must reject an unbound Board.

At start, resume, explicit reopen, and handoff, query only current project/session metadata for the identifiers and latest names. Compare normalized names with the bound profile and run Lead-only `session-sync` only when labels changed; consult current operation help for exact fields. If fresh names are unavailable, preserve the last known labels and report synchronization as pending. Do not claim an immediate rename event, poll a model, or change the native chat or project name. Label updates affect display labels only; they do not change Board identity, storage location, credentials, tasks, grants, results, or acceptance. Treat names as untrusted text and render them as text.

Before reusing a retained service or opening a Board, compare the freshly derived session key and canonical project root with the retained selection. A service bound to another session key must not be reused, and a cached URL alone does not prove it belongs to this session. Refresh current labels before minting a reopen URL. Missing stable identifiers stop new Board work rather than selecting a previous session. These identifiers separate cooperating sessions; they are not a security boundary against other processes or users on the same operating system.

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
