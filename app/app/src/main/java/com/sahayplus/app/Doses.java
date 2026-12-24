package com.sahayplus.app;

import org.json.JSONObject;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** When a medicine should ring, and when it counts as late. Only sums: Alarms.java does the ringing. */
final class Doses {
    /** Minutes after its time. LATE and the server's MISSED_AFTER_MIN are the same. */
    static final int LATE = 15, CHECK = 30, SNOOZE = 10, WINDOW = 180;
    private static final int RING = 2, RING_LOUD = 5;

    /** How a medicine asks for attention right now. */
    enum Stage { NONE, QUIET, GENTLE, LOUD }
    /** Until when a medicine was told to be quiet, or 0. */
    interface Quiet { long until(String medicineId); }

    static long at(JSONObject medicine, LocalDate day) { return Day.at(day, Json.str(medicine, "time")); }

    /** Still to be taken on that day. One added after its time starts tomorrow. */
    static boolean open(JSONObject medicine, LocalDate day, LocalDate today) {
        if (day.equals(today) && (medicine.optBoolean("taken") || medicine.optBoolean("skipped"))) return false;
        return Day.ms(Json.str(medicine, "added")) <= at(medicine, day) + Day.MINUTE;
    }

    /** Rings softly on time and after a snooze, louder once it's late, and stays on screen in between. */
    static Stage stage(long now, long at, long quietUntil) {
        if (now < at || now < quietUntil || now >= at + WINDOW * Day.MINUTE) return Stage.NONE;
        long late = at + LATE * Day.MINUTE;
        if (now >= late && now < late + RING_LOUD * Day.MINUTE) return Stage.LOUD;
        if (now < Math.max(at, quietUntil) + RING * Day.MINUTE) return now >= late ? Stage.LOUD : Stage.GENTLE;
        return Stage.QUIET;
    }

    /** The one medicine to show now, or null. */
    static JSONObject due(JSONObject circle, long now, Quiet quiet) {
        LocalDate today = Day.of(now);
        JSONObject best = null;
        Stage most = Stage.NONE;
        for (JSONObject m : Json.list(circle, "medicines")) {
            if (!open(m, today, today)) continue;
            Stage s = stage(now, at(m, today), quiet.until(Json.str(m, "id")));
            if (s.compareTo(most) > 0) { best = m; most = s; } // the list is in order of time
        }
        return best;
    }

    /** Medicines still open this many minutes after their time today. */
    static List<JSONObject> late(JSONObject circle, long now, int after) {
        LocalDate today = Day.of(now);
        List<JSONObject> out = new ArrayList<>();
        for (JSONObject m : Json.list(circle, "medicines"))
            if (open(m, today, today) && now >= at(m, today) + after * Day.MINUTE) out.add(m);
        return out;
    }

    /** The next medicine of today that isn't dealt with, late or not, or null. */
    static JSONObject next(JSONObject circle, long now) {
        LocalDate today = Day.of(now);
        for (JSONObject m : Json.list(circle, "medicines")) if (open(m, today, today)) return m;
        return null;
    }

    /** The next moment something changes on the receiver's phone, today or tomorrow. 0 when nothing does. */
    static long wake(JSONObject circle, long now, Quiet quiet) {
        LocalDate today = Day.of(now);
        long next = 0;
        for (JSONObject m : Json.list(circle, "medicines")) for (LocalDate day : new LocalDate[]{today, today.plusDays(1)}) {
            if (!open(m, day, today)) continue;
            long at = at(m, day), late = at + LATE * Day.MINUTE, hush = day.equals(today) ? quiet.until(Json.str(m, "id")) : 0;
            next = sooner(next, now, at, at + RING * Day.MINUTE, late, late + RING_LOUD * Day.MINUTE, at + WINDOW * Day.MINUTE);
            if (hush > 0 && hush < at + WINDOW * Day.MINUTE) next = sooner(next, now, hush, hush + RING * Day.MINUTE);
        }
        return next;
    }
    /** The next moment a caregiver's phone should look whether a dose was taken. */
    static long check(JSONObject circle, long now) {
        LocalDate today = Day.of(now);
        long next = 0;
        for (JSONObject m : Json.list(circle, "medicines")) for (LocalDate day : new LocalDate[]{today, today.plusDays(1)})
            if (open(m, day, today)) next = sooner(next, now, at(m, day) + CHECK * Day.MINUTE);
        return next;
    }
    static long sooner(long best, long now, long... moments) {
        for (long t : moments) if (t > now && (best == 0 || t < best)) best = t;
        return best;
    }

    private Doses() {}
}
