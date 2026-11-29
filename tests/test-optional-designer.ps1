# Exercise provider-free design guidance and actual package delivery in disposable homes.
# Native Designer routing and rendered quality are outside this package check.
#requires -Version 7.0
[CmdletBinding()]
param([switch]$RedOnly)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'helpers/package-test.ps1')
$repo = Split-Path -Parent $PSScriptRoot

# Fail with the scenario identity and evidence supplied by the caller.
function Assert-Optional([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw $Message }
}

# Check both streams because PowerShell information records may appear on stdout.
function Assert-ProviderFree($Result, [string]$Scenario) {
  Assert-Optional (($Result.Out + $Result.Error) -notmatch '\bimpeccable\b') (
    "$Scenario emitted retired external design guidance."
  )
}

if ($RedOnly) {
  # OD05 preproduction: the obsolete advisory helper is no longer a package input.
  Assert-Optional (-not (Test-Path -LiteralPath (Join-Path $repo 'scripts/optional-capabilities.ps1'))) (
    'OD05: retired advisory helper remains in the source package.'
  )
  Write-Output 'OD05 retired advisory helper is absent.'
  exit 0
}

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

  # This fixture has no Task Board source. Omit its matching runtime payload from
  # the owned copy so the real installer exercises a complete Board-free package.
  $boardRelative = 'skills/team-core/runtime/task-board'
  $boardPayload = Resolve-TeamContainedPath $package $boardRelative
  if (Test-Path -LiteralPath $boardPayload) {
    $canonicalPayload = Get-TeamCanonicalRoot $boardPayload
    $canonicalPackage = Get-TeamCanonicalRoot $package
    $relativePayload = [IO.Path]::GetRelativePath($canonicalPackage, $canonicalPayload).Replace('\','/')
    Assert-Optional ($relativePayload -ceq $boardRelative) 'OD07: unexpected fixture payload path.'
    Remove-Item -LiteralPath $canonicalPayload -Recurse -Force
  }

  $codex = Join-Path $sandbox 'fake-codex'
  $agents = Join-Path $sandbox 'fake-agents'
  $homeArguments = @('-CodexHome', $codex, '-AgentsHome', $agents, '-Offline')
  $resources = @(
    @{ relative = 'agents/team-designer.toml'; home = $codex }
    @{ relative = 'agents/team-frontend-engineer.toml'; home = $codex }
    @{ relative = 'skills/frontend-design/SKILL.md'; home = $agents }
    @{ relative = 'skills/team-core/references/ui-component-reuse.md'; home = $agents }
    @{ relative = 'skills/team-core/references/ui-design-and-evaluation.md'; home = $agents }
  )

  # OD12 package scenario: native design guidance and role profiles survive copying byte-for-byte.
  foreach ($resource in $resources) {
    $relative = $resource.relative
    Assert-Optional ((Get-FileHash -LiteralPath (Join-Path $repo $relative)).Hash -ceq
      (Get-FileHash -LiteralPath (Join-Path $package $relative)).Hash) (
      "OD12: copied package bytes differ: $relative"
    )
  }

  # OD07 source scenario: validate the complete copied package without mutating it.
  $before = Get-TestFingerprint -Root $package
  $validation = Invoke-OptionalScript 'scripts/validate.ps1'
  Assert-Optional ($validation.Exit -eq 0) (
    "OD07: validation failed: $($validation.Out) $($validation.Error)"
  )
  Assert-Optional ((Get-TestFingerprint -Root $package) -ceq $before) (
    'OD07: validator changed copied package bytes.'
  )

  # OD06 initial preview: leaves both homes absent and gives provider-free output.
  $preview = Invoke-OptionalScript 'scripts/install-user.ps1' ($homeArguments + '-WhatIf')
  Assert-Optional ($preview.Exit -eq 0) "OD06: preview failed: $($preview.Error)"
  Assert-Optional (-not (Test-Path -LiteralPath $codex) -and
    -not (Test-Path -LiteralPath $agents)) 'OD06: preview created target homes.'
  Assert-ProviderFree $preview 'OD06 initial preview'

  # OD05/OD07 install: succeeds offline, includes native guidance and its receipt,
  # and returns only the deployment JSON with no external design provider advice.
  $install = Invoke-OptionalScript 'scripts/install-user.ps1' $homeArguments
  Assert-Optional ($install.Exit -eq 0) (
    "OD05: installation failed: $($install.Out) $($install.Error)"
  )
  Assert-ProviderFree $install 'OD05 install'
  $installed = $install.Out | ConvertFrom-Json -AsHashtable
  Assert-Optional ($installed.installationComplete -eq $true -and $installed.filesCommitted -eq $true) (
    'OD07: installer did not return a completed and committed transaction.'
  )
  $receiptPath = Join-Path $agents 'codex-multi-agent/install-receipt.json'
  $receipt = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
  foreach ($resource in $resources) {
    $relative = $resource.relative
    $destination = Join-Path $resource.home $relative
    $expectedHash = (Get-FileHash -LiteralPath (Join-Path $package $relative)).Hash
    $recorded = @($receipt.files | Where-Object path -eq $destination)
    Assert-Optional ((Get-FileHash -LiteralPath $destination).Hash -ceq $expectedHash) (
      "OD07: installed bytes differ: $relative"
    )
    Assert-Optional ($recorded.Count -eq 1 -and $recorded[0].sha256 -ieq $expectedHash) (
      "OD07: missing or mismatched receipt record: $relative"
    )
  }

  # OD05 update: delegation preserves the same provider-free deployment contract.
  $update = Invoke-OptionalScript 'scripts/update-user.ps1' $homeArguments
  Assert-Optional ($update.Exit -eq 0) "OD05: update failed: $($update.Error)"
  Assert-ProviderFree $update 'OD05 update'
  $updated = $update.Out | ConvertFrom-Json -AsHashtable
  Assert-Optional ($updated.installationComplete -eq $true -and $updated.filesCommitted -eq $true) (
    'OD05: updater did not return a completed and committed transaction.'
  )

  # OD06 update preview: keep the complete fake-home and package trees byte-exact.
  $homesBefore = Get-TestFingerprint -Root $sandbox
  $updatePreview = Invoke-OptionalScript 'scripts/update-user.ps1' ($homeArguments + '-WhatIf')
  Assert-Optional ($updatePreview.Exit -eq 0) 'OD06: update preview failed.'
  Assert-Optional ((Get-TestFingerprint -Root $sandbox) -ceq $homesBefore) (
    'OD06: update preview mutated fixture files.'
  )
  Assert-ProviderFree $updatePreview 'OD06 update preview'

  # OD06 conflict: custom content is preserved, update fails, and output stays provider-free.
  $designer = Join-Path $codex 'agents/team-designer.toml'
  Set-Content -LiteralPath $designer -Value '# isolated user customization' -Encoding utf8
  $conflictBefore = Get-TestFingerprint -Root $sandbox
  $failed = Invoke-OptionalScript 'scripts/update-user.ps1' $homeArguments
  Assert-Optional ($failed.Exit -ne 0) 'OD06: customized-file conflict succeeded.'
  Assert-ProviderFree $failed 'OD06 failed deployment'
  Assert-Optional ((Get-TestFingerprint -Root $sandbox) -ceq $conflictBefore) (
    'OD06: failing deployment changed fixture files.'
  )
  Assert-Optional ((Get-TestFingerprint -Root $package) -ceq $before) (
    'OD07: delivery changed copied source bytes.'
  )
  Write-Output 'Native Designer package and provider-free installer tests passed (OD05-OD07, OD12).'
} finally {
  # Only remove this invocation's direct OS-temp GUID sandbox.
  Remove-TestSandbox -Path $sandbox -Prefix 'codex-optional-designer-test-'
  Assert-Optional (-not (Test-Path -LiteralPath $sandbox)) 'Owned test fixture survived.'
}
