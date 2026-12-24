package com.sahayplus.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/** The care receiver's one screen: the next medicine, how they feel, messages, and help. */
public class ReceiverScreen extends Screen {
    private static final long UNDO = 30_000, EARLY = 60 * 60_000L;
    private final Voice voice = new Voice();
    private String undo = "";
    private final Runnable forgetUndo = () -> { undo = ""; if (!gone()) draw(); };

    public ReceiverScreen() { super(R.layout.screen_receiver); }
    @Override void ready() {
        find(R.id.hero).setClipToOutline(true);
        Ui.stack(find(R.id.links));
        tap(R.id.sos, () -> { Help.start(); host().push(new HelpScreen()); });
        tap(R.id.messages, () -> host().push(new MessagesScreen()));
        tap(R.id.call, () -> Ui.call(requireContext(), Api.circle()));
        tap(R.id.more, () -> host().push(new MoreScreen()));
        tap(R.id.great, () -> feel("great"));
        tap(R.id.okay, () -> feel("okay"));
        tap(R.id.notGreat, () -> feel("not_great"));
        tap(R.id.newCode, () -> Ui.ask(requireContext(), "Get a new code?", "The old one stops working. People who are already with you stay.", "New code", this::renew));
        tap(R.id.share, () -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, "My Sahay+ care code is " + code()), null)));
        tap(R.id.speak, this::speak);
        tap(R.id.notesOff, () -> host().push(new MoreScreen()));
        tap(R.id.undo, () -> { Alarms.mark(requireContext(), Api.circle(), undo, false, true); forgetUndo.run(); });
    }
    @Override public void onStart() { super.onStart(); Alarms.update(requireContext(), false); }
    @Override public void onStop() { super.onStop(); voice.cancel(); }

    private String code() { return Json.str(Json.obj(Api.home(), "user"), "care_code"); }
    @Override void draw() {
        JSONObject c = Api.circle();
        String name = Json.str(Json.obj(Api.home(), "user"), "name");
        this.<TextView>find(R.id.hello).setText(name.split(" ")[0]);
        this.<TextView>find(R.id.greeting).setText(Ui.greeting());
        Ui.show(find(R.id.notesOff), !Notes.allowed(requireContext()));
        Ui.show(find(R.id.linkCard), c == null);
        Ui.show(find(R.id.today), c != null);
        this.<TextView>find(R.id.code).setText(code());
        TextView sos = find(R.id.sos);
        sos.setText(Json.has(c, "sos") ? "Help alert is on" : "SOS, I need help");
        if (c == null) { this.<TextView>find(R.id.progress).setText("Let's connect you with someone who cares for you."); return; }

        JSONObject due = Alarms.due(), next = due != null ? due : Doses.next(c, System.currentTimeMillis());
        Ui.show(find(R.id.next), next != null);
        int all = 0, done = 0;
        for (JSONObject m : Json.list(c, "medicines")) { all++; if (m.optBoolean("taken")) done++; }
        this.<TextView>find(R.id.progress).setText(next != null ? done + " of " + all + " medicines taken" : all == 0
                ? "No medicines yet. " + Json.str(Json.obj(c, "primary"), "name") + " can add them." : "All done for today. Take care.");
        if (next != null) {
            boolean soon = Alarms.at(next) > System.currentTimeMillis();
            this.<TextView>find(R.id.nextLabel).setText(soon ? "Next, at " + Day.clock(Json.str(next, "time")) : "Take now, due " + Day.clock(Json.str(next, "time")));
            this.<TextView>find(R.id.nextName).setText(Json.str(next, "name"));
            Ui.text(find(R.id.nextDosage), Ui.join(Json.str(next, "dosage"), Json.str(next, "food")));
            Ui.text(find(R.id.nextAbout), Json.str(next, "about"));
            tap(R.id.took, () -> offer(next));
        }
        JSONObject taken = Json.byId(Json.list(c, "medicines"), undo);
        Ui.show(find(R.id.undoBar), taken != null);
        if (taken != null) this.<TextView>find(R.id.undoText).setText(Json.str(taken, "name") + " taken");

        ViewGroup list = find(R.id.list);
        list.removeAllViews();
        for (JSONObject m : Json.list(c, "medicines")) {
            String at = Json.str(m, "taken_at");
            String state = m.optBoolean("taken") ? "Taken" + (at.isEmpty() ? "" : " at " + Day.clock(Day.ms(at))) : m.optBoolean("skipped") ? "Skipped" : Day.clock(Json.str(m, "time"));
            Ui.row(list, m.optBoolean("taken") ? R.drawable.ic_check : R.drawable.ic_pill, m.optBoolean("taken") ? Ui.Tint.MINT : Ui.Tint.LILAC, Json.str(m, "name"), Ui.join(state, Json.str(m, "dosage")), null, null);
        }
        Ui.show(find(R.id.listTitle), list.getChildCount() > 0);

        String level = Json.str(Json.obj(c, "wellness"), "level");
        Ui.show(find(R.id.feelButtons), level.isEmpty());
        this.<TextView>find(R.id.feelTitle).setText(level.isEmpty() ? "How are you feeling today?" : Ui.feeling(level) + ". Your caregivers can see it.");
        int unread = c.optInt("unread");
        this.<TextView>find(R.id.messages).setText(unread > 0 ? "Messages (" + unread + " new)" : "Messages");
    }
    /** A dose that isn't due for a while is more likely a slip of the finger, so ask. */
    private void offer(JSONObject m) {
        String name = Json.str(m, "name");
        if (Alarms.at(m) - System.currentTimeMillis() < EARLY) take(Json.str(m, "id"));
        else Ui.ask(requireContext(), "Already took " + name + "?", "It's planned for " + Day.clock(Json.str(m, "time")) + ".", "Yes, I took it", () -> take(Json.str(m, "id")));
    }
    private void take(String medicine) {
        if (!undo.isEmpty() && undo.equals(medicine)) return;
        undo = medicine;
        Alarms.take(requireContext(), Api.circle(), medicine);
        Api.main.removeCallbacks(forgetUndo);
        Api.main.postDelayed(forgetUndo, UNDO);
        find(R.id.took).performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        View took = find(R.id.took); // a shaky double tap must not take the next medicine too
        took.setEnabled(false);
        took.postDelayed(() -> took.setEnabled(true), 1_500);
    }
    private void feel(String level) { Outbox.add("wellness", Json.str(Api.circle(), "id"), "level", level); }
    private void renew() {
        View b = find(R.id.newCode);
        b.setEnabled(false);
        Api.run(() -> { Api.json("POST", "/api/care-code/regenerate", Json.of()); return Api.fetch(Api.HOME); }, live(o -> b.setEnabled(true)), oops(b));
    }

    // ---- "I took it", out loud ----
    private void speak() {
        if (ContextCompat.checkSelfPermission(requireContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            host().allow(() -> {
                if (gone()) return;
                if (ContextCompat.checkSelfPermission(requireContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) speak();
                else Ui.toast(requireContext(), "Allow the microphone in your phone's settings to use your voice.");
            }, Manifest.permission.RECORD_AUDIO);
            return;
        }
        TextView b = find(R.id.speak);
        if (voice.on()) { voice.stop(); return; }
        if (!voice.start(requireContext(), live(f -> {
            b.setText("Checking…");
            b.setEnabled(false);
            JSONObject due = Alarms.due(), next = due != null ? due : Doses.next(Api.circle(), System.currentTimeMillis());
            JSONObject with = Json.of("circle", Json.str(Api.circle(), "id"), "next", Json.str(next, "id"));
            Api.run(() -> { try { return Api.form("/api/voice/intake", f, "audio/mp4", with); } finally { Voice.drop(f); } }, live(o -> { rest(b); heard(o); }), e -> { if (!gone()) { rest(b); Ui.toast(requireContext(), e.getMessage()); } });
        }))) { Ui.toast(requireContext(), "The microphone is busy. Try again."); return; }
        b.setText("Listening… tap when done");
    }
    private void rest(TextView b) { b.setText(R.string.speak); b.setEnabled(true); }
    private void heard(JSONObject o) {
        JSONObject m = Json.obj(o, "medicine");
        String text = Json.str(o, "text").trim();
        if (m.length() == 0) Ui.toast(requireContext(), text.isEmpty() ? "I didn't hear anything. Try again." : "I heard \"" + text + "\". Say the medicine's name, or tap the button.");
        else if (m.optBoolean("taken")) Ui.toast(requireContext(), Json.str(m, "name") + " is already noted.");
        else {
            JSONObject known = Json.byId(Json.list(Api.circle(), "medicines"), Json.str(m, "id"));
            if (known == null) take(Json.str(m, "id")); else offer(known);
        }
    }
}
