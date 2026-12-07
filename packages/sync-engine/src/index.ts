import type {
  OrganizationScope,
  RecordId,
  Revision,
} from '@receipts/shared-types';

export interface SyncOperation<Payload> extends OrganizationScope {
  readonly operationId: RecordId;
  readonly recordId: RecordId;
  readonly baseRevision: Revision | null;
  readonly command: string;
  readonly payload: Payload;
}
export type SyncOutcome =
  | { readonly kind: 'applied'; readonly revision: Revision }
  | { readonly kind: 'conflict'; readonly currentRevision: Revision }
  | { readonly kind: 'rejected'; readonly reasonCode: string };
export interface SyncEndpoint<Payload> {
  submit(operation: SyncOperation<Payload>): Promise<SyncOutcome>;
}
