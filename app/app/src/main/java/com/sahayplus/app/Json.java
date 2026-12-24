package com.sahayplus.app;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** Small helpers that make org.json pleasant. */
final class Json {
    /** of("name", "Asha", "age", 15) */
    static JSONObject of(Object... kv) {
        JSONObject o = new JSONObject();
        for (int i = 0; i < kv.length; i += 2) put(o, (String) kv[i], kv[i + 1]);
        return o;
    }
    static void put(JSONObject o, String k, Object v) {
        try { o.put(k, v == null ? JSONObject.NULL : v); } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }
    static List<JSONObject> list(JSONObject o, String key) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray a = o == null ? null : o.optJSONArray(key);
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
        return out;
    }
    /** optString turns a JSON null into "null"; this doesn't. */
    static String str(JSONObject o, String key) { return o == null || o.isNull(key) ? "" : o.optString(key); }
    static JSONObject obj(JSONObject o, String key) {
        JSONObject v = o == null ? null : o.optJSONObject(key);
        return v == null ? new JSONObject() : v;
    }
    static boolean has(JSONObject o, String key) { return o != null && o.optJSONObject(key) != null; }
    static JSONObject byId(List<JSONObject> l, String id) {
        for (JSONObject x : l) if (str(x, "id").equals(id)) return x;
        return null;
    }
    static byte[] bytes(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private Json() {}
}
