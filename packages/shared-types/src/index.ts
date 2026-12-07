export type RecordId = string;
export type OrganizationId = RecordId;
export type Revision = string;
export type Timestamp = string;

/** Transport representation. Scale, currency rules, and rounding remain owner decisions. */
export interface FinancialValue {
  readonly decimal: string;
  readonly currency: string;
}

export interface OrganizationScope {
  readonly organizationId: OrganizationId;
}
export interface VersionedRecord extends OrganizationScope {
  readonly id: RecordId;
  readonly revision: Revision;
}

export type * from './database';

export type * from './workflow';
export type * from './receipt-update';
