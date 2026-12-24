package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Crafted bridge calls with test-only native account activation; does not prove device unlock. */
@RunWith(AndroidJUnit4.class)
public class SyntheticNativeBoundaryTest {
    private static final class FixturePlugin extends SyntheticRepositoryPlugin {
        private final Context context;
        FixturePlugin(Context context) { this.context = context; }
        @Override public Context getContext() { return context; }
    }
    private static final class Call extends PluginCall {
        JSObject result; String error; boolean resolved;
        Call(JSObject data) { super(null, "SyntheticRepository", "fixture", "fixture", data); }
        @Override public void resolve(JSObject data) { result = data; resolved = true; }
        @Override public void resolve() { resolved = true; }
        @Override public void reject(String message, String code) { error = code; }
    }
    private JSObject request(String token) { JSObject value = new JSObject(); value.put("session", token); return value; }
    private String activate(FixturePlugin plugin, boolean second) throws Exception {
        Method method = SyntheticRepositoryPlugin.class.getDeclaredMethod("activateSyntheticAccount", boolean.class); method.setAccessible(true); method.invoke(plugin, second);
        Field session = SyntheticRepositoryPlugin.class.getDeclaredField("sessionId"); session.setAccessible(true); return (String) session.get(plugin);
    }
    @Test public void craftedCallsCannotCrossScopesOrReuseLockedSessions() throws Exception {
        Context context = ApplicationProvider.getApplicationContext(); FixturePlugin plugin = new FixturePlugin(context); plugin.load();
        String a = activate(plugin, false);
        JSObject manipulated = request(a); manipulated.put("scope", "synthetic-collector-b"); manipulated.put("assignment", "batch-b");
        Call listA = new Call(manipulated); plugin.list(listA); assertTrue(listA.resolved);
        JSONArray aRows = listA.result.getJSONArray("receipts"); assertEquals(8, aRows.length()); assertEquals("0001", aRows.getJSONObject(0).getString("id"));
        Call pendingA = new Call(request(a)); plugin.getOutbox(pendingA); assertTrue(pendingA.resolved); int before = pendingA.result.getJSONArray("events").length(); assertTrue(before >= 23);
        JSObject attempted = request(a); attempted.put("id", "1001"); JSObject draft = new JSObject();
        for (String field : new String[]{"status", "amount", "commission", "date", "reason", "notes"}) draft.put(field, field.equals("status") ? "PENDING" : "");
        attempted.put("draft", draft); Call denied = new Call(attempted); plugin.stage(denied); assertEquals("LOCKED", denied.error);
        String b = activate(plugin, true);
        Call stale = new Call(request(a)); plugin.list(stale); assertEquals("LOCKED", stale.error);
        JSObject pretendA = request(b); pretendA.put("scope", "synthetic-collector"); Call listB = new Call(pretendA); plugin.list(listB); assertTrue(listB.resolved);
        JSONArray bRows = listB.result.getJSONArray("receipts"); assertEquals(3, bRows.length()); assertEquals("1001", bRows.getJSONObject(0).getString("id"));
        Call bOutbox = new Call(pretendA); plugin.getOutbox(bOutbox); assertTrue(bOutbox.resolved); assertFalse(bOutbox.result.toString().contains("0001"));
        Call logout = new Call(new JSObject()); plugin.lock(logout); assertTrue(logout.resolved);
        Call locked = new Call(request(b)); plugin.list(locked); assertEquals("LOCKED", locked.error);
        String again = activate(plugin, false); Call restored = new Call(request(again)); plugin.getOutbox(restored); assertTrue(restored.resolved); assertEquals(before, restored.result.getJSONArray("events").length());
        SharedPreferences prefs = context.getSharedPreferences("synthetic-grants", Context.MODE_PRIVATE);
        long originalExpiry = prefs.getLong("synthetic-collector.expires", 0);
        try {
            assertTrue(prefs.edit().putLong("synthetic-collector.expires", System.currentTimeMillis() - 1).commit());
            Call expired = new Call(request(again)); plugin.list(expired); assertEquals("LOCKED", expired.error);
        } finally { assertTrue(prefs.edit().putLong("synthetic-collector.expires", originalExpiry).commit()); plugin.lock(new Call(new JSObject())); }
    }
}
