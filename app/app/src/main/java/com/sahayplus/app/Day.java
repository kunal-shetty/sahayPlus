package com.sahayplus.app;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

/** Days and times. Like the server, everything runs on Indian time, whatever the phone is set to. */
final class Day {
    static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
    static final long MINUTE = 60_000L;
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    static LocalDate of(long ms) { return Instant.ofEpochMilli(ms).atZone(ZONE).toLocalDate(); }
    static String today() { return of(System.currentTimeMillis()).toString(); }
    static LocalTime time(String hhmm) {
        try { return LocalTime.parse(hhmm); } catch (DateTimeParseException e) { return LocalTime.of(8, 0); }
    }
    /** "08:00" on a day, as a moment. */
    static long at(LocalDate day, String hhmm) { return day.atTime(time(hhmm)).atZone(ZONE).toInstant().toEpochMilli(); }
    /** A timestamp from the server or the phone, or 0. */
    static long ms(String iso) {
        try { return OffsetDateTime.parse(iso.replace(' ', 'T')).toInstant().toEpochMilli(); }
        catch (DateTimeParseException e) { return 0; }
    }
    static String clock(String hhmm) { return time(hhmm).format(CLOCK); }
    static String clock(long ms) { return Instant.ofEpochMilli(ms).atZone(ZONE).format(CLOCK); }
    /** "2:05 PM" today, "3 Dec, 2:05 PM" before that. */
    static String when(String iso) {
        long ms = ms(iso);
        if (ms == 0) return "";
        return of(ms).toString().equals(today()) ? clock(ms) : of(ms).format(DATE) + ", " + clock(ms);
    }

    private Day() {}
}
