# Explicit user configuration for the optional observation service.
#requires -Version 7.0
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param(
  [ValidateSet('Enable','Disable','Status')][string]$Action = 'Status',
  [ValidateSet('Auto','Manual','Off')][string]$Presentation = 'Auto',
  [switch]$DispatchSignals,
  [string]$CodexHome = (Join-Path $HOME '.codex'),
  [string]$AgentsHome = (Join-Path $HOME '.agents'),
  [string]$NodePath
)

$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$begin = '# codex-multi-agent:team-observer:begin'
$end = '# codex-multi-agent:team-observer:end'
$events = @('SessionStart','UserPromptSubmit','PreToolUse','PostToolUse',
  'SubagentStart','SubagentStop','Stop','Interrupt','SessionEnd')
$synchronousDispatchEvents = @('SubagentStop','PostToolUse','Stop','Interrupt','SessionEnd')
$observerRelative = 'skills/team-core/runtime/task-board/src/observer'
$CodexHome = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath($CodexHome))
$AgentsHome = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath($AgentsHome))
foreach ($selected in @($CodexHome,$AgentsHome)) {
  if ($selected -eq [IO.Path]::GetPathRoot($selected) -or $selected -eq $HOME) {
    throw 'OBSERVER_PATH: Select dedicated Codex and Agents home directories.'
  }
}
$comparison = if ($IsWindows) { [StringComparison]::OrdinalIgnoreCase }
  else { [StringComparison]::Ordinal }
$separator = [IO.Path]::DirectorySeparatorChar
if ([string]::Equals($CodexHome,$AgentsHome,$comparison) -or
    $CodexHome.StartsWith($AgentsHome + $separator,$comparison) -or
    $AgentsHome.StartsWith($CodexHome + $separator,$comparison)) {
  throw 'OBSERVER_PATH: Codex and Agents homes must be distinct and non-overlapping.'
}
$identity = if ($IsWindows) { $CodexHome.ToUpperInvariant() } else { $CodexHome }
$digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData(
  $utf8.GetBytes($identity))).ToLowerInvariant()
$managerRoot = Join-Path $AgentsHome 'codex-multi-agent'
$observerRoot = Join-Path $managerRoot "observer/v1/$digest"
$pendingDeployment = Join-Path $managerRoot 'pending.json'
$config = Join-Path $observerRoot 'config.json'
$data = Join-Path $observerRoot 'data'
$receipt = Join-Path $observerRoot 'registration.json'
$toml = Join-Path $CodexHome 'config.toml'
$hooks = Join-Path $CodexHome 'hooks.json'
$mcpEntry = Join-Path $AgentsHome "$observerRelative/mcp.mjs"
$hookEntry = Join-Path $AgentsHome "$observerRelative/hook.mjs"

function Assert-ObserverPlainPath([string]$Path) {
  for ($cursor = [IO.Path]::GetFullPath($Path); $cursor;
       $cursor = [IO.Path]::GetDirectoryName($cursor)) {
    $item = Get-Item -LiteralPath $cursor -Force -ErrorAction SilentlyContinue
    if ($item -and (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.LinkType)) {
      throw 'OBSERVER_PATH: Linked files and directories are unsupported.'
    }
  }
}

function Read-ObserverText([string]$Path) {
  Assert-ObserverPlainPath $Path
  if ([IO.Directory]::Exists($Path)) { throw 'OBSERVER_PATH: Expected a file.' }
  if (-not [IO.File]::Exists($Path)) { return $null }
  return $utf8.GetString([IO.File]::ReadAllBytes($Path))
}

function Assert-ObserverUniqueJsonKeys([Text.Json.JsonElement]$Element) {
  if ($Element.ValueKind -eq [Text.Json.JsonValueKind]::Object) {
    $keys = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($property in $Element.EnumerateObject()) {
      if (-not $keys.Add($property.Name)) { throw 'Duplicate JSON key.' }
      Assert-ObserverUniqueJsonKeys $property.Value
    }
  } elseif ($Element.ValueKind -eq [Text.Json.JsonValueKind]::Array) {
    foreach ($item in $Element.EnumerateArray()) { Assert-ObserverUniqueJsonKeys $item }
  }
}

function Convert-ObserverJson([string]$Content) {
  $inputText = $Content.TrimStart([char]0xFEFF)
  try {
    $document = [Text.Json.JsonDocument]::Parse($inputText)
    try { Assert-ObserverUniqueJsonKeys $document.RootElement }
    finally { $document.Dispose() }
    $options = @{AsHashtable=$true; Depth=40}
    if ((Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')) {
      $options.DateKind = 'String'
    } elseif ($inputText -match '"\d{4}-\d{2}-\d{2}T') {
      throw 'Older PowerShell can convert timestamp-shaped JSON strings to dates.'
    }
    $object = $inputText | ConvertFrom-Json @options
  }
  catch { throw 'OBSERVER_CONFIG: Invalid JSON; inspect before changing registration.' }
  if ($object -isnot [Collections.IDictionary]) { throw 'OBSERVER_CONFIG: Expected a JSON object.' }
  return $object
}

function Format-ObserverJson($Value) {
  return ($Value | ConvertTo-Json -Depth 40) + "`n"
}

# JSON string escaping is compatible with TOML basic strings for portable path characters.
function Format-ObserverTomlString([string]$Value) {
  if ($Value -match '[\x00-\x1f\x7f]') { throw 'OBSERVER_PATH: Control characters in path.' }
  return ConvertTo-Json -InputObject $Value -Compress
}

function New-ObserverBlock([string]$Node) {
  $command = Format-ObserverTomlString $Node
  $entryArg = Format-ObserverTomlString $mcpEntry
  $configArg = Format-ObserverTomlString $config
  return @('', '', $begin, '[mcp_servers.team_observer]', "command = $command",
    "args = [$entryArg, $configArg]", $end, '') -join "`n"
}

function New-ObserverHookGroup([string]$Node, [string]$Event, [bool]$DispatchEnabled) {
  $quoted = foreach ($value in @($Node,$hookEntry,$config)) {
    if ($value -match '[\x00-\x1f\x7f]') { throw 'OBSERVER_PATH: Control characters in path.' }
    if ($IsWindows) {
      # Native Windows Codex command hooks run in a PowerShell session shell.
      if ($value -match '[&|<>^%\u2018-\u201b]') {
        throw 'OBSERVER_PATH: The Windows Hook path contains unsupported shell characters.'
      }
      "'" + $value.Replace("'", "''") + "'"
    } else {
      # Bourne-compatible single-quote termination and continuation.
      $literalQuote = "'" + '"' + "'" + '"' + "'"
      "'" + $value.Replace("'", $literalQuote) + "'"
    }
  }
  $command = $quoted -join ' '
  if ($IsWindows) { $command = '& ' + $command }
  # Background output may reach a later turn and cannot continue a Stop event.
  $async = $Event -cne 'SessionEnd' -and
    (-not $DispatchEnabled -or $Event -cnotin $synchronousDispatchEvents)
  return [ordered]@{ hooks = @([ordered]@{
    type='command'; command=$command; async=$async
    timeout=if ($Event -ceq 'Interrupt') { 1 } else { 3 }
  }) }
}

function Test-ObserverOwnGroup($Candidate, $Expected) {
  if ($Candidate -isnot [Collections.IDictionary] -or $Candidate.Count -ne 1 -or
      $Candidate.hooks -isnot [array] -or $Candidate.hooks.Count -ne 1) { return $false }
  $handler = $Candidate.hooks[0]
  if ($handler -isnot [Collections.IDictionary] -or
      $handler.Count -ne $Expected.hooks[0].Count) { return $false }
  foreach ($key in $Expected.hooks[0].Keys) {
    $value = $Expected.hooks[0][$key]
    $actual = $handler[$key]
    $sameType = $null -ne $actual -and ($actual.GetType() -eq $value.GetType() -or
      ($value -is [int] -and $actual -is [long]))
    if (-not $sameType -or $actual -cne $value) { return $false }
  }
  return $true
}

function Write-ObserverText([string]$Path, $Before, $After) {
  if ([object]::Equals($Before,$After)) { return }
  if (-not [object]::Equals((Read-ObserverText $Path),$Before)) {
    throw 'OBSERVER_CHANGED: A configuration file changed during registration.'
  }
  if ($null -eq $After) {
    [IO.File]::Delete($Path)
    return
  }
  $parent = Split-Path -Parent $Path
  $null = [IO.Directory]::CreateDirectory($parent)
  $temporary = $null
  try {
    # A temporary may contain existing Codex settings. Restrict it before writing.
    if ($IsWindows) {
      $temporary = Join-Path $parent ('.team-observer-' + [guid]::NewGuid().ToString('N') + '.tmp')
      $acl = if ($null -ne $Before) {
        [IO.FileSystemAclExtensions]::GetAccessControl([IO.FileInfo]::new($Path))
      } else {
        $security = [Security.AccessControl.FileSecurity]::new()
        $user = [Security.Principal.WindowsIdentity]::GetCurrent().User
        $security.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
          $user, [Security.AccessControl.FileSystemRights]::FullControl, 'Allow'))
        $security
      }
      $acl.SetAccessRuleProtection($true, $true)
      $stream = [IO.FileSystemAclExtensions]::Create([IO.FileInfo]::new($temporary),
        [IO.FileMode]::CreateNew, [Security.AccessControl.FileSystemRights]::Write,
        [IO.FileShare]::None, 4096, [IO.FileOptions]::None, $acl)
    } else {
      $temporary = & /usr/bin/mktemp (Join-Path $parent '.team-observer-XXXXXXXXXXXX')
      if ($LASTEXITCODE -ne 0 -or -not $temporary) {
        throw 'OBSERVER_CONFIG: Could not create a private temporary configuration.'
      }
      $stream = [IO.File]::Open($temporary,[IO.FileMode]::Open,
        [IO.FileAccess]::Write,[IO.FileShare]::None)
    }
    try {
      $stream.Write($utf8.GetBytes($After))
      $stream.Flush($true)
    } finally { $stream.Dispose() }
    if (-not [object]::Equals((Read-ObserverText $Path),$Before)) {
      throw 'OBSERVER_CHANGED: A configuration file changed during registration.'
    }
    if ($null -ne $Before -and $IsWindows) {
      [IO.File]::Replace($temporary, $Path, [NullString]::Value)
    } else {
      [IO.File]::Move($temporary, $Path, ($null -ne $Before))
    }
  } finally {
    if ($temporary) { [IO.File]::Delete($temporary) }
  }
}

foreach ($selected in @($CodexHome,$AgentsHome,$observerRoot,$data)) {
  Assert-ObserverPlainPath $selected
}
$oldReceipt = Read-ObserverText $receipt
$oldConfig = Read-ObserverText $config
$oldToml = Read-ObserverText $toml
$oldHooks = Read-ObserverText $hooks
$owned = if ($null -ne $oldReceipt) { Convert-ObserverJson $oldReceipt } else { $null }
$hookDocument = if ($null -ne $oldHooks) { Convert-ObserverJson $oldHooks } else { [ordered]@{} }
$alreadyHadHookProperty = $hookDocument.Contains('hooks')
if ($hookDocument.Contains('hooks') -and $hookDocument.hooks -isnot [Collections.IDictionary]) {
  throw 'OBSERVER_CONFIG: hooks.json hooks must be an object.'
}
if (-not $hookDocument.Contains('hooks')) { $hookDocument.hooks = [ordered]@{} }
$oldBlock = $null
$otherToml = $oldToml
$settings = $null
$previousDispatch = $false
if ($owned) {
  if ($owned.schema -ne 1 -or $owned.node -isnot [string] -or
      -not [IO.Path]::IsPathFullyQualified($owned.node)) {
    throw 'OBSERVER_CONFIG: Invalid Kit registration receipt.'
  }
  if ($owned.Contains('dispatchSignals')) {
    if ($owned.dispatchSignals -isnot [bool] -or -not $owned.dispatchSignals) {
      throw 'OBSERVER_CONFIG: Invalid dispatch registration receipt.'
    }
    $previousDispatch = $true
  }
  $oldBlock = New-ObserverBlock $owned.node
  $blockIndex = if ($null -eq $oldToml) { -1 } else {
    $oldToml.IndexOf($oldBlock, [StringComparison]::Ordinal)
  }
  if ($blockIndex -lt 0 -and $oldToml) {
    $oldBlock = $oldBlock.Replace("`n","`r`n")
    $blockIndex = $oldToml.IndexOf($oldBlock, [StringComparison]::Ordinal)
  }
  if ($blockIndex -lt 0) { throw 'OBSERVER_CONFLICT: The managed MCP block was changed.' }
  # An end marker is a comment, not a TOML table boundary. A following key
  # could disable the server or move into a different table during removal.
  $tail = $oldToml.Substring($blockIndex + $oldBlock.Length)
  $first = $tail -split "\r?\n" | Where-Object { $_ -notmatch '^\s*(?:#|$)' } | Select-Object -First 1
  if ($first -and $first -notmatch '^\s*\[') {
    throw 'OBSERVER_CONFLICT: Extra settings follow the managed MCP block.'
  }
  # Keep a following table on its own line even when the original file had no final newline.
  $prefix = $oldToml.Substring(0, $blockIndex)
  if ($prefix -and $tail -and -not $prefix.EndsWith("`n") -and $tail -notmatch '^\r?\n') {
    $prefix += "`n"
  }
  $otherToml = $prefix + $tail
  foreach ($event in $events) {
    $expected = New-ObserverHookGroup $owned.node $event $previousDispatch
    $groups = $hookDocument.hooks[$event]
    $matches = @($groups | Where-Object { Test-ObserverOwnGroup $_ $expected })
    if ($groups -isnot [array] -or $matches.Count -ne 1) {
      throw 'OBSERVER_CONFLICT: A managed Hook definition was changed or duplicated.'
    }
    $remaining = @($groups | Where-Object { -not (Test-ObserverOwnGroup $_ $expected) })
    if ($remaining.Count) { $hookDocument.hooks[$event] = $remaining }
    else { $hookDocument.hooks.Remove($event) }
  }
  if ($null -eq $oldConfig) { throw 'OBSERVER_CONFLICT: Managed observer settings are missing.' }
  if ($utf8.GetByteCount($oldConfig) -gt 8192) { throw 'OBSERVER_CONFLICT: Oversized observer settings.' }
  $settings = Convert-ObserverJson $oldConfig
  $expectedSettingsCount = if ($previousDispatch) { 5 } else { 4 }
  if ($settings.Count -ne $expectedSettingsCount -or
      $settings.Contains('dispatchSignals') -ne $previousDispatch -or
      ($previousDispatch -and
        ($settings.dispatchSignals -isnot [bool] -or -not $settings.dispatchSignals)) -or
      $settings.schema -isnot [long] -or $settings.schema -ne 1 -or
      $settings.enabled -isnot [bool] -or -not $settings.enabled -or
      $settings.home -isnot [string] -or $settings.home -cne $data -or
      $settings.presentation -isnot [string] -or $settings.presentation -cnotin 'auto','manual','off') {
    throw 'OBSERVER_CONFLICT: Managed observer settings were changed.'
  }
} elseif ($null -ne $oldConfig) {
  throw 'OBSERVER_CONFLICT: Unowned observer settings already exist.'
}

# Refuse competing declarations, including quoted keys and escaped basic-string keys.
$normalizedToml = [regex]::Replace($otherToml ?? '', '\\(?:u([0-9a-fA-F]{4})|U00([0-9a-fA-F]{6}))', {
  param($match)
  $digits = if ($match.Groups[1].Success) { $match.Groups[1].Value } else { $match.Groups[2].Value }
  $codepoint = [Convert]::ToInt32($digits, 16)
  if ($codepoint -lt 128) { return [string][char]$codepoint }
  return $match.Value
})
$remainingHookText = Format-ObserverJson $hookDocument
if ($normalizedToml -match 'team_observer|codex-multi-agent:team-observer:|mcp_servers["'']?\s*=' -or
    $remainingHookText -match 'task-board[/\\]+src[/\\]+observer[/\\]+hook\.mjs') {
  throw 'OBSERVER_CONFLICT: A competing MCP or Hook registration needs manual review.'
}
# Codex writes [hooks.state.<key>] after review. Preserve those trust records
# while rejecting actual inline definitions competing with the managed hooks.json.
if (($Action -eq 'Enable' -or ($owned -and $Action -eq 'Status')) -and
    ($normalizedToml -match '(?m)^\s*\[+\s*["'']?hooks["'']?\s*(?!\s*\.\s*["'']?state["'']?\s*[.\]])[.\]]' -or
     $normalizedToml -match '(?m)^\s*["'']?hooks["'']?\s*[.=]')) {
  throw 'OBSERVER_CONFLICT: User hooks are declared in TOML. Use a single hook configuration format.'
}
if ($Action -eq 'Status') {
  if (-not $owned) {
    return @{ action='status'; state='disabled'; enabled=$false; presentation=$null
      hookCount=0; hookTrust='not-applicable'; panel='disabled'; dispatchSignals=$false
      message='Team Observer is disabled. Automatic display is unavailable. Use -EnableObserver to opt in.' }
  }
  # Check the recorded runtime and entry points without launching a user command.
  foreach ($path in @($owned.node,$mcpEntry,$hookEntry)) {
    if (-not [IO.Path]::IsPathFullyQualified($path) -or -not [IO.File]::Exists($path)) {
      throw 'OBSERVER_RUNTIME: A registered executable or Observer entry point is missing.'
    }
  }
  $display = switch ($settings.presentation) {
    'auto'   { 'Automatic display is requested for eligible tasks.' }
    'manual' { 'Display requires a manual request.' }
    'off'    { 'Display is off. Collection remains configured.' }
  }
  return @{ action='status'; state='registered'; enabled=$true; presentation=$settings.presentation
    hookCount=$events.Count; hookTrust='not-verified'; panel='not-verified'
    dispatchSignals=$previousDispatch
    message="Team Observer registered ($($settings.presentation)). $display Check Hook trust in Codex and verify activity in a new session." }
}
if ($Action -eq 'Disable' -and -not $owned) { return @{ action='already-disabled' } }
if ($Action -eq 'Enable') {
  Assert-ObserverPlainPath $pendingDeployment
  if (Test-Path -LiteralPath $pendingDeployment) {
    throw 'OBSERVER_RUNTIME: Finish recovering the pending Kit deployment before registering.'
  }
  foreach ($event in $events) {
    if ($hookDocument.hooks.Contains($event) -and $hookDocument.hooks[$event] -isnot [array]) {
      throw 'OBSERVER_CONFIG: Hook event groups must be arrays.'
    }
  }
}

$planned = if ($Action -eq 'Enable') { 'enable' } else { 'disable' }
$dispatchEnabled = $Action -eq 'Enable' -and $(
  if ($PSBoundParameters.ContainsKey('DispatchSignals')) { [bool]$DispatchSignals }
  else { $previousDispatch }
)
if (-not $PSCmdlet.ShouldProcess($CodexHome, "$planned the optional Team observer registration")) {
  return @{ action='preview'; operation=$planned; presentation=$Presentation.ToLowerInvariant()
    dispatchSignals=$dispatchEnabled }
}
if ($Action -eq 'Enable') {
  foreach ($entry in @($mcpEntry,$hookEntry)) {
    Assert-ObserverPlainPath $entry
    if (-not [IO.File]::Exists($entry)) { throw 'OBSERVER_RUNTIME: Install the observer-capable Kit first.' }
  }
  . (Join-Path $PSScriptRoot '../skills/team-core/scripts/board-runtime.ps1')
  $resolved = Resolve-BoardNode $AgentsHome $NodePath
  $node = $resolved.nodePath
  if (-not $node) { throw 'OBSERVER_RUNTIME: The supported Node runtime is missing.' }
  $newToml = $otherToml + (New-ObserverBlock $node)
  foreach ($event in $events) {
    $group = New-ObserverHookGroup $node $event $dispatchEnabled
    $hookDocument.hooks[$event] = @($hookDocument.hooks[$event] | Where-Object { $null -ne $_ }) + @($group)
  }
  $newHooks = Format-ObserverJson $hookDocument
  $nextSettings = [ordered]@{
    schema=1; enabled=$true; presentation=$Presentation.ToLowerInvariant(); home=$data
  }
  $nextReceipt = [ordered]@{
    schema=1; node=$node
    createdToml=if ($owned) { $owned.createdToml } else { $null -eq $oldToml }
    createdHooks=if ($owned) { $owned.createdHooks } else { $null -eq $oldHooks }
    createdHookProperty=if ($owned) { $owned.createdHookProperty } else { -not $alreadyHadHookProperty }
  }
  if ($dispatchEnabled) {
    $nextSettings.dispatchSignals = $true
    $nextReceipt.dispatchSignals = $true
  }
  $newConfig = Format-ObserverJson $nextSettings
  $newReceipt = Format-ObserverJson $nextReceipt
} else {
  $newToml = if (-not $owned.createdToml -or $otherToml.Length) { $otherToml } else { $null }
  if ($owned.createdHookProperty -and $hookDocument.hooks.Count -eq 0) {
    $hookDocument.Remove('hooks')
  }
  $createdEmptyHooks = $owned.createdHooks -and $hookDocument.Count -eq 0
  $newHooks = if (-not $createdEmptyHooks) { Format-ObserverJson $hookDocument } else { $null }
  $newConfig = $null
  $newReceipt = $null
}

# The lock serializes Kit configuration changes. Rollback compares current content first,
# preserving external configuration edits even when an optional registration fails.
$null = [IO.Directory]::CreateDirectory($observerRoot)
$lockPath = Join-Path $managerRoot 'deployment.lock'
Assert-ObserverPlainPath $lockPath
$lock = [IO.File]::Open($lockPath,[IO.FileMode]::OpenOrCreate,
  [IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
$configChange = @{path=$config; before=$oldConfig; after=$newConfig}
$changes = @(
  @{path=$toml; before=$oldToml; after=$newToml}
  @{path=$hooks; before=$oldHooks; after=$newHooks}
  @{path=$receipt; before=$oldReceipt; after=$newReceipt}
)
if ($Action -eq 'Enable') { $changes += $configChange }
else { $changes = @($configChange) + $changes }
$committed = [Collections.Generic.List[hashtable]]::new()
try {
  if ($Action -eq 'Enable' -and
      ((Test-Path -LiteralPath $pendingDeployment) -or
       -not [IO.File]::Exists($mcpEntry) -or -not [IO.File]::Exists($hookEntry))) {
    throw 'OBSERVER_RUNTIME: The installed payload changed before registration.'
  }
  foreach ($change in $changes) {
    Write-ObserverText $change.path $change.before $change.after
    $committed.Add($change)
  }
} catch {
  $rollbackFailed = $false
  for ($index = $committed.Count - 1; $index -ge 0; $index--) {
    $change = $committed[$index]
    try { Write-ObserverText $change.path $change.after $change.before }
    catch { $rollbackFailed = $true }
  }
  if ($rollbackFailed) {
    throw 'OBSERVER_RECOVERY: Registration was interrupted by an external edit; inspect before retry.'
  }
  throw
} finally { $lock.Dispose() }

if ($Action -eq 'Enable') {
  return @{ action='enabled'; presentation=$Presentation.ToLowerInvariant(); hookTrust='review-required'
    dispatchSignals=$dispatchEnabled }
}
return @{ action='disabled'; historyRetained=$true }
