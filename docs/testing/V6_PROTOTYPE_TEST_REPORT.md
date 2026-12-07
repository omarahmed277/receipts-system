# V6 prototype test report

The Windows x64 folder package built successfully. The native acceptance test ran that packaged Electron executable offline against an isolated synthetic V5 ledger. It verified:

- Invalid credentials, successful local login for all three V6 roles, logout and role-dependent visibility.
- Byte-for-byte backup of the old ledger during upgrade.
- Five-column Arabic import into two different delivery months, leading zeros, blank expected amounts and explicit zero.
- Opening two financial accounts, posting a transfer and finding it in the report.
- Creation of Excel and PDF files through the real Electron save IPC. The test supplied the file destinations through the debugger. Manual file dialog interaction and printing were not exercised.

TypeScript and ESLint passed. Vitest passed 31 tests across six files. Coverage includes exact treasury calculations, duplicate protection, role validation, expense approval versus payment, suspense, historical closure snapshots, advance document approval, recurring drafts and local password verification. The full 78-item V6 native acceptance checklist was not executed. Advance posting, attachment persistence, restore, native print preview and both target display resolutions still require dedicated native tests.

After the offline V6 launch and passing native workflow, the generated folder `apps/desktop/release-prototype-v5` was removed. It contained the obsolete unpacked Windows build. The preflight checked the exact resolved path, running processes, reparse points and known user data extensions. No historical ledger, source, workbook, migration or backup was removed.
