---
name: team-core
description: Internal reference bundle for Codex Multi-Agent Kit team workflows. Provides the shared execution, routing, ownership, and handoff contracts that team Skills read.
---

# Team core

For implementation review/backchecks and external PR assistance, use the [shared code-review method](references/code-review-method.md). It owns evidence procedure, certainty/impact/disposition, human decisions, structure/reuse/lifecycle and the two review modes. Its evaluation section applies only to authorized review-quality evaluation. The Lead supplies its resolved installed/source location to Reviewer children working in other repositories.

When the Lead authorizes same-task factual/evidence exchange among named child peers, follow the [bounded peer communication contract](references/peer-communication.md). It defines grant contents, allowed topics, shared budgets, escalation and role-specific boundaries; it does not create all-to-all communication.

For bounded external web research and same-task peer handoffs, use the optional `team-researcher` under the [external research contract](references/external-research.md). The Lead retains scope, one shared task budget, authorized peers, lifecycle and integration; peer requests do not create separate research allowances.

For the recommended `$team` entry, whether explicitly invoked or task-matched to engineering work, read [workflow routing](references/workflow-routing.md). It selects and composes existing user-facing workflows without creating a router role or changing their contracts; direct entrypoints and user opt-out remain authoritative. Ordinary factual consultation does not enter a full lifecycle.

When a user intends a Git commit, push, pull request, merge, release or installation
source assessment, route through [$team-delivery-check](../team-delivery-check/SKILL.md)
and read [Git delivery checking](references/git-delivery.md). This conditional
read-only check does not activate for every code edit or replace code review.

For every Team workflow, read [role routing](references/role-routing.md): preflight needed roles against the active tool catalog, explicitly select named roles without silent generic fallback, reconcile actual calls and show the final actual-agent roster under [handoff format](references/handoff-format.md). Source profiles and task labels are not runtime identity evidence.

Ordinary child agents share the task filesystem. If the Lead chooses separate checkouts for parallel production writers, use the conditional [isolated worktree guidance](references/isolated-worktrees.md); no worktree is needed for read-only research or review.

Before planning/implementation and when project docs change, read [documentation governance](references/documentation-governance.md). It assigns document content responsibilities and placement, requires bounded evidence-backed corrections discovered during authorized edits, and preserves active PRD authority, optional categories and user decisions on ambiguity. Its docs/governance marker tracks adoption and scoped review evidence; `scripts/documentation.ps1` detects evidence changes without resolving semantics or moving legacy docs. Carry confirmed user constraints across each stage under [approved constraint continuity](references/approved-constraints.md). When a target project maintains source-linked Agent development guidance, use [Agent documentation and source maps](references/agent-documentation.md) for conditional `docs/agent/` placement and read-only reconciliation; this is not a blanket document tree or a target `AGENTS.md` edit grant.

For `$team-plan` and `$team-dev`, use [risk-proportional design exploration](references/design-exploration.md) to choose a light check or fuller exploration from material risk and uncertainty, not task size. The Lead supplies the bounded context and applicable reference to children; read-only Architects propose, while assigned Developers/Testers check only their scopes. This is not an extra user-approval gate for already accepted decisions.

For actual frontend/backend boundaries, use [risk-proportional web engineering](references/web-engineering.md) as a selective map to the relevant client/service references. It supplements—not replaces—domain Skills, project policy, existing role/packet/TDD contracts, or authorization gates; do not read every linked guide by default.

When selecting, adding, copying or adapting dependencies, code or assets, use [reuse and third-party guidance](references/reuse-and-third-party.md) for proportionate source selection, provenance, license and bounded quality checks. Existing project authority remains in force.

When a Team workflow generates Kit-owned local files in a target Git repository, read the [generated-artifact Git protection contract](references/generated-artifacts.md). It defines narrow profile-based protection, exact task work paths, index checks, conflict handling, the local governance runtime bundle, and formal project evidence that remains versionable.

During `$team-plan` and `$team-dev` preflight, assess applicable target-project instruction coverage at task start, on first entry to a relevant module, and when relevant instruction/command/convention evidence changes. Read the [project-rules contract](references/project-rules.md) for evidence-based proposals, approval scope, deduplication, and candidate discovery. A material gap is presented by the Lead even without an explicit instruction-file request. This workflow checkpoint does not add a background watcher or automatic edit.

When a target project has `openspec/team-integration.json`, read [spec lifecycle](references/spec-lifecycle.md) and [OpenSpec integration](references/openspec-integration.md). This optional adapter keeps the Lead in control and links native specs/tasks to existing stage evidence. Without the marker, do not adopt OpenSpec automatically.

For new pages and visible UI changes, read the [UI delivery contract](references/ui-quality.md). It preserves page-level goals through delegation and separates functional verification from rendered visual inspection; frontend-design supplies the implementation guidance.

For code implementation or review, read the [code comment contract](references/code-comments.md) for layered documentation minimums, mandatory per-test scenario/expected-result explanations, writer self-checks and semantic review.

Apply the [code readability contract](references/code-readability.md) when authoring or reviewing code. For supported configured formatters, use the [portable formatter tool reference](references/formatter-tool.md) and its bounded `scripts/format-code.ps1` flow to plan and check assigned files; require explicit tool-trust and write acknowledgements before execution/application, then review remaining readability and run a final formatter check. Existing unsupported project formatters stay authoritative and require a caller decision. Route an explicit formatting/readability request through `$team-code-maintain`; its exact named role performs bounded formatting without forcing the full `$team-dev` lifecycle for nonbehavioral maintenance.

For project and multi-stage work, read the [Project Blueprint contract](references/project-blueprint.md). `scripts/project-blueprint.ps1` initializes and validates the architecture document; it never reorganizes source code. Discover the existing project and obtain approval for material restructuring or scope expansion. Continue unaffected authorized work while those decisions are pending.

This is a supporting Skill, not a user-facing workflow entrypoint. Team workflow Skills read the files in `references/` so their shared operating contracts ship with the installed kit. Use `references/execution-contract.md` as the common lifecycle, risk-proportional light path and standard-path obligations; use `references/role-routing.md` for responsibility-based routing, independent gates, ownership, and handoffs. Use [outcome-based handoffs](references/agent-handoffs.md) to preserve coherent result state and history across continuation, rework, pause, transfer and goal replacement; it supplements rather than replaces role lifecycle or repair budgets. Pure consultation and read-only workflows do not need implementation roles.

Before any repair proposal, including a first or small fix, and whenever the strategy materially changes, apply the shared [repair decision check](references/repair-loop-guard.md#repair-decision-check). For persistent failures, the same reference separately defines acceptance-based issue identity, cumulative bounded attempts, evidence-triggered external research, the single conditional ordinary repair extension, pause evidence and human-authorized resume; workflow Skills route into it rather than duplicating its thresholds.

For supported `team-dev`, `team-plan`, `team-debug`, and `team-review` closes, including one primary mode selected through `$team`, read [feedback recording](references/feedback-recording.md). Eligible light work does not require a persisted feedback record or runtime call. Other supported work may create at most one record under its final supported primary mode; this does not add a `team` schema value. Integrated debug/review phases are not separate closes. Consultation and standalone special-adapter workflows do not call the runtime. The runtime lives at `scripts/feedback-runtime.ps1`; it does not write inside a business repository or make any external request.

For explicitly requested local prototyping of an AI agent or AI workflow, use `$team-ai-simulate` and read the [AI simulation contract](references/ai-simulation.md). Its local run trace is separate from the `team-core` feedback runtime and does not call that runtime. For authorized implementation of application prompts, context, model/tool protocols or AI workflow state, use `ai-engineering`. When delegating an AI implementation role under [role routing](references/role-routing.md), use `team-ai-engineer`. Use `team-ai-architect` only for material AI design questions, while overall architecture stays with `team-architect`. `ai-engineering` selects the simplest sufficient execution shape and conditionally routes the shared [workflow](references/ai-workflow-design.md), [instruction](references/ai-instruction-design.md), [context](references/ai-context-design.md) and [tool](references/ai-tool-design.md) guides.

For analytical data preparation, statistics, dataset splits, or research model prototypes, use the optional [data-science](../data-science/SKILL.md) Skill and route to `team-data-scientist` only when the task needs that domain. Approved analytical SQL/extraction and assigned ML/DL prototype training/inference remain within that research scope. Material production schema, transaction, query optimization and data repair remain with `team-database-specialist`; application LLM prompts/context/tools/workflow and product integration remain with `team-ai-engineer`.

For application AI evaluation, read [AI evaluation](references/ai-evaluation.md) and route assigned behavior cases to `team-ai-tester`. Use [role routing](references/role-routing.md) to retain ordinary software and harness tests and avoid duplicate Tester roles without distinct coverage.

For an application's replaceable Agent/Workflow boundary, read [AI capability contract](references/ai-capability-contract.md); for live evidence and offline fixture reuse, read [AI record/replay testing](references/ai-record-replay-testing.md). These project-specific contracts do not turn local AI simulation into product testing or a production adapter.

For material architecture, contract, workflow/state, configuration/eligibility, persisted-data/job, or compatibility migrations, use the conditional [architecture and contract migration guide](references/architecture-migration.md). It maps old behavior to approved target contracts and verification; the Blueprint and stage packet retain their existing authority. It is unnecessary for an internal/model-only change with unchanged approved semantics.

For `$team-dev` implementation work, read [test and acceptance contract](references/test-acceptance-contract.md) and [TDD protocol](references/tdd-protocol.md). Its `scripts/stage-verification.ps1` intentionally creates and validates Git-tracked verification packets inside the target project; archival occurs only after a validated, authoritative final manual status.

When a task uses the local execution Board, follow the [task coordination contract](references/task-coordination.md). Ordinary questions, brief explanations, standalone read-only consultation/review and explicit user opt-out are exempt; unresolved prerequisites leave activation pending while independently safe authorized work may continue. The Board does not add agents, reviews, tests or documentation requirements, and the existing direct workflow remains available where the contract permits.

For test planning, execution, or review in Codex workflows, apply the contract's [efficient test execution](references/test-acceptance-contract.md#efficient-test-execution) rule by default; it remains the single source for test tiers, evidence reuse, cost limits, and observation choices.
