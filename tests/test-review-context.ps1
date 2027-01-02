$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
function Assert-Contains {
  param([string]$Path, [string]$Text, [string]$Message)
  $content = Get-Content -LiteralPath (Join-Path $root $Path) -Raw
  if (-not $content.Contains($Text)) { throw "ASSERTION_FAILED: $Message ($Path)" }
}

# These are source-contract checks only; they do not establish model compliance.
$profiles = @(
  'agents/team-ai-engineer.toml',
  'agents/team-ai-tester.toml',
  'agents/team-backend-engineer.toml',
  'agents/team-fullstack-engineer.toml',
  'agents/team-database-specialist.toml',
  'agents/team-frontend-engineer.toml',
  'agents/team-tester.toml'
)
# Scenario: a specialist starts in an unrelated target repository.
# Expected: its designated reference comes from the Lead and missing context is escalated.
foreach ($profile in $profiles) {
  $content = Get-Content -LiteralPath (Join-Path $root $profile) -Raw
  if (-not ($content.Contains('Lead-supplied resolved team-core code-readability reference') -or $content.Contains('Lead-supplied resolved team-core AI evaluation reference'))) { throw "ASSERTION_FAILED: Profile must use Lead-resolved reference ($profile)" }
  Assert-Contains $profile 'ask the Lead for its resolved installed/source location' 'Profile must route missing reference to Lead'
  Assert-Contains $profile 'do not guess a target-repository-relative path' 'Profile must prohibit guessed repo-relative reference'
}

# Scenario: the reviewed diff is ordinary prose rather than executable harness instructions.
# Expected: test guidance is conditional while material harness behavior keeps its gates.
Assert-Contains 'skills/team-review/SKILL.md' 'Read the [TDD protocol](../team-core/references/tdd-protocol.md) sections only when changed behavior or test evidence is in scope' 'TDD reading must be conditional'
Assert-Contains 'skills/team-review/SKILL.md' 'For prose-only documentation changes, review factual meaning and links' 'Review must distinguish prose-only documentation'
Assert-Contains 'skills/team-review/SKILL.md' 'executable Skill, workflow, or configuration instructions' 'Executable harness documentation must retain behavior review'
Assert-Contains 'skills/code-review/SKILL.md' 'For prose-only documentation, review factual meaning and links' 'Code review must distinguish prose-only documentation'
Assert-Contains 'skills/code-review/SKILL.md' 'treat changes to executable Skill/workflow/configuration instructions as harness behavior' 'Harness instruction changes must receive behavior review'

# Scenario: internal development and external PR review must discover the same maintained method.
# Expected: executable Markdown routes resolve to the packaged guide, not merely its name.
foreach ($entry in @('code-review', 'team-review', 'team-dev')) {
  Assert-Contains "skills/$entry/SKILL.md" '](../team-core/references/code-review-method.md)' 'Shared review method must be reachable'
}
Assert-Contains 'skills/team-core/SKILL.md' '](references/code-review-method.md)' 'Core must expose the review method'
Assert-Contains 'agents/team-reviewer.toml' 'Lead-supplied resolved team-core code-review method' 'Reviewer must receive cross-repository context'
$methodPath = Join-Path $root 'skills/team-core/references/code-review-method.md'
if (-not (Test-Path -LiteralPath $methodPath -PathType Leaf)) { throw 'ASSERTION_FAILED: Missing packaged code-review method' }

# Scenario: evidence certainty, impact, and action are different decisions in both review modes.
# Expected: a material unknown stays pending; a confirmed defect is not optional; reviewer remains read-only.
foreach ($section in @('## Shared evidence procedure', '## Disposition and human decisions',
  '## Structure, reuse and repository lifecycle', '## Internal development review',
  '## External PR assistance', '## Review quality evaluation')) {
  Assert-Contains 'skills/team-core/references/code-review-method.md' $section 'Method must cover the approved review surfaces'
}
foreach ($invariant in @('must-fix', 'human-decision', 'optional', 'unproven',
  'requiredChecks', 'checkResults', 'base/head', 'hidden tests', 'false positives', 'token')) {
  Assert-Contains 'skills/team-core/references/code-review-method.md' $invariant 'Review method must preserve evidence and evaluation boundaries'
}
Assert-Contains 'skills/team-core/references/execution-templates.md' 'Disposition and human decision' 'Handoff must retain actionable decisions'

# Scenario: design, implementation, testing and review use the same packaged UI method.
# Expected: each real entrypoint reaches the authoritative UI contract and its guide.
# This is context-routing evidence, not a test of model judgment or user experience.
foreach ($entry in @('frontend-design', 'frontend-engineering', 'testing-engineering', 'code-review')) {
  Assert-Contains "skills/$entry/SKILL.md" '](../team-core/references/ui-quality.md)' 'UI contract must be reachable from its consumers'
}
Assert-Contains 'skills/team-core/references/ui-quality.md' '](../../ux-design/SKILL.md)' 'UI contract must expose the shared design and diagnosis method'
$uiMethodPath = Join-Path $root 'skills/ux-design/SKILL.md'
if (-not (Test-Path -LiteralPath $uiMethodPath -PathType Leaf)) { throw 'ASSERTION_FAILED: Missing packaged UI design and diagnosis method' }

# Scenario: a narrow toolbar and a wide panel both pass, but the narrow panel was never inspected.
# Expected: planning and readiness point to one rule that rejects combining disjoint observations.
$uiQuality = 'skills/team-core/references/ui-quality.md'
$coverageAnchor = 'ui-quality.md#rendered-coverage'
foreach ($path in 'skills/team-task-docs/assets/test-plan.md', 'skills/team-core/references/test-acceptance-contract.md') {
  Assert-Contains $path $coverageAnchor 'Planning and readiness must reach the same rendered coverage rule'
}
Assert-Contains $uiQuality '## Rendered coverage' 'The shared coverage link must resolve'
Assert-Contains $uiQuality 'ui-coverage.md' 'The rendered inspection method must be reachable'
$coverageGuide = 'skills/team-core/references/ui-coverage.md'
Assert-Contains $coverageGuide 'narrow' 'Keep the mixed-viewport counterexample'
Assert-Contains $coverageGuide 'not verified' 'Missing combinations must remain unverified'

# Scenario: a screenshot changes while all visible content and controls still work.
# Expected: the shared method distinguishes a review signal from a confirmed blocker.
Assert-Contains $coverageGuide 'pixel difference' 'Image comparison alone cannot establish a defect'
Assert-Contains $coverageGuide 'issues remain' 'Keep confirmed defects distinct from missing evidence'

# Scenario: a small toolbar addition pushes the first useful action out of reach.
# Expected: design, implementation and review all reach the same incremental check.
$incremental = 'ui-quality.md#incremental-ui-changes'
foreach ($entry in 'frontend-design', 'frontend-engineering', 'code-review') {
  Assert-Contains "skills/$entry/SKILL.md" $incremental 'Small UI changes must reach the shared comparison'
}
Assert-Contains $uiQuality '## Incremental UI changes' 'The incremental check must resolve'
foreach ($route in @(
  @{ guide='../../ux-design/references/information-architecture'; section='Placing an addition' },
  @{ guide='ui-coverage'; section='Compare the user journey' }
)) {
  $anchor = $route.section.ToLowerInvariant().Replace(' ', '-')
  Assert-Contains $uiQuality "]($($route.guide).md#$anchor)" 'The incremental check must reach both guides'
  Assert-Contains "skills/team-core/references/$($route.guide).md" "## $($route.section)" 'The linked UI guidance must exist'
}

# Scenario: the selected document set is prepared, reviewed, or adopted at a later
# execution checkpoint. Each entry must reach the corresponding packaged procedure.
foreach ($route in @(
  @{ path='skills/team-plan/SKILL.md'; anchor='draft-and-review' },
  @{ path='skills/team-review/SKILL.md'; anchor='backcheck-the-document-set' },
  @{ path='skills/team-dev/SKILL.md'; anchor='receive-the-document-set' }
)) {
  $link = "](../team-task-docs/SKILL.md#$($route.anchor))"
  Assert-Contains $route.path $link 'Task-document procedure must be reachable from the workflow'
}
Assert-Contains 'skills/team-task-docs/SKILL.md' '](#backcheck-the-document-set)' 'Drafting must invoke the shared backcheck'
Assert-Contains 'skills/team-task-docs/SKILL.md' '## Backcheck the document set' 'The backcheck anchor must resolve'
Assert-Contains 'skills/team-task-docs/SKILL.md' '## Receive the document set' 'The receiver anchor must resolve'

# UI review, QA and product design must reach the same task-level guidance.
& (Join-Path $PSScriptRoot 'test-ux-design.ps1')

Write-Host 'PASS: review context source contracts (model behavior not tested)'
