# V6 financial model

Balances derive from opening values and immutable movement rows. Draft and approved income or expenses remain pending cash movement until actual collection or payment is recorded. Transfers use a single movement with both account references. Actual unidentified cash appears in the destination account as suspense. Positions are kept separately from recognized income and expense. Assets and budgets do not create cash movements.

The prototype ledger uses integer piastres for new treasury movements and rejects inputs with more than two decimal places. Existing receipt reconciliation continues to use the prior decimal precision, gross/net distinction and per-receipt ROUND_HALF_UP whole-EGP commission policy. Reports describe the implemented cash-based recording model. This prototype does not establish statutory or nonprofit accounting compliance.
