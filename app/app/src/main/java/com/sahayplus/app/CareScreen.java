package com.sahayplus.app;

import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.TextView;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.progressindicator.LinearProgressIndicator;

import org.json.JSONObject;

import java.util.List;

/** The caregiver's day: what needs them now, today's medicines, and what happened. */
public class CareScreen extends Screen {
    public CareScreen() { super(R.layout.screen_care); }
    @Override int tab() { return R.id.nav_today; }
    @Override void ready() {
        find(R.id.hero).setClipToOutline(true);
        Ui.stack(find(R.id.links));
        tap(R.id.person, this::choose);
        tap(R.id.sosDone, () -> Ui.ask(requireContext(), "End the alert?", "Do this once you know they are safe. Everyone is told you answered.", "End alert",
                () -> Outbox.add("safe", Json.str(Api.circle(), "id"))));
        tap(R.id.sosCall, this::call);
        tap(R.id.checkCall, this::call);
        tap(R.id.call, this::call);
        tap(R.id.message, () -> host().tab(R.id.nav_messages));
        tap(R.id.waiting, () -> host().tab(R.id.nav_more));
        tap(R.id.notesOff, () -> host().tab(R.id.nav_more));
    }
    @Override void draw() {
        JSONObject c = Api.circle();
        if (c == null) return;
        boolean active = Json.str(c, "status").equals("active");
        String name = Json.str(Json.obj(c, "receiver"), "name");
        this.<TextView>find(R.id.greeting).setText("Caring for");
        this.<TextView>find(R.id.name).setText(name);
        Ui.show(find(R.id.person), Json.list(Api.home(), "circles").size() > 1);
        Ui.show(find(R.id.pending), !active);
        this.<TextView>find(R.id.pending).setText("Waiting for " + name + "'s main caregiver to approve you.");
        Ui.show(find(R.id.day), active);
        Ui.show(find(R.id.notesOff), !Notes.allowed(requireContext()));

        JSONObject sos = Json.obj(c, "sos"), check = Json.obj(c, "check");
        Ui.show(find(R.id.sosCard), Json.has(c, "sos"));
        this.<TextView>find(R.id.sosText).setText(name + " pressed SOS at " + Day.when(Json.str(sos, "at")) + ".");
        Ui.show(find(R.id.checkCard), Json.str(check, "status").equals("escalating"));
        this.<TextView>find(R.id.checkText).setText("Their phone felt a hard jolt at " + Day.when(Json.str(check, "at")) + " and " + name + " did not answer \"Are you okay?\".");
        int waiting = c.optInt("waiting");
        Ui.show(find(R.id.waiting), waiting > 0);
        this.<TextView>find(R.id.waiting).setText(waiting == 1 ? "1 caregiver is waiting for you to approve them" : waiting + " caregivers are waiting for you to approve them");
        if (!active) return;

        JSONObject w = Json.obj(c, "wellness");
        this.<ImageView>find(R.id.face).setImageResource(Ui.face(Json.str(w, "level")));
        find(R.id.face).setAlpha(w.length() == 0 ? 0.35f : 1);
        this.<TextView>find(R.id.feeling).setText(w.length() == 0 ? "No check-in yet today"
                : Ui.join(Ui.feeling(Json.str(w, "level")), Day.when(Json.str(w, "at"))) + (Json.str(w, "note").isEmpty() ? "" : "\n" + Json.str(w, "note")));

        ViewGroup list = find(R.id.list);
        list.removeAllViews();
        long now = System.currentTimeMillis();
        List<JSONObject> late = Doses.late(c, now, Doses.LATE);
        int taken = 0;
        for (JSONObject m : Json.list(c, "medicines")) {
            boolean isLate = late.contains(m);
            if (m.optBoolean("taken")) taken++;
            String at = Json.str(m, "taken_at"), state = m.optBoolean("taken") ? "Taken" + (at.isEmpty() ? "" : " at " + Day.clock(Day.ms(at)))
                    : m.optBoolean("skipped") ? "Skipped" : (isLate ? "Not taken, due " : "Due ") + Day.clock(Json.str(m, "time"));
            View row = Ui.row(list, m.optBoolean("taken") ? R.drawable.ic_check : R.drawable.ic_pill, isLate ? Ui.Tint.ROSE : m.optBoolean("taken") ? Ui.Tint.MINT : Ui.Tint.LILAC, Json.str(m, "name"), Ui.join(state, Json.str(m, "dosage")), "Change", () -> change(m));
            if (isLate || m.optBoolean("taken")) ((TextView) row.findViewById(R.id.sub)).setTextColor(requireContext().getColor(isLate ? R.color.bad : R.color.good));
        }
        int all = list.getChildCount();
        this.<TextView>find(R.id.listTitle).setText("Today's medicines");
        this.<TextView>find(R.id.progress).setText(all == 0 ? "No medicines yet" : taken + " of " + all + " medicines taken" + (late.isEmpty() ? "" : ", " + late.size() + " late"));
        LinearProgressIndicator bar = find(R.id.bar);
        Ui.show(bar, all > 0);
        bar.setMax(Math.max(1, all));
        bar.setProgressCompat(taken, true);
        if (all == 0) Ui.empty(list, "No medicines yet. Add them under Medicines.");

        ViewGroup events = find(R.id.events);
        events.removeAllViews();
        int shown = 0;
        for (JSONObject e : Json.list(c, "recent")) if (shown++ < 10) Ui.row(events, icon(Json.str(e, "type")), tint(Json.str(e, "type")), happened(e), Ui.join(Day.when(Json.str(e, "at")), Json.str(e, "by")), null, null);
        if (shown == 0) Ui.empty(events, "Nothing yet.");
    }
    private static int icon(String type) {
        return type.equals("medication_taken") ? R.drawable.ic_check : type.equals("medication_skipped") ? R.drawable.ic_skip : type.startsWith("wellness") || type.equals("safety_check_dismissed") ? R.drawable.ic_heart
                : type.startsWith("help") || type.startsWith("safety") ? R.drawable.ic_sos : R.drawable.ic_activity;
    }
    private static Ui.Tint tint(String type) {
        return type.equals("medication_taken") || type.equals("safety_check_dismissed") ? Ui.Tint.MINT : type.equals("medication_skipped") ? Ui.Tint.SUN : type.startsWith("wellness") ? Ui.Tint.LILAC
                : type.startsWith("help") || type.startsWith("safety") ? Ui.Tint.ROSE : Ui.Tint.SKY;
    }
    static String happened(JSONObject e) {
        String medicine = Json.str(e, "medicine").isEmpty() ? "A medicine" : Json.str(e, "medicine"), note = Json.str(e, "note");
        switch (Json.str(e, "type")) {
            case "medication_taken": return medicine + " taken";
            case "medication_skipped": return medicine + " skipped";
            case "dose_changed": return Ui.join(medicine + " dose changed", note);
            case "safety_check_triggered": return "\"Are you okay?\" was asked";
            case "safety_check_escalated": return "No answer to \"Are you okay?\"";
            case "safety_check_dismissed": return "Said they are okay";
            default:
                if (!note.isEmpty()) return note;
                String type = Json.str(e, "type").replace('_', ' ');
                return type.isEmpty() ? "Update" : Character.toUpperCase(type.charAt(0)) + type.substring(1);
        }
    }
    private void change(JSONObject m) {
        String id = Json.str(m, "id");
        JSONObject c = Api.circle();
        boolean open = !m.optBoolean("taken") && !m.optBoolean("skipped");
        String[] what = open ? new String[]{"They took it", "Skip it today"} : new String[]{"Undo, it's not taken yet"};
        new MaterialAlertDialogBuilder(requireContext()).setTitle(Json.str(m, "name"))
                .setItems(what, (d, i) -> Alarms.mark(requireContext(), c, id, open && i == 0, !open)).show();
    }
    private void choose() {
        List<JSONObject> all = Json.list(Api.home(), "circles");
        String[] names = new String[all.size()];
        for (int i = 0; i < names.length; i++) names[i] = Json.str(Json.obj(all.get(i), "receiver"), "name");
        new MaterialAlertDialogBuilder(requireContext()).setTitle("Who do you want to see?")
                .setItems(names, (d, i) -> Api.choose(Json.str(all.get(i), "id"))).show();
    }
    private void call() { Ui.call(requireContext(), Api.circle()); }
}
