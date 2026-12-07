import { describe, expect, it } from 'vitest';
import {
  apply,
  fixtures,
  type Model,
  type ReportedResult,
} from '../../apps/desktop/src/preview/model';
import { monthlySheets } from '../../apps/desktop/src/preview/monthly';
import { registerRows } from '../../apps/desktop/src/preview/register';
import {
  readWorkbook,
  workbookBytes,
} from '../../apps/desktop/src/preview/workbooks';
import { decode, encode } from '../../apps/desktop/src/preview/storage';

const at = '2026-12-07T10:00:00.000Z';
function official(model: Model, number: string, expected: string | null) {
  const added = apply(
    model,
    'ADMIN',
    {
      type: 'receipt',
      batch: model.batches[0]!.id,
      number,
      expected,
      official: {
        donor: '=SUM(A1:A2)',
        address: 'القاهرة',
        delivery: '2026-09-03',
      },
    },
    at,
  );
  return apply(
    added,
    'ADMIN',
    { type: 'assign', number, holder: 'محصّل', person: 'C-1' },
    at,
  );
}
function result(number: string, net: string): ReportedResult {
  return {
    id: 'source-' + number,
    number,
    collector: 'C-1',
    actor: 'C-1',
    at,
    outcome: 'COLLECTED',
    commission: '10',
    net,
    gross: '200',
    source: { file: 'test', sheet: 'sheet', row: 2, cells: [number, net] },
    notes: '',
  };
}
function report(model: Model, number: string, net: string) {
  return apply(
    model,
    'COLLECTOR',
    {
      type: 'outcome',
      number,
      gross: '200',
      next: null,
      outcome: 'COLLECTED',
      result: result(number, net),
    },
    at,
    'C-1',
  );
}

describe('monthly reconciliation prototype', () => {
  it('keeps delivery month and exact reconciliation, preserves null and zero, and excludes unknown results', () => {
    let model = fixtures('2026-12-07');
    for (const [number, expected, net] of [
      ['000001', '200', '190'],
      ['000002', '200', '189.997'],
      ['000003', '200', '190.003'],
      ['000004', null, '190'],
      ['000005', '0', '190'],
    ] as const)
      model = report(official(model, number, expected), number, net);
    const unknown = result('000006', '190');
    model = apply(
      model,
      'COLLECTOR',
      { type: 'unknown-result', result: unknown },
      at,
      'C-1',
    );
    const rows = registerRows(decode(encode(model))).filter(
      (r) => r.month === '2026-09',
    );
    expect(rows.map((r) => [r.receipt.number, r.status, r.difference])).toEqual(
      [
        ['000001', 'MATCHED', '0'],
        ['000002', 'SHORTAGE', '0.003'],
        ['000003', 'EXCESS', '-0.003'],
        ['000004', 'NOT_APPLICABLE', null],
        ['000005', 'EXCESS', '-200'],
      ],
    );
    expect(monthlySheets(model, '2026-09')[2]?.rows).toHaveLength(5);
    expect(monthlySheets(model, '2026-12')[3]?.rows).toContainEqual(
      expect.arrayContaining([
        'UNKNOWN_RECEIPT_NUMBER',
        '000006',
        '190',
        '200',
      ]),
    );
    expect(() =>
      report(official(model, '000007', '200'), '000007', 'invalid'),
    ).toThrow();
    expect(() => official(model, '000007', '12x')).toThrow();
    expect(() =>
      apply(
        model,
        'COLLECTOR',
        {
          type: 'outcome',
          number: '000005',
          gross: '200',
          next: null,
          outcome: 'COLLECTED',
          result: result('000005', '190'),
        },
        at,
        'C-2',
      ),
    ).toThrow();
  });
  it('requires explicit exact-number resolution, counting the cash once', () => {
    const unknown = result('000008', '190');
    let model = apply(
      fixtures('2026-12-07'),
      'COLLECTOR',
      { type: 'unknown-result', result: unknown },
      at,
      'C-1',
    );
    const resolve = {
      type: 'resolve-result',
      id: unknown.id,
      note: 'تم التحقق من الرقم والإسناد',
    } as const;
    expect(() => apply(model, 'ACCOUNTANT', resolve, at)).toThrow();
    model = official(model, '000008', '200');
    model = apply(model, 'ACCOUNTANT', resolve, at);
    expect(
      registerRows(model).find((r) => r.receipt.number === '000008')?.status,
    ).toBe('MATCHED');
    expect(
      monthlySheets(model, '2026-12')[3]
        ?.rows.find((r) => r[1] === '000008')
        ?.slice(4, 8),
    ).toEqual([null, null, null, null]);
    expect(model.receiptReviews?.['unknown:' + unknown.id]).toHaveLength(1);
    expect(() => apply(model, 'ACCOUNTANT', resolve, at)).toThrow();
  });
  it('generates five Excel tabs with text identifiers and formula-like names as literal cells', async () => {
    let model = official(fixtures('2026-12-07'), '000008', null);
    model = official(model, '000009', '0');
    const workbook = await readWorkbook(
      await workbookBytes(monthlySheets(model, '2026-09')),
    );
    expect(workbook.map((s) => s.name)).toEqual([
      'السجل الأصلي',
      'إيصالات الشهر',
      'المطابقة المالية',
      'الإيصالات غير المحددة',
      'التسويات والتقفيل',
    ]);
    expect(workbook[0]?.rows[1]).toEqual([
      '000008',
      '=SUM(A1:A2)',
      '',
      'القاهرة',
      '2026-09-03',
    ]);
    expect(workbook[0]?.rows[2]?.[2]).toBe('0');
  });
});
