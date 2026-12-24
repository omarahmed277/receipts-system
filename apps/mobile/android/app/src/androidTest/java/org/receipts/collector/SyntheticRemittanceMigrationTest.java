package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.security.SecureRandom;
import java.util.Arrays;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticRemittanceMigrationTest {
    @Test public void versionFourUpgradePreservesStagedAndPendingData() {
        Context context = ApplicationProvider.getApplicationContext();
        String name = "synthetic-remittance-v5-test.db";
        context.deleteDatabase(name);
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher");
        SyntheticEncryptedDatabase db = null;
        try {
            db = new SyntheticEncryptedDatabase(context, name, key, true);
            db.addAssignment("a", "batch", "{}");
            db.addReceipt("a", "0001", "batch", "{\"expected\":\"100\"}");
            db.saveDraft("a", "0001", 0, "{\"amount\":\"12\"}", "existing-event");
            db.stageEdit("a", "0001", "{\"amount\":\"12.\"}");
            SQLiteDatabase sql = db.getWritableDatabase();
            sql.execSQL("DROP TABLE local_remittance_outbox");
            sql.execSQL("DROP TABLE local_receipt_claims");
            sql.execSQL("DROP TABLE local_remittance_items");
            sql.execSQL("DROP TABLE local_remittances");
            sql.setVersion(4); db.close();
            db = new SyntheticEncryptedDatabase(context, name, key);
            assertEquals(5, db.getWritableDatabase().getVersion());
            assertEquals("{\"amount\":\"12\"}", db.readDraft("a", "0001"));
            assertEquals("{\"amount\":\"12.\"}", db.readStaged("a", "0001"));
            assertEquals(1, db.pendingCount("a"));
            assertTrue(db.getReadableDatabase().isDatabaseIntegrityOk());
        } finally { if (db != null) db.close(); Arrays.fill(key, (byte) 0); context.deleteDatabase(name); }
    }
}
