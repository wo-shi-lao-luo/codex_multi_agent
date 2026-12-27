# Folder structure

## Purpose

`codex_multi_agent` is the editable source repository for a user-level, Codex-only multi-agent development toolkit.

## Active deliverable

The toolkit source is the current editable master. `scripts/setup.sh` and `scripts/setup-user.ps1` provide optional macOS/Linux readiness, installation, and client-discovery checks. `scripts/install-user.ps1` validates current source and delegates installation to `scripts/deploy-user.ps1`, which also manages explicit downgrade and recovery.

## Directory map

- `.github/ISSUE_TEMPLATE/` — optional bilingual first-use support and usage-feedback forms; no automatic telemetry.

- `agents/` — native Codex custom-agent TOML files.
- `agents/team-docs-maintainer.toml` — Luna/high documentation specialist; bounded assigned-doc maintenance and evidence-backed findings.
- `agents/team-designer.toml` — Astra/medium page-design specialist for a concrete brief or isolated prototype. Does not own production page files.
- `agents/team-researcher.toml` — Luna/medium optional external evidence collector with bounded peer handoffs; Lead owns scope and shared budget.
- `agents/team-data-scientist.toml` — Sol/high on-demand analyst/model-prototyping role; bounded research and prototype ownership, with no automatic paid compute/data/model downloads or independent acceptance/trading authority.
- `agents/team-ai-simulation-actor-basic.toml` and `team-ai-simulation-actor-advanced.toml` — bounded read-only AI workflow actors with the same behavior contract and basic/advanced profiles.
- `agents/team-ai-architect.toml` — Astra/xhigh read-only AI-domain architect, separate from software-wide `team-architect`.
- `agents/team-ai-engineer.toml` — Sol/medium implementation role for assigned AI prompts, context, model/tool protocols and workflow state.
- `agents/team-ai-tester.toml` — Astra/high specialist for assigned application AI behavior evaluation. Production behavior remains with its implementation owner.
- `agents/team-code-maintainer.toml` — Luna/medium role for assigned, behavior-preserving code formatting after ownership is frozen.
- `agents/team-delivery-checker.toml` — Luna/high read-only role for conditional Git delivery policy and evidence assessment.
- `skills/` — reusable Codex Skills. `$team` is the recommended unified composition entry, available for task-matched engineering requests and explicit invocation; other `team-*` Skills remain direct workflow entrypoints. `team-project-rules` also routes from task-time evidence checks in `$team-plan`/`$team-dev`. `team-core` bundles shared contracts and routing references for installation.
- `skills/team/` — unified Lead entrypoint for task-matched engineering work or explicit `$team`; it selects or composes existing workflows without a new role or runtime.
- `skills/team/agents/openai.yaml` — metadata permits best-effort automatic Team selection and explicit invocation; it does not guarantee host selection or loading.
- `skills/team-core/references/workflow-routing.md` — single source for `$team` mode selection, composition and links to existing adapters; domain contracts remain in their existing Skills/references.
- `skills/team-ai-simulate/` — explicit-only local AI agent/workflow prototyping Skill; simulation is separate from production authorization.
- `skills/team-code-maintain/` — implicitly invokable Lead adapter for direct formatting requests and bounded post-freeze readability transfers; behavior changes remain with the original code owner.
- `skills/team-delivery-check/` — conditional Lead adapter for read-only delivery checks when commit, push, pull request, merge, release, or installation-source intent is clear.
- `skills/team-core/scripts/format-code.ps1` and `format-code-powershell.ps1` — bounded Plan/Check/Apply adapter for supported installed formatters; its portable contract is `skills/team-core/references/formatter-tool.md`.
- `skills/ai-engineering/` — AI application behavior Skill for authorized engineering of prompts, context, model/tool protocols and workflow state.
- `skills/data-science/` — optional data analysis and model prototyping Skill; `references/` conditionally covers data preparation, model development, and time-series evaluation. `agents/openai.yaml` supplies Skill UI metadata; the package source does not establish runtime loading.
- `skills/ai-testing-engineering/` — AI application behavior evaluation Skill, with detailed case, rubric and evidence rules in the shared `skills/team-core/references/ai-evaluation.md`.
- `skills/team-core/references/ai-workflow-design.md`, `ai-instruction-design.md`, `ai-context-design.md`, and `ai-tool-design.md` — conditional application AI design guides routed by `ai-engineering`; existing capability, simulation, record/replay and evaluation contracts remain authoritative for their scopes.
- `skills/team-core/references/ai-simulation.md` — shared local simulation context, evidence, privacy and acceptance contract.
- `skills/team-core/references/ai-evaluation.md` — application AI case design, independent judging, model/evaluator identity, stochastic baselines and bounded evidence contract.
- `skills/team-core/references/ai-capability-contract.md` and `ai-record-replay-testing.md` — project-specific Agent/Workflow replacement boundary and distinct live, record, replay and synthetic test evidence contracts.
- `skills/team-core/templates/ai-capability/` — optional concise starting outlines for a target project's capability brief and record/replay test plan; the target project adapts or omits them to match existing authorities.
- `skills/team-core/references/design-exploration.md` — shared risk-proportional design-depth, bounded proposal, approval and decision-reuse contract for Team planning/development.
- `skills/team-core/references/architecture-migration.md` — conditional, cross-cutting map for material architecture, contract, workflow/state, configuration/eligibility, persisted-data/job, and compatibility migrations; existing Blueprint and stage packets remain authoritative.
- `skills/team-core/scripts/ai-simulation.ps1` and `templates/ai-simulation/definition.json` — bounded definition validation, frozen source snapshots, non-replaceable call records with a mutable fail-closed terminal head, and a reusable target-project definition example.
- `skills/team-doc-check/` — documentation readiness/adoption entrypoint; distributed Skill source, not repository discovery configuration.
- `skills/team-project-rules/` — entrypoint for reviewing, drafting and maintaining target-project `AGENTS.md` files.
- `skills/team-core/references/documentation-governance.md` — task-scoped sufficiency, topic-scoped document authority, semantic consolidation and conflict handling, ambiguity and legacy contract with runtime schema.
- `skills/team-core/references/workspace-governance.md` — portable folder-map use, canonical document homes, workspace changes, lifecycle and proportional cleanup rules.
- `skills/team-core/references/isolated-worktrees.md` — conditional managed-worktree binding, frozen local handoff, Lead-owned integration, recovery and cleanup for parallel production writers.
- skills/team-core/references/task-coordination.md — development observer policy and legacy Board executor identity, Lead-inline/self-check, independent evidence, workspace registry and assignment protocol.
- `skills/team-core/references/external-research.md` — bounded source quality, citation and same-task peer research handoff contract.
- skills/team-core/references/peer-communication.md — initial Lead-granted peer messaging scope, shared budgets, escalation and role-specific boundaries.
- `skills/team-core/references/approved-constraints.md`, `agent-documentation.md`, and `agent-handoffs.md` — constraint continuity, conditional source-linked Agent guidance with read-only Inspect, and outcome-based work handoffs.
- `skills/team-core/references/git-delivery.md` — operation-specific Git scope, project-policy authority, evidence freshness, semantic reporting, and read-only collector limits.
- `skills/team-core/references/project-rules.md` — target-project instruction-file authority, candidate discovery, approval and maintenance contract.
- `skills/team-core/scripts/documentation.ps1` — local document inventory, adoption, scoped review and stale-evidence detector.
- `skills/team-core/scripts/agent-docs.ps1` — read-only bounded Inspect for a target project's optional Agent-document source map; no baseline/page/map/Git writes.
- `skills/team-core/scripts/generated-artifacts.ps1` — narrow profile-based local artifact protection and read-only Git-index checks; see `skills/team-core/references/generated-artifacts.md`.
- `skills/team-core/scripts/git-delivery.ps1` — bounded PowerShell 7 collection of local Git delivery evidence; it does not stage, alter refs, access remotes, or execute delivery.
- `skills/team-core/references/generated-artifacts.md` — artifact profiles, durable evidence boundaries, result schema, conflict handling and caller lifecycle.
- `skills/team-core/scripts/project-rules.ps1` — read-only discovery metadata for applicable project instruction-file candidates.
- `skills/team-core/references/code-comments.md` — shared code-comment writing, self-check and review contract.
- `skills/team-core/references/code-readability.md` — formatter-first code readability rules, bounded helper use, safe formatting boundaries, and writer self-check.
- `skills/team-core/references/formatter-tool.md` — portable installed-helper interface, formatter/configuration boundaries, caller authority, result codes and failure limits.
- `skills/team-core/references/role-routing.md` and `handoff-format.md` — named-role availability, explicit invocation evidence and final actual child-agent roster contracts.
- `skills/frontend-design/` — page-design guidance and rendered refinement Skill; paired with frontend-engineering for implementation and distributed by the installer.
- `skills/team-core/references/ui-quality.md` — conditional Designer triggers, UI brief, production page ownership and visual-verification contract.
- `skills/team-core/references/impeccable-integration.md` — applicability, mandatory relevant use, availability resolution, permission and evidence rules for the optional-to-install Impeccable capability.
- `skills/team-core/references/impeccable-usage.md` — adapted, pinned-source guide for choosing a proportionate Impeccable workflow by design intent; distributed with its license and attribution in `skills/team-core/references/licenses/`.
- `skills/team-core/references/licenses/impeccable-LICENSE.txt` and `skills/team-core/references/licenses/impeccable-NOTICE.md` — exact Apache-2.0 license and scoped attribution for the adapted usage guide; not a bundled Impeccable runtime.
- `skills/team-core/references/web-engineering.md` — selective risk map for actual frontend/backend boundaries; it routes to relevant references without adding a workflow or blanket audit.
- `skills/frontend-engineering/references/state-data.md` and `usability-performance.md` — conditional frontend state/data and interaction/performance guidance.
- `skills/backend-engineering/references/service-reliability.md` — conditional API, job, dependency, retry, and side-effect reliability guidance.
- `skills/team-core/references/spec-lifecycle.md` and `openspec-integration.md` — optional specification lifecycle and pinned external CLI contract.
- `skills/team-core/scripts/openspec-*.ps1` and `spec-traceability.ps1` — optional CLI boundary, safe paths, input snapshots and evidence-link checks.
- `skills/team-core/templates/openspec/` — independently authored native-schema configuration, copied only on explicit project enablement.
- `config/` — an optional, manually merged Codex configuration fragment.
- `packages/task-board/` — the editable Task Board implementation source; its Node.js `>=26.13 <27` and standard-library `node:sqlite`/SQLite `>=3.54` requirements apply only to this optional capability. Its project-scoped SQLite data is local and ignored by Git.
- `packages/task-board/src/` and `packages/task-board/web/` — Task Board CLI, storage, coordination, local service and read-only real-time observer source; control operations remain caller-held and separately authenticated.
- `skills/team-core/runtime/task-board/` — generated Task Board install runtime; present and passing offline package validation, but not published or installed into a user's home.
- `scripts/build-task-board.mjs` — Task Board runtime build entrypoint; the selected prebuilt runtime is verified offline by the existing PowerShell deployer without building source or downloading Node.js.
- `tests/task-board/` and `tests/test-task-board-package.ps1` — isolated Task Board source and package-distribution coverage.
- `docs/task-coordination-design.md` and `docs/task-coordination-plan.md` — Task Board approved design and staged implementation plan; the current execution identity/workspace protocol is defined in `skills/team-core/references/task-coordination.md`.
- `scripts/` — user-level validation, installation, and safe update helpers.
- `scripts/setup.sh` and `scripts/setup-user.ps1` — macOS/Linux setup entrypoints; default readiness checks, explicit installation, and offline client Skill verification using existing runtimes. The optional Observer registration is managed by `scripts/configure-team-observer.ps1` and the explicit `-EnableObserver` installer option.
- `docs/setup.md` — setup commands, manual dependency guidance, sandbox prerequisites, optional Impeccable reminder and usage links, and failure recovery.
- `scripts/test.ps1` — common offline test runner for Windows, macOS and Linux; two validators and selected suites, with per-check process results and prerequisite reporting.
- `skills/team-core/scripts/platform-filesystem.ps1` — installed runtime filesystem primitives; the standalone deployment manager keeps its own recovery-safe implementation.
- `tests/test-portability.ps1` — isolated platform path, link, case-identity and runtime regressions.
- `tests/helpers/platform.ps1` — test-only temporary-root, executable and link-fixture helpers.
- `.github/workflows/platform-tests.yml` — manually dispatched checks on preprovisioned self-hosted platform runners; no checkout or dependency download step.
- `.github/workflows/platform-tests-hosted.yml` — GitHub-hosted checks with pinned actions, manual dispatch and a push trigger restricted to `zhiheng`; publication and execution require approved connectivity.
- `docs/platform-support.md` — platform setup, filesystem contract, supported matrix, verification procedure and concise historical coverage summary.
- `scripts/deploy-user.ps1` — self-contained versioned deployment/recovery manager; installed copies live outside Skill discovery paths.
- `docs/safe-deployment.md` — durable installation, stable snapshot, downgrade, recovery and retention guide.
- `docs/codex-install.md` — local Codex user installation and update steps, source checks, preview, and runtime-discovery limits.
- `tests/test-deployment.ps1` — isolated fake-home deployment and fault-injection suite; no actual installation.
- `tests/test-documentation.ps1` — isolated existing-project adoption and readiness/ambiguity regression tests.
- `tests/test-agent-documentation.ps1` — isolated source-map Inspect regression coverage, registered as one of the runner's suites.
- `tests/` — isolated package, installation, feedback, AI-simulation, AI-design/evaluation, generated-artifact, formatter, Team routing, Git delivery, shared test support, web engineering, stage-verification and project-blueprint tests.
- `tests/helpers/` — shared test-only process capture, bounded package copying, complete fingerprints and owned sandbox cleanup; scenarios remain in their suites.
- `tests/fixtures/` — controlled CLI doubles for transport and partial-failure regression tests; never production runtimes.
- `docs/verification/` — local-only verification notes and task records; retained on disk, ignored by Git and absent from fresh clones. Versioned reusable tests remain under `tests/`.
- `docs/governance/` — local documentation-adoption metadata, navigation index and scoped review runtime state, when initialized. The Kit keeps `documentation.json`, `doc-index.md` and the entire `reviews/` subtree on disk but outside Git; user-authored governance documents elsewhere remain versionable. A fresh checkout establishes its own adoption/review state from available documents. See `skills/team-core/references/generated-artifacts.md` for exact protection boundaries.
- `docs/PRD/` — product requirements when needed; do not create an empty folder merely for template completeness.
- `docs/legacy/` — confirmed superseded project documentation, preserving replacement/reason and references; no automatic age-based moves.
- `docs/examples/` — reproducible maintainer-run examples with source, tests and redacted evidence; examples are not installation/adoption or automated human-acceptance claims.
- `docs/` — durable, project-facing documentation. Keep one current canonical body per enduring topic and link to it from an existing index or, when useful, `docs/README.md`. Put product requirements in `docs/PRD/`, use established architecture/development/API/testing folders for their durable sources, and reserve `docs/legacy/` for confirmed superseded material. Task plans/designs are scoped review inputs; task-level evidence stays in the applicable verification record. Consolidate confirmed durable changes into the canonical body. Create only categories the project needs. See `skills/team-core/references/documentation-governance.md` and `workspace-governance.md`.
- `docs/ai-simulation.md` — target-project local simulation workflow, evidence limits and engineering handoff guide.
- `docs/formatter-tool.md` — repository-facing navigation and verification-maintenance notes for the installed formatter tool; the portable Skill reference is normative.
- `docs/superpowers/specs/` — local dated architectural designs; retained on disk but ignored by Git and absent from fresh clones.
- `docs/superpowers/plans/` — local dated implementation plans; retained on disk but ignored by Git and absent from fresh clones.
- `docs/release-versioning.md` — release-numbering policy for maintainers.
- `scripts/validate-docs.ps1` — repository-only structural checks for the English/Simplified Chinese public documentation pairs; separate from package validation and installation.
- `tests/test-bilingual-docs.ps1` — isolated regression tests for paired public-document structure, technical-value drift and read-only behavior.
- `backlog/` — local confirmed engineering improvements deferred for later work; retained on disk but ignored by Git and absent from fresh clones.
- `_work/` — repository-local task inputs, logs, temporary runners, scenarios and generated intermediates; retained on disk, ignored by Git and absent from fresh clones.
- `CHANGELOG.md` — public release history for this distributable kit.
- `CHANGELOG.zh-CN.md` — complete Simplified Chinese release history paired with `CHANGELOG.md`.
- `README.md` and `README.zh-CN.md` — default English and Simplified Chinese public entrypoints.
- `VERSION` — the distributable kit version recorded by the installer.

## Conventions

Keep this repository as the source of truth. Do not edit installed copies under a user's home directory; change this repository and rerun the installer. Do not add a general-purpose agent, connector, hook, or background service without a concrete workflow need.

Keep `backlog/` and `docs/superpowers/` local only. Do not force-add their contents or link required public setup/runtime instructions to them. Removing existing entries from Git tracking preserves local files; the deletion reaches the remote branch after commit and push, without erasing historical commits. Shared authoritative requirements and reusable workflow contracts belong in versioned locations outside these local-only directories.

Keep task work under one explicitly owned `_work/<task>/` subtree. Reusable tests, helper source and authoritative documents belong in `tests/`, `scripts/` or `docs/`, as appropriate. The `_work/` directory rule applies at every depth and preserves local files; it does not delete them, remove tracked files from the index, grant ownership of sibling tasks, or authorize cleanup.

Before creating or moving material files, check this map and the relevant existing paths. Update the map only when an important folder purpose, canonical entrypoint, or durable lifecycle rule changes. It describes important locations and ownership, not every file; it does not replace the canonical document or project instructions.

## Archive policy

System-owned documentation-governance reviews, including local history under `docs/governance/reviews/archive/`, remain in place as local runtime state; Git ignore rules do not delete or move them. For other authorized artifact lifecycle work, move clearly superseded generated artifacts to `待删除/<date>_<reason>/` reversibly and preserve source, installed configuration, and user-created project files.
