package com.sahayplus.app;

import android.content.Context;

import org.json.JSONObject;

/** "Are you okay?", asked after a hard jolt. No answer in five minutes, and the caregivers are told. Main thread only. */
final class Check {
    static final long WAIT = 5 * Day.MINUTE;
    private static final String ID = "check_id", AT = "check_at", TOLD = "check_told";

    static String id() { return Api.prefs().getString(ID, ""); }
    static boolean open() { return !id().isEmpty(); }
    /** The caregivers have been told there was no answer. */
    static boolean told() { return Api.prefs().getBoolean(TOLD, false); }
    static long ends() { return Api.prefs().getLong(AT, 0) + WAIT; }

    static void start(Context c) {
        JSONObject circle = Api.circle();
        if (open() || !Api.receiver() || circle == null) return;
        String id = Outbox.add("check", Json.str(circle, "id"));
        Api.prefs().edit().putString(ID, id).putLong(AT, System.currentTimeMillis()).putBoolean(TOLD, false).apply();
        Alarms.setCheck(c, ends());
        Notes.check(c);
    }
    static void ok(Context c) {
        if (!open()) return;
        String id = id();
        Api.prefs().edit().remove(ID).remove(AT).remove(TOLD).apply();
        Alarms.setCheck(c, 0);
        Notes.endCheck(c);
        if (Api.circle() != null) Outbox.add("check_ok", Json.str(Api.circle(), "id"), "check_id", id);
    }
    /** Time is up. */
    static void over(Context c) {
        if (!open() || told() || Api.circle() == null) return;
        if (System.currentTimeMillis() < ends()) { Alarms.setCheck(c, ends()); return; }
        Api.prefs().edit().putBoolean(TOLD, true).apply();
        Outbox.add("check_alert", Json.str(Api.circle(), "id"), "check_id", id());
    }
    /** After a restart, which loses the alarm. */
    static void restore(Context c) { if (open() && !told()) Alarms.setCheck(c, Math.max(ends(), System.currentTimeMillis() + 1_000)); }

    private Check() {}
}
