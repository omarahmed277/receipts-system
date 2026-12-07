import { readFile, readdir } from 'node:fs/promises';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const id = (group: number, n = 1) =>
  `${group}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const directory = new URL('../../supabase/migrations/', import.meta.url);
let db: PGlite;

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  // Stand-ins for Supabase's own tables. This harness runs PostgreSQL but has no Auth, Storage or REST server.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage; create schema extensions;
    create extension pgcrypto schema extensions;
    create table auth.users(instance_id uuid,id uuid primary key,aud text,role text,email text unique,
      encrypted_password text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb,
      created_at timestamptz,updated_at timestamptz,confirmation_token text,recovery_token text,email_change text,email_change_token_new text,
      email_change_token_current text, reauthentication_token text, phone_change text, phone_change_token text);
    create table auth.identities(id uuid primary key,user_id uuid references auth.users(id),provider_id text,
      identity_data jsonb,provider text,created_at timestamptz,updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated;
    create table storage.buckets(id text primary key,name text,public boolean);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon,authenticated;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$select (string_to_array(name,'/'))[:cardinality(string_to_array(name,'/'))-1]$$;
  `);
  for (const name of (await readdir(directory)).sort()) {
    await db.exec(await readFile(new URL(name, directory), 'utf8'));
  }
  const seed = await readFile(
    new URL('../../supabase/seed.sql', import.meta.url),
    'utf8',
  );
  await db.exec(
    "set receipt.fixture_sandbox='receipt-system-local'; set receipt.fixture_password='synthetic-memory-only';",
  );
  await db.exec(seed);
  await db.exec(seed);
  await db.query(
    "insert into storage.objects(bucket_id,name) values ('receipt-originals',$1),('receipt-backups',$2)",
    [`${id(1)}/fixture.xlsx`, `${id(1)}/backup.enc`],
  );
}, 90000);

afterAll(async () => {
  await db?.close();
});

async function as<T>(user: number | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user === null ? '' : id(2, user),
    ]);
    await tx.exec(
      user === null ? 'set local role anon' : 'set local role authenticated',
    );
    return (await tx.query<T>(sql, params)).rows;
  });
}

describe('Phase 1 PostgreSQL foundation (embedded runtime)', () => {
  it('seeds repeatably, preserves duplicate/leading-zero receipt strings and enforces singleton ownership', async () => {
    const { rows } = await db.query<{
      original_number: string;
      value: string | null;
    }>(
      'select original_number, expected_amount::text as value from receipts where original_number=$1 order by id',
      ['0007'],
    );
    expect(rows).toEqual([
      { original_number: '0007', value: '150.000001' },
      { original_number: '0007', value: null },
    ]);
    await expect(
      db.query("insert into organizations(name) values('synthetic second')"),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      db.query(
        'insert into receipts(organization_id,batch_id,original_number) values($1,$2,$3)',
        [id(1, 2), id(4), '0007'],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('restricts context, table reads and field access based on current membership and assignments', async () => {
    await expect(
      as(null, 'select get_current_user_context()'),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(9, 'select get_current_user_context()'),
    ).rejects.toMatchObject({ code: '42501' });
    expect(await as(7, 'select id from receipts')).toEqual([]);
    expect(await as(3, 'select id from collection_entries')).toEqual([]);
    expect(await as(2, 'select id from collection_entries')).toHaveLength(3);
    const rows = await as<{ original_number: string; locked: boolean }>(
      7,
      'select original_number,locked from get_assigned_receipts($1)',
      [id(4)],
    );
    expect(rows).toEqual([
      { original_number: '0007', locked: true },
      { original_number: '0008', locked: true },
      { original_number: '0015', locked: false },
    ]);
    expect(
      await as(7, 'select * from get_assigned_receipts($1)', [id(4, 3)]),
    ).toEqual([]);
    expect(
      await as(6, 'select * from get_assigned_receipts($1)', [id(4, 2)]),
    ).toEqual([]);
    expect(await as(5, 'select id from get_authorized_collectors()')).toEqual([
      { id: id(3, 3) },
    ]);
  });

  it('denies role escalation, official writes, forged actor arguments, and private document access', async () => {
    await expect(
      as(3, "update profiles set role='ADMIN'"),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(7, "update receipts set original_number='forged'"),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(4, 'select revoke_assignment($1,1,$2)', [id(6, 4), 'synthetic']),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(7, 'select get_current_user_context($1::uuid)', [id(2)]),
    ).rejects.toMatchObject({ code: '42883' });
    await expect(
      as(7, 'select * from receipt_private.audit_logs'),
    ).rejects.toMatchObject({ code: '42501' });
    expect(await as(7, 'select name from storage.objects')).toEqual([]);
    expect(await as(1, 'select name from storage.objects')).toEqual([
      { name: `${id(1)}/fixture.xlsx` },
    ]);
    await expect(
      as(
        7,
        "insert into storage.objects(bucket_id,name) values('receipt-originals',$1)",
        [`${id(1)}/attempt.xlsx`],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('captures independent immutable snapshots and locks only claimed receipts', async () => {
    const { rows } = await db.query<{ count: number }>(
      'select count(distinct submission_id)::int as count from submission_items',
    );
    expect(rows[0]?.count).toBe(2);
    const snapshot = await db.query<{ amount: string }>(
      "select snapshot->>'reported_amount' as amount from submission_items where receipt_id=$1",
      [id(5)],
    );
    expect(snapshot.rows).toEqual([{ amount: '150.000001' }]);
    await expect(
      db.query("update submission_items set official_number='changed'"),
    ).rejects.toMatchObject({ code: '55000' });
    await expect(
      as(
        7,
        'select update_authorized_collection_entry($1,1,1,null,null,null,null,null,null)',
        [id(6)],
      ),
    ).rejects.toMatchObject({ code: '55000' });
    const pending = await db.query<{ revision: number }>(
      'select revision from collection_entries where receipt_id=$1',
      [id(5, 9)],
    );
    expect(pending.rows[0]?.revision).toBe(1);
    await expect(
      db.query(
        'insert into receipt_private.submission_claims(organization_id,receipt_id,item_id) values($1,$2,$3)',
        [id(1), id(5), id(9)],
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects duplicate submission operations and incomplete snapshots, preserving a returned revision', async () => {
    await expect(
      db.query(
        'insert into submissions(organization_id,batch_id,submitted_by,operation_id) select organization_id,batch_id,submitted_by,operation_id from submissions where id=$1',
        [id(8)],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      db.query(
        'insert into submission_items(organization_id,batch_id,submission_id,receipt_id,collection_entry_id,entry_revision) values($1,$2,$3,$4,$5,1)',
        [id(1), id(4), id(8), id(5, 9), id(7, 9)],
      ),
    ).rejects.toMatchObject({ code: '22023' });
    // Trusted fixture simulates the future reviewed return transaction. No client return endpoint exists.
    await db.transaction(async (tx) => {
      await tx.query("update submissions set state='RETURNED' where id=$1", [
        id(8),
      ]);
      await tx.query(
        'delete from receipt_private.submission_claims where item_id=$1',
        [id(9)],
      );
    });
    expect(
      await as(
        7,
        'select update_authorized_collection_entry($1,1,1,$2,$3,$4,null,null,null) as revision',
        [id(6), '0007', 'collected', '150.000002'],
      ),
    ).toEqual([{ revision: 2 }]);
    const {
      rows: [newSubmission],
    } = await db.query<{ id: string }>(
      'insert into submissions(organization_id,batch_id,submitted_by,operation_id) values($1,$2,$3,gen_random_uuid()) returning id',
      [id(1), id(4), id(2, 7)],
    );
    if (!newSubmission) throw new Error('Missing synthetic resubmission');
    await db.query(
      'insert into submission_items(organization_id,batch_id,submission_id,receipt_id,collection_entry_id,entry_revision) values($1,$2,$3,$4,$5,2)',
      [id(1), id(4), newSubmission.id, id(5), id(7)],
    );
    expect(
      (
        await db.query(
          "select snapshot->>'reported_amount' as amount from submission_items where receipt_id=$1 order by entry_revision",
          [id(5)],
        )
      ).rows,
    ).toEqual([{ amount: '150.000001' }, { amount: '150.000002' }]);
  });

  it('guards delegation, preserves audit attribution, rejects stale writes and enforces revocation', async () => {
    await expect(
      as(5, 'select delegate_assignment($1,$2,1)', [id(6, 6), id(3, 4)]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(6, 'select delegate_assignment($1,$2,1)', [id(6, 6), id(3, 4)]),
    ).rejects.toMatchObject({ code: '42501' });
    expect(
      await as(5, 'select delegate_assignment($1,$2,1) as revision', [
        id(6, 6),
        id(3, 3),
      ]),
    ).toEqual([{ revision: 2 }]);
    const edit =
      'select update_authorized_collection_entry($1,$2,0,$3,$4,$5,$6,$7,null) as revision';
    await expect(
      as(5, edit, [id(6, 6), 1, '0112', 'pending', '0', 'MANUAL_AMOUNT', '0']),
    ).rejects.toMatchObject({ code: '40001' });
    expect(
      await as(5, edit, [
        id(6, 6),
        2,
        '0112',
        'pending',
        '0',
        'MANUAL_AMOUNT',
        '0',
      ]),
    ).toEqual([{ revision: 1 }]);
    expect(
      (
        await db.query(
          'select a.actor_id,a.collector_id from receipt_private.audit_logs a join collection_entries e on e.id=a.target_id where a.action=$1 and e.receipt_id=$2',
          ['COLLECTION_UPDATED', id(5, 6)],
        )
      ).rows,
    ).toEqual([{ actor_id: id(2, 5), collector_id: id(3, 3) }]);
    await expect(
      db.query(
        "delete from receipt_private.audit_logs where action='COLLECTION_UPDATED'",
      ),
    ).rejects.toMatchObject({ code: '55000' });
    await as(1, 'select revoke_assignment($1,2,$2)', [
      id(6, 6),
      'Synthetic revocation',
    ]);
    await expect(
      as(5, edit, [id(6, 6), 2, '0112', 'pending', '0', 'MANUAL_AMOUNT', '0']),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('allows only an admin to attach a disabled profile to an existing identity', async () => {
    const provision = 'select provision_profile($1,$2,$3,$4)';
    await db.query('insert into auth.users(id,email) values($1,$2)', [
      id(2, 10),
      'provision@example.invalid',
    ]);
    await expect(
      as(2, provision, [
        id(2, 10),
        'Synthetic new profile',
        'EMPLOYEE',
        'Synthetic provisioning',
      ]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(1, provision, [
        id(2, 11),
        'Missing account',
        'EMPLOYEE',
        'Synthetic provisioning',
      ]),
    ).rejects.toMatchObject({ code: '23503' });
    await as(1, provision, [
      id(2, 10),
      'Synthetic new profile',
      'EMPLOYEE',
      'Synthetic provisioning',
    ]);
    await expect(
      as(10, 'select get_current_user_context()'),
    ).rejects.toMatchObject({ code: '42501' });
    await as(
      1,
      "select set_account_access($1,'EMPLOYEE',true,'Synthetic enable')",
      [id(2, 10)],
    );
    expect(
      await as(10, "select get_current_user_context()->>'role' as role"),
    ).toEqual([{ role: 'EMPLOYEE' }]);
  });

  it('rejects disabled reporting users and keeps batch and receipt assignment ownership atomic', async () => {
    const assign = 'select create_assignment($1,$2,$3,$4)';
    await expect(
      as(1, assign, [id(4, 3), null, id(2, 9), id(3, 5)]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      as(7, assign, [id(4, 3), null, id(2, 7), id(3)]),
    ).rejects.toMatchObject({ code: '42501' });
    await as(1, assign, [id(4, 3), id(5, 7), id(2, 7), id(3)]);
    await expect(
      as(1, assign, [id(4, 3), null, id(2, 8), id(3, 2)]),
    ).rejects.toMatchObject({ code: '23505' });
    expect(
      await as(7, 'select receipt_id from get_assigned_receipts($1)', [
        id(4, 3),
      ]),
    ).toEqual([{ receipt_id: id(5, 7) }]);
    expect(
      await as(8, 'select receipt_id from get_assigned_receipts($1)', [
        id(4, 3),
      ]),
    ).toEqual([]);
    await as(
      1,
      "select set_account_access($1,'COLLECTOR',false,'Synthetic disable')",
      [id(2, 7)],
    );
    await expect(
      as(7, 'select get_current_user_context()'),
    ).rejects.toMatchObject({ code: '42501' });
  });
  it('stages V4.2 forward migrations, preserves identity, and guards receipt submission and receiving', async () => {
    const staged = new URL(
      '../../supabase/staged-migrations/',
      import.meta.url,
    );
    const first = await readFile(
      new URL('20261206000100_v42_operating_foundation.sql', staged),
      'utf8',
    );
    await expect(db.exec(first)).rejects.toMatchObject({ code: '23505' });
    await db.exec('rollback');
    // Resolve the intentional duplicate in this disposable fixture before trying the staged index.
    await db.query(
      "update receipts set original_number='0007-fixture' where id=$1",
      [id(5, 3)],
    );
    await db.exec(first);
    await db.exec(
      await readFile(
        new URL('20261206000200_v42_guarded_commands.sql', staged),
        'utf8',
      ),
    );
    for (const name of [
      '20261206000300_v42_financial_evidence.sql',
      '20261206000400_v42_review_guards.sql',
      '20261206000500_v42_collection_commands.sql',
      '20261206000600_v42_commission_command.sql',
      '20261206000700_v42_report_reopening.sql',
      '20261207000100_v42_correction_resubmission.sql',
    ]) {
      await db.exec(await readFile(new URL(name, staged), 'utf8'));
    }
    await expect(
      db.query('delete from receipts where id=$1', [id(5, 8)]),
    ).rejects.toMatchObject({ code: '55000' });
    await expect(
      db.query("update receipts set original_number='new' where id=$1", [
        id(5, 8),
      ]),
    ).rejects.toMatchObject({ code: '55000' });
    await expect(
      db.query(
        "insert into receipts(organization_id,batch_id,original_number) values($1,$2,'0007')",
        [id(1), id(4, 3)],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await db.query('update profiles set enabled=true where id=$1', [id(2, 7)]);
    const command =
      'select receipt_private.submit_receipts($1,$2,$3::jsonb) as id';
    const selections = JSON.stringify([
      { receipt_id: id(5, 9), entry_revision: 1 },
    ]);
    await expect(
      as(7, command, [id(4), id(8, 90), selections]),
    ).rejects.toMatchObject({ code: '42501' });
    // Call as the trusted test dispatcher, with the same subject lookup used by the command.
    async function dispatch<T>(actor: number, sql: string, params: unknown[]) {
      return db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          id(2, actor),
        ]);
        return (await tx.query<T>(sql, params)).rows;
      });
    }
    const period =
      "select receipt_private.configure_batch_period($1,$2,'2026-11-01'::date,$3::date,'Initial synthetic period') as id";
    await dispatch(1, period, [id(4), id(8, 101), '2026-11-30']);
    await dispatch(1, period, [id(4, 3), id(8, 102), '2026-12-31']);
    expect(
      (
        await db.query(
          'select deadline_on::text from receipt_private.batch_period_events order by batch_id',
        )
      ).rows,
    ).toEqual([{ deadline_on: '2026-11-30' }, { deadline_on: '2026-12-31' }]);
    expect(
      (await db.query('select * from receipt_private.batch_closure_events'))
        .rows,
    ).toEqual([]);
    const allocated = (
      await db.query<{ id: string }>(
        'select id from receipt_assignments where receipt_id=$1 and revoked_at is null',
        [id(5, 7)],
      )
    ).rows[0];
    if (!allocated) throw new Error('Missing synthetic assignment');
    const attempt =
      "select receipt_private.record_collection_attempt($1,1,$2,$3,'2026-12-06'::date,$4::date,'0013',$5,null,$6) as revision";
    expect(
      await dispatch(7, attempt, [
        allocated.id,
        0,
        'UNCOLLECTED',
        null,
        null,
        id(8, 103),
      ]),
    ).toEqual([{ revision: 1 }]);
    expect(
      await dispatch(7, attempt, [
        allocated.id,
        1,
        'DEFERRED',
        '2026-12-08',
        null,
        id(8, 104),
      ]),
    ).toEqual([{ revision: 2 }]);
    await expect(
      dispatch(7, attempt, [
        allocated.id,
        2,
        'COLLECTED',
        null,
        '5',
        id(8, 105),
      ]),
    ).rejects.toMatchObject({ code: '22023' });
    expect(
      await dispatch(7, attempt, [
        allocated.id,
        2,
        'COLLECTED',
        null,
        '10',
        id(8, 106),
      ]),
    ).toEqual([{ revision: 3 }]);
    expect(
      (
        await db.query(
          'select outcome from receipt_private.collection_attempts order by entry_revision',
        )
      ).rows,
    ).toEqual([
      { outcome: 'UNCOLLECTED' },
      { outcome: 'DEFERRED' },
      { outcome: 'COLLECTED' },
    ]);
    expect(
      await dispatch(
        1,
        'select original_number from receipt_private.find_official_receipt($1)',
        ['0007'],
      ),
    ).toEqual([{ original_number: '0007' }]);
    await expect(
      dispatch(7, command, [id(4), id(8, 90), selections]),
    ).rejects.toMatchObject({ code: '22023' });
    await as(
      7,
      "select update_authorized_collection_entry($1,1,1,null,'CANCELLED',null,null,null,null)",
      [id(6, 9)],
    );
    const terminal = JSON.stringify([
      { receipt_id: id(5, 9), entry_revision: 2 },
    ]);
    const report = await dispatch<{ id: string }>(7, command, [
      id(4),
      id(8, 90),
      terminal,
    ]);
    expect(report).toHaveLength(1);
    expect(await dispatch(7, command, [id(4), id(8, 90), terminal])).toEqual(
      report,
    );
    await expect(
      dispatch(7, command, [id(4), id(8, 91), terminal]),
    ).rejects.toMatchObject({ code: '23505' });
    expect(
      (await db.query('select id from receipt_private.custody_events')).rows,
    ).toEqual([]);
    const physical =
      "select receipt_private.confirm_physical_return($1,$2,'2026-12-06'::date,null) as id";
    await expect(
      dispatch(7, physical, [id(5, 9), id(8, 92)]),
    ).rejects.toMatchObject({ code: '42501' });
    await db.query(
      "insert into employee_capabilities values($1,$2,'physical_receipt.receive',now()),($1,$2,'cash_settlement.receive',now())",
      [id(1), id(2, 2)],
    );
    const received = await dispatch(2, physical, [id(5, 9), id(8, 92)]);
    expect(await dispatch(2, physical, [id(5, 9), id(8, 92)])).toEqual(
      received,
    );
    await expect(
      dispatch(2, physical, [id(5, 9), id(8, 93)]),
    ).rejects.toMatchObject({ code: '55000' });
    const obligation = (
      await db.query<{ obligation_id: string }>(
        'select obligation_id from receipt_private.report_revisions',
      )
    ).rows[0];
    if (!obligation) throw new Error('Missing synthetic obligation');
    const cash =
      "select receipt_private.receive_cash($1,$2,'Synthetic payer',$3,$4,'2026-12-06'::date,null,null) as id";
    const payment = [obligation.obligation_id, id(8, 94), id(2, 7), '0.01'];
    await expect(dispatch(3, cash, payment)).rejects.toMatchObject({
      code: '42501',
    });
    const recorded = await dispatch(2, cash, payment);
    expect(await dispatch(2, cash, payment)).toEqual(recorded);
    await expect(
      dispatch(2, cash, [...payment.slice(0, 3), '0.02']),
    ).rejects.toMatchObject({ code: '22023' });
    await dispatch(2, cash, [
      obligation.obligation_id,
      id(8, 95),
      id(2, 7),
      '1.005',
    ]);
    expect(
      (
        await db.query(
          'select sum(amount)::text as amount from receipt_private.cash_settlements',
        )
      ).rows,
    ).toEqual([{ amount: '1.015' }]);
    await expect(
      db.query('delete from receipt_private.cash_settlements'),
    ).rejects.toMatchObject({ code: '55000' });
    const balance = await db.query<{
      evidence: { confirmed_cash: string; unconfirmed_settlements: number };
    }>('select receipt_private.report_evidence($1,$2) as evidence', [
      id(1),
      obligation.obligation_id,
    ]);
    expect(balance.rows[0]?.evidence).toMatchObject({
      confirmed_cash: '0',
      unconfirmed_settlements: 2,
    });
    await as(
      8,
      "select update_authorized_collection_entry($1,1,0,null,'RETURNED',null,null,null,null)",
      [id(6, 4)],
    );
    const other = await dispatch<{ id: string }>(8, command, [
      id(4),
      id(8, 96),
      JSON.stringify([{ receipt_id: id(5, 4), entry_revision: 1 }]),
    ]);
    const stable = (
      await db.query<{ obligation_id: string }>(
        'select obligation_id from receipt_private.report_revisions where submission_id=$1',
        [other[0]?.id],
      )
    ).rows[0];
    if (!stable) throw new Error('Missing zero-payable report');
    const review = 'select receipt_private.review_report($1,1,$2) as id';
    const approve = 'select receipt_private.approve_report($1,1,$2,$3) as id';
    const initial = (
      await dispatch<{ id: string }>(4, review, [
        stable.obligation_id,
        id(8, 97),
      ])
    )[0];
    if (!initial) throw new Error('Missing initial review');
    await expect(
      dispatch(1, approve, [stable.obligation_id, initial.id, id(8, 98)]),
    ).rejects.toMatchObject({ code: '55000' });
    await dispatch(2, physical, [id(5, 4), id(8, 99)]);
    await expect(
      dispatch(1, approve, [stable.obligation_id, initial.id, id(8, 98)]),
    ).rejects.toMatchObject({ code: '55000' });
    const reviewed = (
      await dispatch<{ id: string }>(4, review, [
        stable.obligation_id,
        id(8, 100),
      ])
    )[0];
    if (!reviewed) throw new Error('Missing current review');
    await expect(
      dispatch(4, approve, [stable.obligation_id, reviewed.id, id(8, 98)]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      dispatch(2, approve, [stable.obligation_id, reviewed.id, id(8, 98)]),
    ).rejects.toMatchObject({ code: '42501' });
    expect(
      await dispatch(1, approve, [
        stable.obligation_id,
        reviewed.id,
        id(8, 98),
      ]),
    ).toHaveLength(1);
    const closure = await db.query<{ blockers: string[] }>(
      'select receipt_private.batch_closure_blockers($1,$2) as blockers',
      [id(1), id(4)],
    );
    expect(closure.rows[0]?.blockers).toEqual(
      expect.arrayContaining([
        'UNRESOLVED_RECEIPTS',
        'CURRENT_APPROVED_REPORTS_REQUIRED',
        'OPEN_REPORTS',
      ]),
    );
    const collected = await dispatch<{ id: string }>(7, command, [
      id(4, 3),
      id(8, 107),
      JSON.stringify([{ receipt_id: id(5, 7), entry_revision: 3 }]),
    ]);
    const line = (
      await db.query<{ id: string }>(
        'select id from submission_items where submission_id=$1',
        [collected[0]?.id],
      )
    ).rows[0];
    if (!line) throw new Error('Missing collected receipt snapshot');
    await db.query(
      "insert into receipt_private.commission_rules(organization_id,collector_id,version,method,basis,input,actor_id) values($1,$2,1,'PERCENTAGE','GROSS',25,$3)",
      [id(1), id(3), id(2)],
    );
    const commission = 'select receipt_private.record_commission($1,$2,$3)';
    await expect(
      dispatch(7, commission, [line.id, null, null]),
    ).rejects.toMatchObject({ code: '42501' });
    await dispatch(4, commission, [line.id, null, null]);
    await expect(
      dispatch(4, commission, [line.id, '1.25', ' ']),
    ).rejects.toMatchObject({ code: '22023' });
    await dispatch(4, commission, [
      line.id,
      '1.25',
      'Synthetic reviewed correction',
    ]);
    expect(
      (
        await db.query(
          'select round(calculated,2)::text as calculated,rounded::text,authorized::text from receipt_private.commission_evidence order by version',
        )
      ).rows,
    ).toEqual([
      { calculated: '2.50', rounded: '3', authorized: '3' },
      { calculated: '2.50', rounded: '3', authorized: '1' },
    ]);
    const payable = (
      await db.query<{ obligation_id: string }>(
        'select obligation_id from receipt_private.report_revisions where submission_id=$1',
        [collected[0]?.id],
      )
    ).rows[0];
    if (!payable) throw new Error('Missing collected report obligation');
    const unpaidReview = (
      await dispatch<{ id: string }>(4, review, [
        payable.obligation_id,
        id(8, 108),
      ])
    )[0];
    if (!unpaidReview) throw new Error('Missing unpaid review');
    await expect(
      dispatch(1, approve, [
        payable.obligation_id,
        unpaidReview.id,
        id(8, 109),
      ]),
    ).rejects.toMatchObject({ code: '55000' });
    const installment = (
      await dispatch<{ id: string }>(2, cash, [
        payable.obligation_id,
        id(8, 110),
        id(2, 7),
        '9',
      ])
    )[0];
    if (!installment) throw new Error('Missing settlement');
    const unreviewedCash = (
      await dispatch<{ id: string }>(4, review, [
        payable.obligation_id,
        id(8, 111),
      ])
    )[0];
    if (!unreviewedCash) throw new Error('Missing unreviewed cash evidence');
    await expect(
      dispatch(1, approve, [
        payable.obligation_id,
        unreviewedCash.id,
        id(8, 109),
      ]),
    ).rejects.toMatchObject({ code: '55000' });
    await dispatch(4, "select receipt_private.review_cash($1,$2,'CONFIRMED')", [
      installment.id,
      id(8, 112),
    ]);
    await expect(
      dispatch(1, approve, [
        payable.obligation_id,
        unreviewedCash.id,
        id(8, 109),
      ]),
    ).rejects.toMatchObject({ code: '55000' });
    const paidReview = (
      await dispatch<{ id: string }>(4, review, [
        payable.obligation_id,
        id(8, 113),
      ])
    )[0];
    if (!paidReview) throw new Error('Missing paid report review');
    expect(
      await dispatch(1, approve, [
        payable.obligation_id,
        paidReview.id,
        id(8, 109),
      ]),
    ).toHaveLength(1);

    const reopen =
      'select receipt_private.reopen_report($1,1,$2,$3) as revision';
    await expect(
      dispatch(1, reopen, [payable.obligation_id, ' ', id(8, 114)]),
    ).rejects.toMatchObject({ code: '22023' });
    expect(
      await dispatch(1, reopen, [
        payable.obligation_id,
        'Synthetic correction',
        id(8, 114),
      ]),
    ).toEqual([{ revision: 2 }]);
    expect(
      await dispatch(1, reopen, [
        payable.obligation_id,
        'Synthetic correction',
        id(8, 114),
      ]),
    ).toEqual([{ revision: 2 }]);
    expect(
      (
        await db.query(
          'select s.state from receipt_private.report_revisions r join submissions s on s.id=r.submission_id where r.obligation_id=$1 order by r.revision',
          [payable.obligation_id],
        )
      ).rows,
    ).toEqual([{ state: 'APPROVED' }, { state: 'REOPENED' }]);
    expect(
      (
        await db.query(
          'select count(*)::int as count from receipt_private.cash_settlements where obligation_id=$1',
          [payable.obligation_id],
        )
      ).rows,
    ).toEqual([{ count: 1 }]);
    expect(
      (await db.query('select id from submission_items where id=$1', [line.id]))
        .rows,
    ).toEqual([{ id: line.id }]);
    await expect(
      dispatch(1, approve, [payable.obligation_id, paidReview.id, id(8, 115)]),
    ).rejects.toMatchObject({ code: '55000' });
    const correctionCommand =
      'select receipt_private.resubmit_correction($1,2,$2,$3::jsonb) as id';
    const payload = {
      receipt_id: id(5, 7),
      entry_revision: 3,
      assignment_revision: 1,
      outcome: 'COLLECTED',
      attempted_on: '2026-12-07',
      reported_number: '0013',
      gross: '10',
      notes: 'Synthetic correction',
    };
    const correctionArgs = [
      payable.obligation_id,
      id(8, 116),
      JSON.stringify([payload]),
    ];
    await expect(
      dispatch(8, correctionCommand, correctionArgs),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      dispatch(7, correctionCommand, [
        ...correctionArgs.slice(0, 2),
        JSON.stringify([{ ...payload, gross: '5' }]),
      ]),
    ).rejects.toMatchObject({ code: '22023' });
    const revised = await dispatch<{ id: string }>(
      7,
      correctionCommand,
      correctionArgs,
    );
    expect(await dispatch(7, correctionCommand, correctionArgs)).toEqual(
      revised,
    );
    const corrected = (
      await db.query<{ id: string }>(
        'select id from submission_items where submission_id=$1',
        [revised[0]?.id],
      )
    ).rows[0];
    if (!corrected) throw new Error('Missing corrected snapshot');
    await dispatch(4, commission, [corrected.id, null, null]);
    await dispatch(4, commission, [
      corrected.id,
      '1',
      'Keep synthetic authorized amount',
    ]);
    const approveCorrection =
      'select receipt_private.approve_report($1,2,$2,$3) as id';
    await expect(
      dispatch(1, approveCorrection, [
        payable.obligation_id,
        paidReview.id,
        id(8, 117),
      ]),
    ).rejects.toMatchObject({ code: '55000' });
    const fresh = (
      await dispatch<{ id: string }>(
        4,
        'select receipt_private.review_report($1,2,$2) as id',
        [payable.obligation_id, id(8, 118)],
      )
    )[0];
    if (!fresh) throw new Error('Missing correction review');
    expect(
      await dispatch(1, approveCorrection, [
        payable.obligation_id,
        fresh.id,
        id(8, 117),
      ]),
    ).toHaveLength(1);
    expect(
      (
        await db.query(
          'select count(*)::int as count, sum(amount)::text as total from receipt_private.cash_settlements where obligation_id=$1',
          [payable.obligation_id],
        )
      ).rows,
    ).toEqual([{ count: 1, total: '9' }]);
  });
});
