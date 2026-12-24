import type { OrganizationScope } from '@receipts/shared-types';

/** The callback must commit or roll back record and outbox writes together. */
export interface LocalDatabase<Transaction> {
  transaction<Result>(
    scope: OrganizationScope,
    write: (transaction: Transaction) => Promise<Result>,
  ): Promise<Result>;
}

export interface LocalOutboxEvent<Payload> {
  operationId: string;
  receiptId: string;
  baseRevision: number;
  schemaVersion: number;
  state: 'PENDING' | 'IN_FLIGHT' | 'REVIEW' | 'ACKNOWLEDGED';
  payload: Payload;
}
export interface LocalOutboxReader<Payload> {
  getOutbox(): Promise<{ events: LocalOutboxEvent<Payload>[] }>;
}

/** Proposed local contract; persistence and native enforcement are not yet implemented. */
export interface LocalRemittanceDraft {
  id: string;
  assignmentId: string;
  collectorScope: string;
  receiptIds: readonly string[];
  createdAt: string;
  updatedAt: string;
  revision: number;
}

/** A local intent is neither a server acknowledgement nor a financial approval. */
export interface LocalRemittanceIntent {
  readonly id: string;
  readonly operationId: string;
  readonly assignmentId: string;
  readonly collectorScope: string;
  readonly receipts: readonly {
    readonly id: string;
    readonly revision: number;
    readonly original: unknown;
    readonly result: unknown;
  }[];
  readonly receiptCount: number;
  readonly totals: {
    readonly gross: string;
    readonly reportedCommission: string;
    readonly provisionalNet: string;
  };
  readonly createdAt: string;
  readonly submittedIntentAt: string;
  readonly revision: number;
  readonly status: 'PENDING_SEND';
}
