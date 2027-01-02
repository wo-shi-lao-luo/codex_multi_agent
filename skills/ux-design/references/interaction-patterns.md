# Interaction patterns

Choose from patterns the product already uses. Consider how long the person will
stay in the task, what must stay in view, what could change, how they will exit
and which input methods are supported. Check actual scope and consequences
before consolidating two similar actions.

| Intent | Pattern | Verify the trade-off |
| --- | --- | --- |
| Operate on visible content | Direct manipulation or contextual control | Provide discoverable cues, predictable feedback and a supported keyboard path. |
| Change one property | Inline control or editor | Show apply, cancel and failure behavior and protect conflicting edits. |
| Check one fact | Temporary preview | Preserve context and any confirmed selection. |
| Compare objects or edit while viewing content | List-detail, side pane or split view | Preserve enough space for both tasks and a usable smaller-layout path. |
| Find a secondary command | Existing menu or contextual toolbar | Keep its entry and target recognizable across supported inputs. |
| Confirm one bounded consequential decision | Focused dialog | Show who or what changes, consequences and a safe exit. Restore suitable focus. |
| Manage many objects or work for an extended period | Dedicated work area, batch selection or full view | Represent batch scope and partial results. Restore the previous position and draft on return. |
| Complete steps with real prerequisites | Sequential guidance | Make progress and exit or resume behavior evident. |

One feature can use different interaction depths. For instance, a relationship
graph can offer local zoom and inspection for quick work. Management that spans
many objects may merit a dedicated workspace if the existing view cannot safely
represent the scope. Keep ordinary and expanded views consistent about object
identity, unsaved edits and dismissal; a second entry needs a real benefit.

Use accessible names and visible cues where icons or gestures are unfamiliar.
Provide keyboard operation for applicable controls, preserve logical focus and
distinguish a preview, component selection and a committed business action.
Use [state and recovery](state-and-recovery.md) for their transition semantics.
