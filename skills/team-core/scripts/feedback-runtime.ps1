# Manage local workflow feedback and optional routed user-feedback intake.
# Serialize each store's mutations across sessions to protect counts and state transitions.
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet(
    'Record', 'Maintain', 'SetCandidateState', 'UserFeedbackStatus',
    'SetUserFeedbackCapture', 'RecordUserEvent', 'UpdateUserEvent',
    'ListUserEvents', 'PromoteUserFeedback', 'SetUserFeedbackReceiver',
    'ClearUserFeedbackReceiver', 'GetUserFeedbackReceiver',
    'PrepareUserFeedbackDelivery', 'ReceiveUserFeedback'
  )]
  [string]$Action,
  [string]$InputPath,
  [string]$FeedbackHome,
  [string]$CandidateId,
  [ValidateSet('candidate', 'confirmed', 'applied', 'rejected')]
  [string]$CandidateState,
  [ValidateSet('enabled', 'disabled')]
  [string]$CaptureState,
  [string]$EventId,
  [string]$ProjectRoot,
  [string]$ReceiverThreadId,
  [string]$ReceiverHostId,
  [string]$ReceiverProjectId,
  [string]$SourceThreadId,
  [string]$ExpectedEventId,
  [int]$Limit = 50,
  [switch]$DeleteArchived,
  [switch]$ConfirmDeletion
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'platform-filesystem.ps1')
# Run and user-event validation share primary workflows. Adapters remain event-only.
$primaryFeedbackWorkflows = @('team-dev', 'team-plan', 'team-debug', 'team-review', 'team-improve')
. (Join-Path $PSScriptRoot 'feedback-user-events.ps1')
. (Join-Path $PSScriptRoot 'feedback-receiver.ps1')

function Get-DefaultFeedbackHome {
  $skillDirectory = Split-Path -Parent $PSScriptRoot
  $skillsDirectory = Split-Path -Parent $skillDirectory
  $agentsHome = Split-Path -Parent $skillsDirectory
  return Join-Path $agentsHome 'codex-multi-agent'
}

function Get-UtcTimestamp { return (Get-Date).ToUniversalTime().ToString('o') }

# Hold an OS-owned handle for the complete action, including retention. A leftover
# lock filename is harmless after a crash; never delete it to steal a live lock.
function Enter-FeedbackStoreLock {
  param([Parameter(Mandatory = $true)][string]$Store)
  Assert-TeamPlainPath $Store
  New-Item -ItemType Directory -Force -Path $Store | Out-Null
  $path = Resolve-TeamContainedPath $Store '.feedback.lock'
  $waiting = [Diagnostics.Stopwatch]::StartNew()
  while ($true) {
    Assert-TeamPlainPath $path
    if (Test-Path -LiteralPath $path -PathType Container) { throw 'FEEDBACK_LOCK: Lock path must be a plain file.' }
    try {
      return [IO.File]::Open($path, [IO.FileMode]::OpenOrCreate,
        [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    } catch [IO.IOException] {
      if ($waiting.Elapsed.TotalSeconds -ge 30) {
        throw 'FEEDBACK_LOCK: Store is busy or unavailable; no feedback action was applied.'
      }
      Start-Sleep -Milliseconds 25
    }
  }
}

function Write-AtomicJson {
  param([Parameter(Mandatory = $true)][string]$Path, [Parameter(Mandatory = $true)]$Value)
  $directory = Split-Path -Parent $Path
  Assert-TeamPlainPath $Path
  New-Item -ItemType Directory -Force -Path $directory | Out-Null
  $temporaryPath = Join-Path $directory ('.' + [Guid]::NewGuid().ToString('N') + '.tmp')
  try {
    $Value | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $temporaryPath -Encoding utf8 -NoNewline
    Assert-TeamPlainPath $Path
    [IO.File]::Move($temporaryPath, $Path, $true)
  } finally {
    if (Test-Path -LiteralPath $temporaryPath) { Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue }
  }
}

function Get-HashId {
  param([Parameter(Mandatory = $true)][string]$Value)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Value)
  return Get-TeamSha256Hex $bytes
}

function Assert-RunPayload {
  param([Parameter(Mandatory = $true)]$Payload)
  $required = @('schemaVersion', 'workflow', 'objective', 'projectPathDigest', 'acceptanceChecks', 'verification', 'status', 'rework', 'remainingRisks')
  foreach ($field in $required) {
    if ($null -eq $Payload.$field) { throw "Run payload is missing required field: $field" }
  }
  if ([int]$Payload.schemaVersion -ne 1) { throw 'Run payload schemaVersion must be 1.' }
  if ($primaryFeedbackWorkflows -notcontains [string]$Payload.workflow) { throw 'Run payload has an unsupported workflow.' }
  if (@('passed', 'completed_with_risk', 'blocked', 'failed') -notcontains [string]$Payload.status) { throw 'Run payload has an unsupported status.' }
  if ([string]::IsNullOrWhiteSpace([string]$Payload.objective)) { throw 'Run payload objective must not be empty.' }
  if ([string]$Payload.projectPathDigest -match '(^[a-zA-Z]:[\\/]|^/|^~|\\\\)') { throw 'projectPathDigest must be redacted and must not be an absolute path.' }
  if ($null -eq $Payload.rework.count -or [int]$Payload.rework.count -lt 0) { throw 'Run payload rework.count must be a non-negative integer.' }
}

function Get-DerivedSignals {
  param([Parameter(Mandatory = $true)]$Payload)
  $signals = New-Object System.Collections.Generic.List[object]
  foreach ($verification in @($Payload.verification)) {
    if (@('failed', 'unavailable') -contains [string]$verification.result) {
      $signals.Add([PSCustomObject]@{ key = 'verification-gap'; category = 'verification'; summary = 'A planned verification check failed or was unavailable.' })
      break
    }
  }
  if ([int]$Payload.rework.count -ge 2) { $signals.Add([PSCustomObject]@{ key = 'repeat-rework'; category = 'workflow'; summary = 'The task required two or more rework passes.' }) }
  if (@($Payload.remainingRisks).Count -gt 0) { $signals.Add([PSCustomObject]@{ key = 'remaining-risk'; category = 'risk'; summary = 'The task closed with an explicit remaining risk.' }) }
  if (@('blocked', 'failed') -contains [string]$Payload.status) { $signals.Add([PSCustomObject]@{ key = 'workflow-' + [string]$Payload.status; category = 'outcome'; summary = 'The workflow closed as ' + [string]$Payload.status + '.' }) }
  foreach ($signal in @($Payload.candidateSignals | Where-Object { $null -ne $_ })) {
    if ([string]::IsNullOrWhiteSpace([string]$signal.key) -or [string]::IsNullOrWhiteSpace([string]$signal.category) -or [string]::IsNullOrWhiteSpace([string]$signal.summary)) {
      throw 'Every candidateSignals entry needs key, category, and summary.'
    }
    if ([string]$signal.key -like 'user-feedback:*') {
      throw 'The user-feedback candidate namespace is reserved for explicit promotion.'
    }
    $signals.Add([PSCustomObject]@{ key = [string]$signal.key; category = [string]$signal.category; summary = [string]$signal.summary })
  }
  return @($signals | Group-Object key | ForEach-Object { $_.Group[0] })
}

function Invoke-Maintenance {
  param([Parameter(Mandatory = $true)][string]$FeedbackStore, [switch]$AllowDeletion)
  $runsDirectory = Resolve-TeamContainedPath $FeedbackStore 'runs'
  $archiveDirectory = Resolve-TeamContainedPath $FeedbackStore 'archive/runs'
  $cutoff = (Get-Date).ToUniversalTime().AddDays(-90)
  $archived = 0
  if (Test-Path -LiteralPath $runsDirectory) {
    Get-ChildItem -LiteralPath $runsDirectory -Filter '*.json' -File | ForEach-Object {
      Assert-TeamPlainPath $_.FullName
      if ($_.LastWriteTimeUtc -lt $cutoff) {
        New-Item -ItemType Directory -Force -Path $archiveDirectory | Out-Null
        $archivePath = Resolve-TeamContainedPath $FeedbackStore ('archive/runs/' + $_.Name)
        Move-Item -LiteralPath $_.FullName -Destination $archivePath -Force
        $archived++
      }
    }
  }

  $deletionCutoff = (Get-Date).ToUniversalTime().AddDays(-180)
  $eligible = @()
  if (Test-Path -LiteralPath $archiveDirectory) {
    $eligible = @(Get-ChildItem -LiteralPath $archiveDirectory -Filter '*.json' -File | Where-Object {
      Assert-TeamPlainPath $_.FullName
      $_.LastWriteTimeUtc -lt $deletionCutoff
    })
  }
  $deleted = 0
  if ($AllowDeletion) {
    foreach ($file in $eligible) {
      if ($PSCmdlet.ShouldProcess($file.FullName, 'Permanently delete archived feedback record')) {
        Remove-Item -LiteralPath $file.FullName -Force
        $deleted++
      }
    }
  }
  return [PSCustomObject]@{ archived = $archived; eligibleForDeletion = $eligible.Count; deleted = $deleted }
}

if ([string]::IsNullOrWhiteSpace($FeedbackHome)) { $FeedbackHome = Get-DefaultFeedbackHome }
$FeedbackHome = Get-TeamCanonicalRoot $FeedbackHome -AllowMissing

$storeLock = $null
try {
switch ($Action) {
  'Record' {
    if ([string]::IsNullOrWhiteSpace($InputPath) -or -not (Test-Path -LiteralPath $InputPath)) { throw 'Record requires an existing -InputPath.' }
    $payload = Get-Content -LiteralPath $InputPath -Raw | ConvertFrom-Json -ErrorAction Stop
    Assert-RunPayload -Payload $payload
    # Validate every optional signal before changing the store or a candidate.
    $signals = @(Get-DerivedSignals -Payload $payload)
    $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
    $runId = [Guid]::NewGuid().ToString('N')
    $record = [ordered]@{
      schemaVersion = 1; id = $runId; recordedAt = Get-UtcTimestamp; workflow = [string]$payload.workflow
      projectPathDigest = [string]$payload.projectPathDigest; objective = [string]$payload.objective
      acceptanceChecks = @($payload.acceptanceChecks); verification = @($payload.verification)
      status = [string]$payload.status; rework = $payload.rework; remainingRisks = @($payload.remainingRisks)
      feedbackCandidateIds = @()
    }
    foreach ($signal in $signals) {
      $candidateId = Get-HashId -Value ([string]$signal.key)
      $candidatePath = Resolve-TeamContainedPath $FeedbackHome ('feedback/candidates/' + $candidateId + '.json')
      if (Test-Path -LiteralPath $candidatePath) {
        $candidate = Get-Content -LiteralPath $candidatePath -Raw | ConvertFrom-Json -ErrorAction Stop
        $candidate.count = [int]$candidate.count + 1
        $candidate.lastObservedAt = Get-UtcTimestamp
        if (@($candidate.runIds) -notcontains $runId) { $candidate.runIds = @($candidate.runIds) + @($runId) }
      } else {
        $candidate = [ordered]@{ schemaVersion = 1; id = $candidateId; key = [string]$signal.key; category = [string]$signal.category; summary = [string]$signal.summary; state = 'candidate'; firstObservedAt = Get-UtcTimestamp; lastObservedAt = Get-UtcTimestamp; count = 1; runIds = @($runId) }
      }
      Write-AtomicJson -Path $candidatePath -Value $candidate
      $record.feedbackCandidateIds += $candidateId
    }
    $runPath = Resolve-TeamContainedPath $FeedbackHome ('runs/' + $record.recordedAt.Replace(':', '').Replace('-', '').Replace('.', '') + '-' + $runId + '.json')
    Write-AtomicJson -Path $runPath -Value $record
    $maintenance = Invoke-Maintenance -FeedbackStore $FeedbackHome
    [PSCustomObject]@{ action = 'recorded'; runId = $runId; candidateCount = @($record.feedbackCandidateIds).Count; maintenance = $maintenance } | ConvertTo-Json -Depth 5
  }
  'Maintain' {
    if ($DeleteArchived -and -not $ConfirmDeletion) { throw 'Permanent deletion requires both -DeleteArchived and -ConfirmDeletion after direct user approval.' }
    # An absent store has nothing to maintain; keep that operation write-free.
    if (Test-Path -LiteralPath $FeedbackHome) { $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome }
    $maintenance = Invoke-Maintenance -FeedbackStore $FeedbackHome -AllowDeletion:$DeleteArchived
    [PSCustomObject]@{ action = 'maintained'; maintenance = $maintenance } | ConvertTo-Json -Depth 4
  }
  'SetCandidateState' {
    if ([string]::IsNullOrWhiteSpace($CandidateId) -or [string]::IsNullOrWhiteSpace($CandidateState)) { throw 'SetCandidateState requires -CandidateId and -CandidateState.' }
    $candidateName = Normalize-TeamRelativePath ($CandidateId + '.json')
    if ($candidateName.Contains('/')) { throw 'SetCandidateState requires a single candidate filename.' }
    $candidatePath = Resolve-TeamContainedPath $FeedbackHome ('feedback/candidates/' + $candidateName)
    if (-not (Test-Path -LiteralPath $candidatePath)) { throw "Candidate not found: $CandidateId" }
    $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
    Assert-TeamPlainPath $candidatePath
    $candidate = Get-Content -LiteralPath $candidatePath -Raw | ConvertFrom-Json -ErrorAction Stop
    $candidate.state = $CandidateState
    $candidate | Add-Member -NotePropertyName lastUpdatedAt -NotePropertyValue (Get-UtcTimestamp) -Force
    Write-AtomicJson -Path $candidatePath -Value $candidate
    [PSCustomObject]@{ action = 'candidate_state_updated'; candidateId = $CandidateId; state = $CandidateState } | ConvertTo-Json
  }
  'UserFeedbackStatus' {
    @{ enabled = (Get-UserFeedbackEnabled $FeedbackHome) } | ConvertTo-Json
  }
  'SetUserFeedbackCapture' {
    if (-not $CaptureState) {
      throw 'SetUserFeedbackCapture requires -CaptureState enabled or disabled.'
    }
    $enabled = $CaptureState -eq 'enabled'
    if (-not $PSCmdlet.ShouldProcess('local feedback store', "Set capture $CaptureState")) {
      @{ action = 'what_if'; enabled = (Get-UserFeedbackEnabled $FeedbackHome) } |
        ConvertTo-Json
      break
    }
    if (-not $enabled -and -not (Test-Path -LiteralPath $FeedbackHome)) {
      @{ action = 'capture_state_updated'; enabled = $false } | ConvertTo-Json
      break
    }
    $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
    $settings = Resolve-TeamContainedPath $FeedbackHome 'feedback/user-feedback-settings.json'
    Write-AtomicJson -Path $settings -Value @{ schemaVersion = 1; enabled = $enabled }
    @{ action = 'capture_state_updated'; enabled = $enabled } | ConvertTo-Json
  }
  'GetUserFeedbackReceiver' {
    @{
      enabled = Get-UserFeedbackEnabled $FeedbackHome
      receiver = Get-UserFeedbackReceiverBinding $FeedbackHome
    } | ConvertTo-Json
  }
  'SetUserFeedbackReceiver' {
    $receiver = Read-UserFeedbackInput $InputPath
    Assert-UserFeedbackReceiverBinding $receiver
    if (-not $PSCmdlet.ShouldProcess('local feedback settings', 'Bind feedback collector chat')) {
      @{ action = 'what_if' } | ConvertTo-Json
      break
    }
    $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
    $bindingPath = Get-UserFeedbackReceiverPath $FeedbackHome
    Write-AtomicJson -Path $bindingPath -Value $receiver
    @{ action = 'receiver_configured'; receiver = $receiver } | ConvertTo-Json
  }
  'ClearUserFeedbackReceiver' {
    if (-not $PSCmdlet.ShouldProcess('local feedback settings', 'Clear feedback collector chat')) {
      @{ action = 'what_if' } | ConvertTo-Json
      break
    }
    $bindingPath = Get-UserFeedbackReceiverPath $FeedbackHome
    if (Test-Path -LiteralPath $bindingPath) {
      $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
      $bindingPath = Get-UserFeedbackReceiverPath $FeedbackHome
      if (Test-Path -LiteralPath $bindingPath -PathType Container) {
        throw 'USER_FEEDBACK_RECEIVER: Invalid receiver settings.'
      }
      if (Test-Path -LiteralPath $bindingPath -PathType Leaf) {
        Remove-Item -LiteralPath $bindingPath
      }
    }
    @{ action = 'receiver_cleared' } | ConvertTo-Json
  }
  'PrepareUserFeedbackDelivery' {
    New-UserFeedbackDelivery -ConsentStore $FeedbackHome -InputPath $InputPath |
      ConvertTo-Json -Depth 5
  }
  'ReceiveUserFeedback' {
    if ($WhatIfPreference) {
      @{ action = 'what_if' } | ConvertTo-Json
      break
    }
    $delivery = @{
      ConsentStore = $FeedbackHome
      InputPath = $InputPath
      ProjectRoot = $ProjectRoot
      ReceiverThreadId = $ReceiverThreadId
      ReceiverHostId = $ReceiverHostId
      ReceiverProjectId = $ReceiverProjectId
      SourceThreadId = $SourceThreadId
      ExpectedEventId = $ExpectedEventId
    }
    Receive-UserFeedbackDelivery @delivery | ConvertTo-Json
  }
  { $_ -in @('RecordUserEvent', 'UpdateUserEvent') } {
    if ($WhatIfPreference) {
      @{ action = 'what_if' } | ConvertTo-Json
      break
    }
    Save-UserFeedbackEvent -Store $FeedbackHome -InputPath $InputPath -EventId $EventId `
      -Update:($Action -eq 'UpdateUserEvent') | ConvertTo-Json
  }
  'ListUserEvents' {
    Get-UserFeedbackEvents -Store $FeedbackHome -Limit $Limit | ConvertTo-Json -Depth 6
  }
  'PromoteUserFeedback' {
    $promotion = Read-UserFeedbackPromotion -InputPath $InputPath
    if (-not $PSCmdlet.ShouldProcess('local feedback store', 'Promote linked user feedback')) {
      @{ action = 'what_if' } | ConvertTo-Json
      break
    }
    if (-not (Test-Path -LiteralPath $FeedbackHome)) {
      throw 'USER_FEEDBACK: A promoted event does not exist.'
    }
    $storeLock = Enter-FeedbackStoreLock -Store $FeedbackHome
    Save-UserFeedbackCandidate -Store $FeedbackHome -Promotion $promotion | ConvertTo-Json
  }
}
} finally {
  if ($null -ne $storeLock) { $storeLock.Dispose() }
}
