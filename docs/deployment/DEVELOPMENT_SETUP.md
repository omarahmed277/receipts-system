# Windows development setup

The baseline host is Windows 10 Pro 22H2, build 19045, x64. Detected Node 24.11.1, npm 11.6.2, Corepack 0.34.2, Git 2.56.1.windows.1, and Python 3.14.3. A Visual Studio installer was present but `vswhere` found no installed x64 C++ workload. Java, Android SDK/adb, and Docker were absent from PATH and the standard locations checked. The workspace itself was empty and had no Git metadata when initialization began.

## JavaScript and Electron

Use the pinned pnpm 10.32.1 through Corepack. With an ordinary terminal and permission to write Corepack's shim location:

```powershell
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm --filter @receipts/desktop exec install-electron
```

For a workspace-local cache and shim, run from the repository root. The command also works when a global pnpm is absent.

```powershell
$env:COREPACK_HOME = "$PWD/.cache/corepack"
$env:electron_config_cache = "$PWD/.cache/electron"
$env:ELECTRON_BUILDER_CACHE = "$PWD/.cache/electron-builder"
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/.cache/playwright"
New-Item -ItemType Directory -Force .cache/bin | Out-Null
corepack.cmd enable --install-directory "$PWD/.cache/bin" pnpm
$env:Path = "$PWD/.cache/bin;$env:Path"
pnpm.cmd install --frozen-lockfile --store-dir .cache/pnpm-store
pnpm.cmd --filter @receipts/desktop exec install-electron
pnpm.cmd exec playwright install chromium
```

Run `pnpm dev:desktop` or `pnpm dev:mobile` in separate terminals. Use `pnpm build` before `pnpm test:e2e`. Use `pnpm package:desktop` for the Windows x64 NSIS development installer in `apps/desktop/release`. Production signing and distribution require separate release work and owner-managed credentials.

If restricted execution blocks the default Electron cache, use the verified archive from the workspace cache for Electron Builder. On this Windows x64 host:

```powershell
$receiptElectronArchive = Get-ChildItem .cache/electron -Recurse -File -Filter 'electron-v45.6.1-win32-x64.zip' | Select-Object -First 1
pnpm.cmd package:desktop "--config.electronDist=$($receiptElectronArchive.FullName)"
```

The app env examples may be copied to each app's `.env.local` when testing public Supabase configuration. Leave both client values empty for local demonstrations. Only use publishable keys. Keep backend and Google credentials in server-side secret storage.

## Optional system tooling

- **Android.** Install Android Studio 2026.1.4 or newer from the official download, use SDK Manager to install Android API 37 and Android SDK Platform-Tools, and configure Gradle JDK 21 or later using the Android Studio bundled runtime. The generated Capacitor 9 project targets API 37 and its Java source target is 21. Set `ANDROID_HOME` to the SDK directory, add its `platform-tools` directory to PATH and expose the chosen JDK through `JAVA_HOME`. Run `pnpm sync:android`, then `pnpm open:android` or `Push-Location apps/mobile/android`, `./gradlew.bat assembleDebug`, `Pop-Location`. Use an emulator or developer-enabled USB device to verify native behavior. `pnpm add:android` is only for regenerating an absent Android project. [Android Studio](https://developer.android.com/studio) · [Capacitor 9 setup](https://capacitorjs.com/docs/getting-started/environment-setup)
- **Native C++.** If a future SQLite/native package requires compilation, install Visual Studio Build Tools and select **Desktop development with C++**, the x64/x86 MSVC tools and an available Windows SDK. Verify with `vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath` and `cl` from Developer PowerShell. [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/)
- **Docker and local Supabase.** On a Docker-supported Windows installation, enable WSL 2 with `wsl --install` from an elevated terminal, restart if requested, and install Docker Desktop with its WSL 2 backend if its license terms fit the organization. Docker Engine inside an Ubuntu WSL 2 distribution or on a Linux development host is an alternative. Install Ubuntu with `wsl --install -d Ubuntu` if needed, then follow the official Docker Engine apt instructions inside Ubuntu and run the local Supabase CLI there. Verify `docker version` and `docker info`. After Phase 1 approval, use the Supabase CLI local workflow with the checked-in config and synthetic fixtures. [Docker Windows install](https://docs.docker.com/desktop/setup/install/windows-install/) · [Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Supabase local development](https://supabase.com/docs/guides/local-development)

## Phase 0.1 verification paths

Use a patched Node 24 LTS host for release builds. Review the open toolchain advisories and native compatibility in the [environment readiness report](../testing/ENVIRONMENT_READINESS_REPORT.md). Keep unsigned NSIS install/uninstall testing in a dedicated disposable Windows VM or explicitly authorized test account with a known install path and no existing app state.

After Android Studio, Java and SDK 37 are available, confirm `java -version`, `adb devices` and `./gradlew.bat --version` from the Android directory. Run `pnpm sync:android` from the root and `./gradlew.bat assembleDebug` from `apps/mobile/android`. Verify `app/build/outputs/apk/debug/app-debug.apk` before installing it on a dedicated test device or emulator. Test Arabic layout and airplane-mode cold start separately.

After Docker and an approved Supabase CLI are available, run `docker version` and `docker info` first. Use a dedicated workspace copy with the local-only project ID and free loopback ports. Run `supabase start` and `supabase status` in the copy without an existing link or remote credentials. Verify PostgreSQL using the local connection details, issue a token for a synthetic Auth account provisioned locally, and test upload and download within a private synthetic Storage bucket. Confirm anonymous access is denied. Stop the test stack with `supabase stop --project-id receipt-system-local` once checks are complete. Keep test credentials in the disposable environment. [Supabase local development](https://supabase.com/docs/guides/local-development)
