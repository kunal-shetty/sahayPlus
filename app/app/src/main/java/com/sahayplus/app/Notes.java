package com.sahayplus.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.List;

/** Every notification the app shows: the server's, however they arrive, and the medicine alarm. */
final class Notes {
    private static final String GENTLE = "medicine", LOUD = "medicine_late", STILL = "medicine_waiting";
    private static final String URGENT = "urgent", MISSED = "missed", MESSAGES = "messages", UPDATES = "updates";
    private static final String SEEN = "seen", MEDICINE = "medicine:", CHECK = "check", SIGNED_OUT = "signed_out";
    private static final int REMEMBER = 200;
    /** While messages are on screen, a notification about one isn't needed. */
    static boolean reading;

    static void channels(Context c) {
        Uri soft = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), alarm = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        channel(c, GENTLE, "Medicine time", NotificationManager.IMPORTANCE_HIGH, soft, true);
        channel(c, LOUD, "Medicine is late", NotificationManager.IMPORTANCE_HIGH, alarm, true);
        channel(c, STILL, "Medicine still to take", NotificationManager.IMPORTANCE_LOW, null, false);
        channel(c, URGENT, "SOS and safety checks", NotificationManager.IMPORTANCE_HIGH, alarm, true);
        channel(c, MISSED, "Missed medicines", NotificationManager.IMPORTANCE_HIGH, soft, false);
        channel(c, MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH, soft, false);
        channel(c, UPDATES, "Doses, check-ins and refills", NotificationManager.IMPORTANCE_DEFAULT, soft, false);
    }
    /** `alarm` plays it like an alarm clock, so silent mode doesn't hide it. */
    private static void channel(Context c, String id, String name, int importance, Uri sound, boolean alarm) {
        NotificationChannel n = new NotificationChannel(id, name, importance);
        n.setSound(sound, sound == null ? null : new AudioAttributes.Builder()
                .setUsage(alarm ? AudioAttributes.USAGE_ALARM : AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        if (importance == NotificationManager.IMPORTANCE_HIGH) {
            n.enableVibration(true);
            n.setVibrationPattern(alarm ? new long[]{0, 700, 400, 700, 400, 700} : new long[]{0, 300, 200, 300});
        }
        if (alarm) n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        c.getSystemService(NotificationManager.class).createNotificationChannel(n);
    }
    static boolean allowed(Context c) {
        return (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
                && NotificationManagerCompat.from(c).areNotificationsEnabled();
    }
    /** False on Android 14 and later when alarms may not cover the lock screen. */
    static boolean fullScreen(Context c) { return Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent(); }
    static PendingIntent open(Context c, String screen) {
        Intent i = new Intent(c, MainActivity.class).putExtra("open", screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, screen.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static NotificationCompat.Builder builder(Context c, String channel, String title, String body) {
        return new NotificationCompat.Builder(c, channel).setSmallIcon(R.drawable.ic_pill).setColor(c.getColor(R.color.main))
                .setContentTitle(title).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true);
    }
    @SuppressWarnings("MissingPermission") // allowed() has checked
    private static void post(Context c, String tag, Notification n) { if (allowed(c)) NotificationManagerCompat.from(c).notify(tag, 1, n); }
    private static void cancel(Context c, String tag) { NotificationManagerCompat.from(c).cancel(tag, 1); }

    // ---- From the server ----
    /** Shows a notification once, whether push or Sync brings it first. Main thread only. */
    static void show(Context c, String id, String type, String title, String body) {
        if (!see(id)) return;
        String kind = type == null ? "" : type;
        boolean message = kind.equals("message");
        if (message && reading) return;
        String channel = kind.equals("safety_alert") ? URGENT : kind.equals("medication_reminder") ? MISSED : message ? MESSAGES : UPDATES;
        NotificationCompat.Builder b = builder(c, channel, title == null ? "Sahay+" : title, body == null ? "" : body)
                .setContentIntent(open(c, message ? "messages" : "home"));
        if (channel.equals(URGENT)) b.setSmallIcon(R.drawable.ic_alert).setColor(c.getColor(R.color.bad)).setCategory(NotificationCompat.CATEGORY_ALARM);
        else if (message) b.setSmallIcon(R.drawable.ic_message).setCategory(NotificationCompat.CATEGORY_MESSAGE);
        post(c, id, b.build());
    }
    /** Remembers an id, and says whether it's new. */
    private static boolean see(String id) {
        JSONArray seen;
        try { seen = new JSONArray(Api.prefs().getString(SEEN, "[]")); } catch (JSONException e) { seen = new JSONArray(); }
        for (int i = 0; i < seen.length(); i++) if (seen.optString(i).equals(id)) return false;
        seen.put(id);
        while (seen.length() > REMEMBER) seen.remove(0);
        Api.prefs().edit().putString(SEEN, seen.toString()).apply();
        return true;
    }
    /** Asks the server for new ones. Right after signing in, the old ones only count as seen. Not for the main thread. */
    static void poll(Context c) throws Api.Failure {
        List<JSONObject> all = Json.list(Api.json("GET", "/api/notifications?limit=30", null), "notifications");
        Api.onMain(() -> {
            if (!Api.loggedIn()) return;
            boolean first = !Api.prefs().getBoolean("polled", false);
            Api.prefs().edit().putBoolean("polled", true).apply();
            long since = System.currentTimeMillis() - 24 * 60 * Day.MINUTE;
            for (int i = all.size() - 1; i >= 0; i--) { // oldest first
                JSONObject n = all.get(i);
                if (first || Day.ms(Json.str(n, "created_at")) < since) see(Json.str(n, "id"));
                else show(c, Json.str(n, "id"), Json.str(n, "type"), Json.str(n, "title"), Json.str(n, "body"));
            }
        });
    }
    static void clearMessages(Context c) {
        for (StatusBarNotification n : c.getSystemService(NotificationManager.class).getActiveNotifications())
            if (MESSAGES.equals(n.getNotification().getChannelId())) c.getSystemService(NotificationManager.class).cancel(n.getTag(), n.getId());
    }
    static void clear(Context c) { NotificationManagerCompat.from(c).cancelAll(); }

    // ---- From this phone ----
    /** Rings for one medicine, or stops ringing when it's null. Called often, so it leaves a ringing one alone. */
    static void medicine(Context c, JSONObject m, long now) {
        Doses.Stage stage = m == null ? Doses.Stage.NONE : Alarms.stage(m);
        String id = Json.str(m, "id"), tag = MEDICINE + stage + ":" + id;
        boolean showing = false;
        for (StatusBarNotification n : c.getSystemService(NotificationManager.class).getActiveNotifications()) {
            if (n.getTag() == null || !n.getTag().startsWith(MEDICINE)) continue;
            if (n.getTag().equals(tag) && now - n.getPostTime() < 12 * 60 * Day.MINUTE) showing = true; else cancel(c, n.getTag());
        }
        if (stage == Doses.Stage.NONE || showing) return;
        boolean ring = stage != Doses.Stage.QUIET;
        String about = Ui.join(Json.str(m, "dosage"), Json.str(m, "food"), "Due " + Day.clock(Json.str(m, "time")));
        PendingIntent screen = PendingIntent.getActivity(c, 0, new Intent(c, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = builder(c, !ring ? STILL : stage == Doses.Stage.LOUD ? LOUD : GENTLE, "Time for " + Json.str(m, "name"), about)
                .setCategory(NotificationCompat.CATEGORY_ALARM).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true).setAutoCancel(false).setContentIntent(screen)
                .setDeleteIntent(Alarms.button(c, false, id)) // swiping it away is a snooze, not a "no"
                .addAction(0, "I took it", Alarms.button(c, true, id))
                .addAction(0, "In " + Doses.SNOOZE + " minutes", Alarms.button(c, false, id));
        if (ring) b.setFullScreenIntent(screen, true);
        Notification n = b.build();
        if (ring) n.flags |= Notification.FLAG_INSISTENT;
        post(c, tag, n);
    }
    static void check(Context c) {
        PendingIntent screen = open(c, "check");
        Notification n = builder(c, URGENT, "Are you okay?", "Your phone felt a hard jolt. Tap to answer.").setSmallIcon(R.drawable.ic_alert)
                .setCategory(NotificationCompat.CATEGORY_ALARM).setOngoing(true).setContentIntent(screen).setFullScreenIntent(screen, true).build();
        post(c, CHECK, n);
    }
    static void endCheck(Context c) { cancel(c, CHECK); }
    static void signedOut(Context c) {
        post(c, SIGNED_OUT, builder(c, MISSED, "You were signed out", "Open Sahay+ and sign in, or medicine alarms won't ring.").setContentIntent(open(c, "home")).build());
    }

    private Notes() {}
}
