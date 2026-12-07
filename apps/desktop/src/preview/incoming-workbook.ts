import type { IncomingReceiptUpdate } from '../../../../packages/shared-types/src/receipt-update';
import { applyIncoming } from './institution-model';
import { outcomes, type Model } from './model';
import { readWorkbook } from './workbooks';

export const incomingHeaders = [
  'معرّف العملية',
  'رقم الايصال',
  'النتيجة',
  'نوع المبلغ',
  'المبلغ',
  'العمولة',
  'تاريخ التحصيل',
  'تاريخ تقديم النتيجة',
  'السبب',
  'ملاحظات',
  'مقدم النتيجة',
  'نسخة الإيصال',
];

export async function parseIncomingWorkbook(
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
) {
  if (bytes.length > 6 * 1024 * 1024 || !name.toLowerCase().endsWith('.xlsx'))
    throw new Error('اختر مصنف XLSX لا يتجاوز ٦ ميغابايت.');
  const first = (await readWorkbook(bytes))[0];
  if (
    !first ||
    incomingHeaders.some((h, i) => first.rows[0]?.[i]?.trim() !== h)
  )
    throw new Error('استخدم رؤوس المصنف الاصطناعي كما هي.');
  const items = first.rows.slice(1).flatMap((cells, index) => {
    if (cells.every((v) => !v.trim())) return [];
    const [
      operationId = '',
      receiptNumber = '',
      status = '',
      basis = '',
      amount = '',
      commission = '',
      collectionDate = '',
      timestamp = '',
      reason = '',
      notes = '',
      actorId = '',
      revision = '',
    ] = cells;
    const outcome = (
      Object.keys(outcomes) as IncomingReceiptUpdate['outcome'][]
    ).find((key) => status === key || status === outcomes[key]);
    if (
      !outcome ||
      !/^\d+$/.test(revision) ||
      !['GROSS', 'NET', ''].includes(basis) ||
      !!amount !== !!basis
    )
      throw new Error(
        'الصف ' + (index + 2) + ': تحقق من النتيجة ونوع المبلغ والنسخة.',
      );
    const payload: IncomingReceiptUpdate = {
      operationId,
      receiptNumber,
      outcome,
      cash: basis === 'GROSS' || basis === 'NET' ? { basis, amount } : null,
      commission: commission.trim() || null,
      collectionDate,
      submittedAt:
        timestamp.length === 10 ? timestamp + 'T12:00:00+02:00' : timestamp,
      reason,
      notes,
      actorId,
      receiptRevision: Number(revision),
    };
    return [{ payload, cells, row: index + 2 }];
  });
  if (!items.length) throw new Error('لا توجد نتائج في المصنف.');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const archive = btoa(binary);
  return (model: Model) => {
    const file = crypto.randomUUID();
    let count = 0;
    for (const item of items) {
      try {
        if (
          applyIncoming(model, item.payload, {
            file,
            sheet: first.name,
            row: item.row,
            cells: item.cells,
          })
        )
          count++;
      } catch (error) {
        throw new Error(
          'الصف ' +
            item.row +
            ': ' +
            (error instanceof Error ? error.message : String(error)),
          { cause: error },
        );
      }
    }
    if (count)
      model.sources = { ...model.sources, [file]: { name, bytes: archive } };
    return count + ' نتيجة جديدة · ' + (items.length - count) + ' مكررة';
  };
}
