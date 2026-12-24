package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.security.SecureRandom;
import java.util.Arrays;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticDraftCorrectionTest {
    @Test public void declaredEntryErrorKeepsHistoryAndFailsClosed() throws Exception {
        Context context=ApplicationProvider.getApplicationContext(); String name="synthetic-correction-test.db"; context.deleteDatabase(name);
        byte[] key=new byte[32]; new SecureRandom().nextBytes(key); System.loadLibrary("sqlcipher"); SyntheticEncryptedDatabase db=null;
        String before="{\"status\":\"COLLECTED\",\"amount\":\"100\",\"commission\":\"10\",\"date\":\"2026-12-01\",\"reason\":\"\",\"notes\":\"synthetic\"}";
        try {
            db=new SyntheticEncryptedDatabase(context,name,key,true); db.addAssignment("a","batch","{}"); db.addReceipt("a","1","batch","{\"expected\":\"100\"}"); db.saveDraft("a","1",0,before,"original");
            db.saveDraft("a","1",0,before,"original"); assertEquals(1,db.accountPendingReceiptCount("a"));
            try { db.saveDraft("a","1",0,"{}","original"); fail(); } catch (IllegalStateException expected) { }
            try(Cursor c=db.getReadableDatabase().rawQuery("SELECT value FROM local_metadata WHERE scope=? AND key=?",new String[]{"a","receipt-revision:original"})) { assertTrue(c.moveToFirst()); JSONObject audit=new JSONObject(c.getString(0)); assertEquals(0,audit.getLong("beforeRevision")); assertEquals(1,audit.getLong("afterRevision")); }
            try { db.correctCollectedEntryError("a","batch","1",1,"RETURNED","2026-12-02","reason","correction","REFUND","bad","2026-12-02T00:00:00Z"); fail(); } catch (IllegalArgumentException expected) { }
            try { db.correctCollectedEntryError("a","batch","1",1,"RETURNED","2026-12-02","reason"," ","ENTRY_ERROR_NO_MONEY_RECEIVED","bad","2026-12-02T00:00:00Z"); fail(); } catch (IllegalArgumentException expected) { }
            db.stageEdit("a","1","{\"amount\":\"12.\"}");
            try { db.correctCollectedEntryError("a","batch","1",1,"RETURNED","2026-12-02","reason","correction","ENTRY_ERROR_NO_MONEY_RECEIVED","bad","2026-12-02T00:00:00Z"); fail(); } catch (IllegalStateException expected) { }
            assertEquals("{\"amount\":\"12.\"}",db.readStaged("a","1"));
            db.stageEdit("a","1",before); db.saveDraft("a","1",1,before,"same");
            db.correctCollectedEntryError("a","batch","1",2,"RETURNED","2026-12-02","reason","entry error","ENTRY_ERROR_NO_MONEY_RECEIVED","fix","2026-12-02T00:00:00Z");
            JSONObject corrected=new JSONObject(db.readDraft("a","1")); assertEquals("RETURNED",corrected.getString("status")); assertEquals("",corrected.getString("amount"));
            try(Cursor c=db.getReadableDatabase().rawQuery("SELECT value FROM local_metadata WHERE scope=? AND key=?",new String[]{"a","correction:fix"})) { assertTrue(c.moveToFirst()); JSONObject audit=new JSONObject(c.getString(0)); assertEquals("100",audit.getJSONObject("before").getString("amount")); assertEquals("entry error",audit.getString("correctionReason")); assertEquals(2,audit.getLong("beforeRevision")); assertEquals(3,audit.getLong("afterRevision")); }
            assertEquals(3,db.accountPendingReceiptCount("a"));
            try { db.correctCollectedEntryError("a","batch","1",3,"CANCELLED","2026-12-02","reason","other","ENTRY_ERROR_NO_MONEY_RECEIVED","again","2026-12-02T00:00:00Z"); fail(); } catch (IllegalStateException expected) { }
        } finally { if(db!=null) db.close(); Arrays.fill(key,(byte)0); context.deleteDatabase(name); }
    }
}
