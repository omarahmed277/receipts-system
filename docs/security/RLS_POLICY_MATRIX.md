# RLS and grant matrix

| Relations                                                            | SELECT                                                                        | INSERT / UPDATE / DELETE                                           |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| organizations, profiles                                              | Own enabled membership and own enabled profile                                | No direct application grants                                       |
| batches, receipts, collection entries, submissions, submission items | Progress or finance read capability for own organization                      | No direct application grants                                       |
| receipt assignments                                                  | Progress or assignment manage capability for own organization                 | No direct application grants                                       |
| collectors, collector_supervisors, employee_capabilities             | No direct grant. Scoped field RPC projections only                            | Trusted provisioner plus defined admin RPC for employee capability |
| private audit and claims                                             | Private schema; none for application roles                                    | Internal routines only. Audit history immutable.                   |
| storage.objects                                                      | Enabled ADMIN, own organization folder, original/report/approved buckets only | No policies added for uploads, updates or deletion                 |
| backup bucket                                                        | No application read policy                                                    | Trusted backup worker policy deferred                              |

All newly exposed tables have RLS and explicit revocation of default grants. Read predicates resolve live profile state, while field access uses minimal projections. Existing Storage RLS is tested through the separate live service suite when available. As policies combine permissively, check deployed Storage policies for pre-existing broad grants before considering deployment. Bucket configuration is private; client keys are publishable only. Signed URL generation relies on Storage's object read authorization and still requires live service tests.
