import { useState, type FormEvent } from 'react';
import ExcelJS from 'exceljs';
import {
  outcomes,
  canOperate,
  type Action,
  type Model,
  type Role,
  type ReportedResult,
} from './model';
import { decimal, officialHeaders, sum } from './register';
import { nativeFiles } from './storage';

const { Workbook } = ExcelJS;

const aliases = {
  number: [
    'official receipt number',
    'receipt number',
    'receipt no',
    'receipt',
    'رقم الإيصال',
    'رقم الايصال',
  ],
  amount: [
    'expected amount',
    'amount',
    'gross',
    'المبلغ',
    'المبلغ المتوقع',
    'إجمالي التحصيل',
  ],
  outcome: ['outcome', 'status', 'النتيجة', 'الحالة'],
  next: ['next date', 'موعد المتابعة'],
  donor: ['donor name', 'donor', 'اسم المتبرع', 'إسم المتبرع'],
  address: ['address', 'العنوان', 'عنوان'],
  delivery: [
    'delivery date to collector',
    'delivery date',
    'تاريخ تسليمة',
    'تاريخ تسليمه',
    'تاريخ التسليم',
    'تاريخ التسليم للمحصل',
  ],
  collector: ['collector', 'actual collector', 'المحصل', 'المحصّل'],
  commission: ['commission', 'reported commission', 'العمولة'],
  net: ['net collected cash', 'net', 'صافي النقد', 'الصافي'],
  notes: ['notes', 'ملاحظات'],
  cancellation: ['cancellation reason', 'سبب الإلغاء'],
} as const;
type Key = keyof typeof aliases;
interface Sheet {
  name: string;
  rows: string[][];
}
const officialKeys = [
  'number',
  'donor',
  'amount',
  'address',
  'delivery',
] as const;
const resultKeys = [
  'number',
  'collector',
  'amount',
  'commission',
  'net',
  'outcome',
  'next',
  'cancellation',
  'notes',
] as const;
const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064b-\u065f]/g, '')
    .replace(/\s+/g, ' ');

export async function readWorkbook(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Sheet[]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  if (workbook.worksheets.length > 40)
    throw new Error('عدد الأوراق أكبر من الحد المدعوم.');
  return workbook.worksheets.map((sheet) => {
    if (sheet.rowCount > 10001 || sheet.columnCount > 80)
      throw new Error('الورقة أكبر من الحد المدعوم.');
    return {
      name: sheet.name,
      rows: Array.from({ length: sheet.rowCount }, (_, i) =>
        Array.from({ length: sheet.columnCount }, (_, j) => {
          const cell = sheet.getCell(i + 1, j + 1);
          if (cell.formula) return '=' + cell.formula;
          if (
            typeof cell.value === 'number' &&
            Number.isSafeInteger(cell.value) &&
            /^0+$/.test(cell.numFmt)
          )
            return String(cell.value).padStart(cell.numFmt.length, '0');
          if (cell.value instanceof Date)
            return cell.value.toISOString().slice(0, 10);
          return cell.text;
        }),
      ),
    };
  });
}
export async function saveWorkbook(
  name: string,
  rows: readonly (readonly string[])[],
) {
  return nativeFiles().save('xlsx', await workbookBytes([{ name, rows }]));
}
export async function workbookBytes(
  sheets: readonly {
    name: string;
    rows: readonly (readonly (string | null)[])[];
  }[],
) {
  const workbook = new Workbook();
  for (const { name, rows } of sheets) {
    const sheet = workbook.addWorksheet(name, {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
    });
    rows.forEach((row) => sheet.addRow([...row]));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF183C52' },
    };
    sheet.columns.forEach((column) => {
      column.width = 24;
    });
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export function WorkbookImport({
  model,
  today,
  role,
  actor,
  month,
  groupByDelivery = false,
  run,
}: {
  model: Model;
  today: string;
  role: Role;
  actor: string;
  month?: string;
  groupByDelivery?: boolean;
  run: (actions: Action[], newBatch?: boolean) => boolean;
}) {
  const [mode, setMode] = useState<'official' | 'results'>(
    month || canOperate(role) ? 'official' : 'results',
  );
  const [archive, setArchive] = useState('');
  const [filename, setFilename] = useState('');
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [index, setIndex] = useState(0);
  const [columns, setColumns] = useState<Partial<Record<Key, number>>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = sheets[index]?.rows ?? [];
  const headers = rows[0] ?? [];
  const keys = mode === 'official' ? officialKeys : resultKeys;
  const existing = new Map(model.receipts.map((r) => [r.number, r]));
  const seen = new Set<string>();
  const prepared = rows.slice(1).flatMap((cells, i) => {
    if (cells.every((x) => !x.trim())) return [];
    const get = (key: Key) => cells[columns[key] ?? -1] ?? '';
    const number = get('number'),
      amount = get('amount').trim(),
      raw = get('outcome'),
      next = get('next');
    const receipt = existing.get(number);
    const donor = get('donor'),
      address = get('address'),
      delivery = get('delivery').trim();
    const notes = get('notes'),
      cancellation = get('cancellation');
    const rawCollector = get('collector').trim();
    const collector =
      model.people.find(
        (p) =>
          p.role === 'COLLECTOR' &&
          (p.id === rawCollector || p.name === rawCollector),
      )?.id ??
      (rawCollector ||
        (role === 'COLLECTOR'
          ? actor
          : receipt?.holderId || receipt?.holder || ''));
    const commission = get('commission').trim() || null,
      net = get('net').trim() || null;
    const monetaryError = [amount || null, commission, net].some(
      (v) => v !== null && !decimal.test(v),
    );
    const reconstructed =
      !monetaryError && net !== null && commission !== null
        ? sum([commission, net])
        : null;
    const gross = amount || reconstructed;
    const source = {
      file: '',
      sheet: sheets[index]?.name ?? '',
      row: i + 2,
      cells,
    };
    const outcome = (Object.keys(outcomes) as (keyof typeof outcomes)[]).find(
      (k) => k === raw.trim().toUpperCase() || outcomes[k] === raw,
    );
    let issue = '';
    if (!number.trim() || number !== number.trim())
      issue = 'رقم مفقود أو يحتوي على مسافات خارجية';
    else if (seen.has(number)) issue = 'رقم مكرر داخل الورقة';
    else if (mode === 'official' && existing.has(number))
      issue = 'رقم رسمي مستخدم';
    else if (mode === 'official' && amount && !decimal.test(amount))
      issue = 'مبلغ رسمي غير صالح';
    else if (
      mode === 'official' &&
      month &&
      !groupByDelivery &&
      !delivery.startsWith(month + '-')
    )
      issue = 'تاريخ التسليم خارج الشهر المحدد';
    else if (
      mode === 'official' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(delivery) ||
        !Number.isFinite(Date.parse(delivery)) ||
        new Date(delivery).toISOString().slice(0, 10) !== delivery)
    )
      issue = 'تاريخ التسليم غير صالح. استخدم YYYY-MM-DD.';
    else if (
      mode === 'results' &&
      (!outcome ||
        !collector ||
        monetaryError ||
        (outcome === 'COLLECTED'
          ? !gross || !/[1-9]/.test(gross)
          : !!gross && /[1-9]/.test(gross)) ||
        (outcome === 'CANCELLED' && !cancellation.trim()) ||
        (outcome === 'DEFERRED' && !next.trim()))
    )
      issue = 'تحقق من المحصّل والنتيجة والمبالغ وسبب الإلغاء أو موعد المتابعة.';
    else if (
      mode === 'results' &&
      receipt &&
      rawCollector &&
      collector !== (receipt.holderId ?? receipt.holder) &&
      !model.people.some(
        (p) => p.id === collector && p.supervisor === receipt.holderId,
      )
    )
      issue = 'المحصّل لا يطابق الإسناد الرسمي.';
    seen.add(number);
    return [
      {
        row: i + 2,
        number,
        amount,
        outcome,
        next,
        issue,
        source,
        donor,
        address,
        delivery,
        collector,
        gross,
        commission,
        net,
        notes,
        cancellation,
      },
    ];
  });
  const mapped = keys.map((k) => columns[k] ?? -1).filter((v) => v >= 0);
  const invalidMapping =
    new Set(mapped).size !== mapped.length ||
    (mode === 'official'
      ? mapped.length !== officialKeys.length
      : (columns.number ?? -1) < 0 || (columns.outcome ?? -1) < 0);
  function choose(list: Sheet[], i: number) {
    setIndex(i);
    const heads = list[i]?.rows[0] ?? [];
    setColumns(
      Object.fromEntries(
        Object.entries(aliases).map(([k, names]) => [
          k,
          heads.findIndex((x) =>
            names.some((name) => normalize(name) === normalize(x)),
          ),
        ]),
      ),
    );
  }
  function setFile(name: string, bytes: Uint8Array, list: Sheet[]) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    setArchive(btoa(binary));
    setFilename(name);
    setSheets(list);
    choose(list, 0);
  }
  async function open() {
    setBusy(true);
    setMessage('');
    try {
      const result = await nativeFiles().open('xlsx');
      if (!result) return;
      const list = await readWorkbook(result.bytes);
      setFile(result.name, result.bytes, list);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تعذر قراءة الملف.');
    } finally {
      setBusy(false);
    }
  }
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      if (
        !file.name.toLowerCase().endsWith('.xlsx') ||
        file.size > 6 * 1024 * 1024
      )
        throw new Error('اختر مصنف XLSX لا يزيد عن ٦ ميغابايت.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      setFile(file.name, bytes, await readWorkbook(bytes));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تعذر قراءة الملف.');
    } finally {
      setBusy(false);
    }
  }
  async function sample(results: boolean) {
    try {
      const data = results
        ? [
            ['رقم الإيصال', 'المحصل', 'النتيجة', 'العمولة', 'صافي النقد'],
            ['000901', 'C-1', 'COLLECTED', '10', '190'],
            ['009999', 'C-1', 'COLLECTED', '15', '285'],
          ]
        : [
            officialHeaders,
            [
              '000900',
              'متبرع اصطناعي',
              '1250.50',
              'القاهرة',
              month ? month + '-01' : '2026-10-01',
            ],
            [
              '000901',
              'متبرع اصطناعي',
              '',
              'الجيزة',
              month ? month + '-02' : '2026-10-02',
            ],
            [
              '000902',
              'متبرع اصطناعي',
              '0',
              'القاهرة',
              month ? month + '-03' : '2026-11-01',
            ],
          ];
      if (await saveWorkbook('بيانات اصطناعية', data))
        setMessage('تم حفظ ملف العينة محلياً.');
    } catch (error) {
      setMessage(String(error));
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prepared.length || invalidMapping || prepared.some((r) => r.issue))
      return;
    const form = new FormData(event.currentTarget);
    const actions: Action[] =
      mode === 'official'
        ? [
            {
              type: 'batch',
              name: month ?? String(form.get('name') ?? ''),
              start: month ? month + '-01' : String(form.get('start') ?? ''),
              deadline: month ? '' : String(form.get('deadline') ?? ''),
            },
          ]
        : [];
    const file = crypto.randomUUID();
    actions.push({ type: 'source', id: file, name: filename, bytes: archive });
    for (const r of prepared) {
      const source = { ...r.source, file };
      if (mode === 'official')
        actions.push({
          type: 'receipt',
          batch: '',
          number: r.number,
          expected: r.amount || null,
          official: {
            donor: r.donor,
            address: r.address,
            delivery: r.delivery,
            source,
            original: officialKeys.map(
              (key) => r.source.cells[columns[key] ?? -1] ?? '',
            ),
          },
        });
      else if (r.outcome) {
        const result: ReportedResult = {
          id: crypto.randomUUID(),
          number: r.number,
          collector: r.collector,
          actor: actor || role,
          commission: r.commission,
          net: r.net,
          gross: r.gross,
          outcome: r.outcome,
          at: new Date().toISOString(),
          source,
          notes: r.notes,
        };
        if (!existing.has(r.number))
          actions.push({ type: 'unknown-result', result });
        else
          actions.push({
            type: 'outcome',
            number: r.number,
            outcome: r.outcome,
            gross: r.gross,
            next: r.next || null,
            cancellation: r.cancellation,
            notes: r.notes,
            result,
          });
      }
    }
    if (run(actions, mode === 'official'))
      setMessage('تم تطبيق جميع الصفوف. تؤدي أي أخطاء إلى إلغاء الدفعة كاملة.');
  }
  return (
    <section className="work-panel">
      <h2>استيراد مصنف Excel</h2>
      <p className="empty">
        استخدم بيانات اصطناعية فقط. يُقرأ المصنف محلياً على هذا الجهاز.
      </p>
      <ol className="premium-steps" aria-label="خطوات الاستيراد">
        {[
          'تحميل المصنف',
          'الورقة والأعمدة',
          'المعاينة والتحقق',
          'مراجعة التجميع',
          'تأكيد الاستيراد',
          'النتيجة',
        ].map((label, index) => (
          <li
            key={label}
            aria-current={
              index ===
              (message.startsWith('تم تطبيق')
                ? 5
                : !sheets.length
                  ? 0
                  : invalidMapping
                    ? 1
                    : prepared.some((r) => r.issue)
                      ? 2
                      : 4)
                ? 'step'
                : undefined
            }
          >
            {label}
          </li>
        ))}
      </ol>
      <div className="choices">
        <button className="primary" disabled={busy} onClick={() => void open()}>
          {busy ? 'جارٍ قراءة المصنف' : 'اختيار مصنف Excel'}
        </button>
        <button className="secondary" onClick={() => void sample(false)}>
          حفظ عينة إيصالات
        </button>
        {!month && (
          <button className="secondary" onClick={() => void sample(true)}>
            حفظ عينة نتائج
          </button>
        )}
      </div>
      <label
        className="field premium-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!busy) void pick(event.dataTransfer.files[0]);
        }}
      >
        ملف مصنف محلي
        <span>اسحب ملف XLSX إلى هنا أو اختره من جهازك</span>
        <input
          type="file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </label>
      {!month && (
        <label className="field">
          نوع الاستيراد
          <select
            value={mode}
            onChange={(e) =>
              setMode(e.target.value === 'results' ? 'results' : 'official')
            }
          >
            {canOperate(role) && (
              <option value="official">إيصالات رسمية لدفعة جديدة</option>
            )}
            <option value="results">
              نتائج التحصيل · تشمل الأرقام غير الموجودة
            </option>
          </select>
        </label>
      )}
      {message && <p role="status">{message}</p>}
      {sheets.length > 0 && (
        <>
          <label className="field">
            ورقة العمل · <bdi>{filename}</bdi>
            <select
              value={index}
              onChange={(e) => choose(sheets, Number(e.target.value))}
            >
              {sheets.map((sh, i) => (
                <option value={i} key={i}>
                  {sh.name}
                </option>
              ))}
            </select>
          </label>
          <div className="fields">
            {keys.map((k) => {
              const key = k as Key;
              const names = {
                number: 'رقم الإيصال',
                amount: 'المبلغ',
                outcome: 'النتيجة',
                next: 'موعد المتابعة',
                donor: 'اسم المتبرع',
                address: 'العنوان',
                delivery: 'تاريخ تسليمة',
                collector: 'المحصّل',
                commission: 'العمولة المبلّغ عنها',
                net: 'صافي النقد',
                notes: 'ملاحظات',
                cancellation: 'سبب الإلغاء',
              };
              return (
                <label key={key} className="field">
                  {names[key]}
                  <select
                    value={columns[key] ?? -1}
                    onChange={(e) =>
                      setColumns({ ...columns, [key]: Number(e.target.value) })
                    }
                  >
                    <option value={-1}>غير محدد</option>
                    {headers.map((header, i) => (
                      <option key={i} value={i}>
                        {header || String(i + 1)}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
          {invalidMapping && (
            <p role="alert">اربط الأعمدة المطلوبة بأعمدة مختلفة في الورقة.</p>
          )}
          <p>
            {prepared.length} صف · {prepared.filter((r) => r.issue).length} خطأ
            · معاينة أول 50 صفاً
          </p>
          {groupByDelivery && (
            <p>
              التجميع حسب تاريخ تسليمة:{' '}
              {Object.entries(
                prepared
                  .filter((r) => !r.issue)
                  .reduce<Record<string, number>>((totals, r) => {
                    const key = r.delivery.slice(0, 7);
                    totals[key] = (totals[key] ?? 0) + 1;
                    return totals;
                  }, {}),
              )
                .map(([key, count]) => key + ' (' + count + ')')
                .join(' · ')}
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>الصف</th>
                  <th>رقم الإيصال</th>
                  <th>المبلغ</th>
                  <th>التحقق</th>
                </tr>
              </thead>
              <tbody>
                {prepared.slice(0, 50).map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>
                      <bdi>{r.number}</bdi>
                    </td>
                    <td>{r.amount || 'غير محدد'}</td>
                    <td>{r.issue || 'جاهز للتحقق النهائي'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="fields" onSubmit={submit}>
            {mode === 'official' && !month && (
              <>
                <label className="field">
                  اسم الدفعة
                  <input name="name" required />
                </label>
                <label className="field">
                  البداية
                  <input
                    name="start"
                    type="date"
                    required
                    defaultValue={today}
                  />
                </label>
                <label className="field">
                  الموعد النهائي
                  <input
                    name="deadline"
                    type="date"
                    required
                    defaultValue={today}
                  />
                </label>
              </>
            )}
            <button
              className="primary"
              disabled={
                !prepared.length ||
                invalidMapping ||
                prepared.some((r) => r.issue)
              }
            >
              تطبيق الاستيراد
            </button>
          </form>
        </>
      )}
    </section>
  );
}
