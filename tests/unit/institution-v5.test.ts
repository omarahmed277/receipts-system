import { describe, expect, it } from 'vitest';
import {
  applyIncoming,
  closeMonth,
  monthSummary,
  recordCash,
  reviewMonth,
} from '../../apps/desktop/src/preview/institution-model';
import {
  fixtures,
  type Model,
  type Receipt,
} from '../../apps/desktop/src/preview/model';
import { monthlySheets } from '../../apps/desktop/src/preview/monthly';
import { decode, encode } from '../../apps/desktop/src/preview/storage';
import {
  readWorkbook,
  workbookBytes,
} from '../../apps/desktop/src/preview/workbooks';
import type { IncomingReceiptUpdate } from '../../packages/shared-types/src';

const source = { file: 'synthetic', sheet: 'test', row: 2, cells: ['000003'] };
const date = '2026-12-05';
const month = '2026-09';
const base: IncomingReceiptUpdate = {
  operationId: 'op',
  receiptNumber: '000003',
  outcome: 'COLLECTED',
  cash: { basis: 'GROSS', amount: '100' },
  commission: '4.5',
  collectionDate: '2026-10-03',
  submittedAt: date + 'T10:00:00Z',
  reason: '',
  notes: '',
  actorId: 'synthetic',
  receiptRevision: 0,
};
function setup(expected: string | null = '100'): Model {
  const model = fixtures(date);
  const row: Receipt = {
    number: base.receiptNumber,
    batch: model.batches[0]!.id,
    expected,
    gross: null,
    outcome: 'PENDING',
    holder: '',
    received: false,
    next: null,
    official: { donor: 'متبرع اصطناعي', address: '', delivery: month + '-01' },
  };
  model.receipts.push(row);
  return model;
}
describe('institution V5 individual updates', () => {
  it('round-trips the canonical five-sheet V5 export', async () => {
    const model = setup(null);
    model.receipts.at(-1)!.official!.donor = '=SUM(A1:A2)';
    applyIncoming(model, base, source);
    const data = monthlySheets(model, month, true);
    const workbook = await readWorkbook(await workbookBytes(data));
    expect(workbook.map((w) => w.name)).toEqual([
      'السجل الأصلي',
      'إيصالات الشهر',
      'المطابقة المالية',
      'الإيصالات غير المحددة',
      'التسويات والتقفيل',
    ]);
    expect(workbook[0]?.rows[1]?.slice(0, 3)).toEqual([
      '000003',
      '=SUM(A1:A2)',
      '',
    ]);
    expect(workbook[3]?.rows[1]).toEqual(
      expect.arrayContaining([
        'UNSPECIFIED_EXPECTED_AMOUNT',
        '95',
        'NOT_APPLICABLE',
      ]),
    );
    expect(workbook[4]?.rows.some((r) => r[0] === 'النقد المستلم')).toBe(true);
  });
  it('uses the original delivery register and exact per-receipt gross and net', () => {
    const model = setup();
    expect(applyIncoming(model, base, source)).toBe(true);
    expect(applyIncoming(model, base, source)).toBe(false);
    expect(() =>
      applyIncoming(model, { ...base, notes: 'different' }, source),
    ).toThrow();
    const summary = monthSummary(model, month);
    expect([
      summary.gross,
      summary.commission,
      summary.net,
      summary.actual,
    ]).toEqual(['100', '5', '95', '0']);
    expect(summary.matched[0]?.receipt.number).toBe('000003');
    expect(
      monthSummary(model, '2026-12').rows.some(
        (r) => r.receipt.number === '000003',
      ),
    ).toBe(false);
    expect(() =>
      applyIncoming(model, { ...base, operationId: 'op2' }, source),
    ).toThrow();
    expect(
      applyIncoming(
        model,
        {
          ...base,
          operationId: 'op2',
          receiptRevision: 1,
          cash: { basis: 'NET', amount: '94.90' },
        },
        source,
      ),
    ).toBe(true);
    expect(monthSummary(model, month).differences[0]?.difference).toBe('0.1');
    expect(model.institutionV5?.updates).toHaveLength(2);
  });
  it('preserves unknown and unspecified cash independently and counts only the latest unknown revision', () => {
    const model = setup(null);
    applyIncoming(model, base, source);
    applyIncoming(
      model,
      { ...base, operationId: 'unknown', receiptNumber: '000005' },
      source,
    );
    applyIncoming(
      model,
      {
        ...base,
        operationId: 'unknown2',
        receiptNumber: '000005',
        receiptRevision: 1,
        cash: { basis: 'NET', amount: '82' },
      },
      source,
    );
    const original = monthSummary(model, month);
    expect(original.unspecified[0]?.status).toBe('NOT_APPLICABLE');
    expect(original.unspecified[0]?.net).toBe('95');
    expect(original.primary).toHaveLength(0);
    expect(monthSummary(model, '2026-12').unknown.map((r) => r.net)).toEqual([
      '82',
    ]);
    expect(model.receipts.find((r) => r.number === '000005')).toBeUndefined();
    expect(
      monthlySheets(model, '2026-12', true)[3]?.rows.find(
        (r) => r[1] === '000005',
      )?.[6],
    ).toBeNull();
  });
  it('permits review while open, invalidates stale review, and closes only with exact cash', () => {
    const model = setup();
    reviewMonth(model, month, 'لا تزال الإيصالات مفتوحة', date);
    expect(monthSummary(model, month).reviewed).toBe(true);
    expect(() => closeMonth(model, month, date)).toThrow();
    applyIncoming(model, base, source);
    expect(monthSummary(model, month).reviewed).toBe(false);
    expect(() => recordCash(model, month, '95.01', date, 'زيادة')).toThrow();
    recordCash(model, month, '95', date, 'مرجع الاستلام');
    reviewMonth(model, month, 'تم التحقق', date);
    closeMonth(model, month, date);
    const restored = decode(encode(model));
    expect(monthSummary(restored, month).state.closed).toBe(date);
    expect(() =>
      applyIncoming(
        restored,
        { ...base, operationId: 'late', receiptRevision: 1 },
        source,
      ),
    ).toThrow();
    expect(() => recordCash(restored, month, '1', date, 'مرجع')).toThrow();
  });
});
