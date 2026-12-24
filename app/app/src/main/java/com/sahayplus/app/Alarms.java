package com.sahayplus.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import org.json.JSONObject;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Medicine alarms. The receiver's phone rings when a dose is due and reports it when it's late; a caregiver's phone
 * looks a little later, in case the receiver's is off. The server tells every caregiver only once.
 * One system alarm is set at a time, for the next moment something changes. All of this runs on the main thread.
 */
public class Alarms extends BroadcastReceiver {
    private static final String WAKE = "com.sahayplus.app.WAKE", TAKEN = "com.sahayplus.app.TAKEN", SNOOZE = "com.sahayplus.app.SNOOZE";
    static final String CHECK = "com.sahayplus.app.CHECK";
    private static final String STATE = "alarms";

    /** Shows or stops what's due, reports what's late, and sets the next alarm. `fresh` means today just came from the server. */
    static void update(Context c, boolean fresh) {
        JSONObject home = Api.home();
        if (home == null) { set(c, 0, false); return; }
        long now = System.currentTimeMillis(), next = 0;
        boolean receiver = Api.receiver();
        for (JSONObject circle : Json.list(home, "circles")) {
            if (!Json.str(circle, "status").equals("active")) continue;
            if (receiver || fresh) report(circle, now, receiver ? Doses.LATE : Doses.CHECK);
            next = Doses.sooner(next, now, receiver ? Doses.wake(circle, now, Alarms::quietUntil) : Doses.check(circle, now));
        }
        if (receiver) Notes.medicine(c, due(), now);
        set(c, next, receiver);
    }
    /** The medicine the receiver should be reminded of right now, or null. */
    static JSONObject due() {
        return Api.receiver() ? Doses.due(Api.circle(), System.currentTimeMillis(), Alarms::quietUntil) : null;
    }
    static long at(JSONObject medicine) { return Doses.at(medicine, Day.of(System.currentTimeMillis())); }
    static Doses.Stage stage(JSONObject medicine) {
        return Doses.stage(System.currentTimeMillis(), at(medicine), quietUntil(Json.str(medicine, "id")));
    }

    // ---- What has been snoozed and reported today ----
    private static JSONObject state() {
        JSONObject s;
        try { s = new JSONObject(Api.prefs().getString(STATE, "{}")); } catch (org.json.JSONException e) { s = new JSONObject(); }
        return Json.str(s, "date").equals(Day.today()) ? s : Json.of("date", Day.today(), "quiet", new JSONObject(), "reported", new JSONObject());
    }
    private static long quietUntil(String medicine) { return Json.obj(state(), "quiet").optLong(medicine); }
    private static void quiet(Context c, String medicine, long until) {
        JSONObject s = state();
        Json.put(Json.obj(s, "quiet"), medicine, until);
        Api.prefs().edit().putString(STATE, s.toString()).apply();
        update(c, false);
        Api.onChange.run();
    }
    static void snooze(Context c, String medicine) { quiet(c, medicine, System.currentTimeMillis() + Doses.SNOOZE * Day.MINUTE); }
    /** No more ringing today. The dose stays open, so caregivers still hear if it's not taken. */
    static void dismiss(Context c, String medicine) { quiet(c, medicine, Long.MAX_VALUE); }
    private static void report(JSONObject circle, long now, int after) {
        for (JSONObject m : Doses.late(circle, now, after)) {
            JSONObject s = state(), reported = Json.obj(s, "reported");
            String id = Json.str(m, "id");
            if (reported.optBoolean(id)) continue;
            Json.put(reported, id, true);
            Api.prefs().edit().putString(STATE, s.toString()).apply();
            Outbox.add("missed", Json.str(circle, "id"), "medication_id", id);
        }
    }
    static void take(Context c, JSONObject circle, String medicine) { mark(c, circle, medicine, true, false); }
    /** Taken, or not: `undo` makes it due again, otherwise it's skipped on purpose. */
    static void mark(Context c, JSONObject circle, String medicine, boolean taken, boolean undo) {
        Outbox.add("dose", Json.str(circle, "id"), "medication_id", medicine, "taken", taken, "undo", undo);
        update(c, false);
    }

    // ---- The system's alarm clock ----
    private static PendingIntent intent(Context c, String action) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Alarms.class).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** A button on the medicine notification. The request code keeps one medicine's button from changing another's. */
    static PendingIntent button(Context c, boolean taken, String medicine) {
        Intent i = new Intent(c, Alarms.class).setAction(taken ? TAKEN : SNOOZE).putExtra("id", medicine).putExtra("day", Day.today());
        return PendingIntent.getBroadcast(c, medicine.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** False on Android 12 when the person has switched exact alarms off. */
    static boolean exact(Context c) { return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms(); }
    private static void set(Context c, long at, boolean ring) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        PendingIntent wake = intent(c, WAKE);
        if (at == 0) a.cancel(wake);
        else if (ring && exact(c)) a.setAlarmClock(new AlarmManager.AlarmClockInfo(at, Notes.open(c, "home")), wake);
        else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake);
    }
    /** For the five minutes someone has to answer "Are you okay?". 0 cancels it. */
    static void setCheck(Context c, long at) {
        AlarmManager a = c.getSystemService(AlarmManager.class);
        PendingIntent over = intent(c, CHECK);
        if (at == 0) a.cancel(over);
        else if (exact(c)) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, over);
        else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, over);
    }
    static void clear(Context c) { set(c, 0, false); setCheck(c, 0); }

    @Override public void onReceive(Context c, Intent i) {
        if (!Api.loggedIn()) return;
        String action = String.valueOf(i.getAction()), id = String.valueOf(i.getStringExtra("id"));
        boolean today = Day.today().equals(i.getStringExtra("day"));
        switch (action) {
            case TAKEN: // yesterday's notification must not mark today's dose
                if (today && Api.circle() != null) take(c, Api.circle(), id); else update(c, false);
                break;
            case SNOOZE: if (today) snooze(c, id); else update(c, false); break;
            case CHECK: Check.over(c); break;
            default: Check.restore(c); update(c, false); // also after a restart, an update or a new time, which lose or move alarms
        }
        // Whatever is waiting goes out, and today is read again, without holding the system up
        PendingResult wait = goAsync();
        AtomicBoolean done = new AtomicBoolean();
        Runnable finish = () -> { if (!done.getAndSet(true)) wait.finish(); };
        Api.main.postDelayed(finish, 8_000);
        Api.io.execute(() -> {
            try { Api.fetch(Api.HOME); } catch (Api.Failure e) { Log.d("Alarms", "Using the saved copy: " + e.getMessage()); }
            Api.main.post(finish);
        });
    }
}
