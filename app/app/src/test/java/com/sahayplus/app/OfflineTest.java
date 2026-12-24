package com.sahayplus.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;

public class OfflineTest {
    private static final String NOW = "2026-12-24T03:00:00Z";
    private JSONObject home, circle, medicine;

    @Before public void setUp() {
        medicine = Json.of("id", "m", "taken", false, "skipped", false, "taken_at", null);
        circle = Json.of("id", "c", "medicines", new JSONArray().put(medicine), "wellness", null, "sos", null, "check", null, "unread", 3);
        home = Json.of("date", "2026-12-24", "circles", new JSONArray().put(circle));
    }
    private void act(String kind, String at, Object... more) {
        JSONObject op = Json.of("id", "op", "kind", kind, "circle", "c", "at", at);
        for (int i = 0; i < more.length; i += 2) Json.put(op, (String) more[i], more[i + 1]);
        Offline.home(home, op);
    }
    private String dose() { return medicine.optBoolean("taken") ? "taken" : medicine.optBoolean("skipped") ? "skipped" : "open"; }

    @Test public void dosesFollowTheServersRules() {
        act("dose", NOW, "medication_id", "m", "taken", true);
        assertEquals("taken", dose());
        assertEquals(NOW, Json.str(medicine, "taken_at"));
        act("dose", NOW, "medication_id", "m", "taken", false, "undo", true);
        assertEquals("open", dose());
        act("dose", NOW, "medication_id", "m", "taken", false, "undo", true);
        assertEquals("undoing twice is not a skip", "open", dose());
        act("dose", NOW, "medication_id", "m", "taken", false);
        assertEquals("skipped", dose());
    }

    @Test public void yesterdaysDoseDoesNotCountToday() {
        act("dose", "2026-12-23T03:00:00Z", "medication_id", "m", "taken", true);
        act("wellness", "2026-12-23T03:00:00Z", "level", "great");
        assertEquals("open", dose());
        assertFalse(Json.has(circle, "wellness"));
    }

    @Test public void aNewDayStartsOpen() {
        act("dose", NOW, "medication_id", "m", "taken", true);
        act("sos", NOW);
        assertFalse(Offline.today(home, "2026-12-24"));
        assertTrue(Offline.today(home, "2026-12-25"));
        assertEquals("open", dose());
        assertTrue("an open SOS stays open", Json.has(circle, "sos"));
    }

    @Test public void helpAndChecks() {
        act("sos", NOW);
        assertEquals("op", Json.str(Json.obj(circle, "sos"), "id"));
        act("safe", NOW);
        assertFalse(Json.has(circle, "sos"));
        act("check", NOW);
        act("check_alert", NOW, "check_id", "op");
        assertEquals("escalating", Json.str(Json.obj(circle, "check"), "status"));
        act("check_ok", NOW, "check_id", "op");
        act("check_alert", NOW, "check_id", "op");
        assertFalse(Json.has(circle, "check"));
        act("read", NOW);
        assertEquals(0, circle.optInt("unread"));
    }

    @Test public void aWaitingMessageIsShownOnce() {
        JSONObject thread = Json.of("messages", new JSONArray().put(Json.of("id", "old", "text", "Hi")));
        JSONObject op = Json.of("id", "new", "kind", "message", "text", "Call me", "at", NOW);
        Offline.messages(thread, op, "me");
        Offline.messages(thread, op, "me");
        assertEquals(2, Json.list(thread, "messages").size());
        assertEquals("Call me", Json.str(Json.list(thread, "messages").get(0), "text"));
    }
}
