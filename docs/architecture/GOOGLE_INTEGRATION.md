# Google integration proposal

Commit an integration job alongside the authoritative database mutation, then process it asynchronously on a server-side worker. Give each destination and source revision a deterministic job key. Use leased claims, attempt counters, jittered retry schedules, quota-aware backoff and an operator review state for permanent failures. Monitor job age and reconciliation lag separately from core workflows.

Publish one-way to Google Sheets from approved reporting views. Anchor each row to a stable source record identifier and serialize writes per destination to prevent duplicate rows and stale overwrites. Reconcile ambiguous responses by checking the destination key. Sanitize formula-like text and select explicit value modes.

Archive finalized documents in Google Drive using deterministic metadata keys and checksum verification. Reconcile timeouts before creating another file. Backups run in a controlled server environment, are encrypted and authenticated before upload, and use independently managed encryption keys and versioned manifests. Record checksums, retention and restoration evidence. Verify restoration to an isolated environment and agree RPO/RTO with the owner.

Use separate least-privilege Google credentials for the defined destination scopes. Encrypt refresh credentials at rest, restrict worker access, and log rotation and revocation without tokens. Define Drive ownership, sharing policy, organizational consent and account model before integration.
