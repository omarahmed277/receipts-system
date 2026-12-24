import { describe, expect, it } from 'vitest';
import { evaluateOfflineFixture } from '../../packages/local-database/src/offline-fixture';

describe('offline grant policy fixture, not an authentication boundary', () => {
  const grant = {
    subject: 'synthetic-a',
    device: 'device-a',
    assignments: ['assignment-a'],
    expiresAt: 1000,
  };
  const request = {
    subject: 'synthetic-a',
    device: 'device-a',
    assignment: 'assignment-a',
    now: 999,
    unlocked: true,
    clockTrusted: true,
  };
  it('allows a matching, unlocked, unexpired fixture', () => {
    expect(evaluateOfflineFixture(grant, request)).toBe(true);
  });
  it('denies expiry, other subjects, devices, assignments, locked state, untrusted time and absent grants', () => {
    expect(evaluateOfflineFixture(grant, { ...request, now: 1000 })).toBe(
      false,
    );
    expect(
      evaluateOfflineFixture(grant, { ...request, subject: 'synthetic-b' }),
    ).toBe(false);
    expect(
      evaluateOfflineFixture(grant, { ...request, device: 'device-b' }),
    ).toBe(false);
    expect(
      evaluateOfflineFixture(grant, { ...request, assignment: 'assignment-b' }),
    ).toBe(false);
    expect(evaluateOfflineFixture(grant, { ...request, unlocked: false })).toBe(
      false,
    );
    expect(
      evaluateOfflineFixture(grant, { ...request, clockTrusted: false }),
    ).toBe(false);
    expect(evaluateOfflineFixture(null, request)).toBe(false);
  });
});
