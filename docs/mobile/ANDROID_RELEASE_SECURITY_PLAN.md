# Android release security and recovery plan

Status: design only. The accepted collector, SQLCipher repository, fixture accounts and grant provider remain debug-only. This document does not authorize real data, production authentication, integration, release signing or deployment.

## Key protection and identity

1. Agree a production threat model and supported Android/physical-device matrix. Implement a release-capable native repository with server-issued, device- and assignment-scoped authorization, server-side enforcement, revocation, trusted time and approved offline lifetime. The integration developer owns server components; the Android work must never treat the debug synthetic provider or fixture policy as production authority.
2. Design an Android Keystore authentication-bound wrapping key, explicit device-credential/biometric policy, session expiry and native enforcement. Define safe behavior for screen-lock changes, invalidated hardware keys, reinstall, lost devices and offline queued data; test these with nonproduction credentials on physical devices.
3. Approve key custody, recovery authorization, rotation, revocation, backup encryption, retention, audit and user-facing failure states before use with real data. Never log keys or expose them to the WebView. Do not infer a production policy from the test-only seven-day grant.
4. Verify release artifacts contain no synthetic accounts, debug issuer, bypass or fixture policy; inspect manifests, dependency and license notices, network security, backup rules, signing, logs and WebView exposure. No production release is authorized by this plan.

## Synthetic backup and recovery

The app-private `synthetic-ui.db` plaintext source is a historical recovery copy, not an encrypted backup and not a current substitute for the encrypted database. The existing protected checkpoint may predate later pending events. Keep the source, SQLCipher target, activation marker, key material and prior protected checkpoint unchanged until a verified recovery plan is approved. Do not restore the old source over a newer target or delete a failed migration candidate.

Before any future schema migration, use an isolated synthetic copy and a consistent SQLCipher-aware snapshot that includes committed database/WAL contents; protect keys separately and verify integrity, schema, all scoped rows, staged edits, outbox events, snapshots and claims. Prove restoration on a separate test device/profile without overwriting the live database, including loss/invalidation of the wrapping key. An encrypted file copy that depends on one device's Keystore is not a tested portable backup. Do not remove plaintext recovery material until a tested replacement, authorized retention and key recovery exist.

## Durability and compatibility gates

- Test every supported additive upgrade path and downgrade failure; abort safely on unexpected schema, partial files, stale source, wrong/missing keys and full storage. Exercise failures before/during/after transaction commit, candidate export, file sync, promotion and marker creation. Record the distinction between process kill, OS restart and sudden power loss; file fsync and rename alone do not prove directory durability.
- Verify original rows and financial evidence survive upgrades, account switches and authorization expiry. Test pending outbox operations, duplicate replay, staging, recovery and locked receipts using synthetic fixtures only. Existing Android instrumentation includes a read-only inspection of the real synthetic dataset; do not alter that dataset merely to test failure injection.
- Run on supported physical ARM devices, Android versions and 16 KB-page devices, including install/upgrade, encrypted database and WAL, large-text accessibility, performance, storage pressure and recovery. Emulator x86_64 or ELF alignment is not proof of physical runtime compatibility.
- Keep the separate production integration contract for idempotency, acknowledgement, revision ownership, conflict handling and institution-authorized corrections as a release blocker. No standalone result establishes server receipt or Windows ledger application.
