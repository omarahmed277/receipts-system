package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.database.Cursor;
import android.os.Process;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.Collections;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticRemittanceCrashTest {
    private static final String ALIAS = "synthetic-remittance-crash-test-only", NAME = "synthetic-remittance-crash-test.db";
    private void optIn() { Assume.assumeTrue("yes".equals(InstrumentationRegistry.getArguments().getString("allowSyntheticKill"))); }
    @Test public void commitAndKill() throws Exception {
        optIn(); Context context=ApplicationProvider.getApplicationContext(); assertFalse(context.getDatabasePath(NAME).exists());
        byte[] key=new SyntheticKeyStore(context,ALIAS).openOrCreate(); System.loadLibrary("sqlcipher");
        SyntheticEncryptedDatabase db=new SyntheticEncryptedDatabase(context,NAME,key,true);
        db.addAssignment("a","batch","{}"); db.addReceipt("a","1","batch","{\"expected\":\"500\"}");
        db.saveDraft("a","1",0,"{\"status\":\"COLLECTED\",\"date\":\"2026-12-01\",\"amount\":\"500\",\"commission\":\"30\"}","edit");
        db.saveLocalRemittanceDraft("a","batch","r",0,"2026-12-01T00:00:00Z",Collections.singletonList("1"),true);
        org.json.JSONObject totals=new org.json.JSONObject().put("gross","500").put("reportedCommission","30").put("provisionalNet","470");
        db.submitLocalRemittance("a","batch","r",1,"op","2026-12-01T00:01:00Z",true,totals);
        Process.killProcess(Process.myPid()); fail("Expected process death");
    }
    @Test public void verify() throws Exception {
        optIn(); Context context=ApplicationProvider.getApplicationContext(); byte[] key=new SyntheticKeyStore(context,ALIAS).openOrCreate(false); System.loadLibrary("sqlcipher");
        try (SyntheticEncryptedDatabase db=new SyntheticEncryptedDatabase(context,NAME,key)) {
            assertTrue(db.getReadableDatabase().isDatabaseIntegrityOk());
            try (Cursor c=db.getReadableDatabase().rawQuery("SELECT snapshot,(SELECT count(*) FROM local_receipt_claims),(SELECT count(*) FROM local_remittance_outbox) FROM local_remittances WHERE scope='a' AND id='r'",new String[]{})) {
                assertTrue(c.moveToFirst()); assertEquals(1,c.getInt(1)); assertEquals(1,c.getInt(2));
                assertEquals("470",new org.json.JSONObject(c.getString(0)).getJSONObject("provisionalTotals").getString("provisionalNet"));
            }
            try { db.stageEdit("a","1","{}"); fail(); } catch (IllegalStateException expected) { }
        } finally { Arrays.fill(key,(byte)0); }
    }
    @Test public void cleanup() throws Exception {
        optIn(); Context context=ApplicationProvider.getApplicationContext(); context.deleteDatabase(NAME);
        context.getSharedPreferences("synthetic-key-fixtures",Context.MODE_PRIVATE).edit().remove(ALIAS).commit();
        KeyStore store=KeyStore.getInstance("AndroidKeyStore"); store.load(null); if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
    }
}
