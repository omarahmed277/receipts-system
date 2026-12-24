package org.receipts.collector;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.ArrayList;
import java.util.List;

/** Internal storage foundation. No WebView or unauthenticated access is exposed. */
final class CollectorDatabase extends SQLiteOpenHelper {
    CollectorDatabase(Context context) {
        this(context, "collector-local.db");
    }

    CollectorDatabase(Context context, String databaseName) {
        super(context, databaseName, null, 3);
    }

    @Override public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE assignments (scope TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scope,id))");
        db.execSQL("CREATE TABLE receipts (scope TEXT NOT NULL, id TEXT NOT NULL, assignment_id TEXT NOT NULL, original TEXT NOT NULL, draft TEXT, revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(scope,id), FOREIGN KEY(scope,assignment_id) REFERENCES assignments(scope,id))");
        db.execSQL("CREATE TABLE outbox (scope TEXT NOT NULL, operation_id TEXT NOT NULL, receipt_id TEXT NOT NULL, base_revision INTEGER NOT NULL, payload TEXT NOT NULL, schema_version INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','IN_FLIGHT','REVIEW','ACKNOWLEDGED')), PRIMARY KEY(scope,operation_id), FOREIGN KEY(scope,receipt_id) REFERENCES receipts(scope,id))");
        db.execSQL("CREATE TABLE remittance_drafts (scope TEXT NOT NULL, id TEXT NOT NULL, assignment_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scope,id), FOREIGN KEY(scope,assignment_id) REFERENCES assignments(scope,id))");
        createMetadata(db);
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion == 1 && newVersion == 3) { createMetadata(db); oldVersion = 2; }
        if (oldVersion == 2 && newVersion == 3) {
            db.execSQL("ALTER TABLE outbox ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1");
            db.execSQL("ALTER TABLE outbox ADD COLUMN state TEXT NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','IN_FLIGHT','REVIEW','ACKNOWLEDGED'))");
            return;
        }
        throw new IllegalStateException("No approved migration for collector database");
    }

    private void createMetadata(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE local_metadata (scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(scope,key))");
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
            ContentValues update = new ContentValues();
            update.put("draft", draft); update.put("revision", baseRevision + 1);
            int changed = db.update("receipts", update, "scope=? AND id=? AND revision=?", new String[]{scope, receiptId, Long.toString(baseRevision)});
            if (changed != 1) throw new IllegalStateException("Receipt missing or stale revision");
            ContentValues event = new ContentValues();
            event.put("scope", scope); event.put("operation_id", operationId); event.put("receipt_id", receiptId);
            event.put("base_revision", baseRevision); event.put("payload", draft);
            db.insertOrThrow("outbox", null, event);
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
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
