# Android Application — Approved Requirements and Implementation Plan

## Owner decisions: Android remittance finance — 2026-12-24

### Consolidated validation and correction decisions — 2026-12-24

Collected receipts require a collection date, valid gross, explicit reported commission and existing financial validation. Unknown official expected amounts may be saved as drafts but block submission until established or explicitly excepted by the institution; if the authorized exception workflow is unavailable, keep them blocked. Gross unequal to expected is a discrepancy, including both shortage and excess: retain the draft and exclude only the affected receipt until institution resolution or authorization. An approved manual reporting method permits a reported fixed commission without a versioned automatic rate; otherwise missing policy blocks. Explicit zero may be reported where permitted; absence is never silently zero. Do not authorize reported commission automatically.

Cancelled and returned outcomes require their own date and reason and do not automatically create cash or commission. Institution staff confirm physical acceptance before final approval. Before pending/submitted inclusion, erroneous drafts and statuses may be corrected with history; collected-to-cancelled/returned corrections require a reason and must not erase a genuine refund or reversal. After inclusion, lock the receipt and use an authorized correction/cancellation workflow preserving snapshots. Actual refund and reversal accounting remains institution-authorized and unimplemented until separately approved.

For Android partial remittances, `COLLECTED` is eligible only when fully collected and financially valid; `CANCELLED` and `RETURNED` are eligible. `PENDING`, `UNCOLLECTED`, `DEFERRED`, partially collected receipts and unresolved discrepancies are ineligible. Cancelled and returned receipts may be included before physical acceptance, which the institution must confirm before final approval; the collector cannot confirm it. Pending, submitted or approved claims prevent duplicate inclusion. Resubmission following return for correction requires an authorized correction workflow preserving snapshots and audit history. Required fields must satisfy existing approved validation; cancelled and returned receipts do not automatically produce cash or commission. There is no minimum selection or consecutive-number requirement.

The Android actual collected amount is gross before commission. Collector-entered commission is reported, not authorized; provisional net equals gross minus reported commission. The institution reviews commission and cash and determines final totals. Reported and approved commission remain separate, original submission evidence is preserved, and collector totals are clearly provisional. Preserve the existing Windows explicit gross/net contracts; do not deduct commission twice or introduce new commission rates, rounding or automatic approval. Owner example: gross 500, reported commission 30, provisional net 470 EGP. This authorization is for isolated synthetic local development; production integration and remote synchronization remain separately gated.

The Android audit and proposed architecture are approved subject to the updated business requirements below.

These requirements supersede conflicting historical mobile workflow decisions.

Continue developing the existing receipts-system project. Do not create a new project from scratch.

## 1. Existing Project and Architecture

Continue using the existing monorepo structure:

- apps/desktop
- apps/mobile
- packages
- supabase
- docs
- tests

The existing Windows V6.1 application is the reference for business rules, financial calculations, receipt management, reconciliation, and visual identity.

Architecture decisions:

- Windows application: existing Electron application.
- Android application: existing React, TypeScript, and Capacitor application.
- Android local database: persistent SQLite.
- Windows local storage: preserve the existing JSON ledger.
- Shared synchronization and authorization boundary: Supabase.
- Prefer the Supabase Free Plan while usage remains within its limits.
- Google Drive may be considered later for institution-controlled backups only.
- Reuse existing shared packages, business logic, validation, and financial calculations wherever possible.
- Do not duplicate financial logic unnecessarily.
- Do not require the existing website to remain hosted for the installed applications to function.
- Do not rebuild or replace the existing Windows application.

The Android application must contain its own locally bundled interface rather than simply displaying a remotely hosted website.

## 2. Primary Objectives

Build a reliable Android application that integrates with the existing Windows application.

The system must:

- Support the institution and the main collector.
- Allow the collector to work over multiple days.
- Support multiple partial remittances from the same assigned sheet.
- Continue functioning when internet connectivity is unavailable.
- Preserve locally committed receipt edits.
- Automatically synchronize when connectivity becomes available.
- Prevent duplicate financial processing.
- Protect institution and donor information.
- Maintain consistent financial calculations between Windows and Android.
- Minimize recurring operational costs.

## 3. User Roles and Permissions

Preserve the existing authentication and authorization model.

### Institution

The institution must be able to:

- Upload original Excel files.
- Create receipt assignment batches.
- Assign receipts to the collector.
- Monitor collection progress.
- View submitted remittances.
- Review and compare receipt information.
- Review collected amounts and commissions.
- Approve remittances.
- Return individual receipts or entire remittances for correction.
- Download individual remittance reports.
- Download consolidated assignment reports.
- Access authorized financial records.
- Close completed assignment batches.
- Manage backups and restore procedures.

### Main Collector

The collector must be able to:

- Sign in securely.
- View assigned sheets and receipts.
- Search by receipt number.
- Filter assigned receipts.
- Update authorized collection fields.
- Record collection statuses.
- Record collected amounts.
- Record commissions according to existing approved rules.
- Enter dates, reasons, and notes where required.
- Continue working on the same sheet over multiple days.
- Create and submit partial remittances.
- View previously submitted remittances.
- Correct receipts returned by the institution.
- Work offline after authorized data has been downloaded.

The collector must NOT be able to:

- Access unassigned receipts.
- Download the original institution Excel files.
- Access institution-only financial reports.
- Access private backups.
- Approve their own remittances.
- Modify approved financial records without an authorized correction workflow.
- Delete financial audit history.
- Access other users' restricted information.

Enforce these permissions at the authorization and database layers, not only through UI visibility.

## 4. Assignment Batch Workflow

An assignment batch represents a sheet or group of receipts assigned by the institution to the collector.

The institution uploads the Excel sheet and assigns its receipts.

The collector receives the assignment through the application.

The collector:

- Is not required to complete the entire sheet in one day.
- Is not required to follow the original receipt order.
- Can search for and update any eligible assigned receipt.
- Can close the application and resume later.
- Can continue working across multiple days.
- Can create multiple remittances from the same assignment batch.

Every valid edit must be saved locally immediately.

Preserve the original institution-provided receipt information separately from collector-entered results.

Do not allow unauthorized modification of original financial values.

## 5. Partial Remittance Workflow

IMPORTANT: The previous decision prohibiting partial submission is superseded.

An assignment batch and a financial remittance must be treated as separate entities.

One assignment batch may contain multiple financial remittances.

For example:

An assignment batch contains 150 receipts.

- Remittance 1 contains 30 selected receipts.
- Remittance 2 contains 45 other receipts.
- Remittance 3 contains another group of eligible receipts.
- Remaining receipts stay available for future collection and remittance.

The collector does not need to submit receipts in their original order.

Do not enforce a minimum of 30 receipts. This number is an example, not a mandatory business rule.

### Creating a Remittance

The collector must be able to:

- Create a new remittance.
- Search eligible receipts.
- Filter eligible receipts.
- Manually select individual receipts.
- Select multiple non-consecutive receipts.
- Select all eligible receipts.
- Remove receipts from an unsubmitted remittance.
- Save a remittance as a draft.
- Resume editing a draft remittance later.
- Preview the remittance before submission.

Only receipts that satisfy the approved business and financial rules may be included.

Do not assume every receipt must be collected. Handle returned, cancelled, deferred, uncollected, and other existing statuses according to the approved V6 rules.

### Remittance Summary

Before submission, display:

- Remittance reference number.
- Assignment batch name or reference.
- Number of selected receipts.
- Receipt numbers.
- Total applicable amounts.
- Total collected amounts.
- Total commissions.
- Net remittance amount.
- Relevant receipt status counts.
- Validation errors or unresolved issues.

Use the existing approved financial engine for every calculation.

Require explicit confirmation before submission.

## 6. Submission, Locking, and Corrections

The collector explicitly submits a remittance to the institution.

Submission must be separate from automatic synchronization of draft receipt edits.

When a remittance is pending submission or successfully submitted:

- Lock only the receipts included in that remittance.
- Do not lock the entire assignment batch.
- Keep remaining eligible receipts editable.
- Prevent the same receipt from being included in multiple active remittances.
- Prevent repeated submission caused by double-clicks, retries, application restarts, or network interruptions.

If a submission has not been remotely committed, provide a safe cancellation or recovery mechanism.

Do not allow cancellation after confirmed submission unless authorized through the institution's correction workflow.

### Institution Review

The institution can:

- Review each submitted remittance independently.
- Verify individual receipt results.
- Compare amounts and commissions.
- Approve a remittance.
- Return selected receipts for correction.
- Return an entire remittance for correction.
- Review corrected submissions.

Preserve:

- The original submitted snapshot.
- Previous financial values.
- Correction reasons.
- Revision history.
- User identity.
- Relevant timestamps.
- Approval information.

Never silently overwrite historical submissions.

Corrections to already posted or approved financial records must follow an explicitly approved correction or reversal mechanism.

Do not invent financial correction rules.

## 7. Assignment Batch Completion

An assignment batch remains open while unresolved receipts or unsettled remittances exist.

Submitting one remittance must not automatically close its parent assignment batch.

The institution must be able to monitor:

- Total assigned receipts.
- Receipts not yet processed.
- Receipts being processed.
- Collected receipts.
- Returned receipts.
- Receipts ready for remittance.
- Receipts pending submission.
- Submitted receipts.
- Approved receipts.
- Receipts returned for correction.
- Remaining unresolved receipts.

Final batch closure requires:

- All receipts to be resolved according to existing business rules.
- All relevant remittances to be settled.
- No unresolved financial discrepancies unless explicitly authorized under existing rules.
- Institution approval.

## 8. Draft Visibility

The institution may monitor collection progress before remittance submission.

Allow visibility of:

- Assignment status.
- Progress counts.
- Last synchronization time.
- Number of processed receipts.
- Number of remaining receipts.

Draft financial data must remain clearly distinguished from officially submitted results.

Automatically synchronized drafts must NOT:

- Become approved financial records.
- Be treated as completed remittances.
- Be posted to the official Windows ledger.
- Be included in finalized financial reports as settled transactions.

Only explicitly submitted and appropriately reviewed results may enter the official financial workflow according to existing approved rules.

## 9. Offline-First Architecture

Offline functionality is a mandatory requirement.

The Android application must remain usable for previously downloaded, authorized assignments when:

- Internet connectivity is unavailable.
- Supabase is temporarily unavailable.
- A network request times out.
- The application is closed and reopened.
- The phone is restarted.

### SQLite Local Storage

Use persistent SQLite storage for:

- Authorized assignment data.
- Receipt records.
- Collector receipt edits.
- Draft remittances.
- Remittance items.
- Pending submission requests.
- Synchronization outbox.
- Record versions.
- Synchronization metadata.
- Required audit information.

Use transactions so that a receipt edit and its corresponding synchronization event are committed together.

Do not use browser localStorage as the primary financial database.

Do not report a successful save until the local transaction has completed.

Ensure application updates preserve existing local records.

Protect sensitive locally stored information and authentication credentials using appropriate platform security mechanisms.

Define secure offline access rules. Offline access must not bypass authentication or expose assignments to unauthorized users.

### Offline Remittances

The collector must be able to create a remittance and select receipts while offline.

If the collector submits while offline:

- Save the submission request locally.
- Assign a stable unique submission identifier.
- Lock the affected receipts locally.
- Display the submission as pending synchronization.
- Automatically attempt delivery when connectivity returns.
- Retain the submission across application restarts.

Do not display successful institution delivery until the required remote acknowledgment has been received.

## 10. Synchronization

Use the existing Supabase foundation as the planned authenticated synchronization boundary.

Implement a durable synchronization design.

Requirements:

- Local changes are saved before network synchronization.
- Synchronization must not block local receipt editing.
- Pending events survive application restarts.
- Automatically retry temporary failures using controlled retry and backoff.
- Synchronize when the application opens, resumes, or detects restored connectivity.
- Support manual synchronization.
- Preserve stable event identifiers.
- Use idempotent remote processing.
- Prevent duplicate receipt events.
- Prevent duplicate remittances.
- Prevent duplicate financial posting.
- Detect outdated record versions.
- Detect conflicting updates.
- Do not silently overwrite newer or approved information.
- Do not rely on client timestamps alone for conflict resolution.
- Preserve sufficient metadata for investigation and recovery.

Distinguish between:

1. Saved locally.
2. Pending synchronization.
3. Synchronizing.
4. Synchronized draft.
5. Remittance received by the server.
6. Received by the institution.
7. Approved or returned for correction.
8. Synchronization failed or conflict requiring review.

Do not confuse successful server synchronization with successful Windows ledger processing.

The application must clearly communicate synchronization status in Arabic.

Do not rely on Android background execution alone for reliable delivery. Support safe recovery and synchronization when the application resumes.

## 11. Windows Integration

Preserve the existing Windows V6.1 JSON ledger and financial behavior.

Do not replace the Windows database or migrate existing financial data without explicit approval.

The future Windows synchronization bridge must:

- Authenticate securely.
- Receive authorized receipt and remittance events.
- Validate incoming data.
- Reuse existing domain and financial logic.
- Detect already processed event identifiers.
- Prevent duplicate financial entries.
- Apply accepted changes durably to the existing ledger.
- Preserve financial audit history.
- Acknowledge successful processing only after durable completion.
- Recover safely from crashes and interrupted writes.
- Prevent concurrent ledger corruption.
- Handle retry and reconciliation scenarios.
- Distinguish submitted results from approved financial transactions.

Design and test the Windows bridge using synthetic ledger copies and disposable infrastructure.

Do not implement or enable the production Windows bridge during the initial Android local development phase.

## 12. Excel Import and Export

### Institution Excel Upload

Preserve the existing Excel import workflow and approved validation rules.

The original institution Excel file must remain accessible only to authorized institution users.

The Android application should receive authorized receipt records, not unrestricted access to original Excel files.

### Institution Export

The institution must eventually be able to download:

- Individual remittance reports.
- Consolidated assignment reports.
- Existing reconciliation reports.
- Approved financial reports.
- Relevant receipt status reports.

Preserve existing Windows Excel formats and financial reporting behavior unless a change is explicitly approved.

### Collector Export

The collector must never be allowed to download:

- The original institution Excel sheet.
- Full institution financial reports.
- Private donor databases.
- Institution backups.

An optional restricted collector export may contain exactly these three columns:

- Receipt number — رقم الإيصال
- Amount — المبلغ
- Commission — العمولة

Disable collector export by default.

Do not include names, phone numbers, addresses, internal notes, private financial fields, or other institution information in the restricted export.

Clarify which approved amount field is required for this export before enabling it.

Enforce these restrictions at the actual authorization and data-access layers.

Removing or hiding a download button alone is insufficient.

## 13. Financial Rules

The existing approved Windows financial engine and V6 requirements remain the source of truth.

Reuse existing logic for:

- Original receipt amount.
- Collected amount.
- Commission.
- Net remittance amount.
- Returned receipts.
- Cancelled receipts.
- Collection discrepancies.
- Reconciliation.
- Financial validation.
- Approved corrections.

Do not introduce new commission rates or formulas.

Do not invent new financial rules or change existing receipt status semantics.

Use appropriate exact monetary representations to avoid floating-point financial errors.

The same approved inputs must produce the same financial results on Windows and Android.

If a financial rule is unclear or conflicting, document it as a blocker and request owner approval before implementing the affected behavior.

## 14. Mobile User Interface

Build a professional Arabic RTL Android interface.

Use the existing Windows visual identity as a reference, but adapt the layout to mobile screens.

Do not simply shrink desktop tables to fit a phone.

Prioritize usability, speed, readability, and minimal steps during daily field collection.

### Required Screens

1. Login screen.
2. Collector dashboard.
3. Assigned batches list.
4. Assignment batch details.
5. Searchable receipt list.
6. Receipt collection and editing screen.
7. Remittance creation screen.
8. Receipt selection screen.
9. Remittance confirmation summary.
10. Draft remittances.
11. Submitted remittance history.
12. Returned receipts and correction workflow.
13. Synchronization status screen.
14. Account and settings screen.

### Dashboard

Display relevant information such as:

- Assigned receipts.
- Processed receipts.
- Collected receipts.
- Remaining receipts.
- Receipts ready for remittance.
- Pending submissions.
- Returned receipts requiring correction.
- Last synchronization time.
- Connectivity status.

### Receipt Editing

Provide a clear and efficient mobile form using the existing approved fields and business rules.

Support:

- Search by receipt number.
- Fast receipt navigation.
- Numeric keyboards for financial inputs.
- Automatic saving.
- Clear local save confirmation.
- Validation messages.
- Required notes and reasons.
- Resume previous progress.
- Large and accessible touch targets.

### Remittance Selection

Support:

- Individual receipt selection.
- Multiple non-consecutive receipt selection.
- Select all eligible receipts.
- Search and filters.
- Selected receipt count.
- Remittance financial preview.
- Clear confirmation before submission.

### Arabic Status Messages

Examples:

- تم الحفظ على الجهاز
- في انتظار المزامنة
- جاري المزامنة
- تم مزامنة المسودة
- التوريدة في انتظار الإرسال
- تم استلام التوريدة على الخادم
- تم استلام التوريدة بالمؤسسة
- تعذر المزامنة
- يلزم مراجعة التعارض
- لا يوجد اتصال بالإنترنت
- يمكنك استكمال العمل بدون إنترنت
- تم إرجاع الإيصال للتعديل

Do not display misleading success messages.

## 15. Security and Data Protection

The application processes sensitive donor and financial information.

Requirements:

- Preserve existing authentication and role-based access controls.
- Enforce Supabase RLS and authorized RPC access where applicable.
- Never include Supabase service-role keys in the Android application.
- Never embed privileged database credentials.
- Use secure platform storage for authentication tokens.
- Restrict access to locally cached data.
- Prevent unauthorized access to other assignments.
- Protect sensitive information from unnecessary logs.
- Prevent insecure public links to original Excel files.
- Avoid storing sensitive financial files in publicly accessible device folders.
- Validate financial operations at the trusted authorization boundary.
- Maintain an appropriate audit trail.
- Define safe logout and account switching behavior.
- Do not silently discard unsynchronized financial edits during logout.
- Define authorization expiration and offline access behavior.
- Preserve application signing credentials securely.

Do not weaken existing security controls to simplify development.

## 16. Backup and Recovery

The architecture must support recovery from:

- Application crashes.
- Interrupted saves.
- Interrupted synchronization.
- Phone restarts.
- Duplicate submission attempts.
- Temporary Supabase outages.
- Windows bridge interruptions.
- Application upgrades.

Preserve all committed local edits.

Clearly distinguish synchronized information from unsynchronized device-only information.

Acknowledge that uninstalling the application, losing the phone, or device storage failure may destroy unsynchronized local data.

Design an appropriate institution-controlled backup and recovery strategy.

Google Drive may be evaluated later as an optional backup destination.

Do not expose complete institution backups to the collector.

## 17. Development Environment

Android Studio is already installed on the owner's Windows computer.

The owner is new to Android development and is using Codex for assisted development.

First resolve and verify:

- Node.js version required by the repository.
- Exact pinned pnpm version.
- pnpm PATH availability.
- Corepack cache permission issue.
- Android Studio installation.
- Android SDK.
- Android Platform Tools.
- Required Java/JDK version.
- Gradle compatibility.
- Existing Capacitor configuration.
- Existing native Android Gradle project.
- Environment variables required by the build.

Do not change global Windows security settings.

Do not install additional system software without approval.

Do not upgrade dependencies unnecessarily.

Use the repository's existing pinned versions unless a compatibility blocker is identified.

If a version change is necessary, explain the reason and request approval before making broad changes.

Provide beginner-friendly instructions whenever manual Android Studio interaction is required.

## 18. Git and Development Safety

Before changing application code:

- Read AGENTS.md and relevant repository instructions.
- Inspect the Git working tree.
- Preserve existing uncommitted user changes.
- Identify the current branch.
- Create an isolated Android development branch when safe.
- Preserve the existing Windows release.
- Do not reset or discard existing work.
- Do not commit secrets or production financial information.
- Keep changes small and reviewable.

Use synthetic receipt data for development.

Do not use actual donor information for development tests.

## 19. Documentation Updates

Update the existing documentation to reflect all requirements in this prompt.

Required documents:

- docs/mobile/MOBILE_PRD.md
- docs/mobile/MOBILE_ARCHITECTURE.md
- docs/mobile/MOBILE_IMPLEMENTATION_PLAN.md
- docs/mobile/MOBILE_GAP_ANALYSIS.md
- docs/mobile/ANDROID_ENVIRONMENT_REPORT.md

Also update the existing:

- Owner-approved requirements.
- Business decision registers.
- Project status documentation.
- Relevant architecture decisions.
- Acceptance test documentation.

Explicitly document that:

- Partial remittances are approved.
- One assignment may contain multiple remittances.
- Receipt selection does not depend on sheet order.
- Thirty receipts is not a mandatory submission threshold.
- Individual receipt updates may synchronize as drafts.
- Draft synchronization is not official financial submission.
- Only receipts included in a pending or submitted remittance are locked.
- Remaining receipts stay available for future work.
- The institution controls final batch closure.

Preserve historical decision records while clearly marking superseded decisions.

Do not confuse partial financial remittances with partial submission of the final consolidated report.

## 20. Implementation Roadmap

Implement the project incrementally.

### Phase A — Requirements and Environment

- Update the approved requirements.
- Reconcile the partial remittance workflow with V6.
- Resolve safe environment issues.
- Verify pnpm.
- Verify Android SDK and Gradle compatibility.
- Create an isolated development branch.
- Build the existing Android application locally.
- Verify the baseline before adding new features.

### Phase B — Local Android Foundation

- Implement the SQLite repository abstraction.
- Add required local schemas.
- Implement transactional receipt persistence.
- Implement durable outbox persistence.
- Implement local assignment storage.
- Implement draft recovery.
- Use synthetic receipt data.
- Test persistence across application restarts.

### Phase C — Collector Workflow and UI

- Implement the collector dashboard.
- Implement assigned receipt screens.
- Implement receipt search and filtering.
- Implement receipt editing.
- Implement automatic saving.
- Implement collection validation.
- Implement Arabic RTL mobile interfaces.

### Phase D — Partial Remittance Workflow

- Implement remittance entities.
- Implement remittance drafts.
- Implement individual receipt selection.
- Implement financial preview using shared logic.
- Implement validation and confirmation.
- Implement local submission states.
- Implement receipt-level locking.
- Implement duplicate prevention.
- Implement correction states.
- Test multiple remittances from one assignment.

### Phase E — Remote Synchronization

Only after explicit approval:

- Test against disposable or approved non-production Supabase infrastructure.
- Implement authorized synchronization.
- Implement remote idempotency.
- Implement record version checks.
- Implement conflict handling.
- Implement submission acknowledgments.
- Verify remote authorization and RLS policies.

### Phase F — Windows Integration

Only after explicit approval:

- Design and implement the Windows synchronization bridge.
- Use synthetic JSON ledger copies.
- Test crash recovery.
- Test interrupted writes.
- Test duplicate events.
- Verify existing Windows financial behavior.
- Implement institution remittance review and acknowledgment.
- Verify correction and reconciliation workflows.

### Phase G — End-to-End Testing

- Test both user roles.
- Test real Android devices.
- Test offline usage.
- Test interrupted submissions.
- Test application restarts.
- Test synchronization conflicts.
- Test multiple remittances.
- Test Windows integration.
- Test security and export restrictions.
- Test financial consistency.
- Test backup and recovery.

### Phase H — Release

Only after successful testing and owner approval:

- Configure release signing.
- Generate a signed Android APK.
- Preserve the signing keystore securely.
- Document installation and updates.
- Verify upgrades preserve local financial data.
- Prepare a simple Arabic user guide.
- Prepare deployment and recovery instructions.

Direct APK distribution is the initial delivery method.

Google Play publication is not required for the initial internal release.

## 21. Mandatory Acceptance Tests

At minimum, verify:

1. Receipt edits persist after closing and reopening the application.
2. Receipt edits persist after restarting the phone.
3. The collector can continue working without internet.
4. Supabase unavailability does not block local editing.
5. Pending synchronization events survive application restarts.
6. Receipt edits and outbox events are committed atomically.
7. The collector can work on the same assignment across multiple days.
8. The collector can select non-consecutive receipts.
9. The collector can submit fewer or more than 30 receipts.
10. Multiple remittances can belong to one assignment.
11. Unselected receipts remain editable.
12. Pending or submitted receipts are locked appropriately.
13. Duplicate remittance creation is prevented.
14. Duplicate receipt inclusion is prevented.
15. Network retries do not cause duplicate financial processing.
16. Offline submissions remain pending until confirmed.
17. Failed synchronization can be safely retried.
18. Conflicting edits do not silently overwrite newer records.
19. The institution can review remittances independently.
20. Returned receipts follow the authorized correction workflow.
21. Original submission history remains available.
22. The collector cannot download original institution Excel files.
23. The collector cannot access unassigned receipts.
24. The restricted export, if enabled, contains only approved columns.
25. Financial calculations match the existing Windows engine.
26. Draft events do not enter the official financial ledger.
27. Windows acknowledgment occurs only after durable processing.
28. Interrupted Windows writes do not corrupt the ledger.
29. Assignment closure requires institution authorization.
30. Android application upgrades preserve local records.
31. Existing Windows functionality and tests remain unaffected.
32. The Android APK installs and operates on a supported physical device.

Document actual test results. Do not mark unexecuted tests as passed.

## 22. Currently Authorized Implementation Scope

You are authorized to begin:

- Requirements and decision documentation updates.
- Safe Git branch preparation.
- Local development environment verification.
- Safe resolution of repository-level pnpm and Corepack issues.
- Baseline Android build.
- Local Android SQLite foundation.
- Repository abstraction.
- Transactional receipt edits.
- Persistent synchronization outbox.
- Local draft recovery.
- Relevant local tests using synthetic data.

This authorization remains subject to the existing repository approval gates.

If an existing Phase 1 or Phase 2 gate prevents implementation, stop at that gate and explain exactly what approval is required.

Do not treat approval of this roadmap as permission to implement all phases at once.

## 23. Strict Restrictions

Do not:

- Create a new project from scratch.
- Replace the existing Windows application.
- Change existing approved financial calculations.
- Modify actual production Windows ledger data.
- Modify the production Supabase database.
- Execute remote production migrations.
- Deploy production infrastructure.
- Implement the production Windows bridge yet.
- Expose credentials or secrets.
- Install additional system software without permission.
- Delete existing working features.
- Discard existing user changes.
- Proceed beyond an existing approval gate.
- Claim that features work without verification.

If a requirement conflicts with an existing approved financial rule, identify the conflict explicitly rather than silently resolving it.

## 24. Required Deliverables for This Stage

After completing the currently authorized work, provide a clear report containing:

1. Summary of updated business requirements.
2. Documentation files updated.
3. Current Git branch and working tree status.
4. Development branch name.
5. Environment verification results.
6. pnpm and Corepack issue resolution.
7. Android SDK, JDK, and Gradle compatibility results.
8. Baseline Android build result.
9. List of modified application files.
10. SQLite implementation details, if authorized by existing gates.
11. Local persistence and outbox implementation details.
12. Tests actually executed.
13. Actual test results.
14. Unexecuted tests.
15. Remaining technical blockers.
16. Unresolved business or financial decisions.
17. Any manual steps required from the owner.
18. Beginner-friendly Android Studio instructions, if needed.
19. Recommended next implementation phase.
20. Required approval before continuing.

Explain any technical blocker clearly and provide the safest available resolution.

Start by updating the requirements and verifying the existing Android environment.

Then continue only within the currently authorized local implementation scope.

Stop for owner approval before remote synchronization, production database changes, or Windows integration.
