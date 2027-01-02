---
name: ux-design
description: Design user journeys, information architecture, interaction states and recovery. Use when a task changes how people discover, understand, control or complete work, including user-facing AI actions and usability diagnosis.
---

# UX design

Use the [execution contract](../team-core/references/execution-contract.md) and
[UI delivery contract](../team-core/references/ui-quality.md) for role,
ownership and evidence. Use [frontend-design](../frontend-design/SKILL.md) for
visual composition and presentation. The Lead can assign both to
`team-designer` or keep a bounded decision with the existing owner.

## When to activate

Use this Skill for a new or materially changed user journey, navigation,
decision, interaction state, recovery path, or AI action affecting users. It
also applies to usability problems where the user cannot find, predict, finish,
or resume the work. Base depth on the shared
[design exploration](../team-core/references/design-exploration.md) contract.

- **Reuse the accepted experience.** A local style adjustment or internal
  change with no effect on user behavior needs its existing design and checks.
  For an understood interaction fix, check the affected transition and its
  closest related behavior with the current owner.
- **Resolve a specific decision.** For a changed control, entry, layout or
  recovery path, trace the affected task and select the relevant reference.
  Compare alternatives when the trade-off could change the outcome.
- **Explore a consequential flow.** For uncertain journeys, scope, consent,
  persisted state or recovery, map the representative user task and agree
  on the interaction with the system owner before dependent work. Reuse
  established behavior and verify the unresolved assumptions.

## Choose the reference by the decision

| Question | Reference |
| --- | --- |
| Who is doing what, from which state, and how do they finish or return? | [Task and journey](references/task-and-journey.md) |
| Which information and controls belong together, and what competes for attention? | [Information architecture](references/information-architecture.md) |
| Where and how should the person preview, edit, compare, confirm or manage? | [Interaction patterns](references/interaction-patterns.md) |
| How does the work fit sparse and dense data, narrow and short containers? | [Workspace and density](references/workspace-and-density.md) |
| What changes on selection, confirmation, failure, retry, exit or return? | [State and recovery](references/state-and-recovery.md) |
| What does product AI see, propose or execute, and how does a person intervene? | [AI interaction](references/ai-interaction.md) |
| What does a real task attempt show, and how strong is the evidence? | [Usability evaluation](references/usability-evaluation.md) |
| What backs these methods and where do the sources apply? | [Sources](references/sources.md) |

## Work in the existing brief

1. Start from the approved task, representative user and realistic starting
   state. Mark assumptions about user behavior and separate them from observations.
2. Trace the useful action through scope, visible result, next step and recovery.
   Decide how choices fit the whole workspace and the actual frequency of use.
3. For consequential behavior, pair the proposed interaction with its supporting
   system contract. Confirm who owns object identity, version, persistence,
   authority and recovery before dependent implementation. Feed system limits
   back into the interface design while the choices remain reversible.
4. Record the selected design, applicable constraints and testable examples in
   the existing UI brief or task documents. A small change can point to the
   existing flow and state its delta. Use the established approval boundary.
5. Hand the implementation owner the intended journey and the evidence needed
   to verify it. Apply the [QA contract](../team-core/references/test-acceptance-contract.md#qa-inputs-and-user-perspective-verification)
   and [rendered coverage](../team-core/references/ui-coverage.md) after integration.
   Keep functional, visual, usability and applicable human acceptance evidence
   distinguishable in the existing handoff.

## Output contract

For design-only work, return the concrete design, trade-offs, assumptions and
verification plan in the assigned deliverable. For assessment, include actual
conditions, observations, gaps and the original task to retest. Keep speculative
ideas and unauthorized changes outside the implementation handoff.
