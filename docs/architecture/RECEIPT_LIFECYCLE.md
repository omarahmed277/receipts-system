# V6 receipt lifecycle

Institution staff import official five-column workbooks, grouped by delivery month. Receipt numbers remain strings and blank amounts remain null. Simulated updates retain operation and revision IDs and remain independent of accounting periods. Known numbers update their original register. Unknown numbers remain separate and actual receiving can be held as suspense. Final authorization of a receipt with an unspecified expected amount is recorded separately once reviewed and money has been received. Automatic recognition, retroactive identification, and discrepancy settlement are unfinished.

## Historical V4.2 staged lifecycle

Collection outcome, assignment, custody, report state, cash state and batch state are separate. Pending, uncollected and deferred are open. An unsuccessful attempt never creates a cash shortage. Deferred receipts can subsequently be collected in full, cancelled or returned. No partial individual receipt is allowed. A discrepancy between submitted collected gross and the official expected amount blocks the staged submission without changing the reported draft or official record.

The existing Phase 1 draft RPC retains its existing behavior while Phase 2 is gated. The staged migration adds append-only attempts with assignment/actor attribution, attempt date, optional future attempt date and operation ID. V4.2 attempt-writing and exact historical search are staged private commands. Client integration is pending. The original official number uses exact stored uniqueness and cannot be changed or removed through staged database protections.
