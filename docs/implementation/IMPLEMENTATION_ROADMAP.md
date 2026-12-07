# Implementation roadmap

The active prototype revision follows the [V5 institution requirements](../decisions/V5_INSTITUTION_REQUIREMENTS.md) and the [receipt update architecture](../architecture/V5_RECEIPT_UPDATES.md). The phase table below is historical planning. Replan production desktop assignment, submission, and approval scope against V5 only after the owner approves the prototype.

| Phase | Scope and exit evidence                                                                                                                                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Workspace, local native-target shells, architecture proposals, contracts and recorded checks                                                                     |
| 1     | Confirm master report and business rules, approve schema and permission matrix, add local synthetic migrations and auth flows, verify tenant isolation and roles |
| 2     | Organization desktop receipt, assignment, submissions and approval workflows with approved transitions                                                           |
| 3     | Collector and supervisor mobile workflows with verified device UX                                                                                                |
| 4     | Approved reconciliation and Excel import/export with golden fixtures and exact money assertions                                                                  |
| 5     | SQLite adapters, local outbox and sync, restart/replay, conflict and permissions testing                                                                         |
| 6     | Durable Sheets and Drive integrations and encrypted backup creation                                                                                              |
| 7     | Cross-platform acceptance, tested restoration, signed packages and controlled release                                                                            |

Review contract changes at shared boundaries. Phase 1 starts only with explicit owner approval and the master report. Approve the schema and role matrix before applying business migrations.

## Phase 0.1 readiness review

Phase 0.1 rechecks existing builds, traces the approved overrides, records provisional decisions and prepares the migration and authorization plan. The [Phase 1 execution plan](PHASE_1_EXECUTION_PLAN.md) requires the master report, owner approval of in-scope schema and roles, and a verified disposable local Supabase environment before business implementation.
