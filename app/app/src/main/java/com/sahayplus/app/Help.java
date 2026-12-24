package com.sahayplus.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.CancellationSignal;

import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;

import org.json.JSONObject;

import java.util.Locale;

/** The SOS. Ten seconds to take it back, then it goes out, even if the screen is off by then. Main thread only. */
final class Help {
    static final long WAIT = 10_000;
    private static long sendAt;
    private static final Runnable send = Help::send;

    static boolean counting() { return sendAt > 0; }
    static int left() { return (int) Math.max(0, (sendAt - System.currentTimeMillis() + 999) / 1000); }
    static void start() {
        if (counting() || Api.circle() == null || Json.has(Api.circle(), "sos")) return;
        sendAt = System.currentTimeMillis() + WAIT;
        Api.main.postDelayed(send, WAIT);
    }
    static void cancel() { Api.main.removeCallbacks(send); sendAt = 0; }
    static void send() {
        cancel();
        JSONObject circle = Api.circle();
        if (circle == null) return;
        Outbox.add("sos", Json.str(circle, "id"));
        locate(Api.app(), Json.str(circle, "id"));
    }
    static void safe() { if (Api.circle() != null) Outbox.add("safe", Json.str(Api.circle(), "id")); }

    static boolean mayLocate(Context c) {
        return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }
    /** Sends where the person is as a message, if they allowed it. The SOS never waits for this. */
    @SuppressWarnings("MissingPermission") // mayLocate() has checked
    private static void locate(Context c, String circle) {
        if (!mayLocate(c)) return;
        LocationManager l = c.getSystemService(LocationManager.class);
        boolean fine = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        String from = fine && l.isProviderEnabled(LocationManager.GPS_PROVIDER) && !l.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
                ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        if (!l.getAllProviders().contains(from)) return;
        Location last = l.getLastKnownLocation(from);
        LocationManagerCompat.getCurrentLocation(l, from, (CancellationSignal) null, ContextCompat.getMainExecutor(c), now -> {
            Location at = now != null ? now : last;
            if (at == null || !Api.loggedIn()) return;
            boolean old = now == null;
            Outbox.add("message", circle, "text", String.format(Locale.US, "%s https://maps.google.com/?q=%.5f,%.5f",
                    old ? "My last known location (" + Day.clock(at.getTime()) + "):" : "I am here:", at.getLatitude(), at.getLongitude()));
        });
    }

    private Help() {}
}
