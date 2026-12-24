package com.sahayplus.app;

import android.view.ViewGroup;
import android.widget.TextView;

/** "Are you okay?" */
public class CheckScreen extends Screen {
    private final Runnable again = () -> { if (!gone()) draw(); };

    public CheckScreen() { super(R.layout.screen_check); }
    @Override void ready() {
        Ui.contacts(this.<ViewGroup>find(R.id.contacts), Api.circle());
        tap(R.id.okay, () -> { Check.ok(requireContext()); leave(); });
        tap(R.id.help, () -> {
            MainActivity host = host();
            Check.ok(requireContext());
            Help.send(); // they have said so: no countdown
            leave();
            host.go(() -> host.push(new HelpScreen()));
        });
    }
    private void leave() { host().over(false); host().back(); }
    @Override void draw() {
        Api.main.removeCallbacks(again);
        if (!Check.open()) return;
        long left = Math.max(0, Check.ends() - System.currentTimeMillis()) / 1000;
        this.<TextView>find(R.id.text).setText(Check.told() ? "Your caregivers have been asked to call you."
                : "Your phone felt a hard jolt. If you don't answer in " + left / 60 + ":" + (left % 60 < 10 ? "0" : "") + left % 60 + ", your caregivers will be told.");
        Api.main.postDelayed(again, 1_000);
    }
    @Override public void onStop() { super.onStop(); Api.main.removeCallbacks(again); }
    @Override public void onResume() { super.onResume(); draw(); }
}
