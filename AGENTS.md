# Repository instructions

- The [V5 institution requirements](docs/decisions/V5_INSTITUTION_REQUIREMENTS.md) govern the offline Windows prototype. Production integration and Android are paused at the owner approval gate. Keep legacy ledgers, report history and migrations available.

- Phase 2 is authorized for isolated local development under V4.2. Do not expose Phase 2 operations before live Phase 1 verification. Stop at the Phase 2 approval gate before beginning Phase 3.
- Use the master report and honor owner overrides recorded in `docs/decisions/OWNER_APPROVED_REQUIREMENTS.md`. Record unresolved rules in `docs/decisions/REQUIREMENTS_GAPS.md` and owner choices in `docs/decisions/BUSINESS_DECISIONS_REQUIRED.md`.
- Keep platform code in its app and portable interfaces in shared packages. Keep credentials, privileged authorization, and external jobs on the backend.
- Keep financial values precise and document owner-approved rounding and reconciliation rules before implementation.
- Use synthetic fixtures. Run the appropriate checks and record actual outcomes. Use the pinned pnpm release and frozen lockfile.
- Ask for explicit authorization before remote project changes, system software installation, production deployment, or Git commit or push.
