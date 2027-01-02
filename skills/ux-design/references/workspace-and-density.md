# Workspace and density

Start with what the person needs simultaneously and how much actual space the
work has. Consider the container when navigation, a sidebar, an embedding host
or a short window changes the available width or height. Supported zoom, scale
and language can change the useful space too.

| Condition | Design question |
| --- | --- |
| Empty or still loading | Can the person tell which state it is and start or resume meaningful work? |
| One or two items | Do fixed regions reserve large unused space while needed content or frequent actions sit out of view? |
| Typical populated state | Can people compare, scan and perform the next action with relevant details together? |
| Dense lists and long names | Can people locate, distinguish and act on items without losing the current task? |
| Pane open, reduced space or short viewport | Does the interface keep the main task usable with intentional scrolling, compression or a focused view? |
| Reopened, interrupted or error state | Is the original position and any actionable status accessible? |

Use the appropriate structure for the task. A spacious reading measure can help
comprehension. A workspace where a person must compare two records may benefit
from visible parallel panes. A small container can use a focused detail view
with a reliable return path. Use a text measure informed by actual language and
content. A Latin-character convention may fit poorly in another writing system.

Inspect a sparse state when unused reserved space and off-screen essential
information or a frequent action coincide. Judge the cost in the real task,
then compare a realistic denser state before moving or shrinking a region.
Example. Two short entries leave a tall empty pane while a relevant candidate
selector requires scrolling elsewhere. A capped adaptive pane can keep controls
in reach while preserving ordinary browsing with many entries. Keep deliberate
spacing when it supports readability, alignment or stable operation.

Use [rendered UI coverage](../../team-core/references/ui-coverage.md) to select the
meaningful combinations. Inspect navigation and actual scroll paths, declared
layout boundaries and affected content in the same build. Record exploratory
conditions separately. Capture enough surroundings to judge what was visible
at the actual decision.
