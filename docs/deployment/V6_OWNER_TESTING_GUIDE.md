# V6.1 Windows prototype owner guide

Run `pnpm.cmd dev:desktop:preview` from the repository root. The packaged folder is `apps/desktop/release-prototype-v6.1/win-unpacked`. Launch `ReceiptPrototype.exe` there with its neighboring files in place.

| Prototype username | Prototype password   |
| ------------------ | -------------------- |
| admin              | Demo-Admin-2026      |
| accountant         | Demo-Accounts-2026   |
| operations         | Demo-Operations-2026 |

Use disposable synthetic data only. Start by creating an opening treasury account. As Accountant, enter an expense, then sign out and approve it as Admin. Record actual payment separately. Use the [V6 multi-month official workbook](../prototype-samples/v6-official-register.xlsx) and the compatible [synthetic incoming results workbook](../prototype-samples/v5-incoming-results.xlsx). Test multiple delivery dates in one official sheet to exercise V6 auto-grouping. Review and close an accounting period separately from the receipt register.

See [traceability](../testing/V6_REQUIREMENTS_TRACEABILITY.md) for incomplete functionality and [the test report](../testing/V6_PROTOTYPE_TEST_REPORT.md) for executed checks.

## Output from the packaged Windows test

See the [V6.1 visual verification](../testing/V6_1_VISUAL_VERIFICATION.md) for the current before-and-after screenshots. The links below record the earlier V6 implementation run.

- [Administrator dashboard](../prototype-v6-screenshots/dashboard.png)
- [Treasury](../prototype-v6-screenshots/treasury.png)
- [Operations dashboard](../prototype-v6-screenshots/operations.png)
- [Financial movements](../prototype-v6-screenshots/reports.png)
- [Synthetic movement report in Excel](../prototype-samples/v6-financial-report.xlsx)
- [Synthetic movement report in PDF](../prototype-samples/v6-financial-report.pdf)
- [Synthetic starter treasury dataset](../prototype-samples/v6-finance-demo.json)
