# Role routing

Use [workflow routing](workflow-routing.md) for intent, the [execution contract](execution-contract.md#responsibilities-and-complete-obligations) for gates and the [development observer checkpoint](task-coordination.md#development-observer) for authorized execution. Read only applicable rows. Before delegation continue with the checkpoint below.

Same-task peer exchanges are allowed only under the Lead's explicit handle-scoped grant and the [bounded peer communication contract](peer-communication.md). Role routing still owns task creation, role selection, issue ownership and escalation.

## Role selection

| Responsibility when delegated | Selector and boundary |
| --- | --- |
| Commit, push, PR, merge, release or installation source | Follow [Git delivery checking](git-delivery.md). Use `team-delivery-checker` through `$team-delivery-check` for material scope, release, installation source, merge risk or requested independence. Label eligible routine Lead checks non-independent. Only the Lead executes authorized actions. |
| Explicit `$team-code-maintain` or frozen formatting transfer | `team-code-maintainer` under [code readability](code-readability.md), with exact ownership, checks and any existing gates. |
| Local facts, diagnosis or scoped test discovery | `team-explorer` for evidence after the Lead bounds the question. The Lead owns coverage decisions. Uncertainty alone requires no spawn. |
| External evidence | `team-researcher` under [external research](external-research.md). Specify sanitized question, version, shared budget, permitted peers and cited handoff. The Lead verifies applicability. |
| Material design uncertainty | [Explore proportionately](design-exploration.md). `team-architect` owns software design proposals, `team-ai-architect` AI behavior design. The Lead resolves shared boundaries. |
| Documentation, project guidance, behavior-changing Skill text | `team-docs-maintainer` with applicable team-doc-check or team-project-rules. Instruction-file changes require authority. Keep material review. |
| Bounded UI + service journey | When delegation is useful and one owner reduces handoffs, use `team-fullstack-engineer` with both engineering Skills and the same UI contract. Keep separate specialists for complex UI, sensitive authorization, AI behavior, material database work or independent parallel outputs. Never merge independent acceptance into this role. |
| UI | [Conditional Designer](ui-quality.md#conditional-designer-role) and `team-frontend-engineer` for implementation. One journey owner, include shared styles and render checks. |
| Standalone service, API, auth, jobs | `team-backend-engineer` with backend-engineering. |
| Schema, transaction, query plan or data repair | `team-database-specialist` with database-engineering. Agree the consumer contract. |
| Analytical SQL, statistics, ML or deep-learning prototypes | `team-data-scientist` with [data-science](../../data-science/SKILL.md). Keep production database changes and application AI with their owners. Metrics do not replace acceptance. |
| Application AI | `team-ai-engineer` with ai-engineering. Use `team-ai-tester` for [independent evaluation](ai-evaluation.md). |
| Explicit `$team-ai-simulate` | One bounded `team-ai-simulation-actor-basic` or `team-ai-simulation-actor-advanced` per node. Lead owns packets, routing and mock replies. Separate `team-ai-tester` owns coverage and scoring without actor context or definition edits. |
| Software checks including Kit helpers | `team-tester` for independent checks. Split distinct ready risks when useful; name one coverage owner. A Lead or developer self-check cannot satisfy independence. |
| Material implementation, including behavior-changing instructions | `team-reviewer` independently reviews the frozen integrated slice. Add domain expertise for material risks and recheck affected findings after changes. |

## Delegation necessity checkpoint

Before each spawn or follow-up, apply the [split decision](orchestration.md#split-decision). For one serial workstream keep the Lead unless an independent gate or concrete context or cost benefit needs a child. For production assignments supply the resolved [developer handoff](test-acceptance-contract.md#developer-handoff) and applicable check boundaries. Preserve blind evaluation. Where coordination applies, establish [delegated work visibility](task-coordination.md#delegated-work-visibility) before dispatch. Use [safe freeze and handoff](file-ownership.md) before changing owners.

## Named-role preflight and invocation

Before delegating, list the roles needed for this task and check their exact names against the **active session's tool role catalog**. Record that availability evidence in the Work contract. TOML files on disk, an installed receipt or the planned role map do not prove that the current session exposes those roles. Check only needed roles; do not block a small task on unused roles.

Select the exact named role through the host's supported role selector. For a spawn tool exposing `agent_type`, explicitly pass e.g. `agent_type: "team-tester"`; use an equivalent documented selector on other hosts. A `task_name` such as `tester`, role text in a prompt or copied model settings does **not** select a named role. Do not omit the selector or silently replace a required Team role with `default`, `worker` or `explorer`. Follow-up messages cannot turn a previously created generic agent into a named Team agent; retain its original identity when reusing it.

Immediately after each spawn, check the selector actually sent against the planned role and inspect available returned identity before allowing dependent work to proceed. If a needed role is unavailable, a spawn fails for a reason other than confirmed host-capacity exhaustion, the actual selector differs without prior approval (e.g. planned `team-tester` but sent `worker`), or returned evidence confirms the wrong role, pause the affected delegation and dependent work. Stop or interrupt affected active work when appropriate, preserve existing edits, and ask the user with the evidence and options: make the intended role available in a fresh session, approve a specific alternative, or defer the dependent work. Installation, configuration/model changes and reverting edits require their own authority. Independent authorized work may continue. Record the user's decision before any alternative invocation; task urgency is not fallback permission. Keep any wrongly created agent in the actual roster even when the host returned only an ID.

If the host explicitly rejects a correctly selected spawn because its thread capacity is exhausted (for example, `agent thread limit reached`), keep that same named-role task queued and let dependent work wait. Retry that role only after the host reports capacity or meaningful host/session progress changes, such as a later workflow turn; without a capacity report, make at most one bounded retry after such a change, not repeated blind retries. A successful retry confirms only that the host accepted that spawn at that time; it does not prove which slot became available or a durable capacity. Do not silently substitute another role. If the retry is still rejected, keep the task queued and continue only with independent work that fits confirmed capacity. This exception applies only to host-capacity rejection, not missing roles, other spawn failures or identity mismatches.

## Adaptive child-thread concurrency

Use a recommended ceiling of up to six concurrently open spawned-agent threads across the Lead's whole session; the Lead is excluded. This is a ceiling, not proof that six threads are available or a target to fill. A configured value or tool-catalog slot count does not establish live capacity. Follow the capacity the active host actually enforces, and do not assume a completed result or handle releases an open-thread slot unless a supported host status or operation confirms it. If capacity is unknown, stay within confirmed availability.

Treat 2–3 concurrently open child threads as a normal-work heuristic, not a minimum or a required simultaneous role count. Medium work may use 3–4 and large work 4–6 only when the additional work is genuinely independent, its inputs are ready, and actual host capacity permits it. Before expanding beyond three, briefly explain the reason to the user and record in the existing Work contract or Review coverage record each distinct output, ready inputs and dependencies, nonoverlapping write boundaries, and the integration owner and plan. Do not create a new planning record for this purpose.

Children never create or assign agents. Only a preauthorized follow-up to an existing named peer within the original budget is permitted.

## Child-thread lifecycle

These rules cover only child threads created or explicitly reused by the current Lead for this Team workflow, not unrelated user chats or threads. Reconcile the task-owned roster and required named roles at task start and before spawning, at child handoffs and phase changes, after a capacity rejection, and at task close. Reuse eligible work only under its original handle and selected role; a task label or follow-up cannot convert a generic child into a named role.

At each checkpoint, first assess whether existing work can be reused. If a delegated child is complete, handed off, no longer needed, and not reserved for a required Tester/Reviewer gate or other work, close it promptly through a documented operation available in the active host. Before closure, preserve its results/evidence/open issues and ensure all writes/process ownership is ended or safely transferred independently of the child thread. If ownership or transfer is uncertain, keep it open and report the blocker. Never force-stop an active, waiting, needed, reserved, or uncertain child just to create capacity. Completion, interruption, UI archival, or disappearance from a view is not itself closure or capacity evidence.

After a capacity rejection, inspect eligible same-role reuse and safely closable task-owned children before deciding next steps. Keep the exact named-role work queued; do not treat Lead takeover as an automatic capacity workaround or bypass its user-approval and independent-role gates. Close only using the documented host operation and exact child handle. If no close operation is available, report that limitation and queue the role or reuse an eligible child; do not invent a tool or substitute archive/delete/interrupt. Capture the result. A successful supported close is lifecycle progress and may justify one bounded retry of the same queued named role, even without a numeric free-slot field; it does not prove numeric or durable capacity. Failed/unknown closure justifies neither retry nor release claim. Otherwise use only the existing capacity/progress retry gate above; do not blindly repeat an uncertain close.

Record lifecycle events in the existing Work/Verification record or stage packet, not a new registry: original handle and selected role; handoff/open issues; write/process ownership ended or safe independent transfer; reuse/close decision and documented operation/result; exact-role queue/retry and evidence. Retain every created child, including closed children, in the final actual-agent roster with final known status. Never claim a slot was released unless the host separately confirms capacity; unknown remains unknown.

## Lead progress inquiries

For substantial delegated work, use the progress checkpoints in the [execution contract](execution-contract.md#migration-batches-and-progress). Proactively send the exact child a supported, noninterrupting status query when evidence shows a missed task checkpoint, a substantial forecast deviation without a current explanation, stale substantive status with no known progress, or another branch finishing while unresolved workload is concentrated there. A running UI, elapsed time, or diagnosis count alone does not establish a stall.

Ask for the current phase (editing, typechecking, test execution, waiting, or other), actual last result/delta, remaining error groups and dependencies, process health when applicable, next output/checkpoint, and needed help. Use existing messaging/status tools only; no timers, daemon, universal cutoff, frequent polling, or new records. No response leaves status unknown and is not permission to kill or reassign. If healthy, continue with a concrete checkpoint; route evidenced root causes to the fitting owner; consider a safe split/transfer; return scope or decisions to the Contract/Lead. If health cannot be established or evidence shows material divergence or an unapproved operation, follow the [repair and diagnosis loop guard](repair-loop-guard.md) pause/human-decision gate. Do not force interruption or grant extra scope, budget or retry allowance.

Before transferring same-path ownership, follow [file ownership](file-ownership.md) for the exact-path freeze, process-stop and evidence/state handoff. Early review validity and affected-scope retest/rereview are defined in the [execution contract](execution-contract.md#migration-batches-and-progress).

## Invocation evidence and reconciliation

Keep a concise invocation ledger in the existing Verification record or applicable stage packet; do not introduce a separate raw-log store. For each actual creation, record:

- planned role and scoped task/owner;
- active catalog availability evidence and the exact role-selector argument sent;
- returned agent ID/task handle and any host-reported role identity;
- source profile expectation, active tool profile and resolved model/effort **separately**, when relevant and available;
- status, retries/reuse, deviations, user decisions and an evidence reference.

The call argument proves which role was selected; a returned ID proves creation, not independently the loaded role/model. If the host supplies no role or resolved model, mark it `unknown`/`not reported`; never infer it from task labels, prompts, source TOMLs or the parent model. A source profile differing from the active tool definition is an environment discrepancy, not proof of the inference model. Disclose it; if matching that profile is a prerequisite for the task, pause dependent profile acceptance and seek direction instead of silently claiming it was loaded.

At Verify, reconcile planned roles, actual selector arguments and returned identities. A confirmed unexpected identity remains a deviation even if the result was useful. Capture each created retry/replacement as its own entry, including failed/interrupted agents; a failed spawn with no returned ID is an **attempt**, not a created agent. Reused agents keep their original ID/selection and list the additional assignment.

## Final actual-agent roster

Report [actual calls](handoff-format.md#leads-final-actual-agent-roster) or explicit none. Check host evidence, including failed attempts. A written ledger or package validation cannot prove runtime compliance.

Apply the [UI delivery contract](ui-quality.md) to preserve the original product goal, visual baseline and final-page verification when routing UI work. Small demos normally retain one implementer; page ownership does not remove modular code or file boundaries.
