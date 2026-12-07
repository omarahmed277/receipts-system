# Historical Windows First interactive prototype

V5 supersedes this workflow. Use the [current V5 testing guide](WINDOWS_V5_OWNER_GUIDE.md) for startup and owner testing.

The V4.2 prototype is a separate offline Electron application. It uses synthetic records and displays a permanent prototype notice. The normal desktop build still uses the Phase 1 authentication shell. The prototype never connects to Supabase or Google.

## Verification

The frozen install, TypeScript checks, ESLint, Prettier and all 20 Vitest checks passed. The desktop Playwright test passed against the unpacked Windows package with network requests blocked. It exercised role changes, receipt workbook import and assignment, collection and submission, and local data recovery after a process restart. With a seeded report it exercised cash and physical receipt receiving, Accountant review, approval, reopening and correction resubmission. Playwright supplied the workbook through the file input. Native save dialogs and the installer installation and removal flows need manual verification.

The [login](../prototype-screenshots/00-login.png), [dashboard](../prototype-screenshots/01-dashboard.png), [workbook import](../prototype-screenshots/04-workbook.png), [cash receiving](../prototype-screenshots/12-receiving.png), [Accountant review](../prototype-screenshots/15-accountant.png), and [approval](../prototype-screenshots/17-approval.png) screenshots are among the 28 captures in `docs/prototype-screenshots`.

## Historical test script

1. Choose Admin and enter the prototype. Open **استيراد Excel** and select [official-receipts.xlsx](../prototype-samples/official-receipts.xlsx). Choose Arabic or English sheet, review the mappings and create a batch. The Arabic sheet has three original receipt numbers beginning with zeros. Importing it twice is rejected.
2. Create a supervisor and collector in their directory screens. Assign imported receipts by name from **الإسناد والتفويض**. Alternatively assign them to a supervisor, switch to that identity, and delegate to an explicitly linked collector.
3. In **قواعد العمولة**, add a default or receipt-specific rule for the new collector. Set a percentage with an explicit basis or use a fixed/manual amount. Switch to the Collector role and select that identity. On **الإيصالات** enter the full gross for a collected receipt or record a returned or deferred outcome. Submit eligible receipt selections from **دفعات التحصيل**.
4. Switch to Receiving Employee. Enter one or more report-specific installments and confirm applicable physical returns. In **المراجعة المالية**, switch to Accountant, confirm the payments and review the current report. In **الاعتماد**, switch to Admin and approve when the blockers are cleared.
5. Reopen an approved report with a reason. Save a correction note and resubmit the new version. The prior revision stays available and existing payments stay with the same report. A new Accountant review is required.
6. Open the operational or financial reports and export an XLSX. The financial report also has a native PDF save action. Explore receipt detail and audit history, then exit and reopen to verify persistence.
7. Produce a local JSON backup and restore it only if intended. Resetting the demo prompts for confirmation. Use the sidebar toggle, global receipt search, sortable tables and light/dark setting.

[collection-results.xlsx](../prototype-samples/collection-results.xlsx) is an optional results workbook for the Arabic official-sheet fixture. Assign the relevant receipts first. To regenerate both samples run `node docs/prototype-samples/generate.mjs`. Excel operations stay on the computer.

## Scope and restrictions

| Workspace                                         | Prototype behavior                                                                                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login, roles, dashboard, notifications            | Simulated account roles, assigned identities, metrics derived from 12 batches and 306 receipts, local notifications and read state                             |
| Batches, Excel, receipts and history              | Batch creation and name edits, initial deadlines, two workbook import modes, mapping, row validation, exact identifiers, operational result entry and history  |
| Collectors, supervisors and assignments           | Directory creation, scoped delegation, assignment-linked monitoring and custody view                                                                           |
| Receiving, commission, settlements and accountant | Exact installments and confirmation, official physical acceptance, priority of versioned receipt-specific rules, commission overrides, current evidence review |
| Approval, reopening and closure                   | Blocked or eligible approval, preserved prior revisions, correction notes and resubmission, derived closure readiness                                          |
| Reports, archive, users, audit                    | Current and historical versions, operational and financial XLSX, financial PDF, local archive organization, simulated account controls and change history      |
| Sync, Google, local backup, settings              | Local activity display, external services labeled unconfigured, native JSON save/restore, theme and organization name                                          |

Deadline extensions, final closure, cash reversal, overpayment resolution and terminal outcome corrections remain restricted. Reopening supports a correction note and subsequent re-review. Production credential, permissions, external configuration, synchronization and backup settings remain unconfigured. The prototype keeps a separate local ledger and uses no live donor data. Local backups are ordinary JSON suitable for synthetic data only. Keep historical official identifiers as Excel text if a source cell has an ambiguous numeric format.
