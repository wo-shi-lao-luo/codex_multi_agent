# Full installation orchestrator: prepare verified dependencies before the offline payload transaction.
# The selected source contributes data only; this trusted entrypoint never runs its scripts.
# install-receipt.json remains owned by deploy-user.ps1; this wrapper never removes payload files.
# Pass -EnableTeamGuidance only with consent to add guidance to the selected Codex home.
#requires -Version 7.0
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param(
  [string]$CodexHome = (Join-Path $HOME '.codex'),
  [string]$AgentsHome = (Join-Path $HOME '.agents'),
  [string]$SourceRoot = (Split-Path -Parent $PSScriptRoot),
  [string]$GitRef,
  [string]$RuntimeArchivePath,
  [switch]$Offline,
  [switch]$EnableTeamGuidance,
  [switch]$EnableObserver,
  [ValidateSet('Auto','Manual','Off')][string]$ObserverPresentation = 'Auto',
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../skills/team-core/scripts/board-runtime.ps1')

# Child isolation prevents a transaction-engine exit from skipping orchestration checks.
# Parse only the final JSON object; ShouldProcess preview text is not part of the wire.
function Invoke-TrustedDeployment([string[]]$Arguments) {
  $info = [Diagnostics.ProcessStartInfo]::new()
  $info.FileName = (Get-Process -Id $PID).Path
  $info.UseShellExecute = $false
  $info.RedirectStandardOutput = $true
  $info.RedirectStandardError = $true
  foreach ($value in @('-NoLogo','-NoProfile','-NonInteractive','-File',
      (Join-Path $PSScriptRoot 'deploy-user.ps1')) + $Arguments) { $info.ArgumentList.Add($value) }
  $process = [Diagnostics.Process]::new()
  $process.StartInfo = $info
  try {
    $null = $process.Start()
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    # The trusted offline engine performs finite inventory and filesystem work.
    # Large healthy transactions must finish rather than be killed by a universal deadline.
    $process.WaitForExit()
    $output = $stdout.GetAwaiter().GetResult()
    $errorText = $stderr.GetAwaiter().GetResult()
    if ($process.ExitCode -ne 0) {
      # Preserve named engine failure categories without exposing raw receipts or child output.
      $category = [regex]::Match($errorText, '\b[A-Z][A-Z_]{2,40}:').Value
      if (-not $category) { $category = 'DEPLOYMENT:' }
      throw "$category Trusted transaction failed; inspect selected source and installation status."
    }
    $starts = [regex]::Matches($output, '(?m)^\{')
    for ($index=$starts.Count-1; $index -ge 0; $index--) {
      try { return $output.Substring($starts[$index].Index) | ConvertFrom-Json -AsHashtable } catch { }
    }
    throw 'DEPLOYMENT: Invalid transaction response.'
  } finally { $process.Dispose() }
}

# Compare recursively with exact scalar values and key sets, independent of JSON property order.
function Test-RuntimePin($Selected, $Trusted) {
  if ($Selected -is [Collections.IDictionary] -and $Trusted -is [Collections.IDictionary]) {
    if ($Selected.Count -ne $Trusted.Count) { return $false }
    foreach ($key in $Trusted.Keys) {
      if (-not $Selected.Contains($key) -or -not (Test-RuntimePin $Selected[$key] $Trusted[$key])) { return $false }
    }
    return $true
  }
  return $Selected -ceq $Trusted
}

$committed = $false
$dependency = $null
try {
  # Restore full package validation only for the trusted script's own checkout.
  # Alternate directories and Git objects supply data to the deployment engine.
  $trustedRoot = Split-Path -Parent $PSScriptRoot
  if (-not $GitRef -and [IO.Path]::GetFullPath($SourceRoot) -ceq $trustedRoot) {
    & (Join-Path $PSScriptRoot 'validate.ps1') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'PACKAGE: Trusted checkout validation failed.' }
  }
  $arguments = @('-Action','Deploy','-SourceRoot',$SourceRoot,'-CodexHome',$CodexHome,'-AgentsHome',$AgentsHome)
  if ($GitRef) { $arguments += @('-GitRef',$GitRef) }
  if ($Force) { $arguments += '-Force' }
  $preview = Invoke-TrustedDeployment ($arguments + '-WhatIf')
  $observerCheck = Join-Path $PSScriptRoot 'observer-install-status.ps1'
  $observerHomes = @{ CodexHome=$CodexHome; AgentsHome=$AgentsHome }
  if ($preview.boardRequired -and -not (Test-RuntimePin $preview.runtimeSelection (Get-BoardRuntimeLock))) {
    throw 'RUNTIME_LOCK: Selected Board package has no supported pinned runtime contract; use payload-only Deploy for historical packages.'
  }
  if ($EnableTeamGuidance) {
    if (-not ($preview.operations | Where-Object { $_.unit -ceq 'skills/team' -and $_.operation -cin @('install','replace') })) {
      throw 'TEAM_GUIDANCE_SKILL: The selected source does not install the Team skill.'
    }
    $guidanceScript = Join-Path $PSScriptRoot 'enable-team-guidance.ps1'
    $preview.teamGuidance = & $guidanceScript -CodexHome $CodexHome -AgentsHome $AgentsHome -WhatIf
  }
  if ($EnableObserver) {
    if (-not $preview.boardObserverAvailable) {
      throw 'OBSERVER_RUNTIME: The selected payload does not contain the Team Observer.'
    }
    $observerScript = Join-Path $PSScriptRoot 'configure-team-observer.ps1'
    $observerArguments = @{
      Action='Enable'; CodexHome=$CodexHome; AgentsHome=$AgentsHome
      Presentation=$ObserverPresentation
    }
    $preview.observer = & $observerScript @observerArguments -WhatIf
  }
  if (-not $PSCmdlet.ShouldProcess($AgentsHome, 'Prepare dependencies and install the full Kit')) {
    # Current state and requested registration are separate in a read-only preview.
    $preview.observerStatus = & $observerCheck @observerHomes
    $preview.dependency = @{required=$preview.boardRequired; action='resolve-or-provision'; networkAllowed=(-not $Offline)}
    $preview.installationComplete = $false
    $preview.filesCommitted = $false
    $preview | ConvertTo-Json -Depth 15
    exit 0
  }
  if ($preview.boardRequired) {
    $dependency = Ensure-BoardRuntime -AgentsHome $AgentsHome `
      -RuntimeArchivePath $RuntimeArchivePath -Offline:$Offline
  }
  # A moving Git ref is resolved once; mutable directories also pin the complete source contract.
  if ($GitRef) {
    $arguments = @('-Action','Deploy','-SourceRoot',$SourceRoot,'-GitRef',$preview.source.commit,
      '-CodexHome',$CodexHome,'-AgentsHome',$AgentsHome)
    if ($Force) { $arguments += '-Force' }
  }
  $deployment = Invoke-TrustedDeployment ($arguments + @(
    '-ExpectedPackageDigest',$preview.packageDigest,
    '-ExpectedSourceContractDigest',$preview.sourceContractDigest))
  if ($deployment.action -cne 'deployed') { throw 'DEPLOYMENT: Payload was not committed.' }
  $committed = $true
  $verified = Invoke-TrustedDeployment @('-Action','Verify','-CodexHome',$CodexHome,'-AgentsHome',$AgentsHome)
  # The trusted runtime probe ran before deployment. Verify the installed bytes
  # without invoking code supplied by the selected package.
  if ($verified.valid -cne $true -or $verified.packageDigest -cne $preview.packageDigest) {
    throw 'DEPLOYMENT: Installed receipt verification failed.'
  }
  $deployment.installationComplete = $true
  $deployment.filesCommitted = $true
  $deployment.dependency = $dependency
  if ($EnableTeamGuidance) {
    $deployment.teamGuidance = & $guidanceScript -CodexHome $CodexHome -AgentsHome $AgentsHome -Confirm:$false
  }
  if ($EnableObserver) {
    $deployment.observer = & $observerScript @observerArguments -NodePath $dependency.nodePath -Confirm:$false
  }
  # Preserve the existing opt-in on ordinary updates, but always check it from disk.
  $deployment.observerStatus = & $observerCheck @observerHomes
  if ($EnableObserver -and ($deployment.observerStatus.state -cne 'registered' -or
      $deployment.observerStatus.presentation -ne $ObserverPresentation)) {
    throw 'OBSERVER_VERIFY: Requested registration or presentation could not be confirmed.'
  }
  $deployment | ConvertTo-Json -Depth 15
  Write-Information $deployment.observerStatus.message -InformationAction Continue
  try {
    . (Join-Path $PSScriptRoot 'optional-capabilities.ps1')
    Write-Information (Get-OptionalCapabilityGuidance) -InformationAction Continue
  } catch {
    # Optional advice cannot turn a verified committed installation into failure.
  }
} catch {
  @{action='failed'; installationComplete=$false; filesCommitted=$committed; dependency=$dependency;
    reason=$_.Exception.Message} | ConvertTo-Json -Depth 15
  exit 1
}
