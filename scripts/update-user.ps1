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
$installer = Join-Path $PSScriptRoot 'install-user.ps1'
if (-not (Test-Path -LiteralPath $installer)) {
  throw "Cannot update because the installer is missing: $installer"
}

$arguments = @{
  CodexHome = $CodexHome
  AgentsHome = $AgentsHome
  SourceRoot = $SourceRoot
}
if ($GitRef) { $arguments.GitRef = $GitRef }
if ($RuntimeArchivePath) { $arguments.RuntimeArchivePath = $RuntimeArchivePath }
if ($Offline) { $arguments.Offline = $true }
if ($EnableTeamGuidance) { $arguments.EnableTeamGuidance = $true }
if ($EnableObserver) {
  $arguments.EnableObserver = $true
  $arguments.ObserverPresentation = $ObserverPresentation
}
if ($Force) { $arguments.Force = $true }
if ($WhatIfPreference) { $arguments.WhatIf = $true }

& $installer @arguments
if (-not $?) { throw 'Update failed before the installer completed.' }
