# System architecture

## Phase 0

Electron owns the native window and serves the local build. Sandboxed rendering, context isolation, denied permissions, navigation and popup restrictions, and a single metadata IPC method bound to the expected top-level frame establish the initial trust boundary. The loopback Vite server is available only with an explicit development flag in an unpackaged build. Capacitor uses the local mobile bundle. Both shells share presentation components and validate optional public configuration at startup.

## Planned boundaries

| Layer                | Responsibility                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Presentation         | Arabic RTL React routes, accessible views and input                                                |
| Application services | Platform use cases coordinating domain rules, repositories, local transactions and synchronization |
| Domain               | Typed receipts, collections, assignments, identities and approved invariants                       |
| Data access          | Scoped repository ports and Supabase implementations                                               |
| Local persistence    | Platform SQLite, device-bound session storage and atomic outbox writes                             |
| Sync                 | Operation submission, replay, revisions and conflict resolution                                    |
| Backend              | Supabase Auth, PostgreSQL transactions and RLS, server-side Edge Functions and integration workers |

Decimal money crosses boundaries as text plus currency. Numeric precision, limits and rounding require business approval. Source exports use workspace resolution and are checked together through strict TypeScript. Supabase holds the authoritative financial record.
