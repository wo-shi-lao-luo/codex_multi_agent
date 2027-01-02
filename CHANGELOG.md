# Changelog

English | [简体中文](CHANGELOG.zh-CN.md)

The two historical `0.10.1` preview records came from separate development branches. Both retain their original release text and dates, `2026-10-04` and `2026-10-10`.

## [2.10.0] - 2027-01-03

### Added

- Use the built-in `ux-design` Skill for user journeys, interaction states, recovery and AI controls. Design, implementation and QA share the existing brief.
- Inspect outstanding invitations and remaining capacity in `dispatch-status`. Use `nextBefore` as `before` to page through older results or look up an exact `attemptId`.

### Fixed

- Boards with 100 completed dispatches can continue in place, including repairs and repeat checks. Only outstanding invitations count toward the limit of 100. History, assignment permissions and resource protections stay intact.

## [2.9.0] - 2027-01-02

### Added

- Use `workspace-manage` to prepare isolated Git worktrees, integrate reviewed commits and retire clean checkouts after acceptance. The Lead checks the pinned baseline, authorized paths and runtime inputs.
- Use `task-output` for assignment-specific test artifacts and `resume-repair` to return released work to its original author under a fresh assignment when the contract still applies.

### Changed

- The built-in frontend design Skill now covers design exploration, critique and refinement without Impeccable. Check for competing actions across the whole screen. Independently installed copies of Impeccable stay in place.
- Show why a progress report was blocked and distinguish superseded verification from checks that still require reconciliation. Preserve the original evidence.

## [2.8.0] - 2027-01-02

### Added

- Schedule independent work in batches using observed capacity, dependencies and file ownership. The Lead can integrate results or take an interruptible task while other agents work.
- View task progress and observed agent activity together. Optional dispatch signals can prompt the Lead to reassess ready work when a child stops. Only the Lead invokes native agents.

### Changed

- Split an active package without losing its goal or acceptance gates. Preserve earlier task contracts and distinguish unknown timings from measured intervals.

## [2.7.0] - 2027-01-01

### Added

- Use `$team-improve` to investigate an engineering goal and choose the next check from the findings. The Team entry applies the same criteria in ordinary and Persistent Mode. A report-only scan stays read-only.
- Authorize scoped fixes or delegate successive batches with an explicit execution budget. The Lead tracks coverage, preserves repair history and stops when further work has no justified benefit.

### Changed

- Improvement work reuses existing dispatch, verification and progress reporting. Feedback supports `team-improve` and records at most one eligible workflow close across rounds and resumptions.

## [2.6.0] - 2027-01-01

### Added

- Assign a bounded change across the UI and backend to `team-fullstack-engineer`. Developers submit focused checks tied to the revision. The integrator smoke-tests the combined result and freezes it for independent testing.
- Use `recheck-start` and `recheck-finish` for a repeat check by an eligible returning tester or reviewer. Each recheck uses a new task and frozen input. Acceptance remains separate.

### Changed

- Include testing in work estimates. Writers share the main checkout only with explicit agreement on disjoint files and compatible resources.
- Distinguish recorded progress from panel visibility in Observer. Reuse verified local ignore rules for generated documentation while keeping portable protection for `_work/`.

## [2.5.0] - 2027-01-01

### Added

- Preview and apply a split of a running task with `replan-preview` and `replan-apply`. The Board checks ownership, preserves declared uncommitted paths and keeps integration and acceptance on the original task.
- Use `dispatch-plan`, `dispatch-bind` and `dispatch-status` to identify reusable workers, bind an observed host invitation and inspect reported phase durations and overlap. Missing observations do not establish actual runtime or model usage.

### Changed

- Clarify capacity field types and how to retry a rejected report without starting another worker. Observer now identifies the Task Board as the progress source for retained tasks and keeps unresolved bindings separate.

## [2.4.0] - 2026-12-31

### Added

- Preview ready work with `schedule` and reserve one assignment with `dispatch-next`. The Lead verifies host capacity and worker identity before handing over work, including to multiple agents with the same role.
- Check pinned worktrees and required runtime assets before dispatch. Independent checks can use frozen inputs while dependent production work waits for accepted results.

### Changed

- Separate routine coordination guidance from detailed Board operations and presentation. Require migration checks to trace affected consumers, unchanged paths and conflicting older rules.

### Fixed

- Keep pending handoffs and retained workspaces protected across retries, cancellations and transfers. Keep unrelated session activity and early Observer progress from misrepresenting task completion.

## [2.3.1] - 2026-12-31

### Changed

- Full installs, updates and setup checks now report Team Observer registration and presentation mode separately from Hook trust and a live panel connection. Clarify how solo tasks start observation when a project already has other boards.
- Check local Markdown fragments and named anchors during validation. Consolidate guidance on document retention, review evidence and scoped Skill handoffs.

### Fixed

- Keep status queries read-only regardless of capitalization. Preserve Codex Hook trust tables when updating or removing the Observer registration.

## [2.3.0] - 2026-12-27

### Added

- The optional Team Observer uses MCP and lifecycle Hooks to show read-only session progress, including solo tasks. It can request a right-side panel in supported Codex Desktop sessions. Registration requires opt-in and Hook trust requires separate review.

### Changed

- Compare the whole screen before and after incremental UI changes. Check whether users can still start their main task, find moved actions and recover from errors on wide and narrow layouts.

## [2.2.3] - 2026-12-24

### Changed

- Check what users can see and operate across affected UI regions, layouts and states. Separate confirmed blockers from missing evidence and flag pixel differences for review.

## [2.2.2] - 2026-12-15

### Changed

- Follow the project folder map, reconcile current documentation in place and verify the real default entrypoints when replacing a system.
- Protect new scratch directories with a portable `_work/` rule while keeping write access task-specific. Team delivery checks now block added or modified scratch files in staged changes and outgoing history, including nested paths.

## [2.2.1] - 2026-12-15

### Changed

- Switch five roles to `gpt-6.3-astra`. Architect, Reviewer and AI Tester use `high`, AI Architect uses `xhigh`, and Designer uses `medium`. Other model assignments stay unchanged.

## [2.2.0] - 2026-12-12

### Changed

- Let the Lead own a complete UI flow and make local implementation decisions within the approved scope. Delegate for expertise or independent checks. Keep permission boundaries and required acceptance checks in place.
- Use evidence of progress to decide when to pause diagnosis. Explicit user limits still apply.
- Check for feedback on existing Team results before routing a request, including questions about a specific problem. Recording still requires opt-in.
- Archive each superseded documentation review as JSON with the full Markdown report embedded. Keep existing archives intact. Use `documentation.ps1 -Action Status` with `-Scope` and `-Task` to see what changed before reusing a review.
- Add `-RequireAutomatedEvidence` to `stage-verification.ps1 -Action Validate` to flag missing automated results while keeping pending manual checks visible.

## [2.1.2] - 2026-12-09

### Changed

- Fold confirmed changes into existing documentation sections at task close. Successive changes to one topic can be consolidated at a defined stage checkpoint. Keep acceptance evidence and necessary decision history in their existing records.

## [2.1.1] - 2026-11-27

### Changed

- Show the entry point, required actions, expected outcome, and result to report directly on dashboard cards that need human work. Mark legacy cards with incomplete instructions and show the next human action in the session sidebar.
- Show the human verification checklist and what to report directly on list cards. Keep dependency setup and receipt validation in the trusted installer and run package fixtures offline.
- Validate release notes against the target branch. Pin the tested Beta commit for stable promotion, and recheck the candidate when master receives a hotfix.

## [2.1.0] - 2026-11-27

### Added

- Open a standalone local Task Board in a browser and switch between registered projects and sessions on one port. The sidebar restores the last session and can group sessions by active Agent work. Cards show their assignments, progress, dependencies, and available evidence.
- Track final human acceptance and intermediate verification, testing, or operations in one human-work column. A prepared final result supports confirmation by button or drag. Submitting an intermediate result, including a failure, returns the task to the Agent queue.
- Accept explicit Team feedback through the local store or an optional designated local receiver chat. Keep capture, authorization, and storage receipts visible in the workflow.

### Changed

- Make routine Team activation record task state without depending on a browser or viewer process. Keep the Board available when a reservation conflict or a pending human step prevents Agent execution.
- Add optional Team routing and task-document guidance for user outcomes, coupled design decisions, recovery paths, representative inputs, and end-to-end verification.

## [2.0.7] - 2026-11-20

### Changed

- Upgrade 12 Sol agent profiles and the recommended generic subagent model to GPT-6.2 Sol, retaining existing reasoning efforts and Luna profiles.
- Provide a shared local Board display service with separate session views and improve planning, code review, and task-driven UI design and evaluation guidance.

### Fixed

- Improve Board request preparation and artifact protection, recover stopped display services while preserving tasks and credentials, and give actionable errors when recovery is blocked.
- Keep task selection and browser continuation bound to the active session, and verify panel visibility before reporting that it opened.

## [2.0.6] - 2026-11-12

### Fixed

- Record delegated independent checks on separate same-session tasks with their actual executors. Reconcile related cards after delivery, preserve pending manual acceptance, and verify safe release of stopped assignments and resources.
- Show eligible roles before assignment and actual executors, submitters and accepted completers afterward, including after allocation release. Preserve distinct same-host instance filters, Lead-inline and proxy attribution, cancellation reasons, and explicit unknown or invalid historical evidence.
- Remove Board/generation identifiers, internal task codes and revision counters from visible headers, cards and details while preserving internal identity, synchronization and action bindings.

## [2.0.5] - 2026-11-12

### Fixed

- Preserve UTF-8 Chinese through the Windows activation wrapper using raw-byte input and private request-file transport. Report missing or malformed request fields before project writes, and prepare caller-owned credentials without overwriting retained Board authority.
- Synchronize new user instructions with the existing session Board before dependent work. Preserve task identity for refinements, record priority changes and waiting work truthfully, and verify task updates without reopening the panel.
- Keep serial implementation and verification with the Lead by default. Require a concrete independent gate or justified parallel work before child dispatch, align domain routing with that rule, and distinguish actual executor focus from unfinished ownership.

## [2.0.4] - 2026-11-11

### Fixed

- Reject frozen dependency execution on stale ancestor evidence and reject repository overflow inside the write transaction, preserving valid checker flows and existing-row updates.
- Serialize feedback recording, candidate decisions and retention across sessions; preserve exact observation links and replace individual JSON files atomically.
- Pin complete installation source contracts separately from legacy file digests, and publish payload files by same-filesystem rename so interrupted private copies remain recoverable without overwriting unknown active changes.
- Align Board default/exemption guidance, use resolved installed references in Agent profiles, and load review code/test guidance only for the applicable scope without weakening material verification gates.
- Add a unified Board activation/resume entry and a separately registered optional lifecycle reminder hook; preserve session identity, retained ownership, first-opening outcomes and explicit degraded states. Prevent Windows background-service handle inheritance from holding the finite activation wrapper open.

## [2.0.3] - 2026-11-10

### Fixed

- Default Board visibility to authorized execution by one or more agents. Keep a single card for small work, reuse Lead-inline execution, report real milestones and blockers, and preserve risk-based workflow obligations without extra roles, tests, reviews, documentation or model polling. Keep question/standalone-consultation/opt-out exemptions and first-open safety.

## [2.0.2] - 2026-11-10

### Fixed

- Enable the session Board by default for sustained multi-Agent engineering, with a shared entry/dispatch checkpoint, explicit light-work and user opt-out exemptions, safe disclosed degradation, and separate first-panel outcomes. Preserve no-reopen, identity, permissions and existing-Board recovery boundaries; instruction checks do not prove autonomous client behavior.

## [2.0.1] - 2026-11-10

### Fixed

- Make full user install/update provision or reuse a verified private Task Board Node.js runtime and require installed launcher health after deployment. Keep `-WhatIf` read-only, payload-only deployment offline, runtime caches immutable, and post-commit health failures explicit with recovery snapshots retained. Route installed Board commands through `task-board.ps1`; update test prerequisites and preserve Windows-only verification scope.

## [2.0.0] - 2026-11-10

### Changed

- Extend the evidence-based light path to understood, reversible, low-impact application changes such as small features, simple wiring and configuration relocation. Select mode before domain routing; retain relevant checks and gates without scope, suite or packaging expansion absent a relevant reason.

- Bound combined delivery to matching evidence reuse, changed-input checks and compact handoffs; confirm the final published commit before a combined commit/push/install deployment. Preserve independent review, required gates and local-only installation support.

### Fixed

- Require the same exact approved revision for initial Lead-inline assignment and receipt replay; reject missing or incorrect revisions before changing allocations.

- Allow `-GitRef` deployment previews to inspect and clean a disposable export without changing installation targets. Accept LF/CRLF differences in the managed rollback launcher while preserving its bytes and rejecting substantive customizations.

### Added

- Add optional managed-worktree guidance for parallel production writers: bind exact checkouts to a pinned common base, preserve single ownership of shared contracts, freeze local handoffs, and keep integration with the Lead. Read-only work and ordinary shared-checkout execution remain unchanged; no scheduler, automatic merge, remote PR, or isolation runtime is added.

- Add the optional Task Board capability in version `2.0.0`. Its source is `packages/task-board/`; the Skill holds usage guidance, and the generated `skills/team-core/runtime/task-board/` install runtime is built and passes offline package validation. It requires Node.js `>=26.13 <27` and standard-library `node:sqlite` with SQLite `>=3.54` only when using the Task Board; ordinary Team workflows remain Node-free. Project-scoped SQLite data stays local and ignored. The read-only board binds to stable host, main-chat, and project context; child agents inherit the main chat's Board, while a new chat uses a separate Board. Project/session names are display labels synced at start, resume, reopen, and handoff; existing unbound Boards remain explicit-legacy only. Status and the board show actor-visible task/assignment counts and last report times without inferring host capacity. Controls are caller-held behind separate authentication, and the Lead coordinates dispatch without a model daemon. When the host supports it, an authorized board can open in the current chat's browser panel, with a one-use link fallback; viewing it does not trigger model polling. A standalone BoardDoctor and opt-in `task-board`/`task-board-package` suites are available; normal Kit setup and test runs remain independent of the optional Board. Windows x64 has been observed; macOS and Linux remain unverified. Installation into a user's home and actual Codex-session loading must be verified separately; this preview does not declare stable status.

- Allow the main Lead to own standard-path work serially, including applicable Skill reading, coverage and packet planning, and required checks as self-check evidence. Use separate role instances for required independent review, evaluation or test gates, or when concrete parallel/context benefits justify them; self-check never satisfies independent evidence.
- Add optional `team-researcher` (`gpt-6-luna` / medium) and an external research contract for cited, bounded source collection. Within one Lead-set task budget, authorized peers may exchange scoped requests directly with the existing researcher when host tools allow; Lead keeps scope, lifecycle and integration. No token savings or runtime availability are guaranteed.

- Add a shared peer communication contract for Lead-granted same-task factual evidence and clarification exchanges. The initial grant defines participating handles, scope, shared budget and stop condition; Lead retains authority and integration, and host capabilities remain runtime-dependent.

- Add the optional `team-data-scientist` role (`gpt-6.1-sol` / high) and distributable `data-science` Skill for reproducible analysis, data preparation, statistics, dataset splitting, and traditional/deep-learning research prototypes. Keep production data-layer and application LLM workflow ownership with their existing domain roles; research metrics do not replace independent acceptance or authorize trades. Bound compute, downloads, provenance, holdout use and artifacts; provide conditional data-preparation, model-development and time-series references.
- Add shared guidance for preserving approved constraints throughout development, maintaining conditional source-linked Agent documentation through read-only Inspect evidence, and handing off coherent outcomes without a competing task list. Add the bounded source-map Inspect helper and isolated regression coverage; hashes do not imply semantic approval or native workflow acceptance.
- Add conditional `team-designer` routing for design consultation, missing pages within actual UI tasks, and explicit page-design requests. Keep the frontend engineer as the sole production UI owner and preserve the existing verification and approval boundaries.
- Clarify that Impeccable is optional to install but its accessible guidance is used for relevant assigned design/UI work unless the user opts out; distinguish an absent provider, inaccessible installation, and engine failure. Add a concise usage guide adapted from pinned Impeccable 4.6.0 with its Apache-2.0 license and applicable attribution; do not bundle the upstream Skill, runtime, or native references or install it. The informational setup reminder remains non-blocking.
- Add a shared repair decision check before the first repair proposal and each materially changed strategy, with risk-proportionate evidence and verification. Require explicit bounded approval for case-specific workarounds while preserving existing persistent repair/debug budgets; evidence-based corrections to incorrect tests or evaluators remain allowed.

## [1.0.10] - 2026-10-14

### Added

- Strengthen task-scoped QA inputs, bounded user-perspective observations, evidence-led defect triage and fixed-revision retesting; distinguish defects, requirement questions, suggestions and quality advice from repair authority and user acceptance. Reuse existing Skills, records and proportional test rules without adding roles or status schemas.
- Require the Lead to fetch the confirmed PR target, preserve a recovery point and safely rebase before authorized PR delivery. Stop for uncertain conflicts, unseen source-branch commits or repeated target drift; keep the checker read-only and require separate authority plus an exact source-ref lease for remote history rewrites. Native workflow adherence remains pending verification.

### Changed

- Synchronize public release metadata and the four runtime provenance producers with `1.0.10`; retain the `1.0.9` platform integration and all historical release records. This focused extension remains on the 1.0 preview line, not a stable-release declaration.

## [1.0.9] - 2026-10-12

### Changed

- Integrate portable Windows/macOS/Linux support and guided macOS/Linux setup with the 1.0.8 unified `$team` entry, Git delivery checks, web guidance, shared test support, and existing AI development, evaluation, migration, formatting, and onboarding capabilities. Preserve both release histories, the earlier tooling cleanup, and the preview status. Extend macOS system-alias, dangling-link, and case-distinct path handling to the added runtime helpers, and use native Unix link and executable fixtures.
- Expand the common offline runner to 27 checks: two validators and 25 suites. Derive setup's expected Skill inventory from the selected source; the current package contains 19 Skills and 15 agent profiles. Keep historical 14-check and 13-Skill platform results distinct from fresh integration verification.

### Fixed

- Allow an explicit `Install -Force` repair to reach the existing backup/replacement manager when a managed Skill cannot be parsed. Check client compatibility before deployment and require strict receipt and complete Skill discovery after installation; `Verify` remains read-only and does not repair failures.
- Synchronize provenance from `documentation.ps1`, `project-rules.ps1`, `format-code.ps1`, and `ai-simulation.ps1` with `1.0.9`. Package validation now checks all four producers against `VERSION`, with regression coverage for mismatches.
- Reject guided setup layouts whose Skills directory overlaps masked private configuration paths before starting a client probe or writing installation targets. Recommend the default `.agents` root or another non-overlapping unmasked root; retain private configuration isolation and the direct installer's existing path contract.
- Drain formatter output without per-read pauses, using bounded waits that wake when I/O completes. Preserve fair stdout/stderr handling, Unicode validation, byte limits, and per-process deadlines.
- Prevent read-only Git delivery diffs from refreshing `.git/index` when timestamps change but file content does not. Apply `diff.autoRefreshIndex=false` only to collector commands, leaving user and repository Git configuration unchanged.

## [1.0.8] - 2026-10-10

### Added

- Add shared reuse and third-party selection guidance with conditional development, review and delivery links: prefer suitable existing implementations, assess GitHub quality beyond popularity, preserve exact source/version and applicable license obligations, and keep dependency/trust authority and proportional checks without a new role or mandatory audit.
- Add a shared risk-proportional web engineering guide that selects relevant client or service checks without creating a new workflow, blanket audit, or default test round.
- Add conditional frontend references for state/data and usability/performance, plus backend service-reliability guidance for actual API, job, and side-effect boundaries; examples do not mandate frameworks, dependencies, or metrics.
- Route existing frontend, backend, testing, review, and Team development Skills to the shared guidance and add bilingual public navigation; existing roles, packets, and acceptance gates remain authoritative.
- Enable best-effort task-matched selection of the unified `$team` entry when the user asks Codex to carry out engineering work, while preserving explicit invocation. Direct-workflow choices and opt-out win, ordinary factual questions stay direct, and selection grants no permissions or bypasses no gates.
- Add the explicit `$team` Skill as a recommended entry that selects or composes existing Team workflows for the current task, while preserving direct entrypoints and each workflow's permissions and gates.
- Add a shared workflow-routing contract for intent-, authorization-, evidence-, and risk-based selection. It creates no router role or runtime and keeps special adapters conditional.
- Extend feedback guidance so a `$team` task records at most one final result under an existing supported primary workflow value; no `team` schema value or duplicate close is added.
- Add the `team-delivery-check` Skill and `team-delivery-checker` role for conditional, read-only assessment of planned commit, push, pull request, merge, release, and installation-source operations against project policy and current evidence.
- Add the shared Git delivery contract for operation-specific scope, explicit branch/base/target intent, policy discovery, evidence freshness, and the boundary between delivery checks and code review or installation execution.
- Add a PowerShell 7 Git evidence collector that inspects the actual index or complete outgoing range and reports bounded mechanical status without staging, changing refs, contacting a remote, or authorizing delivery. `ready-for-review` remains distinct from the checker's semantic `pass`, `blocked`, or `needs-user-decision` result.

### Changed

- Make execution risk-proportional: permit Lead-owned low-risk documentation/metadata maintenance and understood isolated ordinary code fixes without forced child roles or extra Lead-only approval. Retain relevant checks, existing stage/manual obligations and material-change independent review; lightweight delivery assessment can be an explicitly non-independent self-check. Reuse trustworthy scoped evidence instead of automatically repeating full inventories, packets or unrelated regression suites. These instruction changes do not establish native runtime enforcement or measured savings.
- Refactor test support so six consumers share bounded process capture, package copying, fingerprints, and temporary-directory cleanup while preserving their scenarios and flags. This is a focused tooling extension on the existing 1.0 preview line; it does not claim token or runtime gains and does not declare a stable release.

## [1.0.7] - 2026-10-10

### Added

- Add the dedicated `team-ai-tester` role and `ai-testing-engineering` Skill for application AI behavior evaluation, with shared case, rubric, independent-judging, model/evaluator identity and bounded-evidence guidance. Preserve ordinary software testing for deterministic behavior and integration boundaries; prototype simulation remains a separate explicit workflow.
- Add conditional application AI design guides for workflow shape, instructions and reusable Skills, context assembly/retention, and tool contracts/side effects. Distinguish development-time Skills from context actually supplied to an application's model, and verify selected sources through the real assembly/call path.
- Add cross-cutting architecture-migration guidance for affected contracts, consumers, workflow/completion gates, configuration, persisted state and compatibility. Reuse existing authorities and acceptance packets; distinguish component completion, product migration completion and pending evidence.
- Add a bilingual README starting section, a first-task walkthrough, and optional installation-help and usage-feedback issue forms. Feedback is voluntary; no automatic telemetry is introduced.

### Changed

- Route planning, development, simulation assessment and review to the relevant AI design/evaluation contracts. Mixed software/AI tasks retain one canonical packet owner and add another Tester only for distinct required coverage. Review approved intent, canonical source, actual assembly/calls and independent evidence rather than treating file presence as runtime proof.
- Simplify Work artifact protection to the existing root `/_work/` ignore policy. Preserve local files and user-directed handling of already tracked content or explicit include-rule conflicts; add no automatic untracking, hooks or background watchers.
- Synchronize public capability descriptions and release records in both languages. Allow an optional leading Unreleased section in the repository documentation validator, with isolated tests for bilingual drift and invalid layouts. Version this enhancement as `1.0.7` on the existing preview line; preserve earlier release history and do not declare stable status.

## [1.0.6] - 2026-10-08

### Changed

- Schedule relevant fast checks during iterations, affected real integration/API and key smoke checks at the first usable chain, and costly browser/Agent-driven checks at named acceptance checkpoints. Preserve full planned coverage, risk-based expansion, required fresh gates and user-only manual acceptance; deferred evidence cannot satisfy a due checkpoint.
- Clarify bounded small-task testing: practical minimal reproduction and affected regression checks at the lowest adequate boundary, with due acceptance evidence at standalone handoff or an agreed batch checkpoint. Do not automatically require every test layer or the full suite for each fix.
- Consolidate duplicated procedures in twelve Skill entries into shared authoritative references with explicit use-point routing and complete reads of selected resources. Preserve role, approval, TDD, E2E and independent AI-simulation assessment boundaries; these instruction changes do not establish runtime enforcement or measured token savings.

## [1.0.5] - 2026-10-07

### Added

- Add a Codex-facing local installation guide and concise README entrypoints with a copyable install/update request. Clarify source selection, preview and conflict boundaries, and the difference between installed files and runtime discovery.

## [1.0.4] - 2026-10-07

### Added

- Extend task-scoped documentation governance with semantic consistency checks across relevant documents. Distinguish redundant detailed rules, complementary scopes and exceptions, conflicts under the same conditions, and legitimate repetition such as navigation, bilingual counterparts and historical evidence.
- Determine authority for each claim and scope from existing versioned sources or confirmed user decisions. Treat code/configuration as evidence of observed behavior, not approved intent; route focused Explorer, Architect and Tester evidence through the Lead. Do not create a parallel authority registry or a new finding kind.
- Allow assigned maintainers to replace a redundant passage with a useful summary and specific reference only when its authority is clear. Preserve unique context; keep disputed claims intact for user direction and pause only dependent work. Whole-document moves/deletion, historical or acceptance edits, and target instruction writes retain their existing approval boundaries.
- Add safe child-thread lifecycle guidance to the existing role-routing contract: reconcile roles and roster at workflow events, preserve named-role identity, require complete handoff and independent process/write ownership before a documented host close, and keep unsupported or uncertain closure distinct from capacity evidence. A confirmed close permits only a bounded retry of the same queued role; existing limits and final roster obligations remain.

### Changed

- Trigger semantic checks during scoped adoption, relevant document changes, material implementation changes affecting documented claims, task closure, or discovery of a related defect. This is not a full-repository sweep or background watcher.
- Increment documentation policy to version 3 so prior scoped assessments require fresh review; retain the existing review schema and adoption configuration. Keep detailed reconciliation rules in the shared governance reference, with concise routing in `team-doc-check` and the GPT-6 Luna / high Docs Maintainer instructions.

## [1.0.3] - 2026-10-07

### Added

- Add the PowerShell 7 `team-core/scripts/format-code.ps1` helper for bounded Plan, Check, and Apply operations over literal project-relative files. It supports Prettier, Ruff, PowerShell, and Biome when compatible with existing project configuration; it does not install tools or replace unsupported project formatters.
- Add [the formatter tool guide](docs/formatter-tool.md) and connect the helper to the shared code-readability contract and direct code-maintenance workflow, including trust/write acknowledgements and known failure limits.

### Changed

- Have codewriters use supported formatter checks for assigned files, then review remaining readability with the Agent and recheck formatting after further edits. Formatting remains behavior-preserving and uses only the authority already established for the files and tooling.

## [1.0.2] - 2026-10-07

### Added

- Add a shared code-readability contract for code authors, testers, and reviewers. Prefer each project's formatter; otherwise target 100 characters and treat lines over 120 as a review signal. Preserve meaningful strings, generated/vendor content, snapshots, and mandatory test explanations.
- Add implicitly invokable `$team-code-maintain` and the exact `team-code-maintainer` role configured as GPT-6 Luna / medium. Direct behavior-preserving formatting uses scoped checks without requiring the full `$team-dev` lifecycle; an unavailable named role does not silently fall back.

### Changed

- Route codewriters, testers, and reviewers through the shared readability contract. Formatting transfers start only after the original writer freezes the files and retain the material task's existing Tester/Reviewer gates; the formatting-only boundary excludes renames, API/control-flow changes, and behavior changes.

## [1.0.1] - 2026-10-05

- Add automatic, risk- and uncertainty-based design-depth checks to `$team-plan` and `$team-dev`: clear work uses a light check, while materially unresolved decisions receive bounded fuller exploration. Reuse accepted decisions unless relevant scope or evidence changes.
- Add shared context, proposal, routing and handoff guidance for Explorer, read-only Architects, Developers and Testers. Preserve existing PRD/Blueprint/OpenSpec/Work/stage authorities, approval/refactor/debug-budget gates, and exclude bounded AI simulation actors. No new runtime, agent or upstream dependency is introduced.

## [1.0.0] - 2026-10-05

- Start the new `1.0.0` major product line as a review preview; this version does not automatically promote the Kit to stable. Add the explicit-only `$team-ai-simulate` workflow for prototyping AI agents and AI workflows before a separate engineering decision.
- Add model-agnostic `team-ai-simulation-actor-basic` and `team-ai-simulation-actor-advanced` profiles with the same bounded behavior contract, a read-only `team-ai-architect`, and `team-ai-engineer` plus `ai-engineering` routing for authorized application AI behavior. Actor tier selection follows target model family/tier and test purpose; role configuration takes precedence over spawn model overrides.
- Define four explicit context modes, synthetic cases with criteria kept outside the actor packet, Lead-controlled routing/mock results, approved-proxy versus target-model distinctions, and host-context/identity/usage limits.
- Add the local `team-core/scripts/ai-simulation.ps1` helper and reusable definition template. It validates bounded definitions, freezes declared source snapshots, records non-replaceable call evidence with a terminal integrity head under an exact protected `_work/ai-sim-<task>/` path, and reports integrity/drift without running models or deciding acceptance.
- Add the shared AI-simulation contract, engineering guidance and verification entry; keep raw traces separate from the `team-core` feedback runtime, which continues to support `$team-dev`, `$team-plan`, `$team-debug`, and `$team-review` only.

## [0.10.4] - 2026-10-11

- Remove developer-only client/Lima acceptance harnesses, their Python tests and asset locks, run-specific platform reports, and the detailed acceptance guide from the active source tree.
- Retain workflows, agent profiles, Skills, user setup/installation/recovery, reusable PowerShell tests, and platform CI. Keep a concise historical coverage summary in the platform guide.
- Preserve previous release entries; previously committed tooling and reports remain recoverable from Git history. This focused cleanup remains a review preview.

## [0.10.3] - 2026-10-11

- Add a macOS/Linux setup entrypoint with `Doctor`, `Install`, and `Verify` actions, operating-system/architecture and existing PowerShell/Codex detection, and manual prerequisite guidance through an approved network route. Default to `Doctor` without installing the kit.
- Check client capabilities in a disposable offline sandbox before installation, reuse the existing deployment manager, and verify the receipt plus all 13 installed Skills through client discovery. Keep personal configuration and authentication untouched; do not download dependencies, log in, request inference, or add native app packaging.
- Add isolated setup regressions within the existing 14-check suite and a setup guide. Keep the script entrypoints separate from the developer-only Lima acceptance environment; this focused extension remains a review preview.

## [0.10.2] - 2026-10-10

- Add a reusable Python client acceptance harness with disposable homes, fresh device authentication, strict client-reported role/model/reasoning evidence, a seeded review regression, preservation checks, sanitized results, and bounded cleanup. Keep provider-reported model identity separate and optional.
- Add a disposable Ubuntu 24.04 arm64 acceptance launcher using Lima and native Apple virtualization, verified local image/runtime assets, a fingerprinted source copy, and no shared host directories. Run the 14-check offline suite and client preflight before live authentication; require an approved network route and explicit installation-identifier authorization.
- Add synthetic protocol/lifecycle/privacy regression tests and a client acceptance guide. Live checks remain outside the default suite; this tooling release is a review preview and does not establish unexecuted platform or model results.

## [0.10.1] - 2026-10-10

- Extend the shared PowerShell implementation for Windows, macOS, and Linux with verified macOS temporary-directory aliases, contained project paths, exact case-sensitive project inventories, and rejection of case-colliding distributable files. Preserve the standalone recovery manager and existing receipt protocol.
- Add a portable test runner and regression coverage for native PowerShell invocation, Windows junctions and Unix symbolic links, case-sensitive paths, Unicode paths, and separate-process deployment locking. Keep tests isolated in temporary projects and installation homes without dependency downloads.
- Permit directory deployment without Git while retaining Git as a prerequisite for local commit deployment. Keep optional OpenSpec dependencies separately installed and explicitly selected where automatic discovery is unavailable.
- Add cross-platform setup, a preprovisioned self-hosted CI matrix, a GitHub-hosted workflow with pinned actions, and a platform verification record. Record all 14 automated checks passing on Windows x64, Ubuntu x64, and macOS arm64, with additional local macOS coverage on default and case-sensitive APFS. Preserve historical Windows evidence and explicit platform-specific skips; live-client acceptance remains pending. This remains a review preview.

## [0.10.1] - 2026-10-04

- Add bounded external-source research to persistent bug-fix and debug workflows: research follows the ordinary two-failure retrospective, while explicitly authorized debug research consumes an existing diagnostic round. Applicable evidence may qualify one conditional extension from three to at most five ordinary repair attempts; user budgets, scope/safety gates, and pause conditions remain controlling.
- Add `skills/team-core/scripts/generated-artifacts.ps1` with `Documentation`, `OpenSpec`, and `Work` profiles. `Work` protects only an exact `_work/<boundedtask>` path. `Protect` appends narrowly scoped rules to `ProjectRoot/.gitignore`; `Check` audits the actual index and effective include policy. Documentation temporary rules match only exact Kit-generated siblings with a 32-character lowercase-hex token and `.tmp`, not general `*.tmp` files.
- Protect documentation and OpenSpec local outputs before writing; `$team-dev` protects each applicable scope before generation and repeats `Protect` plus `Check` before an authorized commit or handoff. The complete Documentation governance runtime bundle (`<DocsRoot>/governance/reviews/` plus the exact `documentation.json` and `doc-index.md` files) stays on disk locally and defaults to ignored; other `governance/` content is not broadly ignored. A fresh checkout must establish adoption/review state from its available documents. User-authored governance docs, PRDs, `AGENTS.md`, Blueprint, active and archived verification packets, and native specs and archives remain versionable. Tracked artifacts and explicit include rules require user-directed handling. No files are automatically untracked or staged; no Git hook, background watcher, or prevention of manual `git add -f` is added. Add isolated real-Git regression coverage; this patch remains a review preview and does not update a local installation.

## [0.10.0] - 2026-10-04

- Add the `team-project-rules` Skill and shared contract for assessing, drafting, and maintaining target-project `AGENTS.md` instructions; connect it to planning, development preflight, and documentation checks.
- Define bounded discovery of root-to-working-directory instruction candidates, including `AGENTS.override.md`, `AGENTS.md`, explicit fallback names, and absent or shadowed paths. The read-only helper reports candidate metadata without exposing instruction contents or global Codex settings.
- Distinguish agent working guidance from product requirements, architecture, and task acceptance. Require actual user authorization for first creation or policy changes, preserve existing user content, and ask on material ambiguity while allowing independent authorized work to continue.
- Add isolated coverage for candidate precedence and scope, documentation review dependencies, and package routing. Discovery does not draft policy, authenticate approval, or prove the active Codex session loaded an instruction file.
- Assess instruction coverage at task start, first entry to a relevant module, and when related evidence changes; surface only material, evidenced gaps to the user, and require approval for every target instruction-file write. Reuse reachable decisions to avoid duplicate proposals; no background watcher or missing/short/old-file trigger is added.

## [0.9.5] - 2026-10-02

- Add risk-tiered test selection from changed behavior through affected modules/dependents, stage-impact and core smoke checks, with broader or full-suite execution when cheaper, required by repository gates, or justified by shared/security/data/dependency/build/test configuration, integration, or uncertain impact. E2E/manual coverage and acceptance gates remain unchanged.
- Permit reuse of prior results only when reachable artifacts establish the relevant source, test, configuration, dependency, data and environment identity; changed or unknown relevant inputs invalidate affected evidence. Distinguish reused evidence from fresh execution and record batch purpose, cost forecast or unknown, checkpoints, and any user hard budget.
- Define an optional, scoped Explorer test-surface inventory after behavior/module boundaries are supplied. Explorer reports paths, IDs, assertions, commands, boundaries, dependencies and evidence gaps; Tester retains coverage/execution/sufficiency decisions and Lead retains authorization, resource and gate decisions. No new packet schema, scheduler, cache framework, or measured savings claim is introduced.

## [0.9.4] - 2026-10-02

- Add a shared repair/diagnosis loop guard: ordinary repairs require an evidence retrospective after two failures and pause after three; explicitly requested/approved debug mode allows up to six purposeful diagnostic rounds, reviewed at three, with an earlier pause after three consecutive completed rounds without useful evidence or narrowing.
- Preserve issue identity and history across changed strategies, files, agents and handoffs; keep diagnostic and repair authority/budgets separate, require actionable evidence-led human pause reports and bounded resume, and use task-specific progress checkpoints for healthy long operations without a universal time limit. This is an inspectable instruction contract, not a runtime timer or guaranteed interrupt.

## [0.9.3] - 2026-10-02

- Default Codex-run testing of all products to adequate low-observation-cost entrypoints, repeatable programmatic execution and structured summaries with evidence drill-down; this is not restricted to products containing AI.
- Give API/integration tests broad business-rule coverage and browsers complete user journeys plus distinct UI/client and front-to-backend risks. Remove redundant business permutations from proposed browser plans only with equivalent conditions/assertions and evidence; preserve manual-to-E2E mapping and rendered inspection.
- Add execution/observation planning fields to new stage packets and workflow templates, with isolated generator/nonmutation regressions. Existing schema2 packets, TDD tracks and user-only acceptance/archival remain compatible; no forced API, new production seam, real installation, global activation or measured token savings is introduced.
- Add a complete Simplified Chinese README and changelog, reciprocal language navigation, same-change maintenance rules, and a separate repository-only structural validator with isolated tests. Semantic translation still needs human review; the 0.9.3 version line is retained.
- Recommend a per-session ceiling of six concurrently open child threads, excluding the Lead, with adaptive use based on ready independent work and actual host capacity. Explain and record expansion beyond three; preserve role obligations and avoid parallel work with shared mutable state or dependencies. Existing installations must update the setting explicitly; source config does not establish loaded runtime capacity.

## [0.9.2] - 2026-10-02

- Clarify document content ownership: README remains a stable project entrypoint; development journals, detailed test procedures, stage results and readiness records reuse their existing authoritative documents.
- Require prompt, evidence-backed correction of related documentation defects encountered during authorized edits, with bounded ownership, preserved history and references, user decisions for substantive ambiguity, and read-only tasks remaining non-mutating.
- Add Lead/writer assignment and semantic close checks for document placement and duplicate or stale facts; no automatic cleanup, new required document set, runtime/schema change or installation is introduced.

## [0.9.1] - 2026-10-02

- Require E2E scenario plans to include every manual case/requirement with equivalent conditions/results and explicit checkpoints; distinguish listed, implemented, executed and passing evidence and require user decisions for automation exceptions.
- Synchronize encountered user-added/changed manual samples and requirements into E2E and applicable other-layer test plans/assertions/results. Preserve ambiguity, product-scope authority and archived acceptance; no background watcher or new packet schema is introduced.
- Add a manual-to-automated mapping to new schema2 packets and isolated initializer/lifecycle regressions. Existing packet structure and user-only archival rules remain compatible; no automatic semantic coverage, stable promotion, local installation or push is claimed.
- Route small code-changing Team development tasks to a named implementer plus Tester; preserve independent review for material work and escalate by risk rather than file count. Lead-only code work requires specific user authorization and retains applicable engineering responsibilities.
- Separate team size from required lifecycle checks and add concise start/close reconciliation of roles, applicable standards and evidence. Nonbehavior typo/formatting work may remain Lead-only; no global activation, automatic fallback, new runtime gate or loaded-identity guarantee is introduced.

## [0.9.0] - 2026-09-30

- Add task-scoped documentation governance, existing-project adoption, document inventories and explicit review records with policy-version and input-change checks.
- Add team-doc-check and a GPT-6 Luna / high docs maintainer, routed from team planning, development and review. Lead owns readiness and specialist escalation.
- Prefer docs/ with PRDs in docs/PRD and confirmed superseded material in docs/legacy; categories remain task-dependent, substantive ambiguity requires a user decision, and historical/unread sources cannot silently become current authority.
- Add isolated adoption/readiness and package-routing tests. No automatic model-quality claim, background monitor, legacy move, local install or stable promotion is introduced.
- Require active-session named-role preflight, explicit role selection without silent generic fallback, invocation reconciliation and a final actual child-agent roster across Team workflows. Add isolated routing regressions; static package checks do not certify runtime calls or loaded models.

## [0.8.1] - 2026-09-30

- Move Architect to GPT-6.1 Sol / xhigh; retain the separate Lead recommendation of GPT-6 Astra / high.
- Move frontend, backend, testing, database and review roles and the optional generic subagent default to GPT-6.1 Sol, preserving their reasoning efforts. Explorer remains GPT-6 Luna / medium.
- Update profile validation and isolated regression checks. This configuration update does not establish measured model-quality improvements or change existing local installations automatically.

## [0.8.0] - 2026-09-29

- Replace per-component installation with receipt-based deployment, exact downgrade reconciliation and whole-operation recovery.
- Add explicit stable snapshots, an independent persistent rollback entrypoint, local Git-ref deployment, conflict protection and explicit snapshot pruning.
- Add isolated upgrade/downgrade and fault-injection tests; do not install or declare this preview stable automatically.

## [0.7.0] - 2026-09-29

- Add an opt-in, externally installed OpenSpec 1.13.2 adapter; retain one Lead and native kit behavior for non-adopters.
- Link stable requirement/scenario/task IDs to existing stage packets, detect stale specification inputs, and gate archive on actual evidence and user acceptance/deferral.
- Preserve recovery snapshots on uncertain upstream archive failure; add isolated fault-injection and optional real-CLI lifecycle tests.
- Version this new specification-management capability as 0.7.0; this does not mark it as maintainer-approved stable or install it locally.

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions use [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.1] - 2026-09-29

### Changed

- Move implementation, database, testing and review roles to GPT-6 Sol; keep Tester at medium reasoning and database/review at high.
- Move Explorer to GPT-6 Luna with medium reasoning; retain Architect on GPT-6 Astra with high reasoning.
- Update the optional generic subagent default to GPT-6 Sol / medium and document the separate Lead recommendation.
- Add regression checks for the approved role profiles and rejection of model/effort drift. No automatic legacy-model fallback is introduced.

## [0.6.0] - 2026-09-22

### Added

- A frontend-design Skill for coherent first-version interfaces, reusable visual baselines and rendered-page refinement.
- A shared UI delivery contract preserving product goals, complete page/flow ownership and separate functional/visual evidence through delegation and integration.
- UI routing regression checks; the existing isolated installer tests cover the new packaged resources.

### Changed

- Frontend, planning, development, testing and review workflows now distinguish rendered visual verification from functional tests and user acceptance.
- Frontend role instructions include whole-page quality responsibility without changing model profiles or authorizing unrelated redesigns.

## [0.5.2] - 2026-09-21

### Changed

- Define layered comment minimums for files, interfaces, internal business logic and important implementation decisions.
- Require scenario and expected-result explanations for every in-scope test case, including parameterized and script-based tests, with assertion-consistency checks.
- Strengthen writer self-checks and review records to distinguish missing mandatory documentation from stylistic preferences.

## [0.5.1] - 2026-09-20

### Added

- Shared code-comment standards for non-obvious rationale, synchronized maintenance, writer self-checks and semantic review, with routing validation and isolated regression coverage.

### Removed

- The one-time existing-project handoff guide and its index links after use.

## [0.5.0] - 2026-09-20

### Added

- Project blueprints for application structure, module responsibilities and stage alignment.
- Existing-project discovery, explicit approval for structural refactoring, and continued development within a declined or deferred refactor baseline.
- Blueprint initialization/validation and stage checks for blueprint revisions and module IDs, with isolated regression tests.

## [0.4.0] - 2026-09-20

### Added

- A framework-neutral TDD protocol with `test-first`, documented `test-after`, and `manual-or-environmental` tracks.
- Packet validation that checks controlled coverage decisions, TDD evidence, a unique final manual status, and safe archival conditions.
- Isolated tests for stage-packet validation, state handling, archival, and test cleanup.

### Changed

- `$team-dev`, `$team-plan`, `$team-debug`, `$team-review`, and `testing-engineering` now use the shared TDD protocol at their relevant lifecycle points.

## [0.3.1] - 2026-09-20

### Added

- Git-tracked stage verification packets with use cases, coverage decisions, automated plans, and human verification scripts.

### Changed

- `$team-dev` establishes and reconciles a Test & Acceptance Contract before and after implementation.

## [0.3.0] - 2026-09-18

### Added

- Local, opt-in-by-workflow acceptance records for the four explicit `team-*` workflows.
- A `team-core` feedback runtime that validates run records, aggregates candidate signals, archives aged records, and requires explicit confirmation before deletion.
- Isolated runtime tests and an approved feedback-loop architecture design.

### Changed

- The installer now ships the feedback runtime as part of the existing `team-core` Skill package.

## [0.2.0] - 2026-09-18

### Added

- Safe user installation, update, validation, receipts, backups, and isolated package tests.
- Model routing for the seven team roles.

### Changed

- Standardized all executable Skills on the shared team execution harness.

## [0.1.0] - 2026-09-18

### Added

- Initial Codex multi-agent team, explicit workflow Skills, and shared execution contracts.
