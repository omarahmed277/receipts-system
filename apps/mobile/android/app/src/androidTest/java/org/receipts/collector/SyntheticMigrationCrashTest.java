package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.ContextWrapper;
import android.os.Process;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.nio.file.Files;
import java.security.KeyStore;
import java.util.Arrays;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Explicitly invoked synthetic crash harness; normal test discovery skips it. */
@RunWith(AndroidJUnit4.class)
public class SyntheticMigrationCrashTest {
    private static final String ALIAS = "synthetic-migration-crash-test-only";
    private Context isolated(Context base) {
        return new ContextWrapper(base) {
            @Override public File getDatabasePath(String name) { return base.getDatabasePath("migration-crash-test-" + name); }
        };
    }
    private void requireOptIn() {
        Assume.assumeTrue("yes".equals(InstrumentationRegistry.getArguments().getString("allowSyntheticKill")));
    }

    @Test public void prepareAndKill() throws Exception {
        requireOptIn(); Context base = ApplicationProvider.getApplicationContext(); Context test = isolated(base);
        File source = test.getDatabasePath(SyntheticDatabaseMigration.SOURCE);
        assertFalse(source.exists()); assertFalse(test.getDatabasePath(SyntheticDatabaseMigration.TARGET).exists()); assertFalse(test.getDatabasePath(SyntheticDatabaseMigration.CANDIDATE).exists());
        assertFalse(test.getDatabasePath(SyntheticDatabaseMigration.MARKER).exists());
        Files.copy(base.getDatabasePath(SyntheticDatabaseMigration.SOURCE).toPath(), source.toPath());
        byte[] key = new SyntheticKeyStore(base, ALIAS).openOrCreate();
        SyntheticDatabaseMigration.prepare(test, key, () -> Process.killProcess(Process.myPid()));
        fail("Process should have been terminated");
    }

    @Test public void recover() throws Exception {
        requireOptIn(); Context base = ApplicationProvider.getApplicationContext(); Context test = isolated(base);
        assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.SOURCE).isFile());
        assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.CANDIDATE).isFile());
        assertFalse(test.getDatabasePath(SyntheticDatabaseMigration.TARGET).exists());
        byte[] key = new SyntheticKeyStore(base, ALIAS).openOrCreate(false);
        try {
            SyntheticDatabaseMigration.prepare(test, key);
            assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.SOURCE).isFile());
            assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.TARGET).isFile());
            assertFalse(test.getDatabasePath(SyntheticDatabaseMigration.CANDIDATE).exists());
            assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.MARKER).isFile());
            File target = test.getDatabasePath(SyntheticDatabaseMigration.TARGET), held = test.getDatabasePath("held-for-recovery-test.db");
            assertFalse(held.exists()); Files.move(target.toPath(), held.toPath());
            try {
                try { SyntheticDatabaseMigration.prepare(test, key); fail("Missing active database must fail closed"); }
                catch (IllegalStateException expected) { }
                assertTrue(held.isFile()); assertTrue(test.getDatabasePath(SyntheticDatabaseMigration.SOURCE).isFile()); assertFalse(target.exists());
            } finally { Files.move(held.toPath(), target.toPath()); }
        } finally { Arrays.fill(key, (byte) 0); }
    }

    @Test public void invalidCandidateFailsClosedWithoutDeletingSource() throws Exception {
        requireOptIn(); Context base = ApplicationProvider.getApplicationContext(); Context test = isolated(base);
        File source = test.getDatabasePath(SyntheticDatabaseMigration.SOURCE), candidate = test.getDatabasePath(SyntheticDatabaseMigration.CANDIDATE), target = test.getDatabasePath(SyntheticDatabaseMigration.TARGET);
        assertFalse(source.exists()); assertFalse(candidate.exists()); assertFalse(target.exists());
        Files.copy(base.getDatabasePath(SyntheticDatabaseMigration.SOURCE).toPath(), source.toPath());
        byte[] before = java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(source.toPath()));
        Files.write(candidate.toPath(), new byte[]{1, 2, 3});
        byte[] key = new SyntheticKeyStore(base, ALIAS).openOrCreate();
        try {
            try { SyntheticDatabaseMigration.prepare(test, key); fail("Invalid candidate must fail closed"); }
            catch (Exception expected) { }
            assertTrue(source.isFile()); assertTrue(candidate.isFile()); assertFalse(target.exists());
            assertArrayEquals(before, java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(source.toPath())));
        } finally { Arrays.fill(key, (byte) 0); }
    }

    @Test public void cleanup() throws Exception {
        requireOptIn(); Context base = ApplicationProvider.getApplicationContext(); Context test = isolated(base);
        for (String name : new String[]{SyntheticDatabaseMigration.SOURCE, SyntheticDatabaseMigration.TARGET, SyntheticDatabaseMigration.CANDIDATE, SyntheticDatabaseMigration.MARKER}) base.deleteDatabase(test.getDatabasePath(name).getName());
        base.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE).edit().remove(ALIAS).commit();
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null); if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    }
}
