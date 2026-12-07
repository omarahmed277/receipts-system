import { useState, type FormEvent, type ReactNode } from 'react';
import {
  HashRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  isSubmissionEligible,
  type CollectionOutcome,
} from '@receipts/financial-engine';
import {
  apply,
  canOperate,
  currentReports,
  evidence,
  fixtures,
  outcomes,
  roleNames,
  type Action,
  type Role,
  type Report,
  type Receipt as ModelReceipt,
  type Model,
} from './model';
import { Extra, extraPages, extraAllowed } from './extra';
import { load, persist } from './storage';
import { saveWorkbook } from './workbooks';
import { MonthlyRegister } from './monthly';
import './workspace.css';

const pages = [
  ['/', 'نظرة عامة', '◈'],
  ['/batches', 'دفعات التحصيل', '▤'],
  ['/receipts', 'الإيصالات', '▧'],
  ['/receiving', 'الاستلام', '↓'],
  ['/accounting', 'المراجعة المالية', '≋'],
  ['/approval', 'الاعتماد', '✓'],
  ['/reports', 'التقارير', '▥'],
  ['/history', 'سجل العمليات', '◷'],
  ['/settings', 'الإعدادات', '⚙'],
  ...extraPages,
] as const;
const blockerNames: Record<string, string> = {
  CURRENT_ACCOUNTANT_REVIEW_REQUIRED: 'يلزم اعتماد مراجعة المحاسب الحالية',
  UNREVIEWED_SETTLEMENTS: 'توجد دفعات نقدية لم تُراجع',
  OUTSTANDING_BALANCE: 'يوجد رصيد مستحق',
  OVERPAYMENT: 'المبالغ المؤكدة تتجاوز المستحق',
  PHYSICAL_RECEIPTS_MISSING: 'أصول إيصالات لم تُستلم',
  BLOCKING_DISCREPANCIES: 'توجد فروق مانعة للاعتماد',
};
const reportNames = {
  SUBMITTED: 'مرسل',
  APPROVED: 'معتمد',
  REOPENED: 'قيد التصحيح',
};
const settlementNames = {
  UNPAID: 'غير مسدد',
  PARTIALLY_PAID: 'مسدد جزئياً',
  FULLY_PAID: 'مسدد بالكامل',
  OVERPAID: 'سداد زائد',
};
export function cairoDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
const money = (value: string) => (
  <span className="amount">
    <bdi>{value}</bdi> <small>ج.م</small>
  </span>
);
const required = (form: FormData, key: string) => String(form.get(key) ?? '');
function Fields({
  children,
  onSubmit,
  label,
}: {
  children: ReactNode;
  onSubmit: (form: FormData) => boolean;
  label: string;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (onSubmit(new FormData(event.currentTarget)))
      event.currentTarget.reset();
  }
  return (
    <form className="fields" onSubmit={submit}>
      {children}
      <button className="primary">{label}</button>
    </form>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Cards({ items }: { items: [string, ReactNode, string?][] }) {
  return (
    <div className="metric-grid">
      {items.map(([label, value, hint]) => (
        <section className="metric" key={label}>
          <p>{label}</p>
          <strong>{value}</strong>
          {hint && <small>{hint}</small>}
        </section>
      ))}
    </div>
  );
}
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="work-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ column: number; reverse: boolean }>();
  const pageSize = 35;
  const max = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const current = Math.min(max, page);
  if (!rows.length) return <p className="empty">لا توجد سجلات مطابقة.</p>;
  const text = (value: ReactNode): string =>
    typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const ordered = sort
    ? [...rows].sort(
        (a, b) =>
          text(a[sort.column]).localeCompare(text(b[sort.column]), 'ar', {
            numeric: true,
          }) * (sort.reverse ? -1 : 1),
      )
    : rows;
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {head.map((label, column) => (
                <th
                  key={label}
                  scope="col"
                  aria-sort={
                    sort?.column === column
                      ? sort.reverse
                        ? 'descending'
                        : 'ascending'
                      : 'none'
                  }
                >
                  <button
                    onClick={() => {
                      setPage(0);
                      setSort({
                        column,
                        reverse: sort?.column === column && !sort.reverse,
                      });
                    }}
                  >
                    {label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordered
              .slice(current * pageSize, current * pageSize + pageSize)
              .map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {max > 0 && (
        <div className="choices no-print">
          <button
            className="secondary"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            السابق
          </button>
          <span>
            {rows.length} سجل · {current + 1}/{max + 1}
          </span>
          <button
            className="secondary"
            disabled={current === max}
            onClick={() => setPage(current + 1)}
          >
            التالي
          </button>
        </div>
      )}
    </>
  );
}
function Chip({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'red';
}) {
  return <span className={'chip ' + tone}>{children}</span>;
}
function RoleNote({ role }: { role: Role }) {
  return (
    <p className="empty">
      لتجربة هذا الإجراء اختر دور {roleNames[role]} من القائمة العلوية.
    </p>
  );
}

function App() {
  const [today] = useState(cairoDate);
  const [initial] = useState(() => {
    try {
      return { model: load(today), error: '' };
    } catch {
      return {
        model: fixtures(today),
        error:
          'تعذرت قراءة البيانات المحفوظة. تم فتح البيانات الاصطناعية في الذاكرة.',
      };
    }
  });
  const [model, setModel] = useState(initial.model);
  const [signedIn, setSignedIn] = useState(false);
  const [actor, setActor] = useState('C-1');
  const [collapsed, setCollapsed] = useState(false);
  const [dark, setDark] = useState(
    () => localStorage.getItem('receipt-prototype-theme') === 'dark',
  );
  const [globalQuery, setGlobalQuery] = useState('');
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>('ADMIN');
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(
    initial.error ? { error: true, text: initial.error } : null,
  );
  const [batch, setBatch] = useState('B-241');
  const [number, setNumber] = useState('000147');
  const [reportId, setReportId] = useState('R-031');
  const [historicalKey, setHistoricalKey] = useState('');
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string[]>([]);
  const location = useLocation();
  const fieldRole = role === 'COLLECTOR' || role === 'SUPERVISOR';
  const readable = (r: ModelReceipt) =>
    !fieldRole ||
    r.holderId === actor ||
    (role === 'SUPERVISOR' &&
      model.people.some((p) => p.id === r.holderId && p.supervisor === actor));
  const shownReceipts = model.receipts.filter(readable);
  const allowPage = (href: string) =>
    !fieldRole ||
    [
      '/receipts',
      '/batches',
      '/assignments',
      '/import',
      '/custody',
      '/receipt-detail',
      '/notifications',
    ].includes(href);
  const activePage = pages.find(([href]) => href === location.pathname);
  const reports = currentReports(model);
  const report = reports.find((r) => r.id === reportId) ?? reports[0];
  const historical =
    model.reports.find((r) => r.id + '/' + r.revision === historicalKey) ??
    report;
  const display = evidence(model, report!);
  const outstanding = reports.filter(
    (r) => evidence(model, r).finance.outstanding !== '0',
  ).length;
  const pending = model.receipts.filter(
    (r) =>
      !r.received && (r.outcome === 'CANCELLED' || r.outcome === 'RETURNED'),
  );
  const overdue = (r: (typeof model.receipts)[number]) =>
    !isSubmissionEligible(r.outcome) &&
    (model.batches.find((b) => b.id === r.batch)?.deadline ?? today) < today;
  const claimed = new Set(reports.flatMap((r) => r.lines.map((l) => l.number)));
  const submitRows = shownReceipts.filter(
    (r) =>
      r.batch === batch &&
      !claimed.has(r.number) &&
      r.holder &&
      isSubmissionEligible(r.outcome),
  );
  function notify(error: boolean, text: string) {
    setStatus({ error, text });
  }
  function commit(
    change: (draft: Model) => void,
    label: string,
    reference = '—',
  ) {
    try {
      const draft = structuredClone(model);
      change(draft);
      draft.history.unshift({
        action: label,
        reference,
        role,
        at: new Date().toISOString(),
      });
      persist(draft);
      setModel(draft);
      notify(false, 'تم تسجيل العملية في مساحة التجربة.');
      return true;
    } catch (error) {
      notify(
        true,
        error instanceof Error ? error.message : 'تعذر إتمام العملية.',
      );
      return false;
    }
  }
  function run(actions: Action[], newBatch = false) {
    try {
      let draft = model,
        created = '';
      for (const original of actions) {
        const action =
          newBatch && original.type === 'receipt'
            ? { ...original, batch: created }
            : original;
        draft = apply(
          draft,
          role,
          action,
          new Date().toISOString(),
          fieldRole ? actor : role,
        );
        if (newBatch && original.type === 'batch')
          created = draft.batches.at(-1)?.id ?? '';
      }
      persist(draft);
      setModel(draft);
      if (created) setBatch(created);
      notify(false, 'تم تسجيل العملية في مساحة التجربة.');
      return true;
    } catch (error) {
      notify(
        true,
        error instanceof Error ? error.message : 'تعذر إتمام العملية.',
      );
      return false;
    }
  }
  function execute(action: Action) {
    return run([action]);
  }
  function changeRole(next: Role) {
    setRole(next);
    setActor(next === 'SUPERVISOR' ? 'S-1' : 'C-1');
    setStatus(null);
    if (next === 'COLLECTOR' || next === 'SUPERVISOR') navigate('/receipts');
  }
  const batchSelect = (
    <Field label="الدفعة">
      <select
        name="activeBatch"
        value={batch}
        onChange={(e) => {
          setBatch(e.target.value);
          setSelection([]);
        }}
      >
        {model.batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const reportSelect = (
    <Field label="التقرير الجزئي">
      <select value={report?.id} onChange={(e) => setReportId(e.target.value)}>
        {reports.map((r) => (
          <option key={r.id} value={r.id}>
            {r.id} · {reportNames[r.status]}
          </option>
        ))}
      </select>
    </Field>
  );
  const reportSummary = (r: Report) => {
    const { finance } = evidence(model, r);
    return (
      <Cards
        items={[
          ['إجمالي التحصيل', money(finance.gross)],
          ['العمولة المعتمدة', money(finance.commission)],
          ['صافي المستحق', money(finance.net)],
          [
            'رصيد التسوية',
            money(finance.outstanding),
            settlementNames[finance.settlementState],
          ],
        ]}
      />
    );
  };
  const paymentTable = (
    <Table
      head={['رقم الدفعة', 'الدافع', 'تاريخ الاستلام', 'المبلغ', 'المراجعة']}
      rows={display.payments.map((p) => [
        <bdi>{p.id}</bdi>,
        p.payer,
        <bdi>{p.date}</bdi>,
        money(p.amount),
        p.reviewed ? (
          <Chip tone="green">مؤكدة</Chip>
        ) : role === 'ACCOUNTANT' && report?.status === 'SUBMITTED' ? (
          <button
            className="secondary"
            onClick={() => execute({ type: 'review-payment', id: p.id })}
          >
            تأكيد الدفعة
          </button>
        ) : (
          <Chip tone="amber">بانتظار المراجعة</Chip>
        ),
      ])}
    />
  );
  const lines = (
    <Table
      head={[
        'رقم الإيصال',
        'النتيجة',
        'الإجمالي',
        'العمولة قبل التقريب',
        'العمولة المقرّبة',
        'العمولة المعتمدة',
        'سبب التعديل',
      ]}
      rows={(report?.lines ?? []).map((l) => [
        <bdi>{l.number}</bdi>,
        outcomes[l.outcome],
        money(l.gross),
        money(l.calculated),
        money(l.rounded),
        money(l.authorized),
        l.reason ?? '—',
      ])}
    />
  );
  if (!signedIn)
    return (
      <div className={'prototype-login ' + (dark ? 'dark' : '')} dir="rtl">
        <section className="work-panel">
          <p>النموذج التفاعلي V4.2 · بيانات اصطناعية</p>
          <h1>إدارة الإيصالات</h1>
          <Field label="الدور التجريبي">
            <select
              value={role}
              onChange={(e) => changeRole(e.target.value as Role)}
            >
              {Object.entries(roleNames)
                .filter(([key]) =>
                  model.accounts.some((a) => a.role === key && a.enabled),
                )
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </Field>
          <button
            className="primary"
            disabled={!model.accounts.some((a) => a.role === role && a.enabled)}
            onClick={() => {
              setSignedIn(true);
              navigate(fieldRole ? '/receipts' : '/');
            }}
          >
            دخول النموذج
          </button>
        </section>
      </div>
    );
  return (
    <div
      className={
        'preview-app ' +
        (dark ? 'prototype-dark ' : '') +
        (collapsed ? 'collapsed' : '')
      }
      dir="rtl"
    >
      <aside className="work-sidebar">
        <div className="work-brand">
          <div className="brand-mark">◈</div>
          <div>
            <strong>{model.institution}</strong>
            <small>إدارة التحصيل والتسوية</small>
          </div>
        </div>
        <button
          className="sidebar-toggle"
          aria-label="طي أو توسيع القائمة"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? '»' : '«'}
        </button>
        <nav aria-label="مساحات العمل">
          {pages
            .filter(([href]) => allowPage(href) && extraAllowed(href, role))
            .map(([href, label, icon]) => (
              <NavLink
                key={href}
                end={href === '/'}
                to={href}
                onClick={() => {
                  setStatus(null);
                  setQuery('');
                }}
              >
                <span aria-hidden="true">{icon}</span>
                <span className="nav-label">{label}</span>
              </NavLink>
            ))}
        </nav>
        <footer>
          V4.2 <span>بيئة التجربة المحلية</span>
        </footer>
      </aside>
      <div className="work-content">
        <header className="work-top">
          <div>
            <small>مساحة المؤسسة</small>
            <div className="work-title">{activePage?.[1] ?? 'نظرة عامة'}</div>
          </div>
          <Field label="الدور التجريبي">
            <select
              value={role}
              onChange={(e) => {
                changeRole(e.target.value as Role);
              }}
            >
              {Object.entries(roleNames)
                .filter(([value]) =>
                  model.accounts.some((a) => a.role === value && a.enabled),
                )
                .map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
            </select>
          </Field>
          {fieldRole && (
            <Field label="هوية المحاكاة">
              <select value={actor} onChange={(e) => setActor(e.target.value)}>
                {model.people
                  .filter((p) => p.role === role)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <form
            className="global-search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate('/receipts');
              setQuery(globalQuery);
            }}
          >
            <input
              aria-label="بحث شامل عن إيصال"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="رقم الإيصال أو المكلّف"
            />
            <button className="secondary">بحث</button>
          </form>
          <button
            className="secondary"
            onClick={() => {
              localStorage.setItem(
                'receipt-prototype-theme',
                dark ? 'light' : 'dark',
              );
              setDark(!dark);
            }}
          >
            المظهر
          </button>
          <button className="secondary" onClick={() => setSignedIn(false)}>
            خروج
          </button>
        </header>
        <main className="work-main">
          <div className="fixture-banner">
            <strong>بيانات اصطناعية · وضع المعاينة</strong>
            <span>
              البيانات محفوظة في مساحة النموذج على هذا الجهاز. لا توجد خدمات
              خارجية متصلة.
            </span>
          </div>
          {status && (
            <p
              className={'work-message ' + (status.error ? 'error' : 'success')}
              role={status.error ? 'alert' : 'status'}
            >
              {status.text}
            </p>
          )}
          {allowPage(location.pathname) ? (
            <Routes>
              <Route
                path="/"
                element={
                  <>
                    <div className="section-head">
                      <div>
                        <h1>لوحة التحصيل</h1>
                        <p>متابعة الدفعات والإيصالات والمبالغ المستحقة.</p>
                      </div>
                      <bdi>{today}</bdi>
                    </div>
                    <Cards
                      items={[
                        ['دفعات التحصيل', model.batches.length],
                        [
                          'إيصالات متأخرة',
                          model.receipts.filter(overdue).length,
                          'وفق الموعد المحدد لكل دفعة',
                        ],
                        ['أصول بانتظار الاستلام', pending.length],
                        ['تقارير برصيد قائم', outstanding],
                      ]}
                    />
                    <Panel title="حالة الإيصالات">
                      <div className="outcomes-grid">
                        {Object.entries(outcomes).map(([key, label]) => (
                          <div key={key}>
                            <span>{label}</span>
                            <strong>
                              {
                                model.receipts.filter((r) => r.outcome === key)
                                  .length
                              }
                            </strong>
                          </div>
                        ))}
                      </div>
                    </Panel>
                    <Panel title="متابعة الدفعات">
                      <Table
                        head={[
                          'الدفعة',
                          'الموعد النهائي',
                          'الإيصالات',
                          'المتأخرة',
                          'جاهزية الإغلاق',
                        ]}
                        rows={model.batches.map((b) => {
                          const rows = model.receipts.filter(
                            (r) => r.batch === b.id,
                          );
                          const complete =
                            rows.length > 0 &&
                            rows.every((r) =>
                              reports.some(
                                (s) =>
                                  s.status === 'APPROVED' &&
                                  s.lines.some((l) => l.number === r.number),
                              ),
                            );
                          return [
                            <NavLink
                              to="/batches"
                              onClick={() => setBatch(b.id)}
                            >
                              {b.name}
                            </NavLink>,
                            <bdi>{b.deadline}</bdi>,
                            rows.length,
                            rows.filter(overdue).length,
                            complete ? (
                              <Chip tone="green">جاهزة للإغلاق</Chip>
                            ) : (
                              <Chip tone="amber">توجد إيصالات غير معتمدة</Chip>
                            ),
                          ];
                        })}
                      />
                    </Panel>
                  </>
                }
              />
              <Route
                path="/batches"
                element={
                  <>
                    <Panel title="إدارة الدفعات">
                      {batchSelect}
                      <Table
                        head={[
                          'الدفعة',
                          'تاريخ البداية',
                          'الموعد النهائي',
                          'المدة بالأيام',
                          'المتبقي بالأيام',
                        ]}
                        rows={model.batches.map((b) => [
                          b.name,
                          <bdi>{b.start}</bdi>,
                          <bdi>{b.deadline}</bdi>,
                          (Date.parse(b.deadline) - Date.parse(b.start)) /
                            86400000,
                          <bdi>
                            {(Date.parse(b.deadline) - Date.parse(today)) /
                              86400000}
                          </bdi>,
                        ])}
                      />
                      {canOperate(role) ? (
                        <Fields
                          label="إنشاء دفعة"
                          onSubmit={(f) =>
                            execute({
                              type: 'batch',
                              name: required(f, 'name'),
                              start: required(f, 'start'),
                              deadline: required(f, 'end'),
                            })
                          }
                        >
                          <Field label="اسم الدفعة">
                            <input name="name" required />
                          </Field>
                          <Field label="بداية التحصيل">
                            <input name="start" type="date" required />
                          </Field>
                          <Field label="آخر موعد للتحصيل">
                            <input name="end" type="date" required />
                          </Field>
                        </Fields>
                      ) : (
                        <RoleNote role="OPERATIONS" />
                      )}
                    </Panel>
                    {canOperate(role) && (
                      <Panel title="تعديل الدفعة المحددة">
                        <Fields
                          key={batch}
                          label="حفظ اسم الدفعة"
                          onSubmit={(f) =>
                            execute({
                              type: 'batch-edit',
                              id: batch,
                              name: required(f, 'name'),
                            })
                          }
                        >
                          <Field label="اسم الدفعة الجديد">
                            <input
                              name="name"
                              required
                              defaultValue={
                                model.batches.find((b) => b.id === batch)?.name
                              }
                            />
                          </Field>
                        </Fields>
                        <p className="empty">
                          يُحدد الموعد عند إنشاء الدفعة. تعديل الموعد القائم معطّل
                          حتى اعتماد صلاحية التمديد.
                        </p>
                      </Panel>
                    )}
                    <Panel title="إرسال تقرير جزئي">
                      {!submitRows.length ? (
                        <p className="empty">
                          لا توجد إيصالات مؤهلة وغير مرسلة في هذه الدفعة.
                        </p>
                      ) : (
                        <div className="choices">
                          {submitRows.map((r) => (
                            <label key={r.number}>
                              <input
                                type="checkbox"
                                checked={selection.includes(r.number)}
                                onChange={(e) =>
                                  setSelection(
                                    e.target.checked
                                      ? [...selection, r.number]
                                      : selection.filter((n) => n !== r.number),
                                  )
                                }
                              />
                              <bdi>{r.number}</bdi> {outcomes[r.outcome]}
                            </label>
                          ))}
                        </div>
                      )}
                      <button
                        className="primary"
                        disabled={
                          (!canOperate(role) && !fieldRole) || !selection.length
                        }
                        onClick={() => {
                          if (
                            execute({
                              type: 'submit',
                              batch,
                              numbers: selection,
                            })
                          )
                            setSelection([]);
                        }}
                      >
                        إرسال الإيصالات المحددة
                      </button>
                    </Panel>
                  </>
                }
              />
              <Route
                path="/receipts"
                element={
                  <>
                    <MonthlyRegister
                      model={model}
                      receipts={shownReceipts}
                      query={query}
                      setQuery={setQuery}
                      select={(number) => {
                        setNumber(number);
                        navigate(
                          '/receipt-detail?number=' +
                            encodeURIComponent(number),
                        );
                      }}
                    />
                    {canOperate(role) || fieldRole ? (
                      <div className="two-panels">
                        <Panel title="تسجيل إيصال رسمي">
                          <Fields
                            label="حفظ الإيصال"
                            onSubmit={(f) =>
                              execute({
                                type: 'receipt',
                                batch: required(f, 'batch'),
                                number: required(f, 'number'),
                                expected: required(f, 'amount') || null,
                                official: {
                                  donor: required(f, 'donor'),
                                  address: required(f, 'address'),
                                  delivery: required(f, 'delivery'),
                                },
                              })
                            }
                          >
                            <Field label="الدفعة">
                              <select name="batch">
                                {model.batches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name}
                                  </option>
                                ))}
                              </select>
                            </Field>
                            <Field label="رقم الإيصال">
                              <input name="number" required dir="ltr" />
                            </Field>
                            <Field label="اسم المتبرع">
                              <input name="donor" />
                            </Field>
                            <Field label="العنوان">
                              <input name="address" />
                            </Field>
                            <Field label="تاريخ تسليمة">
                              <input
                                name="delivery"
                                type="date"
                                required
                                defaultValue={today}
                              />
                            </Field>
                            <Field label="المبلغ المتوقع">
                              <input
                                name="amount"
                                inputMode="decimal"
                                dir="ltr"
                              />
                            </Field>
                          </Fields>
                        </Panel>
                        <Panel title="الإسناد ونتيجة التحصيل">
                          <Field label="الإيصال">
                            <select
                              name="selectedReceipt"
                              value={number}
                              onChange={(e) => setNumber(e.target.value)}
                            >
                              {shownReceipts.map((r) => (
                                <option key={r.number}>{r.number}</option>
                              ))}
                            </select>
                          </Field>
                          <Fields
                            label="إسناد الإيصال"
                            onSubmit={(f) =>
                              execute({
                                type: 'assign',
                                number,
                                holder: required(f, 'holder'),
                              })
                            }
                          >
                            <Field label="اسم المكلّف">
                              <input name="holder" required />
                            </Field>
                          </Fields>
                          <Fields
                            label="تسجيل النتيجة"
                            onSubmit={(f) =>
                              execute({
                                type: 'outcome',
                                number,
                                outcome: required(
                                  f,
                                  'outcome',
                                ) as CollectionOutcome,
                                next: required(f, 'next') || null,
                                cancellation: required(f, 'cancellation'),
                                notes: required(f, 'notes'),
                                gross: required(f, 'gross') || null,
                              })
                            }
                          >
                            <Field label="النتيجة">
                              <select name="outcome">
                                {Object.entries(outcomes).map(
                                  ([key, label]) => (
                                    <option key={key} value={key}>
                                      {label}
                                    </option>
                                  ),
                                )}
                              </select>
                            </Field>
                            <Field label="إجمالي التحصيل الفعلي (للمحصّل)">
                              <input
                                name="gross"
                                dir="ltr"
                                inputMode="decimal"
                              />
                            </Field>
                            <Field label="سبب الإلغاء">
                              <input name="cancellation" />
                            </Field>
                            <Field label="ملاحظات">
                              <textarea name="notes" />
                            </Field>
                            <Field label="موعد المتابعة (للتأجيل)">
                              <input type="date" name="next" />
                            </Field>
                          </Fields>
                        </Panel>
                      </div>
                    ) : (
                      <RoleNote role="OPERATIONS" />
                    )}
                  </>
                }
              />
              <Route
                path="/receiving"
                element={
                  <>
                    <Panel title="استلام النقد">
                      {reportSelect}
                      {report && reportSummary(report)}
                      {role === 'RECEIVER' ? (
                        <Fields
                          label="تسجيل دفعة نقدية"
                          onSubmit={(f) =>
                            execute({
                              type: 'receive',
                              report: report!.id,
                              payer: required(f, 'payer'),
                              date: required(f, 'date'),
                              amount: required(f, 'amount'),
                            })
                          }
                        >
                          <Field label="اسم الدافع">
                            <input name="payer" required />
                          </Field>
                          <Field label="تاريخ الاستلام">
                            <input
                              type="date"
                              name="date"
                              defaultValue={today}
                              required
                            />
                          </Field>
                          <Field label="المبلغ المستلم">
                            <input
                              name="amount"
                              inputMode="decimal"
                              dir="ltr"
                              required
                            />
                          </Field>
                        </Fields>
                      ) : (
                        <RoleNote role="RECEIVER" />
                      )}
                      {paymentTable}
                    </Panel>
                    <Panel title="استلام أصول الإيصالات">
                      <Table
                        head={[
                          'رقم الإيصال',
                          'الدفعة',
                          'النتيجة',
                          'إجراء الاستلام',
                        ]}
                        rows={pending.map((r) => [
                          <bdi>{r.number}</bdi>,
                          r.batch,
                          outcomes[r.outcome],
                          role === 'RECEIVER' ? (
                            <button
                              className="secondary"
                              onClick={() =>
                                execute({ type: 'custody', number: r.number })
                              }
                            >
                              تأكيد استلام الأصل
                            </button>
                          ) : (
                            <Chip tone="amber">بانتظار الاستلام</Chip>
                          ),
                        ])}
                      />
                    </Panel>
                  </>
                }
              />
              <Route
                path="/accounting"
                element={
                  <>
                    <Panel title="مراجعة التقارير والتسوية">
                      <NavLink to="/reconciliation">
                        فتح مساحة المحاسب والمطابقة حسب الإيصال
                      </NavLink>
                      {reportSelect}
                      {report && reportSummary(report)}
                      {lines}
                      {report?.status === 'SUBMITTED' &&
                        (role === 'ACCOUNTANT' || role === 'ADMIN') && (
                          <Fields
                            label="تسجيل تعديل العمولة"
                            onSubmit={(f) =>
                              execute({
                                type: 'commission',
                                report: report.id,
                                number: required(f, 'receipt'),
                                amount: required(f, 'amount'),
                                reason: required(f, 'reason'),
                              })
                            }
                          >
                            <Field label="الإيصال المحصّل">
                              <select name="receipt">
                                {report.lines
                                  .filter((l) => l.outcome === 'COLLECTED')
                                  .map((l) => (
                                    <option key={l.number}>{l.number}</option>
                                  ))}
                              </select>
                            </Field>
                            <Field label="قيمة العمولة">
                              <input
                                name="amount"
                                inputMode="decimal"
                                dir="ltr"
                                required
                              />
                            </Field>
                            <Field label="سبب التعديل">
                              <input name="reason" required />
                            </Field>
                          </Fields>
                        )}
                    </Panel>
                    <Panel title="مراجعة التسوية">
                      {paymentTable}
                      {role === 'ACCOUNTANT' &&
                      report?.status === 'SUBMITTED' ? (
                        <button
                          className="primary"
                          onClick={() =>
                            execute({ type: 'review', report: report.id })
                          }
                        >
                          تسجيل مراجعة المحاسب
                        </button>
                      ) : (
                        <RoleNote role="ACCOUNTANT" />
                      )}
                    </Panel>
                  </>
                }
              />
              <Route
                path="/approval"
                element={
                  <>
                    <Panel title="جاهزية الاعتماد">
                      {reportSelect}
                      {report && reportSummary(report)}
                      {report?.status === 'SUBMITTED' && (
                        <div className="choices">
                          {display.blockers.length ? (
                            display.blockers.map((key) => (
                              <Chip key={key} tone="amber">
                                {blockerNames[key]}
                              </Chip>
                            ))
                          ) : (
                            <Chip tone="green">جاهز للاعتماد</Chip>
                          )}
                        </div>
                      )}
                      {role === 'ADMIN' && report?.status === 'SUBMITTED' && (
                        <button
                          className="primary"
                          disabled={display.blockers.length > 0}
                          onClick={() =>
                            execute({ type: 'approve', report: report.id })
                          }
                        >
                          اعتماد التقرير
                        </button>
                      )}
                      {role === 'ADMIN' && report?.status === 'APPROVED' && (
                        <Fields
                          label="إعادة فتح التقرير"
                          onSubmit={(f) =>
                            execute({
                              type: 'reopen',
                              report: report.id,
                              reason: required(f, 'reason'),
                            })
                          }
                        >
                          <Field label="سبب إعادة الفتح">
                            <input name="reason" required />
                          </Field>
                        </Fields>
                      )}
                      {canOperate(role) && report?.status === 'REOPENED' && (
                        <Fields
                          label="حفظ ملاحظة التصحيح"
                          onSubmit={(f) =>
                            execute({
                              type: 'correction-note',
                              report: report.id,
                              note: required(f, 'note'),
                            })
                          }
                        >
                          <Field label="ملاحظة التصحيح">
                            <input
                              name="note"
                              required
                              maxLength={500}
                              defaultValue={report.correctionNote}
                            />
                          </Field>
                        </Fields>
                      )}
                      {canOperate(role) && report?.status === 'REOPENED' && (
                        <button
                          className="primary"
                          onClick={() =>
                            execute({ type: 'resubmit', report: report.id })
                          }
                        >
                          إعادة إرسال نسخة التصحيح
                        </button>
                      )}
                    </Panel>
                    <Panel title="حالة إغلاق الدفعات">
                      <Table
                        head={['الدفعة', 'الإيصالات غير المعتمدة', 'الجاهزية']}
                        rows={model.batches.map((b) => {
                          const rows = model.receipts.filter(
                            (r) => r.batch === b.id,
                          );
                          const missing = rows.filter(
                            (r) =>
                              !reports.some(
                                (s) =>
                                  s.status === 'APPROVED' &&
                                  s.lines.some((l) => l.number === r.number),
                              ),
                          ).length;
                          return [
                            b.name,
                            missing,
                            rows.length && missing === 0 ? (
                              <Chip tone="green">جاهزة للإغلاق</Chip>
                            ) : (
                              <Chip tone="amber">مفتوحة</Chip>
                            ),
                          ];
                        })}
                      />
                      <p className="empty">
                        الإغلاق النهائي غير متاح حتى اعتماد جهة الصلاحية.
                      </p>
                    </Panel>
                  </>
                }
              />
              <Route
                path="/reports"
                element={
                  <>
                    <Panel title="نسخ التقارير">
                      <div className="choices no-print">
                        <button
                          className="secondary"
                          onClick={async () => {
                            try {
                              if (
                                await saveWorkbook('تقارير تشغيلية', [
                                  ['التقرير', 'الدفعة', 'النسخة', 'الحالة'],
                                  ...model.reports.map((r) => [
                                    r.id,
                                    r.batch,
                                    String(r.revision),
                                    reportNames[r.status],
                                  ]),
                                ])
                              )
                                notify(false, 'حُفظ التقرير محلياً.');
                            } catch (error) {
                              notify(true, String(error));
                            }
                          }}
                        >
                          تصدير التقارير التشغيلية
                        </button>
                      </div>
                      <Field label="البحث برقم التقرير">
                        <input
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      </Field>
                      <Table
                        head={[
                          'التقرير',
                          'الدفعة',
                          'النسخة',
                          'الحالة',
                          'إجمالي التحصيل',
                          'صافي المستحق',
                        ]}
                        rows={model.reports
                          .filter((r) => !query || r.id.includes(query))
                          .map((r) => {
                            const { finance } = evidence(model, r);
                            return [
                              <button
                                className="text-button"
                                onClick={() =>
                                  setHistoricalKey(r.id + '/' + r.revision)
                                }
                              >
                                <bdi>{r.id}</bdi> · {r.revision}
                              </button>,
                              r.batch,
                              r.revision,
                              <Chip
                                tone={
                                  r.status === 'APPROVED' ? 'green' : 'neutral'
                                }
                              >
                                {reportNames[r.status]}
                              </Chip>,
                              money(finance.gross),
                              money(finance.net),
                            ];
                          })}
                      />
                    </Panel>
                    <Panel
                      title={
                        historical
                          ? 'تفاصيل النسخة ' +
                            historical.revision +
                            ' · ' +
                            historical.id
                          : 'تفاصيل النسخة'
                      }
                    >
                      {historical?.correctionNote && (
                        <p>ملاحظة التصحيح: {historical.correctionNote}</p>
                      )}
                      {historical && (
                        <Table
                          head={[
                            'رقم الإيصال',
                            'النتيجة',
                            'الإجمالي',
                            'العمولة',
                            'سبب التعديل',
                          ]}
                          rows={historical.lines.map((l) => [
                            <bdi>{l.number}</bdi>,
                            outcomes[l.outcome],
                            money(l.gross),
                            money(l.authorized),
                            l.reason ?? '—',
                          ])}
                        />
                      )}
                    </Panel>
                  </>
                }
              />
              <Route
                path="/history"
                element={
                  <Panel title="سجل العمليات">
                    <Field label="البحث في السجل">
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </Field>
                    <Table
                      head={['الإجراء', 'المرجع', 'الدور', 'الوقت (القاهرة)']}
                      rows={model.history
                        .filter(
                          (r) =>
                            !query ||
                            r.reference.includes(query) ||
                            r.action.includes(query),
                        )
                        .map((r) => [
                          r.action,
                          <bdi>{r.reference}</bdi>,
                          roleNames[r.role],
                          new Intl.DateTimeFormat('ar-EG', {
                            timeZone: 'Africa/Cairo',
                            dateStyle: 'short',
                            timeStyle: 'short',
                          }).format(new Date(r.at)),
                        ])}
                    />
                  </Panel>
                }
              />
              <Route
                path="/settings"
                element={
                  <Panel title="إعدادات المعاينة">
                    {role === 'ADMIN' ? (
                      <Fields
                        label="حفظ اسم المؤسسة"
                        onSubmit={(f) =>
                          execute({
                            type: 'settings',
                            institution: required(f, 'name'),
                          })
                        }
                      >
                        <Field label="اسم المؤسسة">
                          <input
                            name="name"
                            defaultValue={model.institution}
                            required
                          />
                        </Field>
                      </Fields>
                    ) : (
                      <RoleNote role="ADMIN" />
                    )}
                    <p className="empty">
                      العملة: الجنيه المصري. المنطقة الزمنية: القاهرة.
                    </p>
                    <button
                      className="secondary"
                      onClick={() => {
                        if (
                          !window.confirm(
                            'استبدال جميع بيانات النموذج بالبيانات الاصطناعية الأصلية؟',
                          )
                        )
                          return;
                        const reset = fixtures(today);
                        persist(reset);
                        setModel(reset);
                        setBatch('B-241');
                        setNumber('000147');
                        setReportId('R-031');
                        setSelection([]);
                        setStatus({
                          error: false,
                          text: 'تمت استعادة البيانات الاصطناعية.',
                        });
                      }}
                    >
                      استعادة بيانات التجربة
                    </button>
                  </Panel>
                }
              />
              {extraPages.map(([path]) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <Extra
                      key={path}
                      path={path}
                      model={model}
                      today={today}
                      role={role}
                      actor={actor}
                      execute={execute}
                      commit={commit}
                      run={run}
                      notify={notify}
                    />
                  }
                />
              ))}
              <Route
                path="*"
                element={
                  <Navigate to={fieldRole ? '/receipts' : '/'} replace />
                }
              />
            </Routes>
          ) : (
            <section className="work-panel">
              <p role="alert">هذه المساحة ليست ضمن نطاق الدور الحالي.</p>
              <NavLink to="/receipts">فتح الإيصالات المسندة</NavLink>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
export default function WindowsPreview() {
  return (
    <HashRouter>
      <App />
    </HashRouter>
  );
}
