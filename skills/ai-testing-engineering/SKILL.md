---
name: ai-testing-engineering
description: Plan, implement, and assess focused evaluation tests for application AI behavior during Agent, Workflow, or model changes. Use with team-ai-tester; local prototype simulation remains a separate explicit workflow.
---

# AI testing engineering

Use this Skill for authorized application AI behavior testing, including when changing a model, prompt, context policy, tools, Agent or Workflow. It does not authorize product changes, paid calls, or convert a prototype into production acceptance.

Read the shared [execution contract](../team-core/references/execution-contract.md) for the Team lifecycle and ownership rules.

Read the shared [AI evaluation contract](../team-core/references/ai-evaluation.md) for role boundaries, case/rubric design, evaluator calibration, stochastic baselines, bounded repeats, and evidence. For shared test-tier, packet, TDD and manual/E2E obligations, read the [Test & Acceptance Contract](../team-core/references/test-acceptance-contract.md) and [TDD protocol](../team-core/references/tdd-protocol.md). For captured application-boundary fixtures, also read the [AI record/replay testing contract](../team-core/references/ai-record-replay-testing.md).

Use the relevant AI design guides when evaluation involves [workflow shape](../team-core/references/ai-workflow-design.md), [instructions or references](../team-core/references/ai-instruction-design.md), [context assembly](../team-core/references/ai-context-design.md), or [tools](../team-core/references/ai-tool-design.md). Apply the evaluation contract's [call-path evidence and case design](../team-core/references/ai-evaluation.md#define-evaluation-before-changing-behavior) before changing behavior.

Use the evaluation contract's [ownership rules](../team-core/references/ai-evaluation.md#select-the-evaluator-by-the-behavior-under-test) for assigned cases, tests, fixtures, and the single stage packet. Coordinate the packet owner and distinct assertion scopes with the Lead when ordinary software tests are also needed. Keep expected criteria and scoring independent from the behavior under test.

When handing off an AI failure for repair, preserve the approved expected-behavior source and independently check that the proposed causal layer and verification address it under the [repair decision check](../team-core/references/repair-loop-guard.md#repair-decision-check). If evidence shows the test/evaluator is wrong, give the authority and evidence for correction and require re-verification; do not relax criteria to match the actor's output or put developer rubric details into the actor packet.

Apply [E2E-to-regression mapping](../team-core/references/test-acceptance-contract.md#turn-e2e-findings-into-automated-regressions) at the QA handoff. Identify deterministic application regressions for the Lead to route to the appropriate test owner and retain AI behavior evaluation where it supplies distinct evidence.

For variable conversational flows, apply [goal-led exploratory dialogue](../team-core/references/ai-evaluation.md#goal-led-exploratory-dialogue). Follow the user's goal and scenario boundaries, exercise distinct paths where required, and record the actual conversation and business evidence against predefined criteria.

Do not edit production prompts, application/runtime code, workflow definitions, or the local `$team-ai-simulate` definition. During simulation, assess only the Lead-provided criteria from an independent context; never score the actor through its own context. Report each attempt, calibration limits, known/unknown tested and judge identities, and unverified risks without treating source model settings as runtime evidence.

Follow existing TDD tracks: deterministic assertions use test-first where practical; a stochastic baseline is recorded before a behavior change when authorized but is not fabricated Red evidence. Preserve the existing packet schema, required E2E/manual mapping, approval gates, explicit budgets and user-only acceptance.

## When to activate

Use when an authorized task needs tests or independent assessment of an application's AI behavior, including a model, prompt, context, tool, Agent or Workflow change. For local AI prototype simulation, activate only through the explicit `$team-ai-simulate` workflow. Harness/package tests remain ordinary software testing.

For user-facing AI actions, probe applicable [control and recovery examples](../ux-design/references/ai-interaction.md).
Separate semantic behavior from deterministic authorization, visible feedback and
human acceptance. Hand those boundaries to the responsible engineer or Tester.

## Output contract

Return Result, Evidence, Risks, Next step, assigned evaluation files changed, and verification performed. State the tested behavior and judge identities separately when known, preserve unknowns honestly, and leave user-only acceptance pending without user evidence.
