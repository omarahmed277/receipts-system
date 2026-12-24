# Project status

## Windows prototype

The current owner review covers the institution-only V5 Electron prototype. The [owner guide](docs/deployment/WINDOWS_V5_OWNER_GUIDE.md) covers monthly registers, individual result updates, local persistence, reconciliation and closing. Production integration and Android development are paused pending owner review.

## Prior production foundation status

**CONDITIONALLY READY**

V4.2 requirements are reconciled. Phase 2 includes exact decimal domain rules, shared mobile contracts and eight staged forward SQL files. They are outside the automatic Supabase migration path and grant no client access. The existing Phase 1 apps and migrations remain the active foundation.

Live PostgreSQL/Auth/REST/Storage tests, synthetic phone/password coverage and independent-connection concurrency remain blocked. On 2026-12-07 Docker Desktop was installed, but its Linux engine was unavailable because the Windows WSL optional component is missing. Supabase CLI 3.5.0 is now installed in the workspace cache. The guarded live suite can use PostgreSQL tools in its verified container. Correction resubmission and reapproval against the same financial obligation passed embedded PostgreSQL checks. Live Windows workspace integration and production-grade approval integration remain incomplete. The owner has not selected final batch closure authority. See the [Phase 2 test report](docs/testing/PHASE_2_TEST_REPORT.md) and [execution plan](docs/implementation/PHASE_2_EXECUTION_PLAN.md).

The prior Windows-first work and host readiness findings are retained in the [historical V4.2 preview report](docs/deployment/WINDOWS_PREVIEW.md).

## Owner-approved Android amendment — 2026-12-12

This amendment supersedes conflicting mobile workflow statements below and historical decisions; it preserves the historical record. Partial financial remittances are approved: one assignment may have multiple remittances, with arbitrary non-consecutive eligible receipt selection, no mandatory 30-receipt minimum, and remaining receipts available for later work. This is distinct from a final consolidated report. Individual receipt edits may synchronize as drafts; progress counts and last synchronization are visible to the institution, but drafts are not official submissions, ledger postings or settled reports. Explicit remittance submission locks only included receipts while pending or submitted; prevent duplicate active inclusion. The institution controls final batch closure after resolution, settlement and required approval. The institution may return selected receipts or entire remittances for correction, preserving original snapshots and audit history. A safe recovery path is needed for locally pending but uncommitted submissions; confirmed submissions require authorized correction. Approved or posted financial corrections require separately approved rules.

The owner authorizes requirements, local environment and isolated SQLite foundation, transactional edits, durable outbox and draft recovery using synthetic data. Remote synchronization and Windows integration require separate approval; no production database changes, Windows financial behavior changes or ledger migration are authorized. Existing Phase 1 and Phase 2 exposure/approval gates remain in force. Supabase is the planned authorization and synchronization boundary; Windows JSON remains in place. Offline access policy, eligible status and financial edge cases, export amount field, and approved financial correction rules remain unresolved. Do not infer them.

Complete owner-approved requirements and acceptance cases: [Android requirements](docs/mobile/OWNER_APPROVED_ANDROID_REQUIREMENTS.md).

## Android local foundation progress

On branch `android/local-foundation`, the baseline Android debug build passed and an internal SQLite helper plus synthetic instrumentation test compile. The helper is not connected to the UI and is not approved for real data. No device or configured emulator was available to execute the test. Remote synchronization and the Windows bridge remain gated. See [Android environment report](docs/mobile/ANDROID_ENVIRONMENT_REPORT.md) and [acceptance results](docs/testing/ANDROID_ACCEPTANCE_TEST_REPORT.md).
