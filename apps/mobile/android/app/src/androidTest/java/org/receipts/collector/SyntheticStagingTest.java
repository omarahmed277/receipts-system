package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.security.SecureRandom;
import java.util.Arrays;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticStagingTest {
    @Test public void incompleteInputSurvivesReopenWithoutFinancialEvent() {
        Context context = ApplicationProvider.getApplicationContext();
        String name = "synthetic-staging-test.db";
        context.deleteDatabase(name);
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher");
        SyntheticEncryptedDatabase db = null;
        try {
            db = new SyntheticEncryptedDatabase(context, name, key, true);
            db.addAssignment("a", "batch", "{}"); db.addReceipt("a", "0001", "batch", "{}");
            db.stageEdit("a", "0001", "{\"amount\":\"12.\"}"); db.close();
            db = new SyntheticEncryptedDatabase(context, name, key);
            assertEquals("{\"amount\":\"12.\"}", db.readStaged("a", "0001"));
            assertNull(db.readDraft("a", "0001")); assertEquals(0, db.pendingCount("a"));
            db.stageEdit("a", "0001", "{\"amount\":\"12.5\"}");
            db.saveDraft("a", "0001", 0, "{\"amount\":\"12.5\"}", "synthetic-op");
            assertNull(db.readStaged("a", "0001")); assertEquals(1, db.pendingCount("a"));
        } finally { if (db != null) db.close(); Arrays.fill(key, (byte) 0); context.deleteDatabase(name); }
    }
}
