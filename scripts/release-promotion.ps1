# Validate a changed promotion record against the exact stable base and Beta payload.
function Assert-ReleasePromotion {
  param(
    [string]$Root,
    [string]$BaseCommit,
    [string]$Version,
    [string]$BetaPrHead
  )

  $recordPath = '.github/release-promotion.json'
  & git -C $Root diff --quiet --no-ext-diff --no-textconv $BaseCommit -- $recordPath
  if ($LASTEXITCODE -eq 0) { return }
  if ($LASTEXITCODE -ne 1) { throw 'Cannot compare the release promotion record with the target.' }

  $path = Join-Path $Root $recordPath
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw 'Preserve the previous release promotion record.'
  }
  $record = [IO.File]::ReadAllText($path) | ConvertFrom-Json -AsHashtable
  $oidPattern = '\A[0-9a-f]{40}\z'
  if ($record.betaCommit -cnotmatch $oidPattern -or $record.masterBase -cnotmatch $oidPattern) {
    throw 'A promotion must record full Beta and master commit IDs.'
  }
  if ($record.masterBase -cne $BaseCommit) {
    throw 'The master base moved. Reconcile its changes with Beta and pin the reviewed source again.'
  }

  $betaCommit = $record.betaCommit
  $betaVersion = (& git -C $Root show "${betaCommit}:VERSION" 2>$null) -join ''
  if ($LASTEXITCODE -ne 0 -or $betaVersion -cne $Version) {
    throw 'The pinned Beta source must exist and have the candidate VERSION.'
  }
  & git -C $Root merge-base --is-ancestor $betaCommit refs/remotes/origin/Beta 2>$null
  if ($LASTEXITCODE -ne 0 -and $BetaPrHead -cne $betaCommit) {
    throw 'The pinned source must be reachable from Beta or match a verified Beta pull request head.'
  }

  # Allow only channel-specific release notes, README language pairs, and this record.
  $comparisonPaths = @(
    '.'
    ':(top,literal,exclude)README.md'
    ':(top,literal,exclude)README.zh-CN.md'
    ':(top,literal,exclude)CHANGELOG.md'
    ':(top,literal,exclude)CHANGELOG.zh-CN.md'
    ":(top,literal,exclude)$recordPath"
  )
  & git -C $Root diff --quiet --no-ext-diff --no-textconv $betaCommit -- @comparisonPaths
  if ($LASTEXITCODE -ne 0) {
    throw 'Promotion content differs from the pinned Beta source outside release documents.'
  }
  Write-Output "Beta promotion verified at $betaCommit."
}
