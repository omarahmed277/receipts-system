package org.receipts.collector;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** Synthetic in-memory policy fixture only; it does not verify a signed grant or unlock a device. */
final class SyntheticGrantSession {
    private final String subject;
    private final String device;
    private final Set<String> assignments;
    private final long expiresAt;
    private long lastObserved;
    private boolean unlocked;

    SyntheticGrantSession(String subject, String device, Set<String> assignments, long issuedAt, long expiresAt) {
        if (subject == null || subject.isEmpty() || device == null || device.isEmpty() || issuedAt < 0 || expiresAt <= issuedAt) throw new IllegalArgumentException();
        this.subject = subject; this.device = device;
        this.assignments = Collections.unmodifiableSet(new HashSet<>(assignments));
        this.lastObserved = issuedAt; this.expiresAt = expiresAt;
    }

    void unlockSyntheticFixture() { unlocked = true; }
    void lock() { unlocked = false; }

    String requireScope(String requestedDevice, String assignment, long monotonicNow) {
        if (monotonicNow < lastObserved) { unlocked = false; throw new SecurityException("Clock rollback"); }
        lastObserved = monotonicNow;
        if (!unlocked || monotonicNow >= expiresAt || !device.equals(requestedDevice) || !assignments.contains(assignment)) throw new SecurityException("Fixture grant denied");
        return subject;
    }
}
