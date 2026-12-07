# Owner-approved V5 Windows prototype

V5 is authoritative for the penultimate Windows prototype. V4 and V4.2 documents preserve historical decisions and the backend implementation baseline. Production integration, migrations and Android development remain at the owner approval gate.

## Superseded Windows requirements

| Previous requirement                                                         | V5 replacement                                                                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Collector and supervisor management, dashboards, and Windows role simulation | Windows presents institution Admin, Accountant and Employee only.                                                                    |
| Distribution, delegation and performance workspaces                          | Windows consumes individual receipt updates and keeps reporting identity in receipt evidence.                                        |
| Mandatory collection deadlines, overdue classification and extensions        | Delivery and result dates are evidence. Open receipts can remain open indefinitely.                                                  |
| Location-based batches                                                       | Calendar registers by original official delivery month, with globally unique text identifiers.                                       |
| Mandatory partial report submission, acceptance and resubmission             | One revisioned receipt operation at a time, with no submission queue.                                                                |
| Partial-report-based reconciliation, settlement and approval navigation      | Monthly finance, item evidence, institution cash and accounting review inside the monthly workspace. Prior reports remain read-only. |

The official workbook has five Arabic columns. Nullable expected amounts, explicit zero, original source files and exact identifiers are preserved. Gross and net are explicit in result operations. Exact reconstructed gross equals authorized commission plus net cash. The difference applies to collected official receipts with a specified expected amount. Unidentified funds remain visible separately. Per-receipt commission rounds half up to whole EGP.

An Accountant can review monthly accounts while receipts remain open. Final closure requires a current Accountant review and separate Admin authorization, reconciled known cash, required physical returns, and no unresolved differences, open receipts or unidentified funds. V5 treats those latter cases as unresolved policy blockers. The owner still needs to decide final closure with open receipts, resolution of unidentified funds, approval and settlement of unspecified amounts, and post-approval or post-close corrections.
