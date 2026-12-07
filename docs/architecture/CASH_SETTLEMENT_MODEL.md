# Cash settlement model

Each immutable installment references exactly one stable report obligation. Record actual payer, responsible reporter, exact positive amount, receipt date, receiver, actor, reference, notes and operation ID. There is no cross-report allocation. Count reviewed confirmed receipts toward settlement. Disputed and unreviewed cash remain visible and block approval independently of the calculated balance.

The staged recording command checks `cash_settlement.receive`, current report state and responsible reporter, and replays identical operations. The Accountant-only review command appends confirmed or disputed events. Financial evidence uses the latest review per transaction. Historical transactions are immutable. Corrections, refunds and reversals remain disabled.
