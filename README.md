# Codex Multi-Agent Kit

English | [简体中文](README.zh-CN.md)

A small, user-level development team for Codex. Give it a development goal; the Lead coordinates planning, implementation, testing, and review through native Codex subagents and Skills. It does not require ECC, OMX, a task daemon, or another agent harness at runtime.

## Start here

Use this Kit when you want repeatable development handoffs instead of writing a new coordination prompt for every task. You can also start with planning or a read-only review.

| Your next task | Start with |
| --- | --- |
| Route a task through the appropriate Team workflow | `$team <goal>` |
| Understand a change before editing | `$team-plan <goal>` |
| Implement a feature with verification | `$team-dev <goal>` |
| Check a branch or diff | `$team-review <scope>` |
| Investigate a failure with an unclear cause | `$team-debug <symptom>` |
| Follow findings to discover what to improve next | `$team-improve <goal>` |

**First visit:** [install with Codex](docs/codex-install.md), then follow the [first-task walkthrough](docs/first-task.md). The walkthrough includes a small development exercise, acceptance checks, and a way to report where you got stuck.

You are on the `Beta` branch, the preview branch for upcoming Kit changes. Changes to `Beta` go through pull requests. For the default installation, see [`master`](https://github.com/wo-shi-lao-luo/codex_multi_agent/tree/master). Model availability and permissions depend on your Codex account and client. Its instructions and validators do not guarantee runtime behavior, lower costs, or better results; inspect the actual changes and verification evidence.

Current release: `2.10.0` (Beta preview)

For larger tasks, the scheduler selects batches of independent work using available capacity, dependencies and exclusive file ownership. The Lead starts agents through Codex, coordinates integration and can take an interruptible task. Developers test their changes before handoff. One integrator smoke-tests the combined result. Testers can verify the frozen result while unrelated development continues. Small tasks can stay with the Lead. See the [orchestration commands](skills/team-core/references/orchestration-cli.md).

The session view shows task progress alongside an agent activity timeline. Optional dispatch signals can remind the Lead to check the queue when a child stops. They require trusted Hooks and an armed session turn. A stop alone cannot approve work, release resources or launch another agent.

The Beta line includes a standalone browser Task Board with project and session switching, human handoffs on cards, and expanded Team feedback and task planning. See the [changelog](CHANGELOG.md) for details. The full Windows x64 user installer reuses a compatible Node.js `>=26.13.0 <27`/SQLite `>=3.54.0` pair or provisions pinned Node.js `26.13.0` into a private cache; it verifies the official archive digest and does not change `PATH` or install global npm packages. `-WhatIf` does not download or provision. The lower-level payload deployer stays offline. Team guidance can be read without Node; executing Board commands requires its runtime through the installed `task-board.ps1` launcher, with explicit exemption or safe degradation when applicable. The default test run requires a compatible Board runtime or an explicitly supplied runtime archive and has no network fallback. macOS and Linux runtime installation remain unverified. See [installation](docs/codex-install.md), [setup and diagnostics](docs/setup.md), the [Task Board contract](skills/team-core/references/task-coordination.md), [design](docs/task-coordination-design.md), and [implementation plan](docs/task-coordination-plan.md). Full installation verifies the runtime and installation receipt. Run the launcher doctor separately on a trusted installation; actual Codex-session loading is checked separately.

With the optional Team Observer enabled, authorized execution can request a right-side session view in Codex Desktop, including single-Lead work. The view is read-only, and the current host must support opening it. Ordinary questions, standalone consultation and user opt-out remain exempt. The Lead reports meaningful milestones, while task coordination and human acceptance keep their existing protections.

The optional observer uses the registered MCP and lifecycle Hooks for session activity. Review and trust the Hooks separately in Codex. Without Observer registration, existing installations retain the legacy record-only behavior. A queued opening does not confirm that the panel was visible. See the [development observer contract](skills/team-core/references/task-coordination.md#development-observer) and [installation options](docs/codex-install.md#optional-team-observer).

## Entry points

- `$team <goal>` — the recommended unified entry. Codex may task-match `$team` when you ask for engineering work, or you can invoke it explicitly. The Lead selects or combines existing workflows from intent, authority, evidence, and risk; a second command is not needed. Small fixes, test-only requests, and scoped maintenance can qualify; ordinary factual questions do not enter the full lifecycle. A direct workflow choice or opt-out wins. Automatic selection is best effort, not a guarantee of host loading; explicit `$team` remains the reliable fallback. The entry applies only to the current task and relevant follow-ups. See the [workflow-routing contract](skills/team-core/references/workflow-routing.md).
- `$team-dev <goal>` — plan, implement, test, review, and report a development task.
- `$team-plan <goal>` — produce a decision-ready plan without editing code.
- `$team-review <scope>` — review a branch, diff, or change set in parallel.
- `$team-debug <symptom>` — investigate an uncertain failure before changing code.
- `$team-improve <goal>` — [follow findings across an area](skills/team-improve/SKILL.md). The Team entry can select this in ordinary or Persistent Mode. Ask for a report to keep it read-only, or authorize fixes within a scope. A time limit does not grant permission to edit.
- `$team-ai-simulate <AI agent or workflow>` — explicitly prototype bounded AI behavior locally before deciding whether to engineer it.
- `$team-doc-check <task>` — adopt or recheck project documentation and produce a scoped readiness assessment.
- `$team-project-rules <task>` — review, draft, or maintain the target project's `AGENTS.md` guidance.
- `$team-code-maintain <files>` — safely format assigned code or accept a completed-owner readability pass.
- `$team-delivery-check <operation>` — check a planned commit, push, pull request, merge, release, or installation source against project policy and current evidence.

## Team

`team-explorer`, `team-researcher`, `team-architect`, `team-ai-architect`, `team-docs-maintainer`, `team-designer`, `team-data-scientist`, `team-frontend-engineer`, `team-backend-engineer`, `team-fullstack-engineer`, `team-database-specialist`, `team-tester`, `team-ai-tester`, `team-reviewer`, `team-ai-simulation-actor-basic`, `team-ai-simulation-actor-advanced`, `team-ai-engineer`, `team-code-maintainer`, and `team-delivery-checker` are Codex custom agents. `team-designer` provides conditional page-design guidance; one engineer owns the production UI for each journey. `team-data-scientist` is an optional research role for reproducible data analysis and traditional/deep-learning prototypes; production database changes remain with the database specialist, application LLM workflows with the AI engineer, and independent project acceptance with the existing Tester/Reviewer. The basic and advanced simulation actors serve one bounded behavior node with the same restrictions; `team-ai-architect` proposes AI-domain designs, `team-ai-engineer` implements assigned AI application behavior, `team-ai-tester` evaluates assigned application AI behavior and simulation cases, `team-code-maintainer` handles assigned behavior-preserving formatting, and `team-delivery-checker` assesses Git delivery scope, project policy, and evidence without changing Git or executing delivery. The main Codex thread is the Lead and owns the task state, integration, and final answer.

For bounded external web research, `$team` can use `team-researcher` (`gpt-6-luna` / medium) to gather cited sources, applicability, conflicts and gaps. The Lead controls one shared task budget and authorized peer set; peers may request scoped evidence directly from the existing researcher when host messaging supports it. This does not guarantee lower token use. See the [external research contract](skills/team-core/references/external-research.md).

For bounded factual evidence and clarification, existing peers may message directly only when the Lead's initial grant names them, sets their shared task scope/budget and stop condition, and the host supports the needed action. This needs no per-message approval and does not change Lead authority, role boundaries or higher-priority limits. See the [peer communication contract](skills/team-core/references/peer-communication.md).

For research that needs dataset profiling, statistical analysis, feature/split design or traditional/deep-learning prototypes, `$team` may route to `team-data-scientist` with the [data-science Skill](skills/data-science/SKILL.md). It is optional and task-matched; it does not authorize paid compute/downloads or replace software testing and independent acceptance.

`$team` is a Skill entry used by the Lead, not an additional custom agent or model assignment. Direct workflow entries remain available.

## Model allocation

| Role | Model | Reasoning effort |
| --- | --- | --- |
| Architect | `gpt-6.3-astra` | high |
| Explorer | `gpt-6-luna` | medium |
| Researcher | `gpt-6-luna` | medium |
| Docs maintainer | `gpt-6-luna` | high |
| Designer | `gpt-6.3-astra` | medium |
| Data scientist | `gpt-6.2-sol` | high |
| Frontend, Backend, Full-stack, Tester | `gpt-6.2-sol` | medium |
| AI Tester | `gpt-6.3-astra` | high |
| Database specialist | `gpt-6.2-sol` | high |
| Reviewer | `gpt-6.3-astra` | high |
| AI simulation actor basic | `gpt-6-luna` | medium |
| AI simulation actor advanced | `gpt-6.2-sol` | medium |
| AI architect | `gpt-6.3-astra` | xhigh |
| AI engineer | `gpt-6.2-sol` | medium |
| Code maintainer | `gpt-6-luna` | medium |
| Git delivery checker | `gpt-6-luna` | high |

For the Lead, select GPT-6.2 Sol / medium for everyday development or GPT-6.2 Astra / high for complex architecture and cross-module debugging. Select the model in the main session. The optional configuration fragment sets generic subagents to GPT-6.2 Sol / medium; named team roles retain their explicit profiles. Existing users who merged the old fragment must update its two `default_subagent_*` values explicitly; the installer does not merge global configuration.

These are workload choices, not measured quality guarantees. See the official [subagent model guidance](https://learn.chatgpt.com/docs/agent-configuration/subagents). Confirm availability in the target account/client before use.

The Lead checks material design decisions before implementation. The five GPT-6.3 Astra profiles apply only to the named roles above. They do not change the Lead or generic subagent defaults. Compare omissions, rework and completion time on representative projects.

The kit does not implement automatic model fallback. Keep previous model assignments in Git history as a manual recovery reference, not a second active profile. If a model is unavailable or shows a reproducible regression, first identify the cause and confirm a replacement is available; make an explicit, scoped configuration change with matching validator updates and verification. Do not silently switch models or assume a legacy model bypasses service outages or account limits.

Version `2.0.0` adds the optional session Task Board, serial Lead execution, principal-aware independent evidence, and registered same-repository workspaces to the existing Team workflows; see the [changelog](CHANGELOG.md). It remains a 2.x preview, not a stable-release declaration. Use the installation receipt's source commit and package digest to identify installed content, not the version number alone.

When a commit, push, pull request, merge, release, or installation source decision is in scope, `$team-delivery-check` assesses the operation's exact Git scope against project policy and current evidence. It can activate when that delivery intent is clear; ordinary edits and code review alone do not activate it. The collector is read-only, and its mechanical `ready-for-review` result is not semantic approval or permission to perform the Git action. See the [Git delivery contract](skills/team-core/references/git-delivery.md).

Risk-proportional frontend and backend guidance selects checks for actual client or service risks; a demo label does not waive real data, permission, or side-effect risks, while static fake-data work does not inherit blanket production hardening. See the [shared web engineering guide](skills/team-core/references/web-engineering.md) and its conditional [frontend](skills/frontend-engineering/references/state-data.md) and [backend](skills/backend-engineering/references/service-reliability.md) references.

## Application AI development and architecture changes

For AI agents and workflows in your own applications, [ai-engineering](skills/ai-engineering/SKILL.md) routes relevant work to shared guides for [workflow shape](skills/team-core/references/ai-workflow-design.md), [instructions and reusable Skills](skills/team-core/references/ai-instruction-design.md), [context assembly and retention](skills/team-core/references/ai-context-design.md), and [tool contracts and side effects](skills/team-core/references/ai-tool-design.md). Use only the guides needed for the task. They help define the target application's behavior; Codex development Skills and file links do not automatically reach the application's model.

The dedicated [ai-testing-engineering](skills/ai-testing-engineering/SKILL.md) Skill and `team-ai-tester` cover application AI behavior. Ordinary software tests still cover deterministic code and integration boundaries. Independent review traces approved intent through the authoritative instruction/workflow source, actual runtime assembly and calls, and verification evidence; static checks alone do not prove adherence or better outcomes.

Material architecture, contract or workflow changes use the [migration-completeness guide](skills/team-core/references/architecture-migration.md) to check affected consumers, state/completion gates, configuration, data and compatibility. Completion reports distinguish a finished component from a finished product migration and identify pending verification. The guide reuses existing project authorities and stage packets; it does not require an exhaustive migration pass for an internal change that preserves behavior and contracts.

## Install for one user

### Human quickstart

Use Codex on the machine where the Kit should be installed and share the [Kit repository](https://github.com/wo-shi-lao-luo/codex_multi_agent). You do not need to clone it manually. If Codex needs a local checkout, it should confirm a safe new destination with you first. A remote/cloud Codex session cannot install files on your computer.

### Copyable request for Codex

> Please install or update this Kit for the current user on this machine from https://github.com/wo-shi-lao-luo/codex_multi_agent. Read its README and `docs/codex-install.md`; if you need a local checkout, ask me to confirm a safe new destination first. Use a local executor, follow the guide, and stop if the source or a conflict is uncertain.

### Manual installation (optional)

The shared implementation targets Windows, macOS, and Linux using PowerShell 7. Install `pwsh` separately, then run these commands from this repository in PowerShell or your usual shell. See [platform setup](docs/platform-support.md) for prerequisites and filesystem limits, and the [platform matrix](docs/platform-support.md#platform-matrix-and-evidence) for historical verification coverage and remaining limits.

For guided macOS/Linux setup, start with the read-only readiness check, then explicitly install and verify:

```sh
sh scripts/setup.sh
sh scripts/setup.sh -Action Install
sh scripts/setup.sh -Action Verify
```

The setup helper uses existing PowerShell and Codex installations, guides missing prerequisites, and checks installed Skill discovery without login or inference. See the [setup guide](docs/setup.md) for approved-route dependency preparation, options, and sandbox requirements. The direct PowerShell commands remain available on all three platforms:

```powershell
pwsh -NoProfile -File ./scripts/validate.ps1
pwsh -NoProfile -File ./scripts/install-user.ps1
```

To update an existing installation, use:

```powershell
pwsh -NoProfile -File ./scripts/update-user.ps1
```

The [Codex installation guide](docs/codex-install.md) explains source selection, preview and discovery checks. The update entrypoint uses the same receipt, `-WhatIf`, conflict protection, and `-Force` backup behavior as the installer. It changes Codex configuration only for explicitly enabled integration options. Install, upgrade and downgrade share one deployment manager. Receipt-owned components absent from the target are removed, including obsolete files inside retained Skills. Unknown or modified contents block replacement unless explicitly backed up with `-Force`. See [safe deployment](docs/safe-deployment.md) to pin a tested stable snapshot before trying a new version, restore offline, or deploy a local Git commit without changing the checkout. Backups and the recovery manager intentionally remain outside agent/Skill discovery; project data is not rolled back.

To verify the distributable package without touching your actual Codex or Skills directories, run:

```powershell
pwsh -NoProfile -File ./scripts/test.ps1
```

The runner invokes both validators and isolated suites in separate PowerShell processes, records environment and outcomes, and fails when a required prerequisite is unavailable. The full suite needs Git, Node.js for local fixtures, and a compatible Task Board runtime or explicit runtime archive; it does not download dependencies. Installer-focused suites run offline. Tests use unique system-temporary directories and remove their fixtures. Coverage includes package metadata, stage verification, installation/update/recovery, local runtime helpers, AI simulation, generated-artifact protection, formatter behavior, Team routing, Git delivery evidence, shared test support, web guidance, and Windows/Unix filesystem boundaries.

To validate public documentation structure and synchronization separately from package validation, run:

```powershell
pwsh -NoProfile -File ./scripts/validate-docs.ps1 -ProjectRoot .
pwsh -NoProfile -File ./tests/test-bilingual-docs.ps1
```

The installer copies agents to `~/.codex/agents` and Skills (including the internal `team-core` policy bundle and feedback runtime) to `~/.agents/skills`. It leaves `~/.codex/config.toml` unchanged unless you explicitly opt in to a managed integration. The optional [`config/recommended-config.toml`](config/recommended-config.toml) recommends a ceiling of six concurrently open child threads per session, excluding the Lead. If you already merged an older fragment, explicitly update `max_concurrent_threads_per_session` from `3` to `6`. The active Codex session may enforce a lower limit; a config value does not prove the setting is loaded or that six threads are available.

The installer validates the kit before writing. Use `-WhatIf` to preview its actions. It stops on an existing file or Skill directory unless it is an unchanged installation recorded by the kit; use `-Force` only when you want conflicting destinations backed up and replaced. Linked or case-colliding managed paths remain refused even with `-Force`. The installation receipt and backups are stored under `~/.agents/codex-multi-agent/` by default.

Agent names use the `team-` prefix to avoid collisions with personal agents. Historical components absent from the installation receipt are left untouched; inspect their ownership before removing them manually.

Version `2.0.0` added the Task Board and workspace-aware execution, user-perspective QA, safe PR target synchronization, portable setup and verification, unified `$team` entry, Git delivery checking, risk-proportional web guidance, shared test support, AI development/evaluation guidance, migration completeness and first-use onboarding on the 2.x preview line. It was not a stable-release declaration. Kit-owned local generated artifacts use narrow Git protection and an index check. Documentation governance metadata, index and review records stay on disk locally but are not shared through Git; a fresh checkout must establish its own adoption/review state. User-authored project documents, PRDs, Blueprint, verification packets and native specs remain versionable. Tracked local artifacts and explicit include-rule conflicts need a user decision. The kit installs no Git hooks or background watcher, and manual forced staging remains possible. See [generated-artifact Git protection](skills/team-core/references/generated-artifacts.md). See [feedback recording](skills/team-core/references/feedback-recording.md#purpose-and-boundary) for eligible workflows and when to record a result. `$team-ai-simulate` keeps its own bounded local run trace. On the standard path, `$team-dev` creates and validates Git-tracked stage verification packets in target projects; eligible light work uses concise existing records while preserving any required stage/spec/manual artifacts. Both paths use `test-first` where practical and documented alternatives where it is not. Before the first repair proposal and each materially changed strategy, the workflow checks the failure mechanism and proportionate verification; case-specific workarounds require explicit bounded user approval. Review the strategy after two failed repairs or two inconclusive checks in a row. Continue while evidence narrows the cause or confirms improvement. Pause after three consecutive steps without progress, at an explicit limit or when a decision is needed. Use local evidence for project defects and check upstream sources when platform behavior matters. Healthy long operations have task-specific checkpoints. Test execution uses risk tiers and evidence-based reuse, with scoped Explorer discovery available when the test surface is unclear; required E2E/manual scope and repository gates remain authoritative. See [repair decision check and diagnosis loop guard](skills/team-core/references/repair-loop-guard.md), [feedback recording](skills/team-core/references/feedback-recording.md), [test and acceptance contract](skills/team-core/references/test-acceptance-contract.md), [TDD protocol](skills/team-core/references/tdd-protocol.md), [code comment contract](skills/team-core/references/code-comments.md), [code readability contract](skills/team-core/references/code-readability.md), [scoped formatter tool](docs/formatter-tool.md), [project rules](skills/team-core/references/project-rules.md), [AI simulation guide](docs/ai-simulation.md), [versioning policy](docs/release-versioning.md), and the [changelog](CHANGELOG.md). Version 0.1.0 also renamed `sql-safety` to `database-engineering` and `test-strategy` to `testing-engineering`. Historical Skill directories not recorded in the receipt remain untouched; receipt-owned retired Skills are reconciled against the selected target.

The Lead can design and implement a page directly. Delegate design to `team-designer` when a specialist or independent judgment is needed. For delegated implementation, one `team-frontend-engineer` or a `team-fullstack-engineer` responsible for a bounded cross-layer change owns the page or flow. See the [UI delivery contract](skills/team-core/references/ui-quality.md). Use [UX design](skills/ux-design/SKILL.md) for user journeys, controls and recovery. Use [frontend design](skills/frontend-design/SKILL.md) for layout, visual refinement and critique. Both Skills are built in. Keep rendered inspection separate from functional tests. Check [what users can see and operate](skills/team-core/references/ui-coverage.md) for each required combination of region, layout and interaction state. Identify missing rendered evidence and withhold readiness for the affected scope.

Restart Codex if a newly installed Skill is not immediately visible.

## Operating rules

[Workspace governance](skills/team-core/references/workspace-governance.md) follows the project folder map and keeps current guidance separate from historical evidence. For system replacements, check what the default commands actually run. New scratch protection defaults to `_work/` at any depth. Team checks staged changes and outgoing history for scratch files. Existing tracked files and conflicting policies require review.

Before implementing a component or capability, check suitable internal code, existing dependencies and framework facilities before considering external projects or a custom implementation. Apply the [reuse and third-party guidance](skills/team-core/references/reuse-and-third-party.md) when external selection or adoption is relevant: assess fit, code quality, maintenance, integration cost and the actual license. GitHub stars/forks are signals, not quality guarantees or minimum thresholds. Keep source/version provenance and required notices; unresolved rights pause the affected adoption. No forced web search, new dependency, extra agent or blanket upstream audit is introduced.

Direct formatting/readability requests use `$team-code-maintain` and `team-code-maintainer` with the existing project formatter and scoped checks; the helper neither installs tools nor replaces unsupported formatters. A transfer within material feature work starts after the original writer freezes its files and retains that task's Tester/Reviewer gates. See the [code readability contract](skills/team-core/references/code-readability.md) and [formatter tool guide](docs/formatter-tool.md).

Team does not mean mandatory multi-agent execution. Under the [execution contract](skills/team-core/references/execution-contract.md), understood, bounded, reversible low-impact application changes—including small features, simple wiring and configuration relocation—can use lightweight Lead-owned execution or one fitting specialist. Relevant instructions, domain guidance, practical regression/TDD, comments and real-boundary checks still apply; existing project/stage/manual obligations remain. No full document inventory, schema packet or feedback record is created solely for an eligible lightweight task. Report actual checks as self-checks, not independent evidence. Material risks and required gates retain their applicable roles and checks. See [role routing](skills/team-core/references/role-routing.md) and the [AI evaluation contract](skills/team-core/references/ai-evaluation.md).

`$team-delivery-check` activates only for clear delivery intent. Routine lightweight Commit/Push/PullRequest assessment can be a labeled Lead self-check; independent requests, material/complex scope, release execution and installation-source assessment retain the named checker under the [Git delivery contract](skills/team-core/references/git-delivery.md). Reuse valid scoped evidence, but inspect the current operation and new outgoing intermediate history. Assessment never authorizes Git execution or installation. A tests-only request needs no production writer or invented review diff. Task matching remains best effort and task-local; direct workflow choices and opt-out take precedence.

`$team-plan` and `$team-dev` choose light or fuller design exploration from material risk and unresolved uncertainty, not task/file size; already accepted decisions are not re-gated without relevant new evidence. See the shared [design-exploration contract](skills/team-core/references/design-exploration.md).

Stage test plans use [manual-to-automated coverage](skills/team-core/references/test-acceptance-contract.md#manual-scope-and-automated-coverage): E2E plans include every manual scenario/requirement with equivalent conditions/results and checkpoints. Encountered user additions synchronize E2E and applicable other-layer tests, mappings and affected evidence. Unautomatable observations stay visible pending a user exception decision; plan inclusion is not passing coverage. No background watcher or automatic modification of archived acceptance is introduced.

[Efficient test execution](skills/team-core/references/test-acceptance-contract.md#efficient-test-execution) is the default for Codex-run testing of any product. Prefer repeatable programmatic runners and structured result summaries; cover business-rule combinations broadly through adequate API/integration entrypoints, while retaining complete browser journeys and distinct UI/client risks. Avoid duplicate assertions only with equivalent conditions and evidence; preserve rendered visual checks and manual acceptance. No API, new test seam, screenshot-every-step workflow or measured token-saving claim is imposed.

QA checks use [approved inputs and user-perspective verification](skills/team-core/references/test-acceptance-contract.md#qa-inputs-and-user-perspective-verification). Assigned cases are a minimum: report relevant incidental functional, data, UI and UX issues without turning each run into a whole-app audit. The Lead routes clear authorized defects to the original engineer and brings ambiguous requirements, unrelated changes and preferences to the user. Retest the actual fixed revision; keep quality advice separate from user acceptance. Reuse existing records and proportionate checks, not extra roles or reports.

### Documentation readiness

Team planning/development applies [documentation governance](skills/team-core/references/documentation-governance.md). Existing projects get scoped discovery/adoption; new/changed docs are classified and previous evidence is checked before reuse. The docs/governance marker tracks adoption, not a whole-project pass. Prefer docs/, active applicable PRDs in docs/PRD, and confirmed historical material in docs/legacy; no mandatory document set or empty category directories. Readiness depends on task information, not filenames. Cross-document reviews distinguish redundant detail, complementary guidance, same-scope conflicts and legitimate repeated references; authority is assessed by topic and scope. Unresolved intent remains for user direction, with dependent work paused and independent work allowed to continue. Runtime hashes detect changes but do not certify semantic sufficiency or approval. Checks are task-scoped; there is no background monitoring or automatic OpenSpec adoption.

Confirmed constraints remain applicable through implementation, actual wiring/fallbacks, tests and handoff, including small fixes and debugging; see [constraint continuity](skills/team-core/references/approved-constraints.md). Where a project already has recurring Agent-facing development guidance, [source-map guidance](skills/team-core/references/agent-documentation.md) describes a conditional, source-linked layout and report-only Inspect; it does not scaffold a mandatory tree or certify semantic approval. Use [outcome handoffs](skills/team-core/references/agent-handoffs.md) for coherent continuation and pending acceptance, not a second task list.

At task start, when work first enters a relevant module, and when related rule/command/convention evidence changes, `$team-plan` and `$team-dev` assess applicable project instructions. The Lead brings evidence-backed, task-relevant gaps to the user with a suggested change even when the task did not mention `AGENTS.md`; missing, short, or old files alone do not trigger a proposal. Any target instruction-file write requires approval for its bounded path/rules, while ordinary code-development permission is not enough. Reuse the existing decision record to avoid repeating an unchanged proposal. See the [project-rules contract](skills/team-core/references/project-rules.md) for root/nested scope, overrides and limits; the checks add no background watcher or automatic edits.

### Optional OpenSpec integration (review preview)

The kit can optionally use OpenSpec **1.13.2** as an external specification manager while keeping its own Lead, TDD and acceptance flow. It is not installed or enabled by the kit installer. The adapter requires PowerShell 7 and upstream Node.js 20.19+; see [setup, supported profile and recovery](skills/team-core/references/openspec-integration.md). Existing projects without an opt-in marker are unchanged. Custom schemas/stores are not adapted in this first profile.

Run `tests/test-openspec.ps1` for isolated contract tests. Pass `-OpenSpecEntry <trusted-installation>/bin/openspec.js` to add the real pinned-CLI lifecycle; no dependency downloads occur in tests. This capability is versioned as 0.7.0; assigning a version does not mark it as maintainer-approved stable or update the local installation.


New applications, multi-stage initiatives and material structural changes use a [Project Blueprint](skills/team-core/references/project-blueprint.md). Discover an existing repository before documenting its modules and file responsibilities. Structural refactoring requires explicit user approval; if declined or deferred, preserve the current structure and record its constraints. Stage packets reference the blueprint revision, module IDs, file scope and entrypoint exceptions. Blueprint validation checks document structure; code review checks the actual architecture.

- The recommended ceiling is six concurrently open child threads across the Lead's session, subject to lower host capacity. Usually 2–3 is enough; add more only for ready, independent work. Before exceeding three, explain the reason and record distinct outputs, dependencies, write boundaries and integration in the existing work record. See [adaptive concurrency](skills/team-core/references/role-routing.md#adaptive-child-thread-concurrency).
- For parallel development, the Lead can [manage isolated Git worktrees](skills/team-core/references/orchestration-cli.md#managed-workspaces) with approval, keep test outputs separate and [return work for repair](skills/team-core/references/orchestration-cli.md#repair-and-retest) under a fresh assignment.
- Keep one writer per file or module. If a running task grows, the Lead can [split the remaining work](skills/team-core/references/orchestration.md#replanning-active-work) at a safe checkpoint, preserve uncommitted changes and use separate worktrees or explicitly coordinated disjoint files in the main checkout. The original task still owns integration and acceptance.
- Parallelize only work with ready inputs and independent outputs, such as read-only checks, disjoint files or isolated fixtures. Keep shared mutable test state and dependent work sequential; plan shared-contract changes before a writer starts.
- A role reports findings, touched files, verification, and blockers back to the Lead. Only the Lead claims completion.
- Team workflows preflight needed named roles against the active tool catalog and explicitly select them; task labels or source TOMLs are not proof of role/model loading. Unavailable roles require a user decision before an alternative. Every final response lists the actually used child agents (ID, selected role, task and status), including created failures/retries, or explicitly states none; unconfirmed runtime identity/model stays unknown.

See [architecture](docs/architecture.md), [role routing](skills/team-core/references/role-routing.md), and [source notes](docs/upstreams.md).
