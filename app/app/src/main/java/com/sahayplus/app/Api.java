package com.sahayplus.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.AtomicFile;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;

/**
 * Talks to the web app's API. Keeps the login fresh, and keeps the last copy of everything it read, so screens
 * open instantly and the day's medicines and alarms work offline. Saved copies are only touched on the main thread.
 */
final class Api {
    /** An error with a message meant for the person. Status 0 means offline. */
    static final class Failure extends Exception {
        final int status;
        Failure(int status, String message) { super(message); this.status = status; }
    }
    interface Ok<T> { void on(T value); }
    interface Err { void on(Failure e); }

    static final String HOME = "/api/home";
    static final ExecutorService io = Executors.newCachedThreadPool();
    /** Writes saved copies one at a time, so an older one never lands on top of a newer one. */
    static final ExecutorService disk = Executors.newSingleThreadExecutor();
    static final Handler main = new Handler(Looper.getMainLooper());
    private static final Map<String, JSONObject> memory = new HashMap<>();
    private static final Object refreshing = new Object();
    private static Context app;
    private static SharedPreferences prefs;
    private static File shelf;
    /** Counts sign-ins, so an answer meant for the last person is dropped. */
    private static volatile int visit;
    /** Both run on the main thread. */
    static Runnable onLoggedOut = () -> {}, onChange = () -> {};

    static void init(Context c) {
        app = c;
        prefs = c.getSharedPreferences("sahay", Context.MODE_PRIVATE);
        shelf = new File(c.getFilesDir(), "saved");
        Outbox.init(c.getFilesDir());
    }
    static Context app() { return app; }
    static SharedPreferences prefs() { return prefs; }
    static boolean loggedIn() { return prefs.contains("access"); }

    // ---- Calls from screens ----
    static <T> void run(Callable<T> work, Ok<T> ok, Err err) {
        io.execute(() -> {
            try {
                T v = work.call();
                main.post(() -> ok.on(v));
            } catch (Exception e) {
                if (!(e instanceof Failure)) Log.e("Api", "Unexpected", e);
                Failure f = e instanceof Failure ? (Failure) e : new Failure(-1, "Something went wrong. Try again.");
                main.post(() -> err.on(f));
            }
        });
    }
    static void send(String method, String path, JSONObject body, Ok<JSONObject> ok, Err err) { run(() -> json(method, path, body), ok, err); }
    static void get(String path, Ok<JSONObject> ok, Err err) { run(() -> fetch(path), ok, err); }
    /** Runs on the main thread and waits for it. Never call it from there. */
    static void onMain(Runnable r) {
        FutureTask<Void> t = new FutureTask<>(r, null);
        main.post(t);
        try { t.get(); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        catch (ExecutionException e) { throw new IllegalStateException(e.getCause()); }
    }

    // ---- Saved copies ----
    /** The last saved copy, if any, moved on to today. It's a small local file, read once. */
    static JSONObject saved(String path) {
        JSONObject o = memory.get(path);
        if (o == null) {
            File f = file(path);
            if (!loggedIn() || !f.exists()) return null;
            try { o = new JSONObject(new String(new AtomicFile(f).readFully(), StandardCharsets.UTF_8)); }
            catch (IOException | JSONException e) { return null; }
            memory.put(path, o);
        }
        if (path.equals(HOME)) Offline.today(o, Day.today());
        return o;
    }
    static JSONObject home() { return saved(HOME); }
    static String me() { return Json.str(Json.obj(home(), "user"), "id"); }
    static boolean receiver() { return Json.str(Json.obj(home(), "user"), "role").equals("care_receiver"); }
    /** The person being looked after: the receiver's own circle, or the one a caregiver has chosen. */
    static JSONObject circle() {
        List<JSONObject> all = Json.list(home(), "circles");
        JSONObject chosen = Json.byId(all, prefs.getString("circle", ""));
        if (chosen != null) return chosen;
        for (JSONObject c : all) if (Json.str(c, "status").equals("active")) return c;
        return all.isEmpty() ? null : all.get(0);
    }
    static void choose(String circle) { prefs.edit().putString("circle", circle).apply(); onChange.run(); }
    static String messages(String circle) { return "/api/messages?limit=100&care_relationship_id=" + circle; }

    private static void keep(String path, JSONObject o) {
        memory.put(path, o);
        String s = o.toString();
        File f = file(path);
        disk.execute(() -> { if (loggedIn() && (shelf.isDirectory() || shelf.mkdirs())) write(new AtomicFile(f), s); });
    }
    static void write(AtomicFile f, String s) {
        FileOutputStream out = null;
        try {
            out = f.startWrite();
            out.write(s.getBytes(StandardCharsets.UTF_8));
            f.finishWrite(out);
        } catch (IOException e) {
            Log.w("Api", "Couldn't save " + f.getBaseFile().getName(), e);
            if (out != null) f.failWrite(out);
        }
    }
    /** Shows something the person just did in the saved copies. */
    static void apply(JSONObject op) {
        JSONObject home = home();
        if (home != null) { Offline.home(home, op); keep(HOME, home); }
        String path = messages(Json.str(op, "circle"));
        JSONObject thread = Json.str(op, "kind").equals("message") ? saved(path) : null;
        if (thread != null) { Offline.messages(thread, op, me()); keep(path, thread); }
        onChange.run();
    }
    /** Sends what's waiting, then reads and saves a fresh copy. Not for the main thread. */
    static JSONObject fetch(String path) throws Failure {
        int now = visit;
        try { Outbox.flush(); } catch (Failure e) {
            if (e.status == 0 || e.status == 401) throw e;
            Log.w("Api", "Some things are still waiting: " + e.getMessage());
        }
        JSONObject o;
        int before, tries = 0;
        do { // something sent while the server was answering may be missing from its answer
            before = Outbox.sent();
            o = json("GET", path, null);
        } while (Outbox.sent() != before && ++tries < 3);
        JSONObject fresh = o;
        onMain(() -> {
            if (now != visit || !loggedIn()) return;
            for (JSONObject op : Outbox.all()) { // the server doesn't know about these yet
                if (path.equals(HOME)) Offline.home(fresh, op);
                else if (path.equals(messages(Json.str(op, "circle")))) Offline.messages(fresh, op, me());
            }
            keep(path, fresh);
            if (path.equals(HOME)) Alarms.update(app, true);
            onChange.run();
        });
        return fresh;
    }
    private static File file(String path) { return new File(shelf, path.replaceAll("[^\\w-]+", "_") + ".json"); }

    // ---- Account ----
    /** Signs in and loads today. */
    static void login(String email, String password, Ok<JSONObject> ok, Err err) {
        run(() -> {
            JSONObject s = parse(raw("POST", "/api/auth/session", "application/json",
                    utf8(Json.of("action", "login", "email", email, "password", password)), null));
            onMain(Api::forget);
            session(s);
            try { return fetch(HOME); }
            catch (Failure e) { onMain(Api::forget); throw e; }
        }, ok, err);
    }
    static void register(JSONObject account, Ok<JSONObject> ok, Err err) {
        run(() -> parse(raw("POST", "/api/auth/register", "application/json", utf8(account), null)),
                o -> login(Json.str(account, "email"), Json.str(account, "password"), ok, err), err);
    }
    /** Signs out here and now, and tells the server when it can be reached. */
    private static void logout() {
        JSONObject bye = Json.of("action", "logout", "access_token", prefs.getString("access", ""), "device", prefs.getString("device", ""));
        forget();
        io.execute(() -> {
            try { raw("POST", "/api/auth/session", "application/json", utf8(bye), null); }
            catch (Failure e) { Log.d("Api", "The server wasn't told about signing out: " + e.getMessage()); }
        });
    }
    static void signOut() { logout(); onLoggedOut.run(); }
    /** Removes everything about this person from the phone. */
    private static void forget() {
        visit++;
        prefs.edit().clear().apply();
        Outbox.clear();
        memory.clear();
        Alarms.clear(app);
        Notes.clear(app);
        disk.execute(() -> {
            File[] files = shelf.listFiles();
            if (files != null) for (File f : files) if (!f.delete()) Log.w("Api", "Couldn't delete " + f.getName());
        });
    }
    private static void session(JSONObject s) throws Failure {
        String access = Json.str(s, "access_token"), refresh = Json.str(s, "refresh_token");
        if (access.isEmpty()) throw new Failure(-1, "That server didn't answer like Sahay+ does.");
        prefs.edit().putString("access", access).putString("refresh", refresh).apply();
    }
    /** Swaps an expired token for a new one. Only one thread does it; the rest reuse the result. */
    private static void renew(String used) throws Failure {
        synchronized (refreshing) {
            String now = prefs.getString("access", "");
            if (now.isEmpty()) throw new Failure(401, "Please sign in.");
            if (!now.equals(used)) return;
            int at = visit;
            try {
                JSONObject s = parse(raw("POST", "/api/auth/session", "application/json",
                        utf8(Json.of("action", "refresh", "refresh_token", prefs.getString("refresh", ""))), null));
                if (at != visit) throw new Failure(401, "Please sign in.");
                session(s);
            } catch (Failure e) {
                // Being offline isn't a reason to sign out. When it does happen, say so: the alarms stop too.
                if (e.status == 401 && at == visit) onMain(() -> { forget(); Notes.signedOut(app); onLoggedOut.run(); });
                throw e;
            }
        }
    }

    // ---- HTTP, off the main thread ----
    private static byte[] utf8(JSONObject o) { return o.toString().getBytes(StandardCharsets.UTF_8); }
    static JSONObject json(String method, String path, JSONObject body) throws Failure {
        return parse(bytes(method, path, "application/json", body == null ? null : utf8(body)));
    }
    private static byte[] bytes(String method, String path, String type, byte[] body) throws Failure {
        String token = prefs.getString("access", "");
        try {
            return raw(method, path, type, body, token);
        } catch (Failure e) {
            if (e.status != 401 || token.isEmpty()) throw e;
            renew(token);
            return raw(method, path, type, body, prefs.getString("access", ""));
        }
    }
    /** Sends a recording as a form, with some plain values next to it. */
    static JSONObject form(String path, File f, String mime, JSONObject values) throws Failure {
        String edge = "----sahay" + System.nanoTime();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = new FileInputStream(f)) {
            for (java.util.Iterator<String> i = values.keys(); i.hasNext(); ) {
                String k = i.next();
                out.write(("--" + edge + "\r\nContent-Disposition: form-data; name=\"" + k + "\"\r\n\r\n" + Json.str(values, k) + "\r\n").getBytes(StandardCharsets.UTF_8));
            }
            out.write(("--" + edge + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + f.getName() + "\"\r\nContent-Type: " + mime + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            out.write(Json.bytes(in));
            out.write(("\r\n--" + edge + "--\r\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) { throw new Failure(-1, "Couldn't read the recording. Try again."); }
        return parse(bytes("POST", path, "multipart/form-data; boundary=" + edge, out.toByteArray()));
    }
    private static JSONObject parse(byte[] b) throws Failure {
        try { return new JSONObject(new String(b, StandardCharsets.UTF_8)); }
        catch (JSONException e) { throw new Failure(-1, "That server didn't answer like Sahay+ does."); }
    }
    private static byte[] raw(String method, String path, String type, byte[] body, String token) throws Failure {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(BuildConfig.API_URL + path).openConnection();
            c.setConnectTimeout(10_000);
            c.setReadTimeout(30_000);
            c.setUseCaches(false);
            c.setRequestMethod(method);
            c.setRequestProperty("x-client", "android");
            if (token != null && !token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                c.setRequestProperty("Content-Type", type);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) { out.write(body); }
            }
            int status = c.getResponseCode();
            if (status < 400) try (InputStream in = c.getInputStream()) { return Json.bytes(in); }
            String message = "";
            try (InputStream in = c.getErrorStream()) { if (in != null) message = new JSONObject(new String(Json.bytes(in), StandardCharsets.UTF_8)).optString("error"); }
            catch (JSONException ignored) { /* not ours, use the default */ }
            throw new Failure(status, message.isEmpty() ? "Something went wrong. Try again." : message);
        } catch (IOException e) {
            Log.w("Api", method + " failed: " + e);
            throw new Failure(0, "Can't reach Sahay+. Check your connection and try again.");
        } finally { if (c != null) c.disconnect(); }
    }

    private Api() {}
}
