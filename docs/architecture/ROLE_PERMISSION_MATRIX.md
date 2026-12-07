# Phase 1 role and permission matrix

Role is a server-managed profile value bound to the authenticated subject. A disabled or missing profile grants nothing. Auth metadata and client state carry no authority.

| Role                 | Implemented                                                                                                                                                                                    | Disabled or pending                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ADMIN                | Organization reads, progress and financial review, assignment/revocation, authorized collector discovery, account access changes and employee capability grants, private original/report read. | Client credential provisioning, official corrections, final financial approval, backup management, private uploads and audit browsing. |
| EMPLOYEE             | Own identity. Admin may grant `progress.read` and/or `assignment.manage` individually.                                                                                                         | Other organization capabilities, role administration, finance approval and backup access.                                              |
| ACCOUNTANT           | Read official finance records, drafts for review, submission metadata and snapshots.                                                                                                           | Assignment administration, financial writes, final approval, workbook and backup downloads.                                            |
| SUPERVISOR           | Assigned batch and minimal receipt views, explicitly scoped collector directory, delegation and draft entry when actual collector is authorized.                                               | Other supervisors' work, original workbooks, full exports, submission and approval RPCs.                                               |
| COLLECTOR            | Own assigned operational rows and draft updates, including supervisor delegated work where an active link still applies.                                                                       | Other collectors, organization financial datasets, official edits, original workbooks and exports.                                     |
| Anonymous / disabled | No protected access.                                                                                                                                                                           | All organization and field actions.                                                                                                    |

Desktop UX accepts ADMIN, EMPLOYEE and ACCOUNTANT. Android UX accepts SUPERVISOR and COLLECTOR with assigned-work capability. These route checks supplement RLS and RPC checks. Existing Supabase Auth users and initial profiles must be provisioned through a trusted administrator-operated process. There is no public signup or client Admin API.

## V4.2 staged permissions

EMPLOYEE receives cash or physical receipts only with separately assigned `cash_settlement.receive` or `physical_receipt.receive`. The Phase 1 capability grant RPC cannot issue these grants. ACCOUNTANT reviews cash and the report. ADMIN or ACCOUNTANT records attributed commission overrides. Only ADMIN can approve or reopen a report under the required safeguards. The staged routines are private. Correction resubmission is staged for the original reporting user with current assignment scope. Public capability administration remains pending.

## V6 offline prototype

| Access                                       | Institution Admin | Accountant | Operations Officer     |
| -------------------------------------------- | ----------------- | ---------- | ---------------------- |
| Official Excel import                        | Yes               | View       | Yes                    |
| Receipt cash and physical receiving          | Yes               | Cash       | Yes                    |
| Receipt financial notes                      | View              | Yes        | Unspecified value only |
| Treasury, movements and draft records        | Yes               | Yes        | Restricted             |
| Account creation, disable and local reset    | Yes               | Restricted | Restricted             |
| Final expense and unspecified-value approval | Yes               | Restricted | Restricted             |
| Accounting period review                     | Restricted        | Yes        | Restricted             |
| Accounting close                             | Yes               | Restricted | Restricted             |
| Reopening with reason                        | Yes               | Yes        | Restricted             |

The matrix below describes the preserved Supabase-era architecture. The V6 mode runs against the local prototype ledger.
