import { useState, type FormEvent, type ReactNode } from 'react';
import {
  balance,
  cents,
  money,
  type Finance,
  type FinancialCommand,
  type FinancialAccount,
} from './v6-finance';
import { BarChart, DataTable as Table, MetricCard } from './premium';
import { workbookBytes } from './workbooks';
import { nativeFiles } from './storage';
import { changeSecret, type LocalUser } from './v6-auth';
import type { InstitutionRole } from './institution-model';

export const roleLabels: Record<InstitutionRole, string> = {
  ADMIN: 'مدير المؤسسة',
  ACCOUNTANT: 'المحاسب',
  OPERATIONS: 'مسؤول العمليات',
};
const accountLabels = {
  CASH: 'خزينة نقدية',
  BANK: 'حساب بنكي',
  WALLET: 'محفظة إلكترونية',
};
const states: Record<string, string> = {
  PENDING: 'بانتظار الاعتماد',
  APPROVED: 'معتمد · غير منفذ',
  REJECTED: 'مرفوض',
  POSTED: 'منفذ',
  CLOSED: 'مقفلة',
  UNDER_REVIEW: 'تمت المراجعة',
  REOPENED: 'معاد فتحها',
};
const field = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
function Form({
  label,
  run,
  children,
}: {
  label: string;
  run: (f: FormData) => void | Promise<void>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await run(values);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="v5-form" onSubmit={(e) => void submit(e)}>
      {children}
      <button className="v5-primary" disabled={busy}>
        {label}
      </button>
    </form>
  );
}
function Input({
  name,
  label,
  type = 'text',
  value,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} defaultValue={value} required={required} />
    </label>
  );
}
export function LoginPanel({
  institution,
  login,
  ready,
  error,
}: {
  institution: string;
  login: (username: string, password: string) => Promise<void>;
  ready: boolean;
  error: string;
}) {
  const [visible, setVisible] = useState(false),
    [recover, setRecover] = useState(false);
  return (
    <main className="v6-login" dir="rtl">
      <div className="premium-login">
        <section className="premium-login-form">
          <h1>تسجيل الدخول</h1>
          <p>ادخل إلى مساحة {institution}</p>
          {error && <p role="alert">{error}</p>}
          {!ready ? (
            <p role="status">تهيئة الحسابات المحلية…</p>
          ) : (
            <Form
              label="تسجيل الدخول"
              run={async (f) => {
                const username = field(f, 'username');
                if (f.has('remember'))
                  localStorage.setItem('receipt-v6-remember', username);
                else localStorage.removeItem('receipt-v6-remember');
                await login(username, String(f.get('password') ?? ''));
              }}
            >
              <Input
                name="username"
                label="اسم المستخدم"
                value={localStorage.getItem('receipt-v6-remember') ?? ''}
              />
              <Input
                name="password"
                label="كلمة المرور"
                type={visible ? 'text' : 'password'}
              />
              <button type="button" onClick={() => setVisible(!visible)}>
                {visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              </button>
              <label>
                <input
                  name="remember"
                  type="checkbox"
                  defaultChecked={!!localStorage.getItem('receipt-v6-remember')}
                />{' '}
                تذكر اسم المستخدم
              </label>
            </Form>
          )}
          <button onClick={() => setRecover(!recover)}>نسيت كلمة المرور</button>
          {recover && (
            <div className="v5-note">
              <label>
                البريد الإلكتروني <input type="email" />
              </label>
              <p>
                إرسال البريد غير مهيّأ في النموذج المحلي. تواصل مع مدير المؤسسة
                لإعادة التعيين.
              </p>
            </div>
          )}
        </section>
        <aside className="premium-login-art">
          <div className="premium-illustration" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <h2>{institution}</h2>
          <p>إدارة الإيصالات والحسابات · نموذج Windows محلي</p>
        </aside>
      </div>
    </main>
  );
}
export function PasswordPanel({
  save,
  temporary,
}: {
  save: (current: string, password: string) => Promise<void>;
  temporary: boolean;
}) {
  return (
    <section className="v5-panel">
      <h3>
        {temporary ? 'تغيير كلمة المرور المؤقتة مطلوب' : 'تغيير كلمة المرور'}
      </h3>
      <Form
        label="حفظ كلمة المرور"
        run={(f) =>
          save(String(f.get('current') ?? ''), String(f.get('password') ?? ''))
        }
      >
        <Input name="current" label="كلمة المرور الحالية" type="password" />
        <Input name="password" label="كلمة المرور الجديدة" type="password" />
      </Form>
    </section>
  );
}
export function UsersPanel({
  users,
  current,
  save,
  fail,
}: {
  users: LocalUser[];
  current: string;
  save: (user: LocalUser, action: string) => void;
  fail: (s: string) => void;
}) {
  const [selected, setSelected] = useState('');
  const target = users.find((u) => u.username === selected);
  return (
    <section className="v5-panel">
      <h2>المستخدمون والصلاحيات</h2>
      <Table
        head={['المستخدم', 'الاسم', 'البريد', 'الدور', 'الحالة', 'آخر دخول']}
        rows={users.map((u) => [
          <button onClick={() => setSelected(u.username)}>{u.username}</button>,
          u.display,
          u.email,
          roleLabels[u.role],
          u.active ? 'نشط' : 'معطل',
          u.lastLogin ?? '—',
        ])}
      />
      {target && target.username !== current && (
        <>
          <button
            onClick={() =>
              save({ ...target, active: !target.active }, 'account-status')
            }
          >
            {target.active ? 'تعطيل الحساب' : 'تفعيل الحساب'}
          </button>
          <Form
            label="إصدار كلمة مرور مؤقتة"
            run={async (f) => {
              try {
                save(
                  await changeSecret(
                    target,
                    String(f.get('password') ?? ''),
                    true,
                  ),
                  'reset-password',
                );
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            <Input
              name="password"
              label="كلمة المرور المؤقتة"
              type="password"
            />
          </Form>
        </>
      )}
      <Form
        label="إنشاء حساب"
        run={async (f) => {
          try {
            const username = field(f, 'username').toLowerCase(),
              display = field(f, 'display'),
              email = field(f, 'email'),
              role = field(f, 'role') as InstitutionRole;
            if (
              !/^[a-z0-9._-]{3,40}$/.test(username) ||
              !display ||
              !email ||
              !Object.hasOwn(roleLabels, role) ||
              users.some((u) => u.username === username)
            )
              throw new Error('راجع بيانات الحساب واسم المستخدم.');
            save(
              await changeSecret(
                {
                  username,
                  display,
                  email,
                  role,
                  active: true,
                  created: new Date().toISOString(),
                  salt: '',
                  digest: '',
                  temporary: true,
                },
                String(f.get('password') ?? ''),
                true,
              ),
              'create-user',
            );
          } catch (e) {
            fail(String(e));
          }
        }}
      >
        <Input name="username" label="اسم المستخدم" />
        <Input name="display" label="الاسم" />
        <Input name="email" label="البريد" type="email" />
        <label>
          الدور
          <select name="role">
            {Object.entries(roleLabels).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Input name="password" label="كلمة المرور المؤقتة" type="password" />
      </Form>
    </section>
  );
}
export function FinancePanel({
  view,
  data,
  role,
  today,
  run,
  fail,
}: {
  view: string;
  data: Finance;
  role: InstitutionRole;
  today: string;
  run: (c: FinancialCommand) => void;
  fail: (s: string) => void;
}) {
  const [from, setFrom] = useState(today.slice(0, 4) + '-01-01'),
    [to, setTo] = useState(today);
  const [evidence, setEvidence] = useState<{
    name: string;
    bytes: string;
  } | null>(null);
  const [projectFilter, setProjectFilter] = useState('');
  async function pickEvidence() {
    try {
      const item = await nativeFiles().open('evidence');
      if (!item) return;
      let binary = '';
      for (let i = 0; i < item.bytes.length; i += 8192)
        binary += String.fromCharCode(...item.bytes.subarray(i, i + 8192));
      setEvidence({ name: item.name, bytes: btoa(binary) });
    } catch (e) {
      fail(String(e));
    }
  }
  const account = (name: string, label: string) => (
    <label>
      {label}
      <select name={name} required>
        <option value="">اختر حساباً</option>
        {data.accounts
          .filter((a) => !a.archived)
          .map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
      </select>
    </label>
  );
  const common = (
    <>
      <Input name="amount" label="المبلغ بالجنيه" />
      <Input name="date" label="التاريخ" type="date" value={today} />
    </>
  );
  const projects = (
    <label>
      المشروع
      <select name="project">
        <option value="">الأموال العامة</option>
        {data.projects?.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
  if (view === 'projects') {
    const actual = (project: string, period: string, kind: string) =>
      data.records
        .filter(
          (r) =>
            r.project === project &&
            r.state === 'POSTED' &&
            r.kind === kind &&
            data.movements.some(
              (m) => m.reference === r.reference && m.date.startsWith(period),
            ),
        )
        .reduce((total, r) => total + cents(r.amount), 0n);
    const latestBudget = data.budgets?.at(-1);
    return (
      <>
        {!!data.projects?.length && (
          <div className="premium-metrics">
            {data.projects.map((p) => (
              <MetricCard
                key={p.id}
                tone="purple"
                icon="▦"
                label={p.name}
                value={money(
                  actual(p.id, '', 'INCOME') - actual(p.id, '', 'EXPENSE'),
                )}
                detail="ج.م · صافي التنفيذ الفعلي"
              />
            ))}
          </div>
        )}
        {latestBudget && (
          <BarChart
            title={'آخر ميزانية · ' + latestBudget.period}
            currency
            data={[
              {
                label: 'حد المصروفات',
                tone: 'purple',
                value: cents(latestBudget.limit),
              },
              {
                label: 'المصروفات الفعلية',
                tone: 'rose',
                value: actual(
                  latestBudget.project,
                  latestBudget.period,
                  'EXPENSE',
                ),
              },
            ]}
          />
        )}
        <section className="v5-panel">
          <h3>المشروعات والأنشطة</h3>
          <Form
            label="إضافة مشروع"
            run={(f) =>
              run({
                type: 'project',
                name: field(f, 'name'),
                date: field(f, 'date'),
                description: field(f, 'note'),
              })
            }
          >
            <Input name="name" label="الاسم" />
            <Input name="date" label="البداية" type="date" value={today} />
            <Input name="note" label="الوصف" />
          </Form>
          <Table
            head={[
              'المشروع',
              'البداية',
              'الإيرادات الفعلية',
              'المصروفات الفعلية',
            ]}
            rows={(data.projects ?? []).map((p) => [
              p.name,
              p.date,
              money(actual(p.id, '', 'INCOME')),
              money(actual(p.id, '', 'EXPENSE')),
            ])}
          />
        </section>
        <section className="v5-panel">
          <h3>الميزانيات</h3>
          <Form
            label="حفظ مراجعة الميزانية"
            run={(f) =>
              run({
                type: 'budget',
                project: field(f, 'project'),
                period: field(f, 'period'),
                amount: field(f, 'amount'),
              })
            }
          >
            {projects}
            <Input name="period" label="الفترة YYYY أو YYYY-MM" />
            <Input name="amount" label="حد المصروفات" />
          </Form>
          <Table
            head={[
              'الفترة',
              'المشروع',
              'الحد',
              'الفعلي',
              'المتبقي',
              'وقت المراجعة',
            ]}
            rows={(data.budgets ?? []).map((b) => {
              const spent = actual(b.project, b.period, 'EXPENSE');
              return [
                b.period,
                data.projects?.find((p) => p.id === b.project)?.name ??
                  'الأموال العامة',
                b.limit,
                money(spent),
                money(cents(b.limit) - spent),
                b.at,
              ];
            })}
          />
        </section>
      </>
    );
  }
  if (view === 'assets')
    return (
      <>
        <div className="premium-metrics">
          <MetricCard
            tone="purple"
            icon="◇"
            label="الأصول المسجلة"
            value={data.assets?.length ?? 0}
          />
          <MetricCard
            tone="sky"
            icon="▤"
            label="إجمالي تكلفة الشراء"
            value={money(
              (data.assets ?? []).reduce((n, a) => n + cents(a.cost), 0n),
            )}
            detail="ج.م"
          />
        </div>
        <section className="v5-panel">
          <h3>الأصول والممتلكات</h3>
          <p>إهلاك القسط الثابت للعرض فقط. لا ينشئ قيداً نقدياً.</p>
          <Form
            label="إضافة أصل"
            run={(f) =>
              run({
                type: 'asset',
                reference: field(f, 'reference'),
                name: field(f, 'name'),
                date: field(f, 'date'),
                amount: field(f, 'amount'),
                residual: field(f, 'residual'),
                years: Number(field(f, 'years')),
                location: field(f, 'location'),
              })
            }
          >
            <Input name="reference" label="معرف الأصل" />
            <Input name="name" label="الاسم" />
            {common}
            <Input name="residual" label="القيمة المتبقية" value="0" />
            <Input name="years" label="العمر الإنتاجي بالسنوات" type="number" />
            <Input name="location" label="الموقع" required={false} />
          </Form>
          <Table
            head={[
              'المرجع',
              'الأصل',
              'التاريخ',
              'التكلفة',
              'الإهلاك السنوي التوضيحي',
            ]}
            rows={(data.assets ?? []).map((a) => [
              a.reference,
              a.name,
              a.date,
              a.cost,
              money((cents(a.cost) - cents(a.residual)) / BigInt(a.years)),
            ])}
          />
        </section>
      </>
    );
  const movements = data.movements.filter(
    (m) => m.date >= from && m.date <= to,
  );
  const movementRows = movements.map((m) => [
    m.date,
    m.kind,
    m.reference,
    m.amount,
    data.accounts.find((a) => a.id === m.from)?.name ?? '—',
    data.accounts.find((a) => a.id === m.to)?.name ?? '—',
    m.actor,
    m.note,
  ]);
  const movementHead = [
    'التاريخ',
    'النوع',
    'المرجع',
    'المبلغ',
    'من',
    'إلى',
    'الموظف',
    'ملاحظات',
  ];
  if (view === 'audit')
    return (
      <section className="v5-panel">
        <Table
          head={['الوقت', 'الموظف', 'الإجراء', 'المرجع', 'التفاصيل']}
          rows={[...data.audit]
            .reverse()
            .map((a) => [a.at, a.actor, a.action, a.reference, a.detail])}
        />
      </section>
    );
  if (view === 'reports')
    return (
      <section className="v5-panel">
        <div className="v5-inline">
          <label>
            من{' '}
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            إلى{' '}
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            onClick={() =>
              void workbookBytes([
                {
                  name: 'الحركة المالية',
                  rows: [movementHead, ...movementRows],
                },
              ])
                .then((bytes) => nativeFiles().save('xlsx', bytes))
                .catch((e: unknown) => fail(String(e)))
            }
          >
            تصدير Excel
          </button>
          <button
            onClick={() =>
              void nativeFiles()
                .save('pdf')
                .catch((e: unknown) => fail(String(e)))
            }
          >
            حفظ PDF
          </button>
          <button
            onClick={() =>
              void nativeFiles()
                .print()
                .catch((e: unknown) => fail(String(e)))
            }
          >
            الطباعة
          </button>
        </div>
        <Table head={movementHead} rows={movementRows} />
      </section>
    );
  if (view === 'periods')
    return (
      <section className="v5-panel">
        <p>إقفال الحسابات مستقل عن حالة الإيصالات في سجل التسليم.</p>
        <Table
          head={['الفترة', 'الحالة', 'السجل']}
          rows={data.periods.map((p) => [
            p.month,
            states[p.state],
            <details>
              <summary>التاريخ</summary>
              {p.history.map((h, i) => (
                <p key={i}>
                  {h.action} · {h.actor} · {h.reason} ·{' '}
                  {h.snapshot && JSON.stringify(h.snapshot)}
                </p>
              ))}
            </details>,
          ])}
        />
        <Form
          label="تطبيق الإجراء"
          run={(f) =>
            run({
              type: field(f, 'action') as
                'review-period' | 'close-period' | 'reopen-period',
              month: field(f, 'month'),
              note: field(f, 'note'),
            })
          }
        >
          <Input
            name="month"
            type="month"
            label="الفترة"
            value={today.slice(0, 7)}
          />
          <Input name="note" label="الملاحظة أو السبب" />
          <label>
            الإجراء
            <select name="action">
              {role === 'ACCOUNTANT' ? (
                <option value="review-period">مراجعة</option>
              ) : (
                <option value="close-period">إقفال</option>
              )}
              <option value="reopen-period">إعادة فتح</option>
            </select>
          </label>
        </Form>
      </section>
    );
  if (view === 'treasury')
    return (
      <>
        <div className="premium-metrics">
          {data.accounts.map((a) => (
            <MetricCard
              key={a.id}
              label={a.name}
              value={money(balance(data, a.id))}
              tone={
                a.kind === 'CASH'
                  ? 'teal'
                  : a.kind === 'BANK'
                    ? 'sky'
                    : 'purple'
              }
              icon={a.kind === 'CASH' ? '▤' : a.kind === 'BANK' ? '▥' : '◇'}
              detail={
                accountLabels[a.kind] + ' · ' + (a.archived ? 'مؤرشف' : 'نشط')
              }
            />
          ))}
        </div>
        <section className="v5-panel">
          <h3>الحسابات والأرصدة الافتتاحية</h3>
          <Table
            head={[
              'الحساب',
              'النوع',
              'الرصيد الافتتاحي',
              'الرصيد المحسوب',
              'الحالة',
            ]}
            rows={data.accounts.map((a) => [
              a.name,
              accountLabels[a.kind],
              a.opening,
              money(balance(data, a.id)),
              a.archived ? (
                'مؤرشف'
              ) : balance(data, a.id) === 0n ? (
                <Form
                  label="أرشفة الحساب"
                  run={(f) =>
                    run({
                      type: 'archive-account',
                      id: a.id,
                      note: field(f, 'note'),
                    })
                  }
                >
                  <Input name="note" label="سبب الأرشفة" />
                </Form>
              ) : (
                'نشط'
              ),
            ])}
          />
          <Form
            label="إضافة حساب"
            run={(f) =>
              run({
                type: 'account',
                name: field(f, 'name'),
                kind: field(f, 'kind') as FinancialAccount['kind'],
                amount: field(f, 'amount'),
                date: field(f, 'date'),
              })
            }
          >
            <Input name="name" label="اسم الحساب" />
            {common}
            <label>
              النوع
              <select name="kind">
                {Object.entries(accountLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </Form>
        </section>
        <section className="v5-panel">
          <h3>تحويل بين الحسابات</h3>
          <Form
            label="تسجيل التحويل"
            run={(f) =>
              run({
                type: 'transfer',
                from: field(f, 'from'),
                to: field(f, 'to'),
                amount: field(f, 'amount'),
                date: field(f, 'date'),
                reference: field(f, 'reference'),
                note: field(f, 'note'),
              })
            }
          >
            {account('from', 'من حساب')}
            {account('to', 'إلى حساب')}
            {common}
            <Input name="reference" label="مرجع فريد" />
            <Input name="note" label="ملاحظات" required={false} />
          </Form>
        </section>
        <section className="v5-panel">
          <h3>الجرد والمطابقة اليدوية</h3>
          <Form
            label="تسجيل الجرد"
            run={(f) =>
              run({
                type: 'count',
                account: field(f, 'account'),
                date: field(f, 'date'),
                amount: field(f, 'amount'),
                note: field(f, 'note'),
              })
            }
          >
            {account('account', 'الحساب')}
            {common}
            <Input name="note" label="تفسير" />
          </Form>
          <Table
            head={['التاريخ', 'الرصيد المسجل', 'المبلغ الفعلي', 'التفسير']}
            rows={data.counts.map((c) => [
              c.date,
              c.recorded,
              c.counted,
              c.note,
            ])}
          />
        </section>
        <section className="v5-panel">
          <h3>آخر حركات الحسابات</h3>
          <Table head={movementHead} rows={movementRows.slice(-20).reverse()} />
        </section>
      </>
    );
  if (view === 'positions')
    return (
      <>
        <section className="v5-panel">
          <h3>المستحقات والالتزامات</h3>
          <Form
            label="تسجيل مستحق"
            run={(f) =>
              run({
                type: 'position',
                kind: field(f, 'kind') === 'PAYABLE' ? 'PAYABLE' : 'RECEIVABLE',
                party: field(f, 'party'),
                date: field(f, 'date'),
                amount: field(f, 'amount'),
                note: field(f, 'note'),
              })
            }
          >
            <label>
              النوع
              <select name="kind">
                <option value="RECEIVABLE">مستحق للمؤسسة</option>
                <option value="PAYABLE">التزام على المؤسسة</option>
              </select>
            </label>
            <Input name="party" label="الطرف" />
            {common}
            <Input name="note" label="الوصف" />
          </Form>
          <Table
            head={['الطرف', 'النوع', 'الأصل', 'المتبقي', 'التسوية']}
            rows={(data.positions ?? []).map((p) => {
              const remaining = cents(p.amount) - cents(p.settled);
              return [
                p.party,
                p.kind === 'RECEIVABLE' ? 'مستحق' : 'التزام',
                p.amount,
                money(remaining),
                remaining > 0n ? (
                  <Form
                    label="تسجيل التسوية الفعلية"
                    run={(f) =>
                      run({
                        type: 'settle-position',
                        id: p.id,
                        account: field(f, 'account'),
                        date: field(f, 'date'),
                        amount: field(f, 'amount'),
                        reference: field(f, 'reference'),
                        note: field(f, 'note'),
                      })
                    }
                  >
                    {account('account', 'الحساب')}
                    {common}
                    <Input name="reference" label="مرجع فريد" />
                    <Input name="note" label="الملاحظات" />
                  </Form>
                ) : (
                  'تمت التسوية'
                ),
              ];
            })}
          />
        </section>
        <section className="v5-panel">
          <h3>العهد والسلف</h3>
          <Form
            label="صرف عهدة فعلية"
            run={(f) =>
              run({
                type: 'issue-advance',
                party: field(f, 'party'),
                account: field(f, 'account'),
                amount: field(f, 'amount'),
                date: field(f, 'date'),
                reference: field(f, 'reference'),
                note: field(f, 'note'),
              })
            }
          >
            <Input name="party" label="المستفيد" />
            {account('account', 'الحساب')}
            {common}
            <Input name="reference" label="مرجع فريد" />
            <Input name="note" label="الغرض" />
          </Form>
          {(data.advances ?? []).map((a) => {
            const used = a.claims
              .filter((c) => c.approved)
              .reduce((total, c) => total + cents(c.amount), 0n);
            const remaining = cents(a.amount) - cents(a.returned) - used;
            return (
              <details key={a.id}>
                <summary>
                  {a.party} · المتبقي {money(remaining)} ج.م
                </summary>
                <p>
                  {a.purpose} · المصروف المعتمد {money(used)} · النقد المرتجع{' '}
                  {a.returned}
                </p>
                {remaining > 0n && (
                  <>
                    <Form
                      label="تسجيل مستند الصرف"
                      run={(f) =>
                        run({
                          type: 'claim-advance',
                          id: a.id,
                          amount: field(f, 'amount'),
                          date: field(f, 'date'),
                          reference: field(f, 'reference'),
                          note: field(f, 'note'),
                        })
                      }
                    >
                      {common}
                      <Input name="reference" label="مرجع المستند" />
                      <Input name="note" label="الوصف" />
                    </Form>
                    <Form
                      label="إرجاع نقد فعلي"
                      run={(f) =>
                        run({
                          type: 'return-advance',
                          id: a.id,
                          account: field(f, 'account'),
                          amount: field(f, 'amount'),
                          date: field(f, 'date'),
                          reference: field(f, 'reference'),
                          note: field(f, 'note'),
                        })
                      }
                    >
                      {account('account', 'حساب الاستلام')}
                      {common}
                      <Input name="reference" label="مرجع فريد" />
                      <Input name="note" label="الملاحظات" />
                    </Form>
                  </>
                )}
                <Table
                  head={['المستند', 'القيمة', 'الوصف', 'القرار']}
                  rows={a.claims.map((c) => [
                    c.reference,
                    c.amount,
                    c.description,
                    c.approved ? (
                      'معتمد'
                    ) : role === 'ADMIN' ? (
                      <Form
                        label="اعتماد مستند العهدة"
                        run={(f) =>
                          run({
                            type: 'approve-advance',
                            id: a.id,
                            claim: c.id,
                            date: today,
                            note: field(f, 'note'),
                          })
                        }
                      >
                        <Input name="note" label="تأكيد المراجعة" />
                      </Form>
                    ) : (
                      'بانتظار الاعتماد'
                    ),
                  ])}
                />
              </details>
            );
          })}
        </section>
      </>
    );
  const kind = view === 'income' ? 'INCOME' : 'EXPENSE';
  const shown = data.records.filter(
    (r) =>
      r.kind === kind &&
      r.date >= from &&
      r.date <= to &&
      (!projectFilter || r.project === projectFilter),
  );
  const collected = shown.filter((r) => r.state === 'POSTED');
  const total = collected.reduce((n, r) => n + cents(r.amount), 0n);
  const categories = [...new Set(collected.map((r) => r.category))];
  return (
    <>
      <div className="v5-panel v5-inline">
        <label className="v5-field">
          من
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="v5-field">
          إلى
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label className="v5-field">
          المشروع
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">جميع المشروعات</option>
            {data.projects?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="premium-split">
        <div className="premium-metrics">
          <MetricCard
            label={kind === 'INCOME' ? 'محصّل فعلياً' : 'مدفوع فعلياً'}
            value={money(total)}
            tone={kind === 'INCOME' ? 'green' : 'rose'}
            icon={kind === 'INCOME' ? '↑' : '↓'}
            detail="ج.م"
          />
          <MetricCard
            label="بانتظار الاعتماد"
            value={shown.filter((r) => r.state === 'PENDING').length}
            tone="amber"
            icon="◷"
          />
          <MetricCard
            label="معتمد وغير منفذ"
            value={shown.filter((r) => r.state === 'APPROVED').length}
            tone="sky"
            icon="✓"
          />
        </div>
        <BarChart
          title="التوزيع حسب الفئة"
          currency
          data={categories.map((label) => ({
            label,
            tone: kind === 'INCOME' ? 'green' : 'rose',
            value: collected
              .filter((r) => r.category === label)
              .reduce((n, r) => n + cents(r.amount), 0n),
          }))}
        />
      </div>
      <section className="v5-panel">
        {kind === 'EXPENSE' && (
          <details>
            <summary>المصروفات الشهرية المتكررة</summary>
            <Form
              label="إضافة جدول شهري"
              run={(f) =>
                run({
                  type: 'schedule',
                  name: field(f, 'name'),
                  account: field(f, 'account'),
                  category: field(f, 'category'),
                  project: field(f, 'project'),
                  amount: field(f, 'amount'),
                  next: field(f, 'next'),
                })
              }
            >
              <Input name="name" label="الاسم" />
              {account('account', 'الحساب')}
              {projects}
              <Input name="category" label="الفئة" />
              <Input name="amount" label="المبلغ" />
              <Input
                name="next"
                label="الاستحقاق التالي"
                type="date"
                value={today}
              />
            </Form>
            <Table
              head={['الجدول', 'المبلغ', 'الاستحقاق التالي', 'المسودة']}
              rows={(data.schedules ?? []).map((s) => [
                s.name,
                s.amount,
                s.next,
                <button
                  disabled={s.next > today}
                  onClick={() =>
                    run({ type: 'draft-schedule', id: s.id, date: s.next })
                  }
                >
                  توليد مسودة
                </button>,
              ])}
            />
          </details>
        )}
        <Form
          label={kind === 'INCOME' ? 'تسجيل الإيراد' : 'تسجيل المصروف'}
          run={(f) =>
            run({
              type: 'record',
              kind,
              account: field(f, 'account'),
              date: field(f, 'date'),
              amount: field(f, 'amount'),
              reference: field(f, 'reference'),
              category: field(f, 'category'),
              project: field(f, 'project'),
              note: field(f, 'note'),
              ...(evidence ? { evidence } : {}),
            })
          }
        >
          {account('account', 'الحساب')}
          {common}
          <Input name="reference" label="مرجع فريد" />
          <Input name="category" label="الفئة" />
          {projects}
          <Input name="note" label="الوصف" />
          <button type="button" onClick={() => void pickEvidence()}>
            {evidence ? 'استبدال المستند' : 'إرفاق مستند اختياري'}
          </button>
          {evidence && (
            <>
              <span>{evidence.name}</span>
              <button type="button" onClick={() => setEvidence(null)}>
                إزالة المستند من النموذج
              </button>
            </>
          )}
        </Form>
        <Table
          head={[
            'المرجع',
            'التاريخ',
            'المبلغ',
            'الفئة',
            'المستند',
            'الحالة',
            'الإجراء',
          ]}
          rows={shown.map((r) => [
            r.reference,
            r.date,
            r.amount,
            r.category,
            r.evidence?.name ?? '—',
            states[r.state],
            r.state === 'PENDING' && role === 'ADMIN' ? (
              <Form
                label="حفظ القرار"
                run={(f) =>
                  run({
                    type:
                      field(f, 'decision') === 'reject' ? 'reject' : 'approve',
                    id: r.id,
                    date: r.date,
                    note: field(f, 'note'),
                  })
                }
              >
                <select name="decision" aria-label="القرار">
                  <option value="approve">اعتماد</option>
                  <option value="reject">رفض</option>
                </select>
                <Input name="note" label="سبب الرفض" required={false} />
              </Form>
            ) : r.state === 'APPROVED' ? (
              <Form
                label="تسجيل التنفيذ الفعلي"
                run={(f) =>
                  run({
                    type: 'post',
                    id: r.id,
                    date: field(f, 'date'),
                    note: '',
                  })
                }
              >
                <Input
                  name="date"
                  type="date"
                  label="تاريخ التنفيذ"
                  value={today}
                />
              </Form>
            ) : null,
          ])}
        />
      </section>
    </>
  );
}
