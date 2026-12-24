package com.sahayplus.app;

import android.util.Log;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/** Runs when the server pushes something, even if the app is closed. */
public class PushService extends FirebaseMessagingService {
    @Override public void onNewToken(@NonNull String token) { Api.main.post(() -> Push.device(token)); }

    @Override public void onMessageReceived(@NonNull RemoteMessage m) {
        if (!Api.loggedIn()) return;
        Map<String, String> d = m.getData();
        // "refresh" only means today has changed, for example a medicine time: the alarms follow
        if (d.get("id") != null) Api.onMain(() -> Notes.show(this, d.get("id"), d.get("type"), d.get("title"), d.get("body")));
        try { Api.fetch(Api.HOME); } catch (Api.Failure e) { Log.d("Push", "Today will load later: " + e.getMessage()); }
    }
}
