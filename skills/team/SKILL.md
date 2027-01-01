---
name: team
description: Route engineering design, plans, implementation, open-ended engineering improvement, diagnosis, reviews, local Team feedback, or explicit $team invocations. Use for repository-backed planning before coding, user feedback on a Team result, including problems or substantive improvements raised with screenshots or advice requests, and requests to enable, disable, route, receive, or review Team feedback. Ordinary explanations and open-ended brainstorming remain direct.
---

# Unified Team entry

## When to activate

Match the current user goal and directly related follow-ups. Respect an explicit workflow or opt-out. Ordinary explanations and open-ended discussions can stay direct. For engineering work, briefly state the path, reason and authority. The Lead chooses from [workflow routing](../team-core/references/workflow-routing.md) and applies the relevant [execution contract](../team-core/references/execution-contract.md) sections. Reassess at the [transition to planning](../team-core/references/workflow-routing.md#discussion-to-planning-checkpoint). No router child or second invocation is needed.

Before routing each follow-up, check for a concrete concern about prior Team work, even as a question or alongside a new request. Apply [opt-in feedback capture](../team-core/references/feedback-recording.md#capture-explicit-user-feedback) once per message, with one event per distinct issue, including light work. If review confirms a gap, [explain the escape](../team-core/references/feedback-recording.md#follow-through-on-a-reported-gap). Handle store-only requests and [receiver deliveries](../team-core/references/feedback-recording.md#optional-receiver-chat) directly, without Board activation.

Before the first edit or test in authorized execution, including solo light work, the main Lead applies the [development observer checkpoint](../team-core/references/task-coordination.md#development-observer). When enabled and permitted, call `team_observer` `ensure_view` with the verified project binding, act on `shouldOpen:true` once and use `report_task` at milestones and close. Report unavailable capabilities. Check legacy coordination independently. Standalone read-only review remains exempt.

For a broad objective, check the discovery and iteration criteria in workflow routing before defaulting to development or review. Use the same criteria in ordinary and Persistent Mode.

Reuse approved decisions and evidence. Compose only needed stages. Review, planning and diagnosis do not grant implementation authority. Use the [light path](../team-core/references/execution-contract.md#risk-proportional-light-path) when eligible. Keep one issue history and explicit limits across diagnosis and repair.

For a new implementation task, use the [task document selection rule](../team-task-docs/SKILL.md#select-the-document-path) to honor an explicit request or offer a Development Plan, System Design, and Test Plan once when user review would help a material decision. If selected, route drafting through Team plan and carry its outcome into Team development after approval. Reuse an existing selection at direct entry and resume.

Keep special adapters conditional: use simulation only for unmistakable, explicit prototype intent; assess project documentation or instruction rules only when relevant; and use delivery checking only for clear commit, push, pull request, merge, release, or installation-source intent. These adapters do not grant implementation, instruction-file, Git, installation, or external-operation authority.

For a delegated assignment, pass the scope, acceptance checks and resolved Skill source. When only a section applies, include its heading and a short excerpt or a line range for the assigned revision so the child can read that section directly. A Markdown fragment alone does not limit file reads. The child follows applicable project and role instructions and expands the reading scope when needed. Lead-only orchestration stays with the Lead. Report an unavailable or mismatched source before relying on a substitute.

## Output contract

For each new instruction during ongoing work, apply [task synchronization and truthful executor focus](../team-core/references/task-coordination.md#new-instruction-synchronization-checkpoint). For substantial development use the [split decision](../team-core/references/orchestration.md#split-decision) before reserving scope, even for a single request. Delegate independently ready packages to named subagents within host permission. Keep a truly serial task direct and respect [independent gates](../team-core/references/role-routing.md#delegation-necessity-checkpoint).

Report actual checks, gaps, authority and invoked roles (or none) in the existing handoff. Distinguish evidence from inferred runtime behavior. Follow [feedback recording](../team-core/references/feedback-recording.md) once at the primary workflow close when applicable.
