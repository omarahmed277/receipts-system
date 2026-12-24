package org.receipts.collector;

import android.content.Context;
import android.database.Cursor;
import java.io.File;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import net.zetetic.database.sqlcipher.SQLiteDatabase;

/** Debug-only migration. The plaintext source is retained as a recovery copy. */
final class SyntheticDatabaseMigration {
    static final String SOURCE = "synthetic-ui.db";
    static final String TARGET = "synthetic-ui.encrypted.db";
    static final String CANDIDATE = "synthetic-ui.encrypted.candidate";
    static final String MARKER = "synthetic-ui.encrypted.activated";
    private static final String[] TABLES = {"assignments", "receipts", "remittance_drafts", "outbox", "local_metadata"};

    static synchronized void prepare(Context context, byte[] key) throws Exception {
        prepare(context, key, null);
    }

    /** Optional hook is package-private for synthetic crash tests only. */
    static synchronized void prepare(Context context, byte[] key, Runnable afterSync) throws Exception {
        System.loadLibrary("sqlcipher");
        File source = context.getDatabasePath(SOURCE), target = context.getDatabasePath(TARGET), candidate = context.getDatabasePath(CANDIDATE), marker = context.getDatabasePath(MARKER);
        if (target.exists()) { validateCipher(target, key); recordActivation(marker); return; }
        if (marker.exists()) throw new IllegalStateException("Activated encrypted database is missing; recovery required");
        if (!source.isFile()) throw new IllegalStateException("Source database unavailable");
        if (!candidate.exists()) {
            SQLiteDatabase plain = SQLiteDatabase.openDatabase(source.getAbsolutePath(), new byte[0], null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.CREATE_IF_NECESSARY, (database, error) -> { throw new IllegalStateException("Source database error", error); }, null);
            try {
                if (plain.getVersion() != 3) throw new IllegalStateException("Unexpected source version");
                plain.execSQL("ATTACH DATABASE ? AS encrypted KEY ?", new Object[]{candidate.getAbsolutePath(), key});
                try (Cursor c = plain.rawQuery("SELECT sqlcipher_export('encrypted')", new String[]{})) { if (!c.moveToFirst()) throw new IllegalStateException("Export failed"); }
                plain.execSQL("PRAGMA encrypted.user_version = 3");
                plain.execSQL("DETACH DATABASE encrypted");
            } finally { plain.close(); }
        }
        verifyCopy(source, candidate, key);
        try (RandomAccessFile sync = new RandomAccessFile(candidate, "rw")) { sync.getFD().sync(); }
        if (afterSync != null) afterSync.run();
        Files.move(candidate.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE);
        validateCipher(target, key);
        recordActivation(marker);
    }

    private static void recordActivation(File marker) throws Exception {
        if (marker.isFile()) return;
        try (RandomAccessFile file = new RandomAccessFile(marker, "rw")) { file.write(1); file.getFD().sync(); }
    }

    private static void validateCipher(File target, byte[] key) {
        SQLiteDatabase db = SQLiteDatabase.openDatabase(target.getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READONLY, (database, error) -> { throw new IllegalStateException("Encrypted database error", error); }, null);
        try { if ((db.getVersion() != 3 && db.getVersion() != 4 && db.getVersion() != 5) || !db.isDatabaseIntegrityOk()) throw new IllegalStateException("Encrypted database integrity failed"); }
        finally { db.close(); }
    }

    private static void verifyCopy(File source, File target, byte[] key) {
        android.database.sqlite.SQLiteDatabase plain = android.database.sqlite.SQLiteDatabase.openDatabase(source.getAbsolutePath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY, database -> { throw new IllegalStateException("Source database error"); });
        SQLiteDatabase encrypted = SQLiteDatabase.openDatabase(target.getAbsolutePath(), key, null, SQLiteDatabase.OPEN_READONLY, (database, error) -> { throw new IllegalStateException("Encrypted database error", error); }, null);
        try {
            if (plain.getVersion() != encrypted.getVersion() || !encrypted.isDatabaseIntegrityOk()) throw new IllegalStateException("Migration integrity failed");
            for (String table : TABLES) {
                try (Cursor a = plain.rawQuery("SELECT * FROM " + table + " ORDER BY rowid", null);
                     Cursor b = encrypted.rawQuery("SELECT * FROM " + table + " ORDER BY rowid", new String[]{})) {
                    if (a.getCount() != b.getCount() || a.getColumnCount() != b.getColumnCount()) throw new IllegalStateException("Migration count mismatch");
                    while (a.moveToNext()) {
                        if (!b.moveToNext()) throw new IllegalStateException("Migration row mismatch");
                        for (int i = 0; i < a.getColumnCount(); i++) if (!java.util.Objects.equals(a.getString(i), b.getString(i))) throw new IllegalStateException("Migration value mismatch");
                    }
                }
            }
        } finally { plain.close(); encrypted.close(); }
    }
}
