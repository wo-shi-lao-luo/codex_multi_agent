# Architecture and contract migration

Use this guide when a change materially migrates architecture, a business or service contract, workflow/state behavior, configuration or eligibility rules, persisted data or jobs, or compatibility and recovery behavior. It is a cross-cutting checklist for migration work, not a new architecture authority, product specification, task list, registry, runtime, Agent, or packet schema.

Do not run an exhaustive migration pass for an internal implementation or model change when approved semantics and the external contract remain unchanged. Apply the existing domain guidance, including the [AI capability contract](ai-capability-contract.md) and [record/replay testing contract](ai-record-replay-testing.md), where relevant. Reopen migration analysis only if material evidence or scope changes.

## Replacement and default entrypoints

Apply this section when a project, product area, major subsystem, workflow, or implementation is replaced or promoted to the new current path. This can apply without a version-number change. Do not apply it to every routine bug fix or compatible incremental change.

Trace the prior and target versions across the actual repository surfaces readers and operators use. Identify one approved current source for each enduring requirement or procedure, and inspect the actual default build, start, test-discovery, package, deployment, or user-facing entrypoints relevant to the change. A new implementation, updated title, passing targeted suite, or introductory revision note does not by itself make the new path canonical. Check that the canonical document's body, diagrams, commands, interfaces, and acceptance conditions agree with the approved target and observable implementation.

For each old surface, record its disposition as current, compatible, deprecated with its supported scope/removal condition, superseded with a replacement, archived historical material, removed by authorization, or undecided. Include root navigation, project scripts and package identity, imports, CI/build/test configuration, configuration/data formats, docs and links, and supported rollback/compatibility surfaces where they apply. Existing documents remaining at the root are not automatically wrong when their purpose and current status are clear. Preserve independently useful history and fixtures. Do not move, delete, rename, or rewrite uncertain or user-owned material without the existing required decision.

Use the existing migration map and work/test records. Add a focused link or status in the repository's current map when readers otherwise cannot find the new authority; do not create a duplicate inventory, append-only change log, or mandatory new document set. The [workspace governance contract](workspace-governance.md) governs folder-map changes and documentation lifecycle.

## Authorities and scope

Reuse the applicable active PRD or confirmed user decision for intended behavior, the existing API or architecture source for contract and structure, the [Project Blueprint contract](project-blueprint.md) for module boundaries and structural change, and the existing stage packet for acceptance evidence and results. Carry approved constraints through actual consumer wiring, fallback, verification and handoff under [approved constraint continuity](approved-constraints.md). This guide links those authorities; it does not replace them. Observed implementation is evidence of current behavior, not proof of approved intent.

Bound the migration to affected capabilities, data, callers, versions, and rollout paths. Distinguish confirmed facts, approved decisions, and unknowns. Ask the Lead to obtain focused Explorer facts, architecture judgment, or test-acceptance judgment when the relevant evidence or decision is missing. Keep independent, authorized work separate from work blocked by a contract or user decision.

## Follow connected behavior

Before editing a shared decision, interface, event, stored value or lifecycle, the Lead and writer use the existing trace or work note. Start with the changed fact and its single authority. Follow actual callers upstream and consumers downstream until an independently observable outcome or a proven unchanged boundary. Include unchanged modules that interpret, cache, mirror or reconstruct that fact, indirect readers such as jobs and views, old entrypoints and generated copies. Look for a second decision from the same data and for one object's state affecting an unrelated object. Search real wiring and persisted keys as well as imports. Bound exclusions by evidence.

For each distinct interpretation identify the owner, transition, expected action or prohibition and where to observe it. Compare a normal case, a consequential intermediate or recovery state and an unaffected control when applicable. Replay the same identity and revision through the real writer and readers. Check both directions of disagreement, including a reader announcing success too early and hiding a real blocker. Distinguish stale or missing evidence from permission. Revisit this map against the integrated diff, including indirect changes discovered during implementation. A missed edge reopens affected verification. Keep small local edits to a focused self-check.

## Trace behavior into the target

For each material rule or behavior, trace:

| Old behavior or rule and source | Approved target contract or decision | Actual consumers and owner | Tests or acceptance evidence | Disposition |
| --- | --- | --- | --- | --- |

Use exact paths, sections, interface names, case IDs, or other stable references. Include relevant callers, persisted state, side effects, failure paths, and human gates. A code path or test that happens to exist does not make its behavior an approved requirement.

Preserve product invariants while replacing implementation-specific proofs, such as a role name, UI step, storage mechanism, or internal workflow shape, when that proof is no longer part of the approved contract. For each old rule, record whether it is retained, replaced by an approved target rule, kept temporarily through a compatibility bridge, or removed by an explicit user-approved decision. Do not silently treat an unrepresented rule as obsolete. If the new contract cannot express a rule that must be preserved, return to Contract with the missing semantics and affected work; do not bypass the gate or proceed as though the migration is complete.

## Check applicable migration behavior

Map only the facets that apply to this migration. Preserve the semantic distinctions that consumers rely on.

- **Contract and ownership:** required and optional capabilities; defaults; validation and authorization; proposed versus completed actions; response, error, partial-result, event, and side-effect meanings; actual consumers and accountable owners.
- **Workflow and state:** state transitions, terminal conditions, completion and review gates, cancellation, retries, duplicate or late results, locking, idempotency, and recovery. Mark inapplicable facets with a reason.
- **Questions and adoption:** which questions or approvals are required versus optional, what user adoption or confirmation means, and how adoption differs from successful validation. Preserve who can make each decision.
- **Configuration:** identify the configuration actually selected and validated, and distinguish it from values merely stored, defaulted, or displayed. Keep the selected value, validated value, and user-visible value consistent where the contract requires it.
- **Persisted state:** identify existing records, jobs, artifacts, version/revision identifiers, hashes or snapshots that can be invalidated by the change. State which evidence must be migrated, revalidated, rejected, or regenerated; do not assume old values or passes remain valid.
- **Compatibility and rollout:** define supported old/new versions, bridge behavior, ordering, retry safety, rollback or forward recovery, and the point at which old behavior can be retired when those concerns apply.
- **Canonical documents and real entrypoints:** identify the approved current requirement/design/procedure and confirm its body agrees with the target. Follow each relevant default command and discovery path far enough to establish which implementation, package, tests, or docs a user actually reaches. Record evidence and stale/conflicting surfaces in the existing migration map.

Do not invent migration behavior to fill a gap. Record the affected consumers and consequence, list viable options when they exist, and return material unresolved intent, precedence, data, or compatibility choices to the Lead for a user decision.

Use existing [role routing](role-routing.md) only when the work needs distinct evidence: Explorer supplies repository facts; Architect assesses software boundaries; assigned Developers check their implementation scope; the ordinary Tester assesses the real software chain; `team-ai-tester` handles only assigned AI behavior evaluation; Reviewer checks the migration map against the change; and Docs reports confirmed document meaning and authority. The Lead coordinates and owns decisions. These are responsibilities, not a required roster for every migration.

## Challenge the migration from the old entry

For a material replacement or refactor that changes an invariant, the Lead and implementer use the existing trace row to name the **forbidden old outcome**, where it can still arise and the authoritative check that prevents it. Include alternate callers, defaults, retained state and generated delivery copies when affected. If simplification is promised, compare what an ordinary caller loads or executes before and after, including indirect requirements. Moving duplicate text or adding a new entry alone earns no reduction.

- Before implementation, derive a counterexample from the approved rule. Pair it with a permitted control. Preserve restrictions supplied by the caller through normalization, persistence, execution and recovery. An unsupported old request must fail safely without side effects or silent fallback.
- Exercise the same intent through the real current path and each materially different surviving path, including resume or direct operation where relevant. Change one dependency between check and use. Inspect the final observable result, denied side effects and retry state. A shared implementation can reuse evidence after proving all callers reach it.
- Independently work backwards from the old command, saved input or consumer. Challenge tests that still bless superseded behavior. Compare an actual outcome to the approved rule, independently of the writer's test oracle. For instruction changes, rehearse a realistic decision including a misleading or negative input. Links, string checks and a passing new path alone are insufficient.
- Reopen the affected row for a mismatch, invalidate dependent evidence and repeat the control and counterexample after repair. Unreachable or unexercised paths stay explicitly unverified. Use the existing review and packet, without adding a separate sign-off for small edits.

## Verification and evidence

Plan verification in the existing stage packet and follow the [Test & Acceptance Contract](test-acceptance-contract.md), including its test tiers, required gates, manual-to-automated mapping, and deferral rules. Use a synthetic or replay boundary fixture through the real consumer/backend path when applicable: exercise the actual storage and state handling, eligibility decision, user operation, and final outcome that the migration promises. Do not bypass that boundary with direct persistence when it would skip the behavior under review.

For a replacement, include an incoming-user rehearsal at an appropriate checkpoint. Give a reader who has not been briefed on the fix's route only the repository, normal setup instructions, and their goal. An already-assigned Tester or Reviewer can perform this check; it does not require a new role. Check whether they can identify the current authority and use the default setup/build/start/test path to reach the intended implementation. Record what they followed, what the path actually launched or tested, and any conflicting old surface they encountered. Keep this distinct from code coverage and from a first-use product walkthrough; it does not apply to routine compatible work.

Keep evidence questions distinct:

- Deterministic software tests establish business rules, state transitions, persistence, eligibility, authorization, error handling, and side-effect controls.
- AI behavior evaluation establishes only the assigned AI behavior cases under the [AI evaluation contract](ai-evaluation.md).
- A live integrated or end-to-end run establishes current wiring and outcome only for the path and conditions it actually exercised.
- Replay establishes how the real consumer handles the recorded boundary interaction; it does not establish live wiring or replacement behavior by itself.

Choose layers and checkpoints according to risk and the existing test contract. Preserve repository-required checks and user manual acceptance. Keep deferred evidence visibly pending with its owner, status, concrete trigger/checkpoint, flush condition, and dependency restriction. A fixture, green component test, or completed local migration step does not by itself prove the product migration is complete.

## Close the migration

Report these outcomes separately:

- **Component complete:** the assigned component or bounded migration step is implemented.
- **Product migration complete:** approved target behavior and every required consumer/data/compatibility transition in scope are implemented, or explicitly scoped out by an approved target decision. A complete map alone is insufficient.
- **Repository transition complete:** for a replacement, the current documentation and actual default entrypoints agree for each supported audience and version. Record the observed implementation, residual old routes, owners and retirement conditions. Keep pending human acceptance explicit.
- **Not implemented:** name any required transition that remains outstanding and its dependency impact.
- **Implemented but unverified:** identify each completed transition whose required evidence is still due or unavailable.
- **Verified:** each due verification item has evidence at its required boundary.

For remaining deferred work, name the owner, current status, next trigger/checkpoint, flush condition, and work that must not depend on it. Keep results and human acceptance in the existing packet. Do not infer completion from a status marker, a hash, a migration script finishing, or the absence of a reported error.
