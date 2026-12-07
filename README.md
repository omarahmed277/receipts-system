# Receipt Management System

## Windows prototype for owner testing

Launch `apps/desktop/release-prototype-v6.1/win-unpacked/ReceiptPrototype.exe` or run `pnpm.cmd dev:desktop:preview` from the repository root. The offline V6.1 build redesigns the partial V6 prototype. The [owner testing guide](docs/deployment/V6_OWNER_TESTING_GUIDE.md) includes login instructions, synthetic workbooks and the implemented workflows. Production integration and Android development remain at the owner approval gate.

## Historical foundation

Phase 0 provides Arabic RTL application shells for the organization on Windows and collectors on Android. Both use labeled synthetic dashboard data. The Windows application loads a local bundle in Electron. Capacitor embeds the mobile bundle on Android.

```powershell
pnpm install --frozen-lockfile
pnpm dev:desktop
pnpm dev:mobile
```

Run each development process in its own terminal. Mobile development runs a loopback preview of the native application's frontend. See [development setup](docs/deployment/DEVELOPMENT_SETUP.md) for the Corepack fallback and Android prerequisites.

| Task                          | Command                                            |
| ----------------------------- | -------------------------------------------------- |
| Compile both apps             | `pnpm build`                                       |
| Package Windows x64 installer | `pnpm package:desktop`                             |
| Build and copy Android assets | `pnpm sync:android`                                |
| Open native Android project   | `pnpm open:android`                                |
| Static checks                 | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` |
| Baseline tests                | `pnpm test`, `pnpm build`, `pnpm test:e2e`         |

See [project status](PROJECT_STATUS.md), [architecture](docs/architecture/SYSTEM_ARCHITECTURE.md), and [baseline verification](docs/testing/BASELINE_TEST_REPORT.md).

## Phase 0.1 readiness

The verified foundation and remaining approval gates are in [project status](PROJECT_STATUS.md). The [requirements matrix](docs/testing/REQUIREMENTS_TRACEABILITY_MATRIX.md) traces the owner-approved scope and the later reconciled master-report coverage. See [environment readiness](docs/testing/ENVIRONMENT_READINESS_REPORT.md) for dependency advisories and local toolchain checks. The [Phase 1 plan](docs/implementation/PHASE_1_EXECUTION_PLAN.md) covers the proposed local schema and security work.

## Phase 1 foundation

Both apps use a protected Arabic sign-in screen and require a checked local Supabase configuration to access protected views. See [local Supabase setup](docs/deployment/LOCAL_SUPABASE_SETUP.md). Sessions are held in memory and a restart requires sign-in. The [implementation report](docs/implementation/PHASE_1_IMPLEMENTATION_REPORT.md) describes SQL, tests, and the remaining approval gates. `pnpm test` includes embedded PostgreSQL. `pnpm test:supabase` requires a verified disposable stack.
