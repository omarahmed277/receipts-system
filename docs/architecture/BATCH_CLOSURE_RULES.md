# Batch collection periods and closure

Period events store start date, deadline, revision, actor, reason and operation ID. The latest event defines the batch period. Derive duration, time remaining and overdue from local business dates. Assignment timestamps and physical handover dates come from their separate records. A deadline does not mutate financial or collection state.

The staged closure query checks for empty or unresolved batches, missing current approved receipt claims and open current report revisions. A current approval requires unchanged validated evidence. Deadline passage and approval of one partial report do not close a batch. Return READY_FOR_CLOSURE only once every requirement is covered by the final review/approval implementation.

Final closure authority remains unresolved. No closure command exists. For an already closed batch, a future report reopening must lock the batch and obligation together, preserve prior events and append the reopened event before the transaction commits.
