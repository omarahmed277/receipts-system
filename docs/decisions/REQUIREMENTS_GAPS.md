# Requirements gaps

## Android audit — 2026-12-12

The owner has authorized Android planning and isolated local development, superseding the Android pause only. The owner amendment below resolves the submission unit, draft progress visibility and receipt-only locking. Status eligibility and financial correction rules remain unresolved. The Windows JSON ledger has no proven secure transactional bridge to the Supabase foundation. See [mobile gap analysis](../mobile/MOBILE_GAP_ANALYSIS.md) for the full decision and test inventory. No owner choices or financial rules are inferred by this entry.

The active Windows scope is [V5](V5_INSTITUTION_REQUIREMENTS.md). Pending V5 policy covers final closing with open receipts, unidentified money, and correction of authorized or closed history.

The requested `docs/Receipt_System_V4_Master_Report.md` was absent in Phase 0.1 but is now present and has been reconciled for Phase 1. See the explicit approved requirements and current financial register below. The owner has resolved product defaults listed in the approved requirements document. The questions below concern the details still requiring confirmation.

| Area                | Owner decision needed                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Receipts            | Official sources, identifier scope, sequence, corrections, cancellation, duplicates and retention                             |
| Collection          | Assignment lifecycle, handoff, partial payments, reversals, no-login collector representation and supervisor scope            |
| Financial           | Supported currencies, scale, rounding policy, sum order, tolerances, reconciliation formulas, settlement and adjustment rules |
| Approvals           | Role matrix, separation of duties, escalation, resubmissions, reopening and audit access                                      |
| Excel               | Approved workbook samples, sheet/column definitions, validation and import error semantics                                    |
| Offline             | Expiry, eligible operations, conflict ownership, device enrollment, revocation, lost devices and clock tolerance              |
| Reporting           | Required reports, canonical cutoff and timezone, export schedule and handling of late changes                                 |
| Google and recovery | Destination ownership, retention, archive triggers, backup RPO/RTO and recovery key custodians                                |
| Release             | Windows signing and deployment channels, Android distribution, device support and application identifiers                     |

The Windows monthly prototype uses the five official Excel columns and preserves missing expected amounts as null. The owner still needs to approve settlement and approval rules for unspecified-value receipts and any resolution of unmatched numbers beyond an explicit, evidenced exact-identifier link. These limits are visible in the Accountant workspace.

Confirm legacy import or migration scope only if the owner requests it.

See the [requirements traceability matrix](../testing/REQUIREMENTS_TRACEABILITY_MATRIX.md) for verified scope and the [business decision register](BUSINESS_DECISIONS_REQUIRED.md) for options, provisional recommendations, and approval requirements. See [owner-approved requirements](OWNER_APPROVED_REQUIREMENTS.md) for reconciled overrides and [current pending decisions](FINANCIAL_DECISIONS_PENDING.md).

## Owner-approved Android amendment — 2026-12-12

This amendment supersedes conflicting mobile workflow statements below and historical decisions; it preserves the historical record. Partial financial remittances are approved: one assignment may have multiple remittances, with arbitrary non-consecutive eligible receipt selection, no mandatory 30-receipt minimum, and remaining receipts available for later work. This is distinct from a final consolidated report. Individual receipt edits may synchronize as drafts; progress counts and last synchronization are visible to the institution, but drafts are not official submissions, ledger postings or settled reports. Explicit remittance submission locks only included receipts while pending or submitted; prevent duplicate active inclusion. The institution controls final batch closure after resolution, settlement and required approval. The institution may return selected receipts or entire remittances for correction, preserving original snapshots and audit history. A safe recovery path is needed for locally pending but uncommitted submissions; confirmed submissions require authorized correction. Approved or posted financial corrections require separately approved rules.

The owner authorizes requirements, local environment and isolated SQLite foundation, transactional edits, durable outbox and draft recovery using synthetic data. Remote synchronization and Windows integration require separate approval; no production database changes, Windows financial behavior changes or ledger migration are authorized. Existing Phase 1 and Phase 2 exposure/approval gates remain in force. Supabase is the planned authorization and synchronization boundary; Windows JSON remains in place. Offline access policy, eligible status and financial edge cases, export amount field, and approved financial correction rules remain unresolved. Do not infer them.

## Offline Android security gap — 2026-12-14

The current debug-only bridge is a synthetic single-scope fixture, not authenticated per-user isolation. Real user-bound offline grants, encryption, secure token storage, key recovery, revocation and safe account switching remain unimplemented and gate real data. See [security and finance assessment](../mobile/OFFLINE_SECURITY_AND_FINANCE_ASSESSMENT.md).

## Arabic mobile confirmation localization — 2026-12-22

The collector's unsynchronized-work lock/switch warning previously displayed English `OK` and `CANCEL` buttons on the Pixel emulator. The debug UI now uses Arabic `إلغاء` and `قفل الجلسة` controls; emulator testing confirmed both actions and their exposed, focusable Arabic button labels. Full TalkBack, keyboard navigation and focus-management accessibility verification remains open before acceptance. The Android native date picker also displayed English controls on the test emulator; its localization has not yet been assessed or fixed.
