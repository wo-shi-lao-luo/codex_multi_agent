# Exercise only disposable Codex and Agents homes with a fake Observer payload.
#requires -Version 7.0
param([string]$NodePath)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$configure = Join-Path $repo 'scripts/configure-team-observer.ps1'
$deployer = Join-Path $repo 'scripts/deploy-user.ps1'
$base = Join-Path $repo '_work'
if (-not $NodePath) {
  . (Join-Path $repo 'skills/team-core/scripts/board-runtime.ps1')
  $available = Resolve-BoardNode (Join-Path $HOME '.agents')
  $NodePath = $available.nodePath
}
if (-not $NodePath) { throw 'Provide a compatible local Node runtime via -NodePath.' }

function Assert-Condition([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw $Message }
}

function Assert-Refused([scriptblock]$Operation, [string]$Category) {
  try { $null = & $Operation }
  catch {
    if ($_.Exception.Message.StartsWith($Category, [StringComparison]::Ordinal)) { return }
    throw
  }
  throw "Expected rejection with $Category"
}

$scratch = Join-Path $base ("observer install test '" + [guid]::NewGuid().ToString('N'))
$codex = Join-Path $scratch 'codex'
$agents = Join-Path $scratch 'agents'
$selected = @{ CodexHome=$codex; AgentsHome=$agents; NodePath=$NodePath }
$observer = Join-Path $agents 'skills/team-core/runtime/task-board/src/observer'
$toml = Join-Path $codex 'config.toml'
$hooks = Join-Path $codex 'hooks.json'
try {
  # Preview and status must leave missing homes untouched.
  $status = & $configure @selected -Action Status
  Assert-Condition (-not $status.enabled) 'Unconfigured Observer reported as enabled.'
  Assert-Condition ($status.state -ceq 'disabled' -and $status.hookCount -eq 0) 'Missing registration must be explicit.'
  $preview = & $configure @selected -Action Enable -WhatIf
  Assert-Condition ($preview.action -ceq 'preview') 'Enable did not return a preview.'
  Assert-Condition (-not (Test-Path -LiteralPath $scratch)) 'Preview touched the selected homes.'
  # Registration cannot attach to a Kit while payload recovery is pending.
  $manager = Join-Path $agents 'codex-multi-agent'
  $null = [IO.Directory]::CreateDirectory($manager)
  $pending = Join-Path $manager 'pending.json'
  '{}' | Set-Content -LiteralPath $pending
  Assert-Refused { & $configure @selected -Action Enable -WhatIf } 'OBSERVER_RUNTIME:'
  [IO.File]::Delete($pending)
  $null = [IO.Directory]::CreateDirectory($observer)
  $null = [IO.Directory]::CreateDirectory($codex)
  'console.log(JSON.stringify(process.argv.slice(2)))' |
    Set-Content -LiteralPath (Join-Path $observer 'hook.mjs') -Encoding utf8
  '// registration fixture' |
    Set-Content -LiteralPath (Join-Path $observer 'mcp.mjs') -Encoding utf8
  $original = @'
model = "example"
# unrelated server
[mcp_servers.other]
url = "https://example.com"
'@
  [IO.File]::WriteAllText($toml,$original,[Text.UTF8Encoding]::new($true))
  $originalBytes = [Convert]::ToBase64String([IO.File]::ReadAllBytes($toml))
  '{"description":"other","hooks":{"Stop":[{"hooks":[{"type":"command","command":"other-tool"}]}]}}' |
    Set-Content -LiteralPath $hooks -Encoding utf8

  # Enabling adds only Kit entries and preserves the unrelated Hook and TOML bytes.
  $enabled = & $configure @selected -Action Enable -Presentation Manual
  Assert-Condition ($enabled.hookTrust -ceq 'review-required') 'Unexpected Hook trust outcome.'
  $current = Get-Content -LiteralPath $hooks -Raw | ConvertFrom-Json -AsHashtable
  Assert-Condition ($current.hooks.Stop.Count -eq 2) 'An existing Stop handler was lost.'
  Assert-Condition ($current.hooks.Stop[0].hooks[0].command -ceq 'other-tool') 'Wrong Stop handler.'
  foreach ($event in @('SessionStart','UserPromptSubmit','PreToolUse','PostToolUse',
      'SubagentStart','SubagentStop','Stop','Interrupt','SessionEnd')) {
    Assert-Condition ($current.hooks.Contains($event)) "Missing Hook $event"
    $handler = $current.hooks[$event][-1].hooks[0]
    Assert-Condition ($handler.async -ceq ($event -cne 'SessionEnd')) "Wrong scheduling for $event"
  }
  $ownershipSearch = @{
    LiteralPath=(Join-Path $agents 'codex-multi-agent/observer/v1')
    Recurse=$true; Filter='registration.json'
  }
  $ownership = @(Get-ChildItem @ownershipSearch)
  Assert-Condition ($ownership.Count -eq 1) 'Expected one scoped registration.'
  $settingsPath = Join-Path $ownership[0].DirectoryName 'config.json'
  $settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
  Assert-Condition ($settings.enabled -and $settings.presentation -ceq 'manual') 'Wrong Observer settings.'
  Assert-Condition ([IO.Path]::IsPathFullyQualified($settings.home)) 'Observer store path is not absolute.'

  # Execute the registered Hook against a disposable fixture to check argv quoting.
  $command = $current.hooks.Stop[-1].hooks[0].command
  if ($IsWindows) { $arguments = & ([scriptblock]::Create($command)) | ConvertFrom-Json }
  else { $arguments = & /bin/sh -c $command | ConvertFrom-Json }
  Assert-Condition ($arguments -ceq $settingsPath) 'The Hook did not receive exactly its configuration path.'
  Assert-Condition (-not (Test-Path -LiteralPath (Join-Path $codex 'hooks-state.json'))) 'Hook trust was written.'

  # Re-enabling updates presentation without duplicating records.
  $again = & $configure @selected -Action Enable -Presentation Auto
  $status = & $configure @selected -Action Status
  Assert-Condition ($again.action -ceq 'enabled' -and $status.presentation -ceq 'auto') 'Update failed.'
  # Registration proves exact settings, not Hook trust or a visible Desktop panel.
  Assert-Condition ($status.state -ceq 'registered' -and $status.hookCount -eq 9 -and
    $status.hookTrust -ceq 'not-verified' -and $status.panel -ceq 'not-verified' -and
    -not $status.dispatchSignals) 'Registration overstated runtime readiness.'

  # Dispatch opt-in switches delivery and cancellation to sync without modifying unrelated handlers.
  $signals = & $configure @selected -Action Enable -DispatchSignals -Presentation Auto
  $status = & $configure @selected -Action Status
  Assert-Condition ($signals.dispatchSignals -and $status.dispatchSignals) 'Dispatch opt-in was lost.'
  $dispatchHooks = Get-Content -LiteralPath $hooks -Raw | ConvertFrom-Json -AsHashtable
  foreach ($event in 'SubagentStop','PostToolUse','Stop','Interrupt','SessionEnd') {
    Assert-Condition (-not $dispatchHooks.hooks[$event][-1].hooks[0].async) "Dispatch $event is async."
  }
  Assert-Condition ($dispatchHooks.hooks.PreToolUse[-1].hooks[0].async -and
    $dispatchHooks.hooks.Stop[0].hooks[0].command -ceq 'other-tool') 'Opt-in changed an unrelated handler.'
  $preserved = & $configure @selected -Action Enable -Presentation Auto
  Assert-Condition ($preserved.dispatchSignals) 'Re-enabling silently removed existing dispatch opt-in.'
  $reset = & $configure @selected -Action Enable -DispatchSignals:$false -Presentation Auto
  $restoredHooks = Get-Content -LiteralPath $hooks -Raw | ConvertFrom-Json -AsHashtable
  $dispatchRestored = -not $reset.dispatchSignals -and $restoredHooks.hooks.Stop[-1].hooks[0].async
  Assert-Condition $dispatchRestored 'Explicit dispatch opt-out did not restore the advisory hook profile.'
  # An absent entry point breaks an otherwise intact registration.
  $entry = Join-Path $observer 'mcp.mjs'
  $saved = [IO.File]::ReadAllBytes($entry)
  [IO.File]::Delete($entry)
  Assert-Refused { & $configure @selected -Action Status } 'OBSERVER_RUNTIME:'
  [IO.File]::WriteAllBytes($entry,$saved)
  $oneBlock = [regex]::Matches([IO.File]::ReadAllText($toml),'\[mcp_servers.team_observer\]').Count
  Assert-Condition ($oneBlock -eq 1) 'Duplicate MCP entry.'
  # Trust metadata added by Codex is not an inline Hook definition. Status in any case is read-only.
  $boundBytes = [IO.File]::ReadAllBytes($toml)
  $boundToml = [IO.File]::ReadAllText($toml)
  $trustTable = "[hooks.state.'fixture']`ntrusted_hash = 'fixture'`n"
  $trustText = $boundToml + $trustTable
  [IO.File]::WriteAllText($toml,$trustText)
  foreach ($spelling in 'status','STATUS') {
    $checked = & $configure @selected -Action $spelling
    Assert-Condition ($checked.enabled -and [IO.File]::ReadAllText($toml) -ceq $trustText) 'Status altered the registration.'
  }
  $preview = & $configure @selected -Action Enable -WhatIf
  Assert-Condition ($preview.operation -ceq 'enable') 'Trust metadata blocked an update.'
  # Extra keys still apply after an end comment. Inline Hook definitions also need review.
  foreach ($suffix in @("# comment`nenabled = false`n", "[[hooks.Stop]]`n")) {
    [IO.File]::WriteAllText($toml, $boundToml + $suffix)
    Assert-Refused { & $configure @selected -Action Status } 'OBSERVER_CONFLICT:'
    Assert-Condition ([IO.File]::ReadAllText($toml) -ceq ($boundToml + $suffix)) 'Status rewrote TOML drift.'
  }
  [IO.File]::WriteAllBytes($toml,$boundBytes)
  # Reject settings the runtime cannot load, without coercing numbers, strings or oversized input.
  $validSettings = [IO.File]::ReadAllText($settingsPath)
  foreach ($bad in @($validSettings.Replace('"enabled": true','"enabled": 1'),
      $validSettings.Replace('"schema": 1','"schema": "1"'), ($validSettings + (' ' * 8193)))) {
    [IO.File]::WriteAllText($settingsPath,$bad)
    Assert-Refused { & $configure @selected -Action Status } 'OBSERVER_CONFLICT:'
    Assert-Condition ([IO.File]::ReadAllText($settingsPath) -ceq $bad) 'Status rewrote invalid settings.'
  }
  [IO.File]::WriteAllText($settingsPath,$validSettings)
  $unchangedHooks = [IO.File]::ReadAllText($hooks)
  $challenge = $unchangedHooks.Replace('async": true', 'async": false')
  [IO.File]::WriteAllText($hooks,$challenge)
  # A conflicting registration cannot be reported as enabled or silently repaired.
  $summary = & (Join-Path $repo 'scripts/observer-install-status.ps1') -CodexHome $codex -AgentsHome $agents
  Assert-Condition ($summary.state -ceq 'needs-attention' -and $null -eq $summary.enabled -and
    $summary.reason -ceq 'OBSERVER_CONFLICT') 'Install summary hid a conflicting Hook.'
  Assert-Refused { & $configure @selected -Action Disable } 'OBSERVER_CONFLICT:'
  Assert-Condition ([IO.File]::ReadAllText($hooks) -ceq $challenge) 'Conflict modified existing settings.'
  [IO.File]::WriteAllText($hooks,$unchangedHooks)

  # An older target with no Observer code must fail before affecting the selected homes.
  $legacy = Join-Path $scratch 'legacy source'
  $null = [IO.Directory]::CreateDirectory((Join-Path $legacy 'agents'))
  $null = [IO.Directory]::CreateDirectory((Join-Path $legacy 'skills/example'))
  '0.0.1' | Set-Content -LiteralPath (Join-Path $legacy 'VERSION')
  'description = "Example"' | Set-Content -LiteralPath (Join-Path $legacy 'agents/example.toml')
  'Example' | Set-Content -LiteralPath (Join-Path $legacy 'skills/example/SKILL.md')
  $pwsh = (Get-Process -Id $PID).Path
  $deployArguments = @('-NoProfile','-File',$deployer,'-Action','Deploy','-SourceRoot',$legacy,
    '-CodexHome',$codex,'-AgentsHome',$agents,'-WhatIf')
  $messages = & $pwsh @deployArguments 2>&1 | Out-String
  Assert-Condition ($LASTEXITCODE -ne 0 -and $messages.Contains('OBSERVER_ACTIVE:')) 'Legacy target was not blocked.'

  # Disable removes only Kit-owned entries and keeps saved observation data.
  $null = [IO.Directory]::CreateDirectory($settings.home)
  $retained = Join-Path $settings.home 'retained.txt'
  'history' | Set-Content -LiteralPath $retained
  $disabled = & $configure @selected -Action Disable
  Assert-Condition ($disabled.action -ceq 'disabled') 'Disable did not finish.'
  Assert-Condition ([IO.File]::Exists($retained)) 'Disable removed observation data.'
  Assert-Condition (-not [IO.File]::Exists($settingsPath)) 'Disable retained live Observer settings.'
  $received = [Convert]::ToBase64String([IO.File]::ReadAllBytes($toml))
  Assert-Condition ($received -ceq $originalBytes) 'Original TOML bytes were not preserved.'
  $remaining = Get-Content -LiteralPath $hooks -Raw | ConvertFrom-Json -AsHashtable
  Assert-Condition ($remaining.description -ceq 'other' -and $remaining.hooks.Count -eq 1 -and
    $remaining.hooks.Stop.Count -eq 1) 'Disable changed unrelated Hook config.'

  # Codex may append trust metadata after installation. Removing the MCP block must
  # leave the following table separate even when the initial file lacked a newline.
  $null = & $configure @selected -Action Enable
  [IO.File]::AppendAllText($toml,$trustTable)
  $null = & $configure @selected -Action Disable
  Assert-Condition ([IO.File]::ReadAllText($toml) -ceq ($original + "`n" + $trustTable)) 'Hook trust table lost its line boundary.'

  # Unowned MCP entries and inline Hook definitions require review before registration.
  "[mcp_servers.'team_observer']`ncommand = 'other'" | Set-Content -LiteralPath $toml
  Assert-Refused { & $configure @selected -Action Enable -WhatIf } 'OBSERVER_CONFLICT:'
  '[[hooks.Stop]]' | Set-Content -LiteralPath $toml
  Assert-Refused { & $configure @selected -Action Enable -WhatIf } 'OBSERVER_CONFLICT:'
  # Ambiguous Hook JSON is never rewritten through a lossy parse.
  [IO.File]::WriteAllText($toml,$original)
  '{"hooks":{},"hooks":{"Stop":[]}}' | Set-Content -LiteralPath $hooks -Encoding utf8
  Assert-Refused { & $configure @selected -Action Enable -WhatIf } 'OBSERVER_CONFIG:'
  Write-Output 'Team Observer registration checks passed.'
} finally {
  $resolved = [IO.Path]::GetFullPath($scratch)
  if ((Split-Path -Parent $resolved) -cne $base -or
      (Split-Path -Leaf $resolved) -notlike "observer install test '*") {
    throw 'Unexpected observer test cleanup path.'
  }
  if ([IO.Directory]::Exists($resolved)) { [IO.Directory]::Delete($resolved,$true) }
}
