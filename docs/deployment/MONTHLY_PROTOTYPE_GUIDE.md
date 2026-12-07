# Historical V4 monthly register Windows prototype

V5 supersedes this workflow. Use the [current V5 testing guide](WINDOWS_V5_OWNER_GUIDE.md) for startup and owner testing.

1. As Admin, open **استيراد Excel** and select [official-receipts.xlsx](../prototype-samples/official-receipts.xlsx). Use the first worksheet to import the exact Arabic template. Receipt `000901` has a blank expected amount. Receipt `000902` has an explicit zero. The third worksheet intentionally contains a malformed amount.
2. Assign receipts `000901` and `000903` to synthetic collector `C-1`. Switch to that Collector identity, open the result importer and use [collection-results.xlsx](../prototype-samples/collection-results.xlsx). It contains a result for the September receipt with no expected amount, an unknown number, and a cancellation with a reason. The upload date leaves the delivery month intact.
3. Switch to Accountant. Open **المطابقة المالية** and use the four views for matched, mismatched, unidentified and cash settlements. Open an unidentified receipt to review its original row and add an attributed note. Exact-number resolution requires the institution to have separately entered the same number and assigned it to the matching collector. Only collected results are eligible for this prototype link. The resolved row keeps its evidence and is removed from unidentified financial totals.
4. Open **تصدير السجل الشهري**, choose the month, and save its five-sheet Excel workbook. Unresolved unknowns appear in their submission month without entering official totals. Settlements associated with multi-month reports appear once, in the earliest original month represented in the report.

Historical demo receipts created before this amendment use their batch start month when they have no original delivery date. The original-sheet export leaves that missing delivery date blank. Draft figures based on the configured commission rule remain draft. A receipt with neither a usable commission rule nor an approved report commission remains pending. Approval and cash settlement for unspecified-value receipts stay restricted, and a review note alone leaves unknown cash separate. Imports preserve the original XLSX bytes in the local prototype ledger, subject to a 6 MiB workbook and 64 MiB ledger limit.

## Windows screenshots

- [Monthly receipt register](../prototype-screenshots/28-monthly-register.png)
- [Official Excel import wizard](../prototype-screenshots/29-official-excel-import.png)
- [Receipt status filters and cancellation reason](../prototype-screenshots/30-receipt-status-filters.png)
- [Financial reconciliation](../prototype-screenshots/31-financial-reconciliation.png)
- [Unidentified receipts and original row evidence](../prototype-screenshots/32-unidentified-receipts.png)
- [Accountant workspace](../prototype-screenshots/33-accountant-workspace.png)
- [Five-sheet export interface](../prototype-screenshots/34-monthly-export.png)

The automated checks generate and reopen the five-sheet workbook to verify its contents. The Windows save dialog is a separate owner check.
