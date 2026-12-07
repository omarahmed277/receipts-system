# Owner-approved requirements

[V5 institution requirements](V5_INSTITUTION_REQUIREMENTS.md) govern the current Windows prototype. The V4.2 and Phase 1 decisions below describe historical scope where V5 supersedes them.

The [V4.2 amendment](V4_2_REQUIREMENTS_AMENDMENT.md) describes the earlier baseline and its overrides of the historical Phase 1 table.

The complete V4 master report was read. Its product requirements apply with the later written Phase 1 overrides. The existing greenfield workspace is the implementation baseline. The legacy audit, source reuse, migration, website retirement and prior app architecture in §§1–2, 6, 14 and 18 do not apply to this project. The target is an Arabic RTL Windows organization app and Android field app, with EGP, Supabase as authority, and future SQLite persistence.

| ID  | Approved decision                                                                        | Phase 1 response                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A01 | Direct and supervisor reporting                                                          | Assignment-derived reporter and actual collector, including a loginless collector.                                                              |
| A02 | Direct and supervisor distribution                                                       | One current receipt owner. A batch request creates receipt-level scopes atomically. Supervisors can delegate only within explicit active links. |
| A03 | Percentage, fixed and manual commission inputs                                           | Record method and exact decimal input. Formulas await approval.                                                                                 |
| A04 | Partial submissions                                                                      | Multiple submissions per batch, immutable per-receipt snapshots and active claims. Public submission remains gated on eligibility.              |
| A05 | Organization visibility of synchronized drafts and progress                              | Authorized staff RLS read with draft collection entries distinct from submission snapshots. No offline sync engine yet.                         |
| A06 | ADMIN, EMPLOYEE and ACCOUNTANT organization roles                                        | Implemented alongside SUPERVISOR and COLLECTOR. Explicit grants for employees. No accountant financial mutation or approval.                    |
| A07 | Windows local offline work, connected final approval                                     | Future offline scope, no approval RPC or offline authorization in Phase 1.                                                                      |
| A08 | One-way authorized Sheets data, including draft, submitted, returned and approved states | Future server job. Explicit state distinctions and no writeback. Exact columns, viewer scopes and donor fields remain pending.                  |
| A09 | Single organization                                                                      | Singleton database constraint and organization-composite references. No organization signup or billing.                                         |
| A10 | Daily private encrypted Drive backups with 30-day retention                              | Future operational requirement. Key custody, restore procedures and RPO/RTO still pending.                                                      |

Master §§3–5 and 17 defaults on field tracking, whole-batch submission, draft visibility and role granularity are superseded where they conflict with these decisions. Collector export and Excel upload remain disabled. Use the [pending finance register](FINANCIAL_DECISIONS_PENDING.md) for decisions that still need approval.
