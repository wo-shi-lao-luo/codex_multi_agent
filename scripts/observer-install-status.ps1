# Read the selected homes without turning optional configuration drift into a payload failure.
# Only return a fixed diagnostic category. Paths, Hook commands and raw parser errors stay local.
#requires -Version 7.0
param(
  [Parameter(Mandatory)][string]$CodexHome,
  [Parameter(Mandatory)][string]$AgentsHome
)
$ErrorActionPreference = 'Stop'
try {
  & (Join-Path $PSScriptRoot 'configure-team-observer.ps1') -Action Status @PSBoundParameters
} catch {
  $category = [regex]::Match($_.Exception.Message, '^OBSERVER_(CONFIG|CONFLICT|RUNTIME|PATH):').Value.TrimEnd(':')
  if (-not $category) { $category = 'OBSERVER_UNKNOWN' }
  @{ state='needs-attention'; enabled=$null; presentation=$null; reason=$category
    hookTrust='not-verified'; panel='not-verified'
    message="Team Observer status could not be verified ($category). Inspect configure-team-observer.ps1 -Action Status before relying on it." }
}
