package com.sahayplus.app;

import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.widget.NestedScrollView;

import org.json.JSONObject;

import java.util.List;

/** The conversation everyone in the care circle shares. */
public class MessagesScreen extends Screen {
    private static final String[] QUICK = {"Feeling good today", "Can you call me?", "Need help with refill", "All done for the day"};
    private String shown = "";

    public MessagesScreen() { super(R.layout.screen_messages); }
    @Override int tab() { return R.id.nav_messages; }
    @Override String path() { return on() ? Api.messages(Json.str(Api.circle(), "id")) : null; }
    private static boolean on() { return Json.str(Api.circle(), "status").equals("active"); }
    @Override void ready() {
        shown = "";
        Ui.show(find(R.id.back), Api.receiver());
        tap(R.id.back, () -> host().back());
        tap(R.id.send, () -> {
            TextView t = find(R.id.write);
            String s = t.getText().toString().trim();
            if (s.isEmpty() || !on()) return;
            t.setText("");
            say(s);
        });
        ViewGroup quick = find(R.id.quick);
        Ui.show((View) quick.getParent(), Api.receiver() && on());
        quick.removeAllViews();
        for (String s : QUICK) {
            TextView b = (TextView) LayoutInflater.from(requireContext()).inflate(R.layout.quick, quick, false);
            b.setText(s);
            b.setOnClickListener(v -> say(s));
            quick.addView(b);
        }
    }
    private void say(String s) { Outbox.add("message", Json.str(Api.circle(), "id"), "text", s); }
    @Override public void onResume() { super.onResume(); Notes.reading = true; Notes.clearMessages(requireContext()); draw(); }
    @Override public void onPause() { super.onPause(); Notes.reading = false; }
    @Override void draw() {
        JSONObject c = Api.circle();
        if (Notes.reading && c != null && c.optInt("unread") > 0) { Outbox.add("read", Json.str(c, "id")); return; } // which draws again
        List<JSONObject> all = Json.list(path() == null ? null : Api.saved(path()), "messages");
        StringBuilder key = new StringBuilder();
        for (JSONObject m : all) key.append(Json.str(m, "id")).append(Outbox.has(Json.str(m, "id")) ? "…" : "");
        Ui.show(find(R.id.empty), all.isEmpty());
        if (key.toString().equals(shown)) return;
        shown = key.toString();
        LinearLayout list = find(R.id.list);
        list.removeAllViews();
        String me = Api.me();
        for (int i = all.size() - 1; i >= 0; i--) {
            JSONObject m = all.get(i);
            boolean mine = Json.str(m, "from_user_id").equals(me);
            View v = LayoutInflater.from(requireContext()).inflate(R.layout.row_message, list, false);
            TextView text = v.findViewById(R.id.text), info = v.findViewById(R.id.info);
            text.setText(Json.str(m, "text"));
            text.setBackgroundResource(mine ? R.drawable.card_main : R.drawable.card);
            text.setTextColor(requireContext().getColor(mine ? R.color.on_main : R.color.ink));
            info.setText(Ui.join(mine ? "" : Json.str(m, "from_name"), Outbox.has(Json.str(m, "id")) ? "Sending…" : Day.when(Json.str(m, "created_at"))));
            ((LinearLayout) v).setGravity(mine ? Gravity.END : Gravity.START);
            list.addView(v);
        }
        NestedScrollView scroll = find(R.id.scroll);
        scroll.post(() -> scroll.scrollTo(0, list.getHeight()));
    }
}
