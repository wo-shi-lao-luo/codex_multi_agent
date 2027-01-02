# State and recovery

Name the states that change the user's next decision or the system's effect.
Distinguish transient states such as hover, keyboard focus and preview from
selection and explicit confirmation. When an action changes data, distinguish
proposed, applied, saved, pending, partial, failed and unknown as relevant.
State which signals the interface uses to tell these apart.

| Transition | What to define |
| --- | --- |
| Browse or preview | Which content is shown and what remains unchanged. |
| Select or confirm | Exact object, version and scope. What happens if the source changes? |
| Apply or save | When the business effect takes place and when persistence is confirmed. |
| Switch and return | Which drafts, selection, focus, playback or scroll position survive? |
| Late, partial or conflicting result | Which request the result belongs to and what happens before it can affect anything. |
| Fail, retry or undo | How to recover work or determine whether a retry would duplicate effects. |
| Reopen or reload | Which local and persisted state is restored, and how to recognize it. |

Technical design owns the backing state, versioning, idempotency, authorization
and persistence. For a consequential flow, confirm the mechanisms alongside
the interaction design. Use one versioned example to show the distinction
between a temporary view and the saved result. For example, compare a fixed v2
reference while v3 arrives, or return from record B while a request from A
completes. A late result needs an explicit valid destination and version.

Keyboard focus and component selection can move together in patterns such as
immediately available tabs. Consider manual activation when selection invokes
slow work or costly effects. Browsing, previewing and control navigation
preserve committed business choices until their intended action.

Define visible evidence of completion and the next workable action for
failure, missing capabilities, interrupted work and outcomes still unknown.
Trace service errors through wrappers to the rendered message. An unsupported
capability may need a supported alternative, invalid input may need correction,
and an unknown result may need a status check before retry. Keep provider text
within trusted sanitization and recovery mapping. Retest the actual switch,
close or failed action as well as the settled state.
