# UX design sources

Consult the applicable source when making a consequential claim. These links
support task methods, interaction patterns and limits. Product evidence is
needed to demonstrate an improvement on a particular build.

## Task analysis, patterns and evaluation

| Source | Applicability |
| --- | --- |
| [NN/g Task Analysis](https://www.nngroup.com/articles/task-analysis/) | Observe representative tasks and identify order, context, frequency and mental work. Account for differences between reports and observed behavior. |
| [NN/g Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) and [Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) | Guide decisions about primary and secondary information and provide inspection prompts. Use product evidence to decide how to apply them. |
| [Don Norman on Signifiers](https://jnd.org/signifiers-not-affordances/) and [Shneiderman's Golden Rules](https://www.cs.umd.edu/users/ben/goldenrules.html) | Consider perceivable cues, predictable consequences, control, recovery and memory burden. |
| [Apple Design Principles](https://developer.apple.com/design/human-interface-guidelines/design-principles) and [Google's adaptive layouts](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts) | Prioritize content and choose layouts by task and space. Account for platform and component differences. |
| [Microsoft Fluent Toolbar](https://fluent2.microsoft.design/components/web/react/core/toolbar/usage/) and [IBM Carbon Data Table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) | Place commands where users need them and identify the scope of selected and batch actions. |
| [Figma UI controls](https://help.figma.com/hc/en-us/articles/41414918021271-Hide-or-minimize-the-UI), [Linear Peek](https://linear.app/docs/custom-views) and [Notion database views](https://www.notion.com/help/views-filters-and-sorts) | Worked product examples for contextual controls, temporary preview and different depths of work. Compare purpose and context before adapting. |
| [Cognitive Walkthrough](https://facweb.cdm.depaul.edu/cmiller/eval/cw.html) and [GOV.UK moderated usability testing](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) | Inspect how users recognize the next action and set believable task goals without giving away the path. |
| [Rodden et al., CHI 2010](https://research.google/pubs/measuring-the-user-experience-on-a-large-scale-user-centered-metrics-for-web-applications/) | HEART links experience goals to meaningful metrics in large-scale web products. Choose evidence proportional to the actual task. |

## Accessibility and product AI

| Source | Applicability |
| --- | --- |
| [WCAG 2.2 Recommendation](https://www.w3.org/TR/2024/REC-WCAG22-20241212/) | Testable accessibility criteria with declared conformance level, conditions and exceptions. |
| [W3C target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) and [contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | Informative explanations of scoped criteria. |
| [WAI-ARIA APG keyboard guidance](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) | Informative examples of widget semantics, keyboard conventions, focus and selection. Verify behavior on the actual interface. |
| [Amershi et al., CHI 2019](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf) and [Google PAIR on graceful failure](https://pair.withgoogle.com/guidebook-v2/chapter/errors-failing/) | Use calibrated expectations, context, transparent consequences, efficient correction and recovery. Demonstrate an individual system's behavior separately. |

## Limits of automated and model-based evaluation

- [Duan et al., UIST 2024](https://people.eecs.berkeley.edu/~bjoern/papers/duan-uicrit-uist2024.pdf)
  uses expert-annotated mobile screenshots. The study excludes whole-application
  flows and does not demonstrate improvement after implementing critiques.
- [Lubos et al., FSE 2026 author version](https://arxiv.org/html/2604.25420v1)
  uses task descriptions and interaction recordings. Participants assessed
  selected recommendations in two applications. That assesses perceived
  usefulness and plausibility rather than post-repair task success.
- [Mao et al., UXBench, 2026 preprint](https://arxiv.org/html/2606.13192v1)
  studies mobile screenshot questions with curated answers. This setting
  supports conclusions about specific reasoning tasks under benchmark
  conditions. Open-ended interactive task evaluation needs its own evidence.
