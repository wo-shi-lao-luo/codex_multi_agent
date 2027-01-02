# Exercise built-in design guidance and actual package delivery using fake homes only.
# Native Designer routing/visual quality require a fresh client and are not text-test passes.
#requires -Version 7.0
[CmdletBinding()]
param([switch]$RedOnly)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'helpers/package-test.ps1')
$repo = Split-Path -Parent $PSScriptRoot

# Fail with the scenario identity; no retry, swallowed failure or implicit repair.
function Assert-Optional([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw $Message }
}

# OD05: active instructions must work without the retired provider or its adapters.
$roles = @('agents/team-designer.toml', 'agents/team-frontend-engineer.toml',
  'agents/team-fullstack-engineer.toml')
$guides = @('skills/ux-design/SKILL.md', 'skills/frontend-design/SKILL.md', 'skills/team-core/references/ui-quality.md')
foreach ($relative in ($roles + $guides)) {
  $instructions = Get-Content -LiteralPath (Join-Path $repo $relative) -Raw
  Assert-Optional ($instructions -notmatch 'impeccable|provider-backed') (
    "OD05: $relative still routes through external design guidance."
  )
}

# OD12: the built-in guidance must ship alongside attribution and license files.
$designResources = $guides + @(
  'skills/ux-design/agents/openai.yaml'
  'skills/ux-design/references/usability-evaluation.md'
  'skills/ux-design/references/ai-interaction.md'
  'skills/team-core/references/licenses/impeccable-LICENSE.txt'
  'skills/team-core/references/licenses/impeccable-NOTICE.md'
)
foreach ($relative in $designResources) {
  Assert-Optional (Test-Path -LiteralPath (Join-Path $repo $relative) -PathType Leaf) (
    "OD12: distributable resource is missing: $relative"
  )
}
if ($RedOnly) { Write-Output 'OD05/OD12 built-in resource checks passed.'; exit 0 }

$sandbox = Join-Path (Get-TestTemporaryParent) (
  'codex-optional-designer-test-' + [guid]::NewGuid().ToString('N')
)
$package = Join-Path $sandbox 'package'
$pwsh = (Get-Process -Id $PID).Path

# Execute copied real entrypoints, capturing both pipes and exit without a live client.
function Invoke-OptionalScript([string]$Relative, [string[]]$Arguments = @()) {
  return Invoke-TestProcess -FilePath $pwsh -ArgumentList (
    @('-NoProfile', '-File', (Join-Path $package $Relative)) + $Arguments
  )
}

try {
  Copy-TestPackage -SourceRoot $repo -DestinationRoot $package `
    -Profile PublicDocs -IncludeConfig $true

  # OD12 package scenario: selected references and all three role callers survive copy.
  # Expected: exact source bytes; semantic routing is assessed separately by hand.
  foreach ($relative in ($designResources + $roles)) {
    Assert-Optional ((Get-FileHash -LiteralPath (Join-Path $repo $relative)).Hash -ceq
      (Get-FileHash -LiteralPath (Join-Path $package $relative)).Hash) (
      "OD12: copied package bytes differ: $relative"
    )
  }

  $before = Get-TestFingerprint -Root $package

  # OD07 source scenario: actual complete copied package must validate read-only.
  # Expected: successful validation without any package-file mutation.
  $validation = Invoke-OptionalScript 'scripts/validate.ps1'
  Assert-Optional ($validation.Exit -eq 0) (
    "OD07: validation failed: $($validation.Out) $($validation.Error)"
  )
  Assert-Optional ((Get-TestFingerprint -Root $package) -ceq $before) (
    'OD07: validator changed copied package bytes.'
  )

  $codex = Join-Path $sandbox 'fake-codex'
  $agents = Join-Path $sandbox 'fake-agents'
  $homeArguments = @('-CodexHome', $codex, '-AgentsHome', $agents) + @(Get-TestOfflineInstallArguments)

  # OD06 initial preview scenario: absent homes must stay absent.
  # Expected: successful preview with no installed files and no success advisory.
  $preview = Invoke-OptionalScript 'scripts/install-user.ps1' ($homeArguments + '-WhatIf')
  Assert-Optional ($preview.Exit -eq 0) "OD06: preview failed: $($preview.Error)"
  Assert-Optional (-not (Test-Path -LiteralPath $codex) -and
    -not (Test-Path -LiteralPath $agents)) 'OD06: preview created target homes.'
  Assert-Optional ($preview.Out -notmatch 'impeccable') (
    'OD06: preview emitted actual-install advice.'
  )

  # Seed only the retired managed paths in the disposable copy. The real installer
  # must own them in its receipt before the update can prove their removal.
  $retired = @(
    'skills/team-core/references/ui-design-and-evaluation.md'
    'skills/team-core/references/impeccable-integration.md'
    'skills/team-core/references/impeccable-usage.md'
  )
  foreach ($relative in $retired) {
    $fixturePath = Join-Path $package $relative
    Assert-Optional (-not (Test-Path -LiteralPath $fixturePath)) "OD05: still bundled: $relative"
    Set-Content -LiteralPath $fixturePath -Value '# Former managed guidance'
  }

  # OD05/OD07: without an external Skill, install the Designer and its built-in resources.
  $install = Invoke-OptionalScript 'scripts/install-user.ps1' $homeArguments
  Assert-Optional ($install.Exit -eq 0) (
    "OD05: installation failed: $($install.Out) $($install.Error)"
  )
  Assert-Optional ($install.Out -notmatch 'impeccable') 'OD05: install promoted an external Skill.'
  $designer = Join-Path $codex 'agents/team-designer.toml'
  $sourceDesigner = Join-Path $package 'agents/team-designer.toml'
  Assert-Optional ((Get-FileHash -LiteralPath $designer).Hash -ceq
    (Get-FileHash -LiteralPath $sourceDesigner).Hash) 'OD07: Designer bytes differ.'
  $receiptPath = Join-Path $agents 'codex-multi-agent/install-receipt.json'
  $receipt = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
  Assert-Optional (@($receipt.files | Where-Object path -eq $designer).Count -eq 1) (
    'OD07: receipt omitted Designer.'
  )
  foreach ($reference in ($designResources + $retired)) {
    $installedReference = Join-Path $agents $reference
    $sourceReference = Join-Path $package $reference
    Assert-Optional ((Get-FileHash -LiteralPath $installedReference).Hash -ceq
      (Get-FileHash -LiteralPath $sourceReference).Hash) "OD07: installed bytes differ: $reference"
    Assert-Optional (@($receipt.files | Where-Object path -eq $installedReference).Count -eq 1) (
      "OD07: receipt omitted $reference"
    )
  }

  # Restore the current package before updating. Do not edit the installed tree or receipt.
  foreach ($relative in $retired) {
    Remove-Item -LiteralPath (Join-Path $package $relative) -ErrorAction Stop
  }

  # OD05: an update must leave a separately installed design Skill untouched.
  $external = Join-Path $agents 'skills/impeccable'
  Assert-Optional (-not (Test-Path -LiteralPath $external)) 'OD05: bundled external Skill.'
  New-Item -ItemType Directory -Path $external | Out-Null
  Set-Content -LiteralPath (Join-Path $external 'SKILL.md') -Value '# Independent Skill'
  $externalBefore = Get-TestFingerprint -Root $external
  $update = Invoke-OptionalScript 'scripts/update-user.ps1' $homeArguments
  Assert-Optional ($update.Exit -eq 0) "OD05: update failed: $($update.Error)"
  Assert-Optional ($update.Out -notmatch 'impeccable') 'OD05: update promoted an external Skill.'
  Assert-Optional ((Get-TestFingerprint -Root $external) -ceq $externalBefore) (
    'OD05: update modified the independent Skill.'
  )

  # A clean upgrade retires only the old guides and keeps the current resources tracked.
  $current = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
  foreach ($relative in $retired) {
    $path = Join-Path $agents $relative
    Assert-Optional (-not (Test-Path -LiteralPath $path) -and $path -notin $current.files.path) (
      "OD05: retired guide remains on disk or in the receipt: $relative"
    )
  }
  foreach ($relative in $designResources) {
    $path = Join-Path $agents $relative
    Assert-Optional ($path -in $current.files.path -and
      (Get-FileHash -LiteralPath $path).Hash -ceq
      (Get-FileHash -LiteralPath (Join-Path $package $relative)).Hash) (
      "OD05: upgrade lost the installed resource or its receipt: $relative"
    )
  }

  # OD06 managed preview scenario: complete fake-home and package trees stay exact.
  # Expected: no receipt/backups or other files change on an update preview.
  $homesBefore = Get-TestFingerprint -Root $sandbox
  $updatePreview = Invoke-OptionalScript 'scripts/update-user.ps1' (
    $homeArguments + '-WhatIf'
  )
  Assert-Optional ($updatePreview.Exit -eq 0) 'OD06: update preview failed.'
  Assert-Optional ((Get-TestFingerprint -Root $sandbox) -ceq $homesBefore) (
    'OD06: update preview mutated fixture files.'
  )
  Assert-Optional ($updatePreview.Out -notmatch 'impeccable') (
    'OD06: update preview emitted actual-install advice.'
  )

  # OD06 conflict scenario: preserve customization and the failing outcome.
  # Expected: nonzero exit, exact pre-failure tree, and no success-only advice.
  Set-Content -LiteralPath $designer -Value '# isolated user customization' -Encoding utf8
  $conflictBefore = Get-TestFingerprint -Root $sandbox
  $failed = Invoke-OptionalScript 'scripts/update-user.ps1' $homeArguments
  Assert-Optional ($failed.Exit -ne 0) 'OD06: customized-file conflict succeeded.'
  Assert-Optional ($failed.Out -notmatch 'impeccable') (
    'OD06: failed deployment emitted success-only advice.'
  )
  Assert-Optional ((Get-TestFingerprint -Root $sandbox) -ceq $conflictBefore) (
    'OD06: failing deployment changed fixture files.'
  )
  Assert-Optional ((Get-TestFingerprint -Root $package) -ceq $before) (
    'OD07: delivery changed copied source bytes.'
  )
  Write-Output 'Optional Designer package/isolation tests passed (OD05-OD07).'
} finally {
  # Only remove this invocation's direct OS-temp GUID sandbox, never real homes.
  Remove-TestSandbox -Path $sandbox -Prefix 'codex-optional-designer-test-'
  Assert-Optional (-not (Test-Path -LiteralPath $sandbox)) 'Owned test fixture survived.'
}
