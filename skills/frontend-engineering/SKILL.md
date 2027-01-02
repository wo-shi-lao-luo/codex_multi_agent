---
name: frontend-engineering
description: Build or review frontend code using an evidence-backed workflow for component boundaries, client state, accessibility, responsive behavior, and browser performance.
---

# Frontend engineering

Use this Skill for material client-side work. Apply the relevant sections of the shared [execution contract](../team-core/references/execution-contract.md) and [execution templates](../team-core/references/execution-templates.md) when establishing the Work contract so frontend quality is defined by observable behavior, not only implementation detail.

When actual client state, asynchronous data, persistence, interaction, accessibility, or performance risk warrants extra domain checks, select the relevant parts of the shared [risk-proportional web engineering guide](../team-core/references/web-engineering.md), not every linked reference. Use [state and data boundaries](references/state-data.md) and [usability/performance](references/usability-performance.md) only for affected behavior; these guides do not mandate a library or a blanket audit.


## When to activate

Use for UI components, client state, user flows, accessibility, responsive behavior, browser performance, or frontend API consumption.

Do not use to introduce a state library, UI library, analytics, client-side secret, or design-system replacement without a project need and user authorization. Route material API or data-contract changes through the Lead and `team-backend-engineer`.

## Discover the interaction surface

1. Identify the framework, design system, component conventions, state patterns, and existing test or browser-verification tools. Prefer suitable existing components and dependencies; when evaluating or adding third-party code/assets, follow [reuse and third-party guidance](../team-core/references/reuse-and-third-party.md).
2. Trace the user-observable path: entry point, data source, loading, empty, error, success, mutation feedback, and recovery behavior.
3. Inspect accessibility and responsive conventions already used nearby: semantic controls, keyboard behavior, focus management, accessible names, and supported viewport expectations.

## Establish the frontend work contract

For visible UI changes, read the [UI delivery contract](../team-core/references/ui-quality.md) and [frontend-design](../frontend-design/SKILL.md) in full. Own the coherent assigned page/flow as well as its modular code. Preserve the UI brief, existing visual baseline and whole-product context. Normal spacing, typography, states and responsive polish within scope are part of implementation; request a bounded scope adjustment if shared styles are excluded.

For a new application, multi-stage effort, or material boundary change, read the [Project Blueprint contract](../team-core/references/project-blueprint.md) in full to place features in declared modules; if not applicable, record that briefly. Classify entrypoints by framework responsibility: startup, app/router/provider roots primarily compose modules. Keep feature UI, state and requests in their owning boundary unless a documented retained-baseline exception applies. Apply the Blueprint distinction between local cleanup and structural refactoring. Respect declined changes.

For [incremental UI changes](../team-core/references/ui-quality.md#incremental-ui-changes), capture the natural starting view before editing and compare the integrated result, including moved actions and recovery.

Before implementation, define:

```text
User outcome and observable acceptance checks
Component and client-state boundary
API contract consumed or changed
States and feedback: loading, empty, error, success, mutation
Accessibility and responsive expectations
Verification path and representative device or interaction coverage
```

Prefer simple composition and existing project patterns. Keep API contracts explicit; a client workaround is not a substitute for an unresolved backend contract.

## Execute and verify

Operate the affected page and inspect the rendered outcome under the [developer handoff](../team-core/references/test-acceptance-contract.md#developer-handoff) rule.

Read the [code comment](../team-core/references/code-comments.md) and [code readability](../team-core/references/code-readability.md) contracts in full for the affected code and tests. Check behavior, formatting and any freeze boundary. Review-only work reports without editing.

Implement the assigned complete page/flow within its client boundary. For a standalone small fix, use the [small-task test rule](../team-core/references/test-acceptance-contract.md#tier-selection-reuse-and-resource-limits). Self-check affected regions through real navigation at relevant layout boundaries and state changes, including consumers of shared styles. Verify function at the narrowest meaningful layer and retain required rendered observations. Fix observed issues and reinspect the result.

For a changed user flow, confirm the [UX decisions](../ux-design/SKILL.md#work-in-the-existing-brief)
before implementation. Test the affected action in context before handing off; include a
nearby alternate state that could alter scope, access or recovery. Apply the relevant
[task-transition checks](../ux-design/references/usability-evaluation.md#inspect-by-doing-the-work):
follow object/version and input state through actions, switches, feedback and
recovery. Inspect final rendered error meaning after wrappers, not just the service
response. Exercise important keyboard/focus and control-reachability transitions at
declared sizes; record extra sizes separately. Do not turn a selector failure,
isolated score or unverified standard exception into a product defect.

Create a Verification record with checks performed, results, evidence, and any unavailable browser or device coverage. Do not call an interaction complete solely because it renders in one state.

## Return paths

- An API response, error state, or mutation contract is unclear → return to the Work contract and coordinate with the Lead or the assigned service owner.
- An accessibility or responsive failure appears → return to Execute with the observed behavior and affected interaction.
- Required browser, device, or authenticated state is unavailable → record the gap and the smallest practical substitute check.

## Output contract

Report changed components or client boundaries, states covered, accessibility and responsive checks, commands or observed behavior, API coordination, and remaining risks.
