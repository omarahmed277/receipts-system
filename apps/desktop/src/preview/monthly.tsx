import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  currentReports,
  evidence,
  outcomes,
  type Action,
  type Model,
  type Receipt,
  type SourceRow,
} from './model';
import { officialHeaders, registerRows, sum } from './register';
import { nativeFiles } from './storage';
import { workbookBytes } from './workbooks';
import { monthSummary } from './institution-model';

type Row = ReturnType<typeof registerRows>[number];
export const statuses: Record<string, string> = {
  MATCHED: 'مطابق',
  SHORTAGE: 'عجز',
  EXCESS: 'زيادة',
  PENDING: 'بانتظار البيانات',
  NOT_APPLICABLE: 'غير منطبق',
  UNIDENTIFIED: 'رقم غير موجود',
  DRAFT: 'مسودة',
  SUBMITTED: 'مرسل',
  APPROVED: 'معتمد',
  REOPENED: 'قيد التصحيح',
};
const official = (row: Row) => [
  row.receipt.number,
  row.receipt.official?.donor ?? '',
  row.receipt.expected,
  row.receipt.official?.address ?? '',
  row.receipt.official?.delivery ?? '',
];
const headings = [
  ...officialHeaders,
  'تاريخ التسليم للمؤسسة',
  'النتيجة',
  'المحصّل الفعلي',
  'العمولة المعتمدة',
  'صافي النقد',
  'الإجمالي المعاد احتسابه',
  'فرق المطابقة',
  'ملاحظات',
];
const register = (row: Row) => [
  ...official(row),
  row.receipt.institutionDate ?? '',
  outcomes[row.receipt.outcome],
  row.collector,
  row.authorized,
  row.net,
  row.gross,
  row.difference,
  [row.receipt.cancellation, row.receipt.notes].filter(Boolean).join(' · '),
];
export function unidentified(model: Model, rows: Row[], month = '') {
  return [
    ...rows
      .filter((row) => row.receipt.expected === null)
      .map((row) => ({
        key: 'receipt:' + row.receipt.number,
        number: row.receipt.number,
        category: 'UNSPECIFIED_EXPECTED_AMOUNT',
        collector: row.collector,
        outcome: row.receipt.outcome,
        gross: row.gross,
        reported: row.receipt.result?.gross ?? row.receipt.gross,
        commission: row.authorized,
        net: row.net,
        source: row.receipt.result?.source ?? row.receipt.official?.source,
        resolved: '',
        unknown: '',
      })),
    ...(model.unidentified ?? [])
      .filter((r) => !month || r.at.startsWith(month))
      .map((r) => ({
        key: 'unknown:' + r.id,
        number: r.number,
        category: 'UNKNOWN_RECEIPT_NUMBER',
        collector:
          model.people.find((p) => p.id === r.collector)?.name ?? r.collector,
        outcome: r.outcome,
        gross:
          r.commission !== null && r.net !== null
            ? sum([r.commission, r.net])
            : null,
        reported: r.gross,
        commission: r.commission,
        net: r.net,
        source: r.source,
        resolved: r.resolution ?? '',
        unknown: r.id,
      })),
  ];
}
export function monthlySheets(
  model: Model,
  month: string,
  institution = false,
) {
  const rows = registerRows(model).filter((row) => row.month === month);
  const primary = rows.filter((r) => r.difference !== null);
  const closing = institution ? monthSummary(model, month) : undefined;
  const months = new Map(
    registerRows(model).map((r) => [r.receipt.number, r.month]),
  );
  return [
    {
      name: 'السجل الأصلي',
      rows: [
        officialHeaders,
        ...rows.map(
          (r) =>
            r.receipt.official?.original?.map((v) => (v === '' ? null : v)) ??
            official(r),
        ),
      ],
    },
    {
      name: 'إيصالات الشهر',
      rows: [
        [...headings, 'سبب الإلغاء', 'تاريخ التحصيل', 'تاريخ تقديم النتيجة'],
        ...rows.map((r) => [
          ...register(r),
          r.receipt.cancellation ?? '',
          model.institutionV5?.updates
            .filter(
              (u) => u.official && u.payload.receiptNumber === r.receipt.number,
            )
            .at(-1)?.payload.collectionDate ?? '',
          r.receipt.result?.at ?? '',
        ]),
      ],
    },
    {
      name: 'المطابقة المالية',
      rows: [
        [
          'رقم الإيصال',
          'المبلغ المتوقع',
          'العمولة',
          'الصافي',
          'الإجمالي',
          'الفرق',
          'الحالة',
          'حالة الاعتماد',
        ],
        ...(institution ? rows : primary).map((r) => [
          r.receipt.number,
          r.receipt.expected,
          r.authorized,
          r.net,
          r.gross,
          r.difference,
          r.status,
          closing?.state.closed
            ? 'CLOSED'
            : closing?.reviewed
              ? 'REVIEWED'
              : r.approval,
        ]),
      ],
    },
    {
      name: 'الإيصالات غير المحددة',
      rows: [
        [
          'الفئة',
          'رقم الإيصال',
          'المحصّل',
          'النتيجة',
          'الإجمالي المبلّغ',
          'العمولة',
          'الصافي',
          'الإجمالي المعاد احتسابه',
          'المطابقة',
          'المراجعة',
          'الربط',
        ],
        ...unidentified(model, rows, month).map((r) => [
          r.category,
          r.number,
          r.collector,
          outcomes[r.outcome],
          r.resolved ? null : r.reported,
          r.resolved ? null : r.commission,
          r.resolved ? null : r.net,
          r.resolved ? null : r.gross,
          r.unknown ? 'UNIDENTIFIED' : 'NOT_APPLICABLE',
          model.receiptReviews?.[r.key]?.length ? 'REVIEWED' : 'PENDING',
          r.resolved,
        ]),
      ],
    },
    {
      name: 'التسويات والتقفيل',
      rows: closing
        ? institutionClosingRows(closing)
        : [
            [
              'التقرير',
              'نسخة',
              'الحالة',
              'الدفعة النقدية',
              'تاريخ الاستلام',
              'المبلغ',
              'تأكيد الدفعة',
            ],
            ...currentReports(model)
              .filter(
                (r) =>
                  r.lines
                    .map((line) => months.get(line.number) ?? '')
                    .filter(Boolean)
                    .sort()[0] === month,
              )
              .flatMap((r) => {
                const payments = evidence(model, r).payments;
                return payments.length
                  ? payments.map((p) => [
                      r.id,
                      String(r.revision),
                      r.status,
                      p.id,
                      p.date,
                      p.amount,
                      p.reviewed ? 'مؤكدة' : 'مسودة',
                    ])
                  : [[r.id, String(r.revision), r.status, '', '', '', '']];
              }),
          ],
    },
  ];
}
function institutionClosingRows(s: ReturnType<typeof monthSummary>) {
  return [
    ['البند', 'المبلغ أو العدد', 'الحالة أو التاريخ', 'المرجع'],
    ['الإيصالات الرسمية', String(s.rows.length), '', ''],
    ['الإيصالات المفتوحة', String(s.open.length), '', ''],
    ['الإجمالي المعروف', s.gross, '', ''],
    ['العمولة', s.commission, '', ''],
    ['الصافي', s.net, '', ''],
    ['النقد المستلم', s.actual, '', ''],
    ['الرصيد', s.outstanding, '', ''],
    [
      'الحالة',
      '',
      s.state.closed ? 'مقفل' : s.reviewed ? 'تمت المراجعة' : 'قيد المراجعة',
      '',
    ],
    ...s.state.cash.map((p) => ['استلام نقد', p.amount, p.date, p.note]),
    ...s.state.reviews.map((r) => ['مراجعة الحسابات', '', r.at, r.note]),
  ];
}
function Grid({
  head,
  rows,
}: {
  head: readonly string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="empty">لا توجد نتائج لهذه التصفية.</p>}
    </div>
  );
}
function Filter({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">الكل</option>
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
const monthsOf = (model: Model) =>
  [
    ...new Set([
      ...registerRows(model).map((r) => r.month),
      ...(model.unidentified ?? []).map((r) => r.at.slice(0, 7)),
    ]),
  ]
    .filter(Boolean)
    .sort()
    .reverse();
export function MonthlyRegister({
  model,
  receipts,
  query,
  setQuery,
  select,
}: {
  model: Model;
  receipts: Receipt[];
  query: string;
  setQuery: (q: string) => void;
  select: (n: string) => void;
}) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const set = (key: string) => (value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  };
  const permitted = new Set(receipts.map((r) => r.number));
  const rows = registerRows(model).filter(
    (r) =>
      permitted.has(r.receipt.number) &&
      (!query ||
        r.receipt.number.includes(query) ||
        r.collector.includes(query)) &&
      (!filters.month || r.month === filters.month) &&
      (!filters.outcome || r.receipt.outcome === filters.outcome) &&
      (!filters.collector || r.collector === filters.collector) &&
      (!filters.supervisor || r.supervisor === filters.supervisor) &&
      (!filters.status || r.status === filters.status) &&
      (!filters.approval || r.approval === filters.approval) &&
      (!filters.from || r.date >= filters.from) &&
      (!filters.to || r.date <= filters.to),
  );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / 25) - 1),
  );
  const filter = (key: string, label: string, options: [string, string][]) => (
    <Filter
      label={label}
      value={filters[key] ?? ''}
      set={set(key)}
      options={options}
    />
  );
  return (
    <section className="work-panel">
      <h2>دليل الإيصالات</h2>
      <h3>السجل الشهري الرسمي</h3>
      <div className="fields">
        <label className="field">
          البحث برقم الإيصال أو المكلّف
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {filter(
          'month',
          'الشهر',
          monthsOf(model).map((m) => [m, m]),
        )}
        {filter('outcome', 'نتيجة الإيصال', Object.entries(outcomes))}
        {filter(
          'collector',
          'المحصّل',
          [
            ...new Set(
              registerRows(model)
                .filter((r) => permitted.has(r.receipt.number))
                .map((r) => r.collector),
            ),
          ]
            .filter(Boolean)
            .map((name) => [name, name]),
        )}
        {filter(
          'supervisor',
          'المشرف',
          model.people
            .filter((p) => p.role === 'SUPERVISOR')
            .map((p) => [p.id, p.name]),
        )}
        {filter(
          'status',
          'حالة المطابقة',
          ['MATCHED', 'SHORTAGE', 'EXCESS', 'NOT_APPLICABLE', 'PENDING'].map(
            (s) => [s, statuses[s]!],
          ),
        )}
        {filter(
          'approval',
          'حالة الاعتماد',
          ['DRAFT', 'SUBMITTED', 'APPROVED', 'REOPENED'].map((s) => [
            s,
            statuses[s]!,
          ]),
        )}
        <label className="field">
          من تاريخ التسليم
          <input type="date" onChange={(e) => set('from')(e.target.value)} />
        </label>
        <label className="field">
          إلى تاريخ التسليم
          <input type="date" onChange={(e) => set('to')(e.target.value)} />
        </label>
      </div>
      <p>{rows.length} إيصال رسمي</p>
      <Grid
        head={headings}
        rows={rows.slice(currentPage * 25, currentPage * 25 + 25).map((r) => [
          <button
            className="text-button"
            onClick={() => select(r.receipt.number)}
          >
            <bdi>{r.receipt.number}</bdi>
          </button>,
          ...register(r).slice(1),
        ])}
      />
      <div className="choices">
        <button
          className="secondary"
          disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}
        >
          السابق
        </button>
        <button
          className="secondary"
          disabled={(currentPage + 1) * 25 >= rows.length}
          onClick={() => setPage(currentPage + 1)}
        >
          التالي
        </button>
      </div>
    </section>
  );
}
export function AccountantRegister({
  model,
  run,
  initial = 'matched',
  canReview,
}: {
  model: Model;
  run: (a: Action[]) => boolean;
  initial?: string;
  canReview: boolean;
}) {
  const [tab, setTab] = useState(initial),
    [filter, setFilter] = useState(''),
    [query, setQuery] = useState('');
  const [selected, setSelected] = useState(''),
    [note, setNote] = useState('');
  const rows = registerRows(model),
    separate = unidentified(model, rows);
  const unknown = separate.filter((r) => r.unknown && !r.resolved),
    unspecified = separate.filter((r) => !r.unknown);
  const reviews = model.receiptReviews ?? {};
  const chosen = separate.find((r) => r.key === selected);
  const known = rows.find((r) => 'receipt:' + r.receipt.number === selected);
  const submission = chosen?.unknown
    ? model.unidentified?.find((r) => r.id === chosen.unknown)
    : known?.receipt.result;
  const source: SourceRow | undefined =
    chosen?.source ??
    known?.receipt.result?.source ??
    known?.receipt.official?.source;
  const primary = rows.filter((r) => r.difference !== null);
  const matches = (number: string, collector: string) =>
    number.includes(query) || collector.includes(query);
  return (
    <section className="work-panel">
      <h2>مساحة المحاسب · المطابقة المالية</h2>
      <div className="choices">
        {[
          ['matched', 'الإيصالات المطابقة'],
          ['mismatch', 'الإيصالات غير المطابقة'],
          ['unknown', 'الإيصالات غير المحددة'],
          ['cash', 'التسويات المالية'],
        ].map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? 'primary' : 'secondary'}
            onClick={() => {
              setTab(id!);
              setSelected('');
              setNote('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'cash' ? (
        <>
          <p>
            <Link to="/settlements">فتح دفتر التسويات النقدية</Link> ·{' '}
            <Link to="/accounting">مراجعة التقارير والمدفوعات</Link>
          </p>
          <Grid
            head={[
              'التقرير',
              'الحالة',
              'الصافي المستحق',
              'النقد المسجل',
              'النقد المؤكد',
              'الرصيد',
              'الإيصالات',
            ]}
            rows={currentReports(model).map((report) => {
              const { finance } = evidence(model, report);
              return [
                report.id,
                statuses[report.status],
                finance.net,
                finance.recorded,
                finance.reviewed,
                finance.outstanding,
                report.lines.map((line) => (
                  <Link
                    key={line.number}
                    className="text-button"
                    to={
                      '/receipt-detail?number=' +
                      encodeURIComponent(line.number)
                    }
                  >
                    {line.number}{' '}
                  </Link>
                )),
              ];
            })}
          />
        </>
      ) : (
        <>
          <label className="field">
            البحث في الإيصالات
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {tab === 'unknown' ? (
            <>
              <h3>الإيصالات غير المحددة</h3>
              <Grid
                head={[
                  'الفئة',
                  'العدد',
                  'الصافي المصرح به',
                  'الإجمالي المبلّغ',
                  'الإجمالي المعاد احتسابه',
                ]}
                rows={[
                  [
                    'أرقام إيصالات غير موجودة',
                    String(unknown.length),
                    sum(unknown.map((r) => r.net)),
                    sum(unknown.map((r) => r.reported)),
                    sum(unknown.map((r) => r.gross)),
                  ],
                  [
                    'إيصالات غير محددة القيمة',
                    String(unspecified.length),
                    sum(unspecified.map((r) => r.net)),
                    sum(unspecified.map((r) => r.reported)),
                    sum(unspecified.map((r) => r.gross)),
                  ],
                ]}
              />
              <p className="empty">
                هذه المبالغ منفصلة عن المطابقة الرئيسية. تسوية واعتماد غير محددة
                القيمة معلقان لحين اعتماد السياسة.
              </p>
              <Filter
                label="جميع الإيصالات غير المحددة"
                value={filter}
                set={setFilter}
                options={[
                  ['number', 'أرقام إيصالات غير موجودة'],
                  ['amount', 'إيصالات غير محددة القيمة'],
                  ['pending', 'قيد المراجعة'],
                  ['reviewed', 'تمت المراجعة'],
                ]}
              />
              <Grid
                head={[
                  'الرقم',
                  'الفئة',
                  'المحصّل',
                  'الإجمالي المبلّغ',
                  'العمولة',
                  'صافي النقد',
                  'الإجمالي المعاد احتسابه',
                  'النتيجة',
                  'المطابقة',
                  'المراجعة',
                ]}
                rows={separate
                  .filter(
                    (r) =>
                      matches(r.number, r.collector) &&
                      (!filter ||
                        (filter === 'number' && r.unknown) ||
                        (filter === 'amount' && !r.unknown) ||
                        (filter === 'pending' && !reviews[r.key]?.length) ||
                        (filter === 'reviewed' && reviews[r.key]?.length)),
                  )
                  .map((r) => [
                    <button
                      className="text-button"
                      onClick={() => {
                        setSelected(r.key);
                        setNote('');
                      }}
                    >
                      {r.number}
                    </button>,
                    r.category,
                    r.collector,
                    r.reported,
                    r.commission,
                    r.net,
                    r.gross,
                    outcomes[r.outcome],
                    r.unknown ? 'UNIDENTIFIED' : 'NOT_APPLICABLE',
                    r.resolved
                      ? 'تم الربط'
                      : reviews[r.key]?.length
                        ? 'تمت المراجعة'
                        : 'قيد المراجعة',
                  ])}
              />
            </>
          ) : (
            <>
              <p>
                المطابقة الرئيسية: {primary.length} إيصال · المتوقع{' '}
                {sum(primary.map((r) => r.receipt.expected))} ج.م · الإجمالي
                المعاد احتسابه {sum(primary.map((r) => r.gross))} ج.م
              </p>
              <Grid
                head={[
                  'رقم الإيصال',
                  'الشهر',
                  'المحصّل',
                  'المتوقع',
                  'العمولة',
                  'الصافي',
                  'الإجمالي',
                  'الفرق',
                  'المطابقة',
                  'الاعتماد',
                ]}
                rows={primary
                  .filter(
                    (r) =>
                      (tab === 'matched'
                        ? r.status === 'MATCHED'
                        : r.status !== 'MATCHED') &&
                      matches(r.receipt.number, r.collector),
                  )
                  .map((r) => [
                    <button
                      className="text-button"
                      onClick={() => {
                        setSelected('receipt:' + r.receipt.number);
                        setNote('');
                      }}
                    >
                      {r.receipt.number}
                    </button>,
                    r.month,
                    r.collector,
                    r.receipt.expected,
                    r.authorized,
                    r.net,
                    r.gross,
                    r.difference,
                    statuses[r.status],
                    statuses[r.approval],
                  ])}
              />
            </>
          )}
          {selected && (
            <section className="work-panel">
              <h3>أدلة الإيصال · {chosen?.number ?? known?.receipt.number}</h3>
              {submission && (
                <p>
                  {submission.at} · مقدّم النتيجة:{' '}
                  {model.people.find((p) => p.id === submission.actor)?.name ??
                    submission.actor}{' '}
                  · {submission.notes}
                </p>
              )}
              {source && (
                <>
                  <p>
                    {model.sources?.[source.file]?.name} · {source.sheet} ·{' '}
                    {source.row}
                  </p>
                  <p>{source.cells.join(' | ')}</p>
                  {model.sources?.[source.file] && (
                    <button
                      className="secondary"
                      onClick={() =>
                        void nativeFiles()
                          .save(
                            'xlsx',
                            Uint8Array.from(
                              atob(model.sources![source.file]!.bytes),
                              (c) => c.charCodeAt(0),
                            ),
                          )
                          .catch((e: unknown) => setNote(String(e)))
                      }
                    >
                      حفظ المصنف الأصلي
                    </button>
                  )}
                </>
              )}
              {known && (
                <p>
                  {known.receipt.cancellation} {known.receipt.notes}
                </p>
              )}
              <Grid
                head={['الوقت', 'المراجع', 'سجل الملاحظات والربط']}
                rows={(reviews[selected] ?? []).map((r) => [
                  r.at,
                  r.actor,
                  r.note,
                ])}
              />
              {canReview && (
                <>
                  <label className="field">
                    ملاحظة المراجعة
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>
                  <div className="choices">
                    <button
                      className="primary"
                      disabled={!note.trim()}
                      onClick={() => {
                        if (
                          run([{ type: 'receipt-review', key: selected, note }])
                        )
                          setNote('');
                      }}
                    >
                      حفظ المراجعة
                    </button>
                    {chosen?.unknown && !chosen.resolved && (
                      <button
                        className="secondary"
                        disabled={!note.trim()}
                        onClick={() => {
                          if (
                            run([
                              {
                                type: 'resolve-result',
                                id: chosen.unknown,
                                note,
                              },
                            ])
                          )
                            setNote('');
                        }}
                      >
                        ربط صريح بالرقم الرسمي نفسه
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
export function MonthlyExport({ model }: { model: Model }) {
  const months = monthsOf(model);
  const [chosen, setChosen] = useState(months[0] ?? ''),
    [message, setMessage] = useState('');
  const sheets = monthlySheets(model, chosen);
  return (
    <section className="work-panel">
      <h2>تصدير السجل الشهري</h2>
      <label className="field">
        شهر التصدير
        <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <p>
        يظهر الاعتماد في أوراق المطابقة والتسويات. تظهر الأرقام غير الموجودة حسب
        شهر تقديم النتيجة.
      </p>
      <Grid
        head={['ورقة العمل', 'عدد الصفوف']}
        rows={sheets.map((s) => [s.name, s.rows.length - 1])}
      />
      <button
        className="primary"
        disabled={!chosen}
        onClick={() =>
          void (async () => {
            try {
              if (await nativeFiles().save('xlsx', await workbookBytes(sheets)))
                setMessage('حُفظ المصنف الشهري محلياً.');
            } catch (e) {
              setMessage(String(e));
            }
          })()
        }
      >
        حفظ مصنف Excel الشهري
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
