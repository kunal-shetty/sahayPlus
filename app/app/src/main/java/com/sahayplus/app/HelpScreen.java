package com.sahayplus.app;

import android.view.ViewGroup;
import android.widget.TextView;

import org.json.JSONObject;

/** The SOS: a countdown to take it back, then what really happened to it, and numbers to call. */
public class HelpScreen extends Screen {
    private final Runnable again = () -> { if (!gone()) draw(); };

    public HelpScreen() { super(R.layout.screen_help); }
    @Override void ready() {
        Ui.contacts(this.<ViewGroup>find(R.id.contacts), Api.circle());
        tap(R.id.cancel, () -> { Help.cancel(); host().back(); });
        tap(R.id.now, () -> { Help.send(); draw(); });
        tap(R.id.safe, () -> { Help.safe(); host().back(); });
        tap(R.id.back, () -> host().back());
        tap(R.id.retry, () -> { Help.send(); draw(); });
    }
    @Override void draw() {
        Api.main.removeCallbacks(again);
        JSONObject c = Api.circle(), sos = Json.obj(c, "sos");
        String id = Json.str(sos, "id"), no = Outbox.refused(id);
        boolean counting = Help.counting(), on = !counting && !id.isEmpty() && no == null, waiting = on && Outbox.has(id);
        String title, text;
        if (counting) { title = "Sending in " + Help.left(); text = "Your caregivers will be told you need help."; }
        else if (c == null) { title = "Call for help"; text = "No caregiver is connected to this phone yet, so call someone below."; }
        else if (no != null) { title = "It did not go out"; text = no + " Call someone below."; }
        else if (waiting) { title = "Trying to send…"; text = "There may be no connection. It goes out as soon as there is. Call someone below now."; }
        else if (on) { title = "Your caregivers have been told"; text = "Sent at " + Day.clock(Day.ms(Json.str(sos, "at"))) + ". Stay where you are if you can. You can also call."; }
        else { title = "The alert is over"; text = "If you still need help, send it again or call."; }
        this.<TextView>find(R.id.title).setText(title);
        this.<TextView>find(R.id.text).setText(text);
        Ui.show(find(R.id.cancel), counting);
        Ui.show(find(R.id.now), counting);
        Ui.show(find(R.id.safe), on);
        Ui.show(find(R.id.retry), !counting && !on && c != null);
        Ui.show(find(R.id.back), !counting);
        if (counting) Api.main.postDelayed(again, 250);
    }
}
