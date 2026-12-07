# V4 requirements traceability

The master report is present and was read in full. Numbered references below refer to its sections. The later [owner decisions](../decisions/OWNER_APPROVED_REQUIREMENTS.md) resolve conflicting defaults.

| Requirement source                                                              | Phase 1 disposition                                                                                                                                                                             |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §§1–2, 6, 14, 18 legacy extension, deployment and audit language                | Superseded by greenfield/no legacy migration, reuse of the Phase 0 workspace and no remote/production work.                                                                                     |
| §§3–5 and 7 organization, direct and supervisor assignment/reporting            | SQL foundation implemented with one organization and separate role profiles. Loginless collectors and active supervisor scope supported.                                                        |
| §§3 and 17 coarse organization role and optional progress-only draft visibility | Superseded by ADMIN, EMPLOYEE and ACCOUNTANT roles and authorized organization draft progress reads.                                                                                            |
| §§4 and 17 whole-batch submission and partial default                           | Superseded by partial submission. Multiple immutable snapshots per batch and independent active receipt claims. Release of claims and submission eligibility pending.                           |
| §§5, 7–8 official numbers, reported data and amount semantics                   | Separate official and reported records, string identifiers and exact numeric values. Import, correction, formulas, reconciliation, uniqueness scope and status rules remain pending.            |
| §§5, 6 and 12 local clients and security                                        | Arabic RTL protected shells, memory-only sessions, local assets, server RLS/ownership and private Storage rules. Verified client flow with HTTP fixtures. Live Auth and Storage checks pending. |
| §§9–10 connected approval and offline operation                                 | Revisions and scoped server APIs implemented. Connected final approval, SQLite, outbox and synchronization remain future work.                                                                  |
| §§11 and 13 Sheets/Drive                                                        | One-way mirror of authorized state-distinguished data and daily private encrypted backups with 30-day retention confirmed. Nothing connected or implemented in Phase 1.                         |
| §§14–16 release and acceptance                                                  | Local regression and embedded SQL checks completed. Native Android, isolated service checks, import/export, settlement, offline durability and backup recovery acceptance remain open.          |

See [pending decisions](../decisions/FINANCIAL_DECISIONS_PENDING.md) and [Phase 1 test report](PHASE_1_TEST_REPORT.md).

## V4.2 traceability

The [amendment history](../decisions/V4_2_REQUIREMENTS_AMENDMENT.md) maps superseded requirements to database contracts, operations, screens and corresponding tests. The [Phase 2 test report](PHASE_2_TEST_REPORT.md) distinguishes staged evidence from the unresolved live, UI and concurrency requirements.
