package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Collections;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticRemittanceDraftTest {
    private static org.json.JSONObject totals(String gross, String commission, String net) throws Exception { return new org.json.JSONObject().put("gross",gross).put("reportedCommission",commission).put("provisionalNet",net); }
    @Test public void collectedSnapshotPreservesReportedGrossAndCommission() throws Exception {
        Context context = ApplicationProvider.getApplicationContext(); String name = "synthetic-collected-intent-test.db"; context.deleteDatabase(name);
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher"); SyntheticEncryptedDatabase db = null;
        try {
            db = new SyntheticEncryptedDatabase(context,name,key,true); db.addAssignment("a","batch","{}"); db.addReceipt("a","0001","batch","{\"expected\":\"500\"}");
            db.saveDraft("a","0001",0,"{\"status\":\"COLLECTED\",\"date\":\"2026-12-24\",\"amount\":\"500\",\"commission\":\"30\"}","edit");
            db.saveLocalRemittanceDraft("a","batch","r1",0,"2026-12-24T12:00:00Z",Collections.singletonList("0001"),true);
            try { db.submitLocalRemittance("a","batch","r1",1,"operation","2026-12-24T12:01:00Z",true,totals("500","30","471")); fail(); } catch (IllegalArgumentException expected) { }
            db.submitLocalRemittance("a","batch","r1",1,"operation","2026-12-24T12:01:00Z",true,totals("500","30","470"));
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT snapshot FROM local_remittances WHERE scope=? AND id=?",new String[]{"a","r1"})) {
                assertTrue(c.moveToFirst()); org.json.JSONObject snapshot = new org.json.JSONObject(c.getString(0));
                org.json.JSONObject draft = snapshot.getJSONArray("receipts").getJSONObject(0).getJSONObject("draft");
                assertEquals("500",draft.getString("amount")); assertEquals("30",draft.getString("commission")); assertFalse(draft.has("authorizedCommission"));
                assertEquals("collector-provisional-v1",snapshot.getString("calculationContractVersion")); assertEquals("470",snapshot.getJSONObject("provisionalTotals").getString("provisionalNet"));
            }
        } finally { if (db != null) db.close(); Arrays.fill(key,(byte)0); context.deleteDatabase(name); }
    }
    @Test public void intentIsAtomicIdempotentAndLocksOnlySelectedReceipts() throws Exception {
        Context context = ApplicationProvider.getApplicationContext(); String name = "synthetic-intent-test.db"; context.deleteDatabase(name);
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher"); SyntheticEncryptedDatabase db = null;
        try {
            db = new SyntheticEncryptedDatabase(context,name,key,true); db.addAssignment("a","batch","{}"); db.addAssignment("b","batch-b","{}");
            String returned = "{\"status\":\"RETURNED\",\"date\":\"2026-12-24\",\"reason\":\"test\",\"amount\":\"\",\"commission\":\"\"}";
            for (String id : Arrays.asList("0001","0002","0003")) { db.addReceipt("a",id,"batch","{}"); db.saveDraft("a",id,0,returned,"edit-"+id); }
            db.saveLocalRemittanceDraft("a","batch","r1",0,"2026-12-24T12:00:00Z",Arrays.asList("0001","0003"),false);
            db.saveLocalRemittanceDraft("a","batch","r2",0,"2026-12-24T12:00:00Z",Collections.singletonList("0001"),false);
            try { db.submitLocalRemittance("a","batch","r1",1,"edit-0002","2026-12-24T12:01:00Z",false,totals("0","0","0")); fail(); } catch (IllegalStateException expected) { }
            db.submitLocalRemittance("a","batch","r1",1,"operation-1","2026-12-24T12:01:00Z",false,totals("0","0","0"));
            db.submitLocalRemittance("a","batch","r1",1,"operation-1","2026-12-24T12:01:00Z",false,totals("0","0","0"));
            try { db.submitLocalRemittance("a","batch","r2",1,"operation-2","2026-12-24T12:02:00Z",false,totals("0","0","0")); fail(); } catch (IllegalStateException expected) { }
            try { db.stageEdit("a","0001","{}"); fail(); } catch (IllegalStateException expected) { }
            db.stageEdit("a","0002","{}"); assertEquals("{}",db.readStaged("a","0002"));
            db.stageEdit("a","0002",returned); db.saveDraft("a","0002",1,returned,"edit-0002-again");
            db.saveLocalRemittanceDraft("a","batch","r3",0,"2026-12-24T12:03:00Z",Collections.singletonList("0002"),false);
            db.submitLocalRemittance("a","batch","r3",1,"operation-3","2026-12-24T12:04:00Z",false,totals("0","0","0"));
            db.close(); db = new SyntheticEncryptedDatabase(context,name,key);
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT (SELECT count(*) FROM local_remittance_outbox),(SELECT count(*) FROM local_receipt_claims),(SELECT count(*) FROM local_remittances WHERE status='PENDING_SEND')",new String[]{})) { assertTrue(c.moveToFirst()); assertEquals(2,c.getInt(0)); assertEquals(3,c.getInt(1)); assertEquals(2,c.getInt(2)); }
            assertEquals(4,db.pendingCount("a"));
            assertEquals(4,db.accountPendingReceiptCount("a")); assertEquals(2,db.accountPendingRemittanceCount("a"));
            assertEquals(0,db.accountPendingReceiptCount("b")); assertEquals(0,db.accountPendingRemittanceCount("b"));
        } finally { if (db != null) db.close(); Arrays.fill(key,(byte)0); context.deleteDatabase(name); }
    }
    @Test public void persistsNonConsecutiveDraftAndRejectsCrossScopeAtomically() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        String name = "synthetic-remittance-draft-test.db"; context.deleteDatabase(name);
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher");
        SyntheticEncryptedDatabase db = null;
        try {
            db = new SyntheticEncryptedDatabase(context,name,key,true);
            db.addAssignment("a","batch","{}"); db.addAssignment("b","other","{}");
            for (String id : Arrays.asList("0001","0003")) {
                db.addReceipt("a",id,"batch","{}");
                db.saveDraft("a",id,0,"{\"status\":\"RETURNED\",\"date\":\"2026-12-24\",\"reason\":\"test\",\"amount\":\"\",\"commission\":\"\"}","event-"+id);
            }
            db.addReceipt("b","1001","other","{}");
            db.saveLocalRemittanceDraft("a","batch","draft",0,"2026-12-24T12:00:00Z",Arrays.asList("0001","0003"),false);
            try { db.saveLocalRemittanceDraft("a","batch","draft",1,"2026-12-24T12:00:01Z",Collections.singletonList("1001"),false); fail(); }
            catch (SecurityException expected) { }
            db.close(); db = new SyntheticEncryptedDatabase(context,name,key);
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT r.revision,count(i.receipt_id) FROM local_remittances r JOIN local_remittance_items i ON r.scope=i.scope AND r.id=i.remittance_id WHERE r.scope=? AND r.id=?",new String[]{"a","draft"})) {
                assertTrue(c.moveToFirst()); assertEquals(1,c.getLong(0)); assertEquals(2,c.getInt(1));
            }
            assertEquals(2,db.pendingCount("a"));
        } finally { if (db != null) db.close(); Arrays.fill(key,(byte)0); context.deleteDatabase(name); }
    }
}
