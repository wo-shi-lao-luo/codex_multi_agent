# Source routing and local link checks only. No simulated or human usability claim.
#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$skillsRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'skills'
$ux = Join-Path $skillsRoot 'ux-design'
$entry = Get-Content -LiteralPath (Join-Path $ux 'SKILL.md') -Raw -Encoding utf8

# Each decision must be reachable on demand. A working index alone is insufficient
# if a downstream role still routes to the retired, combined guide.
foreach ($topic in Get-ChildItem -LiteralPath (Join-Path $ux 'references') -Filter '*.md' -File) {
  if (!$entry.Contains("](references/$($topic.Name))")) { throw "Unrouted UX topic $topic" }
}
$consumers = @('frontend-design','frontend-engineering','ai-engineering','ai-testing-engineering',
  'team-core','team-plan','team-dev','team-task-docs','testing-engineering','code-review')
foreach ($skill in $consumers) {
  $caller = Get-Content -LiteralPath (Join-Path $skillsRoot "$skill/SKILL.md") -Raw -Encoding utf8
  if (!$caller.Contains('](../ux-design/')) { throw "Missing UX route for $skill" }
}

# Verify cross-Skill handoffs including fragments. Scope heading normalization to
# the simple English anchors in this guide, leaving other Markdown to docs checks.
foreach ($doc in Get-ChildItem -LiteralPath $skillsRoot -Recurse -Filter '*.md' -File) {
  $body = Get-Content -LiteralPath $doc.FullName -Raw -Encoding utf8
  if ($body -match 'ui-design-and-evaluation\.md') { throw "Retired UX link in $doc" }
  foreach ($link in [regex]::Matches($body,'\]\(([^()#:\s]+\.md)(?:#([-\w]+))?\)')) {
    $relative = $link.Groups[1].Value
    if (!$doc.FullName.StartsWith($ux) -and !$relative.Contains('ux-design/')) { continue }
    $target = Join-Path $doc.DirectoryName $relative
    if (!(Test-Path -LiteralPath $target -PathType Leaf)) { throw "Missing $target from $doc" }
    $anchor = $link.Groups[2].Value
    if (!$anchor) { continue }
    $headings = Get-Content -LiteralPath $target -Encoding utf8 | ForEach-Object {
      if ($_ -match '^#{1,6} (.+)$') { $Matches[1].ToLowerInvariant() -replace '[^\w -]','' -replace ' ','-' }
    }
    if ($anchor -cnotin $headings) { throw "Missing $target#$anchor from $doc" }
  }
}
Write-Host 'PASS: UX topic, caller and cross-Skill link checks'
