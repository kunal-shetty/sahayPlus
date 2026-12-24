package com.sahayplus.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

public class DosesTest {
    private static final LocalDate DAY = LocalDate.of(2026, 12, 24);
    private static final String OLD = "2026-11-01T00:00:00+00:00";
    private final Map<String, Long> quiet = new HashMap<>();
    private final Doses.Quiet hush = id -> quiet.getOrDefault(id, 0L);

    private static long at(String hhmm) { return Day.at(DAY, hhmm); }
    private static JSONObject medicine(String id, String time, String added) {
        return Json.of("id", id, "name", id, "time", time, "added", added, "taken", false, "skipped", false, "taken_at", null);
    }
    private static JSONObject circle(JSONObject... medicines) { return Json.of("id", "c", "medicines", new JSONArray(java.util.Arrays.asList(medicines))); }
    private String due(JSONObject c, String now) { return Json.str(Doses.due(c, at(now), hush), "id"); }

    @Test public void usesIndianTimeWhateverThePhoneSays() {
        assertEquals(Day.ms("2026-12-24T02:30:00Z"), at("08:00"));
        assertEquals("2026-12-25", Day.of(Day.ms("2026-12-24T18:30:00Z")).toString());
        assertEquals("8:00 AM", Day.clock("08:00"));
        assertEquals(Day.ms("2026-12-24T02:30:00.123Z"), Day.ms("2026-12-24 02:30:00.123456+00:00"));
        assertEquals(0, Day.ms(""));
    }

    @Test public void ringsOnTimeRestsRingsLouderWhenLateThenGivesUp() {
        long t = at("08:00");
        String[][] expected = {{"07:59", "NONE"}, {"08:00", "GENTLE"}, {"08:02", "QUIET"}, {"08:14", "QUIET"},
                {"08:15", "LOUD"}, {"08:19", "LOUD"}, {"08:20", "QUIET"}, {"10:59", "QUIET"}, {"11:00", "NONE"}};
        for (String[] e : expected) assertEquals(e[0], e[1], Doses.stage(at(e[0]), t, 0).name());
    }

    @Test public void snoozeRingsAgainAndStillCountsAsLate() {
        long t = at("08:00");
        assertEquals(Doses.Stage.NONE, Doses.stage(at("08:09"), t, at("08:11")));
        assertEquals(Doses.Stage.GENTLE, Doses.stage(at("08:11"), t, at("08:11")));
        assertEquals(Doses.Stage.LOUD, Doses.stage(at("08:40"), t, at("08:40")));
        assertEquals(Doses.Stage.NONE, Doses.stage(at("09:00"), t, Long.MAX_VALUE));
        JSONObject c = circle(medicine("a", "08:00", OLD));
        quiet.put("a", Long.MAX_VALUE);
        assertEquals("a", Json.str(Doses.late(c, at("08:15"), Doses.LATE).get(0), "id"));
    }

    @Test public void showsOneMedicineAtATime() {
        JSONObject a = medicine("a", "08:00", OLD), b = medicine("b", "08:00", OLD), later = medicine("later", "13:00", OLD);
        JSONObject c = circle(a, b, later);
        assertEquals("a", due(c, "08:00"));
        Json.put(a, "taken", true);
        assertEquals("b", due(c, "08:00"));
        Json.put(b, "skipped", true);
        assertEquals("", due(c, "08:01"));
        assertEquals("later", Json.str(Doses.next(c, at("08:01")), "id"));
        Json.put(later, "taken", true);
        assertNull(Doses.next(c, at("08:01")));
    }

    @Test public void aRingingMedicineGoesBeforeAQuietOne() {
        assertEquals("noon", due(circle(medicine("missed", "11:00", OLD), medicine("noon", "13:00", OLD)), "13:00"));
    }

    @Test public void aMedicineAddedAfterItsTimeStartsTomorrow() {
        JSONObject c = circle(medicine("new", "08:00", "2026-12-24T04:00:00+00:00")); // 09:30
        assertEquals("", due(c, "09:31"));
        assertTrue(Doses.late(c, at("09:31"), 15).isEmpty());
        assertEquals(Day.at(DAY.plusDays(1), "08:00"), Doses.wake(c, at("09:31"), hush));
    }

    @Test public void wakesForEveryChangeAndForTomorrow() {
        JSONObject m = medicine("a", "08:00", OLD), c = circle(m);
        String[] steps = {"07:00", "08:00", "08:02", "08:15", "08:20", "11:00"};
        for (int i = 0; i + 1 < steps.length; i++) assertEquals(at(steps[i + 1]), Doses.wake(c, at(steps[i]), hush));
        assertEquals(Day.at(DAY.plusDays(1), "08:00"), Doses.wake(c, at("11:00"), hush));
        quiet.put("a", at("08:32"));
        assertEquals(at("08:32"), Doses.wake(c, at("08:22"), hush));
        assertEquals(at("08:34"), Doses.wake(c, at("08:32"), hush));
        Json.put(m, "taken", true);
        assertEquals(Day.at(DAY.plusDays(1), "08:00"), Doses.wake(c, at("08:22"), hush));
        assertEquals(0, Doses.wake(circle(), at("08:00"), hush));
    }

    @Test public void caregiversLookAfterHalfAnHour() {
        JSONObject c = circle(medicine("a", "08:00", OLD));
        assertEquals(at("08:30"), Doses.check(c, at("08:00")));
        assertEquals(Day.at(DAY.plusDays(1), "08:30"), Doses.check(c, at("08:30")));
        assertTrue(Doses.late(c, at("08:29"), Doses.CHECK).isEmpty());
        assertEquals(1, Doses.late(c, at("08:30"), Doses.CHECK).size());
    }

    @Test public void joltsMeanAFallOnlyWhenHardAndTogether() {
        Jolts j = new Jolts();
        assertFalse(j.feel(0, 0, 0, 9.8f)); // lying still
        assertFalse(j.feel(100, 0, 0, 30));
        assertFalse(j.feel(150, 0, 0, 30)); // the same jolt
        assertFalse(j.feel(400, 0, 0, 30));
        assertTrue(j.feel(800, 0, 0, 30));
        for (int t = 1000; t < 60_000; t += 300) assertFalse(j.feel(t, 0, 0, 30)); // asked already
        Jolts slow = new Jolts();
        for (int t = 0; t < 20_000; t += 1500) assertFalse(slow.feel(t, 0, 0, 30));
    }
}
