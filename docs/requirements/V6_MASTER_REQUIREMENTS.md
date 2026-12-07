# V6 — Institution Financial & Receipt Management System
## Final Master Implementation Prompt
### Complete Interactive Windows Prototype

## 1. Mission and implementation scope

Continue the existing Receipt Management System repository and its current Windows Electron prototype.

The owner has completed the final institutional requirements questionnaire and approved the requirements defined in this specification.

Transform the current prototype into a professional, comprehensive, institution-only financial and receipt management application.

The application must combine:

- Monthly receipt management.
- Individual receipt result monitoring.
- Financial reconciliation.
- Institution accounting.
- Treasury management.
- Income and expense management.
- Financial obligations and advances.
- Projects and activities.
- Budgets.
- Assets.
- Financial reporting.
- Authentication and role-specific access.
- Notifications.
- Financial history and auditability.

The application must remain simple enough for ordinary institution employees accustomed to Excel.

This is the final comprehensive interactive Windows prototype stage, not production deployment.

Do not start Android development.

Do not activate live Supabase integration.

Do not require Docker, WSL, or internet connectivity.

Do not modify production or remote databases.

Do not commit, push, or deploy without explicit authorization.

## 2. Requirements precedence

This V6 specification supersedes conflicting requirements in all earlier versions.

Before implementation:

- Inspect the actual repository.
- Read the existing master requirements and implementation reports.
- Identify obsolete requirements.
- Preserve useful existing code and tested domain logic.
- Preserve existing prototype data.
- Update the authoritative requirements documents.
- Create a V6 requirements traceability matrix.

Explicitly supersede:

- Collector-facing Windows interfaces.
- Supervisor-facing Windows interfaces.
- Collector workforce management.
- Mandatory collection deadlines.
- Overdue receipt workflows.
- Location-based primary batch organization.
- Partial report submission.
- Partial-report-based approval.
- Mandatory phone-number login for institution users.
- Previous role-switching-based normal application access.

Do not reinitialize the project.

Do not destructively rewrite historical migrations.

## 3. Professional visual identity

Redesign the entire Windows application using a consistent enterprise financial design system.

Primary palette:

- Deep Navy: #142B40
- Petrol Teal: #147D85
- Soft Gray: #F1F5F9
- Warm Sand: #D5A36B

Use appropriate accessible semantic colors for success, warnings, errors, and informational states.

Typography:

- IBM Plex Sans Arabic preferred.
- Cairo as fallback.
- Consistent Arabic typography hierarchy.
- Readable financial numbers and tables.

Requirements:

- Arabic-first RTL interface.
- Professional desktop application layout.
- Collapsible sidebar.
- Clear top navigation.
- Global search.
- Notification center.
- User profile menu.
- Light and dark themes.
- Consistent dialogs.
- Accessible forms.
- Clear validation.
- Keyboard navigation.
- Useful empty states.
- Loading and error states.
- Financial tables optimized for readability.
- Sticky table headers where appropriate.
- Responsive layouts for 1366×768 and 1920×1080.

Avoid generic template dashboards, excessive cards, excessive animations, decorative charts, and unnecessary gradients.

Prioritize usability over visual decoration.

## 4. Application navigation

Organize navigation into logical collapsible groups.

Main:

- الرئيسية

Receipt management:

- الدفعات الشهرية
- متابعة الإيصالات
- المطابقة المالية
- الإيصالات غير المحددة

Financial management:

- الخزائن والحسابات
- الإيرادات
- المصروفات
- العهد والسلف والمستحقات
- المشروعات والميزانيات
- الأصول والممتلكات
- التقارير المالية

Administration:

- المستخدمون والصلاحيات
- سجل العمليات
- الإعدادات

Use subpages, tabs, and dialogs to prevent excessive sidebar complexity.

Provide a prominent Excel import action inside the monthly register workspace and dashboard.

Do not expose collector or supervisor workspaces.

## 5. Authentication

Implement a functional local prototype authentication experience.

Institution users authenticate using:

- Username.
- Password.

Support:

- Login.
- Logout.
- Session expiration.
- Remember username.
- Show and hide password.
- Change password.
- Forgot password.
- Admin-assisted password reset.
- Email-based password recovery interface.
- Disabled accounts.
- Safe error messages.

Only the Institution Admin can create employee accounts.

Each account must have:

- Unique username.
- Display name.
- Email address.
- Role.
- Account status.
- Creation date.
- Last login information.

Use secure salted password hashing in the local prototype.

Never store plaintext passwords.

Do not implement a custom production password database.

The future production authentication implementation must use a trusted server-side authentication provider.

Because the prototype is offline, email recovery must be clearly identified as a simulated or unconfigured delivery mechanism.

Do not claim that real email messages have been sent.

Implement Admin-assisted local password reset as a functional prototype workflow.

Require password change after an Admin-issued temporary password.

Document the production email recovery requirements.

## 6. Roles and permissions

Support exactly three institution roles:

1. Institution Admin — مدير المؤسسة
2. Accountant — المحاسب
3. Operations Officer — مسؤول العمليات

### Institution Admin

Full authorized institution management.

Responsibilities include:

- User account creation.
- Account disabling.
- Password reset.
- Permission administration.
- Financial approval.
- Expense approval.
- Discrepancy settlement approval.
- Financial oversight.
- Monthly accounting closure.
- Reopening accounting periods.
- Reports.
- Audit history.

### Accountant

Responsibilities include:

- Financial reconciliation.
- Financial review.
- Treasury management.
- Income and expense recording.
- Cash receiving.
- Commission review.
- Financial discrepancy review.
- Unidentified receipt review.
- Advances and obligations.
- Projects and budgets.
- Asset management.
- Financial reports.
- Reopening accounting periods with a recorded reason.

The Accountant cannot perform final financial approval.

### Operations Officer

Responsibilities include:

- Import official receipt workbooks.
- Monitor receipt results.
- Inspect receipt history.
- Record actual cash receiving.
- Record physical receipt receiving.
- Review official receipts with unspecified expected amounts.
- Add operational review notes.

The Operations Officer cannot independently approve financial transactions, manage treasury settings, approve expenses, or manage users.

Enforce permissions in local application services, not only through hidden buttons.

Keep prototype authorization distinct from future production server-side security.

## 7. Institution dashboard

Build a concise role-specific dashboard.

For authorized financial roles, display:

- Total available institutional funds.
- Monthly income.
- Monthly expenses.
- Outstanding collection cash.
- Pending financial approvals.
- Official receipt counts.
- Collected receipts.
- Open receipts.
- Cancelled and returned receipts.
- Financial discrepancies.
- Unidentified receipts.
- Recent receipt updates.
- Recent financial activity.

Provide:

- Month and year selector.
- Quick Excel import.
- Quick cash receiving.
- Quick expense recording where authorized.
- Direct navigation to relevant filtered workspaces.

Use actual local dataset calculations.

Do not hardcode financial dashboard totals.

Do not expose collector performance metrics.

Operations users should receive an operational dashboard without unauthorized institution-wide financial information.

## 8. Official Excel import

The institution workbook contains these five official business columns:

1. رقم الايصال
2. اسم المتبرع
3. المبلغ
4. العنوان
5. تاريخ تسليمة

Implement a complete import wizard with:

- Native Windows file picker.
- Drag-and-drop where appropriate.
- Worksheet selection.
- Header detection.
- Arabic and English header aliases.
- Manual column mapping.
- Preview.
- Date validation.
- Amount validation.
- Duplicate detection.
- Monthly grouping preview.
- Import confirmation.
- Import result summary.

Preserve original workbook files.

Preserve official imported values.

Receipt numbers are globally unique strings.

Preserve leading zeros.

Never silently normalize identifiers in a way that merges distinct official receipts.

Missing expected amounts remain NULL.

Explicit zero remains zero.

Malformed amounts must be rejected.

Support multiple imports into the same month.

## 9. Automatic monthly registers

Determine the original receipt month and year from its official delivery date.

A workbook may contain receipts belonging to multiple months.

Automatically group valid receipts by their original delivery month.

Display the grouping before import confirmation.

Provide twelve monthly cards for each selected year.

Each monthly register contains:

- Original official receipts.
- Current receipt outcomes.
- Receipt result history.
- Financial reconciliation.
- Unidentified receipt views.
- Monthly receipt summary.
- Relevant financial activity.
- Accounting closure history.
- Excel export.

Location and address are optional metadata and filters only.

Do not require locations when creating monthly registers.

## 10. Receipt lifecycle

Support:

- قيد التسليم
- محصل
- ملغي
- مؤجل
- مرتجع
- غير محصل

Receipts have no mandatory collection deadline.

Open receipts may remain open indefinitely.

Do not automatically cancel or close receipts at the end of a month.

Provide functional status filters.

Support searching by:

- Receipt number.
- Donor name.
- Address.
- Original delivery date.
- Result submission date.
- Receipt status.
- Reconciliation status.

Cancelled receipts must support cancellation reasons and notes.

Preserve official receipt numbers permanently.

Maintain historical receipt outcomes and revisions.

Financially approved results must be protected from silent modification.

## 11. Individual incoming receipt updates

Remove partial report submission as an active workflow.

The future mobile application will submit individual receipt results.

Define a shared incoming result contract containing:

- Unique operation ID.
- Reported receipt number.
- Receipt outcome.
- Reported gross collection or explicitly identified net collection.
- Reported commission.
- Collection date.
- Result submission date.
- Reporting actor.
- Actual collector reference where available.
- Cancellation or return reason.
- Notes.
- Receipt revision.

The Windows prototype must support incoming result simulation using this contract.

Provide a development-only result injection mechanism and synthetic Excel result files.

Do not expose collector-facing interfaces.

When a result arrives:

- Match the official receipt number.
- Preserve original official values.
- Update the original monthly register.
- Record result history.
- Calculate reconciliation.
- Create an appropriate notification.
- Refresh dashboard metrics.

Prevent duplicate processing using stable operation identifiers.

Prevent stale updates from silently overwriting newer revisions.

Preserve approved financial history.

## 12. Receipt monitoring workspace

Provide a dedicated receipt monitoring screen.

Include:

- Latest incoming results.
- Receipt number.
- Donor name.
- Original month.
- Previous status.
- Current status.
- Collection amount.
- Submission time.
- Review status.
- Relevant notes.

Allow users to inspect the receipt and its history.

Provide filters for new, collected, cancelled, deferred, returned, and uncollected results.

Do not require the institution to wait for all receipts in a month.

In the prototype, clearly label simulated incoming events.

Future production updates must appear after successful synchronization.

## 13. Notification center

Implement functional local notifications.

Generate notifications for:

- Newly collected receipts.
- Newly cancelled receipts.
- Returned receipts.
- Financial discrepancies.
- Unknown receipt numbers.
- Unspecified-value receipts requiring review.
- Cash receiving events.
- Expense approval requests.
- Financial settlement approval requests.
- Relevant accounting period events.

Provide:

- Unread count.
- Read and unread states.
- Mark as read.
- Mark all as read.
- Notification history.
- Role-based visibility.
- Direct navigation to the relevant record.

Persist notifications locally.

Prevent duplicate notifications for duplicate incoming operations.

Do not claim live mobile connectivity in the offline prototype.

## 14. Financial reconciliation

Preserve the approved formula:

Reconstructed Gross = Authorized Commission + Net Collected Cash

Difference = Official Expected Amount - Reconstructed Gross

For collected receipts with known expected amounts:

- Difference = 0: MATCHED.
- Difference > 0: SHORTAGE.
- Difference < 0: EXCESS.

Use exact monetary arithmetic.

Commission rounding:

- Round per receipt.
- Nearest whole Egyptian pound.
- ROUND_HALF_UP.

Preserve approved percentage, fixed, and manual commission rules.

Do not add commission twice when the incoming amount already represents gross collection.

Do not classify cancelled, returned, deferred, or uncollected receipts as automatic shortages.

Preserve reported and authorized monetary values separately.

Do not silently overwrite official expected amounts.

## 15. Reconciliation workspace

Provide a simple spreadsheet-like Accountant workspace.

Columns should include:

- Official receipt number.
- Donor name.
- Original expected amount.
- Receipt outcome.
- Authorized commission.
- Net collected cash.
- Reconstructed gross.
- Difference.
- Review status.
- Notes.

Provide tabs or filters:

- All.
- Matched.
- Shortage.
- Excess.
- Unreviewed.
- Reviewed.
- Unidentified.

Provide totals calculated from the selected records.

Allow receipt-level evidence inspection.

Require review notes for financial discrepancies.

Discrepancy settlements require Institution Admin approval.

Do not silently eliminate differences.

## 16. Unidentified receipt handling

Support two separate categories.

### Category A — Unknown receipt number

The reported receipt number does not exist in the official register.

Preserve the incoming result and all reported amounts.

Do not automatically create an official receipt.

Exclude it from official receipt counts and primary reconciliation.

Any money physically received must be recorded as held or suspense funds until the receipt is identified.

Suspense funds must not be recognized as ordinary approved donation income.

However, physically received suspense cash must remain visible in the actual treasury balance.

### Category B — Unspecified expected amount

The official receipt exists, but the institution did not specify its expected amount.

Preserve the official receipt and nullable expected amount.

Do not calculate an expected-versus-collected discrepancy.

Use NOT_APPLICABLE reconciliation status.

Allow Accountant or Operations Officer review.

After authorized final financial approval, include the actual collected amount in institutional financial records without requiring an original expected amount.

Preserve commission and actual cash information.

Do not replace NULL with zero or invent an official expected amount.

Provide a separate unidentified receipts workspace with both categories.

Prevent double counting after identification or financial recognition.

## 17. Treasury and financial accounts

Support multiple financial accounts of these types:

- Cash treasury.
- Bank account.
- Electronic wallet.

Each financial account must contain:

- Unique identifier.
- Account name.
- Account type.
- Opening balance.
- Opening balance date.
- Current calculated balance.
- Account status.
- Transaction history.
- Optional notes.

Support:

- Creating accounts.
- Recording opening balances.
- Receiving money.
- Paying money.
- Transfers between accounts.
- Manual reconciliation.
- Account statements.
- Archiving inactive accounts.

Do not allow destructive deletion of accounts with financial history.

Calculate balances from financial movements.

Do not maintain an independently editable current balance.

## 18. Actual cash receiving

Institution Admin, Accountant, and Operations Officer may record actual cash receiving.

Cash receiving must be manual and reflect actual institutional receipt of funds.

Capture:

- Receiving date.
- Amount.
- Destination treasury, bank account, or wallet.
- Payment method.
- Related receipt or explicitly allocated receipt references.
- Source or payer reference.
- Receiving employee.
- Notes.
- Optional supporting document.
- Unique transaction reference.

Support multiple receiving installments.

Replace legacy partial-report settlement dependencies with receipt-level or explicit receipt-allocation references.

A single receiving event may cover multiple receipts only through explicit allocations.

Do not silently allocate payments using FIFO or another invented rule.

Prevent duplicate cash receiving transactions.

Record actual received funds once in the treasury.

Distinguish:

- Reported collection.
- Authorized commission.
- Net cash payable.
- Actual cash received.
- Remaining outstanding cash.
- Suspense cash.

Financial review must not create a second cash receipt for money already recorded.

## 19. Income management

Support donation income and other institutional income.

Allow configurable income categories.

Each income record should support:

- Amount.
- Date.
- Income category.
- Financial account.
- Project or activity.
- Source reference.
- Description.
- Supporting document.
- Review and approval status.
- Audit history.

Donation-related financial records must link to their receipt evidence.

Prevent duplicate income recognition.

Distinguish reported donation collections from actual cash receipts.

Provide a clear explanation of gross donations, commissions, net proceeds, and outstanding collections.

Do not introduce unsupported statutory accounting assumptions.

## 20. Expense management

Implement expense categories that authorized users can configure.

Support:

- Operating expenses.
- Salaries.
- Rent.
- Utilities.
- Maintenance.
- Project expenses.
- Administrative expenses.
- Other configurable categories.

Expense fields:

- Amount.
- Expense date.
- Category.
- Project or activity.
- Financial account.
- Beneficiary or supplier.
- Description.
- Optional invoice or attachment.
- Payment status.
- Approval status.
- Created by.
- Approved by.

Workflow:

1. Accountant records an expense.
2. Expense awaits Institution Admin approval.
3. Admin approves or rejects with appropriate history.
4. Actual payment is recorded against the selected financial account.

Approval alone must not falsely imply that money was physically paid.

Do not allow unauthorized or duplicate payments.

Preserve rejected and corrected expense history.

## 21. Recurring expenses

Support recurring expense schedules for:

- Salaries.
- Rent.
- Monthly bills.
- Other recurring obligations.

Provide:

- Frequency.
- Expected amount.
- Next due date.
- Category.
- Project association.
- Active status.

Generate due items or expense drafts.

Do not automatically deduct money from financial accounts merely because a recurring expense becomes due.

Require the approved expense and payment workflow.

Prevent duplicate generation for the same period.

## 22. Financial transfers

Support transfers between institutional financial accounts.

A transfer must contain:

- Source account.
- Destination account.
- Amount.
- Transfer date.
- Reference.
- Notes.
- Actor.

Record both sides of the transfer atomically in the local transaction model.

A transfer is not new income or an expense.

Prevent duplicate transfer processing.

Do not allow source and destination to be the same account.

Preserve transfer history and correction references.

Do not silently permit negative account balances.

If an overdraft or negative-balance policy is required, keep it pending owner confirmation.

## 23. Manual treasury reconciliation

Provide a manual cash count and account reconciliation workspace.

Display:

- Recorded balance.
- Actual counted or verified balance.
- Difference.
- Reconciliation date.
- Responsible employee.
- Explanation.
- Review status.

Do not silently replace the recorded balance with the actual counted balance.

Differences require documented correction and authorized financial approval.

Preserve original count records.

Support historical reconciliation reports.

## 24. Advances and financial custody

Implement العهد والسلف.

Support:

- Employee or beneficiary reference.
- Advance amount.
- Issuing financial account.
- Issue date.
- Purpose.
- Optional project.
- Amount used.
- Supporting expenses.
- Returned amount.
- Remaining unsettled amount.
- Settlement status.
- Notes.

Issuing an advance must not automatically classify the entire advance as a final expense.

Recognize supported expenses and returned funds through the appropriate settlement workflow.

Prevent double counting of advance-related expenses.

Keep unsettled advances visible.

Use documented corrections rather than destructive deletion.

## 25. Receivables and obligations

Implement a simplified financial obligations workspace.

Support:

- Amounts owed to the institution.
- Amounts owed by the institution.
- Counterparty.
- Original amount.
- Paid or received amount.
- Remaining amount.
- Due date where applicable.
- Related project.
- Description.
- Status.
- Payment history.

Support partial payments and receipts.

Prevent duplicate recognition when an obligation is settled.

Keep financial obligations separate from actual available cash.

Receipt-related outstanding collections must not be duplicated as unrelated receivables.

## 26. Projects and activities

Support configurable institutional projects and activities.

Each project should contain:

- Name.
- Description.
- Start date.
- Optional end date.
- Status.
- Responsible employee where relevant.
- Income.
- Expenses.
- Outstanding obligations.
- Budget.
- Financial summary.

Allow donations and other income to be classified by project or purpose.

Allow expenses to be associated with projects.

Show general institutional funds separately from project-specific funds.

Do not silently treat restricted project donations as unrestricted institutional funds.

Provide project-level financial reporting.

## 27. Budgets

Support monthly and annual budgets.

Provide:

- Budget period.
- Income targets.
- Expense limits.
- Category allocations.
- Project allocations.
- Planned amounts.
- Actual amounts.
- Variance.
- Budget utilization.

Budgets must not create actual financial transactions.

Display planned versus actual financial performance.

Preserve budget revision history.

Provide clear warnings when actual spending exceeds a budget.

Do not automatically block expenses unless an explicit budget enforcement policy has been approved.

## 28. Assets and depreciation

Implement a simplified asset register.

Support:

- Asset identifier.
- Asset name.
- Asset category.
- Purchase date.
- Purchase cost.
- Related financial transaction.
- Location.
- Condition.
- Useful life.
- Residual value.
- Depreciation method.
- Accumulated depreciation.
- Current carrying value.
- Disposal or retirement status.
- Supporting documents.

Provide a straight-line depreciation calculator as a clearly identified prototype option.

Do not assume that this is the institution's legally required depreciation policy.

Do not classify depreciation as a cash payment.

Prevent duplicate asset acquisition expenses.

Keep asset disposal and depreciation posting policies configurable or gated pending final accounting confirmation.

## 29. Simplified accounting model

The owner explicitly requested simplified accounting, not a full professional general ledger interface.

Provide:

- Income records.
- Expense records.
- Financial accounts.
- Financial movements.
- Transfers.
- Opening balances.
- Receivables.
- Obligations.
- Advances.
- Assets.
- Budgets.
- Project financial summaries.

Use a centralized transaction model internally to maintain financial consistency.

Do not introduce a complex chart-of-accounts interface or mandatory manual journal entry workflow.

Use exact monetary arithmetic.

Preserve financial source references.

Distinguish:

- Cash movement.
- Income recognition.
- Expense recognition.
- Outstanding obligations.
- Suspense funds.
- Non-cash depreciation.
- Budget values.

Provide separate cash movement and income/expense reporting views.

Document the recognition basis used in the prototype.

Do not claim compliance with statutory nonprofit accounting requirements without qualified verification.

## 30. Financial corrections and auditability

No permanent deletion of financial transactions.

Implement:

- Correction records.
- Reversal references.
- Replacement references.
- Mandatory correction reasons.
- Original record preservation.
- Actor information.
- Timestamps.
- Before and after values.
- Approval history.

Do not silently modify approved financial records.

Accountant review must remain separate from final Admin approval.

Do not invent authorization rules for unapproved reversal, refund, or write-off operations.

Expose pending policies clearly.

## 31. Monthly accounting closure

Separate original receipt month from accounting transaction period.

A receipt belongs to its original delivery month.

Collection date and actual cash receiving date remain independent.

The institution may close current monthly accounts while receipts remain open.

Closing January accounts must not automatically cancel January receipts.

Implement accounting period states such as:

- OPEN
- UNDER_REVIEW
- CLOSED
- REOPENED

Accountant performs financial review.

Institution Admin performs final financial approval and closing.

Both Admin and Accountant may reopen a closed accounting period.

Require a reason for reopening.

Preserve the previous closed financial snapshot.

Require renewed review and Admin approval before closing again.

Do not silently post late financial movements into a closed accounting period.

Show late receipt activity in the original receipt register without rewriting historical closed financial statements.

Document any pending financial posting-date policy.

## 32. Annual accounting overview

Provide annual summaries containing:

- Opening balances.
- Total income.
- Total expenses.
- Cash movement.
- Outstanding receivables.
- Outstanding obligations.
- Unsettled advances.
- Project financial summaries.
- Budget performance.
- Asset information.
- Monthly closure status.

Calculate annual summaries from canonical financial records.

Do not double count monthly snapshots and underlying transactions.

## 33. Reports and exports

Provide daily, monthly, annual, and custom-date reports.

Include:

- Monthly receipt register.
- Receipt status report.
- Reconciliation report.
- Unidentified receipt report.
- Cash receiving report.
- Treasury statement.
- Bank account statement.
- Wallet statement.
- Income report.
- Expense report.
- Financial movement report.
- Transfers report.
- Advances report.
- Receivables report.
- Obligations report.
- Project financial report.
- Budget versus actual report.
- Asset register.
- Depreciation schedule.
- Monthly closing report.
- Annual financial summary.
- Audit report.

Support:

- Excel export.
- PDF export.
- Native print preview.
- Printing.

Generate real files from local prototype data.

Use professional Arabic report layouts.

Include institution name, reporting period, generation date, and relevant approval status.

Do not mislabel drafts as approved reports.

Protect spreadsheet exports against formula injection.

Preserve receipt identifiers as text.

## 34. Monthly receipt workbook

Maintain the approved five-sheet workbook:

1. السجل الأصلي
2. إيصالات الشهر
3. المطابقة المالية
4. الإيصالات غير المحددة
5. التسويات والتقفيل

Generate all worksheets from the same canonical dataset.

Preserve original values and nullable expected amounts.

Include cancellation reasons, collection dates, submission dates, reconciliation status, and relevant financial review information.

The institution's financial reporting workbooks may be exported separately.

## 35. Audit log

Record all important operations, including:

- Login and logout events.
- Account creation and disabling.
- Password reset events without recording passwords.
- Workbook imports.
- Receipt status updates.
- Financial reviews.
- Cash receiving.
- Income recording.
- Expense recording.
- Expense approvals.
- Transfers.
- Advance settlements.
- Financial corrections.
- Budget revisions.
- Accounting period closing.
- Accounting period reopening.

Each audit record must include:

- Actor.
- Operation.
- Timestamp.
- Affected record.
- Relevant changes.
- Reason where required.

Provide search and filters.

Protect audit history from ordinary user modification.

## 36. Attachments

Support optional local attachments for financial records.

Examples:

- Invoice images.
- Receipts.
- Payment evidence.
- Supporting documents.
- Asset documents.

Use controlled local storage.

Validate file types and sizes.

Do not expose unrestricted filesystem access through Electron IPC.

Do not upload documents to external services in the prototype.

Preserve attachment references after application restart.

## 37. Settings

Provide institution settings for:

- Institution name.
- Logo.
- Contact information.
- Default currency: EGP.
- Date display.
- Appearance.
- Income categories.
- Expense categories.
- Projects.
- Financial account types.
- Notification preferences.
- Local prototype backup.
- Local prototype restore.
- User account management where authorized.

Provide future Google Sheets, Google Drive, and synchronization settings only where useful.

Clearly identify external services as unconfigured or simulated.

Do not display fake successful external backups or synchronization.

## 38. Offline local persistence

All approved prototype workflows must work without internet connectivity.

Use a durable local database or suitable existing transactional local persistence layer.

Prefer SQLite for relational and financial consistency where compatible with the current application.

Requirements:

- Transactional financial writes.
- Durable records.
- Schema versioning.
- Safe local migrations.
- Referential integrity.
- Unique operation identifiers.
- Restart persistence.
- Financial history.
- Notification persistence.
- User account persistence.
- Original workbook preservation.
- Attachment preservation.

Preserve existing compatible prototype data.

Create a local backup before migrating existing data.

Never silently reset owner-entered data.

Provide an explicitly labeled reset-demo-data action with confirmation.

## 39. Prototype security boundaries

Maintain secure Electron architecture.

Require:

- Context isolation.
- Restricted preload APIs.
- No unrestricted renderer filesystem access.
- No unnecessary Node integration.
- Safe IPC validation.
- Controlled file selection.
- Local asset loading.
- Appropriate CSP.
- Safe password hashing.
- Permission enforcement in local services.
- No plaintext credentials in logs.
- No production secrets.

The local prototype is not a production security boundary against a machine administrator.

Document this limitation.

Use synthetic test data only for development and demonstrations.

## 40. Comprehensive demonstration dataset

Provide realistic synthetic Arabic data covering:

- Multiple monthly receipt registers.
- At least 300 official receipts.
- Known and unspecified expected amounts.
- All receipt outcomes.
- Matched receipts.
- Shortages.
- Excess amounts.
- Unknown receipt results.
- Reviewed and unreviewed results.
- Multiple treasuries.
- Multiple bank accounts.
- Electronic wallets.
- Opening balances.
- Donation income.
- Other income.
- Expenses.
- Pending expense approvals.
- Recurring expenses.
- Transfers.
- Advances.
- Receivables.
- Obligations.
- Projects.
- Monthly and annual budgets.
- Assets.
- Financial notifications.
- Closed and reopened accounting periods.
- Audit history.

Provide test accounts for the three institution roles.

Clearly label all demonstration credentials and data as prototype-only.

Do not require role switching after login.

Users must log out and authenticate with another demonstration account to test different permissions.

## 41. End-to-end acceptance testing

Test the actual native Windows application.

Authentication:

1. Admin login.
2. Accountant login.
3. Operations Officer login.
4. Invalid credentials.
5. Disabled account.
6. Admin creates an employee account.
7. Admin resets a password.
8. Temporary password change.
9. Unauthorized action rejection.
10. Logout and session handling.

Receipt management:

11. Import the five-column Arabic workbook.
12. Automatically group receipts into multiple months.
13. Import additional receipts into an existing month.
14. Reject duplicate official receipt numbers.
15. Preserve leading zeros.
16. Preserve blank amounts.
17. Reject malformed amounts.
18. Receive an individual simulated collection result.
19. Update the original monthly register.
20. Display a new collection notification.
21. Record cancellation reasons.
22. Preserve open receipts without deadlines.
23. Process late receipt results.
24. Detect matched receipts.
25. Detect shortages and excess amounts.
26. Review both unidentified receipt categories.
27. Approve an official unspecified-value receipt.
28. Preserve unknown-receipt cash in suspense.

Financial management:

29. Create multiple financial accounts.
30. Record opening balances.
31. Record actual cash receiving.
32. Prevent duplicate cash receiving.
33. Record multiple receiving installments.
34. Allocate cash to explicit receipt references.
35. Record other income.
36. Record an expense.
37. Admin approves the expense.
38. Record actual expense payment.
39. Reject unauthorized financial approval.
40. Transfer money between accounts.
41. Verify transfers do not inflate income or expenses.
42. Perform a manual treasury count.
43. Record and review a treasury discrepancy.
44. Create and settle an advance.
45. Record a receivable and partial receipt.
46. Record an obligation and partial payment.
47. Create a recurring expense schedule.
48. Verify recurring drafts do not automatically deduct cash.
49. Create a project.
50. Associate income and expenses with the project.
51. Create a monthly budget.
52. Compare planned and actual amounts.
53. Register an asset.
54. Calculate illustrative depreciation.
55. Verify depreciation does not reduce actual cash.

Accounting and reporting:

56. Review a monthly accounting period.
57. Close accounts while original receipts remain open.
58. Receive a late receipt update.
59. Preserve the previous closed financial snapshot.
60. Reopen the accounting period with a reason.
61. Preserve previous closure history.
62. Export the five-sheet receipt workbook.
63. Export financial Excel reports.
64. Generate Arabic PDF reports.
65. Verify print preview.
66. Verify annual summaries.
67. Verify financial corrections preserve history.
68. Verify audit records.

Persistence and packaging:

69. Close and reopen the application.
70. Verify users, receipts, and financial data persist.
71. Verify notifications persist.
72. Verify attachments persist.
73. Test local backup and restore using disposable data.
74. Launch the packaged Windows executable offline.
75. Verify role-specific navigation.
76. Verify all visible primary actions.
77. Verify Arabic RTL layout at both target resolutions.
78. Verify light and dark themes.

Record actual results.

Do not report tests as passed unless executed successfully.

## 42. Safe desktop release cleanup

Inspect all existing generated desktop release directories.

Identify obsolete prototype executables, installers, and unpacked builds.

Create one current V6 release.

Suggested directory:

apps/desktop/release-prototype-v6/

Executable:

ReceiptPrototype.exe

Build and verify the new executable before deleting obsolete generated artifacts.

Safely close obsolete running prototype instances when necessary.

Remove obsolete generated desktop releases after successful verification.

Do not delete:

- Source code.
- Git history.
- Database migrations.
- Project documentation.
- Existing user data.
- Original workbooks.
- Financial history.
- Local backups.
- Test fixtures.
- Unrelated files.

Report exactly which obsolete generated artifacts were removed.

Update all launch instructions to reference the current V6 executable.

## 43. Documentation deliverables

Create or update:

- docs/requirements/V6_MASTER_REQUIREMENTS.md
- docs/requirements/V6_SUPERSEDED_REQUIREMENTS.md
- docs/architecture/V6_FINANCIAL_MODEL.md
- docs/architecture/ROLE_PERMISSION_MATRIX.md
- docs/architecture/RECEIPT_LIFECYCLE.md
- docs/architecture/ACCOUNTING_PERIOD_CLOSURE.md
- docs/architecture/FINANCIAL_TRANSACTION_MODEL.md
- docs/design/V6_DESIGN_SYSTEM.md
- docs/testing/V6_PROTOTYPE_TEST_REPORT.md
- docs/testing/V6_REQUIREMENTS_TRACEABILITY.md
- docs/deployment/V6_OWNER_TESTING_GUIDE.md
- docs/implementation/V6_IMPLEMENTATION_REPORT.md
- docs/implementation/V6_PENDING_DECISIONS.md

Adapt existing documentation paths where appropriate rather than creating unnecessary duplicate documents.

Document every implemented requirement, limitation, and unresolved policy.

## 44. Final deliverables

Deliver:

- One complete institution-only Windows prototype.
- One current packaged executable.
- Exact executable path.
- Exact development startup command.
- Three functional prototype user accounts.
- Synthetic official Excel workbook.
- Synthetic incoming receipt result workbook.
- Synthetic financial demonstration dataset.
- Actual screenshots of all major screens.
- Financial report samples.
- Excel and PDF export samples.
- Owner testing guide.
- Permission matrix.
- Acceptance test report.
- Removed obsolete release inventory.
- Preserved data and migration report.
- Remaining limitations and policy decisions.

Do not stop after producing a plan or documentation.

Implement the actual interactive application.

Do not leave visible buttons that perform no action without an explicit explanation.

Do not describe simulated external integrations as real integrations.

## 45. Final implementation gate

The objective is a comprehensive, polished, offline Windows prototype that the owner can personally test before production implementation.

Production integration and Android development remain paused.

Do not advance automatically after completing this prototype.

The owner must approve the design, financial workflows, receipt management, permissions, reports, and overall usability.

Final status must be one of:

- V6 WINDOWS PROTOTYPE READY FOR OWNER TESTING
- V6 WINDOWS PROTOTYPE PARTIALLY COMPLETE
- BLOCKED

Provide evidence supporting the final status.

Start implementation now.