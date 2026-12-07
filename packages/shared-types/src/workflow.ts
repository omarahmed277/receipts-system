/** V4.2 transport contracts. Feature operations remain gated until live verification. */
export type CollectionOutcome =
  | 'PENDING'
  | 'COLLECTED'
  | 'UNCOLLECTED'
  | 'DEFERRED'
  | 'CANCELLED'
  | 'RETURNED';
export type PartialReportState =
  'SUBMITTED' | 'REVIEWED' | 'RETURNED' | 'APPROVED' | 'REOPENED';
export type BatchLifecycle =
  'ACTIVE' | 'READY_FOR_CLOSURE' | 'CLOSED' | 'REOPENED';
export type CashSettlementState =
  'UNPAID' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'OVERPAID';

export interface BatchCollectionPeriod {
  batchId: string;
  startsOn: string;
  deadlineOn: string;
  revision: number;
}
export interface CollectionAttemptInput {
  assignmentId: string;
  assignmentRevision: number;
  entryRevision: number;
  outcome: CollectionOutcome;
  attemptedOn: string;
  nextAttemptOn: string | null;
  reportedGross: string | null;
  operationId: string;
}
export interface PartialReportSelection {
  receiptId: string;
  entryRevision: number;
}
export interface SettlementProgress {
  obligationId: string;
  reportRevision: number;
  netPayable: string;
  recordedCash: string;
  confirmedCash: string;
  outstanding: string;
  state: CashSettlementState;
}
