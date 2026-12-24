export type CollectionOutcome =
  | 'PENDING'
  | 'COLLECTED'
  | 'UNCOLLECTED'
  | 'DEFERRED'
  | 'CANCELLED'
  | 'RETURNED';

export function isSubmissionEligible(outcome: CollectionOutcome) {
  return (
    outcome === 'COLLECTED' || outcome === 'CANCELLED' || outcome === 'RETURNED'
  );
}

/** Mobile selection is provisional; final physical custody is an institution decision. */
export function isLocalRemittanceEligible(input: {
  outcome: CollectionOutcome;
  financiallyValid: boolean;
  fullyCollected: boolean;
  unresolvedDiscrepancy: boolean;
  activeClaim: boolean;
  hasUncommittedEdit: boolean;
}) {
  if (
    input.activeClaim ||
    input.hasUncommittedEdit ||
    input.unresolvedDiscrepancy ||
    !input.financiallyValid
  )
    return false;
  return (
    input.outcome === 'CANCELLED' ||
    input.outcome === 'RETURNED' ||
    (input.outcome === 'COLLECTED' && input.fullyCollected)
  );
}

/** Caller supplies the organization's calendar date. The result has no lifecycle side effects. */
export function collectionTiming(
  startsOn: string,
  deadlineOn: string,
  today: string,
  outcome: CollectionOutcome,
) {
  function ordinal(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new Error('Invalid calendar date');
    const date = new Date(value + 'T00:00:00.000Z');
    if (
      !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw new Error('Invalid calendar date');
    return date.valueOf() / 86400000;
  }
  const durationDays = ordinal(deadlineOn) - ordinal(startsOn);
  if (durationDays < 0) throw new Error('Collection deadline precedes start');
  const remainingDays = ordinal(deadlineOn) - ordinal(today);
  return {
    durationDays,
    remainingDays,
    overdue: remainingDays < 0 && !isSubmissionEligible(outcome),
  };
}

// Fixed transport precision is a validation envelope. Values are never truncated.
const scale = 10n ** 20n;
function parse(value: string): bigint {
  if (!/^-?[0-9]{1,30}(\.[0-9]{1,20})?$/.test(value))
    throw new Error('Invalid exact decimal');
  const [whole = '0', fraction = ''] = value.replace(/^-/, '').split('.');
  const amount = BigInt(whole) * scale + BigInt(fraction.padEnd(20, '0'));
  return value.startsWith('-') ? -amount : amount;
}

function format(amount: bigint, precision = 20) {
  const sign = amount < 0n ? '-' : '';
  const absolute = amount < 0n ? -amount : amount;
  const digits = absolute.toString().padStart(precision + 1, '0');
  const fraction = digits.slice(-precision).replace(/0+$/, '');
  return sign + digits.slice(0, -precision) + (fraction ? '.' + fraction : '');
}

export type CommissionRule =
  | {
      version: string;
      method: 'PERCENTAGE';
      basis: 'GROSS' | 'OFFICIAL_EXPECTED';
      value: string;
    }
  | {
      version: string;
      method: 'FIXED_AMOUNT' | 'MANUAL_AMOUNT';
      value: string;
    };

export interface CommissionOverride {
  role: 'ADMIN' | 'ACCOUNTANT';
  actorId: string;
  reason: string;
  value: string;
}

export function roundCommissionEGP(value: string): string {
  const amount = parse(value);
  if (amount < 0n) throw new Error('Negative commission');
  return ((amount + scale / 2n) / scale).toString();
}

/** Collector-reported values only; this does not authorize or round commission. */
export function calculateProvisionalRemittance(
  items: readonly { gross: string; reportedCommission: string }[],
) {
  let gross = 0n;
  let reportedCommission = 0n;
  for (const item of items) {
    const amount = parse(item.gross);
    const commission = parse(item.reportedCommission);
    if (amount <= 0n || commission < 0n || commission > amount)
      throw new Error('Invalid reported collection or commission');
    gross += amount;
    reportedCommission += commission;
  }
  return {
    gross: format(gross),
    reportedCommission: format(reportedCommission),
    provisionalNet: format(gross - reportedCommission),
  };
}

export function calculateReceipt(input: {
  outcome: CollectionOutcome;
  gross: string | null;
  expected: string | null;
  rule?: CommissionRule;
  override?: CommissionOverride;
}) {
  const gross = input.gross === null ? null : parse(input.gross);
  if (input.outcome !== 'COLLECTED') {
    if (gross !== null && gross !== 0n)
      throw new Error('Non-collected gross requires a reviewed correction');
    if (input.override)
      throw new Error('No commission override for this outcome');
    return {
      gross: '0',
      calculated: '0',
      rounded: '0',
      authorized: '0',
      rule: null,
      override: null,
    };
  }
  if (gross === null || gross <= 0n || !input.rule)
    throw new Error('Positive gross and a versioned rule required');
  const rule = input.rule;
  if (!rule.version.trim()) throw new Error('Commission rule version required');
  const value = parse(rule.value);
  if (value < 0n) throw new Error('Negative commission');
  const percentage = rule.method === 'PERCENTAGE';
  if (percentage && value > 100n * scale)
    throw new Error('Percentage exceeds 100');
  const basis =
    rule.method === 'PERCENTAGE' && rule.basis === 'OFFICIAL_EXPECTED'
      ? input.expected === null
        ? null
        : parse(input.expected)
      : gross;
  if (basis === null || basis < 0n)
    throw new Error('Missing or invalid commission basis');
  const numerator = percentage ? basis * value : value;
  const denominator = percentage ? scale * scale * 100n : scale;
  const rounded = (numerator + denominator / 2n) / denominator;
  const override = input.override;
  let authorized = rounded;
  if (override) {
    if (
      !['ADMIN', 'ACCOUNTANT'].includes(override.role) ||
      !override.actorId.trim() ||
      !override.reason.trim()
    )
      throw new Error('Authorized, attributed override reason required');
    const amount = parse(override.value);
    if (amount < 0n) throw new Error('Negative commission override');
    authorized = (amount + scale / 2n) / scale;
  }
  if (authorized * scale > gross) throw new Error('Commission exceeds gross');
  return {
    gross: format(gross),
    calculated: percentage ? format(numerator, 42) : format(numerator),
    rounded: rounded.toString(),
    authorized: authorized.toString(),
    rule: { ...rule },
    override: override ? { ...override } : null,
  };
}

export function calculateReport(
  items: readonly { gross: string; authorized: string }[],
  settlements: readonly { amount: string; reviewed: boolean }[],
) {
  const gross = items.reduce((sum, item) => sum + parse(item.gross), 0n);
  const commission = items.reduce((sum, item) => {
    const amount = parse(item.authorized);
    if (amount < 0n || amount % scale !== 0n || amount > parse(item.gross))
      throw new Error('Invalid authorized receipt commission');
    return sum + amount;
  }, 0n);
  let recorded = 0n;
  let reviewed = 0n;
  for (const item of settlements) {
    const amount = parse(item.amount);
    if (amount <= 0n) throw new Error('Cash installments must be positive');
    recorded += amount;
    if (item.reviewed) reviewed += amount;
  }
  const net = gross - commission;
  const outstanding = net - reviewed;
  return {
    gross: format(gross),
    commission: format(commission),
    net: format(net),
    recorded: format(recorded),
    reviewed: format(reviewed),
    outstanding: format(outstanding),
    settlementState:
      outstanding < 0n
        ? 'OVERPAID'
        : outstanding === 0n
          ? 'FULLY_PAID'
          : reviewed === 0n
            ? 'UNPAID'
            : 'PARTIALLY_PAID',
  } as const;
}

export function approvalBlockers(input: {
  revision: string;
  reviewedRevision: string | null;
  reviewedSettlementCount: number;
  settlementCount: number;
  outstanding: string;
  missingPhysicalReturns: number;
  blockingDiscrepancies: number;
}) {
  const blockers: string[] = [];
  if (input.revision !== input.reviewedRevision)
    blockers.push('CURRENT_ACCOUNTANT_REVIEW_REQUIRED');
  if (input.settlementCount !== input.reviewedSettlementCount)
    blockers.push('UNREVIEWED_SETTLEMENTS');
  const outstanding = parse(input.outstanding);
  if (outstanding > 0n) blockers.push('OUTSTANDING_BALANCE');
  if (outstanding < 0n) blockers.push('OVERPAYMENT');
  if (input.missingPhysicalReturns > 0)
    blockers.push('PHYSICAL_RECEIPTS_MISSING');
  if (input.blockingDiscrepancies > 0) blockers.push('BLOCKING_DISCREPANCIES');
  return blockers;
}
