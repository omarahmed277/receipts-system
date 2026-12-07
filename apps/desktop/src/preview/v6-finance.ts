import type { InstitutionRole } from './institution-model';
import { isDate } from './institution-model';

export interface FinancialAccount {
  id: string;
  name: string;
  kind: 'CASH' | 'BANK' | 'WALLET';
  opening: string;
  date: string;
  archived?: boolean;
}
export interface Movement {
  id: string;
  date: string;
  amount: string;
  from?: string;
  to?: string;
  kind:
    | 'TRANSFER'
    | 'INCOME'
    | 'EXPENSE'
    | 'RECEIPT'
    | 'SUSPENSE'
    | 'POSITION'
    | 'ADVANCE';
  reference: string;
  note: string;
  actor: string;
}
export interface FinancialRecord {
  evidence?: { name: string; bytes: string };
  id: string;
  kind: 'INCOME' | 'EXPENSE';
  date: string;
  amount: string;
  account: string;
  category: string;
  project: string;
  note: string;
  reference: string;
  state: 'PENDING' | 'APPROVED' | 'REJECTED' | 'POSTED';
  actor: string;
}
export interface Period {
  month: string;
  state: 'UNDER_REVIEW' | 'CLOSED' | 'REOPENED';
  history: {
    action: string;
    actor: string;
    at: string;
    reason: string;
    snapshot?: Record<string, string>;
  }[];
}
export interface Finance {
  advances?: {
    id: string;
    party: string;
    date: string;
    purpose: string;
    amount: string;
    returned: string;
    claims: {
      id: string;
      date: string;
      reference: string;
      description: string;
      amount: string;
      approved: boolean;
    }[];
  }[];
  schedules?: {
    id: string;
    name: string;
    account: string;
    category: string;
    project: string;
    amount: string;
    next: string;
  }[];
  positions?: {
    id: string;
    kind: 'RECEIVABLE' | 'PAYABLE';
    party: string;
    amount: string;
    date: string;
    note: string;
    settled: string;
  }[];
  projects?: { id: string; name: string; description: string; date: string }[];
  budgets?: {
    id: string;
    project: string;
    period: string;
    limit: string;
    actor: string;
    at: string;
  }[];
  assets?: {
    id: string;
    reference: string;
    name: string;
    date: string;
    cost: string;
    residual: string;
    years: number;
    location: string;
  }[];
  accounts: FinancialAccount[];
  movements: Movement[];
  records: FinancialRecord[];
  counts: {
    id: string;
    account: string;
    date: string;
    counted: string;
    recorded: string;
    note: string;
    actor: string;
  }[];
  periods: Period[];
  audit: {
    action: string;
    actor: string;
    reference: string;
    at: string;
    detail: string;
  }[];
  receiptReceipts?: {
    key: string;
    reference: string;
    amount: string;
    suspense: boolean;
  }[];
  unspecifiedApprovals?: Record<string, string>;
}
export const newFinance = (): Finance => ({
  accounts: [],
  movements: [],
  records: [],
  counts: [],
  periods: [],
  audit: [],
});
export const cents = (value: string) => {
  if (!/^\d{1,18}(\.\d{1,2})?$/.test(value))
    throw new Error('استخدم مبلغاً صالحاً بمنزلتين عشريتين كحد أقصى.');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
};
export function money(value: bigint) {
  const absolute = value < 0n ? -value : value;
  return (
    (value < 0n ? '-' : '') +
    absolute / 100n +
    '.' +
    String(absolute % 100n).padStart(2, '0')
  );
}
export function balance(
  finance: Finance,
  account: string,
  through = '9999-12-31',
) {
  const registered = finance.accounts.find((a) => a.id === account);
  return finance.movements.reduce(
    (total, m) =>
      m.date > through
        ? total
        : total +
          (m.to === account ? cents(m.amount) : 0n) -
          (m.from === account ? cents(m.amount) : 0n),
    registered && registered.date <= through ? cents(registered.opening) : 0n,
  );
}
type Command =
  | {
      type: 'issue-advance';
      party: string;
      account: string;
      amount: string;
      reference: string;
      date: string;
      note: string;
    }
  | {
      type: 'return-advance';
      id: string;
      account: string;
      amount: string;
      reference: string;
      date: string;
      note: string;
    }
  | {
      type: 'claim-advance';
      id: string;
      amount: string;
      reference: string;
      date: string;
      note: string;
    }
  | {
      type: 'approve-advance';
      id: string;
      claim: string;
      date: string;
      note: string;
    }
  | { type: 'archive-account'; id: string; note: string }
  | {
      type: 'schedule';
      name: string;
      account: string;
      category: string;
      project: string;
      amount: string;
      next: string;
    }
  | { type: 'draft-schedule'; id: string; date: string }
  | {
      type: 'position';
      kind: 'RECEIVABLE' | 'PAYABLE';
      party: string;
      amount: string;
      date: string;
      note: string;
    }
  | {
      type: 'settle-position';
      id: string;
      account: string;
      amount: string;
      date: string;
      reference: string;
      note: string;
    }
  | { type: 'project'; name: string; description: string; date: string }
  | { type: 'budget'; project: string; period: string; amount: string }
  | {
      type: 'asset';
      reference: string;
      name: string;
      date: string;
      amount: string;
      residual: string;
      years: number;
      location: string;
    }
  | {
      type: 'account';
      name: string;
      kind: FinancialAccount['kind'];
      amount: string;
      date: string;
    }
  | {
      type: 'transfer';
      from: string;
      to: string;
      amount: string;
      date: string;
      reference: string;
      note: string;
    }
  | {
      type: 'record';
      kind: FinancialRecord['kind'];
      account: string;
      amount: string;
      date: string;
      reference: string;
      note: string;
      category: string;
      project: string;
      evidence?: NonNullable<FinancialRecord['evidence']>;
    }
  | {
      type: 'approve' | 'reject' | 'post';
      id: string;
      date: string;
      note: string;
    }
  | {
      type: 'count';
      account: string;
      amount: string;
      date: string;
      note: string;
    }
  | {
      type: 'receipt-cash';
      account: string;
      amount: string;
      date: string;
      note: string;
      reference: string;
      key: string;
      suspense: boolean;
    }
  | { type: 'approve-unspecified'; key: string; note: string }
  | {
      type: 'review-period' | 'close-period' | 'reopen-period';
      month: string;
      note: string;
    };
export type FinancialCommand = Command;

export function applyFinancial(
  finance: Finance,
  role: InstitutionRole,
  actor: string,
  command: Command,
  at: string,
): Finance {
  if (role === 'OPERATIONS' && command.type !== 'receipt-cash')
    throw new Error('هذه العملية متاحة للإدارة المالية فقط.');
  if (
    [
      'approve',
      'reject',
      'close-period',
      'approve-unspecified',
      'approve-advance',
    ].includes(command.type) &&
    role !== 'ADMIN'
  )
    throw new Error('الاعتماد النهائي متاح لمدير المؤسسة فقط.');
  if (command.type === 'review-period' && role !== 'ACCOUNTANT')
    throw new Error('المراجعة من اختصاص المحاسب.');
  const next = structuredClone(finance);
  const id = crypto.randomUUID();
  const requireText = (value: string) => {
    if (!value.trim()) throw new Error('أكمل البيانات المطلوبة.');
  };
  const validateDate = (date: string) => {
    if (!isDate(date)) throw new Error('تاريخ غير صالح.');
    const period = next.periods.find((p) => p.month === date.slice(0, 7));
    if (period?.state === 'CLOSED') throw new Error('الفترة المحاسبية مقفلة.');
    if (period?.state === 'UNDER_REVIEW') {
      period.state = 'REOPENED';
      period.history.push({
        action: 'invalidate-review',
        actor,
        at,
        reason: 'تغيير مالي بعد المراجعة',
      });
    }
  };
  const account = (value: string, date: string) => {
    if (
      !next.accounts.some(
        (a) => a.id === value && !a.archived && a.date <= date,
      )
    )
      throw new Error('اختر حساباً مفتوحاً في هذا التاريخ.');
  };
  const unique = (reference: string) => {
    requireText(reference);
    if (
      next.movements.some((m) => m.reference === reference) ||
      next.records.some((r) => r.reference === reference)
    )
      throw new Error('المرجع مستخدم بالفعل.');
  };
  function movement(value: Movement) {
    if (value.from) {
      const dates = [
        value.date,
        ...next.movements
          .filter(
            (m) =>
              m.date >= value.date &&
              (m.from === value.from || m.to === value.from),
          )
          .map((m) => m.date),
      ];
      if (
        dates.some(
          (date) => balance(next, value.from!, date) < cents(value.amount),
        )
      )
        throw new Error('الرصيد غير كافٍ.');
    }
    next.movements.push(value);
  }
  let ref: string = id;
  if ('date' in command) validateDate(command.date);
  if (
    'amount' in command &&
    ['transfer', 'record'].includes(command.type) &&
    cents(command.amount) === 0n
  )
    throw new Error('يجب أن يكون المبلغ أكبر من صفر.');
  switch (command.type) {
    case 'issue-advance':
      requireText(command.party);
      requireText(command.note);
      account(command.account, command.date);
      unique(command.reference);
      if (cents(command.amount) === 0n) throw new Error('أدخل مبلغاً موجباً.');
      movement({
        id,
        date: command.date,
        amount: command.amount,
        from: command.account,
        kind: 'ADVANCE',
        reference: command.reference,
        note: command.note,
        actor,
      });
      (next.advances ??= []).push({
        id,
        party: command.party,
        date: command.date,
        purpose: command.note,
        amount: command.amount,
        returned: '0',
        claims: [],
      });
      break;
    case 'return-advance':
    case 'claim-advance':
    case 'approve-advance': {
      const item = next.advances?.find((a) => a.id === command.id);
      if (!item || command.date < item.date)
        throw new Error('راجع العهدة وتاريخها.');
      requireText(command.note);
      if (command.type === 'approve-advance') {
        const claim = item.claims.find(
          (c) => c.id === command.claim && !c.approved,
        );
        if (!claim || command.date < claim.date)
          throw new Error('المستند غير متاح للاعتماد.');
        claim.approved = true;
      } else {
        const amount = cents(command.amount);
        const remaining =
          cents(item.amount) -
          cents(item.returned) -
          item.claims.reduce((total, c) => total + cents(c.amount), 0n);
        if (amount === 0n || amount > remaining)
          throw new Error('المبلغ يتجاوز المتاح في العهدة أو يساوي صفراً.');
        unique(command.reference);
        if (
          next.advances?.some((a) =>
            a.claims.some((c) => c.reference === command.reference),
          )
        )
          throw new Error('مرجع المستند مستخدم.');
        if (command.type === 'return-advance') {
          account(command.account, command.date);
          movement({
            id,
            date: command.date,
            amount: command.amount,
            to: command.account,
            kind: 'ADVANCE',
            reference: command.reference,
            note: command.note,
            actor,
          });
          item.returned = money(cents(item.returned) + amount);
        } else
          item.claims.push({
            id,
            date: command.date,
            reference: command.reference,
            description: command.note,
            amount: command.amount,
            approved: false,
          });
      }
      ref = item.id;
      break;
    }
    case 'archive-account': {
      requireText(command.note);
      const item = next.accounts.find(
        (a) => a.id === command.id && !a.archived,
      );
      if (!item || balance(next, item.id) !== 0n)
        throw new Error('يمكن أرشفة حساب مفتوح برصيد صفر فقط.');
      if (
        next.records.some(
          (r) =>
            r.account === item.id && ['PENDING', 'APPROVED'].includes(r.state),
        ) ||
        next.schedules?.some((s) => s.account === item.id)
      )
        throw new Error('توجد عمليات معلقة مرتبطة بالحساب.');
      item.archived = true;
      ref = item.id;
      break;
    }
    case 'position':
      requireText(command.party);
      requireText(command.note);
      if (cents(command.amount) === 0n)
        throw new Error('المبلغ يجب أن يكون أكبر من صفر.');
      (next.positions ??= []).push({
        id,
        kind: command.kind,
        party: command.party,
        amount: command.amount,
        date: command.date,
        note: command.note,
        settled: '0',
      });
      break;
    case 'settle-position': {
      const position = next.positions?.find((p) => p.id === command.id);
      if (!position || command.date < position.date)
        throw new Error('راجع المستحق وتاريخه.');
      account(command.account, command.date);
      unique(command.reference);
      requireText(command.note);
      const amount = cents(command.amount);
      const settled = cents(position.settled) + amount;
      if (amount === 0n || settled > cents(position.amount))
        throw new Error('المبلغ يتجاوز الرصيد المستحق أو يساوي صفر.');
      movement({
        id,
        date: command.date,
        amount: command.amount,
        kind: 'POSITION',
        actor,
        reference: command.reference,
        note: position.party + ' · ' + command.note,
        ...(position.kind === 'RECEIVABLE'
          ? { to: command.account }
          : { from: command.account }),
      });
      position.settled = money(settled);
      ref = position.id;
      break;
    }
    case 'schedule':
      requireText(command.name);
      requireText(command.category);
      if (!isDate(command.next) || cents(command.amount) === 0n)
        throw new Error('راجع تاريخ ومبلغ الجدول.');
      account(command.account, command.next);
      if (
        command.project &&
        !next.projects?.some((p) => p.id === command.project)
      )
        throw new Error('المشروع غير موجود.');
      (next.schedules ??= []).push({
        id,
        name: command.name,
        account: command.account,
        category: command.category,
        project: command.project,
        amount: command.amount,
        next: command.next,
      });
      break;
    case 'draft-schedule': {
      const schedule = next.schedules?.find((s) => s.id === command.id);
      if (!schedule || command.date !== schedule.next)
        throw new Error('تاريخ الجدول غير مطابق.');
      account(schedule.account, command.date);
      const reference = 'schedule:' + schedule.id + ':' + schedule.next;
      unique(reference);
      next.records.push({
        id,
        kind: 'EXPENSE',
        account: schedule.account,
        date: schedule.next,
        amount: schedule.amount,
        category: schedule.category,
        project: schedule.project,
        note: schedule.name,
        reference,
        actor,
        state: 'PENDING',
      });
      const date = new Date(schedule.next + 'T00:00:00Z');
      const day = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
      const last = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ).getUTCDate();
      date.setUTCDate(Math.min(day, last));
      schedule.next = date.toISOString().slice(0, 10);
      ref = reference;
      break;
    }
    case 'project':
      requireText(command.name);
      if (next.projects?.some((p) => p.name === command.name))
        throw new Error('اسم المشروع مستخدم.');
      (next.projects ??= []).push({
        id,
        name: command.name,
        description: command.description,
        date: command.date,
      });
      break;
    case 'budget':
      if (!/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(command.period))
        throw new Error('استخدم سنة أو فترة شهرية صالحة.');
      if (
        command.project &&
        !next.projects?.some((p) => p.id === command.project)
      )
        throw new Error('المشروع غير موجود.');
      (next.budgets ??= []).push({
        id,
        project: command.project,
        period: command.period,
        limit: money(cents(command.amount)),
        actor,
        at,
      });
      break;
    case 'asset':
      requireText(command.name);
      requireText(command.reference);
      if (next.assets?.some((a) => a.reference === command.reference))
        throw new Error('مرجع الأصل مستخدم.');
      if (
        !Number.isSafeInteger(command.years) ||
        command.years < 1 ||
        command.years > 100 ||
        cents(command.residual) > cents(command.amount)
      )
        throw new Error('راجع العمر الإنتاجي والقيمة المتبقية.');
      (next.assets ??= []).push({
        id,
        reference: command.reference,
        name: command.name,
        date: command.date,
        cost: money(cents(command.amount)),
        residual: money(cents(command.residual)),
        years: command.years,
        location: command.location,
      });
      break;
    case 'account':
      requireText(command.name);
      if (!['CASH', 'BANK', 'WALLET'].includes(command.kind))
        throw new Error('نوع الحساب غير صالح.');
      next.accounts.push({
        id,
        name: command.name.trim(),
        kind: command.kind,
        opening: money(cents(command.amount)),
        date: command.date,
      });
      break;
    case 'transfer':
      unique(command.reference);
      account(command.from, command.date);
      account(command.to, command.date);
      if (command.from === command.to) throw new Error('اختر حسابين مختلفين.');
      movement({ ...command, id, kind: 'TRANSFER', actor });
      ref = command.reference;
      break;
    case 'record':
      if (
        command.evidence &&
        (!/\.(pdf|png|jpe?g)$/i.test(command.evidence.name) ||
          command.evidence.bytes.length > 8 * 1024 * 1024)
      )
        throw new Error('المرفق غير صالح.');
      if (
        command.project &&
        !next.projects?.some((p) => p.id === command.project)
      )
        throw new Error('اختر مشروعاً مسجلاً.');
      unique(command.reference);
      account(command.account, command.date);
      requireText(command.category);
      requireText(command.note);
      next.records.push({ ...command, id, actor, state: 'PENDING' });
      ref = command.reference;
      break;
    case 'approve':
    case 'reject':
    case 'post': {
      const record = next.records.find((r) => r.id === command.id);
      if (
        !record ||
        record.state !== (command.type === 'post' ? 'APPROVED' : 'PENDING')
      )
        throw new Error('حالة السجل لا تسمح بهذه العملية.');
      if (command.type === 'post') {
        if (command.date < record.date)
          throw new Error('تاريخ الدفع أو القبض يسبق التسجيل.');
        account(record.account, command.date);
        movement({
          id,
          date: command.date,
          amount: record.amount,
          kind: record.kind,
          reference: record.reference,
          note: record.note,
          actor,
          ...(record.kind === 'INCOME'
            ? { to: record.account }
            : { from: record.account }),
        });
      }
      if (command.type === 'reject') requireText(command.note);
      record.state =
        command.type === 'approve'
          ? 'APPROVED'
          : command.type === 'reject'
            ? 'REJECTED'
            : 'POSTED';
      ref = record.reference;
      break;
    }
    case 'count':
      account(command.account, command.date);
      requireText(command.note);
      next.counts.push({
        ...command,
        id,
        recorded: money(balance(next, command.account, command.date)),
        counted: money(cents(command.amount)),
        actor,
      });
      break;
    case 'receipt-cash':
      unique(command.reference);
      account(command.account, command.date);
      requireText(command.key);
      requireText(command.note);
      if (cents(command.amount) === 0n)
        throw new Error('المبلغ يجب أن يكون أكبر من صفر.');
      movement({
        id,
        date: command.date,
        amount: command.amount,
        to: command.account,
        kind: command.suspense ? 'SUSPENSE' : 'RECEIPT',
        actor,
        reference: command.reference,
        note: command.note,
      });
      (next.receiptReceipts ??= []).push({
        key: command.key,
        reference: command.reference,
        amount: command.amount,
        suspense: command.suspense,
      });
      ref = command.key;
      break;
    case 'approve-unspecified':
      requireText(command.note);
      if (next.unspecifiedApprovals?.[command.key])
        throw new Error('تم الاعتماد سابقاً.');
      (next.unspecifiedApprovals ??= {})[command.key] = command.note;
      ref = command.key;
      break;
    default: {
      requireText(command.note);
      if (!isDate(command.month + '-01')) throw new Error('الفترة غير صالحة.');
      let period = next.periods.find((p) => p.month === command.month);
      if (command.type === 'review-period' && !period) {
        period = { month: command.month, state: 'REOPENED', history: [] };
        next.periods.push(period);
      }
      if (
        !period ||
        (command.type === 'review-period' && period.state === 'CLOSED') ||
        (command.type === 'close-period' && period.state !== 'UNDER_REVIEW') ||
        (command.type === 'reopen-period' && period.state !== 'CLOSED')
      )
        throw new Error('حالة الفترة لا تسمح بهذه العملية.');
      period.state =
        command.type === 'review-period'
          ? 'UNDER_REVIEW'
          : command.type === 'close-period'
            ? 'CLOSED'
            : 'REOPENED';
      period.history.push({
        action: command.type,
        actor,
        at,
        reason: command.note,
        ...(command.type === 'close-period'
          ? {
              snapshot: Object.fromEntries(
                next.accounts.map((a) => [
                  a.id,
                  money(balance(next, a.id, command.month + '-31')),
                ]),
              ),
            }
          : {}),
      });
      ref = command.month;
    }
  }
  next.audit.push({
    action: command.type,
    actor,
    reference: ref,
    at,
    detail: 'note' in command ? command.note : '',
  });
  return next;
}
