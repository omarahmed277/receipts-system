import { roundCommissionEGP } from '@receipts/financial-engine';
import type { IncomingReceiptUpdate } from '../../../../packages/shared-types/src/receipt-update';
import { currentReports, type Model, type SourceRow } from './model';
import { decimal, receiptDate, registerRows, subtract, sum } from './register';

export type InstitutionRole = 'ADMIN' | 'ACCOUNTANT' | 'OPERATIONS';
export interface AcceptedUpdate {
  payload: IncomingReceiptUpdate;
  official: boolean;
  commission: string | null;
  net: string | null;
  gross: string | null;
  source: SourceRow;
}
interface MonthlyCash {
  id: string;
  amount: string;
  date: string;
  note: string;
}
interface MonthlyReview {
  at: string;
  note: string;
  snapshot: string;
}
interface MonthRecord {
  cash: MonthlyCash[];
  reviews: MonthlyReview[];
  closed?: string;
}
export interface V5Ledger {
  updates: AcceptedUpdate[];
  months: Record<string, MonthRecord>;
}

export const isDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
export const isOpen = (outcome: string) =>
  ['PENDING', 'DEFERRED', 'UNCOLLECTED'].includes(outcome);
export const localToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export function monthState(model: Model, month: string): MonthRecord {
  return model.institutionV5?.months[month] ?? { cash: [], reviews: [] };
}
const ensureLedger = (model: Model) =>
  (model.institutionV5 ??= { updates: [], months: {} });
const ensureMonth = (model: Model, month: string) =>
  (ensureLedger(model).months[month] ??= { cash: [], reviews: [] });
export function assertMutable(model: Model, month: string) {
  if (monthState(model, month).closed)
    throw new Error('هذا الشهر مقفل. يلزم اعتماد سياسة التصحيح قبل التعديل.');
}

export function applyIncoming(
  model: Model,
  payload: IncomingReceiptUpdate,
  source: SourceRow,
) {
  const previous = model.institutionV5?.updates.find(
    (item) => item.payload.operationId === payload.operationId,
  );
  if (previous) {
    if (JSON.stringify(previous.payload) !== JSON.stringify(payload))
      throw new Error('معرّف العملية مستخدم لنتيجة مختلفة.');
    return false;
  }
  if (
    !payload.operationId.trim() ||
    !payload.actorId.trim() ||
    !payload.receiptNumber.trim() ||
    payload.receiptNumber !== payload.receiptNumber.trim() ||
    !isDate(payload.collectionDate) ||
    !isDate(payload.submittedAt.slice(0, 10)) ||
    !Number.isFinite(Date.parse(payload.submittedAt)) ||
    payload.collectionDate > payload.submittedAt.slice(0, 10) ||
    !Number.isSafeInteger(payload.receiptRevision) ||
    payload.receiptRevision < 0 ||
    ![
      'PENDING',
      'COLLECTED',
      'CANCELLED',
      'DEFERRED',
      'RETURNED',
      'UNCOLLECTED',
    ].includes(payload.outcome) ||
    (['CANCELLED', 'RETURNED'].includes(payload.outcome) &&
      !payload.reason.trim())
  )
    throw new Error(
      'تحقق من رقم الإيصال والتواريخ ومقدم النتيجة وسبب الإلغاء أو الارتجاع.',
    );
  const receipt = model.receipts.find(
    (r) => r.number === payload.receiptNumber,
  );
  const history = model.institutionV5?.updates.filter(
    (r) =>
      r.payload.receiptNumber === payload.receiptNumber &&
      r.official === !!receipt,
  );
  if ((history?.length ?? 0) !== payload.receiptRevision)
    throw new Error('نسخة الإيصال تغيرت. راجع سجله قبل إدخال نتيجة أخرى.');
  const month = receipt
    ? receiptDate(model, receipt).slice(0, 7)
    : payload.submittedAt.slice(0, 7);
  if (!model.v6Users) assertMutable(model, month);
  if (
    receipt &&
    (model.v6Finance?.unspecifiedApprovals?.['receipt:' + receipt.number] ||
      model.reports.some(
        (report) =>
          report.status === 'APPROVED' &&
          report.lines.some((line) => line.number === receipt.number),
      ))
  )
    throw new Error(
      'للإيصال تاريخ مالي معتمد. التعديل معلق لحين اعتماد سياسة التصحيح.',
    );
  let gross: null | string = null,
    net: null | string = null,
    commission: null | string = null;
  if (payload.outcome === 'COLLECTED') {
    const cash = payload.cash;
    if (
      !cash ||
      !['GROSS', 'NET'].includes(cash.basis) ||
      !decimal.test(cash.amount) ||
      payload.commission === null ||
      !decimal.test(payload.commission)
    )
      throw new Error('حدد نوع المبلغ وقيمة النقد والعمولة لكل إيصال محصل.');
    const rounded = roundCommissionEGP(payload.commission);
    gross =
      cash.basis === 'GROSS' ? sum([cash.amount]) : sum([cash.amount, rounded]);
    if (gross === '0' || subtract(gross, rounded).startsWith('-'))
      throw new Error('الإجمالي المحصّل يجب أن يكون موجباً وألا يقل عن العمولة.');
    commission = rounded;
    net = subtract(gross, commission);
  } else if (payload.cash || payload.commission !== null) {
    throw new Error('النقد والعمولة متاحان فقط للنتيجة المحصلة.');
  }
  ensureLedger(model).updates.push({
    payload,
    official: !!receipt,
    commission,
    net,
    gross,
    source,
  });
  if (receipt) {
    if (receipt.result) (receipt.resultHistory ??= []).push(receipt.result);
    receipt.result = {
      id: payload.operationId,
      number: receipt.number,
      collector: '',
      actor: payload.actorId,
      commission,
      net,
      gross,
      outcome: payload.outcome,
      at: payload.submittedAt,
      source,
      notes: payload.notes,
    };
    receipt.outcome = payload.outcome;
    receipt.gross = gross;
    receipt.next = null;
    receipt.notes = [payload.reason, payload.notes].filter(Boolean).join(' · ');
    if (payload.outcome === 'CANCELLED') receipt.cancellation = payload.reason;
    else delete receipt.cancellation;
  } else {
    // Each revision supersedes the preceding unknown result for totals while retaining its evidence.
    const old = history?.at(-1);
    const stored = model.unidentified?.find(
      (r) => r.id === old?.payload.operationId,
    );
    if (stored) stored.resolution = 'استبدلت بنتيجة أحدث';
    (model.unidentified ??= []).push({
      id: payload.operationId,
      number: payload.receiptNumber,
      collector: '',
      actor: payload.actorId,
      commission,
      net,
      gross,
      outcome: payload.outcome,
      at: payload.submittedAt,
      source,
      notes: [payload.reason, payload.notes].filter(Boolean).join(' · '),
    });
  }
  return true;
}

export function monthSummary(model: Model, month: string) {
  const rows = registerRows(model).filter((row) => row.month === month);
  const unknown = (model.unidentified ?? []).filter(
    (r) => !r.resolution && r.at.startsWith(month),
  );
  const unspecified = rows.filter((r) => r.receipt.expected === null);
  const primary = rows.filter(
    (r) => r.receipt.expected !== null && r.receipt.outcome === 'COLLECTED',
  );
  const state = monthState(model, month);
  const originalMonths = new Map(
    model.receipts.map((r) => [r.number, receiptDate(model, r).slice(0, 7)]),
  );
  const legacyIds = new Set(
    currentReports(model)
      .filter(
        (r) =>
          r.lines
            .map((line) => originalMonths.get(line.number) ?? '')
            .filter(Boolean)
            .sort()[0] === month,
      )
      .map((r) => r.id),
  );
  const legacyCash = model.payments.filter((p) => legacyIds.has(p.report));
  const actual = sum([
    ...state.cash.map((r) => r.amount),
    ...legacyCash.map((r) => r.amount),
  ]);
  const net = sum(primary.map((r) => r.net));
  const matched = primary.filter((r) => r.status === 'MATCHED');
  const differences = primary.filter(
    (r) => r.status === 'SHORTAGE' || r.status === 'EXCESS',
  );
  const open = rows.filter((r) => isOpen(r.receipt.outcome));
  const outstanding = subtract(net, actual);
  const missingReturns = rows.filter(
    (r) =>
      ['CANCELLED', 'RETURNED'].includes(r.receipt.outcome) &&
      !r.receipt.received,
  );
  const snapshot = JSON.stringify([
    rows.map((r) => [
      r.receipt.number,
      r.receipt.outcome,
      r.receipt.result?.id,
      r.receipt.received,
      r.receipt.institutionDate,
      r.gross,
      r.authorized,
      r.net,
    ]),
    unknown.map((r) => r.id),
    state.cash,
    legacyCash,
  ]);
  const reviewed = state.reviews.at(-1)?.snapshot === snapshot;
  const blockers = [
    ...(!rows.length ? ['لا توجد إيصالات رسمية'] : []),
    ...(open.length
      ? ['سياسة الإقفال النهائي مع وجود إيصالات مفتوحة بانتظار قرار المؤسسة']
      : []),
    ...(differences.length ? ['توجد فروق مطابقة بلا سياسة تصحيح معتمدة'] : []),
    ...(primary.some((r) => r.gross === null)
      ? ['توجد إيصالات محصلة بلا بيانات مالية مكتملة']
      : []),
    ...(unknown.length || unspecified.length
      ? ['سياسة اعتماد الإيصالات غير المحددة معلقة']
      : []),
    ...(missingReturns.length
      ? ['توجد أصول ملغاة أو مرتجعة لم تستلمها المؤسسة']
      : []),
    ...(outstanding !== '0' || legacyCash.some((r) => !r.reviewed)
      ? ['الرصيد النقدي أو استلاماته التاريخية تحتاج إلى التسوية']
      : []),
    ...(!reviewed ? ['تلزم مراجعة المحاسب للبيانات الحالية'] : []),
  ];
  return {
    rows,
    unknown,
    unspecified,
    primary,
    state,
    actual,
    net,
    matched,
    differences,
    open,
    outstanding,
    missingReturns,
    reviewed,
    blockers,
    snapshot,
    gross: sum(primary.map((r) => r.gross)),
    commission: sum(primary.map((r) => r.authorized)),
  };
}
export function recordCash(
  model: Model,
  month: string,
  amount: string,
  date: string,
  note: string,
) {
  assertMutable(model, month);
  if (
    !decimal.test(amount) ||
    sum([amount]) === '0' ||
    !isDate(date) ||
    !note.trim()
  )
    throw new Error('أدخل مبلغاً وتاريخاً ومرجعاً صالحاً.');
  const outstanding = monthSummary(model, month).outstanding;
  if (
    outstanding.startsWith('-') ||
    subtract(outstanding, amount).startsWith('-')
  )
    throw new Error(
      'الاستلام يتجاوز الرصيد المعروف؛ سياسة الزيادة غير معتمدة.',
    );
  ensureMonth(model, month).cash.push({
    id: crypto.randomUUID(),
    amount,
    date,
    note: note.trim(),
  });
}
export function reviewMonth(
  model: Model,
  month: string,
  note: string,
  at: string,
) {
  assertMutable(model, month);
  const summary = monthSummary(model, month);
  if (!summary.rows.length || !note.trim())
    throw new Error('يلزم سجل رسمي وملاحظة لإتمام المراجعة.');
  ensureMonth(model, month).reviews.push({
    note: note.trim(),
    at,
    snapshot: summary.snapshot,
  });
}
export function closeMonth(model: Model, month: string, at: string) {
  assertMutable(model, month);
  const { blockers } = monthSummary(model, month);
  if (blockers.length) throw new Error(blockers.join(' · '));
  ensureMonth(model, month).closed = at;
}
