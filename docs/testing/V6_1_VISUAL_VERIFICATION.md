# V6.1 Windows visual verification

## Capture method

The capture uses the packaged Windows Electron executable with networking disabled in the renderer and a disposable synthetic ledger. Playwright sets the renderer viewport to **1366 × 768** and **1920 × 1080**. These are renderer viewports and do not include Windows window chrome or exercise physical display scaling.

- [V6 baseline captures](../prototype-v6.1-screenshots/before/) show login, Admin dashboard and treasury at both dimensions.
- [V6.1 captures](../prototype-v6.1-screenshots/after/) cover sign-in, the three role dashboards, monthly registers, Excel import, receipt monitoring, reconciliation, unidentified receipts, treasury, income, expenses, advances and obligations, projects and budgets, assets, reports, notifications, user management, settings and dark mode.

| Comparison                    | V6 baseline                                                         | V6.1                                                              |
| ----------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Login at 1366 × 768           | [Before](../prototype-v6.1-screenshots/before/1366-01-login.png)    | [After](../prototype-v6.1-screenshots/after/1366-01-login.png)    |
| Admin dashboard at 1366 × 768 | [Before](../prototype-v6.1-screenshots/before/1366-02-admin.png)    | [After](../prototype-v6.1-screenshots/after/1366-02-admin.png)    |
| Treasury at 1920 × 1080       | [Before](../prototype-v6.1-screenshots/before/1920-10-treasury.png) | [After](../prototype-v6.1-screenshots/after/1920-10-treasury.png) |
| Dark dashboard at 1920 × 1080 | —                                                                   | [After](../prototype-v6.1-screenshots/after/1920-20-dark.png)     |

## Regression and accessibility method

The final Windows x64 package built successfully. The offline native regression passed, all 31 Vitest tests passed, and TypeScript, ESLint, and Prettier checks passed. Six baseline screenshots and 40 redesigned screenshots were retained.

The native suite checks local login and logout, role restrictions, compatible ledger backup, worksheet import and original-month grouping, an actual account transfer, and real Excel and PDF file creation using test-supplied destinations. The visual run checks document width at each viewport, toggles the sidebar through the keyboard, and closes the notification drawer with Escape. The screenshots are actual Windows Electron render captures.

Native picker interaction and physical printing remain manual. The screenshots and focused keyboard checks do not constitute a full accessibility or contrast audit. Unfinished financial workflows remain listed in the [pending decisions](../implementation/V6_PENDING_DECISIONS.md) and [requirements traceability](V6_REQUIREMENTS_TRACEABILITY.md). The reports center exposes the implemented reports and exports.

Cross-module search, finance approval and discrepancy notification types, inline attachment previews, and further specialized reports are outside the implemented V6.1 presentation scope. The interface uses a local Windows fallback when IBM Plex Sans Arabic and Cairo are unavailable.

## Release cleanup

After the final offline run passed, only the obsolete generated `apps/desktop/release-prototype-v6` directory was removed. The resolved path and contents were checked for linked paths and local data files, and no process from that directory remained running. The prototype data directory, legacy ledger, backups, workbooks, migrations, and source files were outside the deletion target. The current folder is `apps/desktop/release-prototype-v6.1`.
