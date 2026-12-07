import { calculateReport } from '@receipts/financial-engine';
import {
  currentReports,
  receiptFinance,
  type Model,
  type Receipt,
} from './model';

export const officialHeaders = [
  'رقم الايصال',
  'اسم المتبرع',
  'المبلغ',
  'العنوان',
  'تاريخ تسليمة',
];
export const decimal = /^[0-9]{1,30}(\.[0-9]{1,20})?$/;
const scale = 10n ** 20n;
const exact = (value: string) => {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole!) * scale + BigInt(fraction.padEnd(20, '0'));
};
function format(value: bigint) {
  const absolute = value < 0n ? -value : value;
  const fraction = String(absolute % scale)
    .padStart(20, '0')
    .replace(/0+$/, '');
  return (
    (value < 0n ? '-' : '') +
    String(absolute / scale) +
    (fraction ? '.' + fraction : '')
  );
}
export const sum = (values: (string | null)[]) =>
  format(
    values.reduce(
      (total, item) => total + (item === null ? 0n : exact(item)),
      0n,
    ),
  );
export const subtract = (left: string, right: string) =>
  format(exact(left) - exact(right));
export function receiptDate(model: Model, receipt: Receipt) {
  return (
    receipt.official?.delivery ||
    model.batches.find((b) => b.id === receipt.batch)?.start ||
    ''
  );
}
export function registerRows(model: Model) {
  const updates = new Map(
    (model.institutionV5?.updates ?? [])
      .filter((item) => item.official)
      .map((item) => [item.payload.receiptNumber, item]),
  );
  const lines = new Map(
    currentReports(model).flatMap((report) =>
      report.lines.map((line) => [line.number, { line, report }] as const),
    ),
  );
  return model.receipts.map((receipt) => {
    const update = updates.get(receipt.number);
    const entry = lines.get(receipt.number);
    let line = entry?.line;
    if (!line && receipt.outcome === 'COLLECTED') {
      try {
        line = {
          number: receipt.number,
          outcome: receipt.outcome,
          ...receiptFinance(model, receipt),
        };
      } catch {
        /* Missing or inapplicable commission rule leaves the draft pending. */
      }
    }
    const authorized =
      receipt.outcome === 'COLLECTED'
        ? update
          ? update.commission
          : (line?.authorized ?? null)
        : null;
    const net =
      receipt.outcome !== 'COLLECTED'
        ? null
        : update
          ? update.net
          : (receipt.result?.net ??
            (line ? calculateReport([line], []).net : null));
    const gross =
      authorized !== null && net !== null ? sum([authorized, net]) : null;
    const difference =
      receipt.expected !== null && gross !== null
        ? exact(receipt.expected) - exact(gross)
        : null;
    const status =
      receipt.expected === null
        ? 'NOT_APPLICABLE'
        : difference === null
          ? 'PENDING'
          : difference === 0n
            ? 'MATCHED'
            : difference > 0n
              ? 'SHORTAGE'
              : 'EXCESS';
    const date = receiptDate(model, receipt);
    const collector = model.people.find(
      (p) => p.id === (receipt.result?.collector ?? receipt.holderId),
    );
    return {
      receipt,
      date,
      month: date.slice(0, 7),
      collector:
        collector?.name ?? (receipt.result?.collector || receipt.holder),
      supervisor: collector?.supervisor ?? '',
      authorized,
      net,
      gross,
      status,
      difference: difference === null ? null : format(difference),
      approval: entry?.report.status ?? 'DRAFT',
    };
  });
}
