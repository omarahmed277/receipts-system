# Receipt Management System

## Windows prototype for owner testing

Launch `apps/desktop/release-prototype-v6.1/win-unpacked/ReceiptPrototype.exe` or run `pnpm.cmd dev:desktop:preview` from the repository root. The offline V6.1 build redesigns the partial V6 prototype. The [owner testing guide](docs/deployment/V6_OWNER_TESTING_GUIDE.md) includes login instructions, synthetic workbooks and the implemented workflows. Production integration remains at the owner approval gate.

## Android collector: synthetic local development

Continue in the existing `apps/mobile` Capacitor Android project. The collector repository, SQLCipher integration, synthetic accounts and device-credential fixture are **debug-only**. The accepted prototype is for synthetic data; the release build is not a production-ready offline collector. Supabase synchronization and Windows integration are assigned separately and are not enabled by these steps. Preserve existing app data, pending events, staged edits and recovery copies; do not wipe an emulator to run tests.

Prerequisites: Node.js `>=24.11.1 <25`, Corepack with pinned pnpm `10.32.1`, Android Studio, Android SDK platform 37 and Platform Tools, and a compatible Gradle JDK (the existing setup used Android Studio's bundled JBR). The existing Gradle wrapper pins Gradle 9.8.2; minimum supported Android API is 26. Configure `ANDROID_HOME` or the Android project’s local SDK settings on your own machine; do not commit local SDK paths, credentials or signing material.

From the repository root in PowerShell:

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
corepack pnpm sync:android
Set-Location apps/mobile/android
.\gradlew.bat :app:assembleDebug :app:assembleDebugAndroidTest
adb devices -l
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
```

`install -r` updates the installed package without requesting data clearance. Use an authorized emulator or test device with synthetic data and a screen lock. Android instrumentation may restart the app and require device-credential confirmation again. For an isolated targeted run:

```powershell
adb shell am instrument -w -e class 'org.receipts.collector.SyntheticDraftCorrectionTest,org.receipts.collector.SyntheticRemittanceDraftTest,org.receipts.collector.SyntheticRemittanceEligibilityTest,org.receipts.collector.SyntheticStagingTest' org.receipts.collector.test/androidx.test.runner.AndroidJUnitRunner
```

The integration and crash-test classes have special setup or deliberate process-kill steps; read the [acceptance report](docs/testing/ANDROID_ACCEPTANCE_TEST_REPORT.md) before running them. The [developer handoff](docs/mobile/ANDROID_DEVELOPER_HANDOFF.md) documents the local repository and outbox contracts; the [release security plan](docs/mobile/ANDROID_RELEASE_SECURITY_PLAN.md) records key protection, recovery and production blockers. A local intent means “saved on device, awaiting sending,” not institution delivery.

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
