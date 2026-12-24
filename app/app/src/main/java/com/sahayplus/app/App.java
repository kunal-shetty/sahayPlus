package com.sahayplus.app;

import android.app.Application;
import android.net.ConnectivityManager;
import android.net.Network;

import androidx.annotation.NonNull;

public class App extends Application {
    @Override public void onCreate() {
        super.onCreate();
        Api.init(this);
        Notes.channels(this);
        Push.start(this);
        Sync.often(this);
        Alarms.update(this, false);
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(@NonNull Network n) { if (Api.loggedIn() && Outbox.size() > 0) Outbox.push(); }
        });
    }
}
