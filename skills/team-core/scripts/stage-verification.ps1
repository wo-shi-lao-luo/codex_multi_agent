# Create and validate schema2 acceptance packets and archive only after user acceptance
# or deferral. Authoring prompts aid coverage review; structural checks cannot prove it.
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][ValidateSet('Initialize', 'Validate', 'Archive')][string]$Action,
  [Parameter(Mandatory = $true)][string]$ProjectRoot,
  [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9][a-z0-9-]{0,79}$')][string]$StageSlug,
  [string]$StageTitle,
  [string]$BlueprintPath,
  # Optional read-only validation of an archived canonical packet; Initialize/Archive keep their paths.
  [string]$PacketPath,
  [switch]$RequireAutomatedEvidence
)

$ErrorActionPreference = 'Stop'
if ($RequireAutomatedEvidence -and $Action -ne 'Validate') {
  throw 'RequireAutomatedEvidence applies only to Validate.'
}
$script:UnverifiedValues = @('planned', 'not applicable', 'pending', 'blocked', 'failed', 'skipped', 'not run', 'unknown', 'n/a', 'tbd', 'required for non-test-first')
. (Join-Path $PSScriptRoot 'platform-filesystem.ps1')
$script:FinalManualStatuses = @('manual pending', 'manually verified', 'failed', 'deferred by user')
$script:Tracks = @('test-first', 'test-after', 'manual-or-environmental')
$script:RowStatuses = @('planned', 'written', 'failing as intended', 'passing', 'manual pending', 'manually verified', 'exception accepted')
$script:CoverageCategories = @('unit', 'integration', 'contract/API', 'E2E', 'regression', 'manual', 'component/UI', 'accessibility', 'visual regression', 'performance/load', 'security', 'compatibility', 'data migration/rollback', 'resilience/recovery', 'exploratory/usability')

function Get-StagePaths {
  param([Parameter(Mandatory = $true)][string]$Root, [Parameter(Mandatory = $true)][string]$Slug)
  $resolvedRoot = Get-TeamCanonicalRoot $Root
  $active = Resolve-TeamContainedPath $resolvedRoot 'docs/verification/active'
  [PSCustomObject]@{
    Root = $resolvedRoot
    Active = $active
    Packet = Resolve-TeamContainedPath $resolvedRoot ('docs/verification/active/' + $Slug + '.md')
    Archive = Resolve-TeamContainedPath $resolvedRoot 'docs/verification/archive'
  }
}

function Get-FinalManualStatus {
  param([Parameter(Mandatory = $true)][string]$Content, [Parameter(Mandatory = $true)][AllowEmptyCollection()][System.Collections.Generic.List[string]]$Errors)
  $matches = [regex]::Matches($Content, '(?mi)^Final manual status:\s*(.*?)\s*$')
  if ($matches.Count -ne 1) {
    $Errors.Add("Packet must contain exactly one 'Final manual status:' field; found $($matches.Count).")
    return $null
  }
  $status = $matches[0].Groups[1].Value.Trim().ToLowerInvariant()
  if ($script:FinalManualStatuses -notcontains $status) {
    $Errors.Add("Final manual status must be one of: $($script:FinalManualStatuses -join ', ').")
    return $null
  }
  return $status
}

function Get-MatrixRows {
  param([Parameter(Mandatory = $true)][string]$Content, [Parameter(Mandatory = $true)][AllowEmptyCollection()][System.Collections.Generic.List[string]]$Errors)
  $section = [regex]::Match($Content, '(?ms)^## TDD behavior matrix\s*\r?\n(?<body>.*?)(?=^## |\z)')
  if (-not $section.Success) {
    $Errors.Add("Packet is missing the '## TDD behavior matrix' section.")
    return [PSCustomObject]@{ Rows = @() }
  }
  $lines = @($section.Groups['body'].Value -split "`r?`n" | Where-Object { $_.Trim().StartsWith('|') })
  if ($lines.Count -lt 3) {
    $Errors.Add('TDD behavior matrix must contain a header, separator, and at least one behavior row.')
    return [PSCustomObject]@{ Rows = @() }
  }
  $expectedHeader = '| Behavior | Risk | Coverage category | Track | Test identity | Red evidence | Green evidence | Refactor verification | Alternative evidence or exception reason | Owner | Status |'
  if ($lines[0].Trim() -ne $expectedHeader) {
    $Errors.Add('TDD behavior matrix header does not match the required schema.')
    return [PSCustomObject]@{ Rows = @() }
  }
  $rows = @()
  foreach ($line in $lines[2..($lines.Count - 1)]) {
    $cells = @($line.Trim().Trim('|').Split('|') | ForEach-Object { $_.Trim() })
    if ($cells.Count -ne 11) {
      $Errors.Add("TDD behavior matrix row must have 11 cells: $line")
      continue
    }
    $rows += ,$cells
  }
  return [PSCustomObject]@{ Rows = @($rows) }
}

function Test-CoverageCategoryDecisions {
  param([Parameter(Mandatory = $true)][string]$Content, [Parameter(Mandatory = $true)][AllowEmptyCollection()][System.Collections.Generic.List[string]]$Errors)
  $section = [regex]::Match($Content, '(?ms)^## Coverage-category decisions\s*\r?\n(?<body>.*?)(?=^## |\z)')
  if (-not $section.Success) {
    $Errors.Add("Packet is missing the '## Coverage-category decisions' section.")
    return
  }
  $lines = @($section.Groups['body'].Value -split "`r?`n" | Where-Object { $_.Trim().StartsWith('|') })
  if ($lines.Count -lt 3 -or $lines[0].Trim() -ne '| Category | Decision | Reason |') {
    $Errors.Add('Coverage-category decisions must contain the required header and at least one decision row.')
    return
  }
  $seen = @{}
  foreach ($line in $lines[2..($lines.Count - 1)]) {
    $cells = @($line.Trim().Trim('|').Split('|') | ForEach-Object { $_.Trim() })
    if ($cells.Count -ne 3) {
      $Errors.Add("Coverage-category decision row must have 3 cells: $line")
      continue
    }
    $category = $cells[0]
    if ($script:CoverageCategories -notcontains $category) {
      $Errors.Add("Coverage-category decision has an unsupported category '$category'.")
      continue
    }
    if ($seen.ContainsKey($category)) { $Errors.Add("Coverage category '$category' appears more than once.") }
    $seen[$category] = $true
    if (@('required', 'conditional', 'not applicable') -notcontains $cells[1].ToLowerInvariant()) {
      $Errors.Add("Coverage category '$category' must be required, conditional, or not applicable.")
    }
    if ([string]::IsNullOrWhiteSpace($cells[2])) { $Errors.Add("Coverage category '$category' requires a reason.") }
  }
  foreach ($category in $script:CoverageCategories) {
    if (-not $seen.ContainsKey($category)) { $Errors.Add("Coverage category '$category' requires a decision row.") }
  }
}

function Test-Packet {
  param([Parameter(Mandatory = $true)][string]$PacketPath)
  if (-not (Test-Path -LiteralPath $PacketPath -PathType Leaf)) { throw "Active stage packet does not exist: $PacketPath" }
  $content = Get-Content -LiteralPath $PacketPath -Raw
  $errors = [System.Collections.Generic.List[string]]::new()

  # Existing packets remain valid; a declared blueprint activates structural alignment.
  $blueprintFields = [regex]::Matches($content, '(?m)^Blueprint path:[ \t]*([^\r\n]*)\r?$')
  if ($blueprintFields.Count -gt 1) { $errors.Add('Duplicate Blueprint path fields.') }
  if ($blueprintFields.Count -eq 1) {
    $declaredPath = $blueprintFields[0].Groups[1].Value.Trim()
    if ([string]::IsNullOrWhiteSpace($declaredPath)) { $errors.Add('Blueprint path cannot be blank.') }
    else {
      try {
        $blueprintResult = & (Join-Path $PSScriptRoot 'project-blueprint.ps1') -Action Validate -ProjectRoot $ProjectRoot -BlueprintPath $declaredPath | ConvertFrom-Json
        $revisionMatch = [regex]::Match($content, '(?m)^Blueprint revision:[ \t]*([^\r\n]*)\r?$')
        if ($revisionMatch.Groups[1].Value.Trim() -ne [string]$blueprintResult.revision) { $errors.Add('Blueprint revision is stale or missing; reconcile the stage mapping.') }
        $moduleMatch = [regex]::Match($content, '(?m)^Blueprint modules:[ \t]*([^\r\n]*)\r?$')
        foreach ($module in ($moduleMatch.Groups[1].Value -split ',')) {
          if ($module.Trim() -notin @($blueprintResult.modules)) { $errors.Add("Unknown blueprint module: $($module.Trim())") }
        }
      }
      catch { $errors.Add("Blueprint validation failed: $($_.Exception.Message)") }
    }
    foreach ($field in 'Blueprint revision', 'Blueprint modules', 'Allowed existing files', 'Planned additions', 'Composition roots affected', 'Blueprint amendment') {
      $matches = [regex]::Matches($content, '(?m)^' + [regex]::Escape($field) + ':[ \t]*([^\r\n]*)\r?$')
      if ($matches.Count -ne 1 -or [string]::IsNullOrWhiteSpace($matches[0].Groups[1].Value)) { $errors.Add("Structural alignment requires one populated $field field.") }
    }
  }
  if ($BlueprintPath -and ($blueprintFields.Count -ne 1 -or $blueprintFields[0].Groups[1].Value.Trim() -ne $BlueprintPath)) { $errors.Add('Packet must reference the requested BlueprintPath.') }

  foreach ($requiredField in 'Packet schema version: 2', 'Stage slug:', 'Contract status:') {
    if (-not $content.Contains($requiredField)) { $errors.Add("Packet is missing required metadata: $requiredField") }
  }
  foreach ($requiredHeading in '## Stage context', '## Use-case map', '## Coverage-category decisions', '## TDD behavior matrix', '## Automated test and E2E plan', '## Human verification script') {
    if ([regex]::Matches($content, '(?m)^' + [regex]::Escape($requiredHeading) + '\s*$').Count -ne 1) {
      $errors.Add("Packet must contain exactly one '$requiredHeading' section.")
    }
  }

  $finalManualStatus = Get-FinalManualStatus -Content $content -Errors $errors
  $finalEvidenceMatches = [regex]::Matches($content, '(?mi)^Final manual evidence:\s*(.*?)\s*$')
  if ($finalEvidenceMatches.Count -ne 1) {
    $errors.Add("Packet must contain exactly one 'Final manual evidence:' field; found $($finalEvidenceMatches.Count).")
  } elseif ($finalManualStatus -in @('manually verified', 'failed', 'deferred by user') -and [string]::IsNullOrWhiteSpace($finalEvidenceMatches[0].Groups[1].Value)) {
    $errors.Add("Final manual status '$finalManualStatus' requires Final manual evidence.")
  }
  Test-CoverageCategoryDecisions -Content $content -Errors $errors
  $matrix = Get-MatrixRows -Content $content -Errors $errors
  $exceptions = [Collections.Generic.List[string]]::new()
  $manualRows = [Collections.Generic.List[string]]::new()
  foreach ($cells in $matrix.Rows) {
    $behavior = $cells[0]
    $track = $cells[3].ToLowerInvariant()
    $testIdentity = $cells[4]
    $redEvidence = $cells[5]
    $greenEvidence = $cells[6]
    $refactorEvidence = $cells[7]
    $alternativeEvidence = $cells[8]
    $owner = $cells[9]
    $status = $cells[10].ToLowerInvariant()

    if ([string]::IsNullOrWhiteSpace($behavior) -or [string]::IsNullOrWhiteSpace($cells[1]) -or [string]::IsNullOrWhiteSpace($cells[2]) -or [string]::IsNullOrWhiteSpace($owner)) {
      $errors.Add('Each TDD behavior matrix row must identify behavior, risk, coverage category, and owner.')
    }
    if ($script:Tracks -notcontains $track) { $errors.Add("Behavior '$behavior' has an unsupported track '$($cells[3])'.") }
    if ($script:RowStatuses -notcontains $status) { $errors.Add("Behavior '$behavior' has an unsupported status '$($cells[10])'.") }

    # Keep ordinary planning validation permissive. At handoff, surface excluded
    # rows separately so a manual judgment or exception never counts as a pass.
    if ($RequireAutomatedEvidence) {
      if ($track -ne 'test-first' -and $alternativeEvidence -in $script:UnverifiedValues) {
        $errors.Add("Incomplete alternative evidence or reason for '$behavior'.")
      }
      if ($status -eq 'exception accepted') {
        $exceptions.Add($behavior)
        if (!$alternativeEvidence -or $alternativeEvidence -in $script:UnverifiedValues) {
          $errors.Add("Missing exception decision for '$behavior'.")
        }
      } elseif ($track -eq 'manual-or-environmental') {
        $manualRows.Add($behavior)
      } elseif ($status -ne 'passing') {
        $errors.Add("Outstanding automated behavior '$behavior' ($testIdentity): $status.")
      } elseif (!$testIdentity -or !$greenEvidence -or
          $testIdentity -in $script:UnverifiedValues -or
          $greenEvidence -in $script:UnverifiedValues) {
        $errors.Add("Missing automated test identity or Green evidence for '$behavior'.")
      } elseif ($track -eq 'test-first' -and
          ($redEvidence -in $script:UnverifiedValues -or $refactorEvidence -in $script:UnverifiedValues)) {
        $errors.Add("Missing Red evidence or refactor verification for '$behavior'.")
      }
    }

    if ($track -eq 'test-first') {
      if ([string]::IsNullOrWhiteSpace($testIdentity)) { $errors.Add("Test-first behavior '$behavior' is missing a test identity.") }
      if ($status -in @('failing as intended', 'passing')) {
        foreach ($evidence in @(@{ Name = 'Red evidence'; Value = $redEvidence })) {
          if ([string]::IsNullOrWhiteSpace($evidence.Value) -or $evidence.Value.Trim().ToLowerInvariant() -in @('planned', 'not applicable')) {
            $errors.Add("Test-first behavior '$behavior' is $status but lacks $($evidence.Name).")
          }
        }
      }
      if ($status -eq 'passing') {
        foreach ($evidence in @(@{ Name = 'Green evidence'; Value = $greenEvidence }, @{ Name = 'Refactor verification'; Value = $refactorEvidence })) {
          if ([string]::IsNullOrWhiteSpace($evidence.Value) -or $evidence.Value.Trim().ToLowerInvariant() -in @('planned', 'not applicable')) {
            $errors.Add("Test-first behavior '$behavior' is passing but lacks $($evidence.Name).")
          }
        }
      }
    } elseif ([string]::IsNullOrWhiteSpace($alternativeEvidence) -or $alternativeEvidence.Trim().ToLowerInvariant() -in @('planned', 'not applicable')) {
      $errors.Add("Non-test-first behavior '$behavior' requires a concrete alternative evidence or exception reason.")
    }
  }

  [PSCustomObject]@{ valid = ($errors.Count -eq 0); finalManualStatus = $finalManualStatus; errors = @($errors)
    exceptions = $exceptions.ToArray(); manualRows = $manualRows.ToArray() }
}

$paths = Get-StagePaths -Root $ProjectRoot -Slug $StageSlug
$ProjectRoot = $paths.Root
if ($PacketPath) {
  if ($Action -ne 'Validate' -or $PacketPath -notmatch '^docs/verification/(active|archive)/[a-z0-9_-]+\.md$') { throw 'PacketPath is limited to validation of canonical active/archive packets.' }
  . (Join-Path $PSScriptRoot 'openspec-common.ps1')
  $paths.Packet = Resolve-SpecPath $paths.Root $PacketPath
}
if ($Action -eq 'Initialize') {
  if (Test-Path -LiteralPath $paths.Packet) { throw "Stage packet already exists: $($paths.Packet)" }
  if ([string]::IsNullOrWhiteSpace($StageTitle)) { $StageTitle = $StageSlug }
  $alignment = ''
  if ($BlueprintPath) {
    & (Join-Path $PSScriptRoot 'project-blueprint.ps1') -Action Validate -ProjectRoot $ProjectRoot -BlueprintPath $BlueprintPath | Out-Null
    $alignment = @"
## Structural alignment
Blueprint path: $BlueprintPath
Blueprint revision:
Blueprint modules:
Allowed existing files:
Planned additions:
Composition roots affected:
Blueprint amendment:

"@
  }
  New-Item -ItemType Directory -Force -Path $paths.Active | Out-Null
  Assert-TeamPlainPath $paths.Packet
  @"
# Verification: $StageTitle

Packet schema version: 2
Stage slug: $StageSlug
Contract status: draft
Final manual status: manual pending
Final manual evidence:

$alignment
## Stage context
- Objective:
- Scope, environment, test data, and cleanup:

## Use-case map
| Case | Preconditions | Steps | Expected behavior | Happy / alternate / edge |
| --- | --- | --- | --- | --- |
| | | | | |

## Coverage-category decisions
| Category | Decision | Reason |
| --- | --- | --- |
| unit | required / conditional / not applicable | |
| integration | required / conditional / not applicable | |
| contract/API | required / conditional / not applicable | |
| E2E | required / conditional / not applicable | |
| regression | required / conditional / not applicable | |
| manual | required / conditional / not applicable | |
| component/UI | required / conditional / not applicable | |
| accessibility | required / conditional / not applicable | |
| visual regression | required / conditional / not applicable | |
| performance/load | required / conditional / not applicable | |
| security | required / conditional / not applicable | |
| compatibility | required / conditional / not applicable | |
| data migration/rollback | required / conditional / not applicable | |
| resilience/recovery | required / conditional / not applicable | |
| exploratory/usability | required / conditional / not applicable | |

## TDD behavior matrix
| Behavior | Risk | Coverage category | Track | Test identity | Red evidence | Green evidence | Refactor verification | Alternative evidence or exception reason | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | unit | test-first / test-after / manual-or-environmental | | planned | planned | planned | required for non-test-first | | planned |

Assess unit, integration, contract/API, E2E, regression, manual, component/UI, accessibility, visual regression, performance/load, security, compatibility, data migration/rollback, resilience/recovery, and exploratory/usability.

## Automated test and E2E plan
- Commands, fixtures, environment, cleanup, and TDD exceptions:
- Choose the lowest-observation-cost adequate entrypoint, runner, and observation mode per case. Retain full trusted result artifacts, inspect summaries first, and drill down for failures, ambiguity, unexpected behavior, or material/safety-sensitive risk.
- API/integration scenarios generally cover broader business permutations at a declared real application boundary; browser checks retain representative complete journeys and distinct UI/client/front-end-back-end risks. Record evidence and rationale for reduced duplicate browser permutations. Do not treat mocks, direct model calls, or narrow endpoint checks as a complete user journey.
- Include every manual scenario/requirement in the E2E plan with equivalent conditions, expected results and explicit checkpoints; list gaps without treating plans/exceptions as passing.
- On encountered user-added/changed manual cases, update E2E and applicable other-layer tests/assertions, reopen affected evidence and rerun; ask on ambiguity, expanded scope or automation exceptions. Preserve archived acceptance with a follow-up stage.

### Execution and observation choices
| Case / test ID | Execution entrypoint and real boundary | Runner / command | Observation mode and rationale | Retained browser / visual checkpoints | Evidence / drill-down / gaps |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

### Manual-to-automated coverage mapping
| Manual case / requirement ID | E2E scenario / test ID and checkpoints | Other test layers / test IDs or reasons | Status and evidence | Gap / user exception decision |
| --- | --- | --- | --- | --- |
| | | | | |

## Human verification script
### Preparation
1. Prepare environment, account, and test data:
### Happy path
1. Case / requirement ID and action:
   Expected result:
### Recommended edge cases
1. Case / requirement ID and action or condition:
   Expected result:
### Result
- Observations and cleanup:
"@ | Set-Content -LiteralPath $paths.Packet -Encoding utf8
  [PSCustomObject]@{ action = 'initialized'; packetPath = $paths.Packet } | ConvertTo-Json
  exit 0
}

$validation = Test-Packet -PacketPath $paths.Packet
if (-not $validation.valid) { throw ("Packet validation failed:`n- " + ($validation.errors -join "`n- ")) }
if ($Action -eq 'Validate') {
  $result = [ordered]@{ action = 'validated'; packetPath = $paths.Packet; finalManualStatus = $validation.finalManualStatus }
  if ($RequireAutomatedEvidence) {
    $result.exceptions = $validation.exceptions
    $result.manualRows = $validation.manualRows
  }
  $result | ConvertTo-Json
  exit 0
}

if ($validation.finalManualStatus -notin @('manually verified', 'deferred by user')) {
  throw 'Archive requires Final manual status: manually verified or deferred by user.'
}
New-Item -ItemType Directory -Force -Path $paths.Archive | Out-Null
$destination = Resolve-TeamContainedPath $paths.Root ('docs/verification/archive/' + (Get-Date -Format 'yyyy-MM-dd') + '_' + $StageSlug + '.md')
if (Test-Path -LiteralPath $destination) { throw "Archived packet already exists: $destination" }
Assert-TeamPlainPath $paths.Packet
Move-Item -LiteralPath $paths.Packet -Destination $destination
[PSCustomObject]@{ action = 'archived'; packetPath = $destination } | ConvertTo-Json
