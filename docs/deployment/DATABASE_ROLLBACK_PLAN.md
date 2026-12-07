# Database rollback plan

Phase 1 adds versioned SQL for a clean disposable database. No rollback was executed against Supabase because its tools were unavailable here.

1. Before any future environment migration record the project identifier, database URL without passwords, migration history, build versions, and a validated restore point. Verify the target and obtain authorization.
2. Rehearse the new migrations and security tests on a fresh isolated copy. Rehearse the previous schema and application version against preserved synthetic data.
3. A migration that fails inside its transaction leaves that migration unapplied. Stop and inspect error output before retrying.
4. For a committed migration, favor a reviewed additive correction. Restore a separate verified copy if schema/data semantics require recovery. Compare row counts, official numbers, immutable snapshots, RLS, Storage and Auth before reconnecting clients.
5. Keep older clients compatible while evaluating rollback. Never delete claims, snapshots or audit rows to make a rollback appear successful. No production restore or destructive reset is authorized by this phase.
