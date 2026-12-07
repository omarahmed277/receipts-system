# Architecture decisions

| Decision                                           | Reason                                                                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Electron and Capacitor with client-side React/Vite | Separate Windows and Android distribution using local bundles                                                                |
| Private pnpm source packages                       | Reproducible resolution and portable shared contracts with minimal build plumbing                                            |
| Hash routes                                        | Deep-link navigation works with local packaged assets                                                                        |
| Supabase authority and transactional commands      | Tenant-scoped policy enforcement and atomic financial updates                                                                |
| Narrow Electron bridge                             | Minimize capabilities available to the renderer                                                                              |
| Platform-specific SQLite                           | Different native runtimes, build and key storage requirements                                                                |
| Outbox and integration queues                      | Durable replay across intermittent networks and independent Google failures                                                  |
| Defer unused libraries                             | Add Zustand, TanStack Query, shadcn/ui, Supabase SDK, SQLite and SheetJS when their consumers and compatibility checks exist |

Tailwind styles the initial shells. Capacitor CLI, core and Android use the same major and patch. TypeScript 6 fits the current TypeScript ESLint peer range. See the lockfile for the resolved dependency set. Validate the desktop signing and Android application IDs before release. SheetJS must come from an approved, pinned upstream distribution and be exercised with adversarial spreadsheet fixtures when Excel processing starts.

## Phase 0.1 review

The written greenfield, target platform, Supabase, SQLite and Google integration constraints remain authoritative. The master report is still absent, so the schema and role matrix remain provisional. Neither an architectural conflict with the report nor a report-driven change could be verified. The [environment readiness review](../testing/ENVIRONMENT_READINESS_REPORT.md) records the open build-tool advisories and host Node patch recommendation. Existing pins remain in place pending a compatible, verified remediation.

## Phase 1 decisions

The full master report is now present and reconciled against the explicit written overrides. Use a database singleton plus organization-composite references, privileged audited commands with explicit scope, and one active assignment row per receipt. Capture immutable partial snapshots with internal claim rows. Store exact finite NUMERIC values, expose decimal text to field clients, and defer calculation rules. Phase 1 clients use memory-only Supabase sessions and a fixed loopback service. See the [approved requirements](OWNER_APPROVED_REQUIREMENTS.md) and [database design](../architecture/DATABASE_SCHEMA.md).

## V4.2

Receipt identity uses exact permanent reservation. Period, collection outcome, custody, report revision, cash settlement and batch lifecycle are independent. Exact decimal receipt-level rounding and stable report obligations are authoritative. Stage forward SQL without public execute grants until live security verification. See the [V4.2 amendment](V4_2_REQUIREMENTS_AMENDMENT.md).
