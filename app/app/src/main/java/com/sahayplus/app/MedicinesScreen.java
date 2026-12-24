package com.sahayplus.app;

import android.view.ViewGroup;

import org.json.JSONObject;

/** The medicines a person takes. Only the main caregiver changes them. */
public class MedicinesScreen extends Screen {
    public MedicinesScreen() { super(R.layout.screen_medicines); }
    @Override int tab() { return R.id.nav_medicines; }
    @Override void ready() { tap(R.id.add, () -> host().push(MedicineScreen.of(""))); }
    @Override void draw() {
        JSONObject c = Api.circle();
        boolean mine = Json.str(c, "access").equals("primary");
        Ui.show(find(R.id.add), mine);
        ViewGroup list = find(R.id.list);
        list.removeAllViews();
        for (JSONObject m : Json.list(c, "medicines")) {
            int refill = m.isNull("refill") ? -1 : m.optInt("refill", -1);
            String left = refill < 0 ? "" : refill == 1 ? "1 day left" : refill + " days left";
            Ui.row(list, R.drawable.ic_pill, Ui.tint(list.getChildCount()), Json.str(m, "name"), Ui.join(Day.clock(Json.str(m, "time")), Json.str(m, "dosage"), Json.str(m, "food"), left),
                    mine ? "Edit" : null, () -> host().push(MedicineScreen.of(Json.str(m, "id"))));
        }
        if (list.getChildCount() == 0) Ui.empty(list, mine ? "Add the first medicine. Their phone will ring at its time." : "No medicines yet. The main caregiver can add them.");
    }
}
