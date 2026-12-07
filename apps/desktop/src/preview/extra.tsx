import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { calculateReceipt } from '@receipts/financial-engine';
import {
  canOperate,
  currentReports,
  evidence,
  outcomes,
  roleNames,
  type Action,
  type Model,
  type Role,
  type Rule,
} from './model';
import { decode, encode, nativeFiles } from './storage';
import { saveWorkbook, WorkbookImport } from './workbooks';
import { AccountantRegister, MonthlyExport } from './monthly';

export const extraPages = [
  ['/notifications', 'الإشعارات', '◷'],
  ['/import', 'استيراد Excel', '↥'],
  ['/receipt-detail', 'تفاصيل الإيصال', '▧'],
  ['/collectors', 'المحصّلون', '♙'],
  ['/supervisors', 'المشرفون', '♟'],
  ['/assignments', 'الإسناد والتفويض', '↔'],
  ['/monitor', 'متابعة التحصيل', '◈'],
  ['/custody', 'العهدة الورقية', '▤'],
  ['/commissions', 'قواعد العمولة', '％'],
  ['/settlements', 'التسويات النقدية', '≋'],
  ['/reconciliation', 'المطابقة المالية', '='],
  ['/unidentified', 'الإيصالات غير المحددة', '?'],
  ['/monthly-export', 'تصدير السجل الشهري', '↧'],
  ['/closure', 'جاهزية الإغلاق', '✓'],
  ['/financial-reports', 'التقارير المالية', '▥'],
  ['/archive', 'الأرشيف', '▣'],
  ['/users', 'المستخدمون والصلاحيات', '♙'],
  ['/sync', 'مركز المزامنة', '↻'],
  ['/google', 'إعدادات Google', '⚙'],
  ['/backup', 'النسخ والاستعادة', '▣'],
] as const;

export function extraAllowed(path: string, role: Role) {
  if (['/unidentified', '/monthly-export'].includes(path))
    return role === 'ACCOUNTANT' || role === 'ADMIN';
  if (['/users', '/backup', '/google'].includes(path)) return role === 'ADMIN';
  if (
    [
      '/settlements',
      '/financial-reports',
      '/reconciliation',
      '/commissions',
    ].includes(path)
  )
    return ['ADMIN', 'RECEIVER', 'ACCOUNTANT'].includes(role);
  if (
    [
      '/collectors',
      '/supervisors',
      '/archive',
      '/closure',
      '/monitor',
    ].includes(path)
  )
    return canOperate(role);
  if (path === '/assignments') return canOperate(role) || role === 'SUPERVISOR';
  if (path === '/import')
    return canOperate(role) || role === 'COLLECTOR' || role === 'SUPERVISOR';
  return true;
}
const get = (form: FormData, key: string) => String(form.get(key) ?? '');
function Table({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  const [sort, setSort] = useState<{
    index: number;
    descending: boolean;
  } | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const searchable = (cell: ReactNode) =>
    typeof cell === 'number' || typeof cell === 'string' ? String(cell) : '';
  const matches = rows.filter((row) =>
    row.some((cell) =>
      searchable(cell).toLocaleLowerCase().includes(q.toLocaleLowerCase()),
    ),
  );
  if (sort)
    matches.sort(
      (a, b) =>
        searchable(a[sort.index]).localeCompare(
          searchable(b[sort.index]),
          'ar',
          { numeric: true },
        ) * (sort.descending ? -1 : 1),
    );
  const last = Math.max(0, Math.ceil(matches.length / 25) - 1);
  const active = Math.min(last, page);
  return (
    <>
      <label className="field">
        تصفية السجلات
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
      </label>
      {matches.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((label, index) => (
                  <th
                    scope="col"
                    key={label}
                    aria-sort={
                      sort?.index === index
                        ? sort.descending
                          ? 'descending'
                          : 'ascending'
                        : 'none'
                    }
                  >
                    <button
                      onClick={() =>
                        setSort({
                          index,
                          descending: sort?.index === index && !sort.descending,
                        })
                      }
                    >
                      {label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matches.slice(active * 25, active * 25 + 25).map((values, i) => (
                <tr key={i}>
                  {values.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">لا توجد سجلات مطابقة.</p>
      )}
      <div className="choices">
        <button
          className="secondary"
          disabled={active === 0}
          onClick={() => setPage(active - 1)}
        >
          السابق
        </button>
        <span>
          {matches.length} سجل · صفحة {active + 1} من {last + 1}
        </span>
        <button
          className="secondary"
          disabled={active === last}
          onClick={() => setPage(active + 1)}
        >
          التالي
        </button>
      </div>
    </>
  );
}
function Form({
  children,
  run,
  label,
}: {
  children: ReactNode;
  run: (f: FormData) => void;
  label: string;
}) {
  return (
    <form
      className="fields"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      {children}
      <button className="primary">{label}</button>
    </form>
  );
}
function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{title}</span>
      {children}
    </label>
  );
}
const money = (text: string | null) =>
  text === null ? 'غير محدد' : text + ' ج.م';
export function Extra({
  path,
  model,
  today,
  role,
  actor,
  execute,
  commit,
  run,
  notify,
}: {
  path: string;
  model: Model;
  today: string;
  role: Role;
  actor: string;
  execute: (action: Action) => boolean;
  commit: (
    change: (draft: Model) => void,
    label: string,
    reference?: string,
  ) => boolean;
  run: (actions: Action[], newBatch?: boolean) => boolean;
  notify: (error: boolean, text: string) => void;
}) {
  const [search] = useSearchParams();
  const [receipt, setReceipt] = useState('');
  const [provider, setProvider] = useState<'sheets' | 'drive'>('sheets');
  const [restore, setRestore] = useState<Model | null>(null);
  const fieldRole = role === 'COLLECTOR' || role === 'SUPERVISOR';
  const rows = model.receipts.filter(
    (r) =>
      !fieldRole ||
      r.holderId === actor ||
      (role === 'SUPERVISOR' &&
        model.people.some(
          (p) => p.id === r.holderId && p.supervisor === actor,
        )),
  );
  const active =
    rows.find((r) => r.number === (receipt || search.get('number'))) ?? rows[0];
  const reports = currentReports(model);
  const title = extraPages.find((p) => p[0] === path)?.[1] ?? 'مساحة العمل';
  const allowed = extraAllowed(path, role);
  async function exportRows(data: string[][]) {
    try {
      if (await saveWorkbook('تقرير اصطناعي', data))
        notify(false, 'حُفظ ملف Excel محلياً.');
    } catch (e) {
      notify(true, String(e));
    }
  }
  async function pdf() {
    try {
      if (await nativeFiles().save('pdf')) notify(false, 'حُفظ ملف PDF محلياً.');
    } catch (e) {
      notify(true, String(e));
    }
  }
  async function backup(open: boolean) {
    try {
      if (open) {
        const file = await nativeFiles().open('json');
        if (file) setRestore(decode(new TextDecoder().decode(file.bytes)));
      } else if (
        await nativeFiles().save(
          'json',
          new TextEncoder().encode(encode(model)),
        )
      )
        notify(false, 'تم حفظ نسخة النموذج على هذا الجهاز.');
    } catch (e) {
      notify(true, String(e));
    }
  }
  if (!allowed)
    return (
      <section className="work-panel">
        <h2>{title}</h2>
        <p role="alert">هذه المساحة ليست ضمن صلاحيات الدور التجريبي الحالي.</p>
      </section>
    );
  if (path === '/import')
    return (
      <WorkbookImport
        key={role}
        model={model}
        today={today}
        role={role}
        actor={fieldRole ? actor : role}
        run={(actions, newBatch) => {
          if (newBatch && !canOperate(role)) {
            notify(true, 'استيراد الإيصالات الرسمية مخصص لموظفي المؤسسة.');
            return false;
          }
          return run(actions, newBatch);
        }}
      />
    );
  if (path === '/reconciliation' || path === '/unidentified')
    return (
      <AccountantRegister
        key={path}
        canReview={role === 'ACCOUNTANT'}
        initial={path === '/unidentified' ? 'unknown' : 'matched'}
        model={model}
        run={run}
      />
    );
  if (path === '/monthly-export') return <MonthlyExport model={model} />;
  let content: ReactNode;
  switch (path) {
    case '/notifications':
      content = (
        <>
          <button
            className="secondary"
            onClick={() =>
              commit(
                (d) =>
                  d.notifications.forEach((n) => {
                    n.read = true;
                  }),
                'قراءة الإشعارات',
              )
            }
          >
            تعليم الكل كمقروء
          </button>
          <Table
            columns={['الإشعار', 'الحالة']}
            rows={model.notifications.map((n) => [
              n.text,
              n.read ? (
                'مقروء'
              ) : (
                <button
                  className="secondary"
                  onClick={() =>
                    commit(
                      (d) => {
                        const item = d.notifications.find((x) => x.id === n.id);
                        if (item) item.read = true;
                      },
                      'قراءة إشعار',
                      n.id,
                    )
                  }
                >
                  تعليم كمقروء
                </button>
              ),
            ])}
          />
        </>
      );
      break;
    case '/receipt-detail':
      content = (
        <>
          <Field title="رقم الإيصال">
            <input
              list="receipt-list"
              value={receipt || active?.number || ''}
              onChange={(e) => setReceipt(e.target.value)}
            />
          </Field>
          <datalist id="receipt-list">
            {rows.map((r) => (
              <option key={r.number} value={r.number} />
            ))}
          </datalist>
          {active ? (
            <>
              <Table
                columns={[
                  'الرقم',
                  'النتيجة',
                  'المبلغ الرسمي',
                  'التحصيل الفعلي',
                  'عهدة',
                  'المتابعة',
                ]}
                rows={[
                  [
                    active.number,
                    outcomes[active.outcome],
                    money(active.expected),
                    active.gross === null ? '—' : money(active.gross),
                    active.received
                      ? 'لدى المؤسسة'
                      : active.holder || 'غير مسند',
                    active.next ?? '—',
                  ],
                ]}
              />
              <h3>بيانات المؤسسة والمصادر</h3>
              <Table
                columns={[
                  'المتبرع',
                  'العنوان',
                  'التسليم للمحصّل',
                  'التسليم للمؤسسة',
                  'سبب الإلغاء',
                  'الملاحظات',
                ]}
                rows={[
                  [
                    active.official?.donor ?? '—',
                    active.official?.address ?? '—',
                    active.official?.delivery ?? '—',
                    active.institutionDate ?? '—',
                    active.cancellation ?? '—',
                    active.notes ?? '—',
                  ],
                ]}
              />
              <Table
                columns={[
                  'المصنف',
                  'الورقة',
                  'الصف',
                  'القيم الأصلية',
                  'نسخة المصدر',
                ]}
                rows={[
                  active.official?.source,
                  active.result?.source,
                  ...(active.resultHistory ?? []).map((item) => item.source),
                ]
                  .filter((source) => source !== undefined)
                  .map((source) => {
                    const file = model.sources?.[source.file];
                    return [
                      file?.name ?? '—',
                      source.sheet,
                      source.row,
                      source.cells.join(' | '),
                      file ? (
                        <button
                          className="secondary"
                          onClick={() =>
                            void nativeFiles()
                              .save(
                                'xlsx',
                                Uint8Array.from(atob(file.bytes), (c) =>
                                  c.charCodeAt(0),
                                ),
                              )
                              .catch((error: unknown) =>
                                notify(true, String(error)),
                              )
                          }
                        >
                          حفظ الأصل
                        </button>
                      ) : (
                        '—'
                      ),
                    ];
                  })}
              />
              <h3>تاريخ الإيصال</h3>
              <Table
                columns={['الإجراء', 'وقت التسجيل']}
                rows={model.history
                  .filter((h) => h.reference === active.number)
                  .map((h) => [h.action, h.at])}
              />
              <h3>النسخ المرتبطة</h3>
              <Table
                columns={['التقرير', 'النسخة', 'العمولة']}
                rows={model.reports.flatMap((r) =>
                  r.lines
                    .filter((l) => l.number === active.number)
                    .map((l) => [r.id, r.revision, money(l.authorized)]),
                )}
              />
            </>
          ) : (
            <p>لا توجد إيصالات ضمن النطاق.</p>
          )}
        </>
      );
      break;
    case '/collectors':
    case '/supervisors': {
      const kind = path === '/collectors' ? 'COLLECTOR' : 'SUPERVISOR';
      content = (
        <>
          <Form
            label="إضافة إلى الدليل"
            run={(f) =>
              commit(
                (d) => {
                  const name = get(f, 'name').trim();
                  if (!name || d.people.some((p) => p.name === name))
                    throw new Error('أدخل اسماً جديداً.');
                  const supervisor =
                    kind === 'COLLECTOR' ? get(f, 'supervisor') : '';
                  if (
                    supervisor &&
                    !d.people.some(
                      (p) => p.id === supervisor && p.role === 'SUPERVISOR',
                    )
                  )
                    throw new Error('المشرف غير موجود.');
                  d.people.push({
                    id: crypto.randomUUID(),
                    name,
                    role: kind,
                    supervisor,
                  });
                },
                'إضافة إلى دليل التحصيل',
                get(f, 'name'),
              )
            }
          >
            <Field title="الاسم الاصطناعي">
              <input name="name" required />
            </Field>
            {kind === 'COLLECTOR' && (
              <Field title="المشرف">
                <select name="supervisor">
                  <option value="">بدون مشرف</option>
                  {model.people
                    .filter((p) => p.role === 'SUPERVISOR')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
          </Form>
          <Table
            columns={['الاسم', 'المشرف', 'الإيصالات المسندة']}
            rows={model.people
              .filter((p) => p.role === kind)
              .map((p) => [
                p.name,
                model.people.find((s) => s.id === p.supervisor)?.name ?? '—',
                model.receipts.filter((r) => r.holderId === p.id).length,
              ])}
          />
        </>
      );
      break;
    }
    case '/assignments':
      content = (
        <>
          <Form
            label={role === 'SUPERVISOR' ? 'تفويض الإيصال' : 'إسناد الإيصال'}
            run={(f) =>
              execute({
                type: 'assign',
                number: get(f, 'receipt'),
                person: get(f, 'person'),
                holder:
                  model.people.find((p) => p.id === get(f, 'person'))?.name ??
                  '',
              })
            }
          >
            <Field title="الإيصال">
              <select name="receipt">
                {rows.map((r) => (
                  <option key={r.number}>{r.number}</option>
                ))}
              </select>
            </Field>
            <Field title="المكلّف">
              <select name="person">
                {model.people
                  .filter(
                    (p) => role !== 'SUPERVISOR' || p.supervisor === actor,
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
          </Form>
          <Table
            columns={['الإيصال', 'الدفعة', 'المكلّف']}
            rows={rows.map((r) => [r.number, r.batch, r.holder || 'غير مسند'])}
          />
        </>
      );
      break;
    case '/monitor':
    case '/custody':
      content = (
        <>
          <div className="choices">
            <Link to="/receipts">فتح الإيصالات</Link>
            {role === 'RECEIVER' && <Link to="/receiving">فتح الاستلام</Link>}
          </div>
          <Table
            columns={[
              'الإيصال',
              'الدفعة',
              'المكلّف',
              'النتيجة',
              'المتابعة',
              'الحيازة',
              'الإجراء',
            ]}
            rows={rows.map((r) => [
              r.number,
              r.batch,
              r.holder || 'غير مسند',
              outcomes[r.outcome],
              r.next ?? '—',
              r.received ? 'لدى المؤسسة' : r.holder || 'لدى المؤسسة',
              path === '/custody' &&
              role === 'RECEIVER' &&
              !r.received &&
              ['CANCELLED', 'RETURNED'].includes(r.outcome) ? (
                <button
                  className="secondary"
                  onClick={() => execute({ type: 'custody', number: r.number })}
                >
                  استلام الأصل
                </button>
              ) : (
                '—'
              ),
            ])}
          />
        </>
      );
      break;
    case '/commissions':
      content = (
        <>
          <p className="empty">
            كل تعديل ينشئ قاعدة جديدة. تطبق أحدث قاعدة خاصة بالإيصال قبل قاعدة
            المحصّل.
          </p>
          {(role === 'ADMIN' || role === 'ACCOUNTANT') && (
            <Form
              label="حفظ نسخة قاعدة"
              run={(f) =>
                commit(
                  (d) => {
                    const method = get(f, 'method') as Rule['method'],
                      basis = get(f, 'basis') as Rule['basis'],
                      value = get(f, 'value'),
                      collector = get(f, 'collector'),
                      number = get(f, 'number');
                    if (
                      !d.people.some(
                        (p) => p.id === collector && p.role === 'COLLECTOR',
                      ) ||
                      (number && !d.receipts.some((r) => r.number === number))
                    )
                      throw new Error('تحقق من المحصّل ورقم الإيصال.');
                    calculateReceipt({
                      outcome: 'COLLECTED',
                      gross: '999999999999999999999999999999',
                      expected: '100',
                      rule:
                        method === 'PERCENTAGE'
                          ? { version: 'test', method, basis, value }
                          : { version: 'test', method, value },
                    });
                    d.rules.push({
                      id: crypto.randomUUID(),
                      collector,
                      receipt: number,
                      method,
                      basis,
                      value,
                    });
                  },
                  'إصدار قاعدة عمولة',
                  get(f, 'collector'),
                )
              }
            >
              <Field title="المحصّل">
                <select name="collector">
                  {model.people
                    .filter((p) => p.role === 'COLLECTOR')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field title="رقم إيصال اختياري">
                <input name="number" />
              </Field>
              <Field title="النوع">
                <select name="method">
                  <option value="PERCENTAGE">نسبة</option>
                  <option value="FIXED_AMOUNT">ثابتة</option>
                  <option value="MANUAL_AMOUNT">يدوية</option>
                </select>
              </Field>
              <Field title="أساس النسبة">
                <select name="basis">
                  <option value="GROSS">المحصّل</option>
                  <option value="OFFICIAL_EXPECTED">الرسمي المتوقع</option>
                </select>
              </Field>
              <Field title="القيمة">
                <input name="value" required inputMode="decimal" />
              </Field>
            </Form>
          )}
          <Table
            columns={[
              'المحصّل',
              'الإيصال',
              'النوع',
              'الأساس',
              'القيمة',
              'النسخة',
            ]}
            rows={model.rules.map((r) => [
              model.people.find((p) => p.id === r.collector)?.name ??
                r.collector,
              r.receipt || 'افتراضية',
              {
                PERCENTAGE: 'نسبة',
                FIXED_AMOUNT: 'ثابتة',
                MANUAL_AMOUNT: 'يدوية',
              }[r.method],
              r.method === 'PERCENTAGE'
                ? r.basis === 'GROSS'
                  ? 'المحصّل'
                  : 'الرسمي'
                : '—',
              r.value,
              r.id.slice(0, 8),
            ])}
          />
        </>
      );
      break;
    case '/settlements':
      content = (
        <>
          <Link to="/receiving">فتح الاستلام النقدي</Link>
          <Table
            columns={[
              'الحركة',
              'التقرير',
              'الدافع',
              'المبلغ',
              'التاريخ',
              'المراجعة',
            ]}
            rows={model.payments.map((p) => [
              p.id,
              p.report,
              p.payer,
              money(p.amount),
              p.date,
              p.reviewed ? 'مؤكدة' : 'بانتظار المراجعة',
            ])}
          />
        </>
      );
      break;
    case '/financial-reports': {
      const data = reports.map((r) => {
        const { finance: f, blockers } = evidence(model, r);
        return [
          r.id,
          String(r.revision),
          f.gross,
          f.commission,
          f.net,
          f.recorded,
          f.reviewed,
          f.outstanding,
          r.status === 'APPROVED'
            ? 'معتمد'
            : r.status === 'REOPENED'
              ? 'قيد التصحيح'
              : String(blockers.length) + ' موانع',
        ];
      });
      const head = [
        'التقرير',
        'النسخة',
        'التحصيل',
        'العمولة',
        'الصافي',
        'النقد المسجل',
        'النقد المؤكد',
        'المتبقي',
        'الحالة',
      ];
      content = (
        <>
          <div className="choices no-print">
            <Link to="/accounting">فتح المراجعة المالية</Link>
            <button
              className="secondary"
              onClick={() => void exportRows([head, ...data])}
            >
              تصدير Excel
            </button>
            <button className="secondary" onClick={() => void pdf()}>
              حفظ PDF
            </button>
          </div>
          <Table columns={head} rows={data} />
        </>
      );
      break;
    }
    case '/closure':
      content = (
        <>
          <p className="empty">
            الإغلاق النهائي معطّل حتى اعتماد الصلاحية. تظهر الجاهزية فقط.
          </p>
          <Table
            columns={['الدفعة', 'الإيصالات', 'غير معتمدة', 'الجاهزية']}
            rows={model.batches.map((b) => {
              const items = rows.filter((r) => r.batch === b.id);
              const missing = items.filter(
                (i) =>
                  !reports.some(
                    (r) =>
                      r.status === 'APPROVED' &&
                      r.lines.some((l) => l.number === i.number),
                  ),
              ).length;
              return [
                b.name,
                items.length,
                missing,
                items.length && !missing ? 'جاهزة للإغلاق' : 'مفتوحة',
              ];
            })}
          />
        </>
      );
      break;
    case '/archive':
      content = (
        <>
          <p className="empty">
            الأرشفة هنا لتنظيم عرض التقارير المعتمدة، وتظل الأرقام والسجلات
            التاريخية محفوظة.
          </p>
          <Table
            columns={['التقرير', 'الدفعة', 'النسخة', 'الأرشفة']}
            rows={reports
              .filter((r) => r.status === 'APPROVED')
              .map((r) => [
                r.id,
                r.batch,
                r.revision,
                <button
                  className="secondary"
                  onClick={() =>
                    commit(
                      (d) => {
                        d.archived = d.archived.includes(r.id)
                          ? d.archived.filter((x) => x !== r.id)
                          : [...d.archived, r.id];
                      },
                      'تحديث الأرشيف',
                      r.id,
                    )
                  }
                >
                  {model.archived.includes(r.id) ? 'إلغاء الأرشفة' : 'أرشفة'}
                </button>,
              ])}
          />
        </>
      );
      break;
    case '/users':
      content = (
        <>
          <Form
            label="إنشاء حساب اصطناعي"
            run={(f) =>
              commit(
                (d) => {
                  const name = get(f, 'name').trim(),
                    newRole = get(f, 'role') as Role;
                  if (!name || !(newRole in roleNames))
                    throw new Error('أدخل اسماً ودوراً.');
                  d.accounts.push({
                    id: crypto.randomUUID(),
                    name,
                    role: newRole,
                    enabled: true,
                  });
                },
                'إنشاء حساب اصطناعي',
                get(f, 'name'),
              )
            }
          >
            <Field title="الاسم">
              <input name="name" required />
            </Field>
            <Field title="الدور">
              <select name="role">
                {Object.entries(roleNames).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </Form>
          <Table
            columns={['الحساب', 'الدور', 'السماح في المحاكاة']}
            rows={model.accounts.map((a) => [
              a.name,
              roleNames[a.role],
              <button
                className="secondary"
                onClick={() =>
                  commit(
                    (d) => {
                      const row = d.accounts.find((x) => x.id === a.id);
                      if (row) row.enabled = !row.enabled;
                    },
                    'تغيير حالة حساب',
                    a.id,
                  )
                }
              >
                {a.enabled ? 'مفعّل · إيقاف' : 'موقوف · تفعيل'}
              </button>,
            ])}
          />
        </>
      );
      break;
    case '/sync':
      content = (
        <>
          <p role="status">
            النموذج يعمل دون اتصال. لا توجد مزامنة خارجية أو عمليات إرسال معلقة.
          </p>
          <Table
            columns={['المرجع', 'العملية المحلية', 'الحالة']}
            rows={model.history
              .slice(0, 100)
              .map((h) => [h.reference, h.action, 'محفوظ محلياً'])}
          />
        </>
      );
      break;
    case '/google':
      content = (
        <>
          <Field title="الخدمة">
            <select
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value === 'drive' ? 'drive' : 'sheets')
              }
            >
              <option value="sheets">Google Sheets</option>
              <option value="drive">Google Drive</option>
            </select>
          </Field>
          <p>
            {provider === 'sheets'
              ? 'اتجاه النشر المستقبلي: تقارير من المؤسسة إلى Sheets.'
              : 'الوجهة المستقبلية: أرشيف ونسخ خاصة في Drive.'}
          </p>
          <p role="status">غير مهيّأ · ربط الحساب والمزامنة الخارجية مؤجلان.</p>
          <button
            className="secondary"
            onClick={() =>
              notify(false, 'فحص النموذج فقط: لم يُجرَ أي اتصال خارجي.')
            }
          >
            عرض حالة الاتصال
          </button>
        </>
      );
      break;
    case '/backup':
      content = (
        <>
          <p>
            أنشئ نسخة JSON من بيانات النموذج أو استرجع نسخة محلية. تُستبدل مساحة
            النموذج فقط.
          </p>
          <div className="choices">
            <button className="primary" onClick={() => void backup(false)}>
              حفظ نسخة محلية
            </button>
            <button className="secondary" onClick={() => void backup(true)}>
              اختيار نسخة للاستعادة
            </button>
          </div>
          {restore && (
            <div role="alert">
              <p>
                استعادة {restore.receipts.length} إيصالاً واستبدال البيانات
                الحالية؟
              </p>
              <div className="choices">
                <button
                  className="primary"
                  onClick={() => {
                    if (
                      commit(
                        (d) => Object.assign(d, restore),
                        'استعادة نسخة محلية',
                      )
                    )
                      setRestore(null);
                  }}
                >
                  تأكيد الاستعادة
                </button>
                <button className="secondary" onClick={() => setRestore(null)}>
                  إلغاء
                </button>
              </div>
            </div>
          )}
          <p className="empty">لا يوجد نسخ خارجي أو اتصال بـ Google Drive.</p>
        </>
      );
      break;
  }
  return (
    <section className="work-panel">
      <h2>{title}</h2>
      {content}
    </section>
  );
}
