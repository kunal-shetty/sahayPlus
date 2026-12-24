package com.sahayplus.app;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.json.JSONObject;

/** The medicine alarm, over the lock screen. One medicine at a time; it closes when none is due. */
public class AlarmActivity extends AppCompatActivity {
    private final Runnable again = this::draw;

    @Override protected void onCreate(Bundle saved) {
        EdgeToEdge.enable(this, MainActivity.BARS, MainActivity.BARS);
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT < 27) older();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.activity_alarm);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root), (v, in) -> {
            Insets b = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return in;
        });
    }
    @SuppressWarnings("deprecation")
    private void older() { getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON); }
    @Override protected void onStart() { super.onStart(); draw(); }
    @Override protected void onStop() { super.onStop(); Api.main.removeCallbacks(again); }

    /** Also every few seconds, in case it was taken on a caregiver's phone. */
    private void draw() {
        Api.main.removeCallbacks(again);
        JSONObject m = Alarms.due();
        if (m == null) { finish(); return; }
        String id = Json.str(m, "id");
        ((TextView) findViewById(R.id.time)).setText(Day.clock(Json.str(m, "time")));
        ((TextView) findViewById(R.id.name)).setText(Json.str(m, "name"));
        Ui.text(findViewById(R.id.dosage), Ui.join(Json.str(m, "dosage"), Json.str(m, "food")));
        Ui.text(findViewById(R.id.about), Json.str(m, "about"));
        findViewById(R.id.took).setOnClickListener(v -> { Alarms.take(this, Api.circle(), id); Ui.toast(this, "Noted. Take care."); draw(); });
        findViewById(R.id.snooze).setOnClickListener(v -> { Alarms.snooze(this, id); draw(); });
        findViewById(R.id.dismiss).setOnClickListener(v -> { Alarms.dismiss(this, id); draw(); });
        Api.main.postDelayed(again, 3_000);
    }
}
