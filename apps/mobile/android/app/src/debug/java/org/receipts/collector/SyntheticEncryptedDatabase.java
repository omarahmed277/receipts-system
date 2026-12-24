package org.receipts.collector;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import net.zetetic.database.sqlcipher.SQLiteOpenHelper;
import java.util.ArrayList;
import java.util.List;

/** Internal storage foundation. No WebView or unauthenticated access is exposed. */
final class SyntheticEncryptedDatabase extends SQLiteOpenHelper {
    private final boolean allowCreate;
    SyntheticEncryptedDatabase(Context context, String databaseName, byte[] key) {
        this(context, databaseName, key, false);
    }
    SyntheticEncryptedDatabase(Context context, String databaseName, byte[] key, boolean allowCreate) {
        super(context, databaseName, key, null, 5, 0, (database, exception) -> { throw new IllegalStateException("Encrypted database cannot be opened", exception); }, null, false);
        this.allowCreate = allowCreate;
    }

    @Override public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        if (!allowCreate) throw new IllegalStateException("Unexpected missing encrypted database");
        db.execSQL("CREATE TABLE assignments (scope TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scope,id))");
        db.execSQL("CREATE TABLE receipts (scope TEXT NOT NULL, id TEXT NOT NULL, assignment_id TEXT NOT NULL, original TEXT NOT NULL, draft TEXT, revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(scope,id), FOREIGN KEY(scope,assignment_id) REFERENCES assignments(scope,id))");
        db.execSQL("CREATE TABLE outbox (scope TEXT NOT NULL, operation_id TEXT NOT NULL, receipt_id TEXT NOT NULL, base_revision INTEGER NOT NULL, payload TEXT NOT NULL, schema_version INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','IN_FLIGHT','REVIEW','ACKNOWLEDGED')), PRIMARY KEY(scope,operation_id), FOREIGN KEY(scope,receipt_id) REFERENCES receipts(scope,id))");
        db.execSQL("CREATE TABLE remittance_drafts (scope TEXT NOT NULL, id TEXT NOT NULL, assignment_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scope,id), FOREIGN KEY(scope,assignment_id) REFERENCES assignments(scope,id))");
        createMetadata(db);
        createRecoverableEdits(db);
        createRemittanceTables(db);
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (newVersion != 5) throw new IllegalStateException("No approved migration for collector database");
        if (oldVersion == 1) { createMetadata(db); oldVersion = 2; }
        if (oldVersion == 2) {
            db.execSQL("ALTER TABLE outbox ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1");
            db.execSQL("ALTER TABLE outbox ADD COLUMN state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','IN_FLIGHT','REVIEW','ACKNOWLEDGED'))");
            oldVersion = 3;
        }
        if (oldVersion == 3) { createRecoverableEdits(db); oldVersion = 4; }
        if (oldVersion == 4) { createRemittanceTables(db); return; }
        throw new IllegalStateException("No approved migration for collector database");
    }

    private void createRemittanceTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE local_remittances (scope TEXT NOT NULL, id TEXT NOT NULL, assignment_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('DRAFT','PENDING_SEND')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0, operation_id TEXT, snapshot TEXT, PRIMARY KEY(scope,id), UNIQUE(scope,operation_id), FOREIGN KEY(scope,assignment_id) REFERENCES assignments(scope,id))");
        db.execSQL("CREATE TABLE local_remittance_items (scope TEXT NOT NULL, remittance_id TEXT NOT NULL, receipt_id TEXT NOT NULL, receipt_revision INTEGER NOT NULL, PRIMARY KEY(scope,remittance_id,receipt_id), FOREIGN KEY(scope,remittance_id) REFERENCES local_remittances(scope,id), FOREIGN KEY(scope,receipt_id) REFERENCES receipts(scope,id))");
        db.execSQL("CREATE TABLE local_receipt_claims (scope TEXT NOT NULL, receipt_id TEXT NOT NULL, remittance_id TEXT NOT NULL, PRIMARY KEY(scope,receipt_id), FOREIGN KEY(scope,receipt_id) REFERENCES receipts(scope,id), FOREIGN KEY(scope,remittance_id) REFERENCES local_remittances(scope,id))");
        db.execSQL("CREATE TABLE local_remittance_outbox (scope TEXT NOT NULL, operation_id TEXT NOT NULL, remittance_id TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL CHECK(state='PENDING'), PRIMARY KEY(scope,operation_id), UNIQUE(scope,remittance_id), FOREIGN KEY(scope,remittance_id) REFERENCES local_remittances(scope,id))");
    }

    /** Save a revision-checked selection only; this never creates claims or a submission. */
    void saveLocalRemittanceDraft(String scope, String assignment, String id, long revision,
                                  String now, List<String> receiptIds, boolean approvedManualReporting) throws Exception {
        require(scope, assignment, id, now);
        if (revision < 0 || receiptIds == null || receiptIds.size() > 10000 || new java.util.HashSet<>(receiptIds).size() != receiptIds.size()) throw new IllegalArgumentException("Invalid selection");
        SQLiteDatabase sql = getWritableDatabase(); sql.beginTransaction();
        try {
            boolean existing;
            try (Cursor c = sql.rawQuery("SELECT assignment_id,status,revision FROM local_remittances WHERE scope=? AND id=?", new String[]{scope,id})) {
                existing = c.moveToFirst();
                if (existing && (!assignment.equals(c.getString(0)) || !"DRAFT".equals(c.getString(1)) || revision != c.getLong(2))) throw new IllegalStateException("Stale or locked remittance");
                if (!existing && revision != 0) throw new IllegalStateException("Missing remittance");
            }
            java.util.Map<String, Long> revisions = new java.util.LinkedHashMap<>();
            for (String receiptId : receiptIds) {
                try (Cursor c = sql.rawQuery("SELECT r.original,r.draft,r.revision,EXISTS(SELECT 1 FROM local_receipt_claims x WHERE x.scope=r.scope AND x.receipt_id=r.id),EXISTS(SELECT 1 FROM recoverable_edits e WHERE e.scope=r.scope AND e.receipt_id=r.id) FROM receipts r WHERE r.scope=? AND r.assignment_id=? AND r.id=?", new String[]{scope,assignment,receiptId})) {
                    if (!c.moveToFirst() || c.isNull(1) || !SyntheticRemittanceEligibility.eligible(new org.json.JSONObject(c.getString(0)), new org.json.JSONObject(c.getString(1)), approvedManualReporting, c.getInt(3) != 0, c.getInt(4) != 0)) throw new SecurityException("Receipt unavailable or ineligible");
                    revisions.put(receiptId,c.getLong(2));
                }
            }
            ContentValues values = new ContentValues(); values.put("updated_at",now); values.put("revision",revision + 1);
            if (existing) {
                if (sql.update("local_remittances", values, "scope=? AND id=? AND status='DRAFT' AND revision=?", new String[]{scope,id,Long.toString(revision)}) != 1) throw new IllegalStateException("Stale remittance");
                sql.delete("local_remittance_items", "scope=? AND remittance_id=?", new String[]{scope,id});
            } else {
                values.put("scope",scope); values.put("id",id); values.put("assignment_id",assignment); values.put("status","DRAFT"); values.put("created_at",now);
                sql.insertOrThrow("local_remittances", null, values);
            }
            for (java.util.Map.Entry<String,Long> entry : revisions.entrySet()) {
                ContentValues item = new ContentValues(); item.put("scope",scope); item.put("remittance_id",id); item.put("receipt_id",entry.getKey()); item.put("receipt_revision",entry.getValue()); sql.insertOrThrow("local_remittance_items",null,item);
            }
            sql.setTransactionSuccessful();
        } finally { sql.endTransaction(); }
    }

    private void createMetadata(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE local_metadata (scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(scope,key))");
    }

    private void createRecoverableEdits(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE recoverable_edits (scope TEXT NOT NULL, receipt_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scope,receipt_id), FOREIGN KEY(scope,receipt_id) REFERENCES receipts(scope,id))");
    }

    void stageEdit(String scope, String receiptId, String payload) {
        require(scope, receiptId, payload);
        ContentValues values = new ContentValues(); values.put("scope", scope); values.put("receipt_id", receiptId); values.put("payload", payload);
        SQLiteDatabase sql = getWritableDatabase(); sql.beginTransaction();
        try {
            requireUnlockedReceipt(sql, scope, receiptId);
            if (sql.update("recoverable_edits", values, "scope=? AND receipt_id=?", new String[]{scope, receiptId}) == 0) sql.insertOrThrow("recoverable_edits", null, values);
            sql.setTransactionSuccessful();
        } finally { sql.endTransaction(); }
    }

    String readStaged(String scope, String receiptId) {
        try (Cursor c = getReadableDatabase().query("recoverable_edits", new String[]{"payload"}, "scope=? AND receipt_id=?", new String[]{scope, receiptId}, null, null, null)) {
            return c.moveToFirst() ? c.getString(0) : null;
        }
    }

    void addAssignment(String scope, String id, String payload) {
        require(scope, id, payload);
        ContentValues values = new ContentValues();
        values.put("scope", scope); values.put("id", id); values.put("payload", payload);
        getWritableDatabase().insertOrThrow("assignments", null, values);
    }

    void addReceipt(String scope, String id, String assignmentId, String original) {
        require(scope, id, assignmentId, original);
        ContentValues values = new ContentValues();
        values.put("scope", scope); values.put("id", id); values.put("assignment_id", assignmentId); values.put("original", original);
        getWritableDatabase().insertOrThrow("receipts", null, values);
    }

    /** Atomically retain draft and its stable operation, or retain neither. */
    void saveDraft(String scope, String receiptId, long baseRevision, String draft, String operationId) {
        require(scope, receiptId, draft, operationId);
        if (baseRevision < 0) throw new IllegalArgumentException("Invalid revision");
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            requireUnlockedReceipt(db, scope, receiptId);
            try (Cursor replay=db.rawQuery("SELECT o.receipt_id,o.base_revision,o.payload,r.revision FROM outbox o JOIN receipts r ON r.scope=o.scope AND r.id=o.receipt_id WHERE o.scope=? AND o.operation_id=?",new String[]{scope,operationId})) {
                if (replay.moveToFirst()) {
                    if (!receiptId.equals(replay.getString(0)) || baseRevision!=replay.getLong(1) || !draft.equals(replay.getString(2)) || replay.getLong(3)!=baseRevision+1) throw new IllegalStateException("Conflicting replay");
                    db.setTransactionSuccessful(); return;
                }
            }
            try (Cursor c = db.rawQuery("SELECT 1 FROM local_remittance_outbox WHERE scope=? AND operation_id=?",new String[]{scope,operationId})) { if (c.moveToFirst()) throw new IllegalStateException("Duplicate operation"); }
            String previous;
            try (Cursor c = db.rawQuery("SELECT draft FROM receipts WHERE scope=? AND id=? AND revision=?",new String[]{scope,receiptId,Long.toString(baseRevision)})) {
                if (!c.moveToFirst()) throw new IllegalStateException("Receipt missing or stale revision"); previous=c.isNull(0)?null:c.getString(0);
            }
            ContentValues update = new ContentValues();
            update.put("draft", draft); update.put("revision", baseRevision + 1);
            int changed = db.update("receipts", update, "scope=? AND id=? AND revision=?", new String[]{scope, receiptId, Long.toString(baseRevision)});
            if (changed != 1) throw new IllegalStateException("Receipt missing or stale revision");
            ContentValues event = new ContentValues();
            event.put("scope", scope); event.put("operation_id", operationId); event.put("receipt_id", receiptId);
            event.put("base_revision", baseRevision); event.put("payload", draft);
            db.insertOrThrow("outbox", null, event);
            try {
                org.json.JSONObject audit=new org.json.JSONObject(); audit.put("receiptId",receiptId); audit.put("actorScope",scope); audit.put("operationId",operationId); audit.put("beforeRevision",baseRevision); audit.put("afterRevision",baseRevision+1); audit.put("before",previous == null ? org.json.JSONObject.NULL : previous); audit.put("after",draft); audit.put("at",java.time.Instant.now().toString());
                ContentValues metadata=new ContentValues(); metadata.put("scope",scope); metadata.put("key","receipt-revision:"+operationId); metadata.put("value",audit.toString()); db.insertOrThrow("local_metadata",null,metadata);
            } catch (org.json.JSONException invalid) { throw new IllegalStateException("Unable to record revision",invalid); }
            db.delete("recoverable_edits", "scope=? AND receipt_id=? AND payload=?", new String[]{scope, receiptId, draft});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    private void requireUnlockedReceipt(SQLiteDatabase sql, String scope, String receiptId) {
        try (Cursor c = sql.rawQuery("SELECT 1 FROM local_receipt_claims WHERE scope=? AND receipt_id=?", new String[]{scope,receiptId})) {
            if (c.moveToFirst()) throw new IllegalStateException("Receipt locked in remittance");
        }
    }

    /** Correct a reported collection data-entry error, never a refund or reversal. */
    void correctCollectedEntryError(String scope, String assignment, String receiptId, long revision,
                                    String target, String date, String statusReason, String correctionReason,
                                    String declaration, String operationId, String now) throws Exception {
        require(scope,assignment,receiptId,target,date,statusReason,correctionReason,declaration,operationId,now);
        if (!"ENTRY_ERROR_NO_MONEY_RECEIVED".equals(declaration) || !("CANCELLED".equals(target) || "RETURNED".equals(target)) || revision < 0 || correctionReason.trim().isEmpty() || statusReason.trim().isEmpty()) throw new IllegalArgumentException("Invalid correction");
        java.time.LocalDate.parse(date);
        SQLiteDatabase sql=getWritableDatabase(); sql.beginTransaction();
        try {
            requireUnlockedReceipt(sql,scope,receiptId);
            try (Cursor staged=sql.rawQuery("SELECT 1 FROM recoverable_edits WHERE scope=? AND receipt_id=?",new String[]{scope,receiptId})) { if (staged.moveToFirst()) throw new IllegalStateException("Staged edits require review"); }
            JSONObjectPair pair;
            try (Cursor c=sql.rawQuery("SELECT draft,revision FROM receipts WHERE scope=? AND assignment_id=? AND id=?",new String[]{scope,assignment,receiptId})) {
                if (!c.moveToFirst() || c.isNull(0) || c.getLong(1)!=revision) throw new IllegalStateException("Stale receipt");
                org.json.JSONObject before=new org.json.JSONObject(c.getString(0));
                if (!"COLLECTED".equals(before.optString("status"))) throw new IllegalStateException("Correction not applicable");
                org.json.JSONObject after=new org.json.JSONObject(before.toString()); after.put("status",target); after.put("amount",""); after.put("commission",""); after.put("date",date); after.put("reason",statusReason);
                pair=new JSONObjectPair(before,after);
            }
            try (Cursor c=sql.rawQuery("SELECT 1 FROM local_remittance_outbox WHERE scope=? AND operation_id=?",new String[]{scope,operationId})) { if(c.moveToFirst()) throw new IllegalStateException("Duplicate operation"); }
            ContentValues update=new ContentValues(); update.put("draft",pair.after.toString()); update.put("revision",revision+1);
            if(sql.update("receipts",update,"scope=? AND assignment_id=? AND id=? AND revision=?",new String[]{scope,assignment,receiptId,Long.toString(revision)})!=1) throw new IllegalStateException("Stale receipt");
            ContentValues event=new ContentValues(); event.put("scope",scope); event.put("operation_id",operationId); event.put("receipt_id",receiptId); event.put("base_revision",revision); event.put("payload",pair.after.toString()); sql.insertOrThrow("outbox",null,event);
            org.json.JSONObject audit=new org.json.JSONObject(); audit.put("receiptId",receiptId); audit.put("assignmentId",assignment); audit.put("actorScope",scope); audit.put("operationId",operationId); audit.put("beforeRevision",revision); audit.put("afterRevision",revision+1); audit.put("before",pair.before); audit.put("after",pair.after); audit.put("correctionReason",correctionReason); audit.put("declaration",declaration); audit.put("at",now);
            ContentValues metadata=new ContentValues(); metadata.put("scope",scope); metadata.put("key","correction:"+operationId); metadata.put("value",audit.toString()); sql.insertOrThrow("local_metadata",null,metadata);
            sql.setTransactionSuccessful();
        } finally { sql.endTransaction(); }
    }

    private static final class JSONObjectPair {
        final org.json.JSONObject before,after;
        JSONObjectPair(org.json.JSONObject before,org.json.JSONObject after) { this.before=before; this.after=after; }
    }

    /** Creates an immutable local intent, outbox entry and receipt claims in one transaction. */
    void submitLocalRemittance(String scope, String assignment, String id, long revision,
                               String operationId, String now, boolean manualPolicy, org.json.JSONObject totals) throws Exception {
        require(scope, assignment, id, operationId, now);
        SQLiteDatabase sql = getWritableDatabase(); sql.beginTransaction();
        try {
            String createdAt;
            try (Cursor c = sql.rawQuery("SELECT assignment_id,status,revision,operation_id,created_at FROM local_remittances WHERE scope=? AND id=?",new String[]{scope,id})) {
                if (!c.moveToFirst() || !assignment.equals(c.getString(0))) throw new SecurityException("Remittance unavailable");
                if ("PENDING_SEND".equals(c.getString(1)) && operationId.equals(c.getString(3))) {
                    try (Cursor replay = sql.rawQuery("SELECT snapshot FROM local_remittances WHERE scope=? AND id=?",new String[]{scope,id})) {
                        if (!replay.moveToFirst() || totals == null) throw new IllegalStateException("Conflicting replay");
                        org.json.JSONObject prior = new org.json.JSONObject(replay.getString(0)).getJSONObject("provisionalTotals");
                        if (totals.length() != 3) throw new IllegalStateException("Conflicting replay");
                        for (String k : new String[]{"gross","reportedCommission","provisionalNet"}) if (!prior.getString(k).equals(totals.optString(k))) throw new IllegalStateException("Conflicting replay");
                    }
                    sql.setTransactionSuccessful(); return;
                }
                if (!"DRAFT".equals(c.getString(1)) || c.getLong(2) != revision) throw new IllegalStateException("Stale or submitted draft");
                createdAt = c.getString(4);
            }
            try (Cursor c = sql.rawQuery("SELECT 1 FROM outbox WHERE scope=? AND operation_id=?",new String[]{scope,operationId})) { if (c.moveToFirst()) throw new IllegalStateException("Duplicate operation"); }
            org.json.JSONArray items = new org.json.JSONArray();
            try (Cursor c = sql.rawQuery("SELECT r.id,r.original,r.draft,r.revision,i.receipt_revision,EXISTS(SELECT 1 FROM local_receipt_claims x WHERE x.scope=r.scope AND x.receipt_id=r.id),EXISTS(SELECT 1 FROM recoverable_edits e WHERE e.scope=r.scope AND e.receipt_id=r.id) FROM local_remittance_items i JOIN receipts r ON r.scope=i.scope AND r.id=i.receipt_id WHERE i.scope=? AND i.remittance_id=? AND r.assignment_id=? ORDER BY r.id",new String[]{scope,id,assignment})) {
                while (c.moveToNext()) {
                    if (c.isNull(2) || c.getLong(3) != c.getLong(4) || !SyntheticRemittanceEligibility.eligible(new org.json.JSONObject(c.getString(1)),new org.json.JSONObject(c.getString(2)),manualPolicy,c.getInt(5)!=0,c.getInt(6)!=0)) throw new IllegalStateException("Receipt changed or ineligible");
                    org.json.JSONObject item = new org.json.JSONObject(); item.put("receiptId",c.getString(0)); item.put("original",new org.json.JSONObject(c.getString(1))); item.put("draft",new org.json.JSONObject(c.getString(2))); item.put("revision",c.getLong(3)); items.put(item);
                }
            }
            if (items.length() == 0) throw new IllegalStateException("Empty remittance");
            try (Cursor c = sql.rawQuery("SELECT count(*) FROM local_remittance_items WHERE scope=? AND remittance_id=?",new String[]{scope,id})) { c.moveToFirst(); if (c.getInt(0) != items.length()) throw new SecurityException("Invalid remittance scope"); }
            validateProvisionalTotals(items,totals);
            org.json.JSONObject snapshot = new org.json.JSONObject(); snapshot.put("id",id); snapshot.put("assignmentId",assignment); snapshot.put("collectorScope",scope); snapshot.put("operationId",operationId); snapshot.put("createdAt",createdAt); snapshot.put("submittedIntentAt",now); snapshot.put("receiptCount",items.length()); snapshot.put("receipts",items); snapshot.put("calculationContractVersion","collector-provisional-v1"); snapshot.put("provisionalTotals",totals);
            ContentValues update = new ContentValues(); update.put("status","PENDING_SEND"); update.put("operation_id",operationId); update.put("snapshot",snapshot.toString()); update.put("updated_at",now); update.put("revision",revision+1);
            if (sql.update("local_remittances",update,"scope=? AND id=? AND status='DRAFT' AND revision=?",new String[]{scope,id,Long.toString(revision)}) != 1) throw new IllegalStateException("Stale draft");
            for (int i=0;i<items.length();i++) { ContentValues claim = new ContentValues(); claim.put("scope",scope); claim.put("receipt_id",items.getJSONObject(i).getString("receiptId")); claim.put("remittance_id",id); sql.insertOrThrow("local_receipt_claims",null,claim); }
            ContentValues event = new ContentValues(); event.put("scope",scope); event.put("operation_id",operationId); event.put("remittance_id",id); event.put("payload",snapshot.toString()); event.put("state","PENDING"); sql.insertOrThrow("local_remittance_outbox",null,event);
            sql.setTransactionSuccessful();
        } finally { sql.endTransaction(); }
    }

    /** Validate shared-engine output against native-owned snapshot inputs; never authorize commission. */
    private static void validateProvisionalTotals(org.json.JSONArray items, org.json.JSONObject totals) throws Exception {
        if (totals == null || totals.length() != 3) throw new IllegalArgumentException("Missing provisional totals");
        java.math.BigDecimal grossSum = java.math.BigDecimal.ZERO, commissionSum = java.math.BigDecimal.ZERO;
        for (int i=0;i<items.length();i++) {
            org.json.JSONObject draft = items.getJSONObject(i).getJSONObject("draft");
            if ("COLLECTED".equals(draft.getString("status"))) {
                grossSum = grossSum.add(new java.math.BigDecimal(draft.getString("amount")));
                commissionSum = commissionSum.add(new java.math.BigDecimal(draft.getString("commission")));
            }
        }
        for (String key : new String[]{"gross","reportedCommission","provisionalNet"}) if (!(totals.opt(key) instanceof String) || !totals.getString(key).matches("[0-9]{1,35}(\\.[0-9]{1,20})?")) throw new IllegalArgumentException("Invalid provisional total");
        java.math.BigDecimal gross = new java.math.BigDecimal(totals.getString("gross"));
        java.math.BigDecimal reported = new java.math.BigDecimal(totals.getString("reportedCommission"));
        java.math.BigDecimal net = new java.math.BigDecimal(totals.getString("provisionalNet"));
        if (gross.compareTo(grossSum) != 0 || reported.compareTo(commissionSum) != 0 || net.add(reported).compareTo(gross) != 0) throw new IllegalArgumentException("Provisional totals do not match inputs");
    }

    String readDraft(String scope, String receiptId) {
        require(scope, receiptId);
        try (Cursor cursor = getReadableDatabase().query("receipts", new String[]{"draft"}, "scope=? AND id=?", new String[]{scope, receiptId}, null, null, null)) {
            return cursor.moveToFirst() && !cursor.isNull(0) ? cursor.getString(0) : null;
        }
    }

    void saveRemittanceDraft(String scope, String id, String assignmentId, String payload) {
        require(scope, id, assignmentId, payload);
        ContentValues values = new ContentValues();
        values.put("scope", scope); values.put("id", id); values.put("assignment_id", assignmentId); values.put("payload", payload);
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            int changed = db.update("remittance_drafts", values, "scope=? AND id=? AND assignment_id=?", new String[]{scope, id, assignmentId});
            if (changed == 0) db.insertOrThrow("remittance_drafts", null, values);
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    String readRemittanceDraft(String scope, String id) {
        require(scope, id);
        try (Cursor cursor = getReadableDatabase().query("remittance_drafts", new String[]{"payload"}, "scope=? AND id=?", new String[]{scope, id}, null, null, null)) {
            return cursor.moveToFirst() ? cursor.getString(0) : null;
        }
    }

    int pendingCount(String scope) {
        require(scope);
        try (Cursor cursor = getReadableDatabase().rawQuery("SELECT count(*) FROM outbox WHERE scope=?", new String[]{scope})) {
            cursor.moveToFirst(); return cursor.getInt(0);
        }
    }

    int pendingCount(String scope, String assignment) {
        try (Cursor cursor = getReadableDatabase().rawQuery("SELECT count(*) FROM outbox o JOIN receipts r ON r.scope=o.scope AND r.id=o.receipt_id WHERE o.scope=? AND r.assignment_id=? AND o.state <> 'ACKNOWLEDGED'", new String[]{scope, assignment})) {
            cursor.moveToFirst(); return cursor.getInt(0);
        }
    }

    int accountPendingReceiptCount(String scope) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT count(*) FROM outbox WHERE scope=? AND state<>'ACKNOWLEDGED'",new String[]{scope})) { c.moveToFirst(); return c.getInt(0); }
    }

    int accountPendingRemittanceCount(String scope) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT count(*) FROM local_remittance_outbox WHERE scope=? AND state='PENDING'",new String[]{scope})) { c.moveToFirst(); return c.getInt(0); }
    }

    Cursor outbox(String scope, String assignment) {
        require(scope, assignment);
        return getReadableDatabase().rawQuery("SELECT o.operation_id,o.receipt_id,o.base_revision,o.payload,o.schema_version,o.state FROM outbox o JOIN receipts r ON r.scope=o.scope AND r.id=o.receipt_id WHERE o.scope=? AND r.assignment_id=? ORDER BY o.rowid", new String[]{scope, assignment});
    }

    List<String> pendingOperationIds(String scope) {
        require(scope);
        List<String> result = new ArrayList<>();
        try (Cursor cursor = getReadableDatabase().query("outbox", new String[]{"operation_id"}, "scope=?", new String[]{scope}, null, null, "rowid ASC")) {
            while (cursor.moveToNext()) result.add(cursor.getString(0));
        }
        return result;
    }

    Cursor outbox(String scope) {
        require(scope);
        return getReadableDatabase().query("outbox", new String[]{"operation_id", "receipt_id", "base_revision", "payload", "schema_version", "state"}, "scope=?", new String[]{scope}, null, null, "rowid ASC");
    }

    private static void require(String... values) {
        for (String value : values) if (value == null || value.trim().isEmpty()) throw new IllegalArgumentException("Missing value");
    }
}
