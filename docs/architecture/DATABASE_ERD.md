# Phase 1 ERD

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : authenticates
  ORGANIZATIONS ||--o{ PROFILES : owns
  PROFILES ||--o{ EMPLOYEE_CAPABILITIES : receives
  PROFILES o|--o| COLLECTORS : optionally_links
  ORGANIZATIONS ||--o{ COLLECTORS : registers
  PROFILES ||--o{ COLLECTOR_SUPERVISORS : supervises
  COLLECTORS ||--o{ COLLECTOR_SUPERVISORS : belongs_to
  ORGANIZATIONS ||--o{ BATCHES : groups
  BATCHES ||--o{ RECEIPTS : contains
  RECEIPTS ||--o{ RECEIPT_ASSIGNMENTS : assignment_history
  PROFILES ||--o{ RECEIPT_ASSIGNMENTS : reports
  COLLECTORS o|--o{ RECEIPT_ASSIGNMENTS : collects
  RECEIPT_ASSIGNMENTS ||--o| COLLECTION_ENTRIES : authorizes
  BATCHES ||--o{ SUBMISSIONS : receives
  SUBMISSIONS ||--o{ SUBMISSION_ITEMS : snapshots
  COLLECTION_ENTRIES ||--o{ SUBMISSION_ITEMS : versions
  SUBMISSION_ITEMS ||--o| SUBMISSION_CLAIMS : locks
  ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
```

A receipt has at most one current assignment, collection entry and active submission claim. Historical assignments and submission snapshots remain addressable. The same tenant-composite keys constrain the batch and receipt relationships on both sides.

## V4.2 staged relations

```mermaid
erDiagram
  BATCHES ||--o{ BATCH_PERIOD_EVENTS : schedules
  BATCHES ||--o{ REPORT_OBLIGATIONS : owns
  BATCHES ||--o{ BATCH_CLOSURE_EVENTS : records
  RECEIPTS ||--o{ CUSTODY_EVENTS : tracks
  RECEIPT_ASSIGNMENTS ||--o{ COLLECTION_ATTEMPTS : authorizes
  REPORT_OBLIGATIONS ||--o{ REPORT_REVISIONS : versions
  REPORT_REVISIONS ||--|| SUBMISSIONS : references
  SUBMISSION_ITEMS ||--o{ COMMISSION_EVIDENCE : freezes
  COMMISSION_RULES o|--o{ COMMISSION_EVIDENCE : applies
  REPORT_OBLIGATIONS ||--o{ CASH_SETTLEMENTS : receives
  CASH_SETTLEMENTS ||--o{ CASH_REVIEW_EVENTS : reviews
  REPORT_REVISIONS ||--o{ FINANCIAL_REVIEWS : reviews
  FINANCIAL_REVIEWS ||--o| REPORT_APPROVALS : validates
```
