# Decisions pending after V4.2

| Issue                                                          | Current restriction                                                                                                                                                    |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Batch closure authority and closed-batch reopening procedure   | Derived eligibility can be calculated. Final closure remains disabled. A future reopening must update report and batch atomically and preserve earlier closure events. |
| Settlement corrections and reversals                           | No historical payment edits or deletion. No compensating action until authority and evidence requirements are approved.                                                |
| Overpayment resolution                                         | Treat as a blocker. No automatic refund, transfer or report allocation.                                                                                                |
| Previously collected receipts later returned/refunded          | Reversal semantics unresolved. The stage refuses as a standard zero-gross return.                                                                                      |
| Deadline extension authority                                   | Maintain history and derive expiry. Keep extension commands disabled until authorized roles are confirmed.                                                             |
| Production phone verification and password recovery            | Live local phone/password verification is pending. Production verification and recovery policies remain unresolved.                                                    |
| Official receipt normalization                                 | Exact identifiers are reserved as stored. Leading zeros remain significant. Do not infer digit, whitespace or Unicode equivalence.                                     |
| Source workbook mapping and authorized disclosures             | Actual workbook schema and permitted donor fields need confirmation.                                                                                                   |
| Offline session policy, Sheets columns and recovery objectives | Existing offline, one-way reporting and daily private backup requirements stand. Confirm specific session lifetime, mirror data visibility and recovery objectives.    |

Approved commission methods, gross reporting, per-receipt whole-EGP ROUND_HALF_UP, full individual collection, one obligation per payment, review and approval roles, and partial reporting are recorded in [V4.2 requirements](V4_2_REQUIREMENTS_AMENDMENT.md).
