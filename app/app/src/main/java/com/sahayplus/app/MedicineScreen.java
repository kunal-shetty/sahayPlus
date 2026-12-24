package com.sahayplus.app;

import android.os.Bundle;
import android.view.View;
import android.widget.TextView;

import com.google.android.material.timepicker.MaterialTimePicker;
import com.google.android.material.timepicker.TimeFormat;

import org.json.JSONObject;

import java.time.LocalTime;

/** Adds or changes one medicine. */
public class MedicineScreen extends Screen {
    private String time = "08:00";

    public MedicineScreen() { super(R.layout.screen_medicine); }
    static MedicineScreen of(String id) {
        Bundle b = new Bundle();
        b.putString("id", id);
        MedicineScreen s = new MedicineScreen();
        s.setArguments(b);
        return s;
    }
    private String id() { return requireArguments().getString("id", ""); }
    @Override void ready() {
        JSONObject m = Json.byId(Json.list(Api.circle(), "medicines"), id());
        boolean old = m != null;
        this.<TextView>find(R.id.title).setText(old ? "Edit medicine" : "Add a medicine");
        if (old) {
            put(R.id.name, Json.str(m, "name"));
            put(R.id.dosage, Json.str(m, "dosage"));
            put(R.id.about, Json.str(m, "about"));
            put(R.id.refill, Json.str(m, "refill"));
            time = Json.str(m, "time");
        }
        clock();
        tap(R.id.time, () -> {
            LocalTime t = Day.time(time);
            MaterialTimePicker p = new MaterialTimePicker.Builder().setTimeFormat(TimeFormat.CLOCK_12H).setHour(t.getHour()).setMinute(t.getMinute()).setTitleText("When is it taken?").build();
            p.addOnPositiveButtonClickListener(v -> { time = LocalTime.of(p.getHour(), p.getMinute()).toString(); if (!gone()) clock(); });
            p.show(getChildFragmentManager(), "time");
        });
        tap(R.id.save, () -> save(old));
        Ui.show(find(R.id.remove), old);
        tap(R.id.remove, () -> Ui.ask(requireContext(), "Remove this medicine?", "Its alarm stops, and its history goes too.", "Remove", () -> send("DELETE", "/api/medications/" + id(), null)));
        tap(R.id.back, () -> host().back());
    }
    private void put(int field, String s) { this.<TextView>find(field).setText(s); }
    private String value(int field) { return this.<TextView>find(field).getText().toString().trim(); }
    private void clock() { put(R.id.time, "Time: " + Day.clock(time)); }
    private void save(boolean old) {
        String name = value(R.id.name), dosage = value(R.id.dosage), refill = value(R.id.refill);
        if (name.isEmpty() || dosage.isEmpty()) { Ui.toast(requireContext(), "Please fill in the name and the dose."); return; }
        int hour = Day.time(time).getHour();
        JSONObject m = Json.of("name", name, "dosage", dosage, "time", time, "time_of_day", hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening",
                "simple_explanation", value(R.id.about), "refill_days_left", refill.isEmpty() ? null : Integer.valueOf(refill));
        if (!old) Json.put(m, "care_relationship_id", Json.str(Api.circle(), "id"));
        send(old ? "PATCH" : "POST", "/api/medications" + (old ? "/" + id() : ""), m);
    }
    /** Changing the list needs a connection, so the receiver's alarms never follow a change that was lost. */
    private void send(String method, String path, JSONObject body) {
        View b = find(R.id.save);
        b.setEnabled(false);
        Api.run(() -> { Api.json(method, path, body); return Api.fetch(Api.HOME); }, live(o -> host().back()), oops(b));
    }
}
