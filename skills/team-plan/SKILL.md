---
name: team-plan
description: Produce a repository-backed engineering design or development plan for review before implementation. Select through Team routing or explicitly as $team-plan for a feature, refactor, integration, or uncertain technical change; planning does not authorize coding.
---

# Team plan

Planning remains exempt from automatic Board initialization. When handing authorized implementation to the same or another Lead, carry the [unified activation entry](../team-core/references/task-coordination.md#unified-activation-entry) and require its actual result at execution start or resume; a prior runtime probe is not activation.

Act as the Lead. This workflow owns **Context → Discover → Contract → Handoff** from the shared [execution contract](../team-core/references/execution-contract.md). Do not edit production code, tests, configuration, or external systems.


## When to activate

Use for a feature, refactor, integration, or technical change that needs repository evidence, an agreed design, ordered work, or an ownership decision before implementation.

When Team is explicitly invoked or task-matched to engineering work, the shared [workflow routing](../team-core/references/workflow-routing.md) may select this planning mode when the request needs a plan. The user does not need to invoke `$team-plan` separately. Direct `$team-plan` remains supported and retains the boundaries below.

Do not use for a one-line factual answer, a request to implement immediately after a sufficient approved plan, or a review of an existing change set; route those to the appropriate direct workflow.

When the proposed product behavior includes an AI agent or workflow, identify prompts, context/history, model/tool calls, state transitions and human gates in the plan. Follow [ai-engineering](../ai-engineering/SKILL.md) to select the simplest sufficient execution shape and pass only applicable shared design guides with the bounded handoff. Use `team-ai-architect` for a read-only proposal only when material AI-specific choices remain unresolved; `team-architect` retains software-wide structure and cross-module architecture. Simulation is optional and explicit; it is not a prerequisite or production authorization.

When the plan includes application AI behavior evaluation, read the shared [AI evaluation contract](../team-core/references/ai-evaluation.md) and identify `team-ai-tester`'s evaluation scope and evidence. Keep ordinary business, integration, UI and harness assertions assigned under shared role routing.

## Build the plan

When the user wants the three reviewable task documents, use [task planning documents](../team-task-docs/SKILL.md#draft-and-review) to draft the Development Plan, System Design, and canonical Test Plan or stage packet. That path performs the shared document backcheck before readiness handoff. Existing evidence and start authority still apply.

At task start, use the shared [risk-proportional design-exploration contract](../team-core/references/design-exploration.md) to choose a light check or fuller exploration from material risk and unresolved uncertainty, not task/file size. An already accepted cross-module design does not need to be reopened unless relevant evidence or scope changed. For child assignments, pass the overall goal, applicable PRD and accepted design/Blueprint revisions, non-goals, relevant constraints/evidence/decisions/unknowns, and the exact applicable shared reference; do not assume conversation or Skill inheritance. Use [approved constraint continuity](../team-core/references/approved-constraints.md) to preserve authority through bounded assignments, and [Agent documentation](../team-core/references/agent-documentation.md) only when the project maintains that source-linked guidance. Explorer supplies bounded facts, Architects propose read-only designs when material questions require them, and no role is added without a concrete need.

Apply the shared [system-fit](../team-core/references/design-exploration.md#system-fit-and-behavior) and [critical-premise evidence](../team-core/references/design-exploration.md#critical-premises-and-technical-evidence) checks before handing off the affected design as ready. Design explains how new and existing behavior works together and why the chosen mechanisms are supported; the implementation plan orders delivery against those contracts. The Lead resolves role-reported critical factual gaps in Discover instead of moving feasibility checks into future implementation tasks. Keep conditional candidates and independently ready parts explicit, without requiring completed production code, real model calls or a literature search for every plan.

Apply [role routing](../team-core/references/role-routing.md) before delegation. Check needed named roles in the active tool catalog, explicitly select them, and use its fallback rules for optional delegation and required gates. Task labels and source profiles do not prove runtime identity. Reconcile actual calls and include the [handoff format](../team-core/references/handoff-format.md)'s actual child roster in the final response, including failures/retries or explicit none.

Read the [documentation governance](../team-core/references/documentation-governance.md) authority in full. Assess task-specific docs, stale evidence and applicable PRDs; use team-docs-maintainer for substantial inventory/consistency work and Explorer for code facts. Report ambiguity rather than resolving it. Planning may identify governance gaps but does not authorize records or claim development readiness; `$team-dev` validates the current assessment before writers start.

Read the [project-rules contract](../team-core/references/project-rules.md) in full and assess applicable instructions at the task/module checkpoints it defines. Surface only material evidenced gaps with the exact path, impact, proposed delta and approval question. Planning never writes target instructions; any later write needs approval for its bounded path/rules. Reuse reachable decisions unless relevant evidence or scope materially changes.

Check for `openspec/team-integration.json`. If present, read the [spec lifecycle](../team-core/references/spec-lifecycle.md) in full: use its sole task list and link scenarios/tasks to packets. Planning may propose artifacts but does not enable the integration, change its configuration, or authorize implementation; missing/stale spec evidence remains explicit. Without the marker, keep the native planning workflow.

Planning-only work does not automatically initialize a Board or grant implementation authority; an explicit user request may display progress within the planning scope. If a plan leads to implementation by one or more agents, include the [default Board activation checkpoint](../team-core/references/task-coordination.md#default-activation-checkpoint) in the handoff so the implementation Lead activates it at task start, before any dependent dispatch. Keep the existing Work or opted-in OpenSpec task list authoritative.

For UI work, read and apply the [UI delivery contract](../team-core/references/ui-quality.md) in full. Assign `team-designer` for requested design consultation/proposals, a missing page, or a material design question that needs independent design work. A bounded, specified adjustment to an established page may stay with the Lead or its single implementation owner; preserve the accepted baseline and required rendered evidence. Keep a lightweight brief, coherent page/flow ownership, baseline resources, shared-style scope, and separate functional/rendered verification. A design-only request does not imply implementation. Do not reduce the product goal to component tickets or add a design-document approval gate.

For a new application, multi-stage effort, or material boundary change, read the [Project Blueprint contract](../team-core/references/project-blueprint.md) in full and assess its gate before breaking work into stages. Distinguish inspected facts from proposals and use its mapping. If not applicable, record that briefly. Planning does not authorize material restructuring. Distinguish behavior-preserving local cleanup within authorized paths from changes to module boundaries, public/shared contracts, ownership, or destructive removal/migration; require explicit approval for the latter and retain a current-structure option when feasible.

For a material architecture, contract, workflow/state, configuration/eligibility, persisted-data/job, or compatibility migration, use the conditional [architecture and contract migration guide](../team-core/references/architecture-migration.md) to map old rules to approved target semantics, actual consumers, owners, and tests. Keep module structure in the Blueprint and acceptance evidence in the existing packet; do not impose an exhaustive migration pass on an internal/model-only change with unchanged approved semantics.

Read [role routing](../team-core/references/role-routing.md) and [file ownership](../team-core/references/file-ownership.md) in full before delegation or assigning ownership. Read [execution templates](../team-core/references/execution-templates.md), the [Test & Acceptance Contract](../team-core/references/test-acceptance-contract.md), and [TDD protocol](../team-core/references/tdd-protocol.md) in full when forming the Work contract and preliminary test plan. Read the [handoff format](../team-core/references/handoff-format.md) in full when preparing the plan handoff; use [outcome-based handoffs](../team-core/references/agent-handoffs.md) for coherent continuity and successor relationships, not a second task list. Read [feedback recording](../team-core/references/feedback-recording.md) in full after that handoff is prepared.

For work likely to propose a repair, read the [repair and diagnosis loop guard](../team-core/references/repair-loop-guard.md) in full. Before proposing a fix, including a first or small repair, or a materially changed strategy, carry its concise decision summary and proportionate verification into the Work contract. For persistent issues, preserve identity/history, mode, allocation, checkpoints and stop condition separately; planning grants no repair/debug authority.

Apply the [efficient test execution and tier rules](../team-core/references/test-acceptance-contract.md#efficient-test-execution) in full when proposing test layers and commands, including the [standalone small-task rule](../team-core/references/test-acceptance-contract.md#tier-selection-reuse-and-resource-limits). Record the entrypoint, real boundary, runner, observation mode and rationale; preserve complete manual coverage. Name iteration, first-usable-chain, and acceptance checkpoints, set due evidence before downstream reliance, and give deferred checks owners/triggers. Do not plan dependent work across known failures or past due evidence. Request scoped Explorer facts only when the surface is not readily known; the plan never decides a required test may be skipped.

1. Create a Task record: outcome, constraints, acceptance checks, and open questions.
2. Discover repository facts. Use `team-explorer` for unfamiliar scope and `team-architect` for cross-module contracts; request bounded findings with evidence.
3. Turn evidence into a Work contract. Define affected boundaries, ownership, compatibility, verification, and rollout or recovery needs when material.
4. Write tasks in dependency order, with an owner, deliverable, dependencies, and verification step for each. Resolve a shared contract before starting work that depends on it; independent work may proceed when already authorized and demonstrably unaffected. Draft conditional tasks with their unresolved premise, dependency and readiness condition instead of withholding the whole plan.
5. Before handoff of each new or materially revised formal design/plan, perform the shared [design and plan backcheck](../team-core/references/design-exploration.md#design-and-plan-backcheck). Trace goals and authority through the representative system flow, evidence, implementation contracts, tasks and observable acceptance; no task assumes facts that discovery did not establish. Keep self-check distinct from independent review and readiness scoped to supported parts.
6. Include use cases, coverage-category decisions, a preliminary behavior-to-test mapping, likely TDD tracks, known test entrypoints and environment gaps, automated/E2E plan, and human verification requirements. `$team-dev` turns this into the tracked, validated stage packet before implementation.

Read the [manual-scope and automated-coverage rules](../team-core/references/test-acceptance-contract.md#manual-scope-and-automated-coverage) in full. Map every manual case to E2E conditions/results and checkpoints, assess other applicable layers, and ask before exceptions or ambiguous scope; planning does not implement tests or rewrite archived acceptance.

## Decision and return gates

- Missing repository facts, conflicting findings, or an unknown test entrypoint → return to Discover.
- An unresolved critical premise could change feasibility, the selected approach or required contract → return the affected conclusion to Discover under the shared evidence check; retain only explicitly conditional candidates and independently supported work, not a decision-ready dependent plan.
- A shared API, schema, generated client, or lockfile has no owner → return to Contract.
- A material product or compatibility decision belongs to the user → present options and pause the affected task.

## Output contract

Return a plan package with:

```text
Objective and acceptance checks
Repository evidence and affected areas
Proposed contracts and compatibility decisions
System interaction and key mechanisms, with applicable evidence, versions and limitations
Ordered tasks: owner, dependency, deliverable, verification
Test, migration, rollout, or recovery strategy
Risks and unresolved decisions
Backcheck scope, conclusion, evidence, revisions and remaining decisions; self-check versus actual independent review
```

State what was verified from the repository or other applicable evidence versus what remains an assumption. Identify reusable native capabilities, business behavior still to implement, and the readiness of each affected decision under the shared design contract. The Lead hands this package to `$team-dev` or the user; it does not claim implementation completion.

After preparing this plan handoff, create the local minimal feedback record described in [feedback recording](../team-core/references/feedback-recording.md). Record evidence quality and unresolved decisions, never repository contents. If recording fails, keep the planning result intact and state the local recording gap only as a remaining risk.
