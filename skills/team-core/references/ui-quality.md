# UI delivery contract

## Activation and ownership

Apply to new pages and changes to visible UI or user interaction. Backend-only work is not applicable. For frontend logic-only changes, assess observable impact and record the reason if visual inspection is not applicable. Do not turn a small fix into a redesign.

### Conditional Designer role

One owner follows the journey from design through rendered verification. The Lead can design and implement a new page or an explicit adjustment directly. Preserve the user's design intent, references and required checks regardless of who implements it.

Use `team-designer` when requested as a separate role, when independent design judgment is required, or for a justified specialist assignment under [role routing](role-routing.md#delegation-necessity-checkpoint). A design consultation authorizes advice only. A delegated designer supplies the brief or an assigned isolated prototype. One owner integrates production files. When delegated, that owner is `team-frontend-engineer` or the assigned `team-fullstack-engineer` for a bounded vertical slice. Both carry the frontend engineer obligations below. Resolve missing required roles through [named-role preflight](role-routing.md#named-role-preflight-and-invocation). Reuse accepted decisions and verify the integrated page.

The Lead retains the user's product goal when delegating. Give one frontend owner responsibility for the coherent page or user flow, not merely a list of isolated components. A small demo normally has one production implementer; parallelize only independent work that benefits from it. Modular code is still required. File ownership limits edits, not the context the owner may read.

## UI brief in the work contract

Use the UI brief in [execution templates](execution-templates.md), not a separate mandatory design document. For a design proposal, pass audience, primary user task, page/flow context, stage scope within the whole product, content/action priorities, existing visual baseline and resource paths, relevant constraints, and unresolved decisions. For implementation, also assign the authorized page/shared-style files and target viewports/states/flows to the frontend engineer. Preserve explicit user design requests. Link available references and explain which aspects matter; do not assume a child inherited screenshots or the original conversation.

Use the [frontend-design Skill](../../frontend-design/SKILL.md) for visual hierarchy, composition and refinement. When implementing, the frontend engineer also uses [frontend-engineering](../../frontend-engineering/SKILL.md) for maintainable implementation. Ask only for a consequential brand, redesign or scope decision, or when the user requested approval.

Before choosing screens or freezing APIs, use [UX design](../../ux-design/SKILL.md)
when the change affects discovery, decisions, task continuity or user control.
Select only the relevant topics. Agree on the visible outcome, affected object,
scope, recovery and necessary system support with the appropriate owner. Revisit
the interaction if the system cannot meet it. For visual-only work with no
interaction impact, reuse existing behavior without a UX study. No extra role,
report, score or approval gate is implied.

Within authorized scope, typography, spacing, responsive layout and component-state polish are normal implementation, not optional extras requiring repeated approval. If coherent delivery requires an unassigned shared style or layout file, request a bounded ownership adjustment from the Lead. Do not patch around it with local overrides or cross another writer's ownership. New dependencies, design-system replacement, unrelated changes and structural refactoring retain their existing approval requirements.

## Incremental UI changes

When even one control, persistent message or layout change can affect how people
start or continue a task, inspect the assembled page before editing. Identify the
first useful action for the current user and state. Apply the
[placement questions](../../ux-design/references/information-architecture.md#placing-an-addition) to the
existing controls as a group, including additions from earlier iterations.

At integration, [compare the user journey](ui-coverage.md#compare-the-user-journey)
against that baseline. Check both the cost of starting the main task and the cost
of finding or recovering anything moved. Record the observed difference and any
trade-off in the existing check. A small change can use one owner's self-check.
No extra role, report, or unrelated redesign is required.

## Build and integrate

For a new interface, implement and inspect one representative page or core flow before propagating its baseline. Record reusable decisions in existing project conventions and shared tokens/components, not a new document per page. Existing products inherit their established visual language. A representative page is an internal quality checkpoint, not an automatic user-approval gate.

The owner delivers the complete assigned experience, including loading, empty, failure and success behavior as applicable. Future-stage functionality may remain out of scope, but current-stage UI must be coherent and clearly identify unavailable behavior; never use stage boundaries to justify a visibly unfinished assembled page.

## Rendered coverage

Plan and verify each required **affected region × supported layout × meaningful state**
on the integrated build. Include downstream users of shared UI. Follow the
[inspection and triage guide](ui-coverage.md) for sizing, scrolling, dynamic
content, evidence and regression decisions. Use the existing case or handoff,
even for a small fix. One observation can cover several combinations only when
it actually shows each outcome. Never infer a missing combination from separate
passes for its dimensions.

## Separate functional and visual verification

Functional tests and builds do not establish visual quality. For applicable changes, use available browser tools to inspect the actual rendered, integrated page, including below the fold and important interaction states. Cover declared desktop and narrow-screen sizes unless the supported environment has a justified narrower scope. Use representative content, long labels/text and realistic data density. Do not expose sensitive production data or perform unapproved external actions to obtain evidence.

Check purpose and primary action clarity; hierarchy, alignment, spacing, typography and component consistency; overflow and responsive behavior; loading/empty/error recovery; keyboard focus, readable contrast and feedback for core actions. Apply these against the brief rather than personal taste. Capture screenshots when supported, actually inspect them, and record page/route, viewport, state and concrete observations. Screenshots without inspection, self-awarded scores and screenshot-diff tests alone are not acceptance evidence.

Inspect a representative chain of actual actions, including meaningful switches or
failure/recovery steps where relevant, rather than judging disconnected screens.
Confirm that final feedback and reachable next actions match the real outcome.
Separate confirmed failures from hypotheses and preferences; cross-check ambiguous
automation signals and apply technical criteria with their conditions/exceptions.
Preserve supported-size results separately from exploratory observations and keep
unobserved states explicit.

Fix observed in-scope defects and re-inspect affected results. Do not require an arbitrary number of polish loops or repeatedly redesign an adequate page. If remaining repairs exceed authorization, report the specific gap and needed decision.

For task inputs, bounded adjacent user-perspective observations, finding classification and retest handoff, follow [QA inputs and user-perspective verification](test-acceptance-contract.md#qa-inputs-and-user-perspective-verification); visual observations do not by themselves establish user acceptance or authorize expanded scope.

Record functional results separately from visual status: `verified`, `issues remain`, `not verified`, or `not applicable` with a reason. If the app cannot run, credentials are missing or no visual tool is available, continue safe work and report `not verified`; code review cannot silently substitute for rendered inspection. Never claim external-release visual readiness in that state.

At integration, the Lead reconciles required combinations against final-build observations, including omissions in the plan. Recheck affected combinations after integration changes. Report failures and gaps separately. An open blocker or missing due evidence prevents a readiness claim for that scope. Record any explicit user-approved exception with its risk and scope, never as a pass. An assigned reviewer checks that assessment against the brief and actual evidence. Code-only review remains code-only. Do not add reviewers solely because the workflow has roles.

### Usability evidence

For affected journeys, add a separate usability conclusion to the same record.
Use [task-based evaluation](../../ux-design/references/usability-evaluation.md#inspect-by-doing-the-work).
State whether the intended user could discover the action, predict its scope,
understand the result and continue or recover. Cite observed friction, useful
safeguards, untested conditions and the comparison baseline when available.
Reuse the visual evidence vocabulary for this judgment only. A functional pass
or visual pass cannot fill it. Do not change Board states or infer human approval.

## Handoff and stage compatibility

Use existing Verification/Handoff records for the brief/baseline reference, functional evidence, visual status, inspected routes/viewports/states, fixes and remaining gaps. For team development, include applicable visual checks in the existing stage packet; no second report is required. Agent visual inspection is not user approval and must not change `Final manual status` or bypass manual-verification archival rules.

Package validators check routing and packaged resources only. They cannot establish that a page is attractive, usable or that this harness improves model output. Validate improvement separately on a matched task with fixed model/settings, brief, starting code and tools, using actual pages and user judgment; report an unrun comparison as unrun.
