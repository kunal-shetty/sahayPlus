package com.sahayplus.app;

import android.util.AtomicFile;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Everything a person does: doses, messages, check-ins, SOS. Each one is saved here first, then sent in order, straight
 * away or once the phone is online. The id is made on the phone, so sending something twice does no harm.
 */
final class Outbox {
    private static final int BATCH = 40;
    /** Sends one batch at a time, so things arrive in the order they happened. */
    private static final ExecutorService line = Executors.newSingleThreadExecutor();
    private static final List<JSONObject> waiting = new ArrayList<>();
    /** What the server said no to, by id. */
    private static final Map<String, String> refused = new HashMap<>();
    private static AtomicFile file;
    private static volatile int sent;
    /** Gets the reason when the server says no. Main thread. */
    static Api.Ok<String> onRefused = why -> {};

    static void init(File dir) {
        file = new AtomicFile(new File(dir, "outbox.json"));
        if (!file.getBaseFile().exists()) return;
        try {
            JSONArray a = new JSONArray(new String(file.readFully(), StandardCharsets.UTF_8));
            for (int i = 0; i < a.length(); i++) waiting.add(a.getJSONObject(i));
        } catch (IOException | JSONException e) { Log.w("Outbox", "Couldn't read what was waiting", e); }
    }
    static List<JSONObject> all() { synchronized (waiting) { return new ArrayList<>(waiting); } }
    static int size() { synchronized (waiting) { return waiting.size(); } }
    static boolean has(String id) { return Json.byId(all(), id) != null; }
    static String refused(String id) { synchronized (waiting) { return refused.get(id); } }
    /** Grows with every batch the server took. */
    static int sent() { return sent; }
    static void clear() { synchronized (waiting) { waiting.clear(); refused.clear(); } save(); }
    private static void save() {
        String s;
        synchronized (waiting) { s = new JSONArray(waiting).toString(); }
        Api.disk.execute(() -> Api.write(file, s));
    }

    /** Records something and starts sending it. Main thread only. Gives its id. */
    static String add(String kind, String circle, Object... more) {
        JSONObject op = Json.of("id", UUID.randomUUID().toString(), "kind", kind, "circle", circle, "at", Instant.now().toString());
        for (int i = 0; i < more.length; i += 2) Json.put(op, (String) more[i], more[i + 1]);
        synchronized (waiting) { waiting.add(place(kind), op); }
        save();
        Api.apply(op);
        push();
        return Json.str(op, "id");
    }
    /** An SOS goes in front of everything but an earlier SOS and its ending. */
    private static int place(String kind) {
        if (!kind.equals("sos")) return waiting.size();
        int at = 0;
        for (int i = 0; i < waiting.size(); i++) {
            String k = Json.str(waiting.get(i), "kind");
            if (k.equals("sos") || k.equals("safe")) at = i + 1;
        }
        return at;
    }
    /** Tries now, and leaves the rest to the system, which waits for a connection even if the app is closed. */
    static void push() {
        Sync.soon(Api.app());
        Api.io.execute(() -> {
            try { flush(); } catch (Api.Failure e) { Log.d("Outbox", "Still waiting: " + e.getMessage()); }
        });
    }

    /** Sends everything that's waiting. Not for the main thread. */
    static void flush() throws Api.Failure {
        if (size() == 0) return;
        try {
            line.submit(() -> { send(); return null; }).get();
        } catch (ExecutionException e) {
            throw e.getCause() instanceof Api.Failure ? (Api.Failure) e.getCause() : new Api.Failure(-1, "Something went wrong. Try again.");
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
    private static void send() throws Api.Failure {
        for (List<JSONObject> all = all(); !all.isEmpty(); all = all()) {
            List<JSONObject> batch = all.subList(0, Math.min(BATCH, all.size()));
            JSONObject answer = Api.json("POST", "/api/sync", Json.of("items", new JSONArray(batch)));
            int done = answer.optInt("done");
            if (done <= 0) throw new Api.Failure(-1, "Something went wrong. Try again.");
            List<JSONObject> no = Json.list(answer, "refused");
            synchronized (waiting) {
                waiting.removeAll(batch.subList(0, Math.min(done, batch.size()))); // JSON objects only equal themselves
                for (JSONObject r : no) refused.put(Json.str(r, "id"), Json.str(r, "error"));
            }
            sent++;
            save();
            Api.main.post(() -> {
                Api.onChange.run();
                if (!no.isEmpty()) onRefused.on(Json.str(no.get(0), "error"));
            });
        }
    }

    private Outbox() {}
}
