package org.receipts.collector;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import net.zetetic.database.sqlcipher.SQLiteDatabase;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.UUID;

/** Synthetic debug-only fixture. Device credential plus native account choice is not real authentication. */
@CapacitorPlugin(name = "SyntheticRepository")
public class SyntheticRepositoryPlugin extends Plugin {
    private static final String ALIAS = "synthetic-collector-database-v1";
    private SyntheticEncryptedDatabase db;
    private byte[] databaseKey;
    private String scope;
    private String assignment;
    private String grantAssignment;
    private SyntheticGrantSession fixtureGrant;
    private String sessionId;
    private String activeGrantId;
    private SyntheticGrantSession grant;
    private long lastElapsed;
    private boolean initFailed;

    @Override public void load() {
        try {
            java.io.File target = getContext().getDatabasePath(SyntheticDatabaseMigration.TARGET);
            java.io.File candidate = getContext().getDatabasePath(SyntheticDatabaseMigration.CANDIDATE);
        java.io.File marker = getContext().getDatabasePath(SyntheticDatabaseMigration.MARKER);
        byte[] key = new SyntheticKeyStore(getContext(), ALIAS).openOrCreate(!target.exists() && !candidate.exists() && !marker.exists());
            try { SyntheticDatabaseMigration.prepare(getContext(), key); }
            finally { Arrays.fill(key, (byte) 0); }
        } catch (Exception failure) { initFailed = true; }
    }

    private synchronized void clearSession() {
        if (grant != null) grant.lock(); grant = null;
        if (fixtureGrant != null) fixtureGrant.lock(); fixtureGrant = null;
        scope = null; assignment = null; grantAssignment = null; sessionId = null; activeGrantId = null;
        if (db != null) db.close(); db = null;
        if (databaseKey != null) Arrays.fill(databaseKey, (byte) 0); databaseKey = null;
    }

    @Override protected void handleOnPause() { clearSession(); notifyListeners("locked", new JSObject()); }
    @Override protected void handleOnDestroy() { clearSession(); }

    private String deviceId() {
        String id = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID);
        if (id == null || id.isEmpty()) throw new SecurityException("Device unavailable");
        return id;
    }

    private synchronized String authorize(PluginCall call) {
        if (scope == null || assignment == null || db == null || grant == null || sessionId == null || !sessionId.equals(call.getString("session"))) throw new SecurityException("Locked");
        KeyguardManager manager = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (manager == null || manager.isDeviceLocked()) { clearSession(); throw new SecurityException("Locked"); }
        long now = System.currentTimeMillis(), elapsed = SystemClock.elapsedRealtime();
        SharedPreferences prefs = getContext().getSharedPreferences("synthetic-grants", Context.MODE_PRIVATE);
        String current = prefs.getString(scope + ".current", "");
        String prefix = "grant." + current + ".";
        long last = prefs.getLong(scope + ".last", 0), expires = current.isEmpty() ? prefs.getLong(scope + ".expires", 0) : prefs.getLong(prefix + "expires", 0);
        String boundDevice = current.isEmpty() ? prefs.getString(scope + ".device", "") : prefs.getString(prefix + "device", "");
        if (!current.equals(activeGrantId) || (!current.isEmpty() && (!scope.equals(prefs.getString(prefix + "account", "")) || !grantAssignment.equals(prefs.getString(prefix + "assignment", "")))) || elapsed < lastElapsed || now < last || now >= expires || !deviceId().equals(boundDevice)) {
            clearSession(); throw new SecurityException("Expired or clock changed");
        }
        lastElapsed = elapsed;
        try {
            if (!scope.equals(grant.requireScope(deviceId(), grantAssignment, elapsed))) throw new SecurityException("Scope denied");
            if (!assignment.equals(grantAssignment) && (fixtureGrant == null || !scope.equals(fixtureGrant.requireScope(deviceId(), assignment, elapsed)))) throw new SecurityException("Fixture scope denied");
        }
        catch (SecurityException denied) { clearSession(); throw denied; }
        if (!prefs.edit().putLong(scope + ".last", now).commit()) { clearSession(); throw new SecurityException("Grant storage failed"); }
        return scope;
    }

    private synchronized void activateSyntheticAccount(boolean second) throws Exception {
        clearSession();
        if (initFailed) throw new IllegalStateException("Encrypted repository unavailable");
        String selected = second ? "synthetic-collector-b" : "synthetic-collector";
        String batch = second ? "batch-b" : "batch-1";
        SharedPreferences prefs = getContext().getSharedPreferences("synthetic-grants", Context.MODE_PRIVATE);
        String current = prefs.getString(selected + ".current", ""); String prefix = "grant." + current + ".";
        long now = System.currentTimeMillis(), expiry = current.isEmpty() ? prefs.getLong(selected + ".expires", 0) : prefs.getLong(prefix + "expires", 0), last = prefs.getLong(selected + ".last", 0);
        String device = deviceId();
        if (expiry == 0 && last == 0) {
            int lifetime = getContext().getResources().getInteger(R.integer.synthetic_grant_validity_ms);
            if (lifetime <= 0) throw new IllegalStateException("Invalid synthetic grant lifetime");
            current = SyntheticTrustedGrantProvider.issue(prefs, selected, device, batch, now, lifetime); prefix = "grant." + current + "."; expiry = prefs.getLong(prefix + "expires", 0);
        } else if (now < last || now >= expiry || !device.equals(current.isEmpty() ? prefs.getString(selected + ".device", "") : prefs.getString(prefix + "device", "")) || (!current.isEmpty() && (!selected.equals(prefs.getString(prefix + "account", "")) || !batch.equals(prefs.getString(prefix + "assignment", ""))))) throw new SecurityException("Fixture grant expired");
        databaseKey = new SyntheticKeyStore(getContext(), ALIAS).openOrCreate(false);
        db = new SyntheticEncryptedDatabase(getContext(), SyntheticDatabaseMigration.TARGET, databaseKey);
        SQLiteDatabase sql = db.getWritableDatabase(); sql.beginTransaction();
        try {
            try (Cursor c = sql.rawQuery("SELECT count(*) FROM assignments WHERE scope=? AND id=?", new String[]{selected, batch})) {
                c.moveToFirst();
                if (c.getInt(0) == 0) {
                    if (!second) throw new IllegalStateException("Original assignment unavailable");
                    db.addAssignment(selected, batch, "{\"name\":\"دفعة تجريبية ثانية\"}");
                    for (int i=1;i<=3;i++) {
                        String number = "100" + i;
                        db.addReceipt(selected, number, batch, "{\"number\":\"" + number + "\",\"name\":\"متبرع تجريبي ب " + i + "\",\"expected\":\"100\"}");
                    }
                }
            }
            sql.setTransactionSuccessful();
        } finally { sql.endTransaction(); }
        scope = selected; assignment = batch; grantAssignment = batch; activeGrantId = current; sessionId = UUID.randomUUID().toString(); lastElapsed = SystemClock.elapsedRealtime();
        grant = new SyntheticGrantSession(selected, device, java.util.Collections.singleton(batch), lastElapsed, Math.addExact(lastElapsed, expiry - now));
        grant.unlockSyntheticFixture();
    }

    @PluginMethod public void unlock(PluginCall call) {
        if (call.getData().length() != 0) { call.reject("طلب غير صالح", "INVALID_REQUEST"); return; }
        clearSession();
        if (initFailed) { call.reject("تعذر فتح قاعدة البيانات؛ يلزم استعادة النسخة", "DATABASE_UNAVAILABLE"); return; }
        KeyguardManager manager = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (manager == null || !manager.isDeviceSecure()) { call.reject("أعدّ قفل شاشة الجهاز أولاً", "DEVICE_CREDENTIAL_REQUIRED"); return; }
        Intent intent = manager.createConfirmDeviceCredentialIntent("فتح النسخة التجريبية", "أكد قفل شاشة الجهاز للمتابعة");
        if (intent == null) { call.reject("تعذر فتح شاشة التحقق", "DEVICE_CREDENTIAL_REQUIRED"); return; }
        startActivityForResult(call, intent, "credentialResult");
    }

    @ActivityCallback private void credentialResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) { clearSession(); call.reject("لم يكتمل التحقق", "LOCKED"); return; }
        getActivity().runOnUiThread(() -> new AlertDialog.Builder(getActivity())
            .setTitle("اختيار حساب تجريبي")
            .setItems(new String[]{"المحصّل التجريبي أ", "المحصّل التجريبي ب"}, (dialog, which) -> {
                try {
                    completeUnlock(call, which == 1);
                } catch (SecurityException e) {
                    clearSession();
                    new AlertDialog.Builder(getActivity()).setTitle("تجديد تصريح تجريبي")
                        .setMessage("انتهى التصريح. إصدار تصريح تجريبي جديد لا يتصل بخادم المؤسسة.")
                        .setNegativeButton("إلغاء", (d, w) -> call.reject("لم يتم تجديد التصريح", "GRANT_EXPIRED"))
                        .setPositiveButton("تجديد تجريبي", (d, w) -> {
                            try {
                                String account = which == 1 ? "synthetic-collector-b" : "synthetic-collector";
                                String batch = which == 1 ? "batch-b" : "batch-1";
                                SharedPreferences prefs = getContext().getSharedPreferences("synthetic-grants", Context.MODE_PRIVATE);
                                SyntheticTrustedGrantProvider.issue(prefs, account, deviceId(), batch, System.currentTimeMillis(), getContext().getResources().getInteger(R.integer.synthetic_grant_validity_ms));
                                completeUnlock(call, which == 1);
                            } catch (Exception failure) { clearSession(); call.reject("تعذر إصدار التصريح التجريبي", "GRANT_EXPIRED"); }
                        }).setOnCancelListener(d -> call.reject("لم يتم تجديد التصريح", "GRANT_EXPIRED")).show();
                }
                catch (Exception e) { clearSession(); call.reject("تعذر فتح البيانات المحمية", "DATABASE_UNAVAILABLE"); }
            }).setOnCancelListener(dialog -> { clearSession(); call.reject("لم يتم اختيار حساب", "LOCKED"); }).show());
    }

    private void completeUnlock(PluginCall call, boolean second) throws Exception {
        activateSyntheticAccount(second);
        SharedPreferences prefs = getContext().getSharedPreferences("synthetic-grants", Context.MODE_PRIVATE);
        String current = prefs.getString(scope + ".current", "");
        long expiry = current.isEmpty() ? prefs.getLong(scope + ".expires", 0) : prefs.getLong("grant." + current + ".expires", 0);
        JSObject output = new JSObject(); output.put("account", second ? "المحصّل التجريبي ب" : "المحصّل التجريبي أ");
        output.put("session", sessionId); output.put("expiresAt", expiry);
        output.put("batchName", second ? "دفعة تجريبية ثانية" : "دفعة تجريبية — ديسمبر"); call.resolve(output);
    }

    @PluginMethod public void lock(PluginCall call) { clearSession(); call.resolve(); }

    @PluginMethod public void verifySession(PluginCall call) {
        try { authorize(call); call.resolve(); }
        catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
    }

    /** Isolated, debug-only fixture capability issued after an existing authenticated A session. */
    @PluginMethod public synchronized void openRemittanceFixture(PluginCall call) {
        try {
            String active = authorize(call);
            if (!"synthetic-collector".equals(active) || !"batch-1".equals(grantAssignment)) throw new SecurityException("Fixture unavailable");
            String fixture = "synthetic-remittance-fixture";
            SQLiteDatabase sql = db.getWritableDatabase(); sql.beginTransaction();
            try {
                boolean exists;
                try (Cursor c = sql.rawQuery("SELECT 1 FROM assignments WHERE scope=? AND id=?",new String[]{active,fixture})) { exists = c.moveToFirst(); }
                if (!exists) {
                    db.addAssignment(active,fixture,"{\"name\":\"دفعة اختبار التوريد التجريبية\"}");
                    for (int i=1;i<=4;i++) {
                        String id = "T900" + i; int amount = i * 100;
                        db.addReceipt(active,id,fixture,"{\"number\":\""+id+"\",\"name\":\"بيانات اختبار اصطناعية\",\"expected\":\""+amount+"\"}");
                        JSONObject result = new JSONObject(); result.put("status","COLLECTED"); result.put("amount",Integer.toString(amount)); result.put("commission",Integer.toString(i*10)); result.put("date","2026-12-01"); result.put("reason",""); result.put("notes","بيانات اختبار اصطناعية");
                        android.content.ContentValues values = new android.content.ContentValues(); values.put("draft",result.toString()); values.put("revision",1);
                        if (sql.update("receipts",values,"scope=? AND id=? AND assignment_id=?",new String[]{active,id,fixture}) != 1) throw new IllegalStateException();
                        android.content.ContentValues event = new android.content.ContentValues(); event.put("scope",active); event.put("operation_id",UUID.randomUUID().toString()); event.put("receipt_id",id); event.put("base_revision",0); event.put("payload",result.toString()); sql.insertOrThrow("outbox",null,event);
                    }
                }
                sql.setTransactionSuccessful();
            } finally { sql.endTransaction(); }
            SharedPreferences prefs = getContext().getSharedPreferences("synthetic-grants",Context.MODE_PRIVATE);
            String current = prefs.getString(active+".current",""); long expiry = current.isEmpty() ? prefs.getLong(active+".expires",0) : prefs.getLong("grant."+current+".expires",0);
            long now = System.currentTimeMillis(), elapsed = SystemClock.elapsedRealtime();
            if (expiry <= now) throw new SecurityException("Expired");
            fixtureGrant = new SyntheticGrantSession(active,deviceId(),java.util.Collections.singleton(fixture),elapsed,Math.addExact(elapsed,expiry-now)); fixtureGrant.unlockSyntheticFixture();
            assignment = fixture; sessionId = UUID.randomUUID().toString();
            JSObject output = new JSObject(); output.put("session",sessionId); output.put("batchName","دفعة اختبار التوريد التجريبية"); call.resolve(output);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الدفعة غير متاحة", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر إنشاء دفعة الاختبار", "FIXTURE_FAILED"); }
    }

    private void checkReceipt(String scope, String id) {
        if (id == null) throw new IllegalArgumentException();
        try (Cursor c = db.getReadableDatabase().rawQuery("SELECT 1 FROM receipts WHERE scope=? AND assignment_id=? AND id=?", new String[]{scope, assignment, id})) {
            if (!c.moveToFirst()) throw new SecurityException("Unassigned receipt");
        }
    }

    @PluginMethod public void list(PluginCall call) {
        try {
            String active = authorize(call); JSArray receipts = new JSArray();
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT r.id, r.original, r.draft, r.revision, EXISTS(SELECT 1 FROM local_receipt_claims x WHERE x.scope=r.scope AND x.receipt_id=r.id) FROM receipts r WHERE r.scope=? AND r.assignment_id=? ORDER BY r.id", new String[]{active, assignment})) {
                while (c.moveToNext()) {
                    JSObject row = new JSObject(); row.put("id", c.getString(0)); row.put("original", new JSONObject(c.getString(1)));
                    row.put("draft", c.isNull(2) ? JSONObject.NULL : new JSONObject(c.getString(2)));
                    String staged = db.readStaged(active, c.getString(0)); row.put("staged", staged == null ? JSONObject.NULL : new JSONObject(staged));
                    row.put("revision", c.getLong(3)); receipts.put(row);
                    row.put("locked", c.getInt(4) != 0);
                }
            }
            JSObject result = new JSObject(); result.put("receipts", receipts); result.put("pending", db.accountPendingReceiptCount(active)); result.put("pendingRemittances", db.accountPendingRemittanceCount(active)); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر قراءة البيانات المحمية", "READ_FAILED"); }
    }

    @PluginMethod public void stage(PluginCall call) {
        try {
            String active = authorize(call), id = call.getString("id"); JSObject draft = call.getObject("draft"); checkReceipt(active, id);
            if (draft == null || draft.length() != 6 || draft.toString().length() > 3000) throw new IllegalArgumentException();
            for (String field : new String[]{"status", "amount", "commission", "date", "reason", "notes"}) if (!(draft.opt(field) instanceof String) || draft.optString(field).length() > 500) throw new IllegalArgumentException();
            db.stageEdit(active, id, draft.toString()); call.resolve();
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الإيصال غير مسند", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر حفظ التعديلات المؤقتة", "STAGE_FAILED"); }
    }

    @PluginMethod public void getOutbox(PluginCall call) {
        try {
            String active = authorize(call); JSArray events = new JSArray();
            try (Cursor c = db.outbox(active, assignment)) { while (c.moveToNext()) {
                JSObject event = new JSObject(); event.put("operationId", c.getString(0)); event.put("receiptId", c.getString(1));
                event.put("baseRevision", c.getLong(2)); event.put("payload", new JSONObject(c.getString(3))); event.put("schemaVersion", c.getInt(4)); event.put("state", c.getString(5)); events.put(event);
            } }
            JSObject result = new JSObject(); result.put("events", events); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر قراءة قائمة المزامنة", "READ_FAILED"); }
    }

    /** Read-only eligibility inspection. No receipt can be claimed or submitted here. */
    @PluginMethod public void remittanceCandidates(PluginCall call) {
        try {
            String active = authorize(call); JSArray candidates = new JSArray();
            boolean manualPolicy = getContext().getResources().getBoolean(R.bool.synthetic_manual_reported_commission_enabled);
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT r.id,r.original,r.draft,r.revision,EXISTS(SELECT 1 FROM local_receipt_claims x WHERE x.scope=r.scope AND x.receipt_id=r.id),EXISTS(SELECT 1 FROM recoverable_edits e WHERE e.scope=r.scope AND e.receipt_id=r.id) FROM receipts r WHERE r.scope=? AND r.assignment_id=? ORDER BY r.id", new String[]{active, assignment})) {
                while (c.moveToNext()) {
                    JSONObject original = new JSONObject(c.getString(1));
                    JSONObject draft = c.isNull(2) ? null : new JSONObject(c.getString(2));
                    JSObject row = new JSObject(); row.put("id", c.getString(0)); row.put("revision", c.getLong(3));
                    row.put("eligible", SyntheticRemittanceEligibility.eligible(original, draft, manualPolicy, c.getInt(4) != 0, c.getInt(5) != 0));
                    candidates.put(row);
                }
            }
            JSObject result = new JSObject(); result.put("candidates", candidates); result.put("manualPolicy", manualPolicy); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر فحص الإيصالات", "READ_FAILED"); }
    }

    @PluginMethod public void saveRemittanceDraft(PluginCall call) {
        try {
            String active = authorize(call), id = call.getString("id");
            Integer revision = call.getInt("revision"); JSArray values = call.getArray("receiptIds");
            if (id == null || !UUID.fromString(id).toString().equals(id) || revision == null || revision < 0 || values == null || values.length() > 10000) throw new IllegalArgumentException();
            java.util.List<String> ids = new java.util.ArrayList<>();
            for (int i=0; i<values.length(); i++) {
                Object value = values.get(i); if (!(value instanceof String)) throw new IllegalArgumentException(); ids.add((String)value);
            }
            db.saveLocalRemittanceDraft(active, assignment, id, revision.longValue(), java.time.Instant.now().toString(), ids, getContext().getResources().getBoolean(R.bool.synthetic_manual_reported_commission_enabled));
            JSObject result = new JSObject(); result.put("revision",revision + 1); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الإيصال غير متاح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر حفظ مسودة التوريدة؛ تحقق من الجاهزية", "SAVE_FAILED"); }
    }

    @PluginMethod public void listRemittanceDrafts(PluginCall call) {
        try {
            String active = authorize(call); JSArray drafts = new JSArray();
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT id,revision,created_at,updated_at FROM local_remittances WHERE scope=? AND assignment_id=? AND status='DRAFT' ORDER BY created_at",new String[]{active,assignment})) {
                while (c.moveToNext()) {
                    String id = c.getString(0); JSObject item = new JSObject(); JSArray ids = new JSArray(); JSObject itemRevisions = new JSObject();
                    try (Cursor rows = db.getReadableDatabase().rawQuery("SELECT receipt_id,receipt_revision FROM local_remittance_items WHERE scope=? AND remittance_id=? ORDER BY receipt_id",new String[]{active,id})) { while (rows.moveToNext()) { ids.put(rows.getString(0)); itemRevisions.put(rows.getString(0),rows.getLong(1)); } }
                    item.put("id",id); item.put("revision",c.getLong(1)); item.put("createdAt",c.getString(2)); item.put("updatedAt",c.getString(3)); item.put("receiptIds",ids); item.put("receiptRevisions",itemRevisions); drafts.put(item);
                }
            }
            JSObject result = new JSObject(); result.put("drafts",drafts); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر قراءة مسودات التوريد", "READ_FAILED"); }
    }

    @PluginMethod public void submitRemittanceIntent(PluginCall call) {
        try {
            String active = authorize(call), id = call.getString("id"), operation = call.getString("operationId"); Integer revision = call.getInt("revision");
            if (id == null || operation == null || !UUID.fromString(id).toString().equals(id) || !UUID.fromString(operation).toString().equals(operation) || revision == null || revision < 0) throw new IllegalArgumentException();
            db.submitLocalRemittance(active,assignment,id,revision.longValue(),operation,java.time.Instant.now().toString(),getContext().getResources().getBoolean(R.bool.synthetic_manual_reported_commission_enabled),call.getObject("totals"));
            call.resolve();
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو التوريدة غير متاحة", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر حفظ التوريدة؛ راجع الإيصالات", "SUBMIT_FAILED"); }
    }

    @PluginMethod public void listPendingRemittances(PluginCall call) {
        try {
            String active = authorize(call); JSArray results = new JSArray();
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT id,snapshot FROM local_remittances WHERE scope=? AND assignment_id=? AND status='PENDING_SEND' ORDER BY updated_at",new String[]{active,assignment})) {
                while (c.moveToNext()) { JSObject row = new JSObject(); row.put("id",c.getString(0)); row.put("snapshot",new JSONObject(c.getString(1))); results.put(row); }
            }
            JSObject output = new JSObject(); output.put("remittances",results); call.resolve(output);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو انتهى التصريح", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر قراءة التوريدات", "READ_FAILED"); }
    }

    @PluginMethod public void save(PluginCall call) {
        try {
            String active = authorize(call), id = call.getString("id"), operation = call.getString("operationId");
            Integer revision = call.getInt("revision"); JSObject draft = call.getObject("draft"); checkReceipt(active, id);
            if (operation == null || !UUID.fromString(operation).toString().equals(operation) || revision == null || revision < 0 || draft == null) throw new IllegalArgumentException();
            String status = draft.optString("status", ""), amount = draft.optString("amount", ""), commission = draft.optString("commission", ""), date = draft.optString("date", ""), notes = draft.optString("notes", ""), reason = draft.optString("reason", "");
            if (!status.matches("PENDING|COLLECTED|CANCELLED|DEFERRED|RETURNED|UNCOLLECTED") || !amount.matches("([0-9]{1,30}(\\.[0-9]{1,20})?)?") || !commission.matches("([0-9]{1,30}(\\.[0-9]{1,20})?)?") || !date.matches("(\\d{4}-\\d{2}-\\d{2})?") || notes.length() > 500 || reason.length() > 500 || draft.length() != 6) throw new IllegalArgumentException();
            if (!date.isEmpty()) java.time.LocalDate.parse(date);
            String existing = db.readDraft(active,id);
            if (existing != null && "COLLECTED".equals(new JSONObject(existing).optString("status")) && !"COLLECTED".equals(status)) throw new IllegalStateException("Correction workflow required");
            db.saveDraft(active, id, revision.longValue(), draft.toString(), operation);
            JSObject result = new JSObject(); result.put("revision", revision + 1); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الإيصال غير مسند", "LOCKED"); }
        catch (IllegalStateException e) { call.reject("تغيرت النسخة؛ أعد تحميل الإيصال", "CONFLICT"); }
        catch (Exception e) { call.reject("تعذر حفظ البيانات؛ تحقق من الحقول", "SAVE_FAILED"); }
    }

    @PluginMethod public void correctEntryError(PluginCall call) {
        try {
            String active=authorize(call), id=call.getString("id"), operation=call.getString("operationId"), target=call.getString("target"), date=call.getString("date"), statusReason=call.getString("statusReason"), correctionReason=call.getString("correctionReason"), declaration=call.getString("declaration");
            Integer revision=call.getInt("revision"); checkReceipt(active,id);
            if(operation==null || !UUID.fromString(operation).toString().equals(operation) || revision==null || revision<0 || date==null || !date.matches("\\d{4}-\\d{2}-\\d{2}") || statusReason==null || statusReason.length()>500 || correctionReason==null || correctionReason.length()>500) throw new IllegalArgumentException();
            db.correctCollectedEntryError(active,assignment,id,revision.longValue(),target,date,statusReason,correctionReason,declaration,operation,java.time.Instant.now().toString());
            JSObject result=new JSObject(); result.put("revision",revision+1); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الإيصال غير مسند", "LOCKED"); }
        catch (IllegalStateException e) { call.reject("تعذر التصحيح: راجع التعديلات المؤقتة أو حالة الإيصال", "CORRECTION_BLOCKED"); }
        catch (Exception e) { call.reject("تعذر التصحيح؛ راجع التاريخ والأسباب والإقرار", "CORRECTION_FAILED"); }
    }

    @PluginMethod public void listEntryCorrections(PluginCall call) {
        try {
            String active=authorize(call), id=call.getString("id"); checkReceipt(active,id); JSArray records=new JSArray();
            try (Cursor c=db.getReadableDatabase().rawQuery("SELECT value FROM local_metadata WHERE scope=? AND key LIKE 'correction:%' ORDER BY rowid",new String[]{active})) {
                while(c.moveToNext()) { JSONObject item=new JSONObject(c.getString(0)); if(id.equals(item.optString("receiptId")) && assignment.equals(item.optString("assignmentId"))) records.put(item); }
            }
            JSObject result=new JSObject(); result.put("corrections",records); call.resolve(result);
        } catch (SecurityException e) { call.reject("الجلسة مقفلة أو الإيصال غير مسند", "LOCKED"); }
        catch (Exception e) { call.reject("تعذر قراءة سجل التصحيح", "READ_FAILED"); }
    }
}
