import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { apply, fixtures, outcomes, type Action, type Model } from './model';
import { load, nativeFiles, persist } from './storage';
import { subtract, registerRows, sum } from './register';
import {
  assertMutable,
  closeMonth,
  localToday,
  monthState,
  monthSummary,
  recordCash,
  reviewMonth,
  type InstitutionRole,
} from './institution-model';
import { monthlySheets, statuses, unidentified } from './monthly';
import { WorkbookImport, workbookBytes } from './workbooks';
import { parseIncomingWorkbook } from './incoming-workbook';
import './institution.css';

const nav = [
  ['dashboard', 'لوحة التحكم', '◫'],
  ['months', 'الدفعات الشهرية', '▦'],
  ['receipts', 'جميع الإيصالات', '▤'],
  ['finance', 'المطابقة المالية', '≋'],
  ['unknown', 'الإيصالات غير المحددة', '◇'],
  ['archive', 'التقارير والأرشيف', '▱'],
  ['settings', 'الإعدادات', '⚙'],
] as const;
type Page = (typeof nav)[number][0];
type Tab = 'receipts' | 'finance' | 'unknown' | 'summary';
const roles: Record<InstitutionRole, string> = {
  ADMIN: 'مدير المؤسسة',
  ACCOUNTANT: 'المحاسب',
  OPERATIONS: 'موظف المؤسسة',
};
const tabs: [Tab, string][] = [
  ['receipts', 'الإيصالات'],
  ['finance', 'المطابقة المالية'],
  ['unknown', 'الإيصالات غير المحددة'],
  ['summary', 'ملخص الحسابات والتقفيل'],
];
const months = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];
const monthLabel = (key: string) =>
  (months[Number(key.slice(5)) - 1] ?? '') + ' ' + key.slice(0, 4);
const amount = (text: string | null | undefined) =>
  text == null ? '—' : text + ' ج.م';
const field = (form: FormData, name: string) => String(form.get(name) ?? '');
type Row = ReturnType<typeof registerRows>[number];
type Summary = ReturnType<typeof monthSummary>;
const collate = new Intl.Collator('ar-EG', { numeric: true });

function Grid({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="v5-table">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((value, j) => (
                <td key={j}>{value ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="v5-empty">لا توجد سجلات في هذا العرض.</p>}
    </div>
  );
}
function Form({
  children,
  label,
  submit,
}: {
  children: ReactNode;
  label: string;
  submit: (form: FormData) => void;
}) {
  return (
    <form
      className="v5-form"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {children}
      <button className="v5-primary">{label}</button>
    </form>
  );
}
function Pill({ status }: { status: string }) {
  return (
    <span className={'v5-pill v5-' + status.toLowerCase()}>
      {outcomes[status as keyof typeof outcomes] ?? statuses[status] ?? status}
    </span>
  );
}
function Insights({
  s,
  choose,
}: {
  s: Summary;
  choose: (tab: Tab, filter?: string) => void;
}) {
  const statusCount = (key: string) =>
    s.rows.filter((r) => r.receipt.outcome === key).length;
  return (
    <div className="v5-insights">
      <section>
        <h3>حركة الإيصالات</h3>
        <div className="v5-stat">
          <strong>{s.rows.length}</strong>
          <button onClick={() => choose('receipts')}>
            إجمالي الإيصالات الرسمية
          </button>
        </div>
        <dl>
          {[
            ['COLLECTED', 'محصل'],
            ['CANCELLED', 'ملغي'],
            ['DEFERRED', 'مؤجل'],
            ['RETURNED', 'مرتجع'],
            ['OPEN', 'مفتوح'],
          ].map(([k, label]) => (
            <div key={k}>
              <dt>
                <button onClick={() => choose('receipts', k)}>{label}</button>
              </dt>
              <dd>{k === 'OPEN' ? s.open.length : statusCount(k!)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3>المطابقة المالية</h3>
        <div className="v5-stat">
          <strong>{s.matched.length}</strong>
          <button onClick={() => choose('finance', 'MATCHED')}>
            إيصالات مطابقة
          </button>
        </div>
        <dl>
          <div>
            <dt>
              <button onClick={() => choose('finance', 'DIFF')}>
                فروق مالية
              </button>
            </dt>
            <dd>{s.differences.length}</dd>
          </div>
          <div>
            <dt>
              <button onClick={() => choose('unknown')}>
                إيصالات غير محددة
              </button>
            </dt>
            <dd>{s.unknown.length + s.unspecified.length}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h3>النقد · الإيصالات المعروفة</h3>
        <div className="v5-stat">
          <strong>
            <bdi>{s.net}</bdi>
          </strong>
          <button onClick={() => choose('summary')}>صافي التحصيل · ج.م</button>
        </div>
        <dl>
          <div>
            <dt>إجمالي التحصيل</dt>
            <dd>{amount(s.gross)}</dd>
          </div>
          <div>
            <dt>العمولة</dt>
            <dd>{amount(s.commission)}</dd>
          </div>
          <div>
            <dt>استلمته المؤسسة</dt>
            <dd>{amount(s.actual)}</dd>
          </div>
          <div>
            <dt>الرصيد</dt>
            <dd>{amount(s.outstanding)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
export default function Institution() {
  const today = localToday();
  const [initial] = useState(() => {
    try {
      return { model: load(today), error: '' };
    } catch (error) {
      return { model: null, error: String(error) };
    }
  });
  const [model, setModel] = useState(initial.model);
  const [role, setRole] = useState<InstitutionRole>('ADMIN');
  const [page, setPage] = useState<Page>('dashboard');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [tab, setTab] = useState<Tab>('receipts');
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('');
  const [selected, setSelected] = useState(''),
    [offset, setOffset] = useState(0);
  const [importing, setImporting] = useState(false),
    [confirm, setConfirm] = useState('');
  const [feedback, setFeedback] = useState({ message: '', error: false });
  const all = useMemo(() => (model ? registerRows(model) : []), [model]);
  if (!model)
    return (
      <main className="v5-shell" dir="rtl">
        <section className="v5-content">
          <h1>تعذر فتح سجل المؤسسة</h1>
          <p role="alert">{initial.error}</p>
          <p>بقي الملف المحلي محفوظاً. يلزم فحصه قبل محاولة الكتابة إليه.</p>
        </section>
      </main>
    );
  const data = model;
  const s = monthSummary(data, month);
  const canEdit = role !== 'ACCOUNTANT',
    accountant = role === 'ACCOUNTANT',
    isClosed = Boolean(s.state.closed);
  const dates = [
    ...new Set([
      ...all.map((r) => r.month),
      ...(data.unidentified ?? []).map((r) => r.at.slice(0, 7)),
      ...Object.keys(data.institutionV5?.months ?? {}),
    ]),
  ]
    .filter(Boolean)
    .sort()
    .reverse();
  const years = [
    ...new Set([
      today.slice(0, 4),
      ...dates.map((date) => date.slice(0, 4)),
      String(Number(today.slice(0, 4)) - 1),
    ]),
  ]
    .sort()
    .reverse();
  const selectedRow = all.find(
    (r) => 'receipt:' + r.receipt.number === selected,
  );
  const selectedUnknown = data.unidentified?.find(
    (r) => 'unknown:' + r.id === selected,
  );
  const reviewNotes = data.receiptReviews?.[selected] ?? [];
  const clear = () => {
    setQuery('');
    setFilter('');
    setSelected('');
    setOffset(0);
    setImporting(false);
    setConfirm('');
  };
  function go(next: Page) {
    clear();
    setPage(next);
  }
  function pickMonth(key: string) {
    clear();
    setMonth(key);
    setYear(key.slice(0, 4));
    setTab('receipts');
    setPage('months');
  }
  function choose(next: Tab, status = '') {
    clear();
    setTab(next);
    setFilter(status);
    setPage('months');
  }
  function notify(message: string, error = false) {
    setFeedback({ message, error });
  }
  function commit(
    change: (draft: Model) => void | string,
    message = 'تم الحفظ محلياً.',
  ) {
    try {
      const draft = structuredClone(data);
      const result = change(draft);
      persist(draft);
      setModel(draft);
      notify(result ?? message);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), true);
      return false;
    }
  }
  function importOfficial(actions: Action[]) {
    return commit((draft) => {
      if (!canEdit) throw new Error('الاستيراد للموظف أو المدير.');
      assertMutable(draft, month);
      const batch = 'MONTH-' + month;
      if (!draft.batches.some((b) => b.id === batch))
        draft.batches.push({
          id: batch,
          name: monthLabel(month),
          start: month + '-01',
          deadline: '',
        });
      for (const action of actions) {
        if (action.type === 'source')
          draft.sources = {
            ...draft.sources,
            [action.id]: { name: action.name, bytes: action.bytes },
          };
        if (action.type !== 'receipt') continue;
        if (
          !action.official?.delivery.startsWith(month + '-') ||
          draft.receipts.some((r) => r.number === action.number)
        )
          throw new Error('رقم مكرر أو تاريخ لا ينتمي للشهر المحدد.');
        draft.receipts.push({
          number: action.number,
          batch,
          expected: action.expected,
          official: action.official,
          gross: null,
          outcome: 'PENDING',
          holder: '',
          received: false,
          next: null,
        });
        draft.history.push({
          action: 'استيراد الإيصال الرسمي',
          reference: action.number,
          role,
          at: new Date().toISOString(),
        });
      }
    }, 'تم حفظ المصنف والإيصالات الجديدة.');
  }
  async function inject(file?: File) {
    try {
      if (role !== 'ADMIN') return;
      const selected = file
        ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }
        : await nativeFiles().open('xlsx');
      if (selected)
        commit(await parseIncomingWorkbook(selected.name, selected.bytes));
    } catch (error) {
      notify(String(error), true);
    }
  }
  async function saveMonthly() {
    try {
      if (
        await nativeFiles().save(
          'xlsx',
          await workbookBytes(monthlySheets(data, month, true)),
        )
      )
        notify('حُفظ المصنف الشهري بخمس أوراق.');
    } catch (error) {
      notify(String(error), true);
    }
  }
  const monthSelect = (
    <label className="v5-field">
      الشهر
      <select
        value={month}
        onChange={(e) => {
          clear();
          setMonth(e.target.value);
          setYear(e.target.value.slice(0, 4));
        }}
      >
        {[
          ...new Set([
            month,
            ...years.flatMap((y) =>
              months.map((_, i) => y + '-' + String(i + 1).padStart(2, '0')),
            ),
          ]),
        ]
          .sort()
          .reverse()
          .map((key) => (
            <option key={key} value={key}>
              {monthLabel(key)}
            </option>
          ))}
      </select>
    </label>
  );
  const queryField = (
    <label className="v5-field">
      بحث
      <input
        placeholder="رقم الإيصال أو اسم المتبرع"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOffset(0);
        }}
      />
    </label>
  );
  const matches = (number: string, name = '') =>
    number.includes(query.trim()) || name.includes(query.trim());
  const receiptLink = (r: Row) => (
    <button
      className="v5-link"
      onClick={() => setSelected('receipt:' + r.receipt.number)}
    >
      <bdi>{r.receipt.number}</bdi>
    </button>
  );
  const receiptTable = (rows: Row[]) => {
    const filtered = rows.filter(
      (r) =>
        matches(r.receipt.number, r.receipt.official?.donor) &&
        (!filter ||
          r.receipt.outcome === filter ||
          (filter === 'OPEN' &&
            ['PENDING', 'UNCOLLECTED', 'DEFERRED'].includes(
              r.receipt.outcome,
            ))),
    );
    const current = Math.min(
      offset,
      Math.max(0, Math.ceil(filtered.length / 30) - 1),
    );
    return (
      <>
        <div className="v5-inline">
          {queryField}
          <label className="v5-field">
            حالة الإيصال
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">جميع الحالات</option>
              <option value="OPEN">مفتوح</option>
              {Object.entries(outcomes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Grid
          head={[
            'رقم الايصال',
            'اسم المتبرع',
            'المبلغ المتوقع',
            'العنوان',
            'تاريخ تسليمة',
            'تسليمه للمؤسسة',
            'الحالة',
            'سبب الإلغاء',
            'الملاحظات',
          ]}
          rows={filtered
            .slice(current * 30, current * 30 + 30)
            .map((r) => [
              receiptLink(r),
              r.receipt.official?.donor || '—',
              amount(r.receipt.expected),
              r.receipt.official?.address || '—',
              r.receipt.official?.delivery || '—',
              r.receipt.institutionDate || '—',
              <Pill status={r.receipt.outcome} />,
              r.receipt.cancellation || '—',
              r.receipt.notes || '—',
            ])}
        />
        <div className="v5-inline v5-pagination">
          <span>{filtered.length} إيصال</span>
          <button
            disabled={current === 0}
            onClick={() => setOffset(current - 1)}
          >
            السابق
          </button>
          <button
            disabled={(current + 1) * 30 >= filtered.length}
            onClick={() => setOffset(current + 1)}
          >
            التالي
          </button>
        </div>
      </>
    );
  };
  const finance = () => {
    const rows = s.primary.filter(
      (r) =>
        matches(r.receipt.number, r.receipt.official?.donor) &&
        (filter === 'MATCHED'
          ? r.status === 'MATCHED'
          : filter === 'DIFF'
            ? r.status === 'SHORTAGE' || r.status === 'EXCESS'
            : true),
    );
    return (
      <>
        <div className="v5-inline">
          {queryField}
          <label className="v5-field">
            المطابقة
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">جميع النتائج المالية</option>
              <option value="MATCHED">الإيصالات المطابقة</option>
              <option value="DIFF">الإيصالات غير المطابقة</option>
            </select>
          </label>
        </div>
        <Grid
          head={[
            'رقم الايصال',
            'المتوقع',
            'العمولة',
            'صافي النقد المبلّغ',
            'الإجمالي المعاد',
            'الفرق',
            'المطابقة',
            'المراجعة',
          ]}
          rows={rows.map((r) => [
            receiptLink(r),
            amount(r.receipt.expected),
            amount(r.authorized),
            amount(r.net),
            amount(r.gross),
            amount(r.difference),
            <Pill status={r.status} />,
            data.receiptReviews?.['receipt:' + r.receipt.number]?.length
              ? 'تمت المراجعة'
              : '—',
          ])}
        />
      </>
    );
  };
  const unknown = () => {
    const rows = unidentified(data, s.rows, month);
    return (
      <>
        <div className="v5-note">
          تظهر هذه المبالغ منفصلة عن المطابقة الرئيسية. اعتماد وتسوية الإيصالات
          غير المحددة بانتظار قرار المؤسسة.
        </div>
        <Grid
          head={['الفئة', 'العدد النشط', 'العمولة', 'الصافي', 'الإجمالي']}
          rows={[
            [
              'أرقام غير موجودة',
              s.unknown.length,
              amount(sum(s.unknown.map((r) => r.commission))),
              amount(sum(s.unknown.map((r) => r.net))),
              amount(sum(s.unknown.map((r) => r.gross))),
            ],
            [
              'قيمة متوقعة غير محددة',
              s.unspecified.length,
              amount(sum(s.unspecified.map((r) => r.authorized))),
              amount(sum(s.unspecified.map((r) => r.net))),
              amount(sum(s.unspecified.map((r) => r.gross))),
            ],
          ]}
        />
        <div className="v5-inline">
          {queryField}
          <label className="v5-field">
            الفئة
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">جميع الفئات</option>
              <option value="UNKNOWN_RECEIPT_NUMBER">أرقام غير موجودة</option>
              <option value="UNSPECIFIED_EXPECTED_AMOUNT">
                قيمة متوقعة غير محددة
              </option>
            </select>
          </label>
        </div>
        <Grid
          head={[
            'الرقم',
            'الفئة',
            'النتيجة',
            'العمولة',
            'الصافي',
            'الإجمالي',
            'المطابقة',
            'المراجعة',
          ]}
          rows={rows
            .filter(
              (r) => matches(r.number) && (!filter || r.category === filter),
            )
            .map((r) => [
              <button className="v5-link" onClick={() => setSelected(r.key)}>
                <bdi>{r.number}</bdi>
              </button>,
              r.unknown ? 'رقم غير موجود' : 'قيمة غير محددة',
              <Pill status={r.outcome} />,
              amount(r.commission),
              amount(r.net),
              amount(r.gross),
              r.unknown ? 'UNIDENTIFIED' : 'NOT_APPLICABLE',
              r.resolved ||
                (data.receiptReviews?.[r.key]?.length
                  ? 'تمت المراجعة'
                  : 'قيد المراجعة'),
            ])}
        />
      </>
    );
  };
  const summary = () => (
    <>
      <Insights s={s} choose={choose} />
      <section className="v5-panel">
        <h3>النقد الفعلي لدى المؤسسة</h3>
        <Grid
          head={['التاريخ', 'المبلغ', 'مرجع الاستلام']}
          rows={s.state.cash.map((r) => [r.date, amount(r.amount), r.note])}
        />
        {canEdit && !isClosed && (
          <Form
            label="تسجيل استلام نقد"
            submit={(f) =>
              commit((draft) =>
                recordCash(
                  draft,
                  month,
                  field(f, 'amount'),
                  field(f, 'date'),
                  field(f, 'note'),
                ),
              )
            }
          >
            <label>
              المبلغ
              <input name="amount" inputMode="decimal" required />
            </label>
            <label>
              تاريخ الاستلام
              <input name="date" type="date" defaultValue={today} required />
            </label>
            <label>
              مرجع الاستلام
              <input name="note" required />
            </label>
          </Form>
        )}
        <p>
          النقد التاريخي المحفوظ:{' '}
          {amount(subtract(s.actual, sum(s.state.cash.map((r) => r.amount))))}
        </p>
      </section>
      <section className="v5-panel">
        <h3>مراجعة الحسابات والإقفال</h3>
        <p>
          حالة الشهر:{' '}
          <strong>
            {isClosed
              ? 'مقفل نهائياً'
              : s.reviewed
                ? 'تمت المراجعة'
                : 'قيد المراجعة'}
          </strong>
        </p>
        <Grid
          head={['تاريخ المراجعة', 'ملاحظة المحاسب']}
          rows={s.state.reviews.map((r) => [r.at, r.note])}
        />
        {accountant && !isClosed && (
          <Form
            label="إتمام المراجعة الشهرية"
            submit={(f) =>
              commit((draft) =>
                reviewMonth(
                  draft,
                  month,
                  field(f, 'note'),
                  new Date().toISOString(),
                ),
              )
            }
          >
            <label>
              ملاحظة المراجعة
              <input name="note" required />
            </label>
          </Form>
        )}
        {!isClosed && s.blockers.length > 0 && (
          <ul className="v5-note">
            {s.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
        {!isClosed && role === 'ADMIN' && (
          <div className="v5-inline">
            <button
              className="v5-primary"
              disabled={s.blockers.length > 0}
              onClick={() => setConfirm('close')}
            >
              إقفال الشهر نهائياً
            </button>
            {confirm === 'close' && (
              <>
                <span>تأكيد الإقفال النهائي لهذا الشهر؟</span>
                <button
                  onClick={() => {
                    if (
                      commit((draft) =>
                        closeMonth(draft, month, new Date().toISOString()),
                      )
                    )
                      setConfirm('');
                  }}
                >
                  تأكيد الإقفال
                </button>
                <button onClick={() => setConfirm('')}>إلغاء</button>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
  const details = () => {
    const receipt = selectedRow?.receipt;
    const result = receipt?.result ?? selectedUnknown;
    const rowMonth =
      selectedRow?.month ?? selectedUnknown?.at.slice(0, 7) ?? month;
    const locked = Boolean(monthState(data, rowMonth).closed);
    const history = (data.institutionV5?.updates ?? []).filter(
      (r) =>
        r.payload.receiptNumber ===
          (receipt?.number ?? selectedUnknown?.number) &&
        r.official === !!receipt,
    );
    return (
      <section className="v5-panel" aria-label="تفاصيل الإيصال">
        <div className="v5-inline">
          <h3>
            تفاصيل الإيصال ·{' '}
            <bdi>{receipt?.number ?? selectedUnknown?.number}</bdi>
          </h3>
          <button onClick={() => setSelected('')}>إغلاق التفاصيل</button>
        </div>
        {receipt && (
          <p>
            {receipt.official?.donor} · {receipt.official?.address} ·{' '}
            {monthLabel(rowMonth)} · {receipt.cancellation} {receipt.notes}
          </p>
        )}
        {result && (
          <p>
            مقدم النتيجة: {result.actor} · {result.at} · {result.notes}
          </p>
        )}
        <Grid
          head={[
            'النتيجة',
            'تاريخ التحصيل',
            'تاريخ تقديم النتيجة',
            'السبب',
            'الملاحظات',
          ]}
          rows={history.map(({ payload }) => [
            outcomes[payload.outcome],
            payload.collectionDate,
            payload.submittedAt,
            payload.reason,
            payload.notes,
          ])}
        />
        {receipt && (
          <Grid
            head={['الإجراء التاريخي', 'وقت التسجيل']}
            rows={data.history
              .filter((r) => r.reference === receipt.number)
              .map((r) => [r.action, r.at])}
          />
        )}
        {[receipt?.official?.source, result?.source]
          .filter((src) => src !== undefined)
          .map((src, index) => {
            const file = data.sources?.[src.file];
            return (
              <div className="v5-note" key={index}>
                <p>
                  {file?.name ?? 'صف مستورد'} · {src.sheet} · {src.row}
                </p>
                <p>{src.cells.join(' | ')}</p>
                {file && (
                  <button
                    onClick={() =>
                      void nativeFiles()
                        .save(
                          'xlsx',
                          Uint8Array.from(atob(file.bytes), (c) =>
                            c.charCodeAt(0),
                          ),
                        )
                        .catch((e: unknown) => notify(String(e), true))
                    }
                  >
                    حفظ المصنف الأصلي
                  </button>
                )}
              </div>
            );
          })}
        {receipt && !receipt.received && !locked && canEdit && (
          <Form
            label="تأكيد تسليم الأصل للمؤسسة"
            submit={(f) =>
              commit((draft) => {
                assertMutable(draft, rowMonth);
                const target = draft.receipts.find(
                  (r) => r.number === receipt.number,
                )!;
                target.received = true;
                target.institutionDate = field(f, 'date');
                draft.history.push({
                  action: 'استلام الأصل لدى المؤسسة',
                  reference: receipt.number,
                  role,
                  at: new Date().toISOString(),
                });
              })
            }
          >
            <label>
              تاريخ التسليم للمؤسسة
              <input name="date" type="date" required defaultValue={today} />
            </label>
          </Form>
        )}
        <Grid
          head={['المراجع', 'الوقت', 'الملاحظة']}
          rows={reviewNotes.map((r) => [r.actor, r.at, r.note])}
        />
        {accountant && !locked && (
          <Form
            label="حفظ ملاحظة المحاسب"
            submit={(f) =>
              commit((draft) => {
                const reviewed = apply(
                  draft,
                  'ACCOUNTANT',
                  {
                    type: 'receipt-review',
                    key: selected,
                    note: field(f, 'note'),
                  },
                  new Date().toISOString(),
                  'المحاسب',
                );
                draft.receiptReviews = reviewed.receiptReviews ?? {};
                draft.history = reviewed.history;
              })
            }
          >
            <label>
              ملاحظة المحاسب
              <input name="note" required />
            </label>
          </Form>
        )}
      </section>
    );
  };
  const meetings = () => {
    const counts = new Map<string, number>();
    for (const r of all) counts.set(r.month, (counts.get(r.month) ?? 0) + 1);
    const list =
      page === 'archive'
        ? dates
        : months.map(
            (_, index) => year + '-' + String(index + 1).padStart(2, '0'),
          );
    return (
      <div className="v5-months">
        {list.map((key) => (
          <button
            key={key}
            className={key === month ? 'v5-active' : ''}
            onClick={() => pickMonth(key)}
          >
            <strong>{monthLabel(key)}</strong>
            <span>{counts.get(key) ?? 0} إيصال رسمي</span>
            <small>
              {monthState(data, key).closed ? 'مقفل' : 'السجل الشهري'}
            </small>
          </button>
        ))}
      </div>
    );
  };
  return (
    <div className="v5-shell" dir="rtl">
      <aside>
        <div className="v5-brand">
          <span aria-hidden>▤</span>
          <div>
            <strong>{data.institution}</strong>
            <small>السجل والمطابقة الشهرية</small>
          </div>
        </div>
        <nav aria-label="التنقل الرئيسي">
          {nav.map(([id, label, icon]) => (
            <button
              key={id}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <span aria-hidden>{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <footer>نموذج V5 · بيانات اصطناعية</footer>
      </aside>
      <main className="v5-content">
        <header className="v5-top">
          <div>
            <small>مساحة المؤسسة</small>
            <h1>{nav.find(([id]) => id === page)?.[1]}</h1>
          </div>
          <label className="v5-field">
            الدور التجريبي
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value as InstitutionRole);
                clear();
              }}
            >
              {Object.entries(roles).map(([id, text]) => (
                <option key={id} value={id}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        </header>
        {feedback.message && (
          <p
            className={'v5-message ' + (feedback.error ? 'v5-error' : '')}
            role={feedback.error ? 'alert' : 'status'}
          >
            {feedback.message}{' '}
            <button aria-label="إخفاء الرسالة" onClick={() => notify('')}>
              ×
            </button>
          </p>
        )}
        {page === 'dashboard' && (
          <>
            <section className="v5-hero">
              <div>
                <h2>حسابات {monthLabel(month)}</h2>
                <p>الإيصالات الرسمية والمراجعة النقدية في سجل شهري واحد.</p>
              </div>
              {monthSelect}
            </section>
            <Insights s={s} choose={choose} />
            <button className="v5-primary" onClick={() => pickMonth(month)}>
              فتح السجل الشهري
            </button>
          </>
        )}
        {page === 'months' && (
          <>
            <section className="v5-panel">
              <div className="v5-inline">
                <label className="v5-field">
                  السنة
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  >
                    {years.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </select>
                </label>
                <h2>السجلات الشهرية</h2>
              </div>
              {meetings()}
            </section>
            <section className="v5-panel">
              <div className="v5-inline v5-between">
                <h2>{monthLabel(month)}</h2>
                <div className="v5-inline">
                  {canEdit && !isClosed && (
                    <button
                      className="v5-primary"
                      onClick={() => setImporting(!importing)}
                    >
                      {importing ? 'إغلاق الاستيراد' : 'استيراد Excel الرسمي'}
                    </button>
                  )}
                  <button onClick={() => void saveMonthly()}>
                    تصدير Excel الشهري
                  </button>
                </div>
              </div>
              {importing && (
                <WorkbookImport
                  key={month}
                  model={data}
                  role={role}
                  actor={role}
                  today={today}
                  month={month}
                  run={importOfficial}
                />
              )}
              <div className="v5-tabs" aria-label="عروض الشهر">
                {tabs.map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={id === tab}
                    onClick={() => {
                      clear();
                      setTab(id);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {tab === 'receipts'
                ? receiptTable(s.rows)
                : tab === 'finance'
                  ? finance()
                  : tab === 'unknown'
                    ? unknown()
                    : summary()}
            </section>
          </>
        )}
        {page === 'receipts' && (
          <section className="v5-panel">
            {receiptTable(
              [...all].sort((a, b) =>
                collate.compare(a.receipt.number, b.receipt.number),
              ),
            )}
          </section>
        )}
        {(page === 'finance' || page === 'unknown') && (
          <section className="v5-panel">
            <div className="v5-inline">
              {monthSelect}
              {page === 'finance' && (
                <button onClick={() => choose('summary')}>ملخص الحسابات</button>
              )}
            </div>
            {page === 'finance' ? finance() : unknown()}
          </section>
        )}
        {page === 'archive' && (
          <section className="v5-panel">
            <div className="v5-inline">
              {monthSelect}
              <button className="v5-primary" onClick={() => void saveMonthly()}>
                تصدير Excel الشهري
              </button>
            </div>
            {meetings()}
            <details>
              <summary>السجلات المالية السابقة · للقراءة فقط</summary>
              <Grid
                head={[
                  'المرجع',
                  'النسخة',
                  'الحالة',
                  'الإيصالات',
                  'النقد المسجل',
                ]}
                rows={data.reports.map((report) => [
                  report.id,
                  report.revision,
                  statuses[report.status],
                  report.lines.map((line) => line.number).join('، '),
                  amount(
                    sum(
                      data.payments
                        .filter((p) => p.report === report.id)
                        .map((p) => p.amount),
                    ),
                  ),
                ])}
              />
            </details>
          </section>
        )}
        {page === 'settings' && (
          <section className="v5-panel">
            <h2>إعدادات المؤسسة</h2>
            {role === 'ADMIN' ? (
              <>
                <Form
                  label="حفظ اسم المؤسسة"
                  submit={(f) =>
                    commit((draft) => {
                      draft.institution =
                        field(f, 'name').trim() || draft.institution;
                    })
                  }
                >
                  <label>
                    اسم المؤسسة
                    <input
                      name="name"
                      defaultValue={data.institution}
                      required
                    />
                  </label>
                </Form>
                <h3>المستخدمون المصرح لهم · محاكاة</h3>
                <Grid
                  head={['الاسم', 'الدور', 'الحالة']}
                  rows={data.accounts
                    .filter((a) => a.role in roles)
                    .map((a) => [
                      a.name,
                      roles[a.role as InstitutionRole],
                      <button
                        onClick={() =>
                          commit((draft) => {
                            const user = draft.accounts.find(
                              (entry) => entry.id === a.id,
                            )!;
                            user.enabled = !user.enabled;
                          })
                        }
                      >
                        {a.enabled ? 'نشط · تعطيل' : 'معطل · تفعيل'}
                      </button>,
                    ])}
                />
                <Form
                  label="إضافة مستخدم تجريبي"
                  submit={(f) =>
                    commit((draft) => {
                      const name = field(f, 'name').trim(),
                        access = field(f, 'role') as InstitutionRole;
                      if (!name || !(access in roles))
                        throw new Error('حدد الاسم والدور.');
                      draft.accounts.push({
                        id: crypto.randomUUID(),
                        name,
                        role: access,
                        enabled: true,
                      });
                    })
                  }
                >
                  <label>
                    اسم المستخدم
                    <input name="name" required />
                  </label>
                  <label>
                    الدور
                    <select name="role">
                      {Object.entries(roles).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </Form>
                <details>
                  <summary>أدوات اختبار النموذج · للتطوير فقط</summary>
                  <p>حقن نتائج اصطناعية مستقلة للإيصالات من قالب النتائج.</p>
                  <div className="v5-inline">
                    <button onClick={() => void inject()}>
                      اختيار مصنف النتائج التجريبية
                    </button>
                    <label>
                      مصنف النتائج التجريبية
                      <input
                        type="file"
                        accept=".xlsx"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void inject(file);
                        }}
                      />
                    </label>
                  </div>
                  <button
                    className="v5-danger"
                    onClick={() => setConfirm('reset')}
                  >
                    إعادة ضبط البيانات التجريبية
                  </button>
                  {confirm === 'reset' && (
                    <div className="v5-note">
                      سيحل سجل اصطناعي جديد محل سجل الاختبار المحلي.{' '}
                      <button
                        className="v5-danger"
                        onClick={() => {
                          try {
                            const demo = fixtures(today);
                            persist(demo);
                            setModel(demo);
                            clear();
                            notify('أعيد ضبط بيانات النموذج.');
                          } catch (e) {
                            notify(String(e), true);
                          }
                        }}
                      >
                        تأكيد إعادة الضبط
                      </button>
                      <button onClick={() => setConfirm('')}>إلغاء</button>
                    </div>
                  )}
                </details>
              </>
            ) : (
              <p>
                إدارة المستخدمين وأدوات الاختبار متاحة لمدير المؤسسة التجريبي.
              </p>
            )}
          </section>
        )}
        {(selectedRow || selectedUnknown) && details()}
      </main>
    </div>
  );
}
