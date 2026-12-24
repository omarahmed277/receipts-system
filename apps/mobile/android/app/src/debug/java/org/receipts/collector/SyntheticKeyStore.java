package org.receipts.collector;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Synthetic debug evaluation only; it is not an authentication or recovery policy. */
final class SyntheticKeyStore {
    private final String alias;
    private final SharedPreferences prefs;
    SyntheticKeyStore(Context context, String alias) {
        this.alias = alias;
        this.prefs = context.getSharedPreferences("synthetic-key-fixtures", Context.MODE_PRIVATE);
    }

    synchronized byte[] openOrCreate() throws Exception {
        return openOrCreate(true);
    }

    synchronized byte[] openOrCreate(boolean allowCreate) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        String stored = prefs.getString(alias, null);
        boolean exists = store.containsAlias(alias);
        if ((stored == null) != !exists) throw new IllegalStateException("Key material unavailable");
        if (stored != null) {
            byte[] blob = Base64.decode(stored, Base64.NO_WRAP);
            if (blob.length < 29) throw new IllegalStateException("Invalid wrapped key");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, (SecretKey) store.getKey(alias, null), new GCMParameterSpec(128, Arrays.copyOfRange(blob, 0, 12)));
            return cipher.doFinal(blob, 12, blob.length - 12);
        }
        if (!allowCreate) throw new IllegalStateException("Existing encrypted database key unavailable");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        SecretKey wrappingKey = generator.generateKey();
        byte[] key = new byte[32]; new SecureRandom().nextBytes(key);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, wrappingKey);
        byte[] iv = cipher.getIV(); byte[] wrapped = cipher.doFinal(key);
        byte[] blob = new byte[iv.length + wrapped.length]; System.arraycopy(iv, 0, blob, 0, iv.length); System.arraycopy(wrapped, 0, blob, iv.length, wrapped.length);
        if (iv.length != 12 || !prefs.edit().putString(alias, Base64.encodeToString(blob, Base64.NO_WRAP)).commit()) {
            Arrays.fill(key, (byte) 0); throw new IllegalStateException("Unable to persist wrapped key");
        }
        return key;
    }
}
