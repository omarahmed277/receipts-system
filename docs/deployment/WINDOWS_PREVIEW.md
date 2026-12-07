# Historical Windows V4.2 application preview

V5 supersedes this workflow. Use the [current V5 testing guide](WINDOWS_V5_OWNER_GUIDE.md) for startup and owner testing.

The command opens the native Electron window. The preview is an explicit development mode with no Supabase reads or writes. The persistent header identifies all records as synthetic. Changes are kept in memory until the window reloads or closes. The standard `pnpm dev:desktop` and installed builds retain the existing authentication gate.

## Historical preview workflow

1. Open **الاستلام** and select **موظف الاستلام**. For R-031, record a 525 EGP installment and confirm receipt of the returned physical document.
2. Switch to **المحاسب** and open **المراجعة المالية**. Confirm the new installment and record the report review. The synthetic report already has a reviewed 900 EGP installment and its net payable is 1,425 EGP.
3. Switch to **مدير المؤسسة** and open **الاعتماد**. Approve the settled report, then try reopening it with a reason. Resubmission requires a fresh review. Cash stays with the stable obligation.
4. In **الإيصالات**, select **موظف العمليات**, enter the full gross for an assigned receipt, and select eligible receipts under **دفعات التحصيل** to create a partial report. The preview uses an explicitly synthetic 5% rule for newly submitted collected receipts.
5. Inspect report revisions, the session audit log, and settings through the sidebar. The settings page restores the synthetic data for a new trial.

This preview covers navigation and local interactions. Live data adapters, actual receiving capability administration, workbook import, downloadable official exports, correction editing through the desktop UI, and live settlement or approvals require further work. Final batch closure, settlement reversals and overpayment resolution remain gated.

## Windows host readiness

On the authorized feature change, Windows returned `RestartNeeded=True` for `Microsoft-Windows-Subsystem-Linux` and `VirtualMachinePlatform`. No restart was issued. Restart manually at a convenient time before configuring WSL 2 and checking Docker Desktop's Linux engine. Supabase setup and tests use only a verified disposable local target. See [local Supabase setup](LOCAL_SUPABASE_SETUP.md).

## Verification on 2026-12-07

The Windows production build passed, and the normal build output does not include the development-preview module. Type checking, lint, formatting and the 20-test domain and embedded database suite passed. The native Electron preview test exercised cash and custody receiving, Accountant review, Admin approval and reopening, rejection of a partial receipt amount, eligible partial submission and workspace navigation. All assertions used synthetic records.

Supabase CLI 3.5.0 installed under `.cache/supabase-cli`. The guarded live suite can use the verified database container's PostgreSQL client and includes a synthetic phone/password case. Live service and concurrency checks remain pending the WSL restart and Docker startup.
