package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import android.os.Process;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.util.Arrays;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Explicit synthetic encrypted WAL process-death fixture. */
@RunWith(AndroidJUnit4.class)
public class SyntheticWalCrashTest {
    private static final String NAME = "synthetic-wal-crash-test.db", ALIAS = "synthetic-wal-crash-test-only";
    private static final String MARKER = "SYNTHETIC_PRIVATE_WAL_MARKER_987654321";
    private void optIn() { Assume.assumeTrue("yes".equals(InstrumentationRegistry.getArguments().getString("allowSyntheticKill"))); }

    @Test public void writeAndKill() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext(); File file = context.getDatabasePath(NAME);
        assertFalse(file.exists()); byte[] key = new SyntheticKeyStore(context, ALIAS).openOrCreate(); System.loadLibrary("sqlcipher");
        SQLiteDatabase db = SQLiteDatabase.openOrCreateDatabase(file, key, null, null);
        assertTrue(db.enableWriteAheadLogging()); db.execSQL("CREATE TABLE fixture(value TEXT)");
        db.execSQL("INSERT INTO fixture VALUES (?)", new Object[]{MARKER});
        File wal = new File(file.getAbsolutePath() + "-wal"); assertTrue(wal.isFile()); assertTrue(wal.length() > 0);
        String raw = new String(Files.readAllBytes(wal.toPath()), StandardCharsets.ISO_8859_1);
        assertFalse("Synthetic value must not appear in WAL plaintext", raw.contains(MARKER));
        Process.killProcess(Process.myPid()); fail("Expected process death");
    }

    @Test public void verify() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext(); byte[] key = new SyntheticKeyStore(context, ALIAS).openOrCreate(false); System.loadLibrary("sqlcipher");
        try {
            SQLiteDatabase db = SQLiteDatabase.openDatabase(context.getDatabasePath(NAME).getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READWRITE, null);
            try { assertTrue(db.isDatabaseIntegrityOk()); try (Cursor c = db.rawQuery("SELECT value FROM fixture", new String[]{})) { assertTrue(c.moveToFirst()); assertEquals(MARKER, c.getString(0)); } } finally { db.close(); }
        } finally { Arrays.fill(key, (byte) 0); }
    }

    @Test public void cleanup() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext(); context.deleteDatabase(NAME);
        context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE).edit().remove(ALIAS).commit();
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null); if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    }
}
