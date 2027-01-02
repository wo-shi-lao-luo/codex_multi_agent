# Execution templates

Use these concise templates when a team workflow needs a shared artifact. Keep them in the handoff or Lead's working context unless the user asks for a persistent document.

Apply the [risk-proportional light path](execution-contract.md#risk-proportional-light-path) before using a template: eligible work needs only a concise outcome/necessary-work/scope/risk/acceptance/checks note and may keep TDD or verification evidence in an existing suitable record. Keep unrelated unfinished work and independent enhancements outside acceptance unless separately authorized. Templates do not create a packet or extra process-file requirement by themselves.

## Task record

```text
Outcome:
Task type and risk:
Design depth (light | full | not applicable), rationale and material uncertainty:
Constraints:
Applicable standards and conditional checks:
Acceptance checks:
Open questions:
Brief start declaration: named roles/ownership and planned checks
New-instruction delta: new outcome / same outcome / priority / status-only / pause; Board task IDs and verified synchronization result:
Actual executor focus, waiting order or evidenced parallel operations; delegation necessity and independent gates:
Delegated/check task IDs, related parent/input revision, actual host handle, confirmed dispatch/assignment and read-back (when a Board is enabled):
```

## Work contract

```text
Owner:
Task type, risk rationale and applicable obligations:
Design depth and rationale; user-approved decisions reused; material decisions still open:
Context/reference supplied to each proposal/check child (goal, applicable PRD revision, non-goals, relevant constraints/evidence/accepted decisions/unknowns; exact shared reference):
Constraint continuity (when applicable: authority/revision, conditions/exceptions, affected wiring/fallback, and exact guide; see [approved constraint continuity](approved-constraints.md)):
Outcome continuity (same outcome/reopen/independent child/successor, existing record/history, pending acceptance and next owner; see [outcome-based handoffs](agent-handoffs.md) when due):
Design outcome/readiness and affected blocked versus independent work (when full exploration applies):
Planned roles and active tool catalog availability evidence:
Lead-owned serial work or [independent packages](orchestration.md#split-decision) with input gate, actual owner, risk checks, integration owner and next trigger. Identify required independent Testers and Reviewer for material work.
[Checkout plan](isolated-worktrees.md) for parallel production writers: execution mode, exact worktree/branch or shared file boundaries, pinned inputs, shared-contract owners, runtime inputs, separated resources and integration target. Omit for a single writer and read-only checks that can reuse a stable snapshot.
Lead-inline execution (when used) and self-check evidence; preserve separately required independent gates:
Source versus active tool profile expectations and unavailable-role user decisions:
Blueprint applicability and evidence:
Blueprint path/revision and module IDs (when applicable):
Architecture/contract migration (when applicable): applicability, scope, trace-map location, and unresolved decisions:
Existing baseline and retained constraints:
Refactor decision, approved scope, and user evidence:
Allowed files, planned additions, and composition-root exceptions:
Code readability/formatting scope (when applicable): existing formatter/configuration; bounded files; direct maintenance or post-freeze transfer; original writer freeze and named-role availability:
Affected area or boundary:
Documentation review path, scope/task and freshness evidence:
Purpose/source of truth for each assigned documentation path; allowed adjacent factual corrections:
Applicable PRD/specification and confirmed decisions:
Unresolved documentation findings and permitted independent work:
Expected result:
Progress (when substantial/multi-phase): expected output, next checkpoint, estimate or `unknown`; update actual phase/result, remaining work and coarse cause evidence:
Shared contract or compatibility concern:
Verification:
Persistent issue guard (see [repair and diagnosis loop guard](repair-loop-guard.md)): issue identity, authority, prior evidence, explicit limits, progress or stalls, next discriminating check and stop condition:
Repair decision summary (before first proposal and each materially changed strategy; see [repair decision check](repair-loop-guard.md#repair-decision-check)): approved behavior/failure class; causal layer and evidence or unresolved hypothesis; applicable conditions and boundary; smallest verification and known uncertainty; case-specific workaround approval and limits, if any:
Test execution choices (before implementation): entrypoint and real boundary, runner/command, observation mode and rationale, browser/visual checkpoints, iteration and first-usable-chain checks, named due acceptance checkpoints, and any API/integration evidence used to reduce duplicate browser permutations (see [efficient test execution](test-acceptance-contract.md#efficient-test-execution)):
Tier/reuse plan (when applicable): target test/CASE IDs; selected tier and rationale; prior artifact input identity/provenance or rerun trigger; deferred check owner, scope/status, next concrete trigger/checkpoint and flush condition; known failure dependencies; expansion/full-suite gates; forecast or `unknown`; user hard budget, if any:
Recovery or rollout consideration:
```

## UI brief (when applicable)

Attach to the Work contract and reuse its references across stages; no separate design document is required.

```text
Audience and primary user task:
Page/flow and stage scope within the product:
Task object/state -> action -> expected visible consequence and recovery (for changed journeys):
What must stay visible or survive a switch, and what system support does that require?
Content and action priorities:
Visual baseline, existing pages/components/styles and reference paths:
Page/flow owner and authorized page/shared-style files:
Required UI combinations (region × supported layout × state/action), expected outcomes and grouping rationale:
```

## Verification record

```text
Check performed:
Test execution outcome: planned/skipped/timed out/failed/executed/passing distinctions, summary, retained result-artifact reference, drill-down performed or needed, and remaining gaps (see [efficient test execution](test-acceptance-contract.md#efficient-test-execution)):
QA input and expected-behavior authority (when applicable; reference existing source):
User-perspective findings or bounded coverage gaps (when applicable; reference existing packet/record):
Finding disposition and fixed-revision retest (when applicable):
Per-batch disposition: executed | reused | skipped | blocked | failed; relevant input identity and evidence reference; actual cost or `unknown`; due/progress checkpoint and decision; for deferred work, owner, scope/status, next trigger and flush condition:
Close reconciliation: start/Work contract obligations versus actual roles, checks, outcomes and gaps:
Invocation reconciliation: planned roles, actual selector arguments, returned handles/observed identity, deviations and user decisions
Child lifecycle reconciliation (when applicable): original handle/selected role; handoff and open issues; write/process ownership ended or safely transferred independently of closure; reuse/close decision and documented host operation/result; exact-role queue/retry and evidence; capacity status or unknown
Documentation semantic check: assigned purpose/placement, factual alignment, duplication, affected links/indexes, bounded repairs and escalations:
Documentation alignment and changed-evidence reassessment:
Migration close (when applicable): component/product status; not-implemented and implemented-but-unverified transitions; verified evidence; deferred owner/status/trigger/flush condition/dependency restriction (see [architecture and contract migration guide](architecture-migration.md)):
Result:
Evidence:
Remaining risk or unavailable check:
Comment self-check (code changes): files/interfaces/internal logic inspected, test-case explanation coverage, assertion consistency, outcome, exemptions and gaps
Readability self-check (code changes): formatter/configuration used; layout/naming/JSX review; semantic data and existing test explanations preserved; formatting-only behavior boundary, outcome, and gaps:
UI functional evidence (when applicable):
UI visual status: verified | issues remain | not verified | not applicable (reason)
UI rendered evidence per combination: revision, screen/region, size, trigger/state, expected vs observed outcome, evidence reference
Usability when affected: conclusion, observed effort, useful safeguards, next step and recovery; distinguish Agent inspection from human evidence
UI fixes, re-inspection and remaining gaps:
Persistent issue handoff (see [repair and diagnosis loop guard](repair-loop-guard.md)): history reference, findings and verification, remaining authority, consecutive stalls and next check:
Repair decision summary (when proposing or materially changing a repair strategy; see [repair decision check](repair-loop-guard.md#repair-decision-check)): responsible layer and mechanism/hypothesis evidence; applicability and boundary; proportionate verification; uncertainty; whether the proposal is a general fix or an explicitly approved bounded workaround:
Long operation checkpoint (when applicable): expected progress evidence, checkpoint, observed state, continue/pause decision:
Migration batch status (when applicable): pilot/module and real test/load chain; baseline and issue attribution; batch owner, checkpoint and remaining groups:
Pause report / human decision (when applicable): trigger, facts vs ranked hypotheses, exact input and reason, bounded recommendation, preserved state, user decision:
```

## Actual invocation ledger and final roster

Reuse the Verification record or stage packet; do not create an additional sensitive log store. Follow [role routing](role-routing.md) and the [handoff format](handoff-format.md).

```text
Agent ID/task handle (or failed attempt with no ID):
Planned role; role-selector argument actually sent:
Scoped task/owner; creation/reuse/retry and evidence reference:
Host-reported role identity: confirmed value | unknown (not reported)
Source profile expectation; active tool definition; resolved model/effort: confirmed value | unknown
Final known status; deviations and user-approved alternative evidence:
Final user-facing actual roster: every created/used child for this task, or explicit none
Board check task/related parent IDs, actual executor and observed lifecycle; historical omissions disclosed without fabricated past assignments:
Related-task closeout: completed facts, remaining acceptance owner/trigger, stopped-write/process evidence, Release/read-back result and unresolved allocations:
```

## Debug hypothesis ledger

```text
Symptom and reproduction:
Observation:
Hypothesis:
Discriminating check:
Result: supported | rejected | inconclusive
Next investigation or fix scope:
Issue history, remaining explicit limits and consecutive steps without new evidence across diagnosis and repair:
External research (if triggered): sanitized question; source and version/platform/trigger fit; finding and source type (official/upstream/community); adopted | rejected | inconclusive; local discriminating check and result:
Progress check: new evidence, hypothesis changed, next discriminating step or required decision:
```

## Review coverage record

```text
Review scope:
Review mode and frozen input: internal | external PR | non-independent backcheck; base/head or dirty/untracked manifest; intent/constraints; current-source comparison
Coverage: correctness | tests | data | unfamiliar area
System/maintenance coverage: callers, contracts, placement/layering, shared versus independent semantics, inheritance, generated copies, old-code disposition; concrete impact and exclusions
Comment review (code changes): scope, layered minimums, per-test scenario/expected results, semantic/assertion consistency, exemptions and gaps
Readability review (code changes): target formatter/conventions, concrete layout concerns, meaningful literals preserved, style preferences excluded, outcome and gaps
UI review (when applicable): brief/baseline, required vs observed combinations on the integrated build, blockers, distinct visual and usability findings, manual evidence and gaps
Evidence inspected:
Findings: impact, file reference, evidence
Disposition and human decision: finding ID, certainty, trigger/path, mitigations, must-fix | human-decision | optional, decision owner/question/options/consequences, affected gate and permitted independent work
Internal gate evidence when due: requiredChecks, subject freeze, distinct actual principal, accepted checker submission/checkResults; explicitly non-independent self-check or absent machine gate
PR assistance: change/impact map, issue/discussion/CI, contributor-code execution limits, draft versus authorized external action, updated-commit reconciliation
Material finding closure (reuse existing issue/Work IDs): owner; applicable source revision; fixed/rejected/deferred/open disposition and authority/reason; changed scope; original-symptom and affected-regression evidence; required independent rereview and actual result/gap; remaining dependency restriction and next checkpoint
Uncovered risk:
```
