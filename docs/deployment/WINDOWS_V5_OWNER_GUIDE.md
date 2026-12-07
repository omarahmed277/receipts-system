# V5 Windows owner testing guide

Historical V5 guide. The current executable and instructions are in the [V6 owner testing guide](V6_OWNER_TESTING_GUIDE.md).

Open `apps/desktop/release-prototype-v5/win-unpacked/ReceiptPrototype.exe`. Keep all bundled files next to the executable. From the repository root in PowerShell:

```powershell
$env:COREPACK_HOME = "$PWD/.cache/corepack"
$env:Path = "$PWD/.cache/bin;$env:Path"
pnpm.cmd dev:desktop:preview
```

## Monthly reconciliation walkthrough

1. As Admin, open **الدفعات الشهرية**, choose 2026 and October, and open **استيراد Excel الرسمي**. Import the October sheet from the [official workbook](../prototype-samples/v5-official-register.xlsx). Import **إضافة أكتوبر** to add another receipt to the same month. Import the August sheet into August. The duplicate rows and malformed-amount sheet exercise validation.
2. Under **الإعدادات**, expand **أدوات اختبار النموذج · للتطوير فقط** and select the [synthetic incoming-results workbook](../prototype-samples/v5-incoming-results.xlsx). This updates the official receipts through the individual result contract. Import it again to verify that operation IDs prevent duplicates.
3. In **جميع الإيصالات**, search for `000903` and filter for **ملغي** to inspect the cancellation reason. The uncollected `000902` and pending `000906` stay open. Under **المطابقة المالية**, select October. `000900` matches 400 EGP with a 20 EGP commission, `000904` shows a 30 EGP shortage, and `000905` shows a 20 EGP excess. Open a row for evidence and review notes.
4. Under **الإيصالات غير المحددة**, October shows official receipt `000901` with unspecified expected value. November shows unknown number `009990`. The unknown receipt is indexed by its submission month. Known results use their official delivery month, even though these uploads are dated November.
5. In the October register select **ملخص الحسابات والتقفيل**. As Accountant, complete a review even with open receipts. Switch to Admin to see the closure blockers. For a clean example, record 475 EGP of actual cash for August receipt `000908` in the August monthly summary. Switch to Accountant and review. Then switch to Admin, select final close, and confirm. Physical receipt returns, where required, are confirmed from receipt details.
6. Export the five-sheet workbook from the monthly register or **التقارير والأرشيف**. Use the selected month to inspect original values, open and reviewed receipts, unidentified cash and monthly closing. Close and reopen the application to confirm persistence.

## Screenshots

- [Dashboard](../prototype-v5-screenshots/01-dashboard.png)
- [Monthly registers](../prototype-v5-screenshots/02-monthly-registers.png)
- [All receipts](../prototype-v5-screenshots/03-all-receipts.png)
- [Reconciliation](../prototype-v5-screenshots/04-reconciliation.png)
- [Unidentified receipts](../prototype-v5-screenshots/05-unidentified.png)
- [Reports and archive](../prototype-v5-screenshots/06-reports-and-archive.png)
- [Settings](../prototype-v5-screenshots/07-settings.png)

## Data and limitations

The existing local ledger opens in place and retains source workbooks, receipt history, legacy reports, cash entries, review notes and accounts. Historic receipts with no delivery date use the former batch start month for grouping while leaving their original delivery date blank. The V5 role switch and user management are synthetic. The prototype works with local data only.

Review can proceed while receipts remain open. Final closing with open receipts, release of unidentified funds and corrections to approved or closed financial history require owner decisions. The application presents those restrictions in context. The synthetic injector expects the supplied headers and stable operation IDs. This is a Windows folder build. Keep the Electron runtime beside the executable.

## Verification and release cleanup

The frozen installation, type checking, lint, formatting and 27 unit tests passed. The V5 Windows x64 package passed the native Electron acceptance flow with renderer network access blocked and an isolated copy of the existing ledger. The test drove all seven sections, performed repeat imports and replayed receipt results, recorded cash, completed a review with open receipts, closed an eligible month and reopened the app. It verified the Excel bytes written by the native export handler using a test-supplied Save destination. Operating-system file picker interaction remains an owner check.

After the V5 executable passed, obsolete generated folders `apps/desktop/release`, `apps/desktop/release-prototype` and `apps/desktop/release-monthly-prototype` were removed along with the Phase 0.1 cached build and two old portable extraction folders. The untouched existing ledger contained 306 receipts, seven report versions and five cash entries. A checksum-matched copy is at `.cache/prototype-ledger-backup-v5/receipt-prototype-v2.pre-v5.json`. V5 retains the same ledger format and preserves original source files when present.
