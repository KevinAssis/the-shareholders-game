package br.malhaderendas.companion;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class Vault {
    private static final String ALIAS = "malhaderendas-companion-settings";

    private static synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static String read(Context context) throws Exception {
        String json = read(context, "settings");
        JSONObject config = new JSONObject(json);
        String oldServer = "http://node.waifly.com:27230/banco";
        if (!oldServer.equals(config.optString("server"))) return json;
        String server = "http://node.waifly.com:27230/the-shareholders-game";
        config.put("server", server);
        if (oldServer.equals(config.optString("approvedHttp"))) config.put("approvedHttp", server);
        return config.toString();
    }

    static String read(Context context, String entry) throws Exception {
        String saved = context.getSharedPreferences("private", 0).getString(entry, "");
        if (saved.isEmpty()) return "{}";
        String[] parts = saved.split(":", 2);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    static String accountToken(Context context, String server) throws Exception {
        JSONObject account = new JSONObject(read(context, "account"));
        return server.equals(account.optString("server")) ? account.optString("token") : "";
    }

    static String accountId(String token) {
        int separator = token.indexOf('.');
        return separator < 0 ? "" : token.substring(0, separator);
    }

    static String accountId(Context context) throws Exception {
        JSONObject settings = new JSONObject(read(context));
        String server = settings.optString("server");
        return LocalPage.canConnect(server, settings) ? accountId(accountToken(context, server)) : "";
    }

    static void save(Context context, String settings) throws Exception {
        save(context, "settings", settings);
    }

    static void save(Context context, String entry, String settings) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        String encoded = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
            + Base64.encodeToString(cipher.doFinal(settings.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        if (!context.getSharedPreferences("private", 0).edit().putString(entry, encoded).commit()) {
            throw new IllegalStateException("Falha ao salvar a configuração.");
        }
    }
}
