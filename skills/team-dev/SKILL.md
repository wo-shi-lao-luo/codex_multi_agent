---
name: team-dev
description: Run a bounded, evidence-backed Codex development workflow for a feature, bug fix, refactor, or integration. Use explicitly as $team-dev when the user wants coordinated implementation work.
---

# Team development

The Lead owns the requested outcome through [execution and handoff](../team-core/references/execution-contract.md). Follow the user's normal entry through the final observable result, including necessary recovery and readback. Keep context-sensitive work with one owner. Load only the sections that govern the current decision, retaining applicable gates.

Resolve [task document selection](../team-task-docs/SKILL.md#select-the-document-path) once. For adopted documents use the [receiving check](../team-task-docs/SKILL.md#receive-the-document-set) when context changes. Reuse approved decisions.

At execution start or resume, apply the [development observer checkpoint](../team-core/references/task-coordination.md#development-observer). For coordinated or existing legacy work, apply its [coordination and synchronization contract](../team-core/references/task-coordination.md#unified-activation-entry). Report actual outcomes and blockers.

For frontend/backend changes, use the shared [risk-proportional web engineering guide](../team-core/references/web-engineering.md) only to select guidance relevant to the actual client, service, data, and side-effect boundaries. Pass the same material risks to whichever Developer, Tester, and Reviewer roles are assigned within the existing Work contract and packet; this adds no role or workflow stage.


## When to activate

Use for authorized implementation, including a change to Skill behavior or routing. [Workflow routing](../team-core/references/workflow-routing.md) may select this directly. Apply the [risk-proportional light path](../team-core/references/execution-contract.md#risk-proportional-light-path) first. For eligible work, capture goal, risk, acceptance and checks in a short note. Keep applicable project rules, PRDs, existing artifacts, domain checks and practical regression tests. Skip standard-only setup.

Before implementation on either path, briefly check whether a suitable existing project capability, approved dependency, or standard framework fits. Read [reuse and third-party guidance](../team-core/references/reuse-and-third-party.md) when external selection, adoption, copying, or adaptation warrants its detail; do not force web research, extra roles, or an audit for routine reuse.

On either path, apply [file responsibilities and placement](../team-core/references/file-ownership.md#file-responsibilities-and-placement) before editing and check the actual diff before handoff. On the light path, the executor does both checks within the same task.

For application AI use [ai-engineering](../ai-engineering/SKILL.md) and [AI evaluation](../team-core/references/ai-evaluation.md). For analysis or model prototypes use [data-science](../data-science/SKILL.md). Choose specialists by actual responsibility under [role routing](../team-core/references/role-routing.md). Simulation requires explicit prototype intent.

Do not use this workflow to create a task daemon, push branches, merge pull requests, or alter external systems unless the user explicitly asks.

When the user intends a commit, push, pull request, merge, release or installation
source delivery, route the bounded read-only assessment through
[$team-delivery-check](../team-delivery-check/SKILL.md) and the
[Git delivery contract](../team-core/references/git-delivery.md). Ordinary edits do
not trigger this route; delivery execution still needs its own authority.

Choose either path before claiming a broad scope. Keep a bounded serial task with the Lead and one source of evidence. For substantial development, apply the [split decision](../team-core/references/orchestration.md#split-decision): identify independently ready outputs, narrow owners and test design early. Delegate useful ready packages when supported; keep interruptible integration or distinct implementation work with the Lead. Reassess at interface freeze and when work becomes ready.

## Establish the work

Apply [design exploration](../team-core/references/design-exploration.md) to material uncertainty. Assess [documentation governance](../team-core/references/documentation-governance.md) for the affected scope. On the standard path use scoped Status for a reviewed task or establish the initial inventory, then validate the assessment before dependent work. Preserve partial and blocked decisions. Assign document purpose and ownership.

Apply [generated-artifact protection](../team-core/references/generated-artifacts.md) before writing Kit artifacts and at handoff. Inspect the actual index. Resolve tracked/include conflicts with the user.

Carry confirmed constraints through the changed boundary, including small additions/debug fixes, using [approved constraint continuity](../team-core/references/approved-constraints.md); read only applicable authorities. If the project has source-linked Agent guidance, use [Agent documentation](../team-core/references/agent-documentation.md) for selective source checks and bounded reconciliation, not as a required tree or automatic blocker. Keep the current outcome and pending acceptance in the existing record; use [outcome-based handoffs](../team-core/references/agent-handoffs.md) when work pauses, transfers, reopens or changes goal.

At entry and on affected module or evidence changes, check [project rules](../team-core/references/project-rules.md). Surface material gaps only. Obtain bounded approval for instruction-file changes.

Check for `openspec/team-integration.json`. If present, read the [spec lifecycle](../team-core/references/spec-lifecycle.md) in full: use its sole task list, link scenarios/tasks to packets, and run Validate before implementation and CloseCheck before archive. Stop affected work for missing dependencies or stale evidence; never silently fall back or run a competing apply workflow. Without the marker, use the native kit path and do not initialize OpenSpec.

When user actions, discovery or recovery change, reuse the agreed [UX design](../ux-design/SKILL.md)
or resolve the affected decision before dependent work. Verify the journey and
record usability separately from appearance, functionality and human approval.
For visible UI use frontend-design and frontend-engineering with the [UI delivery contract](../team-core/references/ui-quality.md). Keep design and implementation together unless specialist or independent work is justified. Inspect the integrated page.

For new applications, multi-stage work or material structural changes, apply the [Project Blueprint contract](../team-core/references/project-blueprint.md). Its local cleanup boundary permits reversible implementation choices. Obtain approval for structural refactoring.

For file placement or documentation decisions, follow [workspace governance](../team-core/references/workspace-governance.md), including the relevant project folder map on small tasks. For material replacements, apply its linked migration check to the canonical document body and the real default entrypoints.

For material migrations of architecture, contracts, workflow, configuration, eligibility, data/jobs or compatibility, [trace connected consumers and challenge old entries](../team-core/references/architecture-migration.md) including unchanged readers and competing decisions before implementation and at integrated review. Keep structure in the Blueprint and evidence in the existing packet.

Use [execution templates](../team-core/references/execution-templates.md) as needed. Standard work creates or reuses one stage packet before implementation. Map affected behaviors, owners, checks and evidence under the [Test & Acceptance Contract](../team-core/references/test-acceptance-contract.md) and [TDD protocol](../team-core/references/tdd-protocol.md). Validate the plan. Apply [test tiers](../team-core/references/test-acceptance-contract.md#efficient-test-execution) and [scoped regression checks](../team-core/references/test-acceptance-contract.md#tier-selection-reuse-and-resource-limits) by risk.

Apply the [repair decision check](../team-core/references/repair-loop-guard.md#repair-decision-check) at the first proposal or strategy change.

Before dispatch check [delegation necessity](../team-core/references/role-routing.md#delegation-necessity-checkpoint), [capacity](../team-core/references/role-routing.md#adaptive-child-thread-concurrency), [lifecycle](../team-core/references/role-routing.md#child-thread-lifecycle), [file ownership](../team-core/references/file-ownership.md), [task coordination](../team-core/references/task-coordination.md) and [checkout isolation](../team-core/references/isolated-worktrees.md). Declare due gates before execution.

## Execute and integrate

Require each author to exercise their boundary before integration under the [developer handoff](../team-core/references/test-acceptance-contract.md#developer-handoff) rule.

When resuming a broad task or discovering a new independent deliverable mid-flight, [reassess the remaining work](../team-core/references/orchestration.md#replanning-active-work) before continuing under the original write scope.

Resolve only the dependencies needed for the next increment. On concurrent work run the [dispatch loop](../team-core/references/orchestration.md#dispatch-loop) at meaningful changes. Follow the [pipeline](../team-core/references/orchestration.md#pipeline-and-defect-return) from author checks through frozen integration, independent testing and defect return. Advance only work independent of pending results. For migrations or missed checkpoints use [migration batching](../team-core/references/execution-contract.md#migration-batches-and-progress) and [Lead progress inquiries](../team-core/references/role-routing.md#lead-progress-inquiries).

Use separate Testers for independent gates or distinct ready risk checks that benefit from parallel work. The Lead can self-check serial work. A Lead self-check is not independent evidence. Every material implementation still receives independent `team-reviewer` review. Include `team-database-specialist` for material data work. The Lead de-duplicates findings, assigns focused fixes, and keeps the original owner responsible for the changed boundary.

## Verify and close

Review the diff against the [code comment](../team-core/references/code-comments.md) and [readability](../team-core/references/code-readability.md) contracts. Apply formatting transfers before final checks. Record actual outcomes, failures, unavailable checks and remaining user decisions. For [user-perspective QA](../team-core/references/test-acceptance-contract.md#qa-inputs-and-user-perspective-verification) inspect the normal entry, resulting state and affected alternate paths. Report visual and functional evidence separately.

Apply the [readiness check](../team-core/references/test-acceptance-contract.md#readiness-for-human-acceptance) before handing off as ready for human acceptance. Reconcile required automated and Agent preflight cases against the final revision in the existing packet or concise light-path record.

When the change used the task document set or affects a durable project claim, [reconcile the affected docs at handoff](../team-task-docs/SKILL.md#reconcile-at-implementation-handoff). Keep actual verification and pending human decisions in their existing records.

Reconcile actual role calls and source evidence, close eligible children safely, and retain pending human acceptance. On canonical packets run Validate with `-RequireAutomatedEvidence` before claiming readiness. Recheck affected evidence after changes. Follow [outcome-based handoffs](../team-core/references/agent-handoffs.md) on pause, transfer or rework. Apply the [user feedback checkpoint](../team-core/references/feedback-recording.md#capture-explicit-user-feedback) before acting on a qualifying follow-up.

At handoff [explain confirmed escapes and verify feedback status](../team-core/references/feedback-recording.md#follow-through-on-a-reported-gap). Apply the [close procedure](../team-core/references/feedback-recording.md) only when eligible.

## Return paths

For implementation backchecks and independent review, follow the internal mode of the [shared code-review method](../team-core/references/code-review-method.md). Hand off approved intent, the exact source snapshot, actual verification and known gaps; inspect structure/reuse and replaced-code lifecycle. Keep self-check labeled non-independent. When using coordination, declare due independent Board checks before execution and consume actual checker submissions at acceptance. All execution paths retain their required independent review and acceptance gates. Preserve human-decision restrictions and route must-fix findings to the authorized writer, with affected retest/rereview. Read-only review grants no rewrite or repository-cleanup authority.

- New scope, contract, or ownership concern → update the Work contract before continuing.
- Failed verification or valid review finding → assign a focused return to Execute, then rerun the affected verification.
- For repeated failures apply the [repair and diagnosis loop guard](../team-core/references/repair-loop-guard.md). Preserve progress evidence and explicit limits.
- Missing environment, credentials, or user decision → hand off the blocker with the smallest useful next step.

## Output contract

Report changed files, acceptance checks, verification evidence, valid review findings addressed, and remaining risks. Only the Lead claims task completion.

Use the [handoff format](../team-core/references/handoff-format.md) for the actual child-agent roster, including failures/retries/interrupted agents or explicit none; distinguish failed creation attempts with no ID.
