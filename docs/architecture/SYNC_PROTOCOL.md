# Offline persistence and sync proposal

Record changes and stable operation IDs enter the SQLite outbox in one local transaction. On restart, recover stale send leases and replay pending operations. Partition records, cursors and outbox by tenant and authenticated device identity. Keep payload schemas versioned and bound network batches.

The server authorizes against current membership and assignment, deduplicates by tenant and operation ID, compares payload identity on replay, and checks the base revision. Commit the change, next revision, durable result and change feed in one transaction. Return the stored result for the same operation on retry. A changed payload under the same ID is a protocol error. Pull from a server-issued cursor and atomically apply a page and advance its cursor. Provide tombstones and a resnapshot path for expired cursors.

Use persisted exponential backoff with jitter for transient failures and resume after reconnect. A conflict retains the local intent and server revision for explicit resolution. Financial edits require owner-approved resolution behavior. Permission and validation errors enter a review state. They must not loop indefinitely.

Electron can evaluate bundled Node SQLite in the main process to avoid native ABI rebuilds. If encryption at rest requires SQLCipher, evaluate a maintained native driver, Windows prebuild availability, packaging, and crash recovery. Capacitor Community SQLite 8.1.1 declares a peer of Capacitor 8 or newer. Validate Capacitor 9 runtime, SQLCipher, Android API levels and release builds on devices before adoption. Keep platform adapters separate and expose typed operations through a validated bridge. Persistence and sync are design only in Phase 0. [Community SQLite](https://github.com/capacitor-community/sqlite)

Store refresh secrets under Windows DPAPI via Electron safeStorage and Android Keystore-protected storage. Bind offline authorization to scope, device and an expiring server-issued grant. Define permitted offline actions, expiry, clock handling, revocation and sign-out with the owner. Never infer server privileges from local mutable role state.
