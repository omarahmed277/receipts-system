package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.File;
import java.util.Arrays;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Read-only verification of the actual debug collector migration. */
@RunWith(AndroidJUnit4.class)
public class SyntheticCollectorIntegrationTest {
    @Test public void migratedCollectorPreservesRecordsAndRejectsPlaintextAndWrongKey() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        File source = context.getDatabasePath(SyntheticDatabaseMigration.SOURCE);
        File target = context.getDatabasePath(SyntheticDatabaseMigration.TARGET);
        assertTrue(source.isFile()); assertTrue(target.isFile());
        System.loadLibrary("sqlcipher");
        byte[] key = new SyntheticKeyStore(context, "synthetic-collector-database-v1").openOrCreate(false);
        SyntheticEncryptedDatabase upgraded = new SyntheticEncryptedDatabase(context, SyntheticDatabaseMigration.TARGET, key);
        try { assertEquals(4, upgraded.getWritableDatabase().getVersion()); } finally { upgraded.close(); }
        android.database.sqlite.SQLiteDatabase old = android.database.sqlite.SQLiteDatabase.openDatabase(source.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY, database -> { throw new IllegalStateException("Source database error"); });
        SQLiteDatabase encrypted = SQLiteDatabase.openDatabase(target.getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READONLY, (database, error) -> { throw new IllegalStateException("Encrypted database error", error); }, null);
        try {
            assertEquals(3, old.getVersion()); assertEquals(4, encrypted.getVersion()); assertTrue(encrypted.isDatabaseIntegrityOk());
            for (String table : new String[]{"assignments", "receipts", "remittance_drafts", "outbox", "local_metadata"}) {
                try (Cursor a = old.rawQuery("SELECT * FROM " + table + " WHERE scope=? ORDER BY rowid", new String[]{"synthetic-collector"});
                     Cursor b = encrypted.rawQuery("SELECT * FROM " + table + " WHERE scope=? ORDER BY rowid", new String[]{"synthetic-collector"})) {
                    assertEquals(table, a.getCount(), b.getCount()); assertEquals(table, a.getColumnCount(), b.getColumnCount());
                    while (a.moveToNext()) { assertTrue(b.moveToNext()); for (int i=0; i<a.getColumnCount(); i++) assertEquals(table, a.getString(i), b.getString(i)); }
                }
            }
        } finally { old.close(); encrypted.close(); }
        boolean plainRejected = false;
        try {
            android.database.sqlite.SQLiteDatabase bad = android.database.sqlite.SQLiteDatabase.openDatabase(target.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY, database -> { throw new IllegalStateException("Encrypted database rejected by plaintext SQLite"); });
            try (Cursor c = bad.rawQuery("SELECT count(*) FROM receipts", null)) { c.moveToFirst(); } finally { bad.close(); }
        } catch (Exception expected) { plainRejected = true; }
        assertTrue("Plain SQLite must reject encrypted DB", plainRejected);
        boolean wrongRejected = false; byte[] wrong = new byte[32]; Arrays.fill(wrong, (byte) 71);
        try {
            SQLiteDatabase bad = SQLiteDatabase.openDatabase(target.getAbsolutePath(), wrong, null, SQLiteDatabase.OPEN_READONLY, (database, error) -> { throw new IllegalStateException("Wrong key rejected", error); }, null);
            try (Cursor c = bad.rawQuery("SELECT count(*) FROM receipts", new String[]{})) { c.moveToFirst(); } finally { bad.close(); }
        } catch (Exception expected) { wrongRejected = true; }
        Arrays.fill(key, (byte) 0); assertTrue("Wrong key must be rejected", wrongRejected);
    }
}
