/** Receipt-level envelope. Production must independently authorize the reporting actor. */
export interface IncomingReceiptUpdate {
  operationId: string;
  receiptNumber: string;
  outcome:
    | 'PENDING'
    | 'COLLECTED'
    | 'CANCELLED'
    | 'DEFERRED'
    | 'RETURNED'
    | 'UNCOLLECTED';
  cash: { basis: 'GROSS' | 'NET'; amount: string } | null;
  commission: string | null;
  collectionDate: string;
  submittedAt: string;
  reason: string;
  notes: string;
  actorId: string;
  /** Revision the sender observed. A new receipt starts at revision 0. */
  receiptRevision: number;
}
