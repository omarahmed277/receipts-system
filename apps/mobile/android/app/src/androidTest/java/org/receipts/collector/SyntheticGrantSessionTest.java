package org.receipts.collector;

import static org.junit.Assert.*;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.Collections;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class SyntheticGrantSessionTest {
    @Test public void fixtureDeniesCrossAssignmentLockExpiryAndRollback() {
        SyntheticGrantSession a = new SyntheticGrantSession("synthetic-a", "device-a", Collections.singleton("assignment-a"), 100, 200);
        SyntheticGrantSession b = new SyntheticGrantSession("synthetic-b", "device-a", Collections.singleton("assignment-b"), 100, 200);
        a.unlockSyntheticFixture(); b.unlockSyntheticFixture();
        assertEquals("synthetic-a", a.requireScope("device-a", "assignment-a", 110));
        assertThrows(SecurityException.class, () -> a.requireScope("device-a", "assignment-b", 111));
        assertThrows(SecurityException.class, () -> b.requireScope("device-a", "assignment-a", 111));
        assertThrows(SecurityException.class, () -> a.requireScope("device-b", "assignment-a", 112));
        a.lock(); assertThrows(SecurityException.class, () -> a.requireScope("device-a", "assignment-a", 113));
        b.unlockSyntheticFixture(); assertThrows(SecurityException.class, () -> b.requireScope("device-a", "assignment-b", 200));
        SyntheticGrantSession rollback = new SyntheticGrantSession("synthetic-a", "device-a", Collections.singleton("assignment-a"), 100, 200);
        rollback.unlockSyntheticFixture(); rollback.requireScope("device-a", "assignment-a", 150);
        assertThrows(SecurityException.class, () -> rollback.requireScope("device-a", "assignment-a", 149));
        assertThrows(SecurityException.class, () -> rollback.requireScope("device-a", "assignment-a", 151));
    }
}
