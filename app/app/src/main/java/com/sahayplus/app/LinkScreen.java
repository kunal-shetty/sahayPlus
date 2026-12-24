package com.sahayplus.app;

import android.view.View;
import android.widget.TextView;

/** A caregiver enters the code shown on the other person's phone. */
public class LinkScreen extends Screen {
    public LinkScreen() { super(R.layout.screen_link); }
    @Override void ready() {
        View go = find(R.id.go);
        tap(R.id.go, () -> {
            String code = this.<TextView>find(R.id.code).getText().toString().trim();
            if (code.length() != 6) { Ui.toast(requireContext(), "A care code is 6 letters or numbers."); return; }
            go.setEnabled(false);
            MainActivity host = host();
            Api.run(() -> {
                String id = Json.str(Api.json("POST", "/api/care-relationships/link", Json.of("care_code", code)), "relationship_id");
                Api.fetch(Api.HOME);
                return id;
            }, id -> { if (Api.loggedIn()) { Api.choose(id); if (!host.isDestroyed()) host.go(host::begin); } }, oops(go));
        });
        boolean first = Json.list(Api.home(), "circles").isEmpty();
        Ui.show(find(R.id.out), first);
        Ui.show(find(R.id.back), !first);
        tap(R.id.out, Api::signOut);
        tap(R.id.back, () -> host().back());
    }
}
