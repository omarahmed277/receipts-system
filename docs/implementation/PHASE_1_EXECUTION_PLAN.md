# Phase 1 execution plan

This is the pre-implementation Phase 0.1 plan. The later single-organization decision supersedes its two-organization fixture proposal. Current status and evidence are in the [Phase 1 implementation report](PHASE_1_IMPLEMENTATION_REPORT.md).

## Entry gate

Obtain and read the master report, reconcile each conflict against the written overrides, and secure owner approval for the in-scope schema and role matrix. Bring up a dedicated local Supabase stack and verify PostgreSQL, Auth and Storage. Finish dependency advisory triage for the build and release chain. Phase 0.1 authorizes planning and local checks only.

## Planned sequence

1. **Contract review.** Confirm tenant identities, membership lifecycle, loginless collectors, supervisor scopes, receipt identity, approval permissions and the initial financial data representation. Carry unresolved decisions forward with an explicit dependency.
2. **Local baseline.** Record the approved Supabase CLI version, container/image versions and PostgreSQL 17. Start from an isolated workspace copy and use synthetic fixtures. Confirm ownership and connectivity of local API, DB, Auth and private Storage before adding domain tables.
3. **Migrations.** Introduce organizations, profiles and memberships first. Add tenant-composite references and the minimal approved domain aggregates next. Define RLS and grants in the same migration as each exposed table. Create protected RPCs and audit writes only for approved commands. Review migration diffs and observe local logs at each step.
4. **Test identities and boundaries.** Seed two organizations with valid and revoked memberships, collectors with and without login, a supervisor with explicit scope and a separate approver. Include a private document and a synthetic draft. Verify anonymous denial, cross-tenant read/write denial, supervisor bounds, rejected role escalation and server replay behavior.
5. **Technical sign-off.** Exercise forward migrations from an empty disposable database and one upgrade fixture. Apply the rollback drill against a copy only. Record expected and actual policies, SQL errors, test identities, and deployment timing. Phase 1 ends at local verification and review.

## Migration and rollback

Use ordered SQL migrations reviewed alongside policies, privileges, tenant keys and test fixtures. Keep local-only seeds outside production migrations. For upgrades, use additive tables and columns, validate constraints, then switch callers in a separate change. Avoid irreversible transforms until a tested restore exists. Record the pre-change schema version and take a synthetic local snapshot. For a failed local migration, roll back its transaction or restore a disposable copy to the known migration version. For a committed additive change, prefer a reviewed compensating migration with validation. A future destructive change needs a separate data-preserving recovery plan and explicit authorization.

## Exit evidence

Approved clause-to-schema mapping and permissions, clean local bootstrap, PostgreSQL/Auth/Storage verification, tenant-isolation and authorization test matrix, reproducible synthetic seeds, and a recorded rollback rehearsal.
