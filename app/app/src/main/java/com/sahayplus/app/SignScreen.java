package com.sahayplus.app;

import android.view.View;
import android.widget.TextView;

import com.google.android.material.button.MaterialButtonToggleGroup;

/** Sign in, or make an account for either side of the care. */
public class SignScreen extends Screen {
    private boolean fresh;

    public SignScreen() { super(R.layout.screen_sign); }
    @Override boolean corners() { return true; }
    @Override void ready() {
        tap(R.id.go, this::send);
        tap(R.id.swap, () -> { fresh = !fresh; look(); });
        MaterialButtonToggleGroup role = find(R.id.role);
        role.addOnButtonCheckedListener((g, id, on) -> look());
        String as = getArguments() == null ? null : getArguments().getString("role");
        if (as != null) { fresh = true; role.check(as.equals("receiver") ? R.id.isReceiver : R.id.isCaregiver); }
        look();
    }
    private void look() {
        Ui.show(find(R.id.fresh), fresh);
        this.<TextView>find(R.id.title).setText(fresh ? "Create your account" : "Welcome back");
        this.<TextView>find(R.id.go).setText(fresh ? "Create account" : "Sign in");
        this.<TextView>find(R.id.swap).setText(fresh ? "I already have an account" : "Create an account");
        this.<TextView>find(R.id.explain).setText(receiver()
                ? "This phone will remind you about medicines and let you call for help."
                : "You will see their medicines and get told when something needs you.");
    }
    private boolean receiver() { return this.<MaterialButtonToggleGroup>find(R.id.role).getCheckedButtonId() == R.id.isReceiver; }
    private String value(int id) { return this.<TextView>find(id).getText().toString(); }
    private void send() {
        String email = value(R.id.email).trim(), password = value(R.id.password), name = value(R.id.name).trim();
        String wrong = fresh && name.isEmpty() ? "Please enter your name." : !email.contains("@") ? "Please enter your email address."
                : password.isEmpty() ? "Please enter your password." : fresh && password.length() < 8 ? "Use at least 8 characters for the password." : "";
        TextView error = find(R.id.error);
        Ui.text(error, wrong);
        if (!wrong.isEmpty()) return;
        View go = find(R.id.go);
        go.setEnabled(false);
        MainActivity host = host();
        Api.Ok<org.json.JSONObject> in = o -> { if (!host.isDestroyed()) host.go(host::begin); };
        Api.Err no = e -> { if (!gone()) { go.setEnabled(true); Ui.text(find(R.id.error), e.getMessage()); } };
        if (fresh) Api.register(Json.of("name", name, "email", email, "password", password, "role", receiver() ? "care_receiver" : "caregiver"), in, no);
        else Api.login(email, password, in, no);
    }
}
