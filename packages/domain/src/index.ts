import type {
  FinancialValue,
  OrganizationScope,
  OrganizationRole,
  RecordId,
  Timestamp,
  VersionedRecord,
} from '@receipts/shared-types';

export interface Receipt extends VersionedRecord {
  readonly officialReference: string;
  readonly faceValue: FinancialValue;
}
export interface CollectionEntry extends VersionedRecord {
  readonly receiptId: RecordId;
  readonly collectorId: RecordId;
  readonly recordedAt: Timestamp;
  readonly collectedValue: FinancialValue;
}
export interface BatchAssignment extends VersionedRecord {
  readonly collectorId: RecordId;
  readonly receiptIds: readonly RecordId[];
}
export interface UserProfile extends OrganizationScope {
  readonly id: RecordId;
  readonly displayName: string;
  readonly roles: readonly RoleKey[];
}
export type RoleKey = OrganizationRole;
export interface Collector extends OrganizationScope {
  readonly id: RecordId;
  readonly profileId: RecordId | null;
}
