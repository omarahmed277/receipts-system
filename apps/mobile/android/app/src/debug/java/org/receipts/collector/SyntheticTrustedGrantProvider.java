package org.receipts.collector;

import android.content.SharedPreferences;
import java.util.UUID;

/** Debug-only simulated issuer. Call only after the native device-credential result. */
final class SyntheticTrustedGrantProvider {
    static String issue(SharedPreferences prefs, String account, String device, String assignment, long now, long duration) {
        if (account == null || device == null || assignment == null || now <= 0 || duration <= 0) throw new IllegalArgumentException();
        long last = prefs.getLong(account + ".last", 0);
        if (now < last) throw new SecurityException("Clock rollback");
        String id = UUID.randomUUID().toString(); String prefix = "grant." + id + ".";
        if (!prefs.edit().putString(prefix + "account", account).putString(prefix + "device", device)
                .putString(prefix + "assignment", assignment).putLong(prefix + "issued", now)
                .putLong(prefix + "expires", Math.addExact(now, duration)).putString(account + ".current", id)
                .putLong(account + ".last", now).commit()) throw new IllegalStateException("Grant persistence failed");
        return id;
    }
}
