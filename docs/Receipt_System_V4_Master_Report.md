# Receipt Management & Financial Reconciliation System
## V4.0 — Master Product Requirements & Architecture Report

**Date:** 4 December 2026  
**Status:** Implementation baseline; unresolved business rules require approval  
**Targets:** Windows desktop (organization), Android APK (collector / main collector)  
**Language:** Arabic RTL UI; Egyptian pounds (EGP)  
**Audience:** Project owner, Codex, developers, QA and deployment operators

## 1. Executive decision

Extend the existing React/TypeScript receipt system rather than rewrite it. Deliver an installed Windows application for the organization and an installed Android application for collection reporting. No standalone website, public web deployment or iOS application is required. Reuse existing UI, domain logic and Excel processing where safe. Keep Supabase PostgreSQL as the only authoritative shared database; SQLite provides durable offline work on each device. Google Sheets is a one-way reporting mirror and Google Drive stores private documents and recoverable backups. Neither Google service is on the critical path for collection or approval.

This report supersedes PRD V2.0 where explicitly changed. It incorporates the supplied Project Discovery Report and subsequent owner decisions. It is not evidence of a completed implementation or a live database audit.

## 2. Scope and current-state findings

In scope: authentication, assignment, receipt reporting, autosave, offline synchronization, review, reconciliation, approval, Arabic Excel import/export, audit history, Google integration, backup/restore, Windows installer and signed Android APK. Out of scope: standalone web product, iOS, app stores, payment processing, CRM, mandatory paid subscriptions and automatic two-way Sheets editing.

The discovery report describes React 19, TypeScript, TanStack Start/Router, Vite, Tailwind, Radix, SheetJS, Supabase Auth and direct database access. Existing tables expected: profiles, batches, receipts. Existing lifecycle: uploaded → collecting → review → compared → approved; completed is recognized but no setter was found. Build and TypeScript passed in that report; live authentication, RLS and production workflow were not verified. Reported defects: optimistic writes without reliable rollback, unsaved card drafts omitted by Save All, opposite discrepancy signs, editable official receipt number, unsafe numeric parsing and leading-zero loss, non-atomic import, unpaginated loading, unverified deletion rules, missing tracked migrations/policies and tests. Fix these before release. Preserve existing data and working behavior unless superseded by approved requirements.

## 3. Parties and operating model

| Party | Device | Responsibility |
|---|---|---|
| Organization | Windows | Import official registers, assign, monitor, reconcile, approve, export, archive, backup |
| Main collector | Android | Record results personally or on behalf of field collectors; submit assigned reports |
| Direct collector | Android | Record and submit own assigned work if enabled |
| Field collector without login | None required | Physical collection; main collector records results on their behalf |

Support direct and centralized reporting through a common assignment model. A collector record is not necessarily an authentication account. Record both actual collector (when known) and authenticated actor. Hybrid mode and multiple individually assigned collectors are proposed extensions beyond V2.0; enable only after owner confirms actual operating practice. MVP can use a single reporting account per batch. Do not force organization to track individual field collectors if unnecessary.

Organization is the baseline administrative role. Separate employee/accountant/admin roles may be introduced later only with an approved permission matrix. Preserve existing roles until audited.

| Capability | Organization | Main collector | Direct collector |
|---|---|---|---|
| Import official workbook / assign batch | Yes | No | No |
| Read official workbook / full exports | Yes | No | No |
| View assigned operational rows | Own organization | Assigned scope | Own assigned scope |
| Record collection results | Audited correction | Assigned scope | Own scope |
| Submit report | Receive | Assigned scope | If enabled |
| Return / reconcile / approve | Yes | No | No |
| Backup / Google integration settings | Authorized organization | No | No |

Collector limited export is disabled by default. If approved, export exactly original receipt number, Amount (definition pending), Commission; no donor PII. Server enforcement is mandatory, not UI hiding.

## 4. End-to-end business workflow

1. Organization logs in and selects an Excel file. Preview mapping, invalid rows, duplicates and totals. Confirm import atomically; retain original workbook privately if configured.
2. Create unique dated batch and assign reporting user. If individual tracking is enabled, record receipt-level assignment without overlapping active ownership. Download only authorized operational fields to Android.
3. Collector searches by receipt number, name or phone when permitted; records result, amount, commission, cash and notes. Save each accepted edit durably, across days and app restarts.
4. Organization sees synchronized progress; any visible draft details are explicitly unofficial. Offline edits are not visible remotely until sync.
5. Collector reviews totals and submits. Default: block unresolved rows. Offline submission is a durable pending request, not a server-confirmed submission.
6. Server acknowledges all edits, validates revision, freezes a submission snapshot and locks collector editing atomically.
7. Organization reconciles submitted results against official data; records exceptions and corrections. Return with reason or approve. Returned batches can be corrected and resubmitted as a new revision.
8. Approval freezes the reviewed result and produces authorized Excel exports. Archive without deleting historical records. Google export and backup jobs run independently.

### State machine

| Logical state | Collector edit | Transition |
|---|---|---|
| Draft / assigned | Assigned only | Organization confirms assignment |
| In progress | Yes | First accepted collection edit |
| Pending submission (local only) | Locally frozen | Queue submission, await server |
| Submitted | No | Atomic server acknowledgement |
| Under review | No | Organization starts review |
| Returned for editing | Yes | Organization returns with reason |
| Approved | No | Organization approves exact reviewed revision |
| Archived | No | Retention / archival action |

Map to existing values safely; do not blindly rename statuses. Server must reject illegal transitions, stale submissions and edits to locked batches. Post-approval correction requires an explicitly authorized, audited correction process; never silently overwrite approved history.

## 5. Application requirements

### Windows — organization

Arabic RTL dashboard, batch list/filter, Excel import and preview, assignment management, optional collector directory, batch details and progress, incoming reports, reconciliation with exception filters, return/approve, full and filtered Excel export, print, archive, backup/restore administration, Google integration status, sync/error center and settings. Dashboard separates drafts from submitted/approved totals. Use native file picker and safe local file access. Support keyboard navigation and readable tables. Proposed offline scope: cached views, local preparation and review drafts; final import/assignment confirmation, submission acceptance and approval require server connectivity. Do not expose an offline approval as final.

### Android — collection reporting

Arabic RTL login, assigned batches, download status, fast searchable receipt list, receipt editor, optional collector selection, progress/totals, local-save indicator, sync center, submission preview, returned reports, history and settings. Prioritize large touch targets, low-end device performance and clear errors. No original workbook or full export, even through direct API or file URL. No new login or new batch download without connectivity. Previously authorized cached work remains accessible under an approved offline session policy.

### Receipt semantics

Track collection outcome (pending, collected, uncollected, returned, cancelled) separately from physical receipt handover and cash settlement if the actual process distinguishes them. Do not assume that collection means cash delivered to the organization. Confirm exact statuses and required dates before coding. Report upload via Excel by the collector is not yet approved; baseline is in-app entry and submission.

## 6. Technical architecture

```mermaid
flowchart TD
  W[Windows: React + Electron] --> WL[SQLite + local outbox]
  A[Android: React + Capacitor] --> AL[SQLite + local outbox]
  WL <--> S[Supabase Auth + RPC + PostgreSQL / RLS]
  AL <--> S
  S --> Q[Durable integration jobs]
  Q --> G[Google Sheets: read-only reporting mirror]
  Q --> D[Google Drive: private files and encrypted backups]
```

| Layer | Proposed implementation |
|---|---|
| Shared UI/domain | React, TypeScript, Tailwind, Radix; extract reusable modules |
| Windows | Electron, restricted preload IPC, electron-builder installer |
| Android | Capacitor, Android Studio/Gradle, compatible SQLite plugin |
| Local storage | SQLite on both platforms, platform-specific adapters |
| Central backend | Supabase Auth, PostgreSQL, RLS, restricted RPCs, private Storage |
| Integration | Edge Functions or trusted scheduled worker; durable job queue |
| Validation / testing | Zod or existing equivalent; Vitest, Playwright, native device tests |
| Excel | Existing SheetJS code after audit |

Package a local client bundle inside both applications. Existing TanStack Start SSR may require extracting a client-only entry point or adapting routing; run a compatibility spike before choosing the exact packaging strategy. Never use a remote-site-only wrapper. Do not introduce a separate Express/Nest server unless a demonstrated requirement warrants it. No VPS required initially, subject to backup and job execution constraints.

Suggested structure (adapt incrementally): apps/desktop, apps/mobile, packages/ui, domain, validation, excel, data-access, local-db, sync, auth; supabase/migrations and functions; tests; docs. Preserve the old web source in Git history and keep any existing deployment untouched until authorized retirement. No new public website deployment.

## 7. Logical database model

| Entity | Key responsibilities |
|---|---|
| organizations / profiles | Tenant, trusted role, user identity |
| collectors | Operational identity; optional linked user and supervisor |
| batches / assignments | Organization, assigned reporter, state, revision, dates |
| receipts | Immutable official reference and source values |
| collection_entries | Collector-reported values, actor, revision |
| submissions / submission_items | Frozen submitted versions |
| reconciliation_results | Exceptions, calculated differences, reviewed revision |
| audit_logs | Actor, action, before/after, reason, server timestamp |
| sync_operations | Idempotency ledger, operation ID, result |
| file_imports | Source file metadata, hash, import ID |
| integration_jobs | Durable Google export/backup jobs, retries, status |
| integration_mappings | Tenant-scoped spreadsheet/file IDs and export revision |
| organization_settings | Approved policies and configuration |

Official receipt fields: UUID, organization/batch ID, original receipt number TEXT, donor name/address/phone where available, expected amount, expected commission nullable, donation purpose per receipt, handover date. Collection fields: receipt ID, collector ID if known, recorded_by_user_id, reported number separate from original, status, gross, commission, net cash, relevant dates, notes, revision. Use NUMERIC with explicit precision or integer minor units; distinguish null from zero. Enforce foreign keys, tenant consistency, unique operation IDs, approved receipt uniqueness rules and valid state transitions. Index tenant/batch/assignment and search fields. Paginate and minimize PII. Audit actual schema and duplicates before migrations; reuse existing tables if separation can be enforced safely.

## 8. Excel and financial engine

Import XLSX with Arabic/English mapping independent of column order; preserve existing XLS support if working. Inspect actual workbooks and formulas. Preserve identifiers as strings, including leading zeros and symbols; normalize Arabic-Indic digits only under approved rules. Reject malformed amounts rather than silently converting to zero. Preview duplicates and invalid rows. Use idempotent import IDs and atomic database commit; for large files stage then finalize atomically. Private source-file upload is a separate retriable step with explicit status.

Proposed rule requiring workbook/business validation: gross = net cash + commission when commission is deducted from gross; difference = expected − gross. Example: expected 150, cash 120, commission 30 → gross 150, difference 0. Cash 110 + commission 30 → gross 140, difference 10. Never add commission twice if input already gross. Separate returned/cancelled/uncollected from cash shortages. Match by internal receipt ID and official number within same batch, never donor name alone or across batches. Detect multiple exception reasons: amount, commission (when reference exists), incorrect/unknown number, duplicate, returned, cancelled, uncollected, incomplete. Server computes authoritative totals; shared client logic provides previews and parity tests.

Organization exports original workbook if retained, complete/filtered comparison, and approved reports. Preserve Arabic layout: receipt number, donor name, amount, address, handover date, commission, net cash, status, cash/receipt receipt date, reconciled amount, difference, notes. Add summary without breaking existing layout. Exclude unofficial drafts from approved reports.

## 9. Offline and synchronization protocol (P0)

- Each accepted edit writes local record and outbox operation in one SQLite transaction. Show Saved locally only after commit; show Synced only after server acknowledgement. Recover on restart, including interrupted submission.
- Each operation has UUID, tenant/user/device scope, entity ID, base revision, type, payload and retry metadata. Server authenticates actor, validates assignment/state/version, applies transaction and records idempotent result. Same ID with changed payload must be rejected.
- Process dependent edits in order; use server-returned revisions or explicit dependencies for successive edits. Do not send a submission until all prerequisite edits are acknowledged. Submission checks expected batch revision and freezes snapshot atomically.
- Pull changes using server-issued cursor/revision with pagination and tombstones/revocation handling. Apply local updates transactionally; do not overwrite pending edits. Detect API reachability rather than Wi-Fi alone.
- On conflict, retain both local proposed change and server version; show reason and require authorized resolution. No silent last-write-wins. If assignment revoked or batch locked, preserve pending work securely but reject unauthorized server writes.
- Sync on startup, resume, connectivity recovery and manual retry; use bounded exponential backoff with jitter. No guarantee of background execution while app closed. Show last successful sync, pending count and error details.
- Protect per-account cache and session keys; warn before logout/cache deletion with unsynced work. Device loss/uninstall before sync can lose local-only changes. Offline revocation cannot be immediate; define expiry and reauthentication policy.

## 10. Server API contracts (logical)

| Operation | Guarantees |
|---|---|
| create_batch / finalize_import | Authorized organization; validated atomic rows; idempotent |
| assign_batch | Tenant isolation, valid assignment, audited |
| get_assigned_batches / get_batch_changes | Scoped, paginated, minimal fields |
| apply_sync_operations | Idempotent, revision-aware, role/state validation |
| submit_batch | All edits acknowledged, immutable snapshot, lock |
| start_review / reconcile_batch | Submitted revision, authorized reviewer |
| return_batch | Reason required, new editable revision |
| approve_batch | Exact reviewed revision, atomic lock and audit |
| generate_report | Authorized scope, approved snapshot for final report |
| enqueue_google_export / backup | Authorized tenant, durable job, no blocking of core transaction |

Implement restricted RPCs and RLS; revoke unnecessary direct mutations and public function execution. For SECURITY DEFINER functions use fixed safe search_path, explicit actor/tenant checks and least privilege. Never trust client role or totals.

## 11. Google Sheets & Drive integration

**One-way only: Supabase → Google.** Sheets is a reporting mirror, not an operational database or complete backup. Google changes never alter financial records. Give reporting staff viewer access where feasible; organization owners may still edit their own files, so mirror integrity is not authoritative. Do not expose these files to collectors.

Sheets tabs: dashboard, batches, receipts/results (minimal authorized fields), commissions, discrepancies, approved reports and sync status. Default omit donor phone/address/name unless explicitly required and approved. Preserve receipt numbers as text and write untrusted values as literal/raw values to prevent formula injection. Use stable internal IDs and deterministic upserts or versioned snapshots; never blindly append on retries. Partition by organization and month if needed. Mark data timestamp, revision and draft/approved status.

Drive folders: Original Excel / Submitted Reports / Approved Reports / Financial Reconciliation / Database Backups / Archive, separated by organization and period. Private permissions, no public links. Use deterministic file metadata and job IDs to avoid duplicates; retain approved versions and backup history. Do not rely on filenames alone as identity.

Google authorization: organization-owned OAuth connection with offline access and least required scopes, or service account with suitable Shared Drive permissions if available. Do not assume service accounts can own files in personal My Drive. Store refresh tokens/credentials only in trusted server secret storage, never APK, EXE, frontend or logs. Handle revoked grants, token refresh, quota and storage failures. Disconnecting Google must not stop core operations.

Durable integration queue: enqueue on committed import, assignment, submission and approval; coalesce draft mirror updates. Proposed worker cadence 15 minutes, daily backup and monthly report. Use job leases, retry/backoff, dead-letter/manual retry, last success and error status. Confirm actual scheduler/runtime quotas. If database dump cannot run within Edge Function limits, use a trusted scheduled backup runner (e.g. controlled machine or CI with secure secrets); do not pretend a Sheets export is a dump. No mandatory paid service without owner approval.

## 12. Security and privacy

RLS for every exposed table, trusted roles, tenant and assignment isolation, restricted RPCs, private Storage and authorized temporary URLs. Collector cannot access original workbook or full reports via direct API. Protect local SQLite data and sessions with OS-backed key storage (Windows DPAPI/credential mechanism; Android Keystore), suitable encryption and per-account isolation. No service_role key in distributed apps. Electron contextIsolation on, nodeIntegration off, sandbox where compatible, restrictive CSP, allowlisted IPC and file paths; no remote untrusted content. Android restrict WebView navigation and permissions. TLS, redacted logs, audit changes/submissions/returns/approvals. Audit retention and donor PII sharing must be approved. Enforce server timestamps for authoritative events; client timestamps are informational.

## 13. Backup and recovery

Proposed daily encrypted backup with 30-day retention, subject to owner approval and quota. Include database schema/data, policies/functions, relevant auth identity recovery strategy, private source files, submitted/approved snapshots and configuration needed to restore. Keep secrets separately secured; document recovery keys. Store checksum and manifest with backup, upload to private Drive, verify integrity. Restore into isolated environment and reconcile counts, totals, relationships, access rules and files. Define RPO/RTO after testing; daily backups alone imply up to roughly one day of committed changes at risk if no newer recovery mechanism exists. Local unsynced data is not covered by server backups. Never restore over production without explicit authorization.

## 14. Deployment and release

Development, isolated test/staging and production environments. Use synthetic or anonymized test data. Git feature branch, baseline backup, versioned migrations, compatibility checks and rollback plan. CI builds/tests both clients. Windows deliverable Setup.exe (code signing recommended; unsigned installer may trigger warnings). Android signed APK with owner-controlled release key, package ID and versionCode; preserve key for updates. Test upgrades without losing SQLite or queued operations. Keep backend backward-compatible during client rollout; enforce minimum supported version only with a safe unsynced-data recovery path. No public web deployment. Retire old website only after migration, acceptance and explicit approval. Free tiers and quotas are not guaranteed; monitor database, storage, egress, job runtime and Google quotas.

## 15. Implementation roadmap and gates

| Phase | Work | Exit gate |
|---|---|---|
| 0 Audit | Repo, schema, RLS, workbook, current deployment, data backup; packaging spike | Written gap report, compatibility evidence, approved decisions |
| 1 Foundation | Migrations, role/assignment enforcement, atomic import, audit | Security tests and data reconciliation pass |
| 2 Workflow | Autosave contract, submission/return/approval, collector model | State transition and permission tests pass |
| 3 Finance | Excel parsing/export, official/reported separation, reconciliation | Workbook fixtures and approved accounting tests pass |
| 4 Offline | SQLite adapters, outbox, session/cache policy, sync protocol | Crash/outage/conflict/idempotency tests pass |
| 5 Windows/Android | Local bundles, platform UI, installer/APK, native storage | Real Windows and Android interoperability passes |
| 6 Google | OAuth, mirror, archive, jobs, backup/restore | Retry, quota, revocation and restore tests pass |
| 7 Release | Full regression, staging UAT, migration rehearsal, docs | Owner sign-off before production changes |

Independent work can run in parallel after contracts are agreed. No reliable duration until Phase 0 establishes actual code/schema condition. Do not skip gates for speed.

## 16. Acceptance test matrix

| ID | Scenario | Expected |
|---|---|---|
| AC01 | Arabic Excel, leading zeros, valid amounts | Exact values preserved |
| AC02 | Duplicate/malformed rows, interrupted import | Explicit validation; no partial committed batch |
| AC03 | Edit then close app for two days | Local changes restored |
| AC04 | Network or Supabase outage | Cached assigned work remains editable |
| AC05 | Retry operation repeatedly | One effect; no lost edits |
| AC06 | Concurrent edit / revoked assignment | Conflict/rejection; local work preserved securely |
| AC07 | Offline submit / restart | Pending until server confirms |
| AC08 | Edit after submit or approve | Rejected in UI and server |
| AC09 | Return with reason and resubmit | New version, previous snapshot preserved |
| AC10 | Unassigned access / original file download | Denied by database/API/storage |
| AC11 | Optional limited export enabled | Exactly three approved fields |
| AC12 | 150 expected, 120 cash, 30 commission | Difference zero under approved proposed rule |
| AC13 | Returned/duplicate/wrong number | Correct exception, no false shortage |
| AC14 | Approve/export | Accurate Arabic report, no drafts |
| AC15 | Signed APK and Windows installer | Real devices synchronize correctly |
| AC16 | Restore backup | Counts, totals, files, permissions verified |
| AC17 | Google outage or revoked token | Core workflow unaffected; retry/error visible |
| AC18 | Repeated Google export | No duplicate rows/files; correct revision |
| AC19 | Edit Google Sheet | No change to authoritative database |
| AC20 | App update with pending operations | Local data/outbox survive |
| AC21 | Main collector records for another | Actor and collector correctly attributed |
| AC22 | Cross-tenant access attempts | Denied across all exposed paths |

## 17. Decisions still requiring owner confirmation

1. Does organization assign individual receipts to field collectors or only a whole batch to one reporting user? Is individual tracking required at MVP?
2. Does delivered mean delivered to donor, collected, returned to institution, or cash settled? Are these separate events?
3. Commission fixed/variable; input gross or net; legitimate repeated numbers; actual workbook rules.
4. Partial submission (default no), draft visibility (default progress only until approved otherwise), optional limited export (default off).
5. Collector Excel report upload versus manual in-app entry (default manual); separate organization staff roles (default existing organization role).
6. Windows offline editing scope, offline session duration, local retention, backup retention/RPO/RTO.
7. Google account type, authorized viewers, exact mirrored columns, source workbook retention and scheduling.
8. Existing web deployment retirement timing; do not remove it or delete data without approval.

These are explicit defaults/proposals, not owner-confirmed business rules. Architecture can be audited and prototyped while unresolved financial or authorization decisions remain gated.

## 18. Codex execution instructions — start here

Read this report and the original discovery report. Begin with Phase 0 only. Inspect repository, package.json/lockfile, Git status, routes, stores, Excel parsing, auth, actual Supabase schema/migrations/RLS/storage and deployment. Use read-only production discovery; never expose secrets. Identify reusable modules, baseline tests, data risks and differences from this specification. Run a local disposable packaging spike for Electron and Capacitor; verify a bundled client can launch without a remote website. Produce AUDIT_REPORT.md, REQUIREMENTS_GAPS.md, proposed schema/API mapping, migration/rollback plan, test plan and phase estimates. Ask for decisions where evidence is missing. Do not modify production, deploy, delete data, change accounting semantics, push or merge without explicit approval. After approval, implement phase by phase with tests and report changed files, commands, results, known limitations and next gate. Never claim a test passed unless executed.

## 19. Final delivery checklist

Source code, versioned SQL migrations and RLS policies, signed Android APK, Windows installer, configuration examples without secrets, setup/deployment instructions, Arabic user guide, sync protocol, Google connection guide, backup/restore runbook, executed test evidence, migration reconciliation and known limitations. Production release requires owner acceptance.

## Source basis

- Supplied `PRD.md` (V2.0), sections 1–18.
- Supplied `Pasted text(20261204-143755).txt`, Collector Receipts System — Project Discovery Report.
- Owner's subsequent conversation decisions: Windows for organization, Android for collector/main collector, Supabase plus Google Sheets/Drive, no standalone website. Technical choices and unresolved defaults are marked above.
