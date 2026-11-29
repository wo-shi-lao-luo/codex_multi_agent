# Release versioning

This kit uses semantic version syntax, but release-number decisions follow the product policy below.

## Third number: focused extensions and fixes

Increment the third number for fixes, documentation, tooling, and additions that extend an existing feature without introducing a major new capability. Example: `0.3.0` to `0.3.1` for adding stage-level test and acceptance support to the existing workflow harness.

## Second number: major capability or broad workflow change

Increment the second number for a large new feature or a substantial restructuring of existing behavior. Examples include a new durable workflow family, a materially different execution model, or an extensive compatibility-affecting redesign.

## First number: explicit product-release decision

Increment the first number only when the maintainer explicitly declares a formal stable release or intentionally begins a new major product line. Do not promote the first number merely because several small changes have accumulated. Starting a major product line and declaring a stable release are separate decisions: `1.0.0` may still be an alpha, beta, or review preview and does not automatically mean stable. Planned prerelease work uses the intended line with a suffix such as `1.1.0-alpha.1` or `1.1.0-beta.1` after that decision.

## Public documentation language pairs

The root `README.md` is the default English entrypoint; `README.zh-CN.md` is its Simplified Chinese counterpart. `CHANGELOG.md` and `CHANGELOG.zh-CN.md` carry the same release history. Keep both language pairs synchronized in the same change whenever factual setup, commands, models, supported capabilities, limitations or release information change. Technical code, paths, flags, model names and reasoning-effort values must match exactly; Chinese prose should convey the same meaning naturally rather than follow the English word for word. Preserve matching release versions, dates, categories and item counts, including historical entries.

For a content change to either language, run `scripts/validate-docs.ps1 -ProjectRoot .` and `tests/test-bilingual-docs.ps1`. These repository-only checks detect structural and technical drift; they do not validate translation meaning. Follow the root `AGENTS.md` rule for semantic review of both languages and bounded reuse of a reachable prior complete review. This requirement applies to this repository's two public document pairs, not to every project or every document. Do not put machine-specific absolute paths in public content.

## Release preparation versus execution

Updating already confirmed version/date/release notes is metadata preparation, not permission to publish a release, tag, merge or install. Classify its execution under the shared [risk-proportional execution contract](../skills/team-core/references/execution-contract.md). Factual metadata-only preparation can be Lead-owned with explicitly non-independent self-checks. A small diff that changes harness behavior, permissions or another material boundary is not metadata-only work.

Choose verification from the changed inputs and applicable due gate. For metadata-only preparation, run the paired-document checks above, check version/date/item alignment and outgoing scope, and run package validation once on the intended source. Do not run the package-validator regression suite, installation/deployment tests, or unrelated feature suites merely because the version or changelog changed. Run those relevant isolated suites when their implementation, assertions, dependencies or risk changed. Reuse only trustworthy reachable evidence with relevant input identity; invalidate affected evidence and honor any gate requiring a fresh result. A later delivery step can reuse valid checks rather than repeating them automatically, but still checks its own current index/history/target scope.

## Before merging to a release branch

Development branches may keep pending notes under `Unreleased`. Pull requests to either release branch must set `VERSION` above the target's current version, prepare both changelogs, and synchronize the README release labels and packaged version stamp. Always verify against the current target commit.

## Promote Beta to master

1. Review the changes on `master` since the previous synchronization. Bring each applicable hotfix into Beta and verify it there before selecting a candidate. A squash or equivalent fix is acceptable when the affected behavior is verified. Record the reviewed master commit and the exact tested Beta commit.
2. Preview tags use `vX.Y.Z-beta.N`, such as `v2.1.1-beta.1`. The root `VERSION` remains numeric for installation and package generation. A stable release uses the same numeric version as the pinned candidate and reserves the plain `vX.Y.Z` tag. Creating tags and publishing releases require separate release authorization.
3. Prepare a PR to `master` with the tested Beta tree, the stable README and changelogs, and `.github/release-promotion.json`. Record `betaCommit` and `masterBase` as full commit IDs. Include `betaPr` when using a same-repository PR to Beta. Both PRs may be reviewed in parallel. The stable merge check stays blocked until the pinned commit is on Beta or its PR is merged with exactly the tested tree. For a squash or rebase, the check verifies the merged tree on Beta using the merge commit from GitHub. Re-run the master check after Beta lands.
4. The release check verifies the target version, the reviewed master base, the Beta commit and version, and the promoted tree. Only the paired README and CHANGELOG files and the promotion record may differ from the tested Beta tree. Require the release check on both protected branches with the latest target commit. If master advances, refresh the reviewed base, candidate, and affected evidence before merging. Keep the record for traceability on later stable hotfixes.

## Publish a stable hotfix

Start from the current `master` and increment its patch version according to the existing version rules. Bring the fix back to Beta when applicable, without copying master release metadata. For example, a `1.2.1` emergency fix can be folded into an unmerged `2.1.1` Beta PR without changing its target version. Use a new preview sequence number if an earlier preview tag already exists. If either target has already published `2.1.1` or a later version, incorporate the applicable fix into Beta, choose a new version above both branches (for example `2.1.2`), and recheck affected behavior before promotion.

Run the release check for the actual target. For a local check of an in-flight Beta source, independently verify its exact head in GitHub, fetch that ref, and pass the verified commit as `-BetaPromotionPrHead`.

```powershell
pwsh -NoProfile -File scripts/validate-docs.ps1 -ProjectRoot . -ReleaseBaseRef origin/master
pwsh -NoProfile -File scripts/validate-docs.ps1 -ProjectRoot . -ReleaseBaseRef origin/Beta
```

## Before releasing

1. State the intended version and why its number changes at that level.
2. Set the new number in the root `VERSION` file on the target branch. Write the release notes in a topmost `## [Unreleased]` section in both changelogs, then run `pwsh -NoProfile -File scripts/sync-kit-version.ps1 -ReleaseDate YYYY-MM-DD`. The command labels both current README fields, promotes both pending sections without rewriting published history, and generates the installed Kit version metadata. On branches with Task Board, it also runs the existing Board builder. Supply `-NodePath` if Node is outside `PATH`. Run the command without `-ReleaseDate` to refresh generated files when both changelogs already have the version in `VERSION`.
3. Run the paired-document checks and package validation, plus isolated tests selected under the input/risk rule above. Report executed and reused evidence separately; do not claim absent CI, runtime or manual acceptance passed.
4. Only on a separate direct install/update request, preview and update the local installed kit after source checks pass, following the installation and safe-deployment guides.
5. Commit and push only when authorized and only from the verified source state. Release publication, tags and merging require their own authority; release preparation does not imply them.
