[CmdletBinding()]
param(
  [string]$RuntimeArchivePath,
  [string]$NodePath
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'helpers/package-test.ps1')
$root = Split-Path -Parent $PSScriptRoot
$installer = Join-Path $root 'scripts\install-user.ps1'
$updater = Join-Path $root 'scripts\update-user.ps1'
$temporaryParent = (Get-TestTemporaryParent)
$testRootName = "codex-multi-agent-install-test-" + [Guid]::NewGuid().ToString('N')
$testRoot = Join-Path $temporaryParent $testRootName
$codexHome = Join-Path $testRoot 'codex'
$agentsHome = Join-Path $testRoot 'agents-home'
# Isolated installation tests never acquire network dependencies implicitly.
$runtimeArguments = @{ Offline = $true }
if ($RuntimeArchivePath) { $runtimeArguments.RuntimeArchivePath = $RuntimeArchivePath }
if ($NodePath) {
  # Test-only process scope: inherited by installer children, never persisted globally.
  if (-not (Test-Path -LiteralPath $NodePath -PathType Leaf)) {
    throw 'Explicit test NodePath does not exist; supply a compatible Node or offline archive.'
  }
  $originalPath = $env:PATH
  $env:PATH = "$(Split-Path -Parent ([IO.Path]::GetFullPath($NodePath)))$([IO.Path]::PathSeparator)$env:PATH"
}

function Assert-Condition {
  param([Parameter(Mandatory = $true)][bool]$Condition, [Parameter(Mandatory = $true)][string]$Message)
  if (-not $Condition) { throw $Message }
}

function Get-TreeFingerprint {
  param([Parameter(Mandatory = $true)][string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) { return '' }
  return ((Get-ChildItem -LiteralPath $Path -File -Recurse | ForEach-Object {
      $relative = $_.FullName.Substring($Path.Length).TrimStart([char]'\', [char]'/' )
      "$relative|$((Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant())"
    } | Sort-Object) -join "`n")
}

function Get-PackageFileMap {
  $files = @{}
  Get-ChildItem -LiteralPath (Join-Path $root 'agents') -Filter '*.toml' -File | ForEach-Object {
    $files["codex/agents/$($_.Name)"] = $_.FullName
  }
  Get-ChildItem -LiteralPath (Join-Path $root 'skills') -File -Recurse | ForEach-Object {
    $skillsRoot = Join-Path $root 'skills'
    $relative = $_.FullName.Substring($skillsRoot.Length).TrimStart([char]'\', [char]'/' ) -replace '\\', '/'
    $files["agents-home/skills/$relative"] = $_.FullName
  }
  return $files
}

function Get-InstalledPath {
  param([Parameter(Mandatory = $true)][string]$PackageRelativePath)
  return Join-Path $testRoot ($PackageRelativePath.Replace([char]'/', [System.IO.Path]::DirectorySeparatorChar))
}

try {
  New-Item -ItemType Directory -Path $testRoot -ErrorAction Stop | Out-Null
  & (Join-Path $PSScriptRoot 'test-team-guidance.ps1')
  # A trusted checkout missing a required Agent must fail preview before creating homes.
  $invalidSource = Join-Path $testRoot 'missing-profile'
  $copyArguments = @{
    SourceRoot = $root
    DestinationRoot = $invalidSource
    Profile = 'PublicDocs'
    IncludeConfig = $true
  }
  Copy-TestPackage @copyArguments
  Remove-Item -LiteralPath (Join-Path $invalidSource 'agents/team-tester.toml')
  $invalidInstaller = Join-Path $invalidSource 'scripts/install-user.ps1'
  $invalidCodexHome = Join-Path $testRoot 'invalid-codex'
  $invalidAgentsHome = Join-Path $testRoot 'invalid-agents'
  $invalidPreview = Invoke-TestPowerShell -Arguments @(
    '-File', $invalidInstaller, '-CodexHome', $invalidCodexHome,
    '-AgentsHome', $invalidAgentsHome, '-Offline', '-WhatIf'
  )
  Assert-Condition (
    $invalidPreview.ExitCode -eq 1 -and $invalidPreview.Output -match 'team-tester'
  ) 'Trusted checkout validation did not report the missing Agent.'
  Assert-Condition (
    -not (Test-Path -LiteralPath $invalidCodexHome) -and
    -not (Test-Path -LiteralPath $invalidAgentsHome)
  ) 'Rejected preview created installation homes.'

  # A valid install returns a successful trusted runtime probe and a receipt for the selected package.
  $installation = & $installer -CodexHome $codexHome -AgentsHome $agentsHome @runtimeArguments |
    Out-String | ConvertFrom-Json
  # A complete payload without opt-in must explicitly report that automatic display is disabled.
  Assert-Condition ($installation.observerStatus.state -ceq 'disabled' -and
    -not $installation.observerStatus.enabled) 'Fresh install hid disabled Observer.'
  Assert-Condition (
    $installation.installationComplete -and $installation.filesCommitted -and
    $installation.dependency.diagnostic.available -and
    $installation.dependency.diagnostic.reasonCode -ceq 'READY'
  ) "Initial installation did not report a verified runtime and committed payload. $($installation.reason)"

  $receiptPath = Join-Path $agentsHome 'codex-multi-agent\\install-receipt.json'
  Assert-Condition (Test-Path -LiteralPath $receiptPath) 'Initial installation did not create a receipt.'
  # TG-01: the ordinary installer does not create global guidance.
  $guidancePath = Join-Path $codexHome 'AGENTS.md'
  Assert-Condition (-not (Test-Path -LiteralPath $guidancePath)) 'Default installation changed global instructions.'

  $packageFiles = Get-PackageFileMap
  # DE-01: the shared exploration reference is distributed with existing Team Skills.
  # Expected: it is in the payload map; the loop below proves installed bytes match source.
  Assert-Condition ($packageFiles.ContainsKey('agents-home/skills/team-core/references/design-exploration.md')) 'Package discovery omitted design-exploration reference.'
  # SIM-01: install optional simulation and engineering assets into fake homes.
  # Expected: every explicitly required new asset is discovered by the dynamic payload map.
  foreach ($requiredAsset in @('codex/agents/team-ai-simulation-actor-basic.toml','codex/agents/team-ai-simulation-actor-advanced.toml','codex/agents/team-ai-architect.toml','codex/agents/team-ai-engineer.toml','agents-home/skills/team-ai-simulate/SKILL.md','agents-home/skills/ai-engineering/SKILL.md','agents-home/skills/team-core/scripts/ai-simulation.ps1')) {
    Assert-Condition ($packageFiles.ContainsKey($requiredAsset)) "Package discovery omitted $requiredAsset."
  }
  # SIM-08/SIM-09: clean installation of the major line has only current names and no stable decision.
  # Expected: retired identities absent and no stable pointer is silently created by installation.
  Assert-Condition (-not(Test-Path -LiteralPath (Join-Path $agentsHome 'skills/team-simulate'))) 'Retired simulation Skill installed.'
  Assert-Condition (-not(Test-Path -LiteralPath (Join-Path $codexHome 'agents/team-simulation-actor.toml'))) 'Retired actor installed.'
  Assert-Condition (-not(Test-Path -LiteralPath (Join-Path $agentsHome 'codex-multi-agent/stable.json'))) 'Installation implicitly promoted a stable snapshot.'
  foreach ($packageRelativePath in $packageFiles.Keys) {
    $sourcePath = $packageFiles[$packageRelativePath]
    $installedPath = Get-InstalledPath -PackageRelativePath $packageRelativePath
    Assert-Condition (Test-Path -LiteralPath $installedPath) "Initial installation did not include $packageRelativePath."
    $sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash.ToLowerInvariant()
    $installedHash = (Get-FileHash -LiteralPath $installedPath -Algorithm SHA256).Hash.ToLowerInvariant()
    Assert-Condition ($sourceHash -eq $installedHash) "Installed file does not match source: $packageRelativePath."
  }

  $expectedSkillNames = @(Get-ChildItem -LiteralPath (Join-Path $root 'skills') -Directory | Select-Object -ExpandProperty Name | Sort-Object)
  $installedSkillNames = @(Get-ChildItem -LiteralPath (Join-Path $agentsHome 'skills') -Directory | Select-Object -ExpandProperty Name | Sort-Object)
  Assert-Condition (($expectedSkillNames -join '|') -eq ($installedSkillNames -join '|')) 'Installed Skill directories do not exactly match the source package.'
  foreach ($retiredSkillName in 'sql-safety', 'test-strategy') {
    Assert-Condition (-not (Test-Path -LiteralPath (Join-Path $agentsHome "skills\\$retiredSkillName"))) "Initial installation unexpectedly included retired skill $retiredSkillName."
  }

  $receipt = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json -ErrorAction Stop
  Assert-Condition ($receipt.schemaVersion -eq 2) 'Installation receipt has an unexpected schema version.'
  Assert-Condition (
    $installation.packageDigest -ceq $receipt.packageDigest
  ) 'Initial installation did not verify the same package recorded in its receipt.'
  Assert-Condition ($receipt.kitVersion -eq (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw).Trim()) 'Installation receipt has an unexpected kit version.'
  Assert-Condition (@($receipt.files).Count -eq $packageFiles.Count) 'Installation receipt does not cover every packaged file exactly once.'
  foreach ($packageRelativePath in $packageFiles.Keys) {
    $installedPath = Get-InstalledPath -PackageRelativePath $packageRelativePath
    $receiptEntry = @($receipt.files | Where-Object { $_.path -eq $installedPath })
    Assert-Condition ($receiptEntry.Count -eq 1) "Installation receipt does not contain exactly one entry for $packageRelativePath."
    $installedHash = (Get-FileHash -LiteralPath $installedPath -Algorithm SHA256).Hash.ToLowerInvariant()
    Assert-Condition ($receiptEntry[0].sha256 -eq $installedHash) "Installation receipt hash is incorrect for $packageRelativePath."
  }

  # TG-02: explicit consent is forwarded through the update wrapper.
  # Preview leaves the entire fixture intact; update adds the rule after verification.
  [IO.File]::WriteAllText($guidancePath, "# Existing instructions`n")
  $originalGuidanceHash = (Get-FileHash -LiteralPath $guidancePath).Hash
  $treeBeforeWhatIf = Get-TreeFingerprint -Path $testRoot
  $preview = & $updater -CodexHome $codexHome -AgentsHome $agentsHome @runtimeArguments -EnableTeamGuidance -WhatIf | Out-String | ConvertFrom-Json
  Assert-Condition ($preview.teamGuidance.action -ceq 'append' -and $preview.teamGuidance.path -ceq $guidancePath) 'Update preview omitted the requested Team guidance.'
  $treeAfterWhatIf = Get-TreeFingerprint -Path $testRoot
  Assert-Condition ($treeBeforeWhatIf -eq $treeAfterWhatIf) 'Update -WhatIf changed files in the isolated installation.'

  # Opt-in must be checked from disk, including a mode that collects without opening the panel.
  $update = & $updater -CodexHome $codexHome -AgentsHome $agentsHome @runtimeArguments -EnableTeamGuidance -EnableObserver -ObserverPresentation Off |
    Out-String | ConvertFrom-Json
  Assert-Condition ($update.observerStatus.enabled -and $update.observerStatus.presentation -ceq 'off' -and
    $update.observerStatus.hookCount -eq 9) 'Update did not verify Observer registration.'
  $guidanceText = [IO.File]::ReadAllText($guidancePath)
  $guidanceBackups = @(Get-ChildItem -LiteralPath $codexHome -Filter 'AGENTS.md.team-guidance-*' -File)
  Assert-Condition ($guidanceText.StartsWith("# Existing instructions`n") -and $guidanceText.Contains('$team')) 'Update did not preserve and extend global guidance.'
  Assert-Condition ($guidanceBackups.Count -eq 1 -and (Get-FileHash -LiteralPath $guidanceBackups[0].FullName).Hash -ceq $originalGuidanceHash) 'Update did not preserve the original guidance backup.'
  $receiptAfterManagedUpdate = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json -ErrorAction Stop
  Assert-Condition (@($receiptAfterManagedUpdate.files).Count -eq $packageFiles.Count) 'Managed update did not preserve a complete installation receipt.'

  $agentPath = Join-Path $codexHome 'agents\\team-architect.toml'
  Set-Content -LiteralPath $agentPath -Value '# user customization' -Encoding utf8
  $conflictDetected = $false
  try { & $updater -CodexHome $codexHome -AgentsHome $agentsHome @runtimeArguments -ErrorAction Stop } catch { $conflictDetected = $true }
  Assert-Condition $conflictDetected 'Modified installed file was not detected as a conflict.'
  Assert-Condition ((Get-Content -LiteralPath $agentPath -Raw) -match 'user customization') 'Conflict handling changed the user-modified file.'

  # Ordinary updates must report a retained registration without changing the mode.
  $retained = & $updater -CodexHome $codexHome -AgentsHome $agentsHome @runtimeArguments -Force |
    Out-String | ConvertFrom-Json
  Assert-Condition ($retained.observerStatus.state -ceq 'registered' -and
    $retained.observerStatus.presentation -ceq 'off') 'Update lost the existing Observer mode.'
  $expectedAgent = Get-Content -LiteralPath (Join-Path $root 'agents\\team-architect.toml') -Raw
  Assert-Condition ((Get-Content -LiteralPath $agentPath -Raw) -eq $expectedAgent) '-Force did not replace the conflicting agent.'
  $customizedBackups = @(Get-ChildItem -LiteralPath (Join-Path $agentsHome 'codex-multi-agent\\backups') -Filter 'team-architect.toml' -File -Recurse | Where-Object {
      (Get-Content -LiteralPath $_.FullName -Raw) -match 'user customization'
    })
  Assert-Condition ($customizedBackups.Count -gt 0) '-Force did not preserve a backup of the conflicting agent.'

  Write-Host 'Install-user tests passed.'
} finally {
  if ($NodePath) { $env:PATH = $originalPath }
  $resolvedTestRoot = [System.IO.Path]::GetFullPath($testRoot)
  $resolvedParent = [System.IO.Path]::GetFullPath((Split-Path -Parent $resolvedTestRoot)).TrimEnd([char]'\', [char]'/' )
  $normalizedTemporaryParent = $temporaryParent.TrimEnd([char]'\', [char]'/' )
  if ($resolvedParent -ne $normalizedTemporaryParent -or -not ([System.IO.Path]::GetFileName($resolvedTestRoot).StartsWith('codex-multi-agent-install-test-'))) {
    throw "Refusing to clean unexpected test path: $resolvedTestRoot"
  }
  if (Test-Path -LiteralPath $resolvedTestRoot) {
    Remove-Item -LiteralPath $resolvedTestRoot -Recurse -Force -ErrorAction Stop
  }
  Assert-Condition (-not (Test-Path -LiteralPath $resolvedTestRoot)) "Test cleanup left an unexpected directory: $resolvedTestRoot"
  Write-Host 'Isolated test directory removed.'
}

# Keep setup coverage inside the installation suite. A separate process prevents
# test mocks or fixture preferences from changing the installer tests above.
$setupCheck = Invoke-TestPowerShell -Arguments @('-File', (Join-Path $PSScriptRoot 'test-setup.ps1')) -TimeoutSeconds 600
if ($setupCheck.Output) { Write-Host $setupCheck.Output.TrimEnd() }
if ($setupCheck.Errors) { Write-Host $setupCheck.Errors.TrimEnd() }
Assert-Condition ($setupCheck.ExitCode -eq 0) 'Setup tests failed inside the install-user suite.'
