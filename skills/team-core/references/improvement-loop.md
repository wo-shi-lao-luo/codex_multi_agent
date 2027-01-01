# Iterative discovery and convergence

Use only within [Team improvement](../../team-improve/SKILL.md). The Lead selects the next useful question. A round is a bounded investigation of a specific risk, including disposition of its findings and any authorized verification. A retry, another Agent or a new context does not start a fresh budget.

## Establish coverage

Translate the goal into observable outcomes and constraints. Start with a representative journey, failing example or existing measurement. If there is no baseline, establish one before claiming improvement. Keep a compact map of relevant areas, evidence at a revision, findings, unknowns and the next question. Include areas not yet inspected. Select perspectives by risk, such as user experience, architecture, state and recovery, data integrity, AI behavior or operational cost. Do not require every perspective on every task.

## Choose and verify work

1. **Probe.** Choose a consequential uncertainty. Use a real entry point or inspect a responsible boundary. For discoverability, give a fresh tester only realistic background, starting state and goal. Preserve observations before revealing implementation hints. A search match, model opinion or style preference is a lead, not a defect.
2. **Qualify.** Compare expected and actual behavior with evidence. Group manifestations by causal mechanism, keep distinct reproductions, check prior decisions and disconfirm a plausible alternative. Rank by harm, reach, confidence, dependency and total cost including tests. Escalate urgent risks promptly. Separate confirmed issues, hypotheses, decisions and optional polish.
3. **Act.** In Scan, record the finding and select another useful check. Otherwise select the smallest authorized batch. Use [orchestration](orchestration.md#split-decision) for ready packages, ownership and integration. Keep suspected or out-of-scope items out of the write queue. Preserve existing independent gates, even under time pressure.
4. **Reassess.** Compare the integrated result with the original symptom and a counterexample. Trace callers, shared mechanisms and nearby paths the change could affect. Look for siblings using the same mechanism, including unaffected examples. Reopen only coverage invalidated by a relevant change, new evidence or a missing check. Return a regression to its owner. A failed or unavailable test cannot establish improvement.
5. **Select again.** Use the strongest finding or highest remaining uncertainty to choose a materially different probe. Switch perspective when the current one stops yielding useful evidence. An empty dispatch queue alone cannot establish completion. Do not expand into unrelated product changes.

## Checkpoint and resume

Use the existing Work or verification record where applicable. For authorized tracked work, use the [current progress authority](task-coordination.md#development-observer). In `progress` summarize focus, confirmed findings, verified fixes and remaining scope. Put the next question or stop reason in the next checkpoint. Keep one parent outcome and create child tasks only for independently assignable work. For example, “Session isolation · 2 confirmed, 1 verified · cache unexamined” → “Check project switching after restore”. Do not stream logs, secrets or a card per observation.

In ordinary execution, continue useful rounds within the current task. Do not promise background continuation. With confirmed Persistent Mode, refresh the compact checkpoint at each round, before a long wait and at handoff. Keep the goal, authority, baseline and latest revision, coverage, open issues and attempts, remaining limits and next action recoverable in the existing context or approved record. If storage is unavailable or read-only, give an in-chat checkpoint and disclose the recovery limit. On resume verify current instructions, revision, bindings, pending results and remaining budget before dispatch. Do not rerun unchanged checks or overwrite intervening work. A status question does not restart discovery. A narrowed goal cancels further exploration outside it.

## Stop at a useful boundary

- Before dispatch, expensive checks and each new round, check user limits and reserve time for safe handoff. Stop new work at the earliest binding limit. If a required meter is unavailable, report it and resolve a safe bound before dependent work. Never infer tokens from elapsed time or reset a budget on resume.
- Stop when the goal and material coverage are satisfied, only preferences remain, or further work has no justified benefit. Never consume a budget just because it remains.
- After two consecutive completed probes yielding no new material finding, review uncovered risks. Continue only with a specific untested risk and a distinct check. Do not count blocked, duplicate or inconclusive attempts as clean coverage. Report remaining gaps even when stopping.
- A reversal of a prior fix without changed requirements or evidence calls for a decision on the competing outcomes. Pause the affected direction. Apply the [repair guard](repair-loop-guard.md) independently per issue. A new label, lens or owner cannot bypass a pause.
- If all useful work is blocked, report the missing evidence, access or user decision and the next discriminating action. A longer-running host does not justify polling, speculative rewrites or declaring success.
