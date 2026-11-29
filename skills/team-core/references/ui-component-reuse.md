# Component and effect selection

Use this guide when a UI change needs a new pattern, interaction or effect.
Start with the current project components, design tokens, installed packages and
platform controls. Compare established implementations for nontrivial behavior
such as dialogs, comboboxes, resizable panels, data tables and coordinated
motion. The [reuse and third-party contract](reuse-and-third-party.md) governs
authority, trust, license and provenance for any material consumed.

## Choose what to reuse

- **Visual reference:** Use a documented pattern to study layout, hierarchy,
  density, states or behavior. Adapt the idea to the product's own content and
  visual baseline. Record what informed the solution.
- **Local or platform component:** Reuse the existing design-system component
  or a native control when it covers the interaction. For a simple transition,
  focus treatment, responsive layout or reveal, project CSS can carry the
  behavior with very little additional code.
- **Package or adapted source:** Choose a mature component when reproducing
  keyboard navigation, focus, overlays, state, drag behavior or animation would
  carry meaningful complexity. Assess compatible framework and versions,
  styling and theming, client/server rendering when applicable, keyboard/input
  support, bundles, ongoing ownership and upgrade risk. Prefer the smallest
  coherent import or adaptation that fits the existing system.

When considering an external component, examine its official example or an
equivalent verified source and assess the relevant behavior before integrating
it. A local or native component with sufficient evidence can proceed using
its existing tests and project context. A team can combine
the open-source behavior of a dialog or menu with its own tokens and layout.
For example, use a proven dialog implementation to manage focus and close
behavior, then style it for the product and test it with the project's actual
form. For a dense results table, start with readable row hierarchy and a
reachable filter bar. Add sticky columns or headers where they help comparison,
then check zoom, overflow and whether sticky regions obscure focused controls.

Use effects to communicate an action, change or spatial relationship. Preserve
content visibility when an animation is disabled, interrupted or reduced. Test
keyboard and pointer input, initial/disabled/loading/error states, realistic
text and data, supported sizes, and the result persistence when the pattern
changes saved data. Test the integrated page even when the upstream demo passes.

## Maintained component references

These pages were checked on 2026-11-30. Choose a reference relevant to the
problem and verify the version used by the target project.

| Need | Source and how to use it |
| --- | --- |
| A CSS-first grid, form, navigation or page composition | [Bootstrap examples](https://getbootstrap.com/docs/5.3/examples/) and [accessibility guidance](https://getbootstrap.com/docs/5.3/getting-started/accessibility/). Use the pattern or existing Bootstrap components with the necessary markup, behavior and contrast checks in the product. |
| A consistent prebuilt React component suite | [Material UI overview](https://mui.com/material-ui/getting-started/) and [Ant Design components](https://ant.design/components/overview/). Compare theme integration and specific components against the target project's needs. Check the terms for any separately licensed template or extension. |
| Responsive layout and state styles in an existing utility-CSS stack | [Tailwind CSS responsive design](https://tailwindcss.com/docs/responsive-design). Adopt the applicable responsive and container patterns with the project's breakpoints and tokens. |
| Custom-styled interactive behavior | [Radix Primitives accessibility](https://www.radix-ui.com/primitives/docs/overview/accessibility). Inspect the widget's focus and keyboard behavior, then supply product-specific labels, styling and tests. |
| Adapting a component's source into the app | [shadcn/ui introduction](https://ui.shadcn.com/docs). Inspect the exact component, related utilities, registry provenance, new dependencies and upgrade path. The app owns copied code and its integration. |
| Dense enterprise tables or form recovery | [IBM Carbon data table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) and [GOV.UK Design System patterns](https://design-system.service.gov.uk/patterns/). Use the relevant information structure and behavior, then fit the visual identity and interaction to the product. |
| Accessible transitions or coordinated motion | [MDN reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) and [Motion layout animation](https://motion.dev/docs/react-layout-animations). Consider a coordinated transition when expanding a selected card or reordering visible items. Verify both normal and reduced-motion experiences. |

Before importing code, assets or effects, verify the applicable license and
keep required notices for the exact files consumed. Check the source, version,
runtime costs, existing dependencies and ownership. Obtain any required
approval before downloading, executing a generator or installing new tooling.
Link the chosen source and record whether the design borrowed a pattern,
integrated a dependency or copied source. These references support selection
within the target project's requirements and available tooling.
