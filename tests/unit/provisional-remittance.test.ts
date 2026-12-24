import { describe, expect, it } from 'vitest';
import {
  calculateProvisionalRemittance,
  isLocalRemittanceEligible,
} from '../../packages/financial-engine/src/index';

describe('collector reported provisional remittance', () => {
  it('uses gross before reported commission without authorizing or rounding it', () => {
    expect(
      calculateProvisionalRemittance([
        { gross: '500', reportedCommission: '30' },
      ]),
    ).toEqual({
      gross: '500',
      reportedCommission: '30',
      provisionalNet: '470',
    });
    expect(
      calculateProvisionalRemittance([
        { gross: '0.3', reportedCommission: '0.1' },
        {
          gross: '0.00000000000000000002',
          reportedCommission: '0.00000000000000000001',
        },
      ]),
    ).toEqual({
      gross: '0.30000000000000000002',
      reportedCommission: '0.10000000000000000001',
      provisionalNet: '0.20000000000000000001',
    });
  });

  it('rejects incomplete, nonpositive, negative or excessive reported amounts', () => {
    for (const item of [
      { gross: '12.', reportedCommission: '0' },
      { gross: '0', reportedCommission: '0' },
      { gross: '1', reportedCommission: '-1' },
      { gross: '1', reportedCommission: '2' },
    ])
      expect(() => calculateProvisionalRemittance([item])).toThrow();
  });

  it('applies owner-approved status and safety gates without deciding physical custody', () => {
    const input = {
      outcome: 'COLLECTED' as const,
      financiallyValid: true,
      fullyCollected: true,
      unresolvedDiscrepancy: false,
      activeClaim: false,
      hasUncommittedEdit: false,
    };
    for (const outcome of ['COLLECTED', 'CANCELLED', 'RETURNED'] as const)
      expect(isLocalRemittanceEligible({ ...input, outcome })).toBe(true);
    for (const outcome of ['PENDING', 'UNCOLLECTED', 'DEFERRED'] as const)
      expect(isLocalRemittanceEligible({ ...input, outcome })).toBe(false);
    for (const change of [
      { fullyCollected: false },
      { financiallyValid: false },
      { unresolvedDiscrepancy: true },
      { activeClaim: true },
      { hasUncommittedEdit: true },
    ])
      expect(isLocalRemittanceEligible({ ...input, ...change })).toBe(false);
    expect(
      isLocalRemittanceEligible({
        ...input,
        outcome: 'RETURNED',
        fullyCollected: false,
      }),
    ).toBe(true);
  });
});
