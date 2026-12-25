# Optional Codex lifecycle adapter: bounded context only, never Board/configuration writes.
# Register and trust this exact hook separately; installation does not enable it.
#requires -Version 7.0
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
try {
  $buffer = [char[]]::new(4096)
  $body = [Text.StringBuilder]::new()
  while (($read = [Console]::In.Read($buffer, 0, $buffer.Length)) -gt 0) {
    if ($body.Length + $read -gt 262144) { throw 'Input limit' }
    $null = $body.Append($buffer, 0, $read)
  }
  $eventData = $body.ToString() | ConvertFrom-Json -AsHashtable
  if ($eventData -isnot [System.Collections.IDictionary]) { throw 'Invalid event' }
  $eventName = $eventData.hook_event_name
  if ($eventName -notin @('SessionStart', 'UserPromptSubmit')) {
    Write-Output '{}'
    exit 0
  }
  # Event data, prompt text, transcript paths and names are never copied into developer context.
  # A hook cannot decide user authorization or supply missing host/project identity.
  $context = 'Apply the Team development observer checkpoint in team-core/references/task-coordination.md on authorized execution or resume. Only the main Lead requests the view. Use legacy coordination when actual ownership or retained work requires it. Do not infer user authorization, open a second panel, or change configuration. A queued result does not confirm visibility. Preserve existing claims and evidence.'
  @{ hookSpecificOutput = @{ hookEventName = $eventName; additionalContext = $context } } |
    ConvertTo-Json -Depth 4 -Compress
} catch {
  # Never echo malformed hook input or exception details, which may contain user text/secrets.
  @{ continue = $true; systemMessage = 'Board checkpoint context could not be read; no Board or configuration was changed. Apply the task-coordination activation checkpoint using current trusted context.' } |
    ConvertTo-Json -Compress
}
