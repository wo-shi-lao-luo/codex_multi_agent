---
name: frontend-design
description: Design and assess the visual presentation of user interfaces. Use for composition, hierarchy, typography, color, responsive layout, component presentation and rendered critique. Pair with ux-design for material interaction decisions and frontend-engineering for implementation.
---

# Frontend design

Apply the shared [execution contract](../team-core/references/execution-contract.md) and [UI delivery contract](../team-core/references/ui-quality.md), including its conditional Designer triggers and page ownership. This Skill supports concrete design proposals as well as interface implementation. During implementation, pair it with [frontend-engineering](../frontend-engineering/SKILL.md) and preserve its architecture, comment and test requirements; design-only consultation does not require production edits.

## When to activate

Use for a design proposal, an assigned visual assessment or implementation that changes the rendered layout, hierarchy or style. For small changes, reuse the current baseline and inspect the affected result. Select the owner under the UI delivery contract.

## Choose the design scope

Use the user's goal and the existing product to choose the work. "Clean", "bold" or "simple" describe an outcome. They do not authorize removing features or replacing the design.

- **New page or redesign.** Extend the established product language or follow the chosen replacement direction. When a composition decision is open, compare meaningful differences in emphasis, grouping and layout with the same representative content. Record the selected direction and trade-off. When refining a rejected direction, address the specific visual problem and preserve product and brand requirements.
- **Local refinement or simplification.** Work in the accepted structure. Look for competing emphasis, redundant framing and presentation that separates related content. If the proposal changes actions, information placement or state, apply [UX design](../ux-design/SKILL.md).
- **Critique, brief or preview.** Deliver only the requested assessment, direction or isolated preview. Reuse accepted decisions across handoffs. Keep previews within the assigned files. Get separate authorization before changing production code, installing tools, uploading project material or creating lasting design records.

## Establish a lightweight baseline

Read the UI brief and inspect available existing pages, components and style definitions before designing. Identify the audience, primary task, content priorities and supported screens. Preserve explicit user choices and established brand language. References guide relevant qualities, not wholesale copying of content or assets.

Use the accepted journey and content priorities to establish what should draw
attention, which items should read together and how the layout responds. Resolve
material interaction and recovery decisions using [UX design](../ux-design/SKILL.md#when-to-activate).
Capture the result in the existing UI brief.

Choose visual emphasis that suits the work. A service page might lead with a concrete outcome and supporting proof. A reading view needs comfortable measure and easy scanning. An editor needs room for the content and a clear visual relationship between the selected object and its controls.

Without an established system, describe a concise baseline for the brief: type hierarchy, spacing rhythm, content width/grid, density, neutral and accent colors, status colors, borders/radii and component states. Implement reusable tokens/components only when implementation is assigned. Prefer familiar, clear interaction patterns and a restrained, coherent appearance. Choose density for the task: an operations table is not a marketing hero. Do not impose gradients, giant headlines, identical cards or decorative animation on every brief.

Prefer suitable existing libraries and assets. For third-party code/assets, apply [reuse and third-party guidance](../team-core/references/reuse-and-third-party.md); introducing a dependency, changing the design system or fetching paid/licensed assets still requires the relevant authority. Use available fonts/icons consistently with fallbacks; do not make basic readability depend on remote fonts. This baseline fits the existing work contract/project conventions; no mandatory lengthy proposal or per-page design document.

## Implement the complete page

- For [incremental UI changes](../team-core/references/ui-quality.md#incremental-ui-changes), check existing entry points and justify what should remain visible before adding another control.
- Establish reading order and one clear primary action per context; visually distinguish secondary/destructive actions. Group related controls and place labels/errors near their fields.
- Use deliberate alignment, a consistent spacing scale and a readable type hierarchy. Keep line lengths and contrast usable; avoid treating every heading, button and panel as equally prominent.
- Use task-appropriate page width and density. Adapt navigation, tables and forms to narrow screens; use intentional scrolling where necessary instead of shrinking text or clipping controls.
- Give loading, empty, error, success, disabled and focus states clear presentation. Provide text and visible focus cues as applicable. Keep recovery guidance legible near the relevant content or action.
- Use domain-relevant content and representative data lengths. Label demo data honestly; do not invent customer endorsements, metrics or production claims to decorate the page. A polished empty state is better than filler.
- Keep icons, controls and copy consistent across the flow. Motion should clarify state changes, respect reduced-motion preferences and never be required to understand the interface.

For an assigned design-only proposal, make the brief concrete enough for an engineer to implement; use a separate prototype only when it adds useful clarity and is within assigned file ownership. For implementation, start a new UI with one representative page/core flow, inspect it, then reuse its baseline. The frontend engineer owns the integrated production experience while keeping implementation modular and respecting file ownership. Routine polish in scope is part of delivery, not an optional future stage; request scope adjustment for shared files when needed.

## Inspect and refine

First inspect the entire rendered view without relying on the intended click path. What draws attention first, what can the user do next, and what suggests the wrong action? Compare with the brief and the surrounding product. Check whether repeated framing, oversized controls or decoration drown out the content. If the hierarchy fails, change grouping or layout before tuning type, contrast, spacing or motion. For a refinement, compare the affected view before and after with the same content. Report concrete observations and their task impact separately from taste.

Follow the UI delivery contract's rendered-page checks for implementation. The engineer remains responsible for required rendered verification. When assigned, Designer may provide a bounded visual check against the selected design at handoff; this is a design comparison, not another functional test or user-acceptance gate. Inspect the assembled page and core interactions at declared viewports with realistic content and relevant states. Fix specific problems and re-inspect; passing component tests or taking an unexamined screenshot is insufficient. Keep functional evidence and visual status separate. If browser inspection is unavailable, report `not verified` without blocking unrelated safe implementation or claiming visual readiness.

Use [usability evaluation](../ux-design/references/usability-evaluation.md) to investigate discovered task obstacles or an assigned usability question. Record the visible observation and the task consequence separately.

## Return paths

- Missing consequential brand/scope decision → ask the Lead/user for that decision; do not gate routine stylistic choices.
- Necessary shared layout or style outside ownership → request a bounded adjustment before editing it.
- Rendered defect → fix within scope and inspect the affected result again.
- Missing runtime/browser access → record the unavailable visual check and required next step.

## Output contract

For design-only work, return the recommendation, relevant baseline/resources, optional prototype path, assumptions and unresolved decisions. For implementation work, return pages/flows, baseline/resource references, changed files, functional results, visual status and actual route/viewport/state evidence, fixes and remaining gaps. Use observations in the existing handoff as evidence.
