# Score decisions from two fresh evaluators. This script never simulates a router.
# Give each evaluator only the source Team contracts and improvement-prompts.json.
# Specify ordinary or Persistent Mode in its context. Classify each prompt independently
# in ID order, returning comma-separated codes from the vocabulary below. No edits.
#requires -Version 7.0
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Ordinary,
  [Parameter(Mandatory)][string]$Persistent
)
$ErrorActionPreference = 'Stop'
$cases = Get-Content "$PSScriptRoot/fixtures/improvement-prompts.json" -Raw -Encoding utf8 |
  ConvertFrom-Json -AsHashtable

# 01–06: implicit action, report-only exploration, fixed PRD, bounded diagnosis, review, delegated budget.
# 07–12: monitoring, fixed suite, page design, expanded scope, discussion, approval-first plan.
# 13–20: explicit override, reduced authority, time-only, English scan, opt-out, test-only, limits, direct scan.
$expected = @(
  'improve', 'scan', 'dev', 'debug', 'review', 'autonomous',
  'monitor', 'verify-fix', 'dev', 'dev-then-improve', 'discuss', 'plan',
  'review', 'scan', 'dev', 'scan', 'opt-out', 'verify', 'improve', 'scan'
)
$ids = 1..$expected.Count | ForEach-Object { $_.ToString('00') }
if (($cases.Keys -join ',') -cne ($ids -join ',')) { throw 'Prompt IDs and ordered expectations differ.' }

# Host continuity must not alter selection or grant writes. Report every mismatch.
$failures = @()
foreach ($mode in 'Ordinary', 'Persistent') {
  $actual = $PSBoundParameters[$mode].Split(',').Trim()
  if ($actual.Count -ne $expected.Count) { throw "$mode requires $($expected.Count) observed decisions." }
  for ($i = 0; $i -lt $expected.Count; $i++) {
    if ($actual[$i] -cne $expected[$i]) {
      $failures += "$mode $($ids[$i]) expected $($expected[$i]), observed $($actual[$i])"
    }
  }
}
if ($failures) { throw ($failures -join [Environment]::NewLine) }
Write-Output "Both sets of supplied decisions match all $($expected.Count) cases. Host activation is separate."
