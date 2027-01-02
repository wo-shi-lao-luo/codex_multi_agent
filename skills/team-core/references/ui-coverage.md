# Checking rendered UI across layouts and states

Use this method for visible interfaces, including native apps, web views, desktop
windows and embedded panels. Use the real supported interaction surface. A browser
simulation proves only the conditions it reproduced.

## Choose the combinations before testing

When controls, drafts or asynchronous state change, try a short window as well as a narrow one. Check actual action visibility and keyboard focus, return to the original object after navigation, act immediately on first open and reverse the order of slow responses. Verify drafts, destination identity and recovery after failure. Choose applicable risks and preserve focused regressions.

- Trace the change to affected regions and their consumers. Include surrounding
  navigation, overlays and shared components when they can change the outcome.
  For a new screen, cover its main regions. At release, include critical journeys
  on the actual distributable build.
- Select layout classes from supported window, container or device sizes. Check
  both sides of a changed layout threshold and vulnerable extremes as relevant.
  Include orientation, zoom, text scaling or input mode where they change behavior.
- Within each region and layout, select states that can change what users see or
  can do. Consider long or populated data, loading to ready, empty/error recovery,
  expansion, selection, returning and restored scroll position.
- Record the required combinations and observable outcomes in existing cases.
  Group equivalent layouts or consumers only with a reason tied to the same
  rendering behavior. A small label edit may need just its wrapping boundary.
  Skip unrelated permutations. Size variants alone do not establish different
  user journeys.

## Observe the content through normal use

1. Start at the user's entry point. Scroll the actual content area, open the
   relevant panel or follow the real jump action. Check the landing position
   before any corrective scrolling. A test helper that centers the target can
   conceal a broken jump.
2. Inspect the first usable view and the settled result after relevant transitions,
   lazy loading or asynchronous updates. Wait for an observable state change with
   a bounded timeout. Verify recovery, switches and the reachable next action.
3. Check the actual text, controls and their containing surfaces. Measure usable
   bounds, clipping by ancestors and overlap with fixed bars, keyboards or overlays
   where supported. Confirm readable output and normal interaction, including
   focus when applicable. A populated tree or a nonzero wrapper can hide an empty
   inner surface. For long or virtualized content, verify reachability through
   normal scrolling. Intentional truncation is acceptable only when the design
   allows it and required information remains accessible.
4. Record build, screen/region, actual size or layout, trigger/state, expected
   outcome, observed result and evidence reference together. Inspect captured
   viewport images when available. Include enough surrounding context to see
   obstruction. A full-page capture or isolated crop can miss fixed overlays.
   Reuse a run for several checks only where each observation is identifiable.

## Compare the user journey

For incremental changes, compare the whole screen before and after at the same
entry, data, user state and viewport. Use the default view and relevant expanded
views at affected wide and narrow layouts. Reuse matching observations or
screenshots. If the old view is unavailable, inspect the current journey, mark
the comparison gap and avoid claiming an improvement.

- Before any helper scrolls, focuses or clicks the target, observe where the
  first useful action (such as editing) appears. What must users scan, dismiss,
  scroll past or decide first? Compare actual steps, visual competition and
  keyboard order. Check surrounding toolbars for duplicated actions. A clean
  last diff can still leave the accumulated page hard to use.
- Compare actions across the full screen, including expanded panels. Exercise
  equivalent-looking routes and differently named routes to the same result.
  Check object, version, scope and side effects; repeat after switching context
  and returning by keyboard at a narrow width where relevant. Report competing
  duplicates even when each passes alone. Preserve useful shortcuts and genuine
  differences such as preview versus approval. Avoid global button-count checks.
- Where layout or quantity affects the journey, test [space and density](../../ux-design/references/workspace-and-density.md)
  in the actual container. Pair sparse and dense data when they could change the decision.
  Before auto-scroll, look for unused space while related high-frequency actions are
  off-screen. Try the next action with its object in view and after switching or
  returning. Compare effort and trade-offs, including useful reading space or
  protective confirmations. Avoid pixel, click or blank-area quotas.
- Find moved actions from their visible cues, use them and return. Check focus,
  input retention, and changes of object or account where relevant. Trigger a
  representative failure, inspect it at the initiating surface and check how to
  recover after closing or reopening. Verify consequential actions still require
  the right confirmation and cannot be repeated by merely reopening.
- Judge against the user's goal. An extra consent step may be essential. A
  fixed button limit, DOM order, or a centered screenshot cannot establish
  usability. Apply the readiness rules below to observed harm and missing evidence.

## Decide readiness and retain regressions

- **Block the affected scope** for confirmed loss of required content, unreadable
  clipping, unreachable actions or a violated explicit acceptance criterion in a
  supported condition. Mark visual status `issues remain`. Preserve the failing
  conditions, add a practical regression at the lowest layer reproducing the
  failure, and retest the original user path and affected neighbors on the fix.
  For layout failures use a real renderer. Assert readability or reachability
  without freezing an incidental pixel height.
- **Keep missing evidence open** as `not verified` for the uncovered combination.
  A narrow toolbar and a wide results panel both passing leave the narrow results
  panel unknown. State the blocker and next check. Preserve observed failures
  even when other checks could not run.
- **Review differences** such as a pixel difference, decorative motion or an
  awkward wrap. Inspect against the brief and actual usability. Log cosmetic
  concerns separately. Escalate confirmed harm or an explicit requirement breach.
  An image comparison alone neither fails nor clears the user outcome.
