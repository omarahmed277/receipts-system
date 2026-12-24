package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.SharedPreferences;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticTrustedGrantProviderTest {
    @Test public void renewalCreatesDistinctScopedGrantWithoutChangingOldExpiry() {
        Context c = ApplicationProvider.getApplicationContext();
        SharedPreferences p = c.getSharedPreferences("synthetic-issuer-test-only", Context.MODE_PRIVATE);
        p.edit().clear().commit();
        try {
            String first = SyntheticTrustedGrantProvider.issue(p, "a", "device", "batch-a", 100, 50);
            String second = SyntheticTrustedGrantProvider.issue(p, "a", "device", "batch-a", 200, 50);
            assertNotEquals(first, second); assertEquals(150, p.getLong("grant." + first + ".expires", 0));
            assertEquals(200, p.getLong("grant." + second + ".issued", 0)); assertEquals(250, p.getLong("grant." + second + ".expires", 0));
            assertEquals("batch-a", p.getString("grant." + second + ".assignment", "")); assertEquals(second, p.getString("a.current", ""));
            try { SyntheticTrustedGrantProvider.issue(p, "a", "device", "batch-a", 199, 50); fail(); } catch (SecurityException expected) { }
            assertEquals(second, p.getString("a.current", ""));
        } finally { p.edit().clear().commit(); }
    }
}
