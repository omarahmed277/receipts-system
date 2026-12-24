package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.File;
import java.nio.file.Files;
import java.security.KeyStore;
import java.util.Arrays;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticEncryptionTest {
    @Test public void missingKeystoreKeyDoesNotRegenerateAndRetainsWrappedFixture() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        String alias = "synthetic-missing-key-test-only";
        android.content.SharedPreferences prefs = context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE);
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        prefs.edit().remove(alias).commit(); if (store.containsAlias(alias)) store.deleteEntry(alias);
        try {
            byte[] key = new SyntheticKeyStore(context, alias).openOrCreate(); Arrays.fill(key, (byte) 0);
            String wrapped = prefs.getString(alias, null); assertNotNull(wrapped); store.deleteEntry(alias);
            try { new SyntheticKeyStore(context, alias).openOrCreate(); fail("Missing key must not be replaced"); }
            catch (IllegalStateException expected) { }
            assertEquals(wrapped, prefs.getString(alias, null)); assertFalse(store.containsAlias(alias));
        } finally { prefs.edit().remove(alias).commit(); if (store.containsAlias(alias)) store.deleteEntry(alias); }
    }

    @Test public void interruptedFixtureExportKeepsPlaintextSource() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        File source = context.getDatabasePath("synthetic-interruption-source-test.db");
        File target = context.getDatabasePath("synthetic-interruption-target-test.db");
        context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName());
        byte[] key = new byte[32]; new java.security.SecureRandom().nextBytes(key);
        System.loadLibrary("sqlcipher");
        try {
            android.database.sqlite.SQLiteDatabase original = android.database.sqlite.SQLiteDatabase.openOrCreateDatabase(source, null);
            original.execSQL("CREATE TABLE fixture (value TEXT)"); original.execSQL("INSERT INTO fixture VALUES ('retained')"); original.close();
            SQLiteDatabase plain = SQLiteDatabase.openDatabase(source.getAbsolutePath(), new byte[0], null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY, null);
            try {
                plain.execSQL("ATTACH DATABASE ? AS encrypted KEY ?", new Object[]{target.getAbsolutePath(), key});
                // Simulated interruption after target creation, before export. No source writes occur.
            } finally { plain.close(); }
            android.database.sqlite.SQLiteDatabase check = android.database.sqlite.SQLiteDatabase.openDatabase(source.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
            try (Cursor c = check.rawQuery("SELECT value FROM fixture", null)) { assertTrue(c.moveToFirst()); assertEquals("retained", c.getString(0)); }
            check.close();
        } finally { Arrays.fill(key, (byte) 0); context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName()); }
    }

    private static String digest(File file) throws Exception {
        byte[] bytes = Files.readAllBytes(file.toPath());
        return android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(bytes), android.util.Base64.NO_WRAP);
    }

    @Test public void exportCopyOfCurrentSyntheticRecordsAndKeepOriginal() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        File original = context.getDatabasePath("synthetic-ui.db");
        org.junit.Assume.assumeTrue("Synthetic collector database required", original.isFile());
        File source = context.getDatabasePath("synthetic-current-copy-test.db");
        File target = context.getDatabasePath("synthetic-current-encrypted-test.db");
        context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName());
        byte[] key = new byte[32]; new java.security.SecureRandom().nextBytes(key);
        System.loadLibrary("sqlcipher");
        String before = digest(original);
        try {
            Files.copy(original.toPath(), source.toPath());
            SQLiteDatabase plain = SQLiteDatabase.openDatabase(source.getAbsolutePath(), new byte[0], null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY, null);
            try {
                plain.execSQL("ATTACH DATABASE ? AS encrypted KEY ?", new Object[]{target.getAbsolutePath(), key});
                try (Cursor c = plain.rawQuery("SELECT sqlcipher_export('encrypted')", new String[]{})) { assertTrue(c.moveToFirst()); }
                plain.execSQL("PRAGMA encrypted.user_version = 3"); plain.execSQL("DETACH DATABASE encrypted");
            } finally { plain.close(); }
            android.database.sqlite.SQLiteDatabase check = android.database.sqlite.SQLiteDatabase.openDatabase(source.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
            SQLiteDatabase encrypted = SQLiteDatabase.openDatabase(target.getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READONLY, null);
            try {
                assertEquals(check.getVersion(), encrypted.getVersion()); assertTrue(encrypted.isDatabaseIntegrityOk());
                for (String table : new String[]{"assignments", "receipts", "remittance_drafts", "outbox", "local_metadata"}) {
                    try (Cursor a = check.rawQuery("SELECT * FROM " + table + " ORDER BY rowid", null);
                         Cursor b = encrypted.rawQuery("SELECT * FROM " + table + " ORDER BY rowid", new String[]{})) {
                        assertEquals(table, a.getColumnCount(), b.getColumnCount()); assertEquals(table, a.getCount(), b.getCount());
                        while (a.moveToNext()) { assertTrue(b.moveToNext()); for (int i = 0; i < a.getColumnCount(); i++) assertEquals(table, a.getString(i), b.getString(i)); }
                    }
                }
            } finally { check.close(); encrypted.close(); }
            assertEquals("Original synthetic database must remain unchanged", before, digest(original));
        } finally { Arrays.fill(key, (byte) 0); context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName()); }
    }

    @Test public void exportSyntheticPlaintextWithoutChangingSource() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        File source = context.getDatabasePath("synthetic-migration-source-test.db");
        File target = context.getDatabasePath("synthetic-migration-target-test.db");
        context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName());
        byte[] key = new byte[32]; new java.security.SecureRandom().nextBytes(key);
        System.loadLibrary("sqlcipher");
        try {
            android.database.sqlite.SQLiteDatabase original = android.database.sqlite.SQLiteDatabase.openOrCreateDatabase(source, null);
            original.execSQL("CREATE TABLE entries (id TEXT PRIMARY KEY, payload TEXT, revision INTEGER)");
            original.execSQL("INSERT INTO entries VALUES ('0007','synthetic',3)"); original.setVersion(3); original.close();
            SQLiteDatabase plain = SQLiteDatabase.openDatabase(source.getAbsolutePath(), new byte[0], null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY, null);
            try {
                plain.execSQL("ATTACH DATABASE ? AS encrypted KEY ?", new Object[]{target.getAbsolutePath(), key});
                try (Cursor c = plain.rawQuery("SELECT sqlcipher_export('encrypted')", new String[]{})) { assertTrue(c.moveToFirst()); }
                plain.execSQL("PRAGMA encrypted.user_version = 3"); plain.execSQL("DETACH DATABASE encrypted");
            } finally { plain.close(); }
            SQLiteDatabase cipher = SQLiteDatabase.openDatabase(target.getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READONLY, null);
            try {
                assertEquals(3, cipher.getVersion());
                try (Cursor c = cipher.rawQuery("SELECT id,payload,revision FROM entries", new String[]{})) {
                    assertTrue(c.moveToFirst()); assertEquals("0007", c.getString(0)); assertEquals("synthetic", c.getString(1)); assertEquals(3, c.getInt(2));
                }
                assertTrue(cipher.isDatabaseIntegrityOk());
            } finally { cipher.close(); }
            android.database.sqlite.SQLiteDatabase stillPlain = android.database.sqlite.SQLiteDatabase.openDatabase(source.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
            try (Cursor c = stillPlain.rawQuery("SELECT payload FROM entries", null)) { assertTrue(c.moveToFirst()); assertEquals("synthetic", c.getString(0)); }
            stillPlain.close();
        } finally { Arrays.fill(key, (byte) 0); context.deleteDatabase(source.getName()); context.deleteDatabase(target.getName()); }
    }

    @Test public void keystoreWrappedKeyProtectsSyntheticDatabaseAndRejectsWrongKey() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        String alias = "synthetic-encryption-test-only";
        File file = context.getDatabasePath("synthetic-encryption-test.db");
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        System.loadLibrary("sqlcipher");
        context.deleteDatabase(file.getName());
        context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE).edit().remove(alias).commit();
        if (store.containsAlias(alias)) store.deleteEntry(alias);
        byte[] key = null; byte[] recovered = null;
        try {
            SyntheticKeyStore wrapper = new SyntheticKeyStore(context, alias);
            key = wrapper.openOrCreate(); recovered = wrapper.openOrCreate();
            assertArrayEquals(key, recovered);
            SQLiteDatabase db = SQLiteDatabase.openOrCreateDatabase(file, key, null, null);
            db.execSQL("CREATE TABLE fixture (value TEXT)"); db.execSQL("INSERT INTO fixture VALUES ('synthetic')"); db.close();
            byte[] bytes = Files.readAllBytes(file.toPath());
            assertFalse(new String(bytes, 0, Math.min(16, bytes.length), java.nio.charset.StandardCharsets.US_ASCII).startsWith("SQLite format 3"));
            byte[] wrong = new byte[32]; Arrays.fill(wrong, (byte) 42);
            boolean rejected = false;
            try {
                SQLiteDatabase invalid = SQLiteDatabase.openDatabase(file.getAbsolutePath(), wrong, null, SQLiteDatabase.OPEN_READONLY, null);
                try { try (Cursor c = invalid.rawQuery("SELECT count(*) FROM fixture", new String[]{})) { c.moveToFirst(); } } finally { invalid.close(); }
            } catch (Exception expected) { rejected = true; }
            assertTrue("Wrong key must not read the database", rejected);
            SQLiteDatabase reopened = SQLiteDatabase.openDatabase(file.getAbsolutePath(), recovered, null, SQLiteDatabase.OPEN_READONLY, null);
            try (Cursor c = reopened.rawQuery("SELECT value FROM fixture", new String[]{})) { assertTrue(c.moveToFirst()); assertEquals("synthetic", c.getString(0)); }
            reopened.close();
        } finally {
            if (key != null) Arrays.fill(key, (byte) 0); if (recovered != null) Arrays.fill(recovered, (byte) 0);
            context.deleteDatabase(file.getName());
            context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE).edit().remove(alias).commit();
            if (store.containsAlias(alias)) store.deleteEntry(alias);
        }
    }
}
