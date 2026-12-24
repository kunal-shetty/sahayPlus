package com.sahayplus.app;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.util.concurrent.TimeUnit;

/** Works while the app is closed: sends what's waiting, loads today again and asks for new notifications. */
public class Sync extends Worker {
    private static final Constraints ONLINE = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();

    public Sync(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    /** Every 15 minutes, the most often Android allows. Push makes it instant where it's set up. */
    static void often(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("often", ExistingPeriodicWorkPolicy.KEEP,
                new PeriodicWorkRequest.Builder(Sync.class, 15, TimeUnit.MINUTES).setConstraints(ONLINE).build());
    }
    /** As soon as there's a connection, and again later if the server has trouble. */
    static void soon(Context c) {
        WorkManager.getInstance(c).enqueueUniqueWork("soon", ExistingWorkPolicy.REPLACE,
                new OneTimeWorkRequest.Builder(Sync.class).setConstraints(ONLINE)
                        .setBackoffCriteria(BackoffPolicy.LINEAR, 15, TimeUnit.SECONDS).build());
    }

    @NonNull @Override public Result doWork() {
        if (!Api.loggedIn()) return Result.success();
        try {
            Outbox.flush();
            Api.fetch(Api.HOME);
            Notes.poll(getApplicationContext());
            return Result.success();
        } catch (Api.Failure e) {
            return e.status == 401 ? Result.success() : Result.retry();
        }
    }
}
