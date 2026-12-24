package org.receipts.collector;

import static org.junit.Assert.*;
import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.FixMethodOrder;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;

/** Run seed and verify in separate instrumentation processes; synthetic data only. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class CollectorRestartTest {
    private static final String NAME = "collector-synthetic-restart.db";

    @Test public void testASeed() {
        Context context = ApplicationProvider.getApplicationContext();
        context.deleteDatabase(NAME);
        try (CollectorDatabase db = new CollectorDatabase(context, NAME)) {
            db.addAssignment("synthetic", "assignment", "{}");
            db.addReceipt("synthetic", "0007", "assignment", "{}");
            db.saveDraft("synthetic", "0007", 0, "offline synthetic draft", "offline-op");
        }
    }

    @Test public void testBVerify() {
        Context context = ApplicationProvider.getApplicationContext();
        try (CollectorDatabase db = new CollectorDatabase(context, NAME)) {
            assertEquals("offline synthetic draft", db.readDraft("synthetic", "0007"));
            assertEquals(1, db.pendingCount("synthetic"));
            assertEquals("offline-op", db.pendingOperationIds("synthetic").get(0));
        }
    }

    @Test public void testCCleanup() {
        ApplicationProvider.getApplicationContext().deleteDatabase(NAME);
    }
}
