# Android standalone completion plan

Status: 2026-12-25. This is a prioritized proposal for owner review, not authorization to implement it. Scope is the existing `apps/mobile` project and local shared contracts. Supabase, remote synchronization, Windows changes, deployment and real data are outside this work. Preserve the existing uncommitted work, encrypted databases, recovery copies, staged edits, pending events, financial formulas and native authorization boundary.

## Current baseline

Owner-approved synthetic acceptance covers receipt drafts, staged input, encrypted local storage, partial remittance selection, provisional totals, local intent and claims, separate accounts, and observed offline restart recovery. It is a debug-only prototype, not a release-ready standalone app or proof of production identity. See the [developer handoff](ANDROID_DEVELOPER_HANDOFF.md) for exact interfaces, schema, event boundaries and security limitations. Earlier initial-audit gap tables are historical snapshots; use the later acceptance report and owner decisions for current status.

## Priority 0 — preserve data and prevent misleading states

- Inventory the current emulator data and existing protected checkpoint without rewriting them. Establish tested, owner-approved synthetic-only backup and restore procedures for any subsequent migrations, and retain existing plaintext recovery copies until an approved recovery procedure exists.
- Review local intent, staged-edit and queue lifecycle failures, retry/replay behavior, duplicate claims and lossless errors. Make local status language distinguish staged, saved and pending locally; avoid presenting synchronization, delivery, approval or correction as completed without an external acknowledgement.
- Produce a concrete release/debug feature map and prevent the fallback release shell or debug fixtures from being mistaken for the completed collector. Acceptance: relevant synthetic regression and data-preservation checks; no release or real-data claim.

## Priority 1 — reliable local receipt and remittance workflows

- Complete field-specific Arabic validation, explanatory discrepancy and unknown-amount messages, explicit commission reporting, status/date/reason guidance, recoverable incomplete input, and durable retry on save failure. Preserve original institution values as read-only.
- Implement the owner-approved **draft data-entry correction** flow with attributed reason and retained local history, while keeping real refunds/reversals and pending/submitted receipts blocked pending authorized workflows. Define the distinction in the local interface and tests before enabling transitions; do not create financial reversal rules.
- Improve remittance selection, status filtering, summary/status counts, handling of a saved draft whose receipts became ineligible, and safe local draft navigation. Keep immutable snapshots, exact shared calculations, revision checks, native scope enforcement, transactionality and lock behavior intact. Pending-intent cancellation/release and institution returns remain gated by approved recovery and remote authority contracts.
- Verify meaningful local cases: non-consecutive and small selections, multiple remittances, 500/30/470 and precision edge cases, stale revisions, edited/claimed receipts, repeated submissions, outbox consistency, interruption at transaction boundaries, offline restart, original-value protection and cross-account manipulated bridge requests. Run only necessary synthetic fixtures and record results.

## Priority 2 — Arabic UI and accessibility

- Replace or localize the English native date-picker controls; verify Arabic dates and input semantics rather than changing device locale as a hidden dependency.
- Review RTL layout, numbers, screen sizes, rotation, large font/display scaling, touch targets, empty/error/loading/lock/recovery states, focus restoration and keyboard navigation. Audit confirmation dialogs for focus management, cancellation and meaningful accessible labels. Test TalkBack on emulator and a physical device; record results and fix observed defects.
- Improve navigation and pending-history presentation without adding functional institution approval, mock delivery or unsupported synchronization states. The UI must consistently state that a local intent is awaiting sending.

## Priority 3 — standalone security and resilience

- Threat-model local data access, release boundaries, debug-only capabilities, logs, backups, WebView exposure, device lock, backgrounding, input validation and least privilege. Harden local behavior without weakening native checks. The owner-approved production authentication, trusted grants, revocation and server enforcement remain integration dependencies, not synthetic replacements.
- Design and test release-capable encrypted storage, authentication-bound key protection, key invalidation/recovery, migration and power-loss behavior, but do not remove the recovery copy or use real data without the separately approved key/recovery policy. Verify supported physical ARM devices, 16 KB page-size devices, OS upgrades and interrupted/storage-full migrations.
- Keep production signing, deployment, external service changes and any system-software installation at their existing explicit approval gates.

## Priority 4 — independent features and external dependencies

Can proceed locally with synthetic data: receipt/remittance UX and input validation; exact calculation and snapshot tests; local selection, drafts, locks and crash recovery; Arabic localization and accessibility; test automation; encrypted migration hardening; safe developer settings and release/debug separation. Optional restricted export may be designed disabled by default, but enabling it or finalizing its policy requires owner approval; it must contain only the approved receipt number, amount and commission.

Requires the other developer or an approved contract: real identity and assignment provisioning; server-issued grants, renewal and revocation; upload/retry/acknowledgement, conflict and reconciliation outcomes; authorized returns/corrections; production commission policy distribution; real synchronization indicators and Windows posting. Local screens can model explicit synthetic fixtures, but must not claim these external outcomes occurred.

## Proposed acceptance gates

1. Owner approves this plan and any outstanding local correction/export policies before implementation begins.
2. Each local increment preserves data and passes targeted unit, native, accessibility and emulator tests appropriate to the change; report failures and unexecuted tests explicitly.
3. Before calling the standalone Android app production-ready, complete the release security and device/recovery gates in the handoff and agree the external developer's versioned integration contracts. Production data, remote changes, Windows integration and deployment remain separately authorized.
