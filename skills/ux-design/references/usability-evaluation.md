# Usability evaluation

The [QA contract](../../team-core/references/test-acceptance-contract.md#qa-inputs-and-user-perspective-verification)
owns test inputs, findings, acceptance and retesting. The
[UI delivery contract](../../team-core/references/ui-quality.md) owns rendered
coverage and implementation checks. Record experience observations in the same
Verification record, distinct from functional results, visual status and
applicable human acceptance.

## Prepare a trustworthy observation

Pin source/build, natural entry, user background, relevant data and supported
conditions. Use representative lengths, language and content density, safe test
data and authorized side effects. Wait for the actual task state to settle or
reach the intended intermediate state. An unrelated ready label, transient empty
frame or network-idle timeout can misrepresent the task.

Choose a method that answers the question at hand.

| Method | What it can establish |
| --- | --- |
| Cognitive walkthrough | Whether a representative user would likely know the next goal, notice the action, predict its effect and recognize useful feedback at a key step. |
| Heuristic inspection | A systematic review of visible state, user vocabulary, consistency, memory burden, control and recovery. Findings need concrete task consequences and evidence. |
| Low-hint task attempt | How an unprimed Tester locates and uses the actual entry, what evidence is visible and what obstacles the Tester encounters. Follow the existing QA split between first attempt and later coverage of the affected surface. |
| Representative-user study | How real people in the target population performed or described their experience under the observed conditions. |

## Inspect by doing the work

1. Follow a complete normal chain. Use the actual UI and start before helpers
   move focus, scroll or click. At each decision observe discoverability,
   intended object and scope, visible effect, actual effect and the next step.
   Verify resulting business state or persistence at the narrowest real
   boundary where it matters. UI, API and state evidence serve different claims.
2. Select meaningful variants such as sparse and dense content at risk,
   supported sizes/zoom, keyboard and pointer, pending/error/partial/unknown
   outcomes, and switching and returning. Interleave actions where the
   order matters. Probe a close counterexample, such as accepted whitespace
   in a reading view, preview and approval with distinct effects, or a tab
   that changes with focus without committing business state.
3. Trace cost across the journey. Look for extra hunting, scrolling, re-entry,
   memory load, repeated selection, avoidable navigation and loss of context.
   Compare the same entry, data, experience level and task before and after
   when available. Record concrete cost alongside any benefit such as safer
   confirmation. Choose measures that bear on the decision.
4. Trace a consequential failure to the final rendered recovery. Read the
   message as the person at the actual surface, confirm available options and
   operate one recovery. Inspect the original scenario and nearby affected
   paths after repair on the current integrated revision.

## Check evidence and applicability

Use rendered pixels, semantic or DOM observations, actual interaction and
result data as needed. Pixels can show overlap, semantics can expose names
and roles, interaction can establish operability, and persisted data can confirm
a save. For a stale frame, selector failure, incomplete accessibility tree or
unsupported inspection surface, cross-check using safe supported interaction.
Respect browser restrictions and report any remaining limit.

Declare the applicable accessibility edition, level, condition and exception
before reporting conformance findings. For example, WCAG 2.2 AA minimum target
size is 24 by 24 CSS pixels subject to exceptions such as spacing or an equivalent
control. The enhanced AAA criterion uses a 44 by 44 threshold with its own
exceptions. For WCAG AA text contrast check the unrounded actual composited
foreground and background, including qualifying text size and weight, state and
exceptions. The general thresholds are 4.5:1 for normal and 3:1 for qualifying
large text. Images, gradients and opacity need evidence of the applicable contrast.
Check focus and operation after a rerender, error, switch or dialog. An
unexpected Tab stop or focus on the document body calls for an interaction
check. Assess reflow, zoom and clipping under the applicable requirements. A
canvas exception needs its own justification and scope. Identify what emulated
conditions establish and which device or assistive-technology checks remain.

## Classify and follow up

| Judgment | Evidence and next action |
| --- | --- |
| Confirmed defect | Cite the established behavior and observed violation. Route in-scope fixes to the owner under the existing contract. |
| Risk or hypothesis | Give the observed signal and a discriminating check. Leave the cause or task impact open when evidence is incomplete. |
| Improvement or preference | Explain the task benefit, cost and missing evidence. Keep successful behavior as a control. |
| Requirement question | Cite the conflicting or missing requirement and name the decision owner. |

Use the existing [review disposition](../../team-core/references/code-review-method.md#disposition-and-human-decisions)
and QA finding fields. Separate consequence, priority, certainty and permission
to repair. Preserve conditions, revision, actual attempts, expected outcome and
authority. A supported-width failure remains visible when other widths pass.
When only an exploratory case fails, identify the relevant support or
accessibility boundary before calling it a violation. Keep existing evidence only
while its inputs are valid and mark unobserved results explicitly.

## Evaluate the method as well as the interface

Separate new exploration, retest and comparative evaluation. Repeated attempts
can miss initial discoverability after the evaluator has learned the interface.
Automated diagnostics and provider recommendations are leads to verify under
their applicable workflow and authority. Scores, source-routing tests and
broader issue counts alone do not establish better usability or model quality.

For harness comparisons, pin briefs, build/data, tool access, model/settings and
criteria. Use independent contexts for unprimed runs. Include seeded problems
and correct-behavior controls. Compare grounded findings, misses, false positives,
actionable guidance and observation cost. Report comparison gaps.

Human studies can measure completion, recovery, help, time or reported ease.
Choose observations from the product goal. Human questionnaires such as SUS
require human responses. Expert inspection and automated checks do not stand in
for representative-user research, accessibility conformance evaluation or
user-only acceptance. Use the existing handoff and avoid requiring a new
measurement platform for a local change.
