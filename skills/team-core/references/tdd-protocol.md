# TDD protocol

Use this protocol with the [Test & Acceptance Contract](test-acceptance-contract.md) for `$team-dev` work, whether reached through direct invocation or selected by the Team entry explicitly or through task matching. Apply the [risk-proportional light path](execution-contract.md#risk-proportional-light-path): an eligible task may keep concise TDD evidence in an existing suitable record without the stage-packet schema. The behavior-first evidence and practical alternatives below still apply.

For application AI behavior, also apply the [AI evaluation contract](ai-evaluation.md). Plan and calibrate stochastic evaluation cases before the change and capture a baseline when authorized, but do not call a baseline Red unless the test assertion actually fails. Keep the existing tracks and packet schema; use a justified `test-after` or `manual-or-environmental` track when nondeterminism prevents reliable pre-change failure evidence.

## Select one track per material behavior

| Track | Use when | Required record |
| --- | --- | --- |
| `test-first` | A deterministic behavior has a practical automated observation point. | Test identity, failing Red command/result before production implementation, passing Green command/result after implementation, and relevant post-refactor rerun or a concrete `not needed` rationale. |
| `test-after` | Automated coverage is valuable but a test cannot reasonably precede this implementation. | Specific reason, smallest reliable automated evidence, and final result. This is an exception, not a default. |
| `manual-or-environmental` | The behavior is UI-heavy, externally owned, unsafe, exploratory, nondeterministic, or unavailable in the test environment. | Specific reason, controlled environment/contract/E2E/manual plan, prerequisites, cleanup, and result when available. |

Never claim a Red result retrospectively. Record the named test, command, and observed failure before production implementation for every completed `test-first` behavior. After Green, rerun relevant tests following refactoring. Do not use a line-coverage percentage as a substitute for behavior evidence.

Apply the [manual scope and automated coverage contract](test-acceptance-contract.md#manual-scope-and-automated-coverage) when users add/change test cases or requirements. Reassess affected behavior-to-test mappings and tracks, update E2E plus applicable other-layer assertions and rerun affected checks. New planned scenarios do not inherit an earlier Green; a requirement received after implementation does not justify fabricated pre-implementation Red evidence. Keep automation gaps, user decisions and archived baselines explicit.

## Standard-path stage packet requirements

Use the target repository's equivalent QA convention when one exists; otherwise use `scripts/stage-verification.ps1` to create `docs/verification/active/<stage-slug>.md`. Its TDD behavior matrix maps each material behavior to risk, test layer, track, test identity, Red/Green/refactor evidence, exception rationale, owner, status, and manual evidence.

Run `stage-verification.ps1 -Action Validate` after the contract is filled and again before handoff. Validation is read-only. It rejects ambiguous packet structure, missing required fields, unsupported tracks or statuses, non-test-first rows without a concrete reason, and completed test-first rows without evidence. For the [human acceptance checkpoint](test-acceptance-contract.md#readiness-for-human-acceptance), add `-RequireAutomatedEvidence` and reconcile the reported exceptions and manual cases.

## Status and exceptions

Matrix status is one of `planned`, `written`, `failing as intended`, `passing`, `manual pending`, `manually verified`, or `exception accepted`.

`exception accepted` needs a stated risk and the user or authorized maintainer who accepted it. A missing test environment is a remaining risk, not passing evidence. Keep test data, fixtures, credentials, external side effects, and cleanup within the target repository's safety rules.

The packet has exactly one `Final manual status` and one `Final manual evidence` field. Its allowed status values are `manual pending`, `manually verified`, `failed`, and `deferred by user`; every non-pending outcome names its observed result or deferral. Only `manually verified` or `deferred by user` permits archival; historical notes never change this state.

## Workflow use

- `$team-plan` identifies likely behavior-to-test mappings, tracks, test entrypoints, and environment unknowns.
- `$team-dev` creates and validates the packet before writers start on the standard path, then reconciles every row before close. Eligible light work uses concise evidence in a suitable existing record.
- `$team-debug` captures a minimal failing regression reproduction where practical before it recommends a repair.
- `$team-review` audits behavior-to-test traceability, unsupported exceptions, Red/Green evidence, and regression gaps.
- `testing-engineering` selects the narrowest observable test layer and evaluates evidence quality.
