# Phase 1 database schema

The migrations establish the PostgreSQL foundation under the single-organization owner decision. For relation details see the [ERD](DATABASE_ERD.md), [role matrix](ROLE_PERMISSION_MATRIX.md), and [RPC contracts](API_CONTRACTS.md).

| Migration                                 | Database surface                                                                                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261204000100_receipt_foundation.sql`   | Organization, profiles, employee capabilities, collector identities and links, batches, official receipts, assignments, collection entries, submissions and items, private claims and audit history. |
| `20261204000200_receipt_security.sql`     | RLS, explicit grants, server principal checks, field-read and draft/assignment/account RPCs, private Storage buckets and scoped document read policy.                                                |
| `20261204000300_submission_integrity.sql` | Internal snapshot trigger copies current official and reported facts into immutable items, and claims the receipt atomically. No client submission command.                                          |

Organization is enforced by a unique true singleton column. Internal UUIDs identify records. Tenant-owned references include organization ID and, for assignments and submission items, batch and receipt IDs where needed. Official numbers are unmodified strings and indexed by organization, batch and original number without asserting uniqueness. Donor PII fields remain absent until import and disclosure requirements are verified.

Assignments use a receipt-level active uniqueness index. A batch assignment fans out into one atomic group of receipt rows, using the same ownership constraint as individual assignment. Revocation changes revision and records who revoked it. A disabled reporter or collector, missing supervision scope or revoked assignment removes field access. Collection mutations check assignment and entry revisions. Existing history prevents automatic reassignment. Draft outcomes are input values, with a pending eligibility decision before submission.

Submissions have an operation UUID, actor, batch, timestamp and distinct state. Items are unique by submission and receipt and by collection entry/revision. A private claim keyed by organization and receipt blocks concurrent active use. Internal fixture writes capture immutable current row data at insert, reject incomplete outcomes and use server-side exact decimal strings. A claimed receipt cannot be edited. Other receipt rows remain independent. Return, approval, claim release and history-preserving reassignment actions are deferred.

Audit logs record actor, collector, target, reason and relevant redacted changes. Append-only triggers reject historical edits. The audit schema is private; application roles have no direct read or write grant. Identity bindings use delete restriction. Indexes cover membership keys, official batch lookup, active reporter/collector scopes, groups, submissions and audit target chronology.

Reconciliation, policy-defined approval history, sync operation ledger, integration jobs and organization settings remain future work. Expire or release claims only through a future reviewed transaction. Use [financial decisions](../decisions/FINANCIAL_DECISIONS_PENDING.md) for remaining rules.

## V4.2 staged additions

The [staged migrations](../../supabase/staged-migrations/README.md) add permanent exact number reservation, independent attempt and custody histories, period and closure events, report obligations/revisions, request idempotency, settlement/review ledgers, commission rules/evidence and approval evidence. Existing Phase 1 files remain unchanged. The new exact index fails on collisions without rewriting history.
