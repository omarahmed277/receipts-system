import { describe, expect, it } from 'vitest';
import {
  approvalBlockers,
  calculateReceipt,
  calculateReport,
  collectionTiming,
  isSubmissionEligible,
} from '../../packages/financial-engine/src/index';

describe('V4.2 domain rules', () => {
  it.each([
    ['12.49', '12'],
    ['12.50', '13'],
    ['12.51', '13'],
  ])('rounds %s half up to %s', (value, rounded) => {
    expect(
      calculateReceipt({
        outcome: 'COLLECTED',
        gross: '100',
        expected: '100',
        rule: { version: 'v1', method: 'FIXED_AMOUNT', value },
      }).rounded,
    ).toBe(rounded);
  });

  it('uses explicit basis and sums independently rounded receipts', () => {
    const item = calculateReceipt({
      outcome: 'COLLECTED',
      gross: '100',
      expected: '105',
      rule: {
        version: 'v7',
        method: 'PERCENTAGE',
        basis: 'OFFICIAL_EXPECTED',
        value: '10',
      },
    });
    expect(item).toMatchObject({
      calculated: '10.5',
      rounded: '11',
      rule: { version: 'v7' },
    });
    expect(
      calculateReport(
        [item, item],
        [
          { amount: '100.0001', reviewed: true },
          { amount: '78.0000', reviewed: false },
        ],
      ),
    ).toMatchObject({
      gross: '200',
      commission: '22',
      net: '178',
      reviewed: '100.0001',
      outstanding: '77.9999',
      settlementState: 'PARTIALLY_PAID',
    });
  });

  it('permits the three terminal outcomes and keeps open outcomes out of reports', () => {
    expect(
      (['COLLECTED', 'CANCELLED', 'RETURNED'] as const).every(
        isSubmissionEligible,
      ),
    ).toBe(true);
    expect(
      (['PENDING', 'DEFERRED', 'UNCOLLECTED'] as const).some(
        isSubmissionEligible,
      ),
    ).toBe(false);
    expect(
      calculateReceipt({ outcome: 'RETURNED', gross: null, expected: '50' })
        .authorized,
    ).toBe('0');
    expect(
      calculateReceipt({ outcome: 'CANCELLED', gross: '0', expected: '90' })
        .authorized,
    ).toBe('0');
    expect(
      calculateReceipt({ outcome: 'UNCOLLECTED', gross: null, expected: '90' })
        .authorized,
    ).toBe('0');
    expect(() =>
      calculateReceipt({ outcome: 'RETURNED', gross: '10', expected: '90' }),
    ).toThrow();
  });

  it('requires an attributed override and preserves the pre-override figure', () => {
    const input = {
      outcome: 'COLLECTED',
      gross: '99',
      expected: '99',
      rule: { version: 'v1', method: 'MANUAL_AMOUNT', value: '10.5' },
    } as const;
    expect(() =>
      calculateReceipt({
        ...input,
        override: { role: 'ADMIN', actorId: 'a', reason: ' ', value: '7.5' },
      }),
    ).toThrow();
    expect(
      calculateReceipt({
        ...input,
        override: {
          role: 'ACCOUNTANT',
          actorId: 'a',
          reason: 'Reviewed exception',
          value: '7.5',
        },
      }),
    ).toMatchObject({ calculated: '10.5', rounded: '11', authorized: '8' });
  });

  it('distinguishes recorded cash, reviewed cash, overpayment and stale review', () => {
    const result = calculateReport(
      [{ gross: '20', authorized: '0' }],
      [
        { amount: '25', reviewed: true },
        { amount: '1', reviewed: false },
      ],
    );
    expect(result).toMatchObject({
      recorded: '26',
      reviewed: '25',
      outstanding: '-5',
      settlementState: 'OVERPAID',
    });
    expect(
      approvalBlockers({
        revision: '2',
        reviewedRevision: '1',
        settlementCount: 2,
        reviewedSettlementCount: 1,
        outstanding: result.outstanding,
        missingPhysicalReturns: 1,
        blockingDiscrepancies: 1,
      }),
    ).toEqual([
      'CURRENT_ACCOUNTANT_REVIEW_REQUIRED',
      'UNREVIEWED_SETTLEMENTS',
      'OVERPAYMENT',
      'PHYSICAL_RECEIPTS_MISSING',
      'BLOCKING_DISCREPANCIES',
    ]);
    expect(
      approvalBlockers({
        revision: '1',
        reviewedRevision: '1',
        settlementCount: 0,
        reviewedSettlementCount: 0,
        outstanding: '0',
        missingPhysicalReturns: 0,
        blockingDiscrepancies: 0,
      }),
    ).toEqual([]);
    expect(() =>
      calculateReport([], [{ amount: '-1', reviewed: true }]),
    ).toThrow();
  });
  it('derives overdue for open receipts from the supplied business date without changing outcomes', () => {
    expect(
      collectionTiming('2026-11-01', '2026-11-30', '2026-12-06', 'DEFERRED'),
    ).toEqual({ durationDays: 29, remainingDays: -6, overdue: true });
    expect(
      collectionTiming('2026-11-01', '2026-11-30', '2026-12-06', 'CANCELLED')
        .overdue,
    ).toBe(false);
    expect(() =>
      collectionTiming('2026-11-01', '2026-11-31', '2026-12-06', 'PENDING'),
    ).toThrow();
  });
});
