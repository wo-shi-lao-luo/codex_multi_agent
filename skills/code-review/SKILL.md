---
name: code-review
description: Independently review a change set for correctness, security, maintainability, compatibility, and verification gaps using a structured evidence workflow.
---

# Code review

Use this Skill for focused review work. Read the shared [execution contract](../team-core/references/execution-contract.md) and applicable review guidance. For changed code or test evidence, read the relevant sections of [execution templates](../team-core/references/execution-templates.md) and the [Test & Acceptance Contract](../team-core/references/test-acceptance-contract.md). For prose-only documentation, review factual meaning and links; treat changes to executable Skill/workflow/configuration instructions as harness behavior and inspect affected wiring and material verification obligations. Findings must be evidence-backed and actionable.

Trace approved constraints through actual caller/wiring/fallback and focused tests with [approved constraint continuity](../team-core/references/approved-constraints.md). If a source-linked Agent guide exists, assess relevant evidence using [Agent documentation](../team-core/references/agent-documentation.md) without treating fresh hashes as approval. This Skill is read-only; document gaps are findings for the authorized owner. Preserve outcome identity and pending acceptance in handoff under [outcome-based handoffs](../team-core/references/agent-handoffs.md).

For an affected web client or service boundary, select relevant checks from [risk-proportional web engineering](../team-core/references/web-engineering.md) and inspect the same concrete risks carried by the Work contract and packet. Do not infer a broad audit from the framework or demo label.

Check evidence-backed, clearly unjustified reimplementation of a suitable existing project capability, without treating style preference or library choice as a finding. For introduced or adapted third-party code/assets, check relevant provenance, license/notice handling, unnecessary or duplicate dependencies, and material compatibility/security concerns under [reuse and third-party guidance](../team-core/references/reuse-and-third-party.md). Bound inspection to the consumed surface and risk; do not force external search or infer an upstream-wide audit.


## When to activate

Use for a branch, diff, pull request, staged change, or bounded change set that needs independent correctness and maintainability review.

Do not use without an inspectable scope. Do not turn a review into a style rewrite or make a finding from preference alone.

## Establish scope and risk coverage

Read the [shared code-review method](../team-core/references/code-review-method.md) for the applicable internal or external-PR mode. Follow its evidence procedure, structure/reuse/lifecycle checks, separate certainty/impact/disposition, human-decision handoff and snapshot freshness rules. Keep risk-proportional scope and this Skill's read-only boundary; its evaluation section is conditional on authorized review-quality evaluation.

For visible UI changes, apply the [UI delivery contract](../team-core/references/ui-quality.md). Trace affected consumers from the diff and brief, then match required region, layout and state combinations to final rendered observations. Flag omitted combinations and unsupported readiness claims even when all scripts pass. Code-only evidence cannot establish visual quality. Do not relabel agent inspection as user approval.

For [incremental UI changes](../team-core/references/ui-quality.md#incremental-ui-changes), check whether accumulated controls displace the main task or consolidation hides essential feedback. Distinguish inherited clutter from new regressions and missing comparisons.

1. Record the baseline, changed files, intended behavior, and relevant tests or verification already run.
2. Read the diff and enough surrounding code to trace changed inputs, outputs, error handling, authorization, data effects, concurrency, compatibility, and observable behavior.
3. Build a Review coverage record. Identify which risks were reviewed and which need a specialized reviewer, such as database safety or test adequacy.

When the change materially migrates architecture, contracts, workflow/state, configuration or eligibility, persisted data/jobs, or compatibility, apply the conditional [architecture and contract migration guide](../team-core/references/architecture-migration.md). Check the trace from existing behavior to approved target rules, actual consumers, evidence invalidation, and completion claims; the guide is unnecessary for an internal/model-only change with unchanged semantics.

## Evaluate findings

When the reviewed diff already contains a repair, apply the [repair decision check](../team-core/references/repair-loop-guard.md#repair-decision-check) and inspect the actual branch, mechanism, applicability, relevant variant/boundary evidence, and any required bounded workaround approval. This is focused review, not an added full-suite gate; it covers repairs already implemented, not only a proposed next step.

For an enabled OpenSpec project, apply the [spec lifecycle](../team-core/references/spec-lifecycle.md). Inspect intent/design/task consistency and actual assertion coverage beyond the structural link validator. Report stale snapshots, unmapped scenarios, unsupported exceptions and premature closure; do not run write operations or certify user acceptance.

For application AI behavior changes, also apply the [AI evaluation contract](../team-core/references/ai-evaluation.md) when reviewing cases, judges and evidence; do not treat model-generated quality scores as proof without the required calibration and hard-gate checks. Follow [ai-engineering](../ai-engineering/SKILL.md) for applicable design guidance. Trace approved design through the authoritative prompt/workflow source and actual runtime selection, context assembly, invocation and tool-result path to focused evidence. File presence or a linked Codex Skill does not prove target-runtime availability; distinguish design/instruction, assembly, tool/runtime, model and evaluator gaps.

Use the [code comment contract](../team-core/references/code-comments.md) to check documentation and actual assertions. Credit clear names and assertions. Report missing business context or misleading claims by impact.

When reviewing changed code layout, apply the relevant [code readability contract](../team-core/references/code-readability.md) sections. Judge layout against the project's existing formatter/configuration and concrete readability needs; do not turn review into a style rewrite. A formatting-only pass must preserve behavior and existing test explanations.

Prioritize incorrect assumptions, broken error handling, authorization gaps, unsafe data changes, concurrency issues, compatibility breaks, and missing verification. A material finding includes:

```text
Impact
Precise file reference
Evidence and concrete failure mode
Smallest useful remediation or verification step
```

Classify a concern without evidence as a question or uncovered risk, not as a defect.

For a standalone small fix, use the [small-task test rule](../team-core/references/test-acceptance-contract.md#tier-selection-reuse-and-resource-limits): check affected evidence and its due handoff without demanding every layer/full suite by default. Preserve risk/gate overrides, complete planned coverage, manual/E2E evidence, and acceptance authority.

## Return paths

- No usable diff or baseline → request the review scope.
- A material issue is confirmed → return it to the owning implementation contract for a focused fix and re-verification.
- Track each material finding to a disposition in the existing issue/Work/Review record: accountable owner, applicable source revision, accepted fix or evidenced reason for rejection/deferral, changed scope, original-symptom/affected-regression results, and whether independent rereview is required and complete. A proposed fix, author acknowledgment or passing unrelated check does not close a finding. A disputed requirement returns to the authorized decision owner; a deferred finding retains its dependent-work restriction and next checkpoint.
- When returning a confirmed issue for repair, preserve its existing identity and cumulative history under the [repair and diagnosis loop guard](../team-core/references/repair-loop-guard.md); review does not reset or replenish an attempt budget.
- A specialized risk is outside review coverage → name the gap and recommend the smallest expanded review.

## Output contract

Report findings ranked by impact, followed by scope inspected, checks performed, evidence, and uncovered risks. If no material issue is found, state the coverage achieved rather than manufacturing stylistic feedback.

At follow-up or final handoff, reconcile material findings against the current submitted scope and evidence. Retain prior review for unchanged inputs, and apply affected-scope rereview when a fix changes material behavior, contracts, authorization or assumptions, or when an independent gate remains due. Record the actual independent conclusion; unavailable/failed review remains a gap and Lead/author self-check is labeled non-independent. The Lead may continue independently authorized parts but cannot self-certify a required independent gate. Keep resolved, rejected, deferred and still-open dispositions explicit without creating a new tracker, status schema or mandatory extra Reviewer for low-risk work.
