# Database schema and security proposal

This draft extends the Phase 0 architecture using the owner's written scope. Verify it against the missing master report and approve the role and business decisions before writing or applying migrations.

## Logical ERD

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : identifies
  PROFILES ||--o{ MEMBERSHIPS : joins
  ORGANIZATIONS ||--o{ MEMBERSHIPS : admits
  MEMBERSHIPS ||--o{ MEMBERSHIP_ROLES : grants
  ORGANIZATIONS ||--o{ COLLECTORS : registers
  MEMBERSHIPS o|--o| COLLECTORS : optionally_links
  MEMBERSHIPS ||--o{ SUPERVISOR_SCOPES : supervises
  COLLECTORS ||--o{ SUPERVISOR_SCOPES : is_in_scope
  ORGANIZATIONS ||--o{ RECEIPTS : owns
  ORGANIZATIONS ||--o{ BATCHES : groups
  BATCHES ||--o{ BATCH_ITEMS : contains
  RECEIPTS ||--o{ BATCH_ITEMS : appears_in
  BATCH_ITEMS ||--o{ ASSIGNMENTS : assigned_through
  COLLECTORS ||--o{ ASSIGNMENTS : receives
  ASSIGNMENTS ||--o{ COLLECTION_RESULTS : produces
  COLLECTION_RESULTS ||--o{ SUBMISSION_ITEMS : included_via
  REPORT_SUBMISSIONS ||--o{ SUBMISSION_ITEMS : contains
  REPORT_SUBMISSIONS ||--o{ RECONCILIATION_CASES : reviewed_in
  REPORT_SUBMISSIONS ||--o{ APPROVAL_EVENTS : records
  ORGANIZATIONS ||--o{ AUDIT_EVENTS : records
  ORGANIZATIONS ||--o{ SYNC_OPERATIONS : receives
  ORGANIZATIONS ||--o{ CHANGE_FEED : emits
  ORGANIZATIONS ||--o{ INTEGRATION_JOBS : queues
```

## Tables, constraints and indexes

| Group            | Proposed data and constraints                                                                                                                                                                            | Initial indexes                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity         | Organizations, profiles linked uniquely to Auth subjects, tenant memberships, explicit role grants. Uniqueness on organization and profile membership. Role grant vocabulary is pending approval.        | Membership by profile, organization and active state. Role grant unique by membership and role.                                                                   |
| Field staff      | Tenant collectors with optional membership link, tenant supervisor scopes with effective intervals. A loginless collector can be referenced in field records or submissions through an authorized actor. | Scope by organization, supervisor, collector and active interval. Unique non-null collector link if approved.                                                     |
| Official records | Tenant receipts, batches, batch items and assignment history. Official identifier scope and assignment exclusivity are owner decisions.                                                                  | Organization and normalized official lookup after scope confirmation. Assignment by organization, collector and active state. Index receipt and batch references. |
| Field results    | Results tied to the precise assignment, collector and actor. Versioned report submissions and explicit submission items retain the reviewed input set. Financial columns follow approved precision.      | Organization and assignment, submission and revision, and reverse index by included result. Prevent duplicate membership within a report revision.                |
| Reconciliation   | Cases and discrepancies linked to source snapshots, approval events and audit events. Protected state transitions use transactions.                                                                      | Organization, open state, submission and timestamp. Audit lookup by tenant, object and time.                                                                      |
| Platform         | Sync operation inbox, change feed and integration jobs are tenant-scoped and tied to their source transactions. Keep these behind private schema grants or dedicated RPCs.                               | Unique tenant and operation ID, tenant feed sequence, unique destination and source revision key, job status and next attempt for leasing.                        |

Use UUID keys and a unique `(organization_id, id)` constraint on tenant parents as referenced by children. Pair every tenant-owned foreign key with the organization ID. Apply `NOT NULL` to tenant IDs and required parents, index referencing columns, and enforce version comparisons and idempotency in server transactions. Choose cascading or restrictive deletes on a per-relationship retention decision and preserve approved audit history.

## Authentication and provisional role matrix

Supabase Auth identifies users. A profile has no tenant privileges until an active membership assigns them. Derive tenant, scope and role from trusted database relationships plus `auth.uid()`. Re-check authorization for each write, including requests replayed from offline queues.

| Candidate role             | Proposed reads                                       | Proposed commands awaiting approval                                                  |
| -------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Organization administrator | Own tenant membership and administrative views       | Invite, revoke and grant approved roles. No implicit financial approval grant.       |
| Organization operator      | Own tenant receipts, batches and report intake       | Enter official receipts and manage authorized assignments and intake.                |
| Collector with login       | Own active assignments and own submissions           | Enter collection results and submit if the direct path is approved.                  |
| Collector without login    | Access via authorized staff workflows                | No direct sign-in. Authorized staff submit on behalf with distinct actor provenance. |
| Collection supervisor      | Assigned collectors and scoped batches/submissions   | Review or submit for assigned collectors if approved.                                |
| Approver                   | Own tenant approved review queue and linked evidence | Approve/reject through audited commands if separation-of-duties criteria are met.    |
| Auditor                    | Own tenant approved audit/report views               | Read only. Field visibility and export scope require approval.                       |
| Integration worker         | Server-side approved projections and jobs            | Lease, retry and publish integrations using a service identity.                      |

## Authorization and tests

Use RLS with deny-by-default grants on exposed tables. Provide distinct SELECT predicates and write `USING`/`WITH CHECK` predicates where direct writes are approved. A membership lookup must require active state and match both actor and tenant. Scope field access to explicit assignment links. Keep privileged RPC execute grants limited, use invoker rights by default, and require a locked search path plus explicit actor and tenant checks when definer rights are necessary. Revoke direct writes for protected commands. Validate actor, organization, assignment, revision and idempotency before writing changes and audit events atomically. Storage policies should bind private object access to tenant and document scope through verified metadata. Credentials and control tables remain server-only.

| Synthetic case                                                                                | Expected result                                                                                                              |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Anonymous or inactive user reads or changes tenant records                                    | Denied                                                                                                                       |
| Tenant A changes tenant B records, supplies a mismatched parent or requests private documents | RLS, the composite foreign key or private Storage policy denies it, as applicable                                            |
| Collector accesses another collector's assignment in the same tenant                          | Denied                                                                                                                       |
| Supervisor submits for an unassigned collector or revoked scope                               | Denied                                                                                                                       |
| Actor elevates their own privileges through direct table or RPC access                        | Denied                                                                                                                       |
| Submitter attempts to approve their own report                                                | Denied if approved separation policy forbids it                                                                              |
| Same operation replays after restart                                                          | Same recorded outcome for the same payload. A changed payload or revoked authorization is handled by approved replay policy. |
| Stale revision, invalid transition or concurrent duplicate                                    | Reject atomically and retain reviewable evidence where authorized                                                            |
| Integration worker is exercised with limited role                                             | Can access only intended job commands and projections                                                                        |

For synthetic seed, migration ordering and rollback rehearsal see [Phase 1 execution plan](../implementation/PHASE_1_EXECUTION_PLAN.md).
