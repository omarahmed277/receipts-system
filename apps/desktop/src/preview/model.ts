import { extendDemo } from './demo';
import type { V5Ledger } from './institution-model';
import { sum as exactSum } from './register';
import {
  approvalBlockers,
  calculateReceipt,
  calculateReport,
  isSubmissionEligible,
  type CollectionOutcome,
} from '@receipts/financial-engine';

export type Role =
  | 'ADMIN'
  | 'RECEIVER'
  | 'ACCOUNTANT'
  | 'OPERATIONS'
  | 'SUPERVISOR'
  | 'COLLECTOR';
export const roleNames: Record<Role, string> = {
  ADMIN: 'مدير المؤسسة',
  SUPERVISOR: 'مشرف التحصيل',
  COLLECTOR: 'محصّل',
  RECEIVER: 'موظف الاستلام',
  ACCOUNTANT: 'المحاسب',
  OPERATIONS: 'موظف العمليات',
};
export const outcomes: Record<CollectionOutcome, string> = {
  PENDING: 'قيد التسليم',
  COLLECTED: 'محصل',
  UNCOLLECTED: 'غير محصل',
  DEFERRED: 'مؤجل',
  CANCELLED: 'ملغي',
  RETURNED: 'مرتجع',
};
export interface Batch {
  id: string;
  name: string;
  start: string;
  deadline: string;
}
export interface Receipt {
  number: string;
  batch: string;
  expected: string | null;
  official?: OfficialFields;
  result?: ReportedResult;
  resultHistory?: ReportedResult[];
  institutionDate?: string;
  cancellation?: string;
  notes?: string;
  gross: string | null;
  outcome: CollectionOutcome;
  holder: string;
  holderId?: string;
  received: boolean;
  next: string | null;
}
export interface SourceRow {
  file: string;
  sheet: string;
  row: number;
  cells: string[];
}
export interface OfficialFields {
  original?: string[];
  donor: string;
  address: string;
  delivery: string;
  source?: SourceRow;
}
export interface ReportedResult {
  id: string;
  number: string;
  collector: string;
  actor: string;
  commission: string | null;
  net: string | null;
  gross: string | null;
  outcome: CollectionOutcome;
  at: string;
  source: SourceRow;
  notes: string;
  resolution?: string;
}
export interface Line {
  number: string;
  outcome: CollectionOutcome;
  gross: string;
  calculated: string;
  rounded: string;
  authorized: string;
  reason?: string;
}
export interface Report {
  id: string;
  batch: string;
  revision: number;
  lines: Line[];
  status: 'SUBMITTED' | 'APPROVED' | 'REOPENED';
  review: string | null;
  correctionNote?: string;
}
export interface Payment {
  id: string;
  report: string;
  payer: string;
  date: string;
  amount: string;
  reviewed: boolean;
}
export interface Entry {
  action: string;
  reference: string;
  role: Role;
  at: string;
}
export interface Person {
  id: string;
  name: string;
  role: 'COLLECTOR' | 'SUPERVISOR';
  supervisor: string;
}
export interface Rule {
  id: string;
  collector: string;
  receipt: string;
  method: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'MANUAL_AMOUNT';
  basis: 'GROSS' | 'OFFICIAL_EXPECTED';
  value: string;
}
export interface Model {
  v6Finance?: import('./v6-finance').Finance;
  v6Users?: import('./v6-auth').LocalUser[];
  v6Read?: Record<string, string[]>;
  institutionV5?: V5Ledger;
  sources?: Record<string, { name: string; bytes: string }>;
  unidentified?: ReportedResult[];
  receiptReviews?: Record<
    string,
    { note: string; at: string; actor: string }[]
  >;
  people: Person[];
  rules: Rule[];
  accounts: { id: string; name: string; role: Role; enabled: boolean }[];
  archived: string[];
  notifications: { id: string; text: string; read: boolean }[];
  batches: Batch[];
  receipts: Receipt[];
  reports: Report[];
  payments: Payment[];
  history: Entry[];
  institution: string;
}

export function fixtures(today: string): Model {
  const shift = (days: number) => {
    const date = new Date(today + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  return extendDemo(
    {
      people: [],
      rules: [],
      accounts: [],
      archived: [],
      notifications: [],
      institution: 'مؤسسة الإيصالات',
      batches: [
        {
          id: 'B-241',
          name: 'دفعة وسط البلد',
          start: shift(-8),
          deadline: shift(5),
        },
        {
          id: 'B-242',
          name: 'دفعة شرق القاهرة',
          start: shift(-14),
          deadline: shift(-1),
        },
      ],
      receipts: [
        {
          number: '000145',
          batch: 'B-241',
          expected: '1500',
          gross: '1500',
          outcome: 'COLLECTED',
          holder: 'محصّل تجريبي ١',
          received: false,
          next: null,
        },
        {
          number: '000146',
          batch: 'B-241',
          expected: '300',
          gross: null,
          outcome: 'RETURNED',
          holder: 'محصّل تجريبي ١',
          received: false,
          next: null,
        },
        {
          number: '000147',
          batch: 'B-241',
          expected: '800',
          gross: null,
          outcome: 'DEFERRED',
          holder: 'محصّل تجريبي ٢',
          received: false,
          next: shift(2),
        },
        {
          number: '000148',
          batch: 'B-242',
          expected: '2200',
          gross: '2200',
          outcome: 'COLLECTED',
          holder: 'مشرف تجريبي',
          received: false,
          next: null,
        },
        {
          number: '000149',
          batch: 'B-242',
          expected: '400',
          gross: null,
          outcome: 'UNCOLLECTED',
          holder: 'مشرف تجريبي',
          received: false,
          next: null,
        },
        {
          number: '000150',
          batch: 'B-242',
          expected: '250',
          gross: null,
          outcome: 'PENDING',
          holder: '',
          received: false,
          next: null,
        },
      ],
      reports: [
        {
          id: 'R-031',
          batch: 'B-241',
          revision: 1,
          status: 'SUBMITTED',
          review: null,
          lines: [
            {
              number: '000145',
              outcome: 'COLLECTED',
              gross: '1500',
              calculated: '75',
              rounded: '75',
              authorized: '75',
            },
            {
              number: '000146',
              outcome: 'RETURNED',
              gross: '0',
              calculated: '0',
              rounded: '0',
              authorized: '0',
            },
          ],
        },
      ],
      payments: [
        {
          id: 'P-001',
          report: 'R-031',
          payer: 'محصّل تجريبي ١',
          date: shift(-1),
          amount: '900',
          reviewed: true,
        },
      ],
      history: [],
    },
    shift,
  );
}

export function currentReports(model: Model) {
  const latest = new Map<string, Report>();
  for (const report of model.reports)
    if ((latest.get(report.id)?.revision ?? 0) < report.revision)
      latest.set(report.id, report);
  return [...latest.values()];
}

export function receiptFinance(model: Model, r: Receipt) {
  const matching = model.rules
    .filter((c) => c.collector === (r.result?.collector ?? r.holderId))
    .reverse();
  const config =
    matching.find((c) => c.receipt === r.number) ??
    matching.find((c) => !c.receipt);
  if (
    (r.result?.collector ?? r.holderId) &&
    r.outcome === 'COLLECTED' &&
    !config
  )
    throw new Error('اضبط عمولة لهذا المحصّل قبل إرسال الإيصال.');
  const base = config
    ? ({
        version: config.id,
        method: config.method,
        value: config.value,
        basis: config.basis,
      } as const)
    : ({
        version: 'synthetic-5-percent',
        method: 'PERCENTAGE',
        basis: 'GROSS',
        value: '5',
      } as const);
  const rule =
    base.method === 'PERCENTAGE'
      ? { ...base, method: 'PERCENTAGE' as const }
      : { ...base, method: base.method };
  return calculateReceipt({
    outcome: r.outcome,
    gross: r.gross,
    expected: r.expected,
    rule,
  });
}

export function evidence(model: Model, report: Report) {
  const payments = model.payments.filter((item) => item.report === report.id);
  const finance = calculateReport(report.lines, payments);
  const returns = report.lines.filter(
    (line) => line.outcome === 'CANCELLED' || line.outcome === 'RETURNED',
  );
  const missing = returns.filter(
    (line) =>
      !model.receipts.find((row) => row.number === line.number)?.received,
  );
  const fingerprint = JSON.stringify([
    report.revision,
    report.correctionNote,
    report.lines,
    payments,
    missing.map((line) => line.number),
  ]);
  return {
    finance,
    payments,
    fingerprint,
    blockers: approvalBlockers({
      revision: fingerprint,
      reviewedRevision: report.review,
      reviewedSettlementCount: payments.filter((p) => p.reviewed).length,
      settlementCount: payments.length,
      outstanding: finance.outstanding,
      missingPhysicalReturns: missing.length,
      blockingDiscrepancies: report.lines.filter((line) => {
        const receipt = model.receipts.find(
          (row) => row.number === line.number,
        );
        if (
          !receipt ||
          receipt.batch !== report.batch ||
          receipt.expected === null
        )
          return true;
        if (line.outcome !== 'COLLECTED')
          return line.gross !== '0' || line.authorized !== '0';
        return (
          calculateReport([{ gross: receipt.expected, authorized: '0' }], [])
            .gross !==
            (receipt.result?.net != null
              ? exactSum([line.authorized, receipt.result.net])
              : line.gross) ||
          (receipt.result?.net != null &&
            exactSum([line.authorized, receipt.result.net]) !== line.gross)
        );
      }).length,
    }),
  };
}

export type Action =
  | { type: 'batch'; name: string; start: string; deadline: string }
  | {
      type: 'receipt';
      batch: string;
      number: string;
      expected: string | null;
      official?: OfficialFields;
    }
  | { type: 'source'; id: string; name: string; bytes: string }
  | { type: 'unknown-result'; result: ReportedResult }
  | { type: 'receipt-review'; key: string; note: string }
  | { type: 'resolve-result'; id: string; note: string }
  | { type: 'batch-edit'; id: string; name: string }
  | { type: 'assign'; number: string; holder: string; person?: string }
  | {
      type: 'outcome';
      gross: string | null;
      number: string;
      outcome: CollectionOutcome;
      next: string | null;
      result?: ReportedResult;
      cancellation?: string;
      notes?: string;
    }
  | { type: 'submit'; batch: string; numbers: string[] }
  | {
      type: 'receive';
      report: string;
      payer: string;
      date: string;
      amount: string;
    }
  | { type: 'custody'; number: string }
  | { type: 'review-payment'; id: string }
  | {
      type: 'commission';
      report: string;
      number: string;
      amount: string;
      reason: string;
    }
  | {
      type: 'review' | 'approve' | 'reopen' | 'resubmit';
      report: string;
      reason?: string;
    }
  | { type: 'correction-note'; report: string; note: string }
  | { type: 'settings'; institution: string };

const decimal = /^[0-9]{1,30}(\.[0-9]{1,20})?$/;
const nonzero = (value: string) => decimal.test(value) && /[1-9]/.test(value);
const validResult = (result: ReportedResult) =>
  [result.commission, result.net, result.gross].every(
    (value) => value === null || decimal.test(value),
  ) &&
  (result.outcome === 'COLLECTED'
    ? result.gross !== null && nonzero(result.gross)
    : [result.commission, result.net, result.gross].every(
        (value) => value === null || !nonzero(value),
      ));
const messages: Record<Action['type'], string> = {
  batch: 'إنشاء دفعة',
  'batch-edit': 'تعديل اسم الدفعة',
  receipt: 'تسجيل إيصال رسمي',
  source: 'حفظ المصنف الأصلي',
  'unknown-result': 'نتيجة برقم غير موجود',
  'receipt-review': 'مراجعة إيصال',
  'resolve-result': 'ربط نتيجة بإيصال رسمي',
  assign: 'إسناد إيصال',
  outcome: 'تسجيل نتيجة التحصيل',
  submit: 'إرسال تقرير جزئي',
  receive: 'تسجيل دفعة نقدية',
  custody: 'استلام أصل الإيصال',
  'review-payment': 'مراجعة دفعة نقدية',
  commission: 'تعديل العمولة',
  review: 'مراجعة التقرير',
  approve: 'اعتماد التقرير',
  reopen: 'إعادة فتح التقرير',
  resubmit: 'إعادة إرسال التصحيح',
  'correction-note': 'تسجيل ملاحظة التصحيح',
  settings: 'تحديث الإعدادات',
};
export const canOperate = (role: Role) =>
  role === 'OPERATIONS' || role === 'ADMIN';
export function apply(
  model: Model,
  role: Role,
  action: Action,
  at: string,
  actor = '',
): Model {
  function denied(): never {
    throw new Error('الدور التجريبي الحالي لا يملك صلاحية تنفيذ هذا الإجراء.');
  }
  const verify = (condition: unknown, message: string) => {
    if (!condition) throw new Error(message);
  };
  const current = currentReports(model);
  const claimed = new Set(current.flatMap((r) => r.lines.map((l) => l.number)));
  const next = structuredClone(model);
  let reference = '—';
  const report =
    'report' in action
      ? current.find((r) => r.id === action.report)
      : undefined;
  const editable = report && report.status === 'SUBMITTED';
  const target =
    'number' in action
      ? next.receipts.find((r) => r.number === action.number)
      : undefined;
  function replace(row: Report, replacement: Report) {
    next.reports = next.reports.map((item) =>
      item.id === row.id && item.revision === row.revision ? replacement : item,
    );
  }
  function scope(receipt: Receipt) {
    return (
      canOperate(role) ||
      (role === 'COLLECTOR' && !!actor && receipt.holderId === actor) ||
      (role === 'SUPERVISOR' &&
        !!actor &&
        (receipt.holderId === actor ||
          model.people.some(
            (p) => p.id === receipt.holderId && p.supervisor === actor,
          )))
    );
  }
  switch (action.type) {
    case 'source':
      if (!canOperate(role) && role !== 'COLLECTOR' && role !== 'SUPERVISOR')
        denied();
      next.sources = {
        ...next.sources,
        [action.id]: { name: action.name, bytes: action.bytes },
      };
      reference = action.id;
      break;
    case 'unknown-result':
      if (!canOperate(role) && role !== 'COLLECTOR' && role !== 'SUPERVISOR')
        denied();
      verify(validResult(action.result), 'المبالغ المبلّغ عنها غير صالحة.');
      verify(
        !target &&
          !model.receipts.some((r) => r.number === action.result.number) &&
          !model.unidentified?.some(
            (r) => !r.resolution && r.number === action.result.number,
          ),
        'توجد نتيجة سابقة لهذا الرقم أو يوجد إيصال رسمي.',
      );
      if (role === 'COLLECTOR' && action.result.collector !== actor) denied();
      if (
        role === 'SUPERVISOR' &&
        !model.people.some(
          (p) => p.id === action.result.collector && p.supervisor === actor,
        )
      )
        denied();
      reference = action.result.number;
      (next.unidentified ??= []).push(action.result);
      break;
    case 'receipt-review':
      if (role !== 'ACCOUNTANT') denied();
      verify(
        action.note.trim() &&
          (model.receipts.some((r) => 'receipt:' + r.number === action.key) ||
            model.unidentified?.some((r) => 'unknown:' + r.id === action.key)),
        'اختر إيصالاً وأدخل ملاحظة المراجعة.',
      );
      reference = action.key;
      ((next.receiptReviews ??= {})[action.key] ??= []).push({
        note: action.note.trim(),
        at,
        actor: actor || role,
      });
      break;
    case 'resolve-result': {
      if (role !== 'ACCOUNTANT') denied();
      const item = next.unidentified?.find(
        (r) => r.id === action.id && !r.resolution,
      );
      const official = next.receipts.find((r) => r.number === item?.number);
      verify(
        item &&
          official?.holderId &&
          official.holderId === item.collector &&
          !official.result &&
          !official.gross &&
          !claimed.has(official.number) &&
          !isSubmissionEligible(official.outcome) &&
          item.outcome === 'COLLECTED' &&
          !!item.gross &&
          nonzero(item.gross) &&
          action.note.trim(),
        'يتطلب الربط رقمًا وإسنادًا مطابقين وإيصالاً متاحًا ومبررًا. الربط متاح للنتائج المحصّلة فقط.',
      );
      if (!item || !official) break;
      official.result = { ...item };
      official.gross = item.gross;
      official.outcome = item.outcome;
      official.next = null;
      item.resolution = action.note.trim();
      ((next.receiptReviews ??= {})['unknown:' + item.id] ??= []).push({
        note: item.resolution,
        at,
        actor: actor || role,
      });
      reference = official.number;
      break;
    }
    case 'batch':
      if (!canOperate(role)) denied();
      verify(
        action.name.trim() && action.start && action.deadline >= action.start,
        'تحقق من اسم الدفعة وتواريخها.',
      );
      reference = 'B-' + (243 + model.batches.length - 2);
      next.batches.push({
        id: reference,
        name: action.name.trim(),
        start: action.start,
        deadline: action.deadline,
      });
      break;
    case 'batch-edit': {
      if (!canOperate(role)) denied();
      const item = next.batches.find((b) => b.id === action.id);
      if (!item || !action.name.trim()) throw new Error('اسم الدفعة مطلوب.');
      reference = item.id;
      item.name = action.name.trim();
      break;
    }
    case 'receipt':
      if (!canOperate(role)) denied();
      verify(
        action.number.trim() &&
          !target &&
          (action.expected === null || decimal.test(action.expected)) &&
          model.batches.some((b) => b.id === action.batch),
        'تحقق من رقم الإيصال والمبلغ والدفعة. الرقم الرسمي لا يتكرر.',
      );
      reference = action.number;
      next.receipts.push({
        number: reference,
        batch: action.batch,
        expected: action.expected,
        ...(action.official ? { official: action.official } : {}),
        gross: null,
        outcome: 'PENDING',
        holder: '',
        received: false,
        next: null,
      });
      break;
    case 'assign':
    case 'outcome':
      if (
        !target ||
        !scope(target) ||
        (action.type === 'assign' && !canOperate(role) && role !== 'SUPERVISOR')
      )
        denied();
      verify(
        target && !claimed.has(action.number),
        'الإيصال غير متاح للتعديل.',
      );
      if (!target) break;
      reference = target.number;
      if (action.type === 'assign') {
        verify(action.holder.trim(), 'أدخل اسم المكلّف.');
        const assignee = model.people.find(
          (p) =>
            p.id === action.person ||
            (!action.person && p.name === action.holder.trim()),
        );
        if (role === 'SUPERVISOR' && assignee?.supervisor !== actor) denied();
        target.holder = assignee?.name ?? action.holder.trim();
        if (assignee) target.holderId = assignee.id;
        else delete target.holderId;
      } else {
        verify(target.holder, 'يجب إسناد الإيصال أولاً.');
        verify(
          !action.result ||
            (action.result.number === target.number &&
              action.result.outcome === action.outcome &&
              action.result.gross === action.gross &&
              validResult(action.result)),
          'النتيجة المستوردة أو المبالغ المبلّغ عنها غير صالحة.',
        );
        verify(
          !isSubmissionEligible(target.outcome) ||
            target.outcome === action.outcome,
          'تغيير نتيجة نهائية يتطلب مسار تصحيح معتمداً.',
        );
        verify(
          action.outcome !== 'DEFERRED' || action.next,
          'حدد تاريخ المتابعة للإيصال المؤجل.',
        );
        const canonical = (value: string) =>
          calculateReport([{ gross: value, authorized: '0' }], []).gross;
        if (action.outcome === 'COLLECTED') {
          if (
            action.gross === null ||
            !nonzero(action.gross) ||
            (!action.result &&
              target.expected !== null &&
              canonical(action.gross) !== canonical(target.expected))
          )
            throw new Error(
              'يجب أن يساوي إجمالي التحصيل كامل المبلغ الرسمي للإيصال.',
            );
        } else if (
          action.gross !== null &&
          (!decimal.test(action.gross) || nonzero(action.gross))
        ) {
          throw new Error('المبلغ المستلم متاح فقط للإيصال المحصّل.');
        }
        if (
          action.result &&
          target.holderId &&
          action.result.collector !== target.holderId &&
          !model.people.some(
            (p) =>
              p.id === action.result?.collector &&
              p.supervisor === target.holderId,
          )
        )
          denied();
        if (target.result) (target.resultHistory ??= []).push(target.result);
        if (action.result) target.result = action.result;
        else delete target.result;
        if (action.outcome === 'CANCELLED') {
          if (!action.cancellation?.trim())
            throw new Error('سبب الإلغاء مطلوب.');
          target.cancellation = action.cancellation;
        } else delete target.cancellation;
        if (action.notes) target.notes = action.notes;
        target.gross = action.gross;
        target.outcome = action.outcome;
        target.next = action.outcome === 'DEFERRED' ? action.next : null;
      }
      break;
    case 'submit': {
      if (!canOperate(role) && role !== 'COLLECTOR' && role !== 'SUPERVISOR')
        denied();
      const chosen = model.receipts.filter((r) =>
        action.numbers.includes(r.number),
      );
      verify(
        chosen.length > 0 &&
          chosen.length === action.numbers.length &&
          chosen.every(
            (r) =>
              scope(r) &&
              r.batch === action.batch &&
              !claimed.has(r.number) &&
              r.holder &&
              isSubmissionEligible(r.outcome),
          ),
        'اختر إيصالات متاحة ومؤهلة من دفعة واحدة.',
      );
      reference =
        'R-' +
        String(
          Math.max(30, ...current.map((r) => Number(r.id.slice(2)) || 0)) + 1,
        ).padStart(3, '0');
      const lines = chosen.map((r) => ({
        number: r.number,
        outcome: r.outcome,
        ...receiptFinance(model, r),
      }));
      next.reports.push({
        id: reference,
        batch: action.batch,
        revision: 1,
        lines,
        status: 'SUBMITTED',
        review: null,
      });
      break;
    }
    case 'receive':
      if (role !== 'RECEIVER') denied();
      verify(
        !report?.lines.some(
          (line) =>
            model.receipts.find((r) => r.number === line.number)?.expected ===
            null,
        ),
        'تسوية الإيصالات غير محددة القيمة معلقة لحين اعتماد السياسة.',
      );
      verify(
        editable &&
          nonzero(action.amount) &&
          action.payer.trim() &&
          action.date,
        'حدد تقريراً مرسلاً ومبلغاً موجباً واسم الدافع وتاريخ الاستلام.',
      );
      reference = action.report;
      next.payments.push({
        id: 'P-' + String(next.payments.length + 1).padStart(3, '0'),
        report: reference,
        payer: action.payer.trim(),
        date: action.date,
        amount: action.amount,
        reviewed: false,
      });
      break;
    case 'custody':
      if (role !== 'RECEIVER') denied();
      verify(
        target &&
          !target.received &&
          (target.outcome === 'CANCELLED' || target.outcome === 'RETURNED'),
        'لا يوجد أصل إيصال بانتظار الاستلام.',
      );
      if (target) {
        target.received = true;
        target.institutionDate = at.slice(0, 10);
        reference = target.number;
      }
      break;
    case 'review-payment': {
      if (role !== 'ACCOUNTANT') denied();
      const payment = next.payments.find((p) => p.id === action.id);
      verify(
        payment &&
          !payment.reviewed &&
          current.some(
            (r) => r.id === payment.report && r.status === 'SUBMITTED',
          ),
        'الدفعة غير متاحة للمراجعة.',
      );
      if (payment) payment.reviewed = true;
      reference = action.id;
      break;
    }
    case 'commission': {
      if (role !== 'ACCOUNTANT' && role !== 'ADMIN') denied();
      const line = report?.lines.find((item) => item.number === action.number);
      verify(
        editable &&
          line?.outcome === 'COLLECTED' &&
          decimal.test(action.amount) &&
          action.reason.trim(),
        'حدد مبلغ العمولة وسبب التعديل لإيصال محصّل.',
      );
      if (!line || !report) break;
      const result = calculateReceipt({
        outcome: line.outcome,
        gross: line.gross,
        expected: null,
        rule: {
          version: 'synthetic-existing',
          method: 'FIXED_AMOUNT',
          value: line.calculated,
        },
        override: {
          role,
          actorId: 'fixture-' + role,
          reason: action.reason,
          value: action.amount,
        },
      });
      replace(report, {
        ...report,
        review: null,
        lines: report.lines.map((l) =>
          l === line
            ? { ...line, authorized: result.authorized, reason: action.reason }
            : l,
        ),
      });
      reference = report.id;
      break;
    }
    case 'correction-note':
      if (
        !report ||
        report.status !== 'REOPENED' ||
        (!canOperate(role) &&
          !report.lines.every((l) =>
            model.receipts.some((r) => r.number === l.number && scope(r)),
          ))
      )
        denied();
      if (!report) break;
      if (!action.note.trim() || action.note.length > 500)
        throw new Error('أدخل ملاحظة تصحيح لا تتجاوز ٥٠٠ حرف.');
      reference = report.id;
      replace(report, {
        ...report,
        correctionNote: action.note.trim(),
        review: null,
      });
      break;
    case 'review':
    case 'approve':
    case 'reopen':
    case 'resubmit': {
      if (action.type === 'review' && role !== 'ACCOUNTANT') denied();
      if (
        (action.type === 'approve' || action.type === 'reopen') &&
        role !== 'ADMIN'
      )
        denied();
      if (
        action.type === 'resubmit' &&
        !canOperate(role) &&
        !report?.lines.every((l) =>
          model.receipts.some((r) => r.number === l.number && scope(r)),
        )
      )
        denied();
      if (!report) throw new Error('التقرير غير موجود.');
      reference = report.id;
      if (action.type === 'review') {
        verify(editable, 'يلزم تقرير مرسل.');
        replace(report, {
          ...report,
          review: evidence(model, report).fingerprint,
        });
      } else if (action.type === 'approve') {
        verify(
          editable && evidence(model, report).blockers.length === 0,
          'أكمل المراجعة والتسوية والاستلام أولاً.',
        );
        replace(report, { ...report, status: 'APPROVED' });
      } else if (action.type === 'reopen') {
        verify(
          report.status === 'APPROVED' && action.reason?.trim(),
          'أدخل سبب إعادة فتح تقرير معتمد.',
        );
        next.reports.push({
          ...report,
          status: 'REOPENED',
          revision: report.revision + 1,
          review: null,
        });
      } else {
        verify(report.status === 'REOPENED', 'يلزم تقرير قيد التصحيح.');
        replace(report, { ...report, status: 'SUBMITTED', review: null });
      }
      break;
    }
    case 'settings':
      if (role !== 'ADMIN') denied();
      verify(action.institution.trim(), 'أدخل اسم المؤسسة.');
      next.institution = action.institution.trim();
  }
  next.history.unshift({
    action:
      messages[action.type] +
      (action.type === 'reopen' ? ' — ' + action.reason : ''),
    reference,
    role,
    at,
  });
  return next;
}
