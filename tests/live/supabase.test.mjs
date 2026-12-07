import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import { localStack, origin, seedLocal } from './local-supabase.mjs';

let stack;
const sessions = {};
const batch = '40000000-0000-4000-8000-000000000001';
const organization = '10000000-0000-4000-8000-000000000001';
const object =
  'receipt-originals/' + organization + '/phase1-synthetic-fixture.xlsx';

function request(
  path,
  { user, method = 'GET', body, administrative = false } = {},
) {
  const key = administrative ? stack.adminKey : stack.key;
  const bearer = administrative ? key : sessions[user];
  const binaryFixture = administrative && typeof body === 'string';
  return fetch(origin + path, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      apikey: key,
      ...(bearer ? { authorization: 'Bearer ' + bearer } : {}),
      ...(body === undefined
        ? {}
        : {
            'content-type': binaryFixture
              ? 'application/octet-stream'
              : 'application/json',
          }),
      ...(administrative ? { 'x-upsert': 'true' } : {}),
    },
    ...(body === undefined
      ? {}
      : { body: binaryFixture ? body : JSON.stringify(body) }),
  });
}
const rpc = (user, name, body = {}) =>
  request('/rest/v1/rpc/' + name, { user, method: 'POST', body });

before(async () => {
  stack = localStack();
  if (typeof stack.adminKey !== 'string' || !stack.adminKey)
    throw new Error('Local fixture setup key required');
  seedLocal(
    stack,
    await readFile(new URL('../../supabase/seed.sql', import.meta.url), 'utf8'),
  );
  for (const user of [
    'admin',
    'employee',
    'restricted',
    'accountant',
    'supervisor',
    'supervisor2',
    'collector',
    'collector2',
    'disabled',
  ]) {
    const response = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: user + '@example.invalid', password: stack.password },
    });
    assert.ok(response.ok, 'Synthetic Auth login failed for ' + user);
    const data = await response.json();
    assert.ok(data.access_token);
    sessions[user] = data.access_token;
  }
  const uploaded = await request('/storage/v1/object/' + object, {
    method: 'POST',
    body: 'Synthetic Storage fixture',
    administrative: true,
  });
  assert.ok(uploaded.ok, 'Local Storage fixture upload failed');
});

test('Auth sessions get their server roles; anonymous and disabled account RPCs are denied', async () => {
  const expected = {
    admin: 'ADMIN',
    employee: 'EMPLOYEE',
    restricted: 'EMPLOYEE',
    accountant: 'ACCOUNTANT',
    supervisor: 'SUPERVISOR',
    supervisor2: 'SUPERVISOR',
    collector: 'COLLECTOR',
    collector2: 'COLLECTOR',
  };
  for (const [user, role] of Object.entries(expected)) {
    const response = await rpc(user, 'get_current_user_context');
    assert.ok(response.ok);
    assert.equal((await response.json()).role, role);
  }
  assert.equal((await rpc(undefined, 'get_current_user_context')).ok, false);
  assert.equal((await rpc('disabled', 'get_current_user_context')).ok, false);
});
test('direct REST cannot expose protected official rows or grant a role', async () => {
  const read = await request('/rest/v1/receipts?select=id', {
    user: 'collector',
  });
  assert.ok(read.ok);
  assert.deepEqual(await read.json(), []);
  assert.equal(
    (
      await request('/rest/v1/profiles', {
        user: 'restricted',
        method: 'PATCH',
        body: { role: 'ADMIN' },
      })
    ).ok,
    false,
  );
  assert.equal(
    (
      await request('/rest/v1/receipts', {
        user: 'collector',
        method: 'PATCH',
        body: { original_number: '0000' },
      })
    ).ok,
    false,
  );
  assert.equal(
    (
      await rpc('accountant', 'revoke_assignment', {
        p_assignment: '60000000-0000-4000-8000-000000000001',
        p_revision: 1,
        p_reason: 'Denied',
      })
    ).ok,
    false,
  );
  assert.equal(
    (
      await rpc('collector', 'get_current_user_context', {
        actor_id: organization,
      })
    ).ok,
    false,
  );
});
test('collector and supervisor reads are scoped and revoked receipts are hidden', async () => {
  const list = await rpc('collector', 'get_assigned_receipts', {
    p_batch: batch,
  });
  assert.ok(list.ok);
  assert.deepEqual(
    (await list.json()).map((x) => x.original_number),
    ['0007', '0008', '0015'],
  );
  const unrelated = await rpc('supervisor2', 'get_assigned_receipts', {
    p_batch: '40000000-0000-4000-8000-000000000002',
  });
  assert.ok(unrelated.ok);
  assert.deepEqual(await unrelated.json(), []);
  assert.equal(
    (
      await rpc('supervisor', 'delegate_assignment', {
        p_assignment: '60000000-0000-4000-8000-000000000006',
        p_collector: '30000000-0000-4000-8000-000000000004',
        p_revision: 1,
      })
    ).ok,
    false,
  );
});
test('authenticated storage listing, download, upload and signed URLs honor object scope', async () => {
  const admin = await request('/storage/v1/object/authenticated/' + object, {
    user: 'admin',
  });
  assert.ok(admin.ok);
  const list = await request('/storage/v1/object/list/receipt-originals', {
    user: 'collector',
    method: 'POST',
    body: { prefix: organization, limit: 10, offset: 0 },
  });
  assert.ok(list.ok);
  assert.deepEqual(await list.json(), []);
  assert.equal(
    (
      await request('/storage/v1/object/authenticated/' + object, {
        user: 'collector',
      })
    ).ok,
    false,
  );
  assert.equal(
    (
      await request('/storage/v1/object/sign/' + object, {
        user: 'collector',
        method: 'POST',
        body: { expiresIn: 60 },
      })
    ).ok,
    false,
  );
  assert.equal(
    (
      await request(
        '/storage/v1/object/receipt-originals/' +
          organization +
          '/unauthorized.txt',
        {
          user: 'supervisor',
          method: 'POST',
          body: 'denied',
        },
      )
    ).ok,
    false,
  );
});

test('synthetic phone/password resolves the existing collector identity', async () => {
  const collector = '20000000-0000-4000-8000-000000000008';
  // Reserved fictional NANP number. Local Admin API confirmation sends no SMS.
  const phone = '+12025550144';
  const provision = await request('/auth/v1/admin/users/' + collector, {
    administrative: true,
    method: 'PUT',
    body: { phone, phone_confirm: true },
  });
  assert.ok(provision.ok, 'Local Auth could not provision the synthetic phone');
  const result = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { phone, password: stack.password },
  });
  assert.ok(result.ok, 'Local Auth rejected synthetic phone/password');
  const signed = await result.json();
  assert.equal(signed.user?.id, collector);
  assert.ok(signed.access_token);
  sessions.phone = signed.access_token;
  const context = await rpc('phone', 'get_current_user_context');
  assert.ok(context.ok, 'Phone session could not load its application role');
  assert.equal((await context.json()).role, 'COLLECTOR');
});
