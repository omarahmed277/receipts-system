# Requirements gaps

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
