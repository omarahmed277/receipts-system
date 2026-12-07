import type { Receipt } from '@receipts/domain';
import type { OrganizationScope, RecordId } from '@receipts/shared-types';

export interface ReceiptRepository {
  find(scope: OrganizationScope, receiptId: RecordId): Promise<Receipt | null>;
}
