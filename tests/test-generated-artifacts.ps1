# Exercise public Git protection against real disposable repositories. Production callers
# own artifact creation; these tests only create fixtures and inspect Git-visible outcomes.
#requires -Version 7.0
[CmdletBinding()]
param(
  [switch]$RedOnly, [switch]$NestedWorkOnly, [switch]$BundleRedOnly,
  [switch]$BundleConflictOnly, [switch]$BundleCloneOnly, [switch]$WorkPolicyOnly
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'helpers/platform.ps1')
$repo = Split-Path -Parent $PSScriptRoot
$helper = Join-Path $repo 'skills/team-core/scripts/generated-artifacts.ps1'
$tempParent = Get-TestTemporaryParent
$sandbox = Join-Path $tempParent ('codex-artifacts-test-' + [guid]::NewGuid().ToString('N'))
$gitExecutable = (Get-Command git -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$priorGitGlobal = $env:GIT_CONFIG_GLOBAL
$priorGitSystem = $env:GIT_CONFIG_NOSYSTEM
$env:GIT_CONFIG_GLOBAL = '/dev/null'
$env:GIT_CONFIG_NOSYSTEM = '1'
function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
# Run Git only in owned disposable projects; native failures must not masquerade as passes.
function Git([string]$Root, [string[]]$Arguments) {
  $output = & $gitExecutable -c core.excludesFile= -c core.hooksPath= -C $Root @Arguments 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Git failed: $output" }
  return @($output | ForEach-Object { [string]$_ })
}
# Each file is fixture data, never a production source or an existing user artifact.
function Fixture([string]$Root, [string]$Path, [string]$Body = 'fixture') {
  $target = Join-Path $Root $Path
  New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
  [IO.File]::WriteAllText($target, $Body)
}
# A unique real repository lets staging prove which files ignore rules actually protect.
function New-Repo([string]$Name) {
  $root = Join-Path $sandbox $Name
  New-Item -ItemType Directory -Force $root | Out-Null
  Git $root @('init', '--quiet', '--template=') | Out-Null
  return $root
}
# Expected rejection must name its contract category and preserve evidence for diagnosis.
function Reject([scriptblock]$Run, [string]$Pattern) {
  try { & $Run | Out-Null } catch {
    Assert ($_.Exception.Message -match $Pattern) "Expected $Pattern, got $_"
    return
  }
  throw "Expected failure: $Pattern"
}
# CASE-GA-06d: an ancestor already protects a nested project's nonempty owned work tree.
# Expected: Protect reuses that exact effective policy with no parent or child ignore writes.
function Test-NestedWorkReuse {
  $root = New-Repo 'nested-work-reuse'
  $project = Join-Path $root 'nested'
  Fixture $root '.gitignore' "/nested/_work/task/`n"
  Fixture $project '_work/task/existing.png'
  $hash = (Get-FileHash "$root/.gitignore").Hash
  & $helper -Action Protect -ProjectRoot $project -Profile Work -WorkPath '_work/task' | Out-Null
  Assert ((Get-FileHash "$root/.gitignore").Hash -eq $hash -and -not (Test-Path "$project/.gitignore")) 'Nested Work reuse mutated ancestor/child policy.'
}

# WI-01..06: use real Git policy/index decisions at the public Work helper boundary.
# Expected: explicit broad directory policy may be reused; ownership stays one task.
function Test-WorkPolicy {
  $sourcePaths = @(
    '.gitignore', 'FOLDER_STRUCTURE.md', 'docs/architecture.md', 'scripts/validate.ps1',
    'tests/test-architecture-migration.ps1',
    'skills/team-core/scripts/generated-artifacts.ps1'
    'skills/team-core/references/generated-artifacts.md'
    'skills/team-core/references/architecture-migration.md'
  )
  foreach ($directory in @('skills', 'agents', 'config')) {
    $sourcePaths += Get-ChildItem -LiteralPath (Join-Path $repo $directory) -File -Recurse |
      ForEach-Object { [IO.Path]::GetRelativePath($repo, $_.FullName) }
  }
  $sourceHashes = @{}
  foreach ($relative in $sourcePaths | Sort-Object -Unique) {
    $path = Join-Path $repo $relative
    $sourceHashes[$path] = (Get-FileHash -LiteralPath $path).Hash
  }
  try {
    # WI-01: anchored/unanchored root and nested policies cover populated/future tasks.
    # Expected: every Protect reuses policy with empty rulesAdded, preserving bytes.
    $ordinal = 0
    foreach ($policy in @(
      @{ rule = '/_work/'; nested = $false }
      @{ rule = '_work/'; nested = $false }
      @{ rule = '/nested/_work/'; nested = $true }
      @{ rule = '_work/'; nested = $true }
    )) {
      $ordinal++
      $root = New-Repo "work-policy-$ordinal"
      $project = if ($policy.nested) { Join-Path $root 'nested' } else { $root }
      Fixture $root '.gitignore' ("# user policy`r`n" + $policy.rule + "`r`n")
      Fixture $project '_work/task/existing.txt' 'retained output'
      New-Item -ItemType Directory -Force (Join-Path $project '_work/empty') | Out-Null
      $ignoreHash = (Get-FileHash "$root/.gitignore").Hash
      $outputHash = (Get-FileHash "$project/_work/task/existing.txt").Hash
      foreach ($task in @('task', 'empty', 'future', 'task')) {
        $result = & $helper -Action Protect -ProjectRoot $project -Profile Work `
          -WorkPath "_work/$task" | ConvertFrom-Json
        Assert ($result.status -eq 'protected' -and @($result.rulesAdded).Count -eq 0) (
          "WI-01: policy $($policy.rule) not reused for $task."
        )
        Assert ((Get-FileHash "$root/.gitignore").Hash -eq $ignoreHash) (
          'WI-01: existing policy bytes changed.'
        )
        if ($policy.nested) {
          Assert (-not (Test-Path "$project/.gitignore")) 'WI-01: child policy created.'
        }
      }
      Assert ((Get-FileHash "$project/_work/task/existing.txt").Hash -eq $outputHash) (
        'WI-01: existing task output changed.'
      )
      Fixture $project '_work/future/generated.txt'
      Git $root @('add', '--all') | Out-Null
      $indexed = Git $root @('ls-files', '--cached')
      Assert (@($indexed | Where-Object { $_ -match '(^|/)_work/' }).Count -eq 0) (
        'WI-01: broad policy did not exclude current/future fixture output.'
      )
    }

    # WI-02: new projects protect every scratch directory from the first write.
    # Expected: one portable rule protects sibling and nested scratch, never durable files.
    $root = New-Repo 'work-policy-default'
    $result = & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' | ConvertFrom-Json
    Assert (@($result.rulesAdded).Count -eq 1 -and
      $result.rulesAdded[0] -ceq '_work/') 'WI-02: portable scratch rule missing.'
    Fixture $root '_work/task/output.txt'
    Fixture $root '_work/sibling/user.txt'
    Fixture $root 'apps/demo/_work/next/probe.txt'
    Fixture $root 'apps/demo/tests/keep.txt'
    $ignoreHash = (Get-FileHash "$root/.gitignore").Hash
    $repeat = & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' | ConvertFrom-Json
    Assert (@($repeat.rulesAdded).Count -eq 0 -and
      (Get-FileHash "$root/.gitignore").Hash -eq $ignoreHash) 'WI-02: repeat wrote policy.'
    Git $root @('add', '--all') | Out-Null
    $indexed = Git $root @('ls-files', '--cached')
    Assert ('_work/task/output.txt' -notin $indexed -and
      '_work/sibling/user.txt' -notin $indexed -and
      'apps/demo/_work/next/probe.txt' -notin $indexed -and
      'apps/demo/tests/keep.txt' -in $indexed) 'WI-02: scratch or durable scope incorrect.'

    # A narrow rule previously written by the Kit can be extended without losing BOM or CRLF.
    $root = New-Repo 'legacy-work'
    $old = "`u{feff}# Codex Team Kit: exact local artifacts (Work)`r`n/_work/task/`r`n"
    Fixture $root '.gitignore' $old
    Fixture $root '_work/task/old.txt'
    & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work/task' | Out-Null
    $policy = [Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes("$root/.gitignore"))
    Assert ($policy.StartsWith($old) -and $policy.EndsWith("`r`n_work/`r`n")) 'Legacy policy upgrade lost user bytes.'

    # A broader rule must never silently hide existing nested source or override an include.
    foreach ($kind in @('tracked','source','include','ignored-policy','class','negated-class','wildcard','alias')) {
      $root = New-Repo "conflict-$kind"
      if ($kind -eq 'ignored-policy') { Fixture $root '.gitignore' ".gitignore`n" }
      elseif ($kind -eq 'include') { Fixture $root 'app/.gitignore' "!_work/`n" }
      elseif ($kind -eq 'class') { Fixture $root 'app/.gitignore' "!_wo[r]k/`n" }
      elseif ($kind -eq 'negated-class') { Fixture $root 'app/.gitignore' '!_wo[!x]k/' }
      elseif ($kind -eq 'wildcard') { Fixture $root 'app/.gitignore' "!_work*/`n" }
      elseif ($kind -eq 'alias') {
        Git $root @('config','core.ignorecase','true') | Out-Null
        Fixture $root 'app/_WORK/source.txt'
      }
      else {
        Fixture $root 'app/_work/code.txt'
        if ($kind -eq 'tracked') { Git $root @('add','--','app/_work/code.txt') | Out-Null }
      }
      $before = Get-WorkFixtureFingerprint $root
      Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work/task' } 'ARTIFACTS'
      Assert ((Get-WorkFixtureFingerprint $root) -eq $before) "Conflict $kind mutated project."
    }

    # WI-03: force-staged exact task remains a finding despite broad user policy.
    # Expected: Check names indexed-local-artifact; Protect fails with no byte/index writes.
    $root = New-Repo 'work-policy-tracked'
    Fixture $root '.gitignore' "/_work/`n"
    Fixture $root '_work/task/keep.txt'
    Git $root @('add', '-f', '--', '_work/task/keep.txt') | Out-Null
    $before = Get-WorkFixtureFingerprint $root
    $check = & $helper -Action Check -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' | ConvertFrom-Json
    Assert (@($check.violations | Where-Object {
      $_.path -eq '_work/task/keep.txt' -and $_.reason -eq 'indexed-local-artifact'
    }).Count -eq 1) 'WI-03: tracked exact-task risk omitted.'
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' } 'ARTIFACTS'
    Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'WI-03: refusal mutated fixture.'

    # WI-04: effective and inactive task includes are explicit user intent.
    # Expected: Check reports explicit-include-policy; Protect preserves all policy/index bytes.
    $ordinal = 0
    foreach ($include in @(
      @{ root = "/_work/`n!/_work/task/keep.txt`n"; child = $null }
      @{ root = "/_work/`n!/_work/`n!/_work/task/`n!/_work/task/keep.txt`n"; child = $null }
      @{ root = "/_work/`n"; child = "!keep.txt`n" }
    )) {
      $ordinal++
      $root = New-Repo "work-policy-include-$ordinal"
      Fixture $root '.gitignore' $include.root
      Fixture $root '_work/task/keep.txt'
      if ($include.child) { Fixture $root '_work/task/.gitignore' $include.child }
      $before = Get-WorkFixtureFingerprint $root
      $check = & $helper -Action Check -ProjectRoot $root -Profile Work `
        -WorkPath '_work/task' | ConvertFrom-Json
      Assert ($check.decisionRequired -and @($check.violations | Where-Object {
        $_.reason -eq 'explicit-include-policy'
      }).Count -gt 0) 'WI-04: include policy omitted.'
      Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work `
        -WorkPath '_work/task' } 'ARTIFACTS'
      Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'WI-04: refusal changed fixture.'
    }

    # WI-05: tracked/included sibling output does not become selected-task ownership.
    # Expected: selected task clean/protected with no rules added; sibling bytes/index unchanged.
    $root = New-Repo 'work-policy-sibling'
    Fixture $root '.gitignore' "/_work/`n!/_work/sibling/keep.txt`n"
    Fixture $root '_work/task/output.txt'
    Fixture $root '_work/sibling/keep.txt'
    Git $root @('add', '-f', '--', '_work/sibling/keep.txt') | Out-Null
    $before = Get-WorkFixtureFingerprint $root
    $result = & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' | ConvertFrom-Json
    $check = & $helper -Action Check -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' | ConvertFrom-Json
    Assert ($result.status -eq 'protected' -and @($result.rulesAdded).Count -eq 0 -and
      $check.status -eq 'clean' -and @($check.violations).Count -eq 0) (
      'WI-05: broad policy expanded selected ownership to sibling.'
    )
    Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'WI-05: sibling/index changed.'

    # WI-06: wildcard, info-exclude, anchored ancestor and descendant-only rules lack scope.
    # Expected: populated task without eligible literal project policy fails without writes.
    foreach ($kind in @(
      'wildcard', 'info', 'anchored-ancestor', 'descendant-work', 'descendant-task'
    )) {
      $root = New-Repo "work-policy-untrusted-$kind"
      $project = $root
      if ($kind -eq 'wildcard') { Fixture $root '.gitignore' "/_work/*/`n" }
      if ($kind -eq 'info') { Fixture $root '.git/info/exclude' "_work/`n" }
      if ($kind -eq 'anchored-ancestor') {
        Fixture $root '.gitignore' "/_work/`n"
        $project = Join-Path $root 'nested'
      }
      if ($kind -eq 'descendant-work') {
        # A child basename _work/ ignores only its deeper descendant, not the owned scope.
        Fixture $project '_work/task/inner/.gitignore' "_work/`n"
        Fixture $project '_work/task/inner/_work/file.txt'
      } elseif ($kind -eq 'descendant-task') {
        # A child basename task/ likewise covers task/task, not the selected task root.
        Fixture $project '_work/task/.gitignore' "task/`n"
        Fixture $project '_work/task/task/file.txt'
      } else {
        Fixture $project '_work/task/existing.txt'
      }
      $before = Get-WorkFixtureFingerprint $root
      Reject { & $helper -Action Protect -ProjectRoot $project -Profile Work `
        -WorkPath '_work/task' } 'ARTIFACTS'
      Assert ((Get-WorkFixtureFingerprint $root) -eq $before) (
        "WI-06: untrusted $kind policy caused writes."
      )
    }

    # WI-06: a configured global exclude is deliberately ignored by helper subprocesses.
    # Expected: it cannot justify existing task ownership; config/output/index stay unchanged.
    $root = New-Repo 'work-policy-global'
    $globalFile = Join-Path $sandbox 'global-excludes'
    [IO.File]::WriteAllText($globalFile, "_work/`n")
    Git $root @('config', '--local', 'core.excludesFile', $globalFile) | Out-Null
    Fixture $root '_work/task/existing.txt'
    $before = Get-WorkFixtureFingerprint $root
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work/task' } 'ARTIFACTS'
    Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'WI-06: global-policy refusal wrote.'

    # WI-06: the broad ignore policy never makes a broad/missing WorkPath valid.
    # Expected: missing and _work paths fail PATH validation without mutation.
    $before = Get-WorkFixtureFingerprint $root
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work } 'PATH'
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work `
      -WorkPath '_work' } 'PATH'
    Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'WI-06: invalid scope wrote.'
    Write-Host 'PASS: Work directory policy reuse and bounded safety (WI-01..06).'
  } finally {
    foreach ($path in $sourceHashes.Keys) {
      Assert ((Get-FileHash -LiteralPath $path).Hash -eq $sourceHashes[$path]) (
        'Work policy fixture tests changed protected source/prior task files.'
      )
    }
  }
}

# Hash all fixture files, including Git index/config, to detect prohibited side effects.
function Get-WorkFixtureFingerprint([string]$Root) {
  return ((Get-ChildItem -LiteralPath $Root -File -Force -Recurse | ForEach-Object {
    "$([IO.Path]::GetRelativePath($Root, $_.FullName))|$((Get-FileHash $_.FullName).Hash)"
  } | Sort-Object) -join "`n")
}
# Author a scoped review fixture from the real discovery result, including all required
# coverage decisions. The input stays outside the runtime-owned governance bundle.
function Write-ReviewInput([string]$Root) {
  $documentation = Join-Path $repo 'skills/team-core/scripts/documentation.ps1'
  $scan = & $documentation -Action Scan -ProjectRoot $Root | ConvertFrom-Json
  $review = @{
    schemaVersion=1; scope='fixture'; task='Protect generated review'; outcome='ready'; summary='Fixture requirement inspected.'
    documents=@($scan.documents | ForEach-Object { @{path=$_.path;category='requirements';lifecycle='active';disposition='read';reason='Fixture requirement read.';authority='prd'} })
    dependencies=@(); evidence=@('fixture: requirement read'); findings=@(); runnableWork=@('fixture')
    coverage=@('requirements','architecture','interfaces-data','ui-ux','runtime','testing-acceptance','security-migration' | ForEach-Object { @{category=$_;decision=if ($_ -eq 'requirements') {'required'} else {'not applicable'};reason='Bounded fixture; no product implementation.';evidence=@('fixture: inspected requirement')} })
    report='# Fixture review' + "`n" + 'Requirement was read; no ambiguity.'
  }
  Fixture $Root '_work/review-input.json' ($review | ConvertTo-Json -Depth 20)
}
# CASE-GA-14: every newly-local current bundle member is already staged or explicitly included.
# Expected: Check names the policy/index risk; Protect rejects before changing user bytes/index.
function Test-BundleConflicts {
  $ordinal = 0
  foreach ($path in @('docs/governance/reviews/current.md','docs/governance/documentation.json','docs/governance/doc-index.md')) {
    $ordinal++
    $root = New-Repo "tracked-bundle-$ordinal"
    Fixture $root $path
    Git $root @('add', '--all') | Out-Null
    $indexHash = (Get-FileHash "$root/.git/index").Hash
    $fileHash = (Get-FileHash (Join-Path $root $path)).Hash
    $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
    Assert (@($check.violations | Where-Object { $_.path -eq $path -and $_.reason -eq 'indexed-local-artifact' }).Count -gt 0) "CASE-GA-14: tracked current bundle risk omitted: $path"
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'ARTIFACTS'
    Assert ((Get-FileHash "$root/.git/index").Hash -eq $indexHash -and (Get-FileHash (Join-Path $root $path)).Hash -eq $fileHash -and -not (Test-Path "$root/.gitignore")) 'Tracked bundle rejection changed index/disk/policy.'

    # Parameter row: the same bundle member has a user-authored explicit include.
    # Expected: report explicit-include-policy and preserve its original ignore bytes.
    $root = New-Repo "included-bundle-$ordinal"
    Fixture $root '.gitignore' "!/$path`n"
    Fixture $root $path
    $ignoreHash = (Get-FileHash "$root/.gitignore").Hash
    $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
    Assert ($check.decisionRequired -and @($check.violations | Where-Object reason -eq 'explicit-include-policy').Count -gt 0) "CASE-GA-14: included current bundle policy omitted: $path"
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'ARTIFACTS'
    Assert ((Get-FileHash "$root/.gitignore").Hash -eq $ignoreHash) 'Included bundle user policy rewritten.'
  }
}
# CASE-GA-13: a no-network local clone contains durable source but no ignored runtime state.
# Expected: Scan is unadopted and read-only; initialize/scoped review recreates a valid local bundle.
function Test-BundleClone {
  $source = New-Repo 'bundle-clone-source'
  $documentation = Join-Path $repo 'skills/team-core/scripts/documentation.ps1'
  Fixture $source 'docs/PRD/product.md' '# Requirement'
  Fixture $source 'docs/governance/guide.md' '# User-authored governance guide'
  & $documentation -Action Initialize -ProjectRoot $source | Out-Null
  Write-ReviewInput $source
  & $documentation -Action RecordReview -ProjectRoot $source -ReviewInput '_work/review-input.json' | Out-Null
  Git $source @('add', '--all') | Out-Null
  Git $source @('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'durable fixture') | Out-Null
  $clone = Join-Path $sandbox 'fresh local clone'
  Git $sandbox @('clone', '--quiet', '--template=', '--no-hardlinks', '--', $source, $clone) | Out-Null
  foreach ($path in @('docs/governance/documentation.json','docs/governance/doc-index.md','docs/governance/reviews')) {
    Assert (-not (Test-Path (Join-Path $clone $path))) "CASE-GA-13: local runtime state leaked into fresh clone: $path"
  }
  $ignoreHash = (Get-FileHash "$clone/.gitignore").Hash
  $scan = & $documentation -Action Scan -ProjectRoot $clone | ConvertFrom-Json
  Assert (-not $scan.adopted -and -not (Test-Path "$clone/docs/governance/documentation.json")) 'Fresh clone Scan inferred stale adoption or wrote state.'
  Assert ((Get-FileHash "$clone/.gitignore").Hash -eq $ignoreHash) 'Fresh clone Scan changed policy.'
  & $documentation -Action Initialize -ProjectRoot $clone | Out-Null
  Write-ReviewInput $clone
  & $documentation -Action RecordReview -ProjectRoot $clone -ReviewInput '_work/review-input.json' | Out-Null
  & $documentation -Action Validate -ProjectRoot $clone -Scope fixture -Task 'Protect generated review' | Out-Null
  foreach ($path in @('docs/governance/documentation.json','docs/governance/doc-index.md','docs/governance/reviews/fixture.json','docs/governance/reviews/fixture.md')) {
    Assert (Test-Path (Join-Path $clone $path)) "Fresh clone did not recreate local runtime state: $path"
  }
  Git $clone @('add', '--all') | Out-Null
  $indexed = Git $clone @('ls-files', '--cached')
  Assert (@($indexed | Where-Object { $_ -like 'docs/governance/reviews/*' -or $_ -in @('docs/governance/documentation.json','docs/governance/doc-index.md') }).Count -eq 0) 'Recreated clone runtime state entered index.'
  Assert ('docs/governance/guide.md' -in $indexed -and 'docs/PRD/product.md' -in $indexed) 'Clone lost durable user guidance or requirements.'
}
try {
  New-Item -ItemType Directory $sandbox | Out-Null
  if ($WorkPolicyOnly) { Test-WorkPolicy; return }
  if ($BundleCloneOnly) { Test-BundleClone; Write-Host 'PASS: CASE-GA-13 fresh local clone reconstruction.'; return }
  if ($BundleConflictOnly) { Test-BundleConflicts; Write-Host 'PASS: CASE-GA-14 runtime bundle conflicts.'; return }
  if ($BundleRedOnly) {
    # CASE-GA-12: real Initialize and RecordReview create the entire local runtime bundle.
    # Expected: ordinary staging omits marker, index and both current review records.
    $root = New-Repo 'red-local-bundle'
    $documentation = Join-Path $repo 'skills/team-core/scripts/documentation.ps1'
    Fixture $root 'docs/PRD/product.md' '# Requirement'
    & $documentation -Action Initialize -ProjectRoot $root | Out-Null
    Write-ReviewInput $root
    & $documentation -Action RecordReview -ProjectRoot $root -ReviewInput '_work/review-input.json' | Out-Null
    Git $root @('add', '--all') | Out-Null
    $staged = Git $root @('diff', '--cached', '--name-only')
    $local = @('docs/governance/documentation.json','docs/governance/doc-index.md','docs/governance/reviews/fixture.json','docs/governance/reviews/fixture.md')
    $leaked = @($local | Where-Object { $_ -in $staged })
    Assert ($leaked.Count -eq 0) "CASE-GA-12: approved local runtime bundle staged: $($leaked -join ', ')"
    return
  }
  if ($NestedWorkOnly) { Test-NestedWorkReuse; Write-Host 'PASS: CASE-GA-06d nested Work reuse.'; return }
  if ($RedOnly) {
    # CASE-GA-01 Red: existing documentation adoption precedes generated local output.
    # Expected: default protection keeps generated archive out of git add --all.
    $root = New-Repo 'red-default'
    & (Join-Path $repo 'skills/team-core/scripts/documentation.ps1') -Action Initialize -ProjectRoot $root | Out-Null
    Fixture $root 'docs/governance/reviews/archive/old.json'
    Git $root @('add', '--all') | Out-Null
    $staged = Git $root @('diff', '--cached', '--name-only')
    Assert ('docs/governance/reviews/archive/old.json' -notin $staged) 'CASE-GA-01: documentation default protection missing; generated archive was staged.'
    return
  }
  # CASE-GA-01: default profile protects generated archive and runtime controls.
  # Expected: git add --all omits the entire runtime bundle, keeping formal/user evidence.
  Assert (Test-Path -LiteralPath $helper) 'CASE-GA-01: public generated-artifacts helper is missing.'
  $root = New-Repo 'default'
  $protection = & $helper -Action Protect -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert ($protection.schemaVersion -eq 1 -and $protection.status -eq 'protected' -and -not $protection.decisionRequired) 'Unexpected public protection receipt.'
  $local = @('docs/governance/reviews/archive/old.json', 'docs/governance/reviews/current.md', 'docs/governance/reviews/current.json', 'docs/governance/reviews/nested/any-output.png', 'docs/governance/documentation.json', 'docs/governance/doc-index.md', 'docs/governance/.documentation.lock', 'docs/governance/.pending.json', 'docs/governance/documentation.json.0123456789abcdef0123456789abcdef.tmp')
  $durable = @('docs/governance/guide.md', 'docs/governance/.lock', 'docs/governance/documentation.json.user.tmp', 'docs/architecture.md', 'docs/architecture/project-blueprint.md', 'docs/verification/active/stage.md', 'docs/verification/archive/accepted.md', 'docs/PRD/product.md', 'docs/legacy/reference.md', 'docs/images/diagram.png', 'openspec/specs/access/spec.md', 'archive/user.md', '_work/user.md')
  foreach ($path in @($local) + @($durable)) { Fixture $root $path }
  Git $root @('add', '--all') | Out-Null
  $staged = Git $root @('diff', '--cached', '--name-only')
  foreach ($path in $local) { Assert ($path -notin $staged) "Local output staged: $path" }
  foreach ($path in $durable) { Assert ($path -in $staged) "Durable evidence hidden: $path" }

  # CASE-GA-02: existing UTF8 BOM/CRLF rules and negations survive protection and repeat calls.
  # Expected: original bytes remain a prefix and the second Protect leaves the file byte-identical.
  $root = New-Repo 'encoding'
  $ignore = Join-Path $root '.gitignore'
  $original = [Text.UTF8Encoding]::new($true).GetPreamble() + [Text.Encoding]::UTF8.GetBytes("# 用户规则`r`n*.log`r`n!important.log`r`n")
  [IO.File]::WriteAllBytes($ignore, $original)
  & $helper -Action Protect -ProjectRoot $root -Profile Documentation | Out-Null
  $bytes = [IO.File]::ReadAllBytes($ignore)
  Assert ([Convert]::ToBase64String($bytes[0..($original.Length-1)]) -eq [Convert]::ToBase64String($original)) 'Existing ignore bytes changed.'
  $hash = (Get-FileHash $ignore).Hash
  & $helper -Action Protect -ProjectRoot $root -Profile Documentation | Out-Null
  Assert ((Get-FileHash $ignore).Hash -eq $hash) 'Protection is not idempotent.'

  # CASE-GA-03: project and configured docs live below the Git root and contain spaces.
  # Expected: exact nested runtime bundle is ignored; sibling project and formal docs stage.
  $root = New-Repo 'nested space'
  $project = Join-Path $root 'app space'
  New-Item -ItemType Directory $project | Out-Null
  & $helper -Action Protect -ProjectRoot $project -DocsRoot 'design docs' -Profile Documentation | Out-Null
  Assert ((Test-Path "$project/.gitignore") -and -not (Test-Path "$root/.gitignore")) 'Nested protection wrote ancestor instead of project ignore.'
  Fixture $root 'app space/design docs/governance/reviews/archive/old.md'
  Fixture $root 'app space/design docs/governance/reviews/current.md'
  Fixture $root 'app space/design docs/governance/documentation.json'
  Fixture $root 'app space/design docs/governance/doc-index.md'
  Fixture $root 'app space/design docs/governance/guide.md'
  Fixture $root 'other/design docs/governance/reviews/archive/user.md'
  Git $root @('add', '--all') | Out-Null
  $staged = Git $root @('diff', '--cached', '--name-only')
  Assert ('app space/design docs/governance/reviews/archive/old.md' -notin $staged) 'Nested custom docs not protected.'
  foreach ($path in @('app space/design docs/governance/reviews/current.md','app space/design docs/governance/documentation.json','app space/design docs/governance/doc-index.md')) { Assert ($path -notin $staged) "Nested runtime bundle staged: $path" }
  Assert ('app space/design docs/governance/guide.md' -in $staged -and 'other/design docs/governance/reviews/archive/user.md' -in $staged) 'Nested scope swallowed durable/sibling evidence.'

  # CASE-GA-03b: an ancestor repository explicitly includes a nested local artifact.
  # Expected: protection reports that policy and preserves parent bytes without child override.
  $root = New-Repo 'ancestor-include'
  $project = Join-Path $root 'nested'
  Fixture $root '.gitignore' "!/nested/docs/governance/reviews/archive/keep.json`n"
  Fixture $project 'docs/governance/reviews/archive/keep.json'
  $parentHash = (Get-FileHash "$root/.gitignore").Hash
  Reject { & $helper -Action Protect -ProjectRoot $project -Profile Documentation } 'ARTIFACTS'
  $check = & $helper -Action Check -ProjectRoot $project -Profile Documentation | ConvertFrom-Json
  Assert ($check.decisionRequired -and @($check.violations | Where-Object reason -eq 'explicit-include-policy').Count -gt 0) 'Ancestor include policy omitted.'
  Assert ((Get-FileHash "$root/.gitignore").Hash -eq $parentHash -and -not (Test-Path "$project/.gitignore")) 'Ancestor policy silently overridden.'

  # CASE-GA-04: an already staged artifact cannot be made safe by ignore rules.
  # Expected: Check reports the tracked/index risk and neither operation removes the staged file.
  $root = New-Repo 'tracked'
  Fixture $root 'docs/governance/reviews/archive/old.json'
  Git $root @('add', '--all') | Out-Null
  $index = Join-Path $root '.git/index'
  $indexHash = (Get-FileHash $index).Hash
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'ARTIFACTS'
  $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert (($check | ConvertTo-Json -Depth 15) -match 'docs/governance/reviews/archive/old.json') 'Check omitted staged artifact risk.'
  Assert ((Get-FileHash $index).Hash -eq $indexHash) 'Protection/Check mutated Git index.'
  # CASE-GA-04b: user explicitly removes an artifact from the disposable index only.
  # Expected: cached deletion is not still treated as tracked; retained local bytes stay intact.
  Git $root @('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'fixture') | Out-Null
  $fileHash = (Get-FileHash "$root/docs/governance/reviews/archive/old.json").Hash
  Git $root @('rm', '--cached', 'docs/governance/reviews/archive/old.json') | Out-Null
  & $helper -Action Protect -ProjectRoot $root -Profile Documentation | Out-Null
  $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert (-not $check.decisionRequired -and @($check.violations).Count -eq 0) 'Cached deletion incorrectly treated as tracked.'
  Assert ((Get-FileHash "$root/docs/governance/reviews/archive/old.json").Hash -eq $fileHash) 'Index-only removal changed local bytes.'

  # CASE-GA-05: no repository exists. Expected: no Git init and no ignore file is created.
  $root = Join-Path $sandbox 'nongit'
  New-Item -ItemType Directory $root | Out-Null
  $protection = & $helper -Action Protect -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert ($protection.status -eq 'not-git' -and $check.status -eq 'not-git') 'Nonrepo status not explicit.'
  Assert (-not (Test-Path "$root/.git") -and -not (Test-Path "$root/.gitignore")) 'Nonrepo silently adopted.'

  # CASE-GA-05b: Git executable is unavailable to the public helper.
  # Expected: dependency failure is explicit and creates no ignore policy.
  $root = New-Repo 'missing-git'
  $priorPath = $env:PATH
  try {
    $env:PATH = ''
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'DEPENDENCY'
  } finally { $env:PATH = $priorPath }
  Assert (-not (Test-Path "$root/.gitignore")) 'Missing Git caused ignore mutation.'

  # CASE-GA-05c: metadata exists but points at a missing Git control directory.
  # Expected: reject broken Git rather than treating the project as safely unadopted.
  $root = Join-Path $sandbox 'broken-git'
  Fixture $root '.git' 'gitdir: missing-control-directory'
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'GIT'
  Reject { & $helper -Action Check -ProjectRoot $root -Profile Documentation } 'GIT'
  Assert (-not (Test-Path "$root/.gitignore")) 'Broken Git caused ignore mutation.'

  # CASE-GA-06: the policy protects scratch, while write ownership stays bounded.
  # Expected: sibling scratch stays local; unsafe traversal is rejected.
  $root = New-Repo 'work'
  & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work/generated-artifacts' | Out-Null
  Fixture $root '_work/generated-artifacts/render.png'
  Fixture $root '_work/user/reference.png'
  Git $root @('add', '--all') | Out-Null
  $staged = Git $root @('diff', '--cached', '--name-only')
  Assert ('_work/generated-artifacts/render.png' -notin $staged -and '_work/user/reference.png' -notin $staged) 'Work ignore scope wrong.'
  $hash = (Get-FileHash "$root/.gitignore").Hash
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '../outside' } 'PATH|UNSAFE|outside|escape|relative'
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work' } 'PATH|UNSAFE|bounded|task|scope|ARTIFACTS'
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation -DocsRoot '../outside' } 'PATH|UNSAFE|outside|escape|relative'
  Assert ((Get-FileHash "$root/.gitignore").Hash -eq $hash) 'Rejected unsafe path changed ignore file.'

  # CASE-GA-06b: a nonempty work subtree has no existing ownership/protection policy.
  # Expected: request a decision before silently claiming or ignoring the existing files.
  $root = New-Repo 'uncertain-work'
  Fixture $root '_work/generated-artifacts/existing.png'
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work/generated-artifacts' } 'ARTIFACTS'
  Assert (-not (Test-Path "$root/.gitignore")) 'Uncertain Work ownership wrote policy.'
  # CASE-GA-06c: the user already protects that exact nonempty work subtree.
  # Expected: reuse the effective narrow rule without touching user policy bytes.
  Fixture $root '.gitignore' "/_work/generated-artifacts/`n"
  $hash = (Get-FileHash "$root/.gitignore").Hash
  & $helper -Action Protect -ProjectRoot $root -Profile Work -WorkPath '_work/generated-artifacts' | Out-Null
  Assert ((Get-FileHash "$root/.gitignore").Hash -eq $hash) 'Exact Work ignore reuse changed user bytes.'
  Test-NestedWorkReuse

  # CASE-GA-07: a child ignore file explicitly re-includes generated files.
  # Expected: Check reports the conflict instead of silently claiming full protection.
  $root = New-Repo 'conflict'
  Fixture $root 'docs/governance/reviews/.gitignore' "!archive/`n!archive/**`n"
  Fixture $root 'docs/governance/reviews/archive/old.md'
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'ARTIFACTS'
  $check = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert ($check.decisionRequired -and @($check.violations).Count -gt 0) 'Child ignore override not reported.'
  Assert ((Get-Content "$root/docs/governance/reviews/.gitignore" -Raw) -eq "!archive/`n!archive/**`n") 'User child ignore rewritten.'

  # CASE-GA-08: Check inspects an existing repository without writing ignore or index bytes.
  # Expected: ignore policy, index and retained recovery output remain byte-identical on disk.
  $root = New-Repo 'readonly'
  Fixture $root 'docs/governance/.pending.json' 'recovery-evidence'
  Fixture $root '.gitignore' '# user only'
  Fixture $root 'source.txt'
  Git $root @('add', 'source.txt') | Out-Null
  $before = @((Get-FileHash "$root/.gitignore").Hash, (Get-FileHash "$root/.git/index").Hash, (Get-FileHash "$root/docs/governance/.pending.json").Hash)
  & $helper -Action Check -ProjectRoot $root -Profile Documentation | Out-Null
  $after = @((Get-FileHash "$root/.gitignore").Hash, (Get-FileHash "$root/.git/index").Hash, (Get-FileHash "$root/docs/governance/.pending.json").Hash)
  Assert (($before -join ',') -eq ($after -join ',')) 'Check wrote ignore, index or recovery artifact.'

  # CASE-GA-09a: real documentation lifecycle protects before creating/replacing a review.
  # Expected: repeated RecordReview retains all local bundle bytes; formal user records stage.
  $root = New-Repo 'doc-caller'
  $documentation = Join-Path $repo 'skills/team-core/scripts/documentation.ps1'
  Fixture $root 'docs/PRD/product.md' '# Requirement'
  Fixture $root 'docs/governance/guide.md' '# User-authored governance guide'
  # CASE-GA-09a invalid input: adoption is requested with an escaped extra source path.
  # Expected: reject before creating ignore rules or governance state.
  Reject { & $documentation -Action Initialize -ProjectRoot $root -AdditionalPaths '../outside' } 'PATH'
  Assert (-not (Test-Path "$root/.gitignore") -and -not (Test-Path "$root/docs/governance/documentation.json")) 'Invalid documentation input caused mutation.'
  $before = @(Get-ChildItem $root -Recurse -Force -File | ForEach-Object { $_.FullName + ':' + (Get-FileHash $_.FullName).Hash }) -join ','
  & $documentation -Action Scan -ProjectRoot $root | Out-Null
  $after = @(Get-ChildItem $root -Recurse -Force -File | ForEach-Object { $_.FullName + ':' + (Get-FileHash $_.FullName).Hash }) -join ','
  Assert ($before -eq $after -and -not (Test-Path "$root/.gitignore")) 'Unadopted Scan mutated repository.'
  & $documentation -Action Initialize -ProjectRoot $root | Out-Null
  Write-ReviewInput $root
  & $documentation -Action RecordReview -ProjectRoot $root -ReviewInput '_work/review-input.json' | Out-Null
  & $documentation -Action RecordReview -ProjectRoot $root -ReviewInput '_work/review-input.json' | Out-Null
  $archived = @(Get-ChildItem "$root/docs/governance/reviews/archive" -File)
  Assert ($archived.Count -eq 1 -and $archived[0].Extension -ceq '.json') 'Repeated review must retain the prior assessment as a single JSON archive.'
  $before = @(Get-ChildItem $root -Recurse -Force -File | ForEach-Object { $_.FullName + ':' + (Get-FileHash $_.FullName).Hash }) -join ','
  & $documentation -Action Scan -ProjectRoot $root | Out-Null
  & $documentation -Action Status -ProjectRoot $root | Out-Null
  & $documentation -Action Validate -ProjectRoot $root -Scope fixture -Task 'Protect generated review' | Out-Null
  $after = @(Get-ChildItem $root -Recurse -Force -File | ForEach-Object { $_.FullName + ':' + (Get-FileHash $_.FullName).Hash }) -join ','
  Assert ($before -eq $after) 'Readonly documentation calls mutated files.'
  # Checkpoint: ordinary staging changes only the index; all generated local bytes survive.
  $bundleHashes = @{}
  foreach ($path in @('docs/governance/documentation.json','docs/governance/doc-index.md','docs/governance/reviews/fixture.json','docs/governance/reviews/fixture.md')) { $bundleHashes[$path] = (Get-FileHash (Join-Path $root $path)).Hash }
  Git $root @('add', '--all') | Out-Null
  $staged = Git $root @('diff', '--cached', '--name-only')
  Assert (@($staged | Where-Object { $_ -like 'docs/governance/reviews/*' -or $_ -in @('docs/governance/documentation.json','docs/governance/doc-index.md') }).Count -eq 0) 'Runtime-generated bundle staged.'
  Assert ('docs/PRD/product.md' -in $staged -and 'docs/governance/guide.md' -in $staged) 'Formal requirement or user governance guide hidden.'
  foreach ($path in $bundleHashes.Keys) { Assert ((Get-FileHash (Join-Path $root $path)).Hash -eq $bundleHashes[$path]) "Staging lost/changed local bundle bytes: $path" }

  # CASE-GA-09b: a linked worktree has a .git file rather than a metadata directory.
  # Expected: protection belongs to that checkout only and staged paths remain exact.
  $root = New-Repo 'main-worktree'
  Fixture $root 'source.txt'
  Git $root @('add', '--all') | Out-Null
  Git $root @('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'fixture') | Out-Null
  $worktree = Join-Path $sandbox 'linked worktree'
  Git $root @('worktree', 'add', '--quiet', '--detach', $worktree) | Out-Null
  & $helper -Action Protect -ProjectRoot $worktree -Profile Documentation | Out-Null
  Fixture $worktree 'docs/governance/reviews/archive/old.md'
  Fixture $worktree 'docs/governance/reviews/current.md'
  Fixture $worktree 'docs/governance/documentation.json'
  Fixture $worktree 'docs/governance/doc-index.md'
  Fixture $worktree 'docs/governance/guide.md'
  Fixture $worktree 'docs/PRD/product.md'
  Git $worktree @('add', '--all') | Out-Null
  $staged = Git $worktree @('diff', '--cached', '--name-only')
  Assert ('docs/governance/reviews/archive/old.md' -notin $staged -and 'docs/PRD/product.md' -in $staged) 'Linked worktree protection failed.'
  foreach ($path in @('docs/governance/reviews/current.md','docs/governance/documentation.json','docs/governance/doc-index.md')) { Assert ($path -notin $staged) "Linked worktree bundle staged: $path" }
  Assert ('docs/governance/guide.md' -in $staged) 'Linked worktree user governance guide hidden.'
  Assert (-not (Test-Path "$root/.gitignore")) 'Linked worktree mutated main checkout.'

  # Verified macOS temporary-root aliases keep Git policy discovery on the same tree.
  # Expected: Protect/Check work through /tmp or /var without duplicate policy changes.
  $root = New-Repo 'system-alias'
  if ($IsMacOS -and ($root.StartsWith('/private/tmp/') -or $root.StartsWith('/private/var/'))) {
    $aliasRoot = $root.Substring('/private'.Length)
    & $helper -Action Protect -ProjectRoot $aliasRoot -Profile Documentation | Out-Null
    $ignoreHash = (Get-FileHash "$root/.gitignore").Hash
    $aliasCheck = & $helper -Action Check -ProjectRoot $aliasRoot -Profile Documentation | ConvertFrom-Json
    Assert ($aliasCheck.status -eq 'clean' -and (Get-FileHash "$root/.gitignore").Hash -ceq $ignoreHash) 'Aliased artifact audit failed or changed policy.'
  } else { Write-Output 'N/A: artifact macOS system alias fixture unavailable on this host.' }

  # Case-distinct review subtrees have separate local include policies on sensitive volumes.
  # Expected: Check reports both declarations; Protect preserves both files and root policy.
  $root = New-Repo 'case-distinct-policy'
  if (Test-CaseSensitiveFixture $root) {
    Fixture $root 'docs/governance/reviews/Case/.gitignore' "!upper.md`n"
    Fixture $root 'docs/governance/reviews/Case/upper.md'
    Fixture $root 'docs/governance/reviews/case/.gitignore' "!lower.md`n"
    Fixture $root 'docs/governance/reviews/case/lower.md'
    $caseCheck = & $helper -Action Check -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
    foreach ($policy in @('docs/governance/reviews/Case/.gitignore','docs/governance/reviews/case/.gitignore')) {
      Assert (@($caseCheck.violations | Where-Object { $_.path -ceq $policy -and $_.reason -eq 'explicit-include-policy' }).Count -eq 1) 'Case-distinct include policy was omitted.'
    }
    $upperHash = (Get-FileHash "$root/docs/governance/reviews/Case/.gitignore").Hash
    $lowerHash = (Get-FileHash "$root/docs/governance/reviews/case/.gitignore").Hash
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'ARTIFACTS'
    Assert (-not (Test-Path "$root/.gitignore") -and (Get-FileHash "$root/docs/governance/reviews/Case/.gitignore").Hash -ceq $upperHash -and (Get-FileHash "$root/docs/governance/reviews/case/.gitignore").Hash -ceq $lowerHash) 'Case-distinct policy rejection changed files.'
  } else { Write-Output 'N/A: artifact case-distinct policies require a case-sensitive fixture volume.' }

  # CASE-GA-09c: a docs directory is a junction into an external fixture directory.
  # Expected: reject the linked ancestor before writing ignore or target artifacts.
  $root = New-Repo 'linked-path'
  $outside = Join-Path $sandbox 'junction-target'
  New-Item -ItemType Directory $outside | Out-Null
  New-TestDirectoryLink "$root/docs" $outside
  Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'PATH|linked|reparse|unsafe'
  Assert (-not (Test-Path "$root/.gitignore") -and @(Get-ChildItem $outside -Force).Count -eq 0) 'Linked path rejection wrote files.'
  Remove-TestLink "$root/docs"
  # A missing linked target cannot grant ownership of future artifact directories.
  # Expected: reject without writing .gitignore or recreating the target.
  New-TestDirectoryLink "$root/docs" $outside
  Remove-Item -LiteralPath $outside -Force
  try {
    Reject { & $helper -Action Protect -ProjectRoot $root -Profile Documentation } 'PATH|linked|reparse|unsafe'
    Assert (-not (Test-Path "$root/.gitignore") -and -not (Test-Path $outside)) 'Dangling artifact ancestor created files.'
  } finally { Remove-TestLink "$root/docs" }
  # A verified governance directory exclusion covers future records. Private coverage stays local.
  foreach ($source in @('.gitignore','.git/info/exclude')) {
    $root = New-Repo ('covered-' + (Split-Path -Leaf $source))
    Fixture $root $source "/docs/governance/`n"
    $before = Get-WorkFixtureFingerprint $root
    $result = & $helper -Action Protect -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
    $expected = if ($source -eq '.gitignore') { 'repository' } else { 'checkout-only' }
    Assert ($result.policySource -eq $expected -and -not $result.rulesAdded.Count) 'Redundant governance rules.'
    Assert ((Get-WorkFixtureFingerprint $root) -eq $before) 'Reused protection mutated fixture.'
  }
  # A single excluded leaf cannot protect all governance records.
  $root = New-Repo 'partial-private'
  Fixture $root '.git/info/exclude' '/docs/governance/documentation.json'
  $partial = & $helper -Action Protect -ProjectRoot $root -Profile Documentation | ConvertFrom-Json
  Assert ($partial.rulesAdded.Count -gt 0) 'Partial governance policy bypassed protection.'
  Test-BundleConflicts
  Test-BundleClone
  Write-Host 'PASS: generated artifact Git boundaries (CASE-GA-01..09,12..14).'
} finally {
  $env:GIT_CONFIG_GLOBAL = $priorGitGlobal
  $env:GIT_CONFIG_NOSYSTEM = $priorGitSystem
  # Delete only this invocation's verified disposable root; preserve all actual project files.
  $resolved = [IO.Path]::GetFullPath($sandbox)
  $resolvedParent = [IO.Path]::GetFullPath((Split-Path -Parent $resolved))
  if ($resolvedParent.TrimEnd('/','\') -eq $tempParent.TrimEnd('/','\') -and
      (Split-Path -Leaf $resolved) -like 'codex-artifacts-test-*') {
    if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
  } else { throw 'Refusing unsafe fixture cleanup.' }
  Assert (-not (Test-Path -LiteralPath $resolved)) 'Owned fixture cleanup failed.'
  if ($WorkPolicyOnly) { Write-Host 'Owned Work-policy fixture removed.' }
}
