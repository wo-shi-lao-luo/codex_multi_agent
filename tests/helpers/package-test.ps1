# Shared transport and filesystem mechanisms for isolated package tests.
# Callers own scenarios, assertions, environment policy and final payload proofs.
#requires -Version 7.0
. (Join-Path $PSScriptRoot 'platform.ps1')
. (Join-Path $PSScriptRoot '../../skills/team-core/scripts/platform-filesystem.ps1')

# Run literal argv with independently drained pipes and caller-selected child env.
# Return exit/stdout/stderr unchanged; launch errors throw and parent env is untouched.
function Invoke-TestProcess {
  param(
    [Parameter(Mandatory)][string]$FilePath,
    [string[]]$ArgumentList = @(),
    [hashtable]$Environment = @{}
  )
  $start = [Diagnostics.ProcessStartInfo]::new($FilePath)
  $start.UseShellExecute = $false
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  foreach ($argument in $ArgumentList) { $start.ArgumentList.Add($argument) }
  foreach ($name in $Environment.Keys) { $start.Environment[$name] = $Environment[$name] }
  $process = [Diagnostics.Process]::Start($start)
  try {
    # Drain both pipes concurrently so either stream may exceed its pipe buffer.
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    $process.WaitForExit()
    return [pscustomobject]@{
      Exit = $process.ExitCode
      Out = $stdout.GetAwaiter().GetResult()
      Error = $stderr.GetAwaiter().GetResult()
    }
  } finally {
    $process.Dispose()
  }
}

# Copy exact package bytes with an explicit config choice and existing docs boundary.
# Narrow copies only the formatter guide; PublicDocs excludes this repository's
# local verification, history and governance. Reject overlapping roots before writes.
function Copy-TestPackage {
  param(
    [Parameter(Mandatory)][string]$SourceRoot,
    [Parameter(Mandatory)][string]$DestinationRoot,
    [Parameter(Mandatory)][ValidateSet('Narrow', 'PublicDocs')][string]$Profile,
    [Parameter(Mandatory)][bool]$IncludeConfig
  )
  $source = Get-TeamCanonicalRoot $SourceRoot
  $destination = Get-TeamCanonicalRoot $DestinationRoot -AllowMissing
  # Default APFS can resolve different casing to the same physical tree. Refuse
  # ambiguous overlap on every host without writing a filesystem probe.
  $comparison = [StringComparison]::OrdinalIgnoreCase
  $separator = [IO.Path]::DirectorySeparatorChar
  if ($source.Equals($destination, $comparison) -or
      $source.StartsWith($destination.TrimEnd('\','/') + $separator, $comparison) -or
      $destination.StartsWith($source.TrimEnd('\','/') + $separator, $comparison)) {
    throw 'Package source and destination must not overlap.'
  }
  if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Package source directory does not exist: $source"
  }
  New-Item -ItemType Directory -Path $destination -Force | Out-Null
  $items = @('agents', 'skills', 'scripts')
  if ($IncludeConfig) { $items += 'config' }
  $items += 'VERSION'
  if ($Profile -eq 'Narrow') { $items += @('CHANGELOG.md', 'CHANGELOG.zh-CN.md') }
  # Public platform documents link to workflow sources when this package has them.
  if ($Profile -eq 'PublicDocs' -and (Test-Path -LiteralPath (Join-Path $source '.github') -PathType Container)) { $items += '.github' }
  foreach ($item in $items) {
    Copy-Item -LiteralPath (Join-Path $source $item) -Destination $destination -Recurse -Force
  }
  # Keep the generated Board paired with the exact inputs used by package validation.
  if (Test-Path -LiteralPath (Join-Path $source 'skills/team-core/runtime/task-board')) {
    $boardSource = Join-Path $destination 'packages'
    New-Item -ItemType Directory -Path $boardSource -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $source 'packages/task-board') -Destination $boardSource -Recurse
    Copy-Item -LiteralPath (Join-Path $source '.gitattributes') -Destination $destination
    foreach ($name in 'LICENSE','LICENCE','COPYING') {
      foreach ($relative in $name,"$name.txt","$name.md") {
        $license = Join-Path $source $relative
        if (Test-Path -LiteralPath $license -PathType Leaf) { Copy-Item -LiteralPath $license -Destination $destination }
      }
    }
  }
  if ($Profile -eq 'Narrow') {
    foreach ($relative in @('docs/formatter-tool.md')) {
      $target = Join-Path $destination $relative
      New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
      Copy-Item -LiteralPath (Join-Path $source $relative) -Destination $target
    }
  } else {
    $docsRoot = Join-Path $source 'docs'
    foreach ($document in Get-ChildItem -LiteralPath $docsRoot -File -Recurse -Force) {
      $relative = [IO.Path]::GetRelativePath($docsRoot, $document.FullName).Replace('\', '/')
      if ($relative -match '^(governance|superpowers|verification)/') { continue }
      $target = Join-Path $destination "docs/$relative"
      New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
      Copy-Item -LiteralPath $document.FullName -Destination $target
    }
    foreach ($document in Get-ChildItem -LiteralPath $source -Filter '*.md' -File -Force) {
      Copy-Item -LiteralPath $document.FullName -Destination $destination
    }
  }
}

# Fixture installs are offline; the runner can supply an explicitly selected archive.
function Get-TestOfflineInstallArguments {
  '-Offline'
  if ($env:CODEX_KIT_TEST_RUNTIME_ARCHIVE) { '-RuntimeArchivePath'; $env:CODEX_KIT_TEST_RUNTIME_ARCHIVE }
}

# A complete hidden-file-inclusive manifest detects additions, removals and byte edits.
# Return relative path TAB uppercase SHA256 lines in ordinal order, joined with LF.
function Get-TestFingerprint {
  param([Parameter(Mandatory)][string]$Root)
  $resolved = [IO.Path]::GetFullPath($Root)
  $manifest = [Collections.Generic.List[string]]::new()
  foreach ($file in Get-ChildItem -LiteralPath $resolved -Recurse -Force -File) {
    $relative = [IO.Path]::GetRelativePath($resolved, $file.FullName)
    $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    $manifest.Add("$relative`t$hash")
  }
  $manifest.Sort([StringComparer]::Ordinal)
  return ($manifest -join "`n")
}

# Remove only the caller's literal-prefix plus lowercase GUID direct OS-temp child.
# Validate even absent paths; reject reparse roots rather than following their target.
# Callers must supply the exact per-suite prefix, including its trailing hyphen.
function Remove-TestSandbox {
  param(
    [Parameter(Mandatory)][string]$Path,
    [Parameter(Mandatory)][string]$Prefix
  )
  $resolved = Get-TeamCanonicalRoot $Path -AllowMissing
  $temporaryParent = Get-TestTemporaryParent
  $actualParent = [IO.Path]::GetDirectoryName($resolved)
  $comparison = if ($IsWindows) {
    [StringComparison]::OrdinalIgnoreCase
  } else { [StringComparison]::Ordinal }
  $pattern = '^' + [regex]::Escape($Prefix) + '[a-f0-9]{32}$'
  if (-not $actualParent.Equals($temporaryParent, $comparison) -or
      [IO.Path]::GetFileName($resolved) -cnotmatch $pattern) {
    throw "Refusing cleanup outside owned test directory: $resolved"
  }
  $item = Get-Item -LiteralPath $resolved -Force -ErrorAction SilentlyContinue
  if ($null -ne $item) {
    if (-not $item.PSIsContainer -or
        ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
      throw "Refusing cleanup of non-directory or reparse root: $resolved"
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
