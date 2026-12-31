# Legacy dashboard and service recovery

Use only for explicit legacy presentation, service recovery or an authorized hook. Follow [Observer](task-coordination.md#development-observer) for normal display and [Board operations](board-operations.md#unified-activation-entry) for task authority.

## Standalone browser dashboard

The user can launch the dashboard in a normal PowerShell terminal after installing the Board runtime:

```powershell
& "$HOME/.agents/skills/team-core/scripts/task-board.ps1" -BoardArguments @(
  'dashboard', '--project-root', '<absolute project checkout>',
  '--project-root', '<another checkout>', '--port', '43180'
)
```

Open the local URL printed by that process. The browser establishes view access automatically on the same origin. Only register project data that may be viewed from this machine. Project roots are explicitly selected by the user at launch; the dashboard discovers bound session databases only under their canonical Board directories. It uses one loopback listener and does not start Agents or claim tasks. Closing or stopping the viewer leaves task recording available. “Running” reflects recorded task state; the viewer does not observe host presence.

### Manual confirmation in the standalone dashboard

When only the user's manual acceptance remains, submit the actual result, finish the applicable
software and independent checks, then use the Lead-only `request-manual-acceptance` operation.
Use `help --operation request-manual-acceptance` for current inputs. Prepare the current result with
its verification references and applicable independent check bindings. Include `guide` for new
requests so the user can start from the card. In `guide.setup`, state the actual entry point,
account or data needed, when applicable. Use one to eight `guide.steps`, each with the user's
`action` and observable `expected` result. Each step should be concrete enough for a person
without implementation context. Keep file links for supporting detail. If the instructions are
too long for a card, put the complete procedure in the verification guide and make the inline
steps sufficient to start and recognize the expected outcome. A prepared final result appears as
**待人工确认** in **需要人工进行**. A legacy `awaiting-manual-acceptance` label or a stale
preparation still needs the Lead to prepare a valid result from real evidence. Keep that work in
the Agent queue and retain the same card.

The user can open a prepared card and select **确认完成**, or drag it to **已结束**. Both actions
confirm the same exact result. Separately recheck and release stopped execution's reservations
under the normal cleanup rules. A manual decision cannot submit work, satisfy a technical check,
release a running process, modify scope, or authorize work on another Board.

If a person needs to act before the task can continue, use the Lead-only
`request-human-step` operation. Select `verification` (待人工核验), `test` (待人工测试), or
`operation` (待人工操作), identify who should act, and record the concrete action and what
to observe or return. Use current task and Board revisions from the CLI. Safely pause the
current executor before placing active work in the human column. Keep the real assignment,
dependencies, technical blockers and reservations. For an ordinary technical check that an
Agent can run, keep the card in the Agent queue.

For `verification`, name the exact screen, artifact, or sample and the version or reference needed
to locate it in `instruction`. Define the overall pass condition in `expected`. Supply `guide.steps`
in order, each with an `action` and an observable `expected` result. Use `guide.setup` for any
prerequisite. In `resultPrompt`, say which actual values, observations, or evidence references to
return, including what to record if a check fails. For example, identify sample order A-17, explain
where to compare its two dates, and ask for both observed values and a screenshot link if they differ.
Older cards with only the original instructions still display them.

The person enters the observed result and selects **提交结果**. Record failures and partial
results as they were observed. This returns the same task to the Agent queue without starting
it or accepting the whole task. The Agent reads the result, checks its assignment and remaining
dependencies, and reports actual resumption through the usual lifecycle. Prepare final human
confirmation separately when the current frozen result satisfies the remaining gates.

Agents use the normal activation wrapper and coordination CLI, with no dashboard credential or viewer process dependency. An activation failure may include a bounded `diagnostic` (phase, operation, path category) and verified completed steps. A viewer failure is reported separately from recording or authority failures.

`serve` opens a read-only browser view. Retain its one-use bootstrap link privately. Optional service control uses a separate caller-held `serviceControlToken` and the returned service/board/generation/URL/port identity; keep these outside ordinary task context. `service-status`, `service-stop`, and `service-open` accept that flat identity without a usable database or Lead credential. `service-open` obtains a fresh one-use browser URL; use current operation help for exact fields and limits. Never infer an owned service from a PID, port alone or repository name. A stop result of `stopping` is acceptance, not proof of completed cleanup. Close only the confirmed owned listener; it must not change worker, assignment or reservation state. Different services use independent browser cookies. These controls are not browser task-write endpoints.

## Browser presentation

Present a board only after the Lead has selected and authorized it. Start or reuse only the service whose ownership and identity are confirmed. Keep its service identity and control token private in the existing Work record or handoff; never place the control token in chat, logs, URLs, or board records.

For an explicit legacy panel request (using `-LegacyPanel` on activation), inspect the target chat's existing tabs when the host permits it. Reuse a confirmed healthy Board view; otherwise use `service-open` to obtain a fresh one-use browser URL, then use the available `open_in_codex` host tool with the explicit bound MAIN-session `threadId` and `placement: right`. Never rely on its default recipient when displaying another chat's Board. Follow the current operation help for exact input fields. Record the observed opening outcome and any confirmed tab identity in the existing private handoff as `not-attempted`, `queued`, `opened`, `link-only`, or `unknown`; do not create a separate registry. A successful `service-open` only mints a URL. A host result of `queued` means the request has not yet opened the panel; it is not evidence of an opened tab or visible rendering.

Do not open the panel again for subtasks, progress updates, or resume after a completed or unknown first attempt. If the host reports `queued`, wait for the user to return to the chat or check the owned tab later; do not reissue the link, invoke automatic navigation, or bring the chat to the foreground unless the user explicitly asks. If the host reports an unknown outcome, inspect or confirm the owned tab before retrying. Closing the panel must not take focus back from the user or stop work. Only an explicit user request to open or reopen the board authorizes another fresh one-use URL; reuse a verified tab when the host supports it. If a one-use URL expires or ticket capacity prevents minting, do not replay it or fall back to a permanent unauthenticated URL; wait for an explicit open/reopen request before obtaining a fresh ticket. If the host tool is unavailable, provide a readable ephemeral browser link and record `link-only`. Do not force an external browser or promise a permanent native sidebar.

### Target-session panel verification

At an authorized opening/reopening, and before claiming success at handoff, check
the following separately using available native panel/tab metadata and, where
needed, a bounded actual UI observation:

| Check | Evidence needed | Insufficient alone |
| --- | --- | --- |
| Correct session and placement | Bound main-chat identity and its actual right-side panel containing the expected Board view | The calling chat, another chat's working tab, a mutable title, or navigation acknowledgment |
| Correct Board and connection | Expected session route and retained Board/generation where exposed, rendered current task snapshot, and the page's live connection state | A listening port, HTTP 200, minted ticket, host `opened`, or a shell/error page |
| One matching Board tab | Inventory of the target chat's matching Board tabs, with one retained tab and its observed identity | One selected tab while other tabs were not inspected |

Keep the host receipt separate from these observations. For example, `queued` may
later become visibly connected; record the later evidence without pretending the
original receipt was `opened`. Compare the stable session/Board route and available
generation/service binding, not titles or whole one-use URLs: different tickets
can open the same Board. Do not count a Board displayed in the Lead's own chat as
success for a request to show it in another chat.

Prefer selecting/reusing an existing healthy matching tab. For an authenticated
reopen, navigate that same owned tab with the fresh authorized entry if the host
supports it. Copying the cleaned address-bar URL into another tab does not carry
the per-tab capability; an authorization error requires the retained-authority
entry flow, not a permanent link or weaker authentication. If in-place recovery is
unavailable, inspect the result of one bounded new opening before dealing with a
confirmed stale duplicate. Close only an identified task-owned redundant Board
tab when within the authorized presentation/cleanup scope; preserve unrelated tabs,
user work and ambiguous matches. Never close the healthy view on a title guess.

For a 401, the page provides **Copy recovery request** with explicit instructions
to paste/send it in the owning Codex chat, plus selectable text if clipboard access
fails. The request contains the cleaned Board route, never credentials. The Lead
resolves and authenticates that Board's owner before reopening; a pasted route is
not authority to adopt another Board. Copying does not restore access or resume
synchronization. A transient network failure retains the separate **Reconnect**
action using existing credentials in the same tab. There is no web-to-native
authorization bridge: do not promise one-click restoration after credentials are
lost, or introduce Cookie-only recovery to bypass the per-tab capability.

After each navigation or close, obtain a fresh observation of the settled result
before another mutation. Native accessibility state can lag the pixels: disagreement
leaves the affected check unknown until resolved; it is not permission to repeat a
click or close another tab using stale indexes or coordinates. A navigation tool's
acknowledgment does not prove the user's active chat changed.

Retain the expected session/Board binding, host result, confirmed tab identity,
observed placement, connection and matching-tab count (or `unknown`), evidence
reference and observation time in the existing private Work/handoff. Keep tokens
and bootstrap URLs out of ordinary reports. If the host cannot inspect the target
chat, report exactly which checks remain unverified; do not open it elsewhere and
claim success. A pending presentation does not block an otherwise enabled Board's
coordination or authorize another opening attempt.

Use event-triggered checks at opening/reopening, an observed connection/panel
failure, and an applicable handoff when inspection is available. Reuse still-valid
same-tab evidence with its observation time, without claiming it is a fresh health
check. Do not add a background watcher, screenshot/model polling, or a UI check to
every task progress report. SSE remains responsible for ordinary live updates;
these are caller verification rules, not a native always-on host monitor.

SSE refreshes the human-readable view without agent screenshots, screen-reading, or model rounds. A closed panel does not stop the service or agents and is not cleanup authority. When the task ends, stop only the confirmed owned service as appropriate; preserve the board database and assignments. Host opening and visible rendering are conditional client capabilities, not guarantees for every Codex client.

### Service execution and recovery

For an expired browser entry with a healthy service, use explicit `reopen-service` with
the retained actor/session/Lead/service credentials and
`servicePresentation: { expectedServiceId, evidenceRefs: [...] }`. It authenticates the
Board and exact service, issues a fresh one-use ticket and returns
`activationScope: presentation-only`, `taskExecution: not-resumed`, plus a presentation
`attemptId`. It needs no task or claim and does not resume tasks, recover processes or
relax the two-minute ticket expiry. Record the actual host result with this
`presentationAttemptId`; older results cannot overwrite a newer attempt. A queued or
expired entry remains presentation pending; an explicitly authorized retry obtains a
new ticket rather than replaying the expired URL. Never report queued as visible.

Shared pages keep the Board view capability in the current tab's `history.state`, bound
to the exact route, so a reload can restore it after clearing the fragment. Both the
HttpOnly cookie and per-Board header remain required; cookie-only access is denied.
401 clears the saved capability. No localStorage or origin-wide sessionStorage is used.
Browser history state is not an isolation boundary against arbitrary same-origin code
and may be persisted by the browser; do not describe it as memory-only or never stored.

The legacy panel flow uses a shared local service: one process/listener per selected trusted
Agents runtime home, with each session mounted at `/boards/<sessionKey>/`. Each Board keeps its
own SQLite, generation, service credential, browser capability and event cursor. Child agents of
one main chat still share that chat's Board. Shared bindings carry `serviceMode: shared-v1`,
`hubId` and `routeBase`; retain these with the original flat control identity. `service-stop`
detaches only the selected Board. It never stops unrelated Boards or the whole Hub.

The private runtime registry lives outside installed Skill discovery at
`<AgentsHome>/codex-multi-agent/board-service-v1`. Only the trusted launcher selects it. Task JSON
and browser URLs cannot choose filesystem attachments. Manager authority and Board credentials
are distinct; descriptors retain hashes, not Lead/service-control secrets. Startup is bounded and
serialized; unknown launch, running-code mismatch, inaccessible owner or occupied stable port is
an explicit reconciliation state, never permission to spawn a second Hub or kill another process.

Use `migrate-service` with native session identity, retained Lead/service credentials and
`serviceMigration: {expectedServiceId, evidenceRefs}` to adopt an existing legacy listener without
resuming a task. An already refused legacy endpoint additionally requires fresh host-confirmed
`confirmedStopped:true`. The new shared binding is made durable before stopping the exact old
listener. `legacyCleanup: pending` is partial completion, not proof the old listener ended; keep
its private identity for bounded follow-up. Other legacy sessions are not swept or reset. They
transition through an authenticated shared-aware activation or explicit migration; direct legacy
`serve` remains a supported compatibility path.

An uncredentialed shared URL returns a generic HTTP200 page, never Board names/tasks or a Board
list. API access still requires the selected Board's capability, bound to its generation. Open
through a fresh one-use ticket for a new browser entry. The page clears the fragment and
retains the capability in the current route-bound history entry, as described above; a reload
can restore that entry. Browser history may persist, so this is not memory-only storage.
Missing or rejected saved authority requires a fresh authorized entry. Cookie alone cannot
read another Board. Shared origin
is not an independent browser-origin sandbox; do not describe cookie Path as a security boundary.
Keep CSP/static-only trusted scripts and the explicit request capability. Fresh bootstrap issuance,
host queued, opened and actual rendered content remain separate observations. Never tell the user
to enter only a naked URL as proof of authorized access, or label HTTP401 as a dead service.

`recover-service` is a service-only operation on an existing authenticated Board. Supply the
current native session profile, actor/Lead credential, retained service-control credential and
`serviceRecovery` with exact expected service ID and fresh host-confirmed stop evidence. It does
not require a task, claim token or execution approval. Its `activationScope: service-only` and
`taskExecution: not-resumed` response describe only display availability; no task is created,
approved, assigned or resumed. Ordinary activate/resume keep all execution/contract guards.
On `TASK_CONTRACT_CHANGED`, reconcile task execution separately; use this explicit display path
when needed instead of repeatedly submitting stale task scope. Legacy missing PID still requires
explicit host evidence and retained credential continuity, never a synthesized PID or a reset.

Treat service activation as a host operation with both network and process-lifetime requirements. A detached child is not a guarantee that it survives a command's containment boundary. In particular, a Windows job with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` can terminate its children when the command finishes. After starting a long-lived service, verify its authenticated `service-status` in a separate completed command before reporting durable availability or presenting it. The in-process first status check alone is insufficient evidence of survival.

The launcher probes its own temporary loopback connection before a new service launch. `SERVICE_UNAVAILABLE` with `transportCode: EACCES` or `EPERM` identifies a permission failure; it does not prove the retained process stopped. Use the host's normal explicit approval mechanism for a permitted local-service command when available and authorized, and then recheck. Never self-elevate, disable containment/security settings, alter firewall policy, or repeat the same restricted launch in the background. A timeout, invalid service identity or unknown launch outcome also remains unresolved; none permits a replacement.

New launches retain the actual spawned child's process ID separately from its public HTTP identity. During ordinary `activate`/`resume`, automatically recover a refused retained service only when its actor/session/Board/generation, known launch intent and control credential all match, and the recorded process ID is positively absent (`process.kill(pid, 0)` reports `ESRCH`). The zero signal only checks existence; it does not terminate a process. An alive or reused PID, missing legacy PID, permission failure, timeout or uncertain outcome never authorizes automatic replacement. PID reuse may conservatively defer recovery. Record the actual machine proof in the retained recovery history; do not invent caller confirmation or evidence references for automatic mode. This repairs the display service within already-authorized execution and does not broaden task authority.

When attaching to a shared runtime after an update, a retained `running` registry from an older fingerprint may be replaced only after a credential-free TCP probe of the exact retained endpoint is refused and its recorded PID is positively absent. Reuse the retained port and authenticated Board descriptors. An occupied port, live incompatible runtime or uncertain record requires reconciliation. Existing panels that carry a prior service binding still use the ordinary recovery and presentation procedures.

For legacy receipts without this machine proof, use the explicit `action: recover-service` with the existing approved private request and `serviceRecovery: { expectedServiceId, confirmedStopped: true, evidenceRefs: [...] }`. Confirm the exact retained endpoint refuses connections from the host and the matching owned process has exited. A replaced shared runtime can reject the old service binding on the same port. Use explicit shared recovery in that case only with positive evidence that the prior owned runner has exited and the replacement is the verified shared runtime. A connection refusal or control rejection alone cannot establish that the prior runner stopped. Inspect the exact installed runner path and bound the absence check to that execution context. Put the actual checks and limitations in the existing ignored verification/handoff record and reference it. The confirmation/evidence fields declare the caller's verified facts; they are not independent machine proof or substitute user authorization.

Recovery authenticates the retained Board, checks the expected service identity and independently verifies the applicable refusal or shared-binding rejection described above. It preserves task state, assignments, credentials, database identity and generation. Only the display service and its presentation attempt are replaced; the old identity and recovery evidence remain in a bounded journal history. Persisted unknown launch intent still prevents blind retry. Do not use recovery to take over another session, reset tasks, rewrite ownership or reopen an already visible panel without authority. Verify the replacement from a separate command, then use and record the actual authorized presentation result.

### Optional start/resume hook

Current Codex supports `SessionStart` (`startup`, `resume`, `clear`, `compact`, `fork`) and `UserPromptSubmit`. The optional [board-session-hook.ps1](../scripts/board-session-hook.ps1) supplies bounded checkpoint context only. It does not classify user intent, initialize a Board, read transcripts, copy prompts, spawn Agents or change configuration. Children inherit the main Board; the main Lead decides whether execution is authorized.

On a supporting host, configure the installed adapter through the host's existing hook settings, then review and trust the exact definition. Replace the generic script path with a quoted absolute installed path for that host:

```json
{
  "hooks": {
    "SessionStart": [{
      "matcher": "startup|resume|clear|compact|fork",
      "hooks": [{"type": "command", "command": "pwsh -NoProfile -File /path/to/team-core/scripts/board-session-hook.ps1", "timeout": 10, "additionalContextLimit": 1000}]
    }],
    "UserPromptSubmit": [{
      "hooks": [{"type": "command", "command": "pwsh -NoProfile -File /path/to/team-core/scripts/board-session-hook.ps1", "timeout": 10, "additionalContextLimit": 1000}]
    }]
  }
}
```

This optional legacy hook requires separate setup and trust. Observer integration has its own installation settings. Never merge these settings into user/project configuration automatically or bypass trust review. Unsupported/disabled/untrusted hooks leave the explicit Lead checkpoint in force. See the [official hook contract](https://learn.chatgpt.com/docs/hooks). Helper and hook-output tests do not prove native routing, current-session loading, visible panel rendering or automatic activation in an old chat; retain separate live acceptance outcomes.
