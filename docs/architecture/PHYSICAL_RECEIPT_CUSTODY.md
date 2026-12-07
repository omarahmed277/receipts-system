# Physical receipt custody

Custody is distinct from assignment and the collection outcome. Each immutable custody event links to the previous event for the same receipt, names the resulting holder, records the actor, actual receiver, event date, server time, reason or notes and operation ID. The previous holder is derived from the linked event. A unique sequence and non-branching predecessor prevent duplicate current ownership.

The staged organization-acceptance command requires an enabled EMPLOYEE with `physical_receipt.receive`. The employee is the recorded recipient and actor, and a cancelled or returned outcome is required. An identical operation replays without creating another event. Field roles cannot confirm acceptance. Cancelled and returned snapshots require current organization acceptance at approval. No physical-return rule is added for collected receipts. Other custody-event workflows still need command and UI integration.
