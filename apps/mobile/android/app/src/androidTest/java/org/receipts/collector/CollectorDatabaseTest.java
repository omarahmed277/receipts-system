package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class CollectorDatabaseTest {
    private Context context;
    private CollectorDatabase db;
    @Before public void setup() {
        context = ApplicationProvider.getApplicationContext();
        context.deleteDatabase("collector-synthetic-test.db");
        db = new CollectorDatabase(context, "collector-synthetic-test.db");
        db.addAssignment("synthetic", "a", "{}");
        db.addReceipt("synthetic", "0007", "a", "{}");
    }
    @After public void cleanup() { db.close(); context.deleteDatabase("collector-synthetic-test.db"); }
    @Test public void draftAndOutboxSurviveReopenAndDuplicateRollsBack() {
        db.saveDraft("synthetic", "0007", 0, "first", "op-1");
        db.saveRemittanceDraft("synthetic", "r1", "a", "draft");
        db.close(); db = new CollectorDatabase(context, "collector-synthetic-test.db");
        assertEquals("first", db.readDraft("synthetic", "0007"));
        assertEquals("draft", db.readRemittanceDraft("synthetic", "r1"));
        assertEquals(1, db.pendingCount("synthetic"));
        assertEquals("op-1", db.pendingOperationIds("synthetic").get(0));
        try { db.saveDraft("synthetic", "0007", 1, "second", "op-1"); fail(); }
        catch (android.database.sqlite.SQLiteConstraintException expected) { }
        assertEquals("first", db.readDraft("synthetic", "0007"));
        assertEquals(1, db.pendingCount("synthetic"));
        assertNull(db.readDraft("other", "0007"));
    }

    @Test public void staleRevisionAndMissingReceiptDoNotAddOutboxEvents() {
        db.saveDraft("synthetic", "0007", 0, "saved offline", "op-1");
        try { db.saveDraft("synthetic", "0007", 0, "stale", "op-2"); fail(); }
        catch (IllegalStateException expected) { }
        try { db.saveDraft("synthetic", "missing", 0, "missing", "op-3"); fail(); }
        catch (IllegalStateException expected) { }
        assertEquals("saved offline", db.readDraft("synthetic", "0007"));
        assertEquals(1, db.pendingCount("synthetic"));
        assertEquals("op-1", db.pendingOperationIds("synthetic").get(0));
    }

    @Test public void versionOneMigrationPreservesDraftAndOutbox() {
        db.saveDraft("synthetic", "0007", 0, "migration draft", "migration-op");
        android.database.sqlite.SQLiteDatabase sql = db.getWritableDatabase();
        sql.execSQL("DROP TABLE local_metadata");
        sql.execSQL("ALTER TABLE outbox DROP COLUMN state");
        sql.execSQL("ALTER TABLE outbox DROP COLUMN schema_version");
        sql.setVersion(1);
        db.close();
        db = new CollectorDatabase(context, "collector-synthetic-test.db");
        assertEquals("migration draft", db.readDraft("synthetic", "0007"));
        assertEquals(1, db.pendingCount("synthetic"));
        assertEquals(3, db.getReadableDatabase().getVersion());
        try (android.database.Cursor cursor = db.outbox("synthetic")) {
            assertTrue(cursor.moveToFirst());
            assertEquals("migration-op", cursor.getString(0));
            assertEquals("migration draft", cursor.getString(3));
            assertEquals(1, cursor.getInt(4));
            assertEquals("PENDING", cursor.getString(5));
        }
    }

    @Test public void outboxReturnsPayloadAndIsPartitionedByScope() {
        db.addAssignment("second", "b", "{}");
        db.addReceipt("second", "0007", "b", "{}");
        db.saveDraft("synthetic", "0007", 0, "{\"amount\":\"1.25\"}", "operation-one");
        db.saveDraft("second", "0007", 0, "{\"amount\":\"9\"}", "operation-two");
        try (android.database.Cursor c = db.outbox("synthetic")) {
            assertEquals(1, c.getCount()); assertTrue(c.moveToFirst());
            assertEquals("operation-one", c.getString(0)); assertEquals("0007", c.getString(1));
            assertEquals(0, c.getLong(2)); assertEquals("{\"amount\":\"1.25\"}", c.getString(3));
            assertEquals(1, c.getInt(4)); assertEquals("PENDING", c.getString(5));
        }
        try (android.database.Cursor c = db.outbox("unknown")) { assertEquals(0, c.getCount()); }
    }
}
