# Project status

## Windows prototype

The current owner review covers the institution-only V5 Electron prototype. The [owner guide](docs/deployment/WINDOWS_V5_OWNER_GUIDE.md) covers monthly registers, individual result updates, local persistence, reconciliation and closing. Production integration and Android development are paused pending owner review.

## Prior production foundation status

**CONDITIONALLY READY**

V4.2 requirements are reconciled. Phase 2 includes exact decimal domain rules, shared mobile contracts and eight staged forward SQL files. They are outside the automatic Supabase migration path and grant no client access. The existing Phase 1 apps and migrations remain the active foundation.

Live PostgreSQL/Auth/REST/Storage tests, synthetic phone/password coverage and independent-connection concurrency remain blocked. On 2026-12-07 Docker Desktop was installed, but its Linux engine was unavailable because the Windows WSL optional component is missing. Supabase CLI 3.5.0 is now installed in the workspace cache. The guarded live suite can use PostgreSQL tools in its verified container. Correction resubmission and reapproval against the same financial obligation passed embedded PostgreSQL checks. Live Windows workspace integration and production-grade approval integration remain incomplete. The owner has not selected final batch closure authority. See the [Phase 2 test report](docs/testing/PHASE_2_TEST_REPORT.md) and [execution plan](docs/implementation/PHASE_2_EXECUTION_PLAN.md).

The prior Windows-first work and host readiness findings are retained in the [historical V4.2 preview report](docs/deployment/WINDOWS_PREVIEW.md).
