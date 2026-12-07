# Phase 1 security test report

## Executed SQL checks

`pnpm test` runs the embedded PostgreSQL harness in memory with minimal Auth and Storage schemas. The migrations ran on a clean instance, the synthetic seed was applied twice, and authorization assertions used `SET LOCAL ROLE authenticated` or `anon` with synthetic subjects. The harness makes no database connection and does not authenticate a Supabase JWT.

| Area                               | Evidence                                                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization and receipt integrity | Singleton organization and mismatched ownership rejected. Leading zeros, duplicate official numbers, null and precise decimal values preserved.                                                               |
| SQL role boundaries                | Anonymous and disabled subjects refused. Collector direct receipt reads are filtered, employee capabilities apply, and Accountant cannot revoke work.                                                         |
| Field access                       | Revoked and unassigned rows hidden. Other supervisor collectors denied. Out-of-scope delegation and disabled assignment recipient rejected.                                                                   |
| Mutations and audit                | Forged actor argument does not resolve to a function. Role elevation, official edits and audit access/changes denied. Authorized delegation and entry actor attribution recorded.                             |
| Account administration             | Employee cannot provision a profile, nonexistent Auth identity rejected, ADMIN can create a disabled profile and enable it separately.                                                                        |
| Drafts and submissions             | Separate receipt claims and immutable snapshots, stale write rejection, duplicate operation/claim rejection, incomplete snapshot rejection and historical snapshots preserved under a trusted return fixture. |
| Private storage SQL boundary       | Collector cannot list or insert sample metadata. Own-organization ADMIN can list an original only. Actual download and signed URLs require the live service.                                                  |

## Service cases pending

The dedicated `pnpm test:supabase` suite requires the verified local Docker stack and CLI. It includes Auth-issued sessions, REST and RPC denials, unauthorized storage listing/download/upload/URL signing and an authorized document read. These service checks were not executed; the local-stack guard stopped the attempt before it could contact a service. Real concurrency under separate connections and clean Supabase migration execution are also pending.
