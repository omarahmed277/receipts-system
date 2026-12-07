import { fixtures, type Model } from './model';
const key = 'receipt-windows-prototype-v2';
export const encode = (model: Model) => JSON.stringify({ version: 2, model });
export function decode(text: string): Model {
  const data = JSON.parse(text) as { version?: unknown; model?: Model };
  const m = data.model;
  if (
    data.version !== 2 ||
    !m ||
    typeof m.institution !== 'string' ||
    !Array.isArray(m.batches) ||
    !Array.isArray(m.receipts) ||
    !Array.isArray(m.reports) ||
    !Array.isArray(m.payments) ||
    !Array.isArray(m.history) ||
    !Array.isArray(m.people) ||
    !Array.isArray(m.rules) ||
    !Array.isArray(m.accounts) ||
    !Array.isArray(m.archived) ||
    !Array.isArray(m.notifications) ||
    !m.batches.length ||
    !m.reports.length
  )
    throw new Error('صيغة نسخة النموذج غير صالحة.');
  if (
    new Set(m.receipts.map((r) => r.number)).size !== m.receipts.length ||
    m.receipts.some((r) => !m.batches.some((b) => b.id === r.batch)) ||
    m.payments.some((p) => !m.reports.some((r) => r.id === p.report))
  )
    throw new Error('علاقات نسخة النموذج غير صالحة.');
  return m;
}
export function load(today: string) {
  const native = hostFiles()?.data('load');
  if (native?.error) throw new Error(native.error);
  const stored = native ? native.value : localStorage.getItem(key);
  return stored ? decode(stored) : fixtures(today);
}
export function persist(model: Model) {
  const data = encode(model),
    native = hostFiles()?.data('save', data);
  if (native?.error) throw new Error(native.error);
  if (!native) localStorage.setItem(key, data);
}
interface PrototypeFiles {
  data(
    action: 'load' | 'save',
    value?: string,
  ): { value?: string | null; error?: string };
  open(
    kind: 'xlsx' | 'json' | 'evidence',
  ): Promise<{ name: string; bytes: Uint8Array<ArrayBuffer> } | null>;
  save(kind: 'xlsx' | 'json' | 'pdf', bytes?: Uint8Array): Promise<boolean>;
  print(): Promise<void>;
}
function hostFiles() {
  return (window as Window & { receiptPrototypeFiles?: PrototypeFiles })
    .receiptPrototypeFiles;
}
export function nativeFiles() {
  const files = hostFiles();
  if (!files) throw new Error('افتح تطبيق Windows لاستخدام الملفات.');
  return files;
}
