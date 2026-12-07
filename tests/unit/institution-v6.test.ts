import { expect, it } from 'vitest';
import {
  applyFinancial,
  balance,
  newFinance,
  type FinancialCommand,
} from '../../apps/desktop/src/preview/v6-finance';
import {
  changeSecret,
  localLogin,
  type LocalUser,
} from '../../apps/desktop/src/preview/v6-auth';

const date = '2026-12-07';
const at = date + 'T12:00:00Z';
const run = (
  f: ReturnType<typeof newFinance>,
  command: FinancialCommand,
  role: 'ADMIN' | 'ACCOUNTANT' | 'OPERATIONS' = 'ACCOUNTANT',
) => applyFinancial(f, role, 'test', command, at);
it('posts one payment only after separate approval; transfers preserve total balance', () => {
  let f = run(newFinance(), {
    type: 'account',
    kind: 'CASH',
    name: 'cash',
    date,
    amount: '100',
  });
  f = run(f, {
    type: 'account',
    kind: 'WALLET',
    name: 'wallet',
    date,
    amount: '0',
  });
  const [a, b] = f.accounts;
  f = run(f, {
    type: 'transfer',
    from: a!.id,
    to: b!.id,
    date,
    amount: '25.55',
    reference: 'T',
    note: '',
  });
  expect(balance(f, a!.id) + balance(f, b!.id)).toBe(10000n);
  f = run(f, {
    type: 'record',
    kind: 'EXPENSE',
    account: b!.id,
    date,
    amount: '10',
    reference: 'E',
    note: 'synthetic',
    category: 'test',
    project: '',
  });
  const id = f.records[0]!.id;
  expect(() => run(f, { type: 'approve', id, date, note: '' })).toThrow();
  f = run(f, { type: 'approve', id, date, note: '' }, 'ADMIN');
  expect(balance(f, b!.id)).toBe(2555n);
  f = run(f, { type: 'post', id, date, note: '' });
  expect(balance(f, b!.id)).toBe(1555n);
  expect(() => run(f, { type: 'post', id, date, note: '' })).toThrow();
});
it('keeps advance document approval and recurring drafts separate from cash', () => {
  let f = run(newFinance(), {
    type: 'account',
    kind: 'CASH',
    name: 'cash',
    date,
    amount: '100',
  });
  const account = f.accounts[0]!.id;
  f = run(f, {
    type: 'issue-advance',
    party: 'employee',
    account,
    date,
    amount: '60',
    reference: 'ADV',
    note: 'synthetic purpose',
  });
  const id = f.advances![0]!.id;
  expect(balance(f, account)).toBe(4000n);
  f = run(f, {
    type: 'claim-advance',
    id,
    date,
    amount: '35',
    reference: 'CLAIM',
    note: 'synthetic proof',
  });
  const claim = f.advances![0]!.claims[0]!.id;
  expect(() =>
    run(f, { type: 'approve-advance', id, claim, date, note: 'review' }),
  ).toThrow();
  f = run(
    f,
    { type: 'approve-advance', id, claim, date, note: 'review' },
    'ADMIN',
  );
  expect(balance(f, account)).toBe(4000n);
  f = run(f, {
    type: 'return-advance',
    id,
    account,
    date,
    amount: '25',
    reference: 'RETURN',
    note: 'synthetic return',
  });
  expect(balance(f, account)).toBe(6500n);
  f = run(f, {
    type: 'schedule',
    name: 'rent',
    account,
    category: 'rent',
    project: '',
    amount: '5',
    next: date,
  });
  const schedule = f.schedules![0]!.id;
  f = run(f, { type: 'draft-schedule', id: schedule, date });
  expect(f.records[0]?.state).toBe('PENDING');
  expect(balance(f, account)).toBe(6500n);
  expect(() =>
    run(f, { type: 'draft-schedule', id: schedule, date }),
  ).toThrow();
});
it('keeps suspense in the account and preserves closed snapshots after reopening', () => {
  let f = run(newFinance(), {
    type: 'account',
    kind: 'CASH',
    name: 'cash',
    date,
    amount: '0',
  });
  const account = f.accounts[0]!.id;
  const incoming = {
    type: 'receipt-cash',
    account,
    date,
    amount: '5',
    reference: 'U',
    key: 'unknown:42',
    note: 'test',
    suspense: true,
  } as const;
  f = run(f, incoming, 'OPERATIONS');
  expect(balance(f, account)).toBe(500n);
  expect(f.records).toHaveLength(0);
  expect(() => run(f, incoming, 'OPERATIONS')).toThrow();
  f = run(f, { type: 'review-period', month: '2026-12', note: 'review' });
  f = run(
    f,
    { type: 'close-period', month: '2026-12', note: 'close' },
    'ADMIN',
  );
  expect(() =>
    run(f, { ...incoming, reference: 'late' }, 'OPERATIONS'),
  ).toThrow();
  f = run(f, { type: 'reopen-period', month: '2026-12', note: 'reason' });
  expect(f.periods[0]?.history[1]?.snapshot?.[account]).toBe('5.00');
});
it('stores salted digests, rejects disabled accounts and verifies passwords', async () => {
  const base: LocalUser = {
    username: 'test',
    display: 'test',
    email: 'test@example.invalid',
    role: 'ADMIN',
    active: true,
    created: at,
    salt: '',
    digest: '',
    temporary: false,
  };
  const a = await changeSecret(base, 'synthetic-password');
  const b = await changeSecret(base, 'synthetic-password');
  expect(a.digest).not.toBe(b.digest);
  expect(JSON.stringify(a)).not.toContain('synthetic-password');
  expect((await localLogin([a], 'TEST', 'synthetic-password')).username).toBe(
    'test',
  );
  await expect(
    localLogin([{ ...a, active: false }], 'test', 'synthetic-password'),
  ).rejects.toThrow();
});
