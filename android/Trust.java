package studio.director.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

// No PIN, message, attachment or session cookie is written to disk.
final class Trust {
    private static final String ALIAS="director.phone.v1";
    private final SharedPreferences prefs;
    Trust(Context app){prefs=app.getSharedPreferences("computer",Context.MODE_PRIVATE);}
    private KeyStore store() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);return ks;
    }
    void save(Link l)throws Exception {
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,gen.generateKey());
        byte[] data=new JSONObject().put("qr",l.qr).put("token",l.token).toString().getBytes(StandardCharsets.UTF_8);
        if(!prefs.edit().remove("pc").remove("phone").remove("nonce").putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP))
            .putString("data",Base64.encodeToString(c.doFinal(data),Base64.NO_WRAP)).commit())throw new IOException();
    }
    Link load()throws Exception {
        if(!prefs.contains("data"))return null;
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,(SecretKey)store().getKey(ALIAS,null),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
        JSONObject record=new JSONObject(new String(c.doFinal(Base64.decode(prefs.getString("data",""),Base64.NO_WRAP)),StandardCharsets.UTF_8));
        Link l=new Link(record.getString("qr"),false);l.token=record.getString("token");return l;
    }
    // Addresses only. The HTTPS fingerprint and pairing credential remain AndroidKeyStore protected.
    void loadRoute(Link l){l.configure(prefs.getString("pc",""),prefs.getString("nonce",""));}
    void route(Link l,JSONObject route){
        String pc=route==null?"":route.optString("pc"),nonce=route==null?"":route.optString("nonce");
        if(pc.equals(l.pc)&&nonce.equals(l.nonce))return;
        l.configure(pc,nonce);prefs.edit().putString("pc",l.pc).putString("nonce",l.nonce).apply();
    }
    void clear()throws Exception {
        store().deleteEntry(ALIAS);
        if(!prefs.edit().clear().commit())throw new IOException();
    }
}
