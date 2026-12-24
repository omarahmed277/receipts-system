package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.os.Process;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.security.KeyStore;
import java.util.Arrays;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Explicitly invoked, isolated synthetic process-death fixture. */
@RunWith(AndroidJUnit4.class)
public class SyntheticStagingCrashTest {
    private static final String ALIAS = "synthetic-staging-crash-test-only";
    private static final String NAME = "synthetic-staging-crash-test.db";
    private void optIn() { Assume.assumeTrue("yes".equals(InstrumentationRegistry.getArguments().getString("allowSyntheticKill"))); }

    @Test public void stageAndKill() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext();
        assertFalse(context.getDatabasePath(NAME).exists());
        byte[] key = new SyntheticKeyStore(context, ALIAS).openOrCreate(); System.loadLibrary("sqlcipher");
        SyntheticEncryptedDatabase db = new SyntheticEncryptedDatabase(context, NAME, key, true);
        db.addAssignment("synthetic-a", "batch", "{}"); db.addReceipt("synthetic-a", "0001", "batch", "{}");
        db.stageEdit("synthetic-a", "0001", "{\"amount\":\"12.\"}");
        Process.killProcess(Process.myPid()); fail("Expected process death");
    }

    @Test public void verify() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext();
        byte[] key = new SyntheticKeyStore(context, ALIAS).openOrCreate(false); System.loadLibrary("sqlcipher");
        try (SyntheticEncryptedDatabase db = new SyntheticEncryptedDatabase(context, NAME, key)) {
            assertEquals("{\"amount\":\"12.\"}", db.readStaged("synthetic-a", "0001"));
            assertNull(db.readDraft("synthetic-a", "0001")); assertEquals(0, db.pendingCount("synthetic-a"));
        } finally { Arrays.fill(key, (byte) 0); }
    }

    @Test public void cleanup() throws Exception {
        optIn(); Context context = ApplicationProvider.getApplicationContext(); context.deleteDatabase(NAME);
        context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE).edit().remove(ALIAS).commit();
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null); if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    }
}
