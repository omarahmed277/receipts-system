# Local Supabase boundary

The config reserves ports for a disposable `receipt-system-local` stack. The three migrations define a single-organization schema, protected RPCs, row-level security, and private Storage. Supabase's automatic seeding is disabled. Use the guarded live service harness to load the synthetic seed only after verifying the local project and its ports.

See [local setup](../docs/deployment/LOCAL_SUPABASE_SETUP.md) and the [database schema](../docs/architecture/DATABASE_SCHEMA.md). The embedded SQL test does not replace the pending real Supabase migration, Auth, REST and Storage checks.
