/** Policy prototype only. The caller must verify the grant and trusted clock natively. */
export interface VerifiedOfflineGrant {
  readonly subject: string;
  readonly device: string;
  readonly assignments: readonly string[];
  readonly expiresAt: number;
}

/** Not an authentication boundary; no client-provided grant is trusted by this function. */
export function evaluateOfflineFixture(
  grant: VerifiedOfflineGrant | null,
  request: {
    subject: string;
    device: string;
    assignment: string;
    now: number;
    unlocked: boolean;
    clockTrusted: boolean;
  },
): boolean {
  return Boolean(
    grant &&
    request.unlocked &&
    request.clockTrusted &&
    Number.isFinite(request.now) &&
    Number.isFinite(grant.expiresAt) &&
    request.now < grant.expiresAt &&
    grant.subject === request.subject &&
    grant.device === request.device &&
    grant.assignments.includes(request.assignment),
  );
}
