import type { LocalOutboxEvent } from '../../../packages/local-database/src/index';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type Draft = {
  status: string;
  amount: string;
  commission: string;
  date: string;
  reason: string;
  notes: string;
};
export type Receipt = {
  id: string;
  original: { number: string; name: string; expected: string };
  draft: Draft | null;
  staged: Draft | null;
  revision: number;
  locked: boolean;
};
export type RemittanceDraft = {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  receiptIds: string[];
  receiptRevisions: Record<string, number>;
};
export interface LocalRepository {
  unlock(): Promise<{
    account: string;
    batchName: string;
    session: string;
    expiresAt: number;
  }>;
  lock(): Promise<void>;
  verifySession(input: { session: string }): Promise<void>;
  openRemittanceFixture(input: {
    session: string;
  }): Promise<{ session: string; batchName: string }>;
  addListener(
    event: 'locked',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
  list(input: { session: string }): Promise<{
    receipts: Receipt[];
    pending: number;
    pendingRemittances: number;
  }>;
  getOutbox(input: {
    session: string;
  }): Promise<{ events: LocalOutboxEvent<Draft>[] }>;
  remittanceCandidates(input: { session: string }): Promise<{
    candidates: { id: string; revision: number; eligible: boolean }[];
    manualPolicy: boolean;
  }>;
  listRemittanceDrafts(input: {
    session: string;
  }): Promise<{ drafts: RemittanceDraft[] }>;
  saveRemittanceDraft(input: {
    session: string;
    id: string;
    revision: number;
    receiptIds: string[];
  }): Promise<{ revision: number }>;
  submitRemittanceIntent(input: {
    session: string;
    id: string;
    revision: number;
    operationId: string;
    totals: {
      gross: string;
      reportedCommission: string;
      provisionalNet: string;
    };
  }): Promise<void>;
  listPendingRemittances(input: { session: string }): Promise<{
    remittances: {
      id: string;
      snapshot: {
        receiptCount: number;
        submittedIntentAt: string;
        receipts: { receiptId: string }[];
        calculationContractVersion?: string;
        provisionalTotals?: {
          gross: string;
          reportedCommission: string;
          provisionalNet: string;
        };
      };
    }[];
  }>;
  stage(input: { session: string; id: string; draft: Draft }): Promise<void>;
  correctEntryError(input: {
    session: string;
    id: string;
    revision: number;
    target: 'CANCELLED' | 'RETURNED';
    date: string;
    statusReason: string;
    correctionReason: string;
    declaration: 'ENTRY_ERROR_NO_MONEY_RECEIVED';
    operationId: string;
  }): Promise<{ revision: number }>;
  listEntryCorrections(input: { session: string; id: string }): Promise<{
    corrections: {
      beforeRevision: number;
      afterRevision: number;
      correctionReason: string;
      at: string;
    }[];
  }>;
  save(input: {
    session: string;
    id: string;
    revision: number;
    operationId: string;
    draft: Draft;
  }): Promise<{ revision: number }>;
}
export const repository = registerPlugin<LocalRepository>(
  'SyntheticRepository',
);
export const emptyDraft = (): Draft => ({
  status: 'PENDING',
  amount: '',
  commission: '',
  date: '',
  reason: '',
  notes: '',
});
export const validDraft = (d: Draft) => {
  const money = /^([0-9]{1,30}(\.[0-9]{1,20})?)?$/;
  const date =
    !d.date ||
    (/^\d{4}-\d{2}-\d{2}$/.test(d.date) &&
      !Number.isNaN(Date.parse(d.date)) &&
      new Date(d.date).toISOString().slice(0, 10) === d.date);
  return (
    money.test(d.amount) &&
    money.test(d.commission) &&
    date &&
    d.reason.length <= 500 &&
    d.notes.length <= 500
  );
};
