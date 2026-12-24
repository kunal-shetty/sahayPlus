package com.sahayplus.app;

import android.Manifest;
import android.content.Intent;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.fragment.app.FragmentManager;
import androidx.fragment.app.FragmentTransaction;

import com.google.android.material.bottomnavigation.BottomNavigationView;

/** Holds the screens. While it's open it keeps today fresh, and feels for a fall on the receiver's phone. */
public class MainActivity extends AppCompatActivity implements SensorEventListener {
    private static final long TICK = 20_000;
    /** The app is always light, so the system's own icons are dark. */
    static final SystemBarStyle BARS = SystemBarStyle.light(Color.TRANSPARENT, 0x40000000);
    private final Jolts jolts = new Jolts();
    private final Runnable tick = this::tick;
    private BottomNavigationView nav;
    private TextView banner;
    private Runnable later, allowed;
    private boolean moving;
    private ActivityResultLauncher<String[]> permission;

    @Override protected void onCreate(Bundle saved) {
        EdgeToEdge.enable(this, BARS, BARS);
        super.onCreate(saved);
        setContentView(R.layout.activity_main);
        nav = findViewById(R.id.nav);
        banner = findViewById(R.id.banner);
        View root = findViewById(R.id.root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
            Insets bars = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets keys = in.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keys.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.setOnApplyWindowInsetsListener(nav, (v, in) -> in); // the root has made room already
        nav.setOnItemSelectedListener(i -> { if (!moving) tab(i.getItemId()); return true; });
        getOnBackPressedDispatcher().addCallback(this, home);
        getSupportFragmentManager().addOnBackStackChangedListener(this::backs);
        permission = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), got -> {
            Runnable then = allowed;
            allowed = null;
            if (then != null) then.run();
        });
        if (saved == null) { begin(); receive(getIntent()); }
    }
    @Override protected void onNewIntent(@NonNull Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        go(() -> receive(i));
    }
    @Override protected void onStart() {
        super.onStart();
        Api.onLoggedOut = () -> go(this::begin);
        Api.onChange = this::changed;
        Outbox.onRefused = why -> Ui.toast(this, why);
        tick();
    }
    @Override protected void onStop() {
        super.onStop();
        Api.main.removeCallbacks(tick);
        Api.onLoggedOut = () -> {};
        Api.onChange = () -> {};
        Outbox.onRefused = why -> {};
    }
    @Override protected void onResume() {
        super.onResume();
        SensorManager s = getSystemService(SensorManager.class);
        Sensor a = s.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (a != null) s.registerListener(this, a, SensorManager.SENSOR_DELAY_GAME);
    }
    @Override protected void onPause() { super.onPause(); getSystemService(SensorManager.class).unregisterListener(this); }
    @Override protected void onPostResume() {
        super.onPostResume();
        if (later != null) { Runnable r = later; later = null; r.run(); }
        else if (Api.loggedIn() == (screen() instanceof SignScreen || screen() instanceof IntroScreen)) begin(); // signed in or out while we were away
        changed();
    }

    // ---- Fresh data ----
    private void tick() {
        Api.main.removeCallbacks(tick);
        Api.main.postDelayed(tick, TICK);
        refresh();
    }
    void refresh() {
        if (!Api.loggedIn()) { Ui.show(banner, false); return; }
        String path = screen() == null ? null : screen().path();
        Api.run(() -> {
            Api.fetch(Api.HOME);
            if (path != null) Api.fetch(path);
            try { Notes.poll(getApplicationContext()); } catch (Api.Failure e) { Log.d("Main", "No notifications: " + e.getMessage()); }
            return true;
        }, ok -> Ui.show(banner, false), e -> {
            if (!Api.loggedIn()) return;
            banner.setText(e.status == 0 ? "You're offline. What you do is saved and sent when you're back." : e.getMessage());
            Ui.show(banner, true);
            changed();
        });
    }
    /** A saved copy changed: whatever is on screen draws again. */
    private void changed() {
        Screen s = screen();
        if (s == null || s.gone()) return;
        if (Check.open() && !(s instanceof CheckScreen) && Api.loggedIn()) { go(() -> push(new CheckScreen())); return; }
        s.draw();
        badge();
    }
    private void badge() {
        int unread = Api.circle() == null ? 0 : Api.circle().optInt("unread");
        if (unread > 0) nav.getOrCreateBadge(R.id.nav_messages).setNumber(unread); else nav.removeBadge(R.id.nav_messages);
    }

    // ---- Moving between screens ----
    private Screen screen() { return (Screen) getSupportFragmentManager().findFragmentById(R.id.stage); }
    /** Runs now, or as soon as the app is back in front. */
    void go(Runnable r) { if (getSupportFragmentManager().isStateSaved()) later = r; else r.run(); }
    /** The first screen for whoever is signed in. */
    void begin() {
        replace(!Api.loggedIn() ? IntroScreen.seen(this) ? new SignScreen() : new IntroScreen() : Api.home() == null ? new LoadScreen() : Api.receiver() ? new ReceiverScreen()
                : Json.list(Api.home(), "circles").isEmpty() ? new LinkScreen() : new CareScreen());
        if (!Api.loggedIn()) return;
        Push.register();
        if (Notes.allowed(this) || Api.home() == null || Api.prefs().getBoolean("asked", false)) return;
        Api.prefs().edit().putBoolean("asked", true).apply(); // once; after that the first screen says they're off
        allowNotifications(() -> { Alarms.update(this, false); changed(); });
    }
    private void replace(Screen s) {
        FragmentManager fm = getSupportFragmentManager();
        fm.popBackStack(null, FragmentManager.POP_BACK_STACK_INCLUSIVE);
        fm.beginTransaction().setReorderingAllowed(true).replace(R.id.stage, s).commit();
    }
    void push(Screen s) {
        getSupportFragmentManager().beginTransaction().setReorderingAllowed(true)
                .setTransition(FragmentTransaction.TRANSIT_FRAGMENT_OPEN).replace(R.id.stage, s).addToBackStack(null).commit();
    }
    void back() { go(() -> getSupportFragmentManager().popBackStack()); }
    void tab(int id) {
        Screen now = screen();
        if (now != null && now.tab() == id && getSupportFragmentManager().getBackStackEntryCount() == 0) return;
        replace(id == R.id.nav_medicines ? new MedicinesScreen() : id == R.id.nav_messages ? new MessagesScreen() : id == R.id.nav_more ? new MoreScreen() : new CareScreen());
    }
    /** Back goes to Today first, then out. */
    private final OnBackPressedCallback home = new OnBackPressedCallback(false) {
        @Override public void handleOnBackPressed() { tab(R.id.nav_today); }
    };
    private void backs() {
        Screen s = screen();
        home.setEnabled(s != null && s.tab() != 0 && s.tab() != R.id.nav_today && getSupportFragmentManager().getBackStackEntryCount() == 0);
    }
    void shown(Screen s) {
        boolean tabs = s.tab() != 0 && !Api.receiver() && Api.loggedIn();
        findViewById(R.id.root).setBackgroundResource(s.corners() ? R.drawable.corners : R.color.bg); // behind the status bar too
        Ui.show(nav, tabs);
        if (tabs) { moving = true; nav.setSelectedItemId(s.tab()); moving = false; }
        backs();
        badge();
        if (s.path() != null) refresh();
    }
    /** A notification was tapped. */
    private void receive(Intent i) {
        String open = i.getStringExtra("open");
        i.removeExtra("open");
        if (open == null || !Api.loggedIn() || Api.home() == null) return;
        if (open.equals("check") && Check.open()) {
            over(true);
            if (!(screen() instanceof CheckScreen)) push(new CheckScreen());
        } else if (open.equals("messages") && Api.circle() != null) {
            if (Api.receiver()) { if (!(screen() instanceof MessagesScreen)) push(new MessagesScreen()); } else tab(R.id.nav_messages);
        } else if (open.equals("home")) begin();
    }
    /** Lets "Are you okay?" show over the lock screen, and nothing else. */
    @SuppressWarnings("deprecation")
    void over(boolean lock) {
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(lock); setTurnScreenOn(lock); }
        else {
            int flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;
            if (lock) getWindow().addFlags(flags); else getWindow().clearFlags(flags);
        }
    }

    // ---- Permissions ----
    void allow(Runnable then, String... wanted) { allowed = then; permission.launch(wanted); }
    void allowNotifications(Runnable then) {
        if (Build.VERSION.SDK_INT >= 33) allow(then, Manifest.permission.POST_NOTIFICATIONS); else then.run();
    }

    // ---- Falls ----
    @Override public void onSensorChanged(SensorEvent e) {
        if (!Api.receiver() || !jolts.feel(SystemClock.elapsedRealtime(), e.values[0], e.values[1], e.values[2])) return;
        Check.start(this);
    }
    @Override public void onAccuracyChanged(Sensor s, int accuracy) {}
}
