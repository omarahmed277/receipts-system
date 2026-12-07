import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  applyFinancial,
  balance,
  cents,
  money,
  newFinance,
} from './v6-finance';
import { changeSecret, localLogin, seedUsers, type LocalUser } from './v6-auth';
import {
  FinancePanel,
  LoginPanel,
  PasswordPanel,
  UsersPanel,
  roleLabels,
} from './v6-panels';
import { apply, outcomes, type Action, type Model } from './model';
import { encode, load, nativeFiles, persist } from './storage';
import { registerRows, subtract, sum } from './register';
import {
  assertMutable,
  localToday,
  monthState,
  monthSummary,
  type InstitutionRole,
} from './institution-model';
import { monthlySheets, statuses, unidentified } from './monthly';
import { WorkbookImport, workbookBytes } from './workbooks';
import { parseIncomingWorkbook } from './incoming-workbook';
import './institution.css';
import './premium.css';
import { BarChart, DataTable as Grid, Drawer, MetricCard } from './premium';
import type { Finance, FinancialCommand } from './v6-finance';

const nav = [
  ['positions', 'المستحقات والالتزامات', '◨'],
  ['projects', 'المشروعات والميزانيات', '▦'],
  ['assets', 'الأصول والممتلكات', '▣'],
  ['treasury', 'الخزائن والحسابات', '▤'],
  ['income', 'الإيرادات', '+'],
  ['expenses', 'المصروفات', '−'],
  ['periods', 'الفترات المحاسبية', '◫'],
  ['reports', 'التقارير المالية', '▥'],
  ['users', 'المستخدمون والصلاحيات', '♙'],
  ['audit', 'سجل العمليات', '≡'],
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
function Dashboard({
  person,
  period,
  summary: s,
  financial,
  month,
  funds,
  events,
  openRecord,
  navigate,
  choose,
  openMonth,
  importWorkbook,
}: {
  person: string;
  period: string;
  summary: Summary;
  financial: boolean;
  month: string;
  funds: Finance;
  events: NonNullable<Model['institutionV5']>['updates'];
  openRecord: (key: string) => void;
  navigate: (page: Page) => void;
  choose: (tab: Tab, status?: string) => void;
  openMonth: () => void;
  importWorkbook?: () => void;
}) {
  const posted = funds.movements.filter((m) => m.date.startsWith(month));
  const total = (kind: string) =>
    posted
      .filter((m) => m.kind === kind)
      .reduce((n, m) => n + cents(m.amount), 0n);
  const income = total('INCOME'),
    expenses = total('EXPENSE');
  const count = (status: string) =>
    s.rows.filter((r) => r.receipt.outcome === status).length;
  const latest = [...events]
    .sort((a, b) => b.payload.submittedAt.localeCompare(a.payload.submittedAt))
    .slice(0, 5);
  return (
    <>
      <section className="v5-hero">
        <div>
          <h2>مرحباً، {person}</h2>
          <p>ملخص المؤسسة لشهر {period}</p>
        </div>
        <div className="v5-inline">
          {importWorkbook && (
            <button className="v5-primary" onClick={importWorkbook}>
              استيراد Excel الرسمي
            </button>
          )}
          <button onClick={openMonth}>فتح السجل الشهري</button>
        </div>
      </section>
      <div className="premium-metrics">
        {financial && (
          <>
            <MetricCard
              label="رصيد الحسابات"
              icon="▤"
              tone="teal"
              value={money(
                funds.accounts.reduce((n, a) => n + balance(funds, a.id), 0n),
              )}
              detail="ج.م · يشمل الأموال المعلّقة"
              onClick={() => navigate('treasury')}
            />
            <MetricCard
              label="الإيرادات المحصّلة"
              icon="↑"
              tone="green"
              value={money(income)}
              detail="ج.م · خلال الفترة"
              onClick={() => navigate('income')}
            />
            <MetricCard
              label="المصروفات المدفوعة"
              icon="↓"
              tone="rose"
              value={money(expenses)}
              detail="ج.م · خلال الفترة"
              onClick={() => navigate('expenses')}
            />
            <MetricCard
              label="رصيد التحصيل"
              icon="≋"
              tone="sky"
              value={s.outstanding}
              detail="ج.م · الإيصالات المعروفة"
              onClick={() => choose('summary')}
            />
            <MetricCard
              label="اعتمادات معلّقة"
              icon="◷"
              tone="amber"
              value={
                funds.records.filter(
                  (r) => r.state === 'PENDING' && r.date.startsWith(month),
                ).length
              }
              onClick={() => navigate('expenses')}
            />
          </>
        )}
        <MetricCard
          label="الإيصالات الرسمية"
          icon="▦"
          tone="sky"
          value={s.rows.length}
          detail={s.open.length + ' مفتوح · ' + s.differences.length + ' بفروق'}
          onClick={() => choose('receipts')}
        />
        {!financial && (
          <MetricCard
            label="إيصالات مفتوحة"
            icon="◷"
            tone="amber"
            value={s.open.length}
            onClick={() => choose('receipts', 'OPEN')}
          />
        )}
      </div>
      <div className="premium-split">
        {financial && (
          <BarChart
            title="الإيرادات مقابل المصروفات"
            currency
            data={[
              { label: 'إيرادات محصّلة', value: income, tone: 'green' },
              { label: 'مصروفات مدفوعة', value: expenses, tone: 'rose' },
            ]}
          />
        )}
        <BarChart
          title="توزيع حالات الإيصالات"
          data={Object.entries(outcomes).map(([key, label]) => ({
            label,
            value: BigInt(count(key)),
            tone:
              key === 'COLLECTED'
                ? 'green'
                : key === 'CANCELLED'
                  ? 'rose'
                  : key === 'DEFERRED'
                    ? 'amber'
                    : 'sky',
          }))}
        />
        <section className="v5-panel">
          <h3>آخر تحديثات الإيصالات</h3>
          {latest.length ? (
            <ul className="premium-feed">
              {latest.map(({ payload: p, official }) => (
                <li key={p.operationId}>
                  <button
                    className="v5-link"
                    onClick={() =>
                      openRecord(
                        official
                          ? 'receipt:' + p.receiptNumber
                          : 'unknown:' + p.operationId,
                      )
                    }
                  >
                    <bdi>{p.receiptNumber}</bdi>
                  </button>
                  <Pill status={p.outcome} />
                  <time>{p.submittedAt.slice(0, 10)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="v5-empty">لا توجد تحديثات محاكاة في هذه الفترة.</p>
          )}
        </section>
        {financial && (
          <section className="v5-panel">
            <h3>آخر الحركات المالية</h3>
            <Grid
              head={['المرجع', 'التاريخ', 'المبلغ']}
              rows={[...posted]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 5)
                .map((m) => [m.reference, m.date, amount(m.amount)])}
            />
          </section>
        )}
      </div>
    </>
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
  const [session, setSession] = useState<{
    username: string;
    expires: number;
  } | null>(null);
  const [loginError, setLoginError] = useState('');
  const [profile, setProfile] = useState(false);
  const [dark, setDark] = useState(
    () => localStorage.getItem('receipt-v6-theme') === 'dark',
  );
  const [notifications, setNotifications] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchText, setSearchText] = useState('');
  useEffect(() => {
    if (!initial.model || initial.model.v6Users) return;
    let active = true;
    void seedUsers()
      .then((users) => {
        if (!active) return;
        const draft = {
          ...initial.model!,
          v6Users: users,
          v6Finance: initial.model!.v6Finance ?? newFinance(),
        };
        persist(draft);
        setModel(draft);
      })
      .catch(() => {
        if (active) setLoginError('تعذر إعداد الحسابات المحلية.');
      });
    return () => {
      active = false;
    };
  }, [initial]);
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(
      () => {
        setSession(null);
        setProfile(false);
        setLoginError('انتهت الجلسة. سجل الدخول مرة أخرى.');
      },
      Math.max(0, session.expires - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [session]);
  const [page, setPage] = useState<Page>('dashboard');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [tab, setTab] = useState<Tab>('receipts');
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [monthOnly, setMonthOnly] = useState(false);
  const [confirmation, setConfirmation] = useState<FinancialCommand | null>(
    null,
  );
  const [sortReconciliation, setSortReconciliation] = useState(false);
  const [selected, setSelected] = useState(''),
    [offset, setOffset] = useState(0);
  const [importing, setImporting] = useState(false);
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
  const activeUser = data.v6Users?.find(
    (u) => u.active && u.username === session?.username,
  );
  const actor = activeUser?.username ?? '';
  const role: InstitutionRole = activeUser?.role ?? 'OPERATIONS';
  const funds = data.v6Finance ?? newFinance();
  const events = data.institutionV5?.updates ?? [];
  const unread = events.filter(
    (event) => !data.v6Read?.[actor]?.includes(event.payload.operationId),
  );
  async function authenticate(username: string, password: string) {
    try {
      const user = await localLogin(data.v6Users ?? [], username, password);
      const draft = structuredClone(data);
      draft.v6Users!.find((u) => u.username === user.username)!.lastLogin =
        new Date().toISOString();
      (draft.v6Finance ??= newFinance()).audit.push({
        action: 'login',
        actor: user.username,
        reference: user.username,
        at: new Date().toISOString(),
        detail: '',
      });
      persist(draft);
      setModel(draft);
      setSession({
        username: user.username,
        expires: Date.now() + 30 * 60_000,
      });
      setPage('dashboard');
      setLoginError('');
      setFeedback({ message: '', error: false });
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : String(e));
    }
  }
  const s = monthSummary(data, month);
  const canEdit = role !== 'ACCOUNTANT',
    accountant = role === 'ACCOUNTANT';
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
    setMonthOnly(false);
    setDateFrom('');
    setDateTo('');
    setQuery('');
    setFilter('');
    setSelected('');
    setOffset(0);
    setImporting(false);
  };
  function go(next: Page) {
    clear();
    setPage(next);
  }
  function postFinancial(command: FinancialCommand) {
    return commit((draft) => {
      draft.v6Finance = applyFinancial(
        draft.v6Finance ?? newFinance(),
        role,
        actor,
        command,
        new Date().toISOString(),
      );
    });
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
      if (!activeUser || !session || session.expires <= Date.now())
        throw new Error('انتهت الجلسة.');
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
  function saveUser(user: LocalUser, action: string) {
    commit((draft) => {
      if (action !== 'change-password' && role !== 'ADMIN')
        throw new Error('إدارة الحسابات متاحة للمدير فقط.');
      if (action === 'change-password' && user.username !== actor)
        throw new Error('حساب غير صالح.');
      const users = draft.v6Users!;
      const index = users.findIndex((u) => u.username === user.username);
      if (action === 'create-user' && index >= 0)
        throw new Error('اسم المستخدم مستخدم.');
      if (index < 0) users.push(user);
      else users[index] = user;
      (draft.v6Finance ??= newFinance()).audit.push({
        action,
        actor,
        reference: user.username,
        at: new Date().toISOString(),
        detail: '',
      });
    });
  }
  async function password(current: string, next: string) {
    try {
      const user = await localLogin(data.v6Users ?? [], actor, current);
      saveUser(await changeSecret(user, next), 'change-password');
    } catch (e) {
      notify(String(e), true);
    }
  }
  function logout() {
    commit((draft) => {
      (draft.v6Finance ??= newFinance()).audit.push({
        action: 'logout',
        actor,
        reference: actor,
        at: new Date().toISOString(),
        detail: '',
      });
    });
    setSession(null);
    setProfile(false);
  }
  if (!activeUser)
    return (
      <LoginPanel
        institution={data.institution}
        ready={!!data.v6Users}
        error={loginError}
        login={authenticate}
      />
    );
  if (activeUser.temporary)
    return (
      <main className="v6-login" dir="rtl">
        <div>
          {feedback.message && <p role="alert">{feedback.message}</p>}
          <PasswordPanel temporary save={password} />
          <button onClick={logout}>تسجيل الخروج</button>
        </div>
      </main>
    );
  function importOfficial(actions: Action[]) {
    return commit((draft) => {
      if (!canEdit) throw new Error('الاستيراد للموظف أو المدير.');
      for (const action of actions) {
        if (action.type === 'source')
          draft.sources = {
            ...draft.sources,
            [action.id]: { name: action.name, bytes: action.bytes },
          };
        if (action.type !== 'receipt') continue;
        const deliveryMonth = action.official?.delivery.slice(0, 7);
        if (
          !action.official ||
          !deliveryMonth ||
          draft.receipts.some((r) => r.number === action.number)
        )
          throw new Error('رقم مكرر أو تاريخ لا ينتمي للشهر المحدد.');
        const batch = 'MONTH-' + deliveryMonth;
        if (!draft.batches.some((b) => b.id === batch))
          draft.batches.push({
            id: batch,
            name: monthLabel(deliveryMonth),
            start: deliveryMonth + '-01',
            deadline: '',
          });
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
      (draft.v6Finance ??= newFinance()).audit.push({
        action: 'workbook-import',
        actor,
        reference: month,
        at: new Date().toISOString(),
        detail: '',
      });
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
        matches(
          r.receipt.number,
          [r.receipt.official?.donor, r.receipt.official?.address]
            .filter(Boolean)
            .join(' '),
        ) &&
        (!dateFrom || r.date >= dateFrom) &&
        (!dateTo || r.date <= dateTo) &&
        (!monthOnly || r.month === month) &&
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
          {page === 'receipts' && (
            <label className="v5-field">
              الشهر المحدد
              <input
                type="checkbox"
                checked={monthOnly}
                onChange={(e) => {
                  setMonthOnly(e.target.checked);
                  setOffset(0);
                }}
              />
            </label>
          )}
          <label className="v5-field">
            تاريخ التسليم من
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setOffset(0);
              }}
            />
          </label>
          <label className="v5-field">
            تاريخ التسليم إلى
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setOffset(0);
              }}
            />
          </label>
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
    const reviewed = (r: Row) =>
      Boolean(data.receiptReviews?.['receipt:' + r.receipt.number]?.length);
    const rows = s.primary.filter(
      (r) =>
        matches(r.receipt.number, r.receipt.official?.donor) &&
        (filter === 'MATCHED'
          ? r.status === 'MATCHED'
          : filter === 'DIFF'
            ? r.status === 'SHORTAGE' || r.status === 'EXCESS'
            : ['MATCHED', 'SHORTAGE', 'EXCESS'].includes(filter)
              ? r.status === filter
              : filter === 'REVIEWED'
                ? reviewed(r)
                : filter === 'UNREVIEWED'
                  ? !reviewed(r)
                  : true),
    );
    if (sortReconciliation)
      rows.sort((a, b) => {
        const diff = subtract(a.gross ?? '0', b.gross ?? '0');
        return diff === '0' ? 0 : diff.startsWith('-') ? -1 : 1;
      });
    const current = Math.min(
      offset,
      Math.max(0, Math.ceil(rows.length / 30) - 1),
    );
    return (
      <>
        <div className="premium-metrics">
          {[
            ['MATCHED', 'مطابق', 'green'],
            ['SHORTAGE', 'عجز', 'rose'],
            ['EXCESS', 'زيادة', 'sky'],
            ['UNREVIEWED', 'بانتظار المراجعة', 'amber'],
          ].map(([key, label, tone]) => (
            <MetricCard
              key={key}
              label={label!}
              tone={tone!}
              icon="≋"
              value={
                s.primary.filter((r) =>
                  key === 'UNREVIEWED' ? !reviewed(r) : r.status === key,
                ).length
              }
              onClick={() => {
                setFilter(key!);
                setOffset(0);
              }}
            />
          ))}
        </div>
        <div className="v5-inline">
          {queryField}
          <label className="v5-field">
            المطابقة
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">جميع النتائج المالية</option>
              <option value="MATCHED">الإيصالات المطابقة</option>
              <option value="DIFF">الإيصالات غير المطابقة</option>
              <option value="SHORTAGE">عجز</option>
              <option value="EXCESS">زيادة</option>
              <option value="REVIEWED">تمت المراجعة</option>
              <option value="UNREVIEWED">بانتظار المراجعة</option>
            </select>
          </label>
          <button
            aria-pressed={sortReconciliation}
            onClick={() => setSortReconciliation(!sortReconciliation)}
          >
            ترتيب حسب الإجمالي
          </button>
        </div>
        <p>
          الإجمالي المعاد · <bdi>{amount(sum(rows.map((r) => r.gross)))}</bdi>
        </p>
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
          rows={rows
            .slice(current * 30, current * 30 + 30)
            .map((r) => [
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
        <div className="v5-inline">
          <span>{rows.length} نتيجة</span>
          <button disabled={!current} onClick={() => setOffset(current - 1)}>
            السابق
          </button>
          <button
            disabled={(current + 1) * 30 >= rows.length}
            onClick={() => setOffset(current + 1)}
          >
            التالي
          </button>
        </div>
      </>
    );
  };
  const unknown = () => {
    const rows = unidentified(data, s.rows, month);
    return (
      <>
        <div className="v5-tabs">
          <button
            aria-pressed={filter !== 'UNSPECIFIED_EXPECTED_AMOUNT'}
            onClick={() => setFilter('UNKNOWN_RECEIPT_NUMBER')}
          >
            أرقام غير موجودة · {s.unknown.length}
          </button>
          <button
            aria-pressed={filter === 'UNSPECIFIED_EXPECTED_AMOUNT'}
            onClick={() => setFilter('UNSPECIFIED_EXPECTED_AMOUNT')}
          >
            قيمة متوقعة غير محددة · {s.unspecified.length}
          </button>
        </div>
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
    <section className="v5-panel">
      <p>
        {s.rows.length} إيصال رسمي · {s.open.length} مفتوح
      </p>
      {role !== 'OPERATIONS' && (
        <>
          <Insights s={s} choose={choose} />
          <button onClick={() => go('periods')}>
            مراجعة وإقفال الفترة المحاسبية
          </button>
        </>
      )}
    </section>
  );
  const details = () => {
    const receipt = selectedRow?.receipt;
    const result = receipt?.result ?? selectedUnknown;
    const rowMonth =
      selectedRow?.month ?? selectedUnknown?.at.slice(0, 7) ?? month;
    const locked = Boolean(monthState(data, rowMonth).closed);
    const receipts =
      funds.receiptReceipts?.filter((r) => r.key === selected) ?? [];
    const paid = receipts.reduce((sum, r) => sum + cents(r.amount), 0n);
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
        {result?.outcome === 'COLLECTED' && (
          <section className="v5-panel">
            <h3>الاستلام الفعلي · {money(paid)} ج.م</h3>
            {selectedUnknown && (
              <p>الأموال المستلمة لهذا الرقم تُحفظ كأموال معلقة في الخزينة.</p>
            )}
            <Form
              label="تسجيل استلام فعلي"
              submit={(f) =>
                commit((draft) => {
                  const value = field(f, 'amount');
                  const net = selectedRow?.net ?? selectedUnknown?.net;
                  if (net != null && /^\d+(\.\d+)?$/.test(net)) {
                    const [whole, fraction = ''] = net.split('.');
                    const maximum =
                      BigInt(whole!) * 100n +
                      BigInt(fraction.padEnd(2, '0').slice(0, 2));
                    if (paid + cents(value) > maximum)
                      throw new Error('الاستلام يتجاوز صافي التحصيل المسجل.');
                  }
                  draft.v6Finance = applyFinancial(
                    draft.v6Finance ?? newFinance(),
                    role,
                    actor,
                    {
                      type: 'receipt-cash',
                      key: selected,
                      suspense: !!selectedUnknown,
                      account: field(f, 'account'),
                      amount: value,
                      date: field(f, 'date'),
                      reference: field(f, 'reference'),
                      note: field(f, 'note'),
                    },
                    new Date().toISOString(),
                  );
                })
              }
            >
              <label>
                حساب الاستلام
                <select name="account" required>
                  <option value="">اختر حساباً</option>
                  {funds.accounts
                    .filter((a) => !a.archived)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                المبلغ
                <input name="amount" required inputMode="decimal" />
              </label>
              <label>
                التاريخ
                <input name="date" type="date" required defaultValue={today} />
              </label>
              <label>
                مرجع فريد
                <input name="reference" required />
              </label>
              <label>
                الدافع وطريقة الدفع
                <input name="note" required />
              </label>
            </Form>
            {receipt?.expected === null &&
              role === 'ADMIN' &&
              (funds.unspecifiedApprovals?.[selected] ? (
                <p>معتمد مالياً</p>
              ) : (
                <Form
                  label="اعتماد إيصال غير محدد القيمة"
                  submit={(f) =>
                    commit((draft) => {
                      if (!reviewNotes.length || paid === 0n)
                        throw new Error(
                          'يلزم توثيق المراجعة والاستلام الفعلي أولاً.',
                        );
                      draft.v6Finance = applyFinancial(
                        draft.v6Finance ?? newFinance(),
                        role,
                        actor,
                        {
                          type: 'approve-unspecified',
                          key: selected,
                          note: field(f, 'note'),
                        },
                        new Date().toISOString(),
                      );
                    })
                  }
                >
                  <label>
                    سبب الاعتماد
                    <input name="note" required />
                  </label>
                </Form>
              ))}
          </section>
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
        {(accountant ||
          (role === 'OPERATIONS' && receipt?.expected === null)) &&
          !locked && (
            <Form
              label="حفظ ملاحظة المحاسب"
              submit={(f) =>
                commit((draft) => {
                  if (role === 'OPERATIONS') {
                    const note = field(f, 'note').trim();
                    if (!note) throw new Error('أدخل ملاحظة.');
                    ((draft.receiptReviews ??= {})[selected] ??= []).push({
                      actor,
                      at: new Date().toISOString(),
                      note,
                    });
                    return;
                  }
                  const reviewed = apply(
                    draft,
                    'ACCOUNTANT',
                    {
                      type: 'receipt-review',
                      key: selected,
                      note: field(f, 'note'),
                    },
                    new Date().toISOString(),
                    actor,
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
            <span>
              {counts.get(key) ?? 0} إيصال رسمي ·{' '}
              {
                all.filter(
                  (r) => r.month === key && r.receipt.outcome === 'COLLECTED',
                ).length
              }{' '}
              محصل
            </span>
            <small>
              {funds.periods.find((p) => p.month === key)?.state === 'CLOSED'
                ? 'الحسابات مقفلة'
                : 'السجل الشهري'}
            </small>
          </button>
        ))}
      </div>
    );
  };
  return (
    <div
      className={
        'v5-shell' +
        (dark ? ' v6-dark' : '') +
        (collapsed ? ' v6-collapsed' : '')
      }
      dir="rtl"
    >
      <aside>
        <div className="v5-brand">
          <span aria-hidden>▤</span>
          <div>
            <strong>{data.institution}</strong>
            <small>السجل والمطابقة الشهرية</small>
          </div>
        </div>
        <nav aria-label="التنقل الرئيسي">
          {(
            [
              ['الرئيسية', ['dashboard']],
              ['إدارة الإيصالات', ['months', 'receipts', 'finance', 'unknown']],
              [
                'الإدارة المالية',
                [
                  'treasury',
                  'income',
                  'expenses',
                  'positions',
                  'projects',
                  'assets',
                  'periods',
                  'reports',
                  'archive',
                ],
              ],
              ['الإدارة', ['users', 'audit', 'settings']],
            ] as [string, Page[]][]
          ).map(([label, ids]) => {
            const links = ids.flatMap((id) => {
              if (id === 'users' && role !== 'ADMIN') return [];
              if (
                role === 'OPERATIONS' &&
                ![
                  'dashboard',
                  'months',
                  'receipts',
                  'unknown',
                  'settings',
                ].includes(id)
              )
                return [];
              const item = nav.find(([key]) => key === id)!;
              return [
                <button
                  key={id}
                  data-tone={
                    id === 'income'
                      ? 'green'
                      : id === 'expenses'
                        ? 'rose'
                        : id === 'treasury'
                          ? 'teal'
                          : ['projects', 'assets'].includes(id)
                            ? 'purple'
                            : 'sky'
                  }
                  aria-current={page === id ? 'page' : undefined}
                  onClick={() => go(id)}
                >
                  <span aria-hidden>{item[2]}</span>
                  {item[1]}
                </button>,
              ];
            });
            return links.length ? (
              <details key={label} open>
                <summary>{label}</summary>
                {links}
              </details>
            ) : null;
          })}
        </nav>
        <footer>نموذج V6.1 · بيانات اصطناعية</footer>
      </aside>
      <main className="v5-content">
        <header className="v5-top">
          <button
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? 'فتح القائمة' : 'طي القائمة'}
          </button>
          <form
            className="v5-inline"
            onSubmit={(e) => {
              e.preventDefault();
              go('receipts');
              setQuery(searchText.trim());
            }}
          >
            <input
              aria-label="بحث سريع في الإيصالات"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="رقم الإيصال أو اسم المتبرع"
            />
            <button>بحث</button>
          </form>
          {monthSelect}
          <div className="v5-inline">
            <button
              aria-label="تبديل المظهر"
              title="تبديل المظهر"
              onClick={() => {
                localStorage.setItem(
                  'receipt-v6-theme',
                  dark ? 'light' : 'dark',
                );
                setDark(!dark);
              }}
            >
              {dark ? '☀' : '◐'}
            </button>
            <button onClick={() => setProfile(!profile)}>
              {activeUser.display} · {roleLabels[role]}
            </button>
            <button onClick={() => setNotifications(!notifications)}>
              التنبيهات ({unread.length})
            </button>
            <button onClick={logout}>تسجيل الخروج</button>
          </div>
        </header>
        <div className="premium-heading">
          <div>
            <small>
              مساحة المؤسسة / {nav.find(([id]) => id === page)?.[1]}
            </small>
            <h1>{nav.find(([id]) => id === page)?.[1]}</h1>
          </div>
        </div>
        {profile && <PasswordPanel temporary={false} save={password} />}
        {notifications && (
          <Drawer title="التنبيهات" close={() => setNotifications(false)}>
            <h3>نتائج الإيصالات الواردة · محاكاة</h3>
            <button
              onClick={() =>
                commit((draft) => {
                  (draft.v6Read ??= {})[actor] = events.map(
                    (e) => e.payload.operationId,
                  );
                })
              }
            >
              تحديد الكل كمقروء
            </button>
            <Grid
              head={['الإيصال', 'الحالة', 'تاريخ الإرسال', 'القراءة']}
              rows={[...events].reverse().map((e) => [
                <button
                  onClick={() => {
                    setNotifications(false);
                    go(e.official ? 'receipts' : 'unknown');
                    setSelected(
                      e.official
                        ? 'receipt:' + e.payload.receiptNumber
                        : 'unknown:' + e.payload.operationId,
                    );
                    commit((draft) => {
                      const read = (draft.v6Read ??= {})[actor] ?? [];
                      (draft.v6Read ??= {})[actor] = [
                        ...new Set([...read, e.payload.operationId]),
                      ];
                    });
                  }}
                >
                  {e.payload.receiptNumber}
                </button>,
                outcomes[e.payload.outcome],
                e.payload.submittedAt,
                unread.includes(e) ? 'جديد' : 'مقروء',
              ])}
            />
          </Drawer>
        )}
        {role !== 'OPERATIONS' &&
          [
            'positions',
            'projects',
            'assets',
            'treasury',
            'income',
            'expenses',
            'periods',
            'reports',
            'audit',
          ].includes(page) && (
            <FinancePanel
              key={page}
              view={page}
              data={funds}
              role={role}
              today={today}
              fail={(value) => notify(value, true)}
              run={(command) => {
                if (
                  [
                    'approve',
                    'reject',
                    'post',
                    'archive-account',
                    'close-period',
                    'reopen-period',
                  ].includes(command.type)
                )
                  setConfirmation(command);
                else postFinancial(command);
              }}
            />
          )}
        {page === 'users' && role === 'ADMIN' && (
          <UsersPanel
            users={data.v6Users ?? []}
            current={actor}
            save={saveUser}
            fail={(value) => notify(value, true)}
          />
        )}
        {confirmation && (
          <Drawer
            title="تأكيد العملية المالية"
            close={() => setConfirmation(null)}
          >
            <p>راجع البيانات المدخلة قبل تسجيل هذا الإجراء في السجل المالي.</p>
            <div className="v5-inline">
              <button
                className="v5-primary"
                onClick={() => {
                  postFinancial(confirmation);
                  setConfirmation(null);
                }}
              >
                تأكيد الإجراء
              </button>
              <button onClick={() => setConfirmation(null)}>إلغاء</button>
            </div>
          </Drawer>
        )}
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
          <Dashboard
            person={activeUser.display}
            period={monthLabel(month)}
            summary={s}
            financial={role !== 'OPERATIONS'}
            month={month}
            funds={funds}
            events={events.filter(
              (e) =>
                all.some(
                  (r) =>
                    r.receipt.number === e.payload.receiptNumber &&
                    r.month === month,
                ) ||
                (!e.official && e.payload.submittedAt.startsWith(month)),
            )}
            openRecord={(key) => setSelected(key)}
            navigate={go}
            choose={choose}
            openMonth={() => pickMonth(month)}
            {...(canEdit
              ? {
                  importWorkbook: () => {
                    pickMonth(month);
                    setImporting(true);
                  },
                }
              : {})}
          />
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
                  {canEdit && (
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
                  groupByDelivery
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
            <button
              onClick={() => {
                localStorage.setItem(
                  'receipt-v6-theme',
                  dark ? 'light' : 'dark',
                );
                setDark(!dark);
              }}
            >
              {dark ? 'الوضع الفاتح' : 'الوضع الداكن'}
            </button>
            {role === 'ADMIN' ? (
              <>
                <button
                  onClick={() =>
                    void nativeFiles()
                      .save('json', new TextEncoder().encode(encode(data)))
                      .then((saved) => {
                        if (saved)
                          notify('حُفظت نسخة محلية تحتوي على بيانات النموذج.');
                      })
                      .catch((error: unknown) => notify(String(error), true))
                  }
                >
                  حفظ نسخة احتياطية محلية
                </button>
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
                </details>
              </>
            ) : (
              <p>
                إدارة المستخدمين وأدوات الاختبار متاحة لمدير المؤسسة التجريبي.
              </p>
            )}
          </section>
        )}
        {(selectedRow || selectedUnknown) && (
          <Drawer title="تفاصيل الإيصال" close={() => setSelected('')}>
            {details()}
          </Drawer>
        )}
      </main>
    </div>
  );
}
