# Receipt lifecycle

Collection outcome, assignment, custody, report state, cash state and batch state are separate. Pending, uncollected and deferred are open. An unsuccessful attempt never creates a cash shortage. Deferred receipts can subsequently be collected in full, cancelled or returned. No partial individual receipt is allowed. A discrepancy between submitted collected gross and the official expected amount blocks the staged submission without changing the reported draft or official record.

The existing Phase 1 draft RPC retains its existing behavior while Phase 2 is gated. The staged migration adds append-only attempts with assignment/actor attribution, attempt date, optional future attempt date and operation ID. V4.2 attempt-writing and exact historical search are staged private commands. Client integration is pending. The original official number uses exact stored uniqueness and cannot be changed or removed through staged database protections.
