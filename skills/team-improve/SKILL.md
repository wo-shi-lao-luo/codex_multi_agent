---
name: team-improve
description: Discover and prioritize problems against a user goal, then select the next investigation from results. Use through Team or explicitly for iterative scans or authorized improvements. Skip fixed checklists and ordinary regression checks.
---

# Team improvement

## When to activate

The Lead applies the [autonomous improvement checkpoint](../team-core/references/workflow-routing.md#autonomous-improvement-checkpoint). An explicit invocation selects this method, never permissions. The same method works in either host mode. Keep user feedback about prior results under the [source-chat rule](../team-core/references/feedback-recording.md#capture-explicit-user-feedback).

## Set the boundary

State the target, desired user outcome, starting evidence, permitted actions, exclusions, limits and stop signal briefly. Reuse existing decisions. Ask about a missing target or a consequential product tradeoff, and continue unaffected work. Choose by authority:

- **Scan** — inspect, follow leads and report. Default when repair authority is absent. No product edits, generated project records or side effects outside the authorized investigation.
- **Improve** — fix confirmed issues within the delegated goal. Default for iterative fixes without an explicit execution budget. Restrictions on product decisions or editable areas constrain scope and do not supply that budget.
- **Autonomous** — require both ongoing delegation to discover and fix issues and an explicit execution budget (time, expenditure, rounds or a bounded batch count). Use it to plan successive batches and reserve time to verify. Stop early on convergence. A time allowance alone grants no edits.

All three respect separate permissions for refactors, data changes, costs, installation, Git and publication. Re-evaluate authority on each instruction. A restricted follow-up takes effect before further dispatch.

Apply the existing [execution contract](../team-core/references/execution-contract.md) proportionately. Use the [observer checkpoint](../team-core/references/task-coordination.md#development-observer) before authorized execution. Standalone read-only assessment stays exempt. Never start a persistent session, goal, watcher or timer to implement this Skill.

## Run the objective

Use the [improvement loop](../team-core/references/improvement-loop.md) for discovery, prioritization, evidence, recovery and stopping. The Lead owns the loop. Children return bounded findings or verified changes and never recursively dispatch the objective.

For each selected item use only the needed stage. Carry the approved scope, remaining budget, one issue history and original success criterion through transitions:

1. Use [diagnosis](../team-debug/SKILL.md) for an uncertain cause. An experiment requires appropriate access. Return to discovery after a read-only finding.
2. For authorized changes follow [development](../team-dev/SKILL.md), including task document selection once for the material objective, relevant project rules, developer checks, integration and independent gates. Apply its split decision to the ready findings together. Use the light path where eligible. Do not turn each finding into a new project or repeat satisfied gates.
3. Apply [review](../team-review/SKILL.md) to a concrete reviewable scope and [test acceptance](../team-core/references/test-acceptance-contract.md) to affected behavior. Route defects to the responsible owner. Resume the parent loop with the observed result, including failures.

## Output contract

Report what improved relative to the baseline, checked and unexamined areas, open findings and decisions, actual roles, evidence, limits and reason for stopping. Preserve a resumption point when unfinished. Apply [feedback recording](../team-core/references/feedback-recording.md) once at eligible final close under `team-improve`. Intermediate rounds and embedded workflows do not close separately.
