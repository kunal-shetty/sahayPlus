package com.sahayplus.app;

import android.content.Context;
import android.util.Log;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;

/** Firebase, when it has been set up (see app/build.gradle). Without it, Sync still brings every notification, only later. */
final class Push {
    static boolean ready() { return !BuildConfig.FIREBASE_APP_ID.isEmpty(); }

    static void start(Context c) {
        if (!ready()) return;
        FirebaseApp.initializeApp(c, new FirebaseOptions.Builder()
                .setApplicationId(BuildConfig.FIREBASE_APP_ID).setApiKey(BuildConfig.FIREBASE_API_KEY)
                .setProjectId(BuildConfig.FIREBASE_PROJECT_ID).setGcmSenderId(BuildConfig.FIREBASE_SENDER_ID).build());
        register();
    }
    /** Tells the server which phone this is. Does nothing if it already knows. */
    static void register() {
        if (!ready() || !Api.loggedIn()) return;
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
            if (t.isSuccessful()) device(t.getResult());
            else Log.w("Push", "No token yet", t.getException());
        });
    }
    static void device(String token) {
        if (!Api.loggedIn() || token.equals(Api.prefs().getString("device", ""))) return;
        Api.send("POST", "/api/push", Json.of("kind", "android", "token", token),
                o -> { if (Api.loggedIn()) Api.prefs().edit().putString("device", token).apply(); },
                e -> Log.w("Push", "Not registered yet: " + e.getMessage()));
    }

    private Push() {}
}
