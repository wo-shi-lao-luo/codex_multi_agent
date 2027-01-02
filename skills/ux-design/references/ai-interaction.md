# AI interaction design

Use for product AI that influences what people see, decide or change. Work with
the system owner and, when assigned, the AI architect. The established
[AI engineering Skill](../../ai-engineering/SKILL.md) owns model, context,
tool and host boundary design. The UI brief defines what people can understand,
control and recover at those boundaries.

| Point in the task | Design and verify |
| --- | --- |
| Start | Explain relevant capabilities and limits where expectations affect the user's decision. |
| Context | Show which object, version, selection and materials will inform the operation. |
| Suggest or authorize | Distinguish a suggestion or draft from a write. Show actual scope, cost and external effects at any required consent. |
| Execute | Make useful progress visible. Design interruption, correction or safe cancellation where supported. |
| Review | Distinguish proposed, applied, saved, partial and uncertain results. Trace visible feedback to actual effects. |
| Error and handoff | Preserve user work and actionable recovery. Provide a manual route when practical. |
| Repeat use | Make relevant preferences, history, memory and automation visible and controllable. |

Bind results to the original request, identity and version when state can change
during execution. For instance, a user previews an AI suggestion for shot A v2,
then switches to shot B. The suggestion can be consulted in the context of
shot A. Applying it requires the actual current authorization and version
conditions. Verify that a preview neither changes the committed value nor
proves the requested reference was sent to the model.

Check readable scope, timing, error consequences and manual continuation in the
actual UI. Separately check assembled context, model behavior and real tool or
host effects according to the existing
[AI evaluation contract](../../team-core/references/ai-evaluation.md). A
successful display alone provides no evidence of authorization, execution or
persistence. Use appropriate replay or safe fixtures when authorization,
privacy or cost constrains live checks.
