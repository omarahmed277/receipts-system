import type { OrganizationScope } from '@receipts/shared-types';

/** The callback must commit or roll back record and outbox writes together. */
export interface LocalDatabase<Transaction> {
  transaction<Result>(
    scope: OrganizationScope,
    write: (transaction: Transaction) => Promise<Result>,
  ): Promise<Result>;
}
