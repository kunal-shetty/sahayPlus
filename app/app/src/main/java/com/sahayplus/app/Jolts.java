package com.sahayplus.app;

import java.util.ArrayDeque;
import java.util.Deque;

/** Tells a fall or a hard shake from ordinary movement: three jolts within two seconds, at most once a minute. */
final class Jolts {
    private static final double HARD = 15, GRAVITY = 9.81;
    private static final long TOGETHER = 2_000, APART = 120, REST = 60_000;
    private final Deque<Long> hits = new ArrayDeque<>();
    private long last = -APART, quiet;

    /** @return true when it's time to ask "Are you okay?" */
    boolean feel(long ms, float x, float y, float z) {
        if (Math.abs(Math.sqrt(x * x + y * y + z * z) - GRAVITY) < HARD || ms < quiet || ms - last < APART) return false;
        last = ms;
        hits.addLast(ms);
        while (ms - hits.getFirst() > TOGETHER) hits.removeFirst();
        if (hits.size() < 3) return false;
        hits.clear();
        quiet = ms + REST;
        return true;
    }
}
