package org.receipts.collector;

import static org.junit.Assert.*;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Exercises the actual JS bridge; native test reflection replaces device credential only in this test. */
@RunWith(AndroidJUnit4.class)
public class SyntheticBridgeIsolationTest {
    private String evaluate(WebView view, String javascript) throws Exception {
        CountDownLatch latch = new CountDownLatch(1); AtomicReference<String> output = new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> view.evaluateJavascript(javascript, value -> { output.set(value); latch.countDown(); }));
        assertTrue("JavaScript response timed out", latch.await(10, TimeUnit.SECONDS)); return output.get();
    }

    private String bridgeCall(WebView view, String expression) throws Exception {
        evaluate(view, "window.__scopeCheck='pending'; " + expression + ".then(x=>window.__scopeCheck=JSON.stringify(x)).catch(e=>window.__scopeCheck='ERROR:'+e.code); 'started'");
        for (int i=0;i<50;i++) {
            String result = evaluate(view, "window.__scopeCheck");
            if (result != null && !result.equals("\"pending\"")) return result;
            Thread.sleep(100);
        }
        throw new AssertionError("Bridge call timed out");
    }

    @Test public void nativeSessionControlsBridgeScopeAndRejectsStaleCapabilities() throws Exception {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            AtomicReference<MainActivity> activity = new AtomicReference<>(); scenario.onActivity(activity::set);
            MainActivity screen = activity.get(); WebView web = screen.getBridge().getWebView();
            for (int i=0;i<50;i++) { if ("true".equals(evaluate(web, "!!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SyntheticRepository)"))) break; Thread.sleep(100); }
            SyntheticRepositoryPlugin plugin = (SyntheticRepositoryPlugin) screen.getBridge().getPlugin("SyntheticRepository").getInstance();
            Method activate = SyntheticRepositoryPlugin.class.getDeclaredMethod("activateSyntheticAccount", boolean.class); activate.setAccessible(true);
            Field session = SyntheticRepositoryPlugin.class.getDeclaredField("sessionId"); session.setAccessible(true);
            activate.invoke(plugin, false); String tokenA = (String) session.get(plugin);
            String listA = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.list({session:'" + tokenA + "',scope:'synthetic-collector-b',assignment:'batch-b'})");
            assertTrue(listA.contains("0001")); assertFalse(listA.contains("1001"));
            String denied = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.stage({session:'" + tokenA + "',id:'1001',draft:{status:'PENDING',amount:'',commission:'',date:'',reason:'',notes:''}})");
            assertTrue(denied.contains("ERROR:LOCKED"));
            String fixture = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.openRemittanceFixture({session:'" + tokenA + "'})");
            assertFalse(fixture.contains("ERROR:")); String fixtureToken = (String) session.get(plugin);
            String draftId = java.util.UUID.randomUUID().toString();
            String saved = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.saveRemittanceDraft({session:'" + fixtureToken + "',id:'" + draftId + "',revision:0,receiptIds:['T9002']})");
            assertTrue(saved.contains("revision"));
            activate.invoke(plugin, true); String tokenB = (String) session.get(plugin);
            assertTrue(bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.openRemittanceFixture({session:'" + tokenB + "'})").contains("ERROR:LOCKED"));
            assertTrue(bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.list({session:'" + tokenA + "'})").contains("ERROR:LOCKED"));
            String listB = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.list({session:'" + tokenB + "',scope:'synthetic-collector'})");
            assertTrue(listB.contains("1001")); assertFalse(listB.contains("0001"));
            String outboxB = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.getOutbox({session:'" + tokenB + "',scope:'synthetic-collector'})");
            assertFalse(outboxB.contains("0001")); assertFalse(outboxB.contains("0007"));
            String candidatesB = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.remittanceCandidates({session:'" + tokenB + "',scope:'synthetic-collector',assignment:'batch-1'})");
            assertTrue(candidatesB.contains("1001")); assertFalse(candidatesB.contains("0001"));
            String draftsB = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.listRemittanceDrafts({session:'" + tokenB + "',scope:'synthetic-collector'})");
            assertFalse(draftsB.contains("0001")); assertFalse(draftsB.contains(draftId));
            String submitOther = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.submitRemittanceIntent({session:'" + tokenB + "',scope:'synthetic-collector',id:'" + draftId + "',revision:1,operationId:'" + java.util.UUID.randomUUID() + "',totals:{gross:'200',reportedCommission:'20',provisionalNet:'180'}})");
            assertTrue(submitOther.contains("ERROR:"));
            String badDraft = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.saveRemittanceDraft({session:'" + tokenB + "',scope:'synthetic-collector',id:'" + java.util.UUID.randomUUID() + "',revision:0,receiptIds:['0001']})");
            assertTrue(badDraft.contains("ERROR:"));
            String badCorrection = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.correctEntryError({session:'" + tokenB + "',id:'0001',revision:1,target:'RETURNED',date:'2026-12-02',statusReason:'test',correctionReason:'test',declaration:'ENTRY_ERROR_NO_MONEY_RECEIVED',operationId:'" + java.util.UUID.randomUUID() + "'})");
            assertTrue(badCorrection.contains("ERROR:LOCKED"));
            bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.lock()");
            assertTrue(bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.list({session:'" + tokenB + "'})").contains("ERROR:LOCKED"));
            activate.invoke(plugin, false); String again = (String) session.get(plugin);
            String outboxA = bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.getOutbox({session:'" + again + "'})");
            assertTrue(outboxA.contains("0001")); assertTrue(outboxA.contains("0007"));
            long now = android.os.SystemClock.elapsedRealtime();
            String device = android.provider.Settings.Secure.getString(screen.getContentResolver(), android.provider.Settings.Secure.ANDROID_ID);
            SyntheticGrantSession expired = new SyntheticGrantSession("synthetic-collector", device, java.util.Collections.singleton("batch-1"), now - 2, now - 1);
            expired.unlockSyntheticFixture();
            Field grant = SyntheticRepositoryPlugin.class.getDeclaredField("grant"); grant.setAccessible(true); grant.set(plugin, expired);
            assertTrue(bridgeCall(web, "window.Capacitor.Plugins.SyntheticRepository.list({session:'" + again + "'})").contains("ERROR:LOCKED"));
        }
    }
}
