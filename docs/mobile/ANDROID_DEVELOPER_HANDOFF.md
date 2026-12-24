# Android collector developer handoff

Status: 2026-12-25. This document describes the existing synthetic local prototype and proposed integration needs. The owner has assigned Supabase synchronization and Windows integration to another developer; no remote or Windows work is authorized by this handoff. Do not use real data or treat local acceptance as production acceptance. The latest owner-approved requirements and decisions govern if historical mobile audit documents differ.

## Architecture and implementation boundaries

The existing `apps/mobile` React/TypeScript interface is bundled by Vite and hosted in the Capacitor Android WebView. `src/main.tsx` selects `SyntheticApp` when the native debug plugin is available; otherwise it displays the existing authentication shell. `MainActivity` registers the synthetic plugin only when debuggable, and the SQLCipher dependency and native synthetic repository live in `src/debug`. **The release build does not currently contain the accepted encrypted offline collector implementation.** Do not mistake the fallback authentication shell or the `CollectorDatabase` foundation in `src/main` for a production implementation.

The React interface calls the typed `LocalRepository` in `src/local-repository.ts`; native `SyntheticRepositoryPlugin` owns the session capability, selected scope and assignment. Callers do not choose trusted account or assignment IDs. The temporary fixture assignment is an explicitly scoped debug capability, not production assignment authorization. `draft-save-queue.ts` debounces committed drafts by 600 ms; changes are staged separately before commit, and a failed save remains retryable. An edit has a durable acknowledgement only after native staging/commit resolves; process death before acknowledged staging can still lose the most recent input.

Android `allowBackup=false`, cleartext traffic is disabled, and the bundled Capacitor origin uses HTTPS. These controls do not replace identity, key management or server authorization. Financial code is shared through `packages/financial-engine`; native validation checks exact snapshot arithmetic and eligibility on native-owned data.

## Encrypted SQLite and migrations

The current synthetic encrypted target is `synthetic-ui.encrypted.db`, schema version **5**. The debug migration exports a version-3 plaintext source to a SQLCipher candidate, compares its original tables and integrity, fsyncs and atomically promotes it; the activation marker prevents silent reconstruction of a missing target from stale plaintext. The source `synthetic-ui.db` remains as an app-private **plaintext recovery copy**. Do not delete either database, the marker, wrapped key, or the existing protected checkpoint as part of handoff. Failed candidates are retained and fail closed for manual recovery. Sudden-power-loss and directory-fsync durability are not proven.

The key is a random test database key wrapped by Android Keystore AES-GCM in `SyntheticKeyStore`, not exposed to JavaScript. The wrapping key is not user-authentication-bound; migration, recovery, rotation, backup, invalidation and production key custody require a production design. An Android Keyguard credential prompt gates the synthetic session, not the Keystore cryptographic operation.

| Table | Current role |
| --- | --- |
| `assignments` | Scoped assignment ID and source payload. |
| `receipts` | Scoped assignment, immutable-by-interface original JSON, committed draft JSON and local revision. |
| `recoverable_edits` | Per-scoped-receipt staged draft, including incomplete text; it is not itself a receipt revision or financial event. |
| `outbox` | Receipt draft operation, base revision, payload, schema version and state. |
| `remittance_drafts` | Earlier foundation table; separate from the newer implemented draft workflow. |
| `local_remittances` | Scoped assignment, draft/pending status, timestamps, revision, operation ID and immutable pending snapshot. |
| `local_remittance_items` | Selected receipt IDs and revisions for each remittance draft. |
| `local_receipt_claims` | Unique scoped receipt claim linking a pending local intent to its remittance. |
| `local_remittance_outbox` | One scoped pending event per local remittance, containing the snapshot. |
| `local_metadata` | Scoped foundation metadata. |

`SyntheticEncryptedDatabase` performs the additive upgrades 1→2 (metadata), 2→3 (outbox schema/state), 3→4 (recoverable edits), and 4→5 (remittance tables). Version-3 plaintext export and version-4-to-5 encrypted upgrade were exercised on synthetic fixtures; see the acceptance report for limits. Unsupported versions fail closed. Any future schema must be additive, versioned and tested against copies representing all supported upgrades, failure points, full storage and interrupted recovery; never overwrite existing records.

## Repository and event contracts

The debug bridge currently exposes `unlock`, `lock`, `verifySession`, `list`, `getOutbox`, `stage`, `save`, `remittanceCandidates`, `saveRemittanceDraft`, `listRemittanceDrafts`, `submitRemittanceIntent` and `listPendingRemittances`, plus debug-only `openRemittanceFixture`. These are local plugin methods, not server APIs. The TS shared `LocalRemittanceIntent` type is a proposed contract and does not exactly match all native snapshot fields; reconcile it before using it as a wire schema.

Receipt outbox rows are `{scope, operation_id, receipt_id, base_revision, payload, schema_version, state}`. The payload is the six-field draft `{status, amount, commission, date, reason, notes}`; receipt `amount` is gross, `commission` is reported, money is an exact decimal string, and original institution values are separate. `state` permits `PENDING`, `IN_FLIGHT`, `REVIEW`, `ACKNOWLEDGED`; the current local app does not implement remote transitions. `getOutbox` exposes receipt events only, and dashboard pending count counts unacknowledged receipt events for the active assignment. Neither includes `local_remittance_outbox`; do not infer that the dashboard count covers all pending work.

The separate remittance outbox currently stores `{scope, operation_id, remittance_id, payload, state: PENDING}` with no exposed generic transport reader, acknowledgement or retry transitions. Payload equals the local immutable snapshot. A future transport needs a versioned envelope, account/assignment mapping, stable idempotency key, causal dependencies and explicit acknowledgement semantics; neither table is already a final remote wire contract. Preserve receipt drafts and remittance events distinctly: draft sync is not official remittance submission, and local confirmation does not mean server receipt or Windows posting.

## Snapshot, finance, locking and revisions

The local snapshot records `id`, `assignmentId`, `collectorScope`, `operationId`, `createdAt`, `submittedIntentAt`, `receiptCount`, `receipts[]` (`receiptId`, `original`, `draft`, `revision`), `calculationContractVersion: collector-provisional-v1`, and `provisionalTotals` (`gross`, `reportedCommission`, `provisionalNet`). Older local snapshots may lack the totals/version fields; pending history handles them as unavailable. Snapshot/outbox/claims are written in one SQLCipher transaction after scope, eligibility, current receipt revisions and totals are revalidated. No institution-approved totals are created locally.

Approved rules: gross is the donor amount before commission; reported commission is not authorized commission; provisional net is gross less reported commission. Collected receipts require a date, known expected amount, exact full gross match and explicit reported commission under an approved reporting policy. Unknown expected amount and unresolved shortage/excess block local submission absent an institution-authorized exception. Cancelled/returned require date and reason, no automatic cash or commission, and later institution physical acceptance. Other statuses are ineligible. No minimum receipt count or consecutive ordering applies. Consult [approved Android requirements](OWNER_APPROVED_ANDROID_REQUIREMENTS.md) and [financial mapping](FINANCIAL_RULE_MAPPING.md) for corrections, rounding and exceptions; do not introduce financial defaults.

Receipt save checks base revision, increments it and inserts the outbox event atomically, deleting only the matching staged payload. A remittance draft stores selected revisions; confirmation rechecks them, rejects stale or staged inputs and writes unique per-receipt claims. Claimed receipts reject native stage/save and are disabled in the UI; unselected receipts stay editable. Same-operation replay succeeds only for matching stored totals; conflicting attempts fail. Drafts themselves do not claim receipts. A collected draft cannot presently change to any other status: this conservative restriction avoids erasing a possible real reversal, but the approved audited data-entry correction path is missing. No approved/posting reversal, server return or institution acceptance exists.

## Proposed integration boundary for the other developer

These are capabilities to agree and version, **not implemented or approved endpoint paths**:

1. Authenticate/enroll a collector and device, refresh/revoke credentials, issue or renew a trusted assignment-scoped offline grant, and recover a lost/inactivated device under approved policy.
2. Fetch authorized assignments, receipt originals, revisions, reporting policy and permitted actions with a durable cursor; support assignment revocation and updated scope.
3. Accept idempotent receipt-draft operations with operation ID, base server revision and exact values; return durable acknowledgement or explicit validation/conflict outcomes.
4. Accept idempotent remittance submission intents and immutable per-receipt snapshots, revalidate assignment, revisions, eligibility, totals and unique active claims server-side, and return durable receipt/duplicate/conflict/rejection outcomes.
5. Fetch acknowledgement, institution review/return-for-correction and approved financial outcomes with revisions and audit attribution. Define claim release and resubmission only under approved authorized correction rules.

Agree whether these are RPCs or HTTP endpoints, protocol schemas, versioning, retention, canonical decimal forms, operation-ID uniqueness scope, replay semantics, ordering between receipt operations and remittances, server versus local revisions, retries and backoff, conflicts, cursor recovery, and the meaning of each acknowledgement. Institution receipt and Windows ledger application are distinct acknowledgements; neither can be inferred from local persistence. A durable idempotent server inbox and an independently designed Windows integration are the other developer's responsibility. Do not send institution Excel files, private backups, privileged records or collector-excluded fields to the device.

## Remaining production blockers and verification

Production authentication, server-issued grants and authorization, device enrollment, revocation, trusted time, offline duration, secure recovery and identity lifecycle are not implemented. The debug synthetic provider, fixture accounts and debug commission policy must never be enabled in release. The test Keystore key is not authentication-bound and the plaintext recovery copy is still present; handling of both remains a release blocker. A release-capable encrypted repository, upgrade strategy, recovery drill, distribution/signing, dependency/license review, threat model and permissions review are required. No real-data release is authorized.

Standalone gaps include draft-error correction history, clear invalid/discrepancy messages and safe recovery, date-picker Arabic localization, TalkBack/keyboard focus/RTL and large-text testing, meaningful status summaries, comprehensive autosave/error/storage-full tests, and optional restricted export (disabled by default; enablement and content policy require owner authorization). Actual remote synchronized/failed/returned/approved states must not be fabricated in a standalone UI. Integration-dependent states, correction decisions and server acknowledgements require the other developer's contract.

The [Android acceptance report](../testing/ANDROID_ACCEPTANCE_TEST_REPORT.md) records actual historical outcomes: 40 Vitest tests, 7 targeted Android instrumentation tests, a separate synthetic process-death recovery, real emulator UI remittances and offline reboot, plus a read-only inspection of the actual synthetic snapshot/outbox/claims. It does not establish physical ARM or 16 KB runtime compatibility, complete accessibility, power-loss durability, full financial parity across all cases, real credentials or server integration. Tests were not rerun for this documentation-only handoff.

## Standalone local reliability update — 2026-12-25

This section supersedes the earlier statements that the dashboard omits remittance events and that no entry-error correction path exists. The debug `list` result now returns `pending` (all non-acknowledged receipt events for the active collector scope, across its assignments) and `pendingRemittances` (all `PENDING` remittance-outbox events for that scope). The dashboard shows these separately, not a claim of remote receipt. `getOutbox` still returns receipt events only; there is no remittance transport reader or network transport.

The native debug bridge adds `correctEntryError` and `listEntryCorrections`. A collected draft can be changed to cancelled/returned only through explicit data-entry correction with status date/reason, correction reason, and the exact declaration `ENTRY_ERROR_NO_MONEY_RECEIVED`; the user must affirm no money was actually received. It is not an authorized refund, reversal or post-submission correction. Native code requires the same scope/assignment and revision, refuses claimed receipts or any staged input, and atomically stores the new draft, receipt outbox event and before/after correction audit in `local_metadata` under `correction:<operationId>`. Normal future saves append before/after revision evidence under `receipt-revision:<operationId>`; historical revisions not already represented by events cannot be reconstructed. Both are encrypted scoped records in existing schema version 5; no migration or past-data rewrite was made. The outbox payload remains the six-field receipt draft. The future integration must define how correction evidence is conveyed and authorized before remote use.

Each queued receipt save now retains its operation ID across retry. Native replay is accepted only when operation ID, receipt, base revision, payload and current resulting revision match; conflicting replays fail. Saved remittance drafts expose `receiptRevisions` for the UI to flag stale or ineligible selections; native save/confirmation still revalidate transactionally. A user can remove affected selections and proceed with other eligible receipts. Inputs now use an explicit numeric ISO date field instead of the English Android date-picker dialog; this is not a fully localized calendar. Dialogs receive keyboard focus handling and controls have improved touch targets; full TalkBack, keyboard and large-font testing remains required.

The debug-only Keystore, release boundaries, plaintext recovery source and all production blockers remain unchanged. See [release security and recovery plan](ANDROID_RELEASE_SECURITY_PLAN.md). Actual verification and screenshot limitations are recorded in the acceptance report.
