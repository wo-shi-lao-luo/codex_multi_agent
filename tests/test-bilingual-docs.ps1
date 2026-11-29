# Exercise repository-only bilingual validation at its real command boundary.
# Every fixture lives in one owned temporary root; no installed payload is changed.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'helpers/platform.ps1')
$root = Split-Path -Parent $PSScriptRoot
$validator = Join-Path $root 'scripts/validate-docs.ps1'
$temporaryParent = (Get-TestTemporaryParent)
$testRoot = Join-Path $temporaryParent ('codex-multi-agent-bilingual-test-' + [guid]::NewGuid().ToString('N'))
$shell = (Get-TestPowerShell)

function Assert-Condition {
  # Fail the suite when an observable validation or cleanup expectation is false.
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) { throw $Message }
}
function Invoke-Validation {
  # Run the public CLI in a separate process, returning its real exit status.
  param([string]$Project, [string]$ReleaseBaseRef, [string]$BetaPrHead)
  $arguments = @('-NoProfile', '-File', $validator, '-ProjectRoot', $Project)
  if ($ReleaseBaseRef) { $arguments += @('-ReleaseBaseRef', $ReleaseBaseRef) }
  if ($BetaPrHead) { $arguments += @('-BetaPromotionPrHead', $BetaPrHead) }
  $output = & $shell @arguments 2>&1
  return [pscustomobject]@{ Passed = ($LASTEXITCODE -eq 0); Output = ($output -join "`n") }
}
function Reset-Fixture {
  # Restore two equivalent releases, optionally preceded by pending change items.
  param([switch]$IncludeUnreleased)
  Set-Content -LiteralPath (Join-Path $testRoot 'VERSION') -Value '0.9.3'
  $readme = @'
# Kit

[中文](README.zh-CN.md)

Current release: `0.9.3`.

| Role | Model | Reasoning effort |
| --- | --- | --- |
| Architect | `gpt-6.1-sol` | xhigh |
| Tester | `gpt-6.1-sol` | medium |

```powershell
.\scripts\install-user.ps1 -WhatIf
```

See [guide](docs/guide.md) and [history](CHANGELOG.md).
'@
  $chinese = $readme.Replace('[中文](README.zh-CN.md)', '[English](README.md)').Replace('Current release:', '当前版本:').Replace('See [guide]', '参阅 [指南]').Replace('[history](CHANGELOG.md)', '[历史](CHANGELOG.zh-CN.md)').Replace('| Role | Model | Reasoning effort |', '| 角色 | 模型 | 推理强度 |').Replace('| Architect |', '| 架构师 |').Replace('| Tester |', '| 测试员 |')
  $changes = @'
# Changelog

[中文](CHANGELOG.zh-CN.md)

## [0.9.3] - 2026-10-02
- Added `scripts/validate-docs.ps1`.
- Keep `[manual pending]` honest.

## [0.9.2] - 2026-09-30
- Earlier release.
'@
  $changesChinese = $changes.Replace('[中文](CHANGELOG.zh-CN.md)', '[English](CHANGELOG.md)').Replace('Added ', '新增 ').Replace('Keep ', '保持 ').Replace('honest.', '真实。').Replace('Earlier release.', '之前的版本。')
  if ($IncludeUnreleased) {
    $pending = "## [Unreleased]`n`n### Added`n`n- Pending documentation update.`n`n"
    $changes = $changes.Replace('## [0.9.3]', $pending + '## [0.9.3]')
    $changesChinese = $changesChinese.Replace('## [0.9.3]', $pending.Replace('### Added', '### 新增').Replace('Pending documentation update.', '待发布的文档更新。') + '## [0.9.3]')
  }
  foreach ($pair in @(@('README.md', $readme), @('README.zh-CN.md', $chinese), @('CHANGELOG.md', $changes), @('CHANGELOG.zh-CN.md', $changesChinese))) {
    Set-Content -LiteralPath (Join-Path $testRoot $pair[0]) -Value $pair[1] -Encoding utf8
  }
}
function Assert-RejectedMutation {
  # Apply one clearly identified drift and require nonzero exit at the CLI boundary.
  param([string]$Name, [string]$File, [string]$Before, [string]$After, [switch]$IncludeUnreleased)
  Reset-Fixture -IncludeUnreleased:$IncludeUnreleased
  $path = Join-Path $testRoot $File
  $text = Get-Content -LiteralPath $path -Raw
  Assert-Condition ($text.Contains($Before)) "Mutation fixture anchor missing: $Name"
  Set-Content -LiteralPath $path -Value ($text.Replace($Before, $After)) -Encoding utf8
  Assert-Condition (-not (Invoke-Validation $testRoot).Passed) "Validator accepted $Name."
  Write-Host "Rejected: $Name"
}
try {
  # Scenario: the required validator is unavailable before implementation.
  # Expected: an explicit failing Red rather than a false pass from an unexecuted command.
  Assert-Condition (Test-Path -LiteralPath $validator -PathType Leaf) 'Bilingual validator entrypoint does not exist.'
  New-Item -ItemType Directory -Path (Join-Path $testRoot 'docs') -Force | Out-Null
  Set-Content -LiteralPath (Join-Path $testRoot 'docs/guide.md') -Value '# Guide'
  New-Item -ItemType Directory -Path (Join-Path $testRoot 'scripts') -Force | Out-Null
  Set-Content -LiteralPath (Join-Path $testRoot 'scripts/install-user.ps1') -Value '# Fixture command only; never executed.'
  Reset-Fixture
  # Scenario: prose/header translations differ but all technical facts match.
  # Expected: accept idiomatic translated prose and translated model-role labels.
  $baseline = Invoke-Validation $testRoot
  Assert-Condition $baseline.Passed "Equivalent bilingual fixture rejected: $($baseline.Output)"
  # Scenario: both changelogs have an optional pending section before real releases.
  # Expected: accept translated categories/items without changing authoritative VERSION.
  Reset-Fixture -IncludeUnreleased
  $pendingBaseline = Invoke-Validation $testRoot
  Assert-Condition $pendingBaseline.Passed "Equivalent Unreleased fixture rejected: $($pendingBaseline.Output)"
  # The same pending candidate must fail against a tracked release base.
  & git -C $testRoot init -q --template= --initial-branch=master
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot initialize the isolated master version fixture.'
  & git -C $testRoot add -- VERSION
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot stage the base version fixture.'
  $hooksPath = Join-Path $testRoot 'empty-hooks'
  New-Item -ItemType Directory -Path $hooksPath | Out-Null
  & git -C $testRoot -c "core.hooksPath=$hooksPath" -c user.name=Fixture -c user.email=fixture@example.test -c commit.gpgsign=false commit -q -m 'Master version fixture'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot commit the base version fixture.'
  $masterBase = & git -C $testRoot rev-parse HEAD
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot resolve the master version fixture.'
  $stamp = Join-Path $testRoot 'skills/team-core/runtime/kit-version.txt'
  New-Item -ItemType Directory -Path (Split-Path -Parent $stamp) -Force | Out-Null
  Set-Content -LiteralPath $stamp -Value '0.9.3'
  $old = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $old.Passed -and $old.Output -match 'VERSION 0\.9\.3 must be newer' -and $old.Output -match 'still has changes under Unreleased') "Release check accepted incomplete version preparation: $($old.Output)"
  # Version comparison is numeric and the real synchronizer prepares all four public documents and the stamp.
  Set-Content -LiteralPath (Join-Path $testRoot 'VERSION') -Value '0.10.0'
  & $shell -NoProfile -File (Join-Path $root 'scripts/sync-kit-version.ps1') -ProjectRoot $testRoot -ReleaseDate '2026-10-03'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Could not prepare the newer master fixture.'
  $new = Invoke-Validation $testRoot $masterBase
  Assert-Condition $new.Passed "Synchronized newer candidate rejected: $($new.Output)"
  # The candidate can advance one release branch while matching the other branch's version.
  & git -C $testRoot switch -q -c Beta
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot create the isolated Beta version fixture.'
  & git -C $testRoot -c "core.hooksPath=$hooksPath" -c user.name=Fixture -c user.email=fixture@example.test -c commit.gpgsign=false commit -q -m 'Beta version fixture' -- VERSION
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot commit the Beta version fixture.'
  $sameBeta = Invoke-Validation $testRoot 'Beta'
  Assert-Condition (-not $sameBeta.Passed -and $sameBeta.Output -match 'target branch VERSION 0\.10\.0') 'The candidate should be rejected for Beta using its own version.'
  # Promotion pins the tested payload and the reviewed master base, even before the Beta PR merges.
  $recordPath = Join-Path $testRoot '.github/release-promotion.json'
  $payload = Join-Path $testRoot 'promotion-payload.ps1'
  New-Item -ItemType Directory -Path (Split-Path -Parent $recordPath) | Out-Null
  Set-Content -LiteralPath $payload -Value '# Reviewed Beta payload'
  & git -C $testRoot add -- .
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot stage the Beta promotion source.'
  & git -C $testRoot -c "core.hooksPath=$hooksPath" -c user.name=Fixture -c user.email=fixture@example.test -c commit.gpgsign=false commit -q -m 'Reviewed Beta payload'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot commit the Beta promotion source.'
  $betaSource = & git -C $testRoot rev-parse HEAD
  @{ betaCommit = $betaSource; masterBase = $masterBase; betaPr = 1 } |
    ConvertTo-Json | Set-Content -LiteralPath $recordPath
  & git -C $testRoot add -- '.github/release-promotion.json'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot stage the promotion record.'
  $unverified = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $unverified.Passed -and $unverified.Output -match 'verified Beta pull request head') 'An unverified Beta source passed.'
  $promoted = Invoke-Validation $testRoot $masterBase $betaSource
  Assert-Condition $promoted.Passed "Verified in-flight Beta source was rejected: $($promoted.Output)"
  & git -C $testRoot update-ref refs/remotes/origin/Beta $betaSource
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot set the published Beta fixture.'
  $published = Invoke-Validation $testRoot $masterBase
  Assert-Condition $published.Passed "Published Beta source was rejected: $($published.Output)"
  # A squash may change commit identity. Only a landed tree identical to the tested tree is eligible.
  . (Join-Path $root 'scripts/release-promotion.ps1')
  $testedTree = & git -C $testRoot rev-parse "$($betaSource)^{tree}"
  $landed = & git -C $testRoot -c user.name=Fixture -c user.email=fixture@example.test -c commit.gpgsign=false commit-tree $testedTree -p $masterBase -m 'Squashed Beta promotion'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot create the squash fixture.'
  & git -C $testRoot update-ref refs/remotes/origin/Beta $landed
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot set the landed Beta fixture.'
  Assert-LandedBetaTree -Root $testRoot -BetaCommit $betaSource -LandedCommit $landed
  $unlandedSource = $null
  try { Assert-LandedBetaTree -Root $testRoot -BetaCommit $betaSource -LandedCommit $betaSource }
  catch { $unlandedSource = $_.Exception.Message }
  Assert-Condition ($unlandedSource -match 'not on Beta') 'Equivalent content outside Beta passed the release check.'
  $divergedSource = $null
  try { Assert-LandedBetaTree -Root $testRoot -BetaCommit $betaSource -LandedCommit $masterBase }
  catch { $divergedSource = $_.Exception.Message }
  Assert-Condition ($divergedSource -match 'differs from the tested snapshot') 'A different landed tree passed the release check.'
  & git -C $testRoot update-ref refs/remotes/origin/Beta $betaSource
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot restore the direct Beta fixture.'
  Add-Content -LiteralPath $payload -Value '# An unreviewed payload change'
  $drift = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $drift.Passed -and $drift.Output -match 'differs from the pinned Beta source') 'Unverified payload drift passed.'
  & git -C $testRoot restore -- promotion-payload.ps1
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot restore the Beta payload fixture.'
  $baseTree = & git -C $testRoot rev-parse "${masterBase}^{tree}"
  $movedMaster = & git -C $testRoot -c user.name=Fixture -c user.email=fixture@example.test -c commit.gpgsign=false commit-tree $baseTree -p $masterBase -m 'Master advanced'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot make an advanced master fixture.'
  $stale = Invoke-Validation $testRoot $movedMaster
  Assert-Condition (-not $stale.Passed -and $stale.Output -match 'master base moved') 'A stale master base passed.'
  $oldRecord = Get-Content -LiteralPath $recordPath -Raw | ConvertFrom-Json
  $oldRecord.betaCommit = $masterBase
  $oldRecord | ConvertTo-Json | Set-Content -LiteralPath $recordPath
  $mismatch = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $mismatch.Passed -and $mismatch.Output -match 'candidate VERSION') 'A mismatched Beta version passed.'
  & git -C $testRoot rm -q -f -- '.github/release-promotion.json'
  Assert-Condition ($LASTEXITCODE -eq 0) 'Cannot remove the promotion fixture.'
  $missingBase = Invoke-Validation $testRoot 'missing-release-fixture'
  Assert-Condition (-not $missingBase.Passed -and $missingBase.Output -match 'Cannot resolve the target release commit') 'Missing release base did not fail closed.'
  Set-Content -LiteralPath $stamp -Value '0.9.3'
  $staleStamp = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $staleStamp.Passed -and $staleStamp.Output -match 'Packaged Kit version must match VERSION') 'Release check accepted a stale packaged version.'
  Set-Content -LiteralPath $stamp -Value '0.10.0'
  foreach ($file in 'CHANGELOG.md', 'CHANGELOG.zh-CN.md') {
    $path = Join-Path $testRoot $file
    $text = Get-Content -LiteralPath $path -Raw
    Set-Content -LiteralPath $path -Value $text.Replace('## [0.10.0]', "## [Unreleased]$([char]0x00a0)`n- Pending item.`n`n## [0.10.0]")
  }
  Assert-Condition (Invoke-Validation $testRoot).Passed 'A valid pending heading must remain usable in ordinary validation.'
  $pendingRelease = Invoke-Validation $testRoot $masterBase
  Assert-Condition (-not $pendingRelease.Passed -and $pendingRelease.Output -match 'still has changes under Unreleased') 'Release check accepted a pending heading with trailing whitespace.'
  # Scenario: the rebased preview branches independently published 0.10.1.
  # Expected: retain exactly the two historical dates; reject other collisions.
  foreach ($case in @('historical pair','same date','different date','third entry','ordinary duplicate')) {
    Reset-Fixture
    $history="`n## [0.10.1] - 2026-10-10`n- Historical portability preview.`n`n## [0.10.1] - 2026-10-04`n- Historical upstream preview.`n"
    switch ($case) {
      'same date' { $history=$history.Replace('2026-10-04','2026-10-10') }
      'different date' { $history=$history.Replace('2026-10-04','2026-10-05') }
      'third entry' { $history+="`n## [0.10.1] - 2026-10-12`n- Duplicate preview.`n" }
      'ordinary duplicate' { $history=$history.Replace('[0.10.1]','[0.9.1]') }
    }
    foreach ($file in @('CHANGELOG.md','CHANGELOG.zh-CN.md')) {
      Add-Content -LiteralPath (Join-Path $testRoot $file) -Value $history
    }
    $result=Invoke-Validation $testRoot
    Assert-Condition ($result.Passed -eq ($case -eq 'historical pair')) "Wrong historical-release validation: $case. $($result.Output)"
  }
  Reset-Fixture
  # Scenario: translated prose has extra blank lines outside executable code.
  # Expected: harmless layout differences pass rather than requiring line-for-line translation.
  $layoutPath = Join-Path $testRoot 'README.zh-CN.md'
  $layoutText = Get-Content -LiteralPath $layoutPath -Raw
  Set-Content -LiteralPath $layoutPath -Value ("`n" + $layoutText.Replace('参阅 [指南]', "`n参阅 [指南]")) -Encoding utf8
  Assert-Condition (Invoke-Validation $testRoot).Passed 'Accepted prose whitespace should not require exact translation layout.'
  # Scenario: any required member is missing, or is an empty malformed document.
  # Expected: reject each absent/empty pair member independently.
  foreach ($file in @('README.md', 'README.zh-CN.md', 'CHANGELOG.md', 'CHANGELOG.zh-CN.md', 'VERSION')) {
    Reset-Fixture
    Remove-Item -LiteralPath (Join-Path $testRoot $file)
    Assert-Condition (-not (Invoke-Validation $testRoot).Passed) "Accepted missing $file."
    Reset-Fixture
    Set-Content -LiteralPath (Join-Path $testRoot $file) -Value ''
    Assert-Condition (-not (Invoke-Validation $testRoot).Passed) "Accepted empty $file."
  }
  # Scenario: independent technical drifts in commands, flags, literals, version, model or effort.
  # Expected: reject every row; changing prose alone is not one of these failures.
  foreach ($case in @(
    @('command drift', 'README.zh-CN.md', 'install-user.ps1', 'update-user.ps1'),
    @('flag drift', 'README.zh-CN.md', '-WhatIf', '-Force'),
    @('inline literal drift', 'README.zh-CN.md', 'gpt-6.1-sol', 'gpt-6-luna'),
    @('effort drift', 'README.zh-CN.md', '| medium |', '| high |'),
    @('README version drift', 'README.zh-CN.md', '`0.9.3`', '`0.9.2`'),
    @('old current release with correct historical mention', 'README.zh-CN.md', '当前版本: `0.9.3`.', "当前版本: ``0.9.2``.`n历史记录 ``0.9.3``。"),
    @('link target drift', 'README.zh-CN.md', 'docs/guide.md', 'docs/other.md'),
    @('missing language navigation', 'README.zh-CN.md', '[English](README.md)', 'English'),
    @('changelog navigation', 'CHANGELOG.zh-CN.md', '[English](CHANGELOG.md)', 'English'),
    @('release date drift', 'CHANGELOG.zh-CN.md', '2026-09-30', '2026-09-29'),
    @('release version drift', 'CHANGELOG.zh-CN.md', '[0.9.2]', '[0.9.1]'),
    @('release item omission', 'CHANGELOG.zh-CN.md', '- 之前的版本。', ''),
    @('changelog technical drift', 'CHANGELOG.zh-CN.md', '`scripts/validate-docs.ps1`', '`scripts/validate.ps1`'),
    @('malformed code fence', 'README.zh-CN.md', '```powershell', '``powershell')
  )) { Assert-RejectedMutation $case[0] $case[1] $case[2] $case[3] }
  # Scenario: only one pending section loses its heading, category or change item.
  # Expected: reject each structural drift just like published release drift.
  foreach ($case in @(
    @('missing Unreleased counterpart', "## [Unreleased]`n`n### 新增`n`n- 待发布的文档更新。`n`n", ''),
    @('Unreleased category drift', '### 新增', '### 修复'),
    @('Unreleased item omission', '- 待发布的文档更新。', '')
  )) { Assert-RejectedMutation $case[0] 'CHANGELOG.zh-CN.md' $case[1] $case[2] -IncludeUnreleased }
  # Scenario: both translations share an invalid pending layout, hiding pair drift.
  # Expected: reject dated, duplicate, misplaced, empty, or release-only-missing layouts.
  foreach ($case in @('dated', 'duplicate', 'misplaced', 'empty', 'no published release')) {
    Reset-Fixture -IncludeUnreleased
    foreach ($file in @('CHANGELOG.md', 'CHANGELOG.zh-CN.md')) {
      $path = Join-Path $testRoot $file
      $text = Get-Content -LiteralPath $path -Raw
      switch ($case) {
        'dated' { $text = $text.Replace('## [Unreleased]', '## [Unreleased] - 2026-10-10') }
        'duplicate' { $text = $text.Replace('## [Unreleased]', "## [Unreleased]`n- Duplicate pending item.`n`n## [Unreleased]") }
        'misplaced' {
          $pendingBlock = [regex]::Match($text, '(?s)## \[Unreleased\].*?(?=## \[0\.9\.3\])').Value
          $text = $text.Replace($pendingBlock, '') + "`n" + $pendingBlock
        }
        'empty' { $text = [regex]::Replace($text, '(?s)(## \[Unreleased\]).*?(?=## \[0\.9\.3\])', '$1' + "`n`n") }
        'no published release' { $text = [regex]::Replace($text, '(?s)## \[0\.9\.3\].*$', '') }
      }
      Set-Content -LiteralPath $path -Value $text -Encoding utf8
    }
    Assert-Condition (-not (Invoke-Validation $testRoot).Passed) "Accepted shared invalid Unreleased layout: $case."
    Write-Host "Rejected: Unreleased $case"
  }
  # Scenario: both translations agree on a release absent from authoritative VERSION.
  # Expected: reject shared version drift rather than comparing only the two languages.
  Reset-Fixture
  Set-Content -LiteralPath (Join-Path $testRoot 'VERSION') -Value '0.9.4'
  Assert-Condition (-not (Invoke-Validation $testRoot).Passed) 'Accepted shared release drift against VERSION.'
  # Scenario: the validator reads an intact repository and isolated fixture.
  # Expected: final fixture passes and no source documents are modified by validation.
  Reset-Fixture
  $beforeHashes = @(Get-ChildItem -LiteralPath $testRoot -File -Recurse | Get-FileHash | Sort-Object Path | ForEach-Object Hash) -join ','
  Assert-Condition (Invoke-Validation $testRoot).Passed 'Restored fixture failed.'
  $afterHashes = @(Get-ChildItem -LiteralPath $testRoot -File -Recurse | Get-FileHash | Sort-Object Path | ForEach-Object Hash) -join ','
  Assert-Condition ($beforeHashes -eq $afterHashes) 'Read-only validator modified its target.'
  Write-Host 'Bilingual documentation tests passed.'
} finally {
  $resolved = [IO.Path]::GetFullPath($testRoot)
  $parent = [IO.Path]::GetFullPath((Split-Path -Parent $resolved)).TrimEnd([char]'\', [char]'/')
  Assert-Condition ($parent -eq $temporaryParent.TrimEnd([char]'\', [char]'/') -and [IO.Path]::GetFileName($resolved).StartsWith('codex-multi-agent-bilingual-test-')) 'Refusing cleanup outside the owned temporary fixture.'
  if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
  Assert-Condition (-not (Test-Path -LiteralPath $resolved)) 'Temporary bilingual fixture remains.'
  Write-Host 'Isolated bilingual fixture removed.'
}
