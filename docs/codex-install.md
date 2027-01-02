# Install the Kit for Codex

This guide installs the Codex Multi-Agent Kit for the user account on the machine running PowerShell. It covers initial installation and updates from a selected local checkout. Bootstrapping does not require the Kit to be installed first or a Kit workflow role to be available. Use [safe deployment](safe-deployment.md) for conflict recovery, stable snapshots, downgrade, or direct deployment from a locally available Git commit or tag.

## Before you start

- Use PowerShell 7. A local directory or working-tree source can be deployed without Git; Git is required for `-GitRef`, and source commit provenance is recorded when available. Do not install missing tools automatically. The installer scripts are run from the Kit source checkout; an already-installed Kit is not required.
- Run the commands on the machine and under the user account where the agents and Skills should be installed. A repository open on another computer or a remote Codex executor does not install files on your local computer.
- If the user provides only the repository URL, first inspect its README and installation guide through an available repository or browser view. If those sources cannot be read, obtain the repository before acting; do not install from snippets. Then use the local executor on the target machine. A remote or cloud executor cannot write to the user's local Codex homes.
- If no local checkout is available, ask the user to confirm a safe, new, empty clone destination before acquiring the source. Never clone over or replace a non-empty directory. After checkout, read the selected revision's local `AGENTS.md` and `docs/codex-install.md` before running any commands. If the destination or source is uncertain, stop and resolve it first.
- Select the exact checkout you intend to use. Do not assume that the default branch is the newest or a stable release. The repository `VERSION` file identifies the package version, not a guarantee that a branch or commit is stable.
- If the checkout is a Git repository, inspect the selected commit and whether the working tree has local changes. Do not deploy an unexpected or unreviewed checkout. An install from a working tree can include its local edits.
- The manager does not fetch a ref or switch your checkout. For an exact Git-ref deployment, follow the separate procedure in [safe deployment](safe-deployment.md).

The full `install-user.ps1` and `update-user.ps1` entrypoints also establish the optional Task Board runtime. They reuse Node.js only when its version is `>=26.13.0` and `<27` and its actual built-in SQLite version is `>=3.54.0`; otherwise they provision the pinned Node.js `26.13.0` into a private, versioned directory under the selected Agents home. The official archive digest is verified before extraction; only the Node executable and its `LICENSE` are retained. `-Offline` forbids network acquisition. Installation first reuses a verified managed runtime, then checks for a compatible runtime on `PATH`. If neither is available offline, supply the exact platform archive through `-RuntimeArchivePath` for local provisioning. This does not change `PATH` or install global npm packages. The Task Board is unnecessary for ordinary questions, brief explanations and standalone read-only consultation/review; authorized execution tasks use its visibility checkpoint by default, subject to user opt-out and prerequisite availability. See the [platform support matrix](platform-support.md#platform-matrix-and-evidence) for verified platforms.

Full installation accepts `-SourceRoot`, `-GitRef`, `-RuntimeArchivePath`, and `-Offline` in addition to the deployment options. A selected Git ref is resolved and digest-checked. No custom executable pointer is persisted. `-WhatIf` is read-only and does not download or provision a runtime. Inspect current command help for exact parameter sets.

Check the PowerShell version and the source you selected:

```powershell
$PSVersionTable.PSVersion
git --version
```

After the user confirms the destination, substitute the trusted URL and confirmed new empty directory:

```powershell
git clone <trusted-repository-url> <new-empty-directory>
Set-Location <new-empty-directory>
```

For an existing checkout, change to its root directory. Run all remaining commands from the root of the selected Kit checkout.

Then inspect the selected source:

```powershell
Get-Content .\VERSION
git rev-parse HEAD
git status --short
```

Run the Git commands from the selected repository when it is a Git checkout. A local directory or working-tree deployment can proceed without Git; when Git metadata is unavailable, commit/ref provenance is simply unavailable. Git is required to select `-GitRef`; if that requested ref cannot be resolved and verified, stop before deployment.

## Preview and install

For a combined commit, push and install request, finish the authorized commit and
publication first and confirm the final remote commit. Then preview and install
that exact source once. Reuse matching review and test evidence under the
[delivery contract](../skills/team-core/references/git-delivery.md#bounded-combined-delivery);
refresh only affected evidence and the operation's current source/target checks.
An installation-only request may still use its explicitly selected local source;
it does not require publication or authorize Git actions.

Validate the selected source first:

```powershell
.\scripts\validate.ps1
```

For a first installation, preview the installer:

```powershell
.\scripts\install-user.ps1 -WhatIf
```

For an existing installation, first inspect its status and integrity, then preview the update:

```powershell
.\scripts\deploy-user.ps1 -Action Status
.\scripts\deploy-user.ps1 -Action Verify
.\scripts\update-user.ps1 -WhatIf
```

Review the preview's planned add, replace, and remove operations, target homes, source provenance, package digest, and confirmation message. Compare the reported source commit/provenance with the intended checkout, and compare its `VERSION` separately because the package version is not a commit identity. `Verify` checks the installed payload against its receipt; a successful check of an older installation does not prove that the selected checkout has been installed. After deployment, compare the receipt provenance reported by `Status` with the source you selected.

Run the matching command without `-WhatIf` only when the user has explicitly requested installation or update and the preview matches the intended source and target. If source validation, preview, or verification reports a failure or unexpected result, stop and resolve it before continuing; do not treat a failed check as a pass:

```powershell
.\scripts\install-user.ps1
# or, for an existing installation:
.\scripts\update-user.ps1
```

After a successful actual installation or update, the Kit displays a brief optional Impeccable reminder linking to its [getting-started guide](https://impeccable.style/tutorials/getting-started/). Impeccable is not an installation prerequisite and the Kit does not detect, download, or install it; the reminder is not shown for a preview or failed deployment. If you install it separately, use its accessible guidance for relevant design/UI work unless the user opts out. See the Kit's [usage guide](../skills/team-core/references/impeccable-usage.md), [adapter](../skills/team-core/references/impeccable-integration.md), and [official repository](https://github.com/pbakaus/impeccable).

Do not add `-Force` to get past a conflict. Stop, inspect the named destination and ownership, and choose a documented recovery path. `-Force` backs up and replaces the selected managed unit; it is a separate, consequential choice. Do not run recovery or pruning automatically. See [safe deployment](safe-deployment.md) for conflict resolution, backup retention, interruption recovery, and rollback.

The deployment manager installs receipt-owned agents and complete Skill directories in the current user's Codex homes (by default `~/.codex/agents` and `~/.agents/skills`). The full install/update wrapper additionally reuses or provisions the pinned private Node.js runtime required by the installed Task Board launcher. The lower-level payload-only `deploy-user.ps1` remains offline and does not acquire dependencies. Both flows preserve global `PATH`, global npm packages, and the source checkout. The full wrapper only edits Codex settings when you explicitly opt in to Observer registration. If you use custom homes, pass the same explicit home options to status, verification, preview, and deployment commands. See [safe deployment](safe-deployment.md). Configuration fragments in `config/` are optional and must be handled separately by the user.

### Optional Team routing for all repositories

If you want Codex to start engineering tasks through Team by default, explicitly opt in with `-EnableTeamGuidance` on install or update. Preview the selected Codex home first and run the same command without `-WhatIf` after you accept the change.

```powershell
.\scripts\install-user.ps1 -EnableTeamGuidance -WhatIf
# For an existing installation:
.\scripts\update-user.ps1 -EnableTeamGuidance -WhatIf
```

The option appends one marked section to the selected Codex home's `AGENTS.md` and backs up its original bytes. A missing file is created. Repeating the option recognizes the current section. An exact older Kit section can be upgraded with the same explicit option and a backup; surrounding user edits are preserved. A nonempty `AGENTS.override.md`, an edited managed section, or an unsafe path requires separate review. Omitting the option leaves the global instructions alone.

To enable just this preference for an already-installed Kit, run `.\scripts\enable-team-guidance.ps1 -WhatIf`, then run it again without `-WhatIf`. Pass the same `-CodexHome` and `-AgentsHome` when you use custom homes. The instruction covers engineering tasks, keeps small tasks on the light path, and respects explicit user choices. To turn it off, remove the section between its begin and end markers while keeping the rest of the file. Kit rollback handles the managed payload separately.

Verify in a fresh Codex chat with a normal engineering request that omits the Skill name. Check that the agent reads the Team entry and selects the appropriate workflow before acting. The file provides startup guidance, and actual execution is verified separately.

### Optional Team Observer

Check `observerStatus` on every full install or update, even when you did not request a configuration change. In a preview this describes the current registration. The separate `observer` preview describes the requested change. After deployment the installer reads the selected homes again.

| Result | Meaning |
| --- | --- |
| `disabled` | No managed registration. The installed code alone cannot open a panel. |
| `registered` | The MCP block, Hook groups, presentation mode and required executable paths were checked. Only `auto` requests automatic display. |
| `needs-attention` | The check could not confirm the registration. Inspect the reported category and run the status command below with the same homes. Preserve existing settings until the discrepancy is understood. |

The offline check leaves Hook trust and live display unverified. For a live check, review the Observer Hooks in Codex, start a new session with a small development task and check for a task update and fresh activity. A queued view or a successful manual diagnostic does not establish automatic opening. Report registration, actual Hook activity and observed presentation separately.

Preview the named MCP server and lifecycle Hook registration in the selected Codex home. Remove `-WhatIf` when you want to enable it. For an update, use the same arguments with `update-user.ps1`.

```powershell
.\scripts\install-user.ps1 -EnableObserver -ObserverPresentation Auto -WhatIf
```

The selected presentation defaults to `Auto`. Use `Manual` for on-request display or `Off` to keep the panel closed while retaining observation. To disable collection as well, remove the registration with `-Action Disable`. Without `-EnableObserver`, fresh installs leave settings alone and updates keep an existing opt-in. Enabling Observer does not enable global Team routing guidance. If normal engineering requests need Team routing by default, review the separate `-EnableTeamGuidance` option above.

The registration adds a marked `mcp_servers.team_observer` entry to `config.toml` and the Kit's own Hook groups to `hooks.json`. Existing Hook groups and settings are preserved. A conflicting registration, edited Kit entry, inline TOML Hook configuration, or unsafe path is reported for inspection. The installer never edits Hook trust. Review and trust the exact definitions using the Codex Hook interface for your client, then start a new session to check whether the MCP and events are available. See the [Codex Hooks guide](https://learn.chatgpt.com/docs/hooks).

For optional native scheduling reminders on an installed Kit, preview `./scripts/configure-team-observer.ps1 -Action Enable -Presentation Auto -DispatchSignals -WhatIf`. After approval, repeat without `-WhatIf` and review the changed Hook definitions in Codex. Check `dispatchSignals` with `-Action Status`. To disable reminders while keeping observation, use `-Action Enable -Presentation Auto -DispatchSignals:$false`. The [Lead dispatch contract](../skills/team-core/references/orchestration-cli.md#coordinated-execution) requires an exact active session, turn and worker binding. Registration alone cannot start a worker.

Use the standalone registration command with an already installed Observer-capable Kit. These commands use the same `-CodexHome` and `-AgentsHome` options as installation.

```powershell
.\scripts\configure-team-observer.ps1 -Action Enable -Presentation Manual -WhatIf
.\scripts\configure-team-observer.ps1 -Action Status
.\scripts\configure-team-observer.ps1 -Action Disable -WhatIf
```

Before uninstalling the Kit or restoring a payload that predates the Observer, end the sessions using it and rerun `-Action Disable` without `-WhatIf`. This removes the Kit's definitions and disables collection while retaining local observation history and existing Task Board records. The deployment manager blocks a downgrade that would leave the registration pointing to missing code. If an interrupted or edited registration reports a conflict, compare the marked block in `config.toml` and the associated command groups in `hooks.json` with the Kit's settings. Resolve only the affected entries before retrying. Active sessions may keep a previously loaded configuration until they end.

## Check discovery and report

The full installer checks the trusted checkout when it is the selected source, probes the required Node and SQLite runtime before deployment, and verifies the exact installed payload against its receipt. Alternate directories and Git refs supply package data. The installer does not launch code from the selected payload.

After deployment, use receipt verification to check the installed files. For a source you trust to execute, run the installed Task Board launcher separately to check its health:

```powershell
.\scripts\deploy-user.ps1 -Action Status
.\scripts\deploy-user.ps1 -Action Verify
$launcher = Join-Path $HOME '.agents/skills/team-core/scripts/task-board.ps1'
& $launcher -BoardArguments @('runtime-doctor')
```

The launcher is ready for Board use when its doctor reports `available: true`. If receipt verification or the separate launcher check fails, inspect the status and follow [safe deployment](safe-deployment.md) to restore a verified snapshot or repair. Compare version and source provenance with the selected checkout. Keep receipts private: status and backup metadata can contain local paths or machine-specific details.

Open a fresh Codex conversation or restart the client if a newly installed Skill does not appear. Files on disk do not prove that the active client loaded a Skill or agent. See OpenAI's [Skills discovery guidance](https://learn.chatgpt.com/docs/build-skills) and [subagent guidance](https://learn.chatgpt.com/docs/agent-configuration/subagents) for their current discovery behavior. A packaged agent name or model assignment is not proof that the target account has that role or model available. If you want to check a named role or model, check availability in the target account/client separately; this optional check does not require the Kit to be installed first.

When handing back the result, summarize the package version, selected source/ref and whether it had local changes, the checks run, whether a backup was created, and any remaining discovery or availability gap. Do not paste raw receipts, backup contents, or personal machine paths into public notes.
