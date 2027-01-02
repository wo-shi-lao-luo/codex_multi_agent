# Instruction-contract regression checks; these do not prove native model compliance.
#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$contract = Get-Content (Join-Path $root 'skills/team-core/references/task-coordination.md') -Raw
$operations = Get-Content (Join-Path $root 'skills/team-core/references/board-operations.md') -Raw
$panel = Get-Content (Join-Path $root 'skills/team-core/references/board-presentation.md') -Raw
function Require([bool]$Value, [string]$Message) { if (-not $Value) { throw $Message } }
# BA01: authorized execution has a default visibility checkpoint.
# BA05: human visibility must not depend on a second agent or inflate a small task.
# Expected: the previous multi-Agent-only activation policy fails this new requirement.
Require ($contract.Contains('single-Agent work')) 'BA05: single-Agent visibility default missing.'
foreach ($term in @('one task card','Direct serial work needs no legacy request',
    'actual milestones','Never invent progress','lead-inline')) {
  Require ($contract.Contains($term)) "BA06: missing proportional visibility boundary: $term"
}
# Expected: the old discretionary-only policy fails before production changes.
Require ($contract.Contains('## Default activation checkpoint')) 'BA01: default activation checkpoint missing.'
foreach ($entry in @('skills/team/SKILL.md','skills/team-dev/SKILL.md',
    'skills/team-core/references/execution-contract.md','skills/team-core/references/role-routing.md')) {
  # BA02: each dispatch entry reaches the same authority rather than defining another rule.
  # Expected: automatic and direct entry paths both retain the checkpoint link.
  $text = Get-Content (Join-Path $root $entry) -Raw
  Require ($text.Contains('task-coordination.md#development-observer')) "BA02: observer edge missing in $entry"
}
# BA03: exceptions and degradation are explicit; existing unsafe Boards cannot be replaced.
# Expected: lightweight work, opt-out and missing prerequisites do not silently bypass policy.
foreach ($term in @('Respect opt-out','standalone consultation','activation-pending',
    'Unknown ownership or conflicting scopes stop affected writes','Do not fabricate','existing Board')) {
  Require ($contract.Contains($term)) "BA03: missing activation boundary: $term"
}
# BA04: URL minting is separate from UI success; retries cannot steal focus.
# Expected: queued/link-only/unknown states and no-reopen protections remain authoritative.
foreach ($term in @('service-open','open_in_codex','queued','link-only','unknown',
    'Do not open the panel again','SSE','not-attempted')) {
  Require ($panel.Contains($term)) "BA04: missing presentation safeguard: $term"
}
# BA07: starts/resumes reach an executable entry, not only another policy paragraph.
foreach ($term in @('## Unified activation entry', 'activate-board.ps1',
    'runtime-doctor is not activation', 'record-open-result', 'caller-held')) {
  Require ($operations.Contains($term)) "BA07: executable/resume checkpoint missing: $term"
}
foreach ($term in @('SessionStart', 'UserPromptSubmit', 'review and trust')) {
  Require ($panel.Contains($term)) "BA07: missing hook boundary: $term"
}
foreach ($entry in @('skills/team/SKILL.md','skills/team-dev/SKILL.md','skills/team-plan/SKILL.md')) {
  $text = Get-Content (Join-Path $root $entry) -Raw
  Require ($text.Contains('task-coordination.md#development-observer')) "BA08: policy link missing: $entry"
}
# BA14: An opted-in observer must reach Desktop without a legacy claim or a second opening.
# BA15: A solo task in a project with unrelated old boards still needs the launch call.
# Expected: front-door routing names the call and the binding rule separates project and task history.
$teamEntry = Get-Content (Join-Path $root 'skills/team/SKILL.md') -Raw
Require ($teamEntry.Contains('ensure_view') -and $teamEntry.Contains('report_task')) 'BA15: direct launch and outcome reporting must be explicit'
Require ($contract.Contains('existing:false') -and $contract.Contains('existing:true')) 'BA15: explain the existing-task flag'
$observer = [regex]::Match($contract,
  '(?s)### Development observer\r?\n(?<body>.*?)(?=\r?\n### )').Groups['body'].Value
foreach ($term in @('team_observer','ensure_view','shouldOpen:true','open_in_codex',
    'placement:right','report_view','report_task','stop_observing','resume:true',
    'do not prove the user saw','v1 record-only','independently safe serial work')) {
  Require ($observer.Contains($term)) "BA14: observer boundary missing: $term"
}
Require (-not $observer.Contains('Never start, attach or open')) 'BA14: legacy prohibition leaked into observation.'
foreach ($term in @('## New-instruction synchronization checkpoint', 'new independent outcome',
    'same task ID', 'before dependent work', 'status-only question', 'verified read-back')) {
  Require ($contract.Contains($term)) "BA09: follow-up synchronization rule missing: $term"
}
$routing = Get-Content (Join-Path $root 'skills/team-core/references/role-routing.md') -Raw
foreach ($term in @('## Delegation necessity checkpoint', 'one serial workstream',
    'spawn or follow-up', 'safe freeze and handoff', 'independent gate')) {
  Require ($routing.Contains($term)) "BA10: serial delegation decision missing: $term"
}
# BA11: a sole independent checker is allowed, but its work cannot disappear into a Lead card.
# Expected: one canonical delegation section binds a check card to the actual executor and dispatch.
$delegation = [regex]::Match($contract,
  '(?s)### Delegated work visibility\r?\n(?<body>.*?)(?=\r?\n## |\r?\n### |\z)').Groups['body'].Value
foreach ($term in @('separate check task', 'before spawn or follow-up', 'actual host handle',
    'verified read-back', 'only active child', 'do not backdate')) {
  Require ($delegation.Contains($term)) "BA11: delegated execution visibility missing: $term"
}
# BA12: later delivery facts update related work without silently accepting unobserved behavior.
# Expected: closeout includes old cards, pending acceptance, safe ownership release and read-back.
$closeout = [regex]::Match($contract,
  '(?s)### Related-task closeout\r?\n(?<body>.*?)(?=\r?\n## |\r?\n### |\z)').Groups['body'].Value
foreach ($term in @('related task IDs', 'manual acceptance', 'owner and next trigger',
    'active assignments', 'reservations', 'cleanupPending', 'writes and processes', 'read-back')) {
  Require ($closeout.Contains($term)) "BA12: related-task closeout missing: $term"
}
# BA13: both routing and final handoff reach the canonical requirements, avoiding rival rules.
# Expected: independent-gate exceptions and task handoff cannot omit Board visibility/cleanup.
Require ($routing.Contains('task-coordination.md#delegated-work-visibility')) 'BA13: dispatch visibility route missing.'
$execution = Get-Content (Join-Path $root 'skills/team-core/references/execution-contract.md') -Raw
Require ($execution.Contains('task-coordination.md#related-task-closeout')) 'BA13: handoff closeout route missing.'
# BA16: a single large request can require concurrent delivery. The rule must be reachable
# before scope acquisition, leave serial work direct, and connect to the real dispatch commands.
foreach ($entry in @('skills/team/SKILL.md','skills/team-dev/SKILL.md')) {
  $contents = Get-Content (Join-Path $root $entry) -Raw
  Require ($contents.Contains('orchestration.md#split-decision')) "BA16: split decision missing at $entry"
}
Require (-not $routing.Contains('Keep one production writer by default')) 'BA16: routing still serializes a whole project'
Require (-not $contract.Contains('usual one-production-writer default')) 'BA16: conflicting project-wide default'
$flow = Get-Content (Join-Path $root 'skills/team-core/references/orchestration.md') -Raw
foreach ($term in @('## Split decision', 'one request', 'delegate ready packages to named subagents',
    'frozen-submission', 'accepted-result', 'original implementer', 'retester', 'unknown outcomes',
    'orchestration-cli.md#schedule-and-dispatch')) {
  Require ($flow.Contains($term)) "BA16: orchestration boundary missing: $term"
}
$commands = Get-Content (Join-Path $root 'skills/team-core/references/orchestration-cli.md') -Raw
foreach ($term in @('schedule','dispatch-next','expectedRevision','record-dispatch',
    'workspace-preflight','workspace-retire','Only the Lead calls the host')) {
  Require ($commands.Contains($term)) "BA16: Lead command contract missing: $term"
}
# BA17: common paths can route without loading either operator handbook. Legacy launch
# must be scoped to the Lead and alternatives must be reachable from both documents.
foreach ($term in @('board-operations.md#unified-activation-entry','board-presentation.md',
    'orchestration-cli.md#schedule-and-dispatch','Lead-only','Serial work grows')) {
  Require ($contract.Contains($term)) "BA17: coordination routing missing: $term"
}
Require ($operations.Contains('orchestration-cli.md#schedule-and-dispatch')) 'BA17: legacy dead end'
# Retaining a single-task recovery route must not redirect new goals into that path.
foreach ($guide in @($operations, $contract)) {
  Require ($guide.Contains('orchestration-cli.md#coordinated-execution')) 'BA17: new goal dead end'
}
foreach ($step in @('start','status','next','bind','result','arm','disarm')) {
  Require ($commands.Contains("orchestrate-$step")) "BA17: missing goal operation $step"
}
Require (-not ($contract -match '(?m)^#+ (Service execution and recovery|Target-session panel verification|Task synchronization CLI)')) 'BA17: operator manual leaked back into core'
# BA18: delegation and investigation must not reintroduce full-book reads.
foreach ($workflow in @('team-dev','team-plan','team-review','team-debug','team-improve')) {
  $entryText = Get-Content (Join-Path $root "skills/$workflow/SKILL.md") -Raw
  Require (-not ($entryText -match '(?i)(role-routing|execution-contract|task-coordination)\.md\) in full')) "BA18: full management read at $workflow"
}
Write-Output 'Board activation instruction-contract checks passed; native automatic routing remains a separate acceptance.'
