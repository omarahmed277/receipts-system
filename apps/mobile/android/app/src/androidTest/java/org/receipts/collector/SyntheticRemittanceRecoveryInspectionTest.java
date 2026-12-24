package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Read-only inspection of the owner's explicitly authorized synthetic fixture. */
@RunWith(AndroidJUnit4.class)
public class SyntheticRemittanceRecoveryInspectionTest {
    @Test public void actualFixtureRetainsSnapshotsOutboxClaimsAndOriginalWork() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        byte[] key = new SyntheticKeyStore(context, "synthetic-collector-database-v1").openOrCreate(false);
        System.loadLibrary("sqlcipher");
        SQLiteDatabase sql = SQLiteDatabase.openDatabase(context.getDatabasePath(SyntheticDatabaseMigration.TARGET).getAbsolutePath(),key,null,SQLiteDatabase.OPEN_READONLY,(database,error) -> { throw new IllegalStateException("Cannot inspect encrypted database",error); },null);
        try {
            assertTrue(sql.isDatabaseIntegrityOk());
            Set<String> submitted = new HashSet<>(); int count = 0;
            try (Cursor c = sql.rawQuery("SELECT r.snapshot,o.payload,o.state FROM local_remittances r JOIN local_remittance_outbox o ON o.scope=r.scope AND o.remittance_id=r.id AND o.operation_id=r.operation_id WHERE r.scope=? AND r.assignment_id=? AND r.status='PENDING_SEND'",new String[]{"synthetic-collector","synthetic-remittance-fixture"})) {
                while (c.moveToNext()) {
                    assertEquals("PENDING",c.getString(2)); JSONObject snapshot=new JSONObject(c.getString(0)); JSONObject event=new JSONObject(c.getString(1));
                    assertEquals(snapshot.toString(),event.toString()); assertEquals("collector-provisional-v1",snapshot.getString("calculationContractVersion"));
                    JSONObject totals=snapshot.getJSONObject("provisionalTotals"); assertEquals("400",totals.getString("gross")); assertEquals("40",totals.getString("reportedCommission")); assertEquals("360",totals.getString("provisionalNet"));
                    for (int i=0;i<snapshot.getJSONArray("receipts").length();i++) submitted.add(snapshot.getJSONArray("receipts").getJSONObject(i).getString("receiptId"));
                    count++;
                }
            }
            assertEquals(2,count); assertEquals(new HashSet<>(Arrays.asList("T9001","T9003","T9004")),submitted);
            Set<String> claims=new HashSet<>();
            try (Cursor c=sql.rawQuery("SELECT receipt_id FROM local_receipt_claims WHERE scope=? AND remittance_id IN (SELECT id FROM local_remittances WHERE scope=? AND assignment_id=? AND status='PENDING_SEND')",new String[]{"synthetic-collector","synthetic-collector","synthetic-remittance-fixture"})) { while(c.moveToNext()) claims.add(c.getString(0)); }
            assertEquals(submitted,claims); assertFalse(claims.contains("T9002"));
            try (Cursor c=sql.rawQuery("SELECT payload FROM recoverable_edits WHERE scope=? AND receipt_id=?",new String[]{"synthetic-collector","0006"})) { assertTrue(c.moveToFirst()); assertEquals("12.",new JSONObject(c.getString(0)).getString("amount")); }
            try (Cursor c=sql.rawQuery("SELECT count(*) FROM outbox o JOIN receipts r ON r.scope=o.scope AND r.id=o.receipt_id WHERE o.scope=? AND r.assignment_id=? AND o.state<>'ACKNOWLEDGED'",new String[]{"synthetic-collector","batch-1"})) { assertTrue(c.moveToFirst()); assertEquals(24,c.getInt(0)); }
            try (Cursor c=sql.rawQuery("SELECT draft FROM receipts WHERE scope=? AND id=? AND assignment_id=?",new String[]{"synthetic-collector","T9002","synthetic-remittance-fixture"})) { assertTrue(c.moveToFirst()); assertTrue(new JSONObject(c.getString(0)).getString("notes").contains("OFFLINE")); }
        } finally { sql.close(); Arrays.fill(key,(byte)0); }
    }
}
