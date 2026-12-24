package com.sahayplus.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;

import org.json.JSONObject;

import java.util.List;

/** Settings for both sides: what the phone needs to be allowed, the care team, contacts, and signing out. */
public class MoreScreen extends Screen {
    private List<JSONObject> team;
    private String of = "";

    public MoreScreen() { super(R.layout.screen_more); }
    @Override int tab() { return R.id.nav_more; }
    @Override void ready() {
        boolean receiver = Api.receiver();
        Ui.show(find(R.id.back), receiver);
        tap(R.id.back, () -> host().back());
        tap(R.id.out, () -> {
            int left = Outbox.size();
            String alarms = Api.receiver() ? "Medicine alarms stop on this phone." : "This phone stops getting notifications.";
            Ui.ask(requireContext(), "Sign out?", alarms + (left == 0 ? "" : " Some things you did have not been sent yet and will be lost."), "Sign out", Api::signOut);
        });
        Ui.show(find(R.id.link), !receiver);
        tap(R.id.link, () -> host().push(new LinkScreen()));
        tap(R.id.addContact, this::contact);
    }
    @Override public void onResume() { super.onResume(); draw(); } // back from the phone's settings
    @Override void draw() {
        permissions();
        JSONObject c = Api.circle();
        boolean active = Json.str(c, "status").equals("active"), mine = Json.str(c, "access").equals("primary");
        String id = Json.str(c, "id");
        Ui.show(find(R.id.circle), active);
        if (!active) return;
        if (!id.equals(of)) { of = id; team = null; loadTeam(); }
        team(mine, id);
        ViewGroup contacts = find(R.id.contacts);
        contacts.removeAllViews();
        for (JSONObject p : Json.list(c, "contacts"))
            Ui.row(contacts, R.drawable.ic_phone, Ui.Tint.SKY, Json.str(p, "name"), Ui.join(Json.str(p, "relationship"), Json.str(p, "phone")), mine ? "Remove" : "Call", () -> {
                if (!mine) Ui.dial(requireContext(), Json.str(p, "phone"));
                else Ui.ask(requireContext(), "Remove " + Json.str(p, "name") + "?", "They won't be shown when someone needs to call for help.", "Remove",
                        () -> change("DELETE", "/api/emergency-contacts/" + Json.str(p, "id"), null));
            });
        if (contacts.getChildCount() == 0) Ui.empty(contacts, "No one yet. These people are one tap away in an emergency.");
        Ui.show(find(R.id.addContact), mine);
    }

    // ---- The care team ----
    private void loadTeam() {
        String id = of;
        Api.run(() -> Json.list(Api.json("GET", "/api/care-relationships/" + id + "/members", null), "members"),
                live(l -> { if (id.equals(of)) { team = l; draw(); } }), orElse(() -> of = ""));
    }
    /** Forgets that the team was asked for, so the next draw tries again. */
    private Api.Err orElse(Runnable r) { return e -> { if (!gone()) r.run(); }; }
    private void team(boolean mine, String circle) {
        ViewGroup list = find(R.id.team);
        list.removeAllViews();
        if (team == null) { Ui.empty(list, "Loading…"); return; }
        for (JSONObject p : team) {
            String who = Json.str(p, "user_id"), name = Json.str(p, "name"), path = "/api/care-relationships/" + circle + "/members/" + who;
            boolean pending = Json.str(p, "status").equals("pending"), main = Json.str(p, "member_role").equals("primary");
            Ui.row(list, R.drawable.ic_more, pending ? Ui.Tint.SUN : Ui.tint(list.getChildCount()), name, pending ? "Wants to join" : main ? "Main caregiver" : "Caregiver", !mine || main ? null : pending ? "Answer" : "Change", () -> {
                String[] what = pending ? new String[]{"Approve", "Decline"} : new String[]{"Make main caregiver", "Remove"};
                new MaterialAlertDialogBuilder(requireContext()).setTitle(name).setItems(what, (d, i) -> {
                    if (i == 0) change("PATCH", path, Json.of("action", pending ? "approve" : "make_primary"));
                    else change("DELETE", path, null);
                }).show();
            });
        }
    }
    private void change(String method, String path, JSONObject body) {
        Api.run(() -> { Api.json(method, path, body); return Api.fetch(Api.HOME); }, live(o -> loadTeam()), e -> { if (!gone()) Ui.toast(requireContext(), e.getMessage()); });
    }
    private void contact() {
        View v = LayoutInflater.from(requireContext()).inflate(R.layout.contact, null);
        String circle = Json.str(Api.circle(), "id");
        new MaterialAlertDialogBuilder(requireContext()).setTitle("Emergency contact").setView(v).setNegativeButton("Cancel", null).setPositiveButton("Add", (d, w) -> {
            String name = ((TextView) v.findViewById(R.id.name)).getText().toString().trim(), phone = ((TextView) v.findViewById(R.id.phone)).getText().toString().trim();
            if (name.isEmpty() || phone.isEmpty()) { Ui.toast(requireContext(), "A contact needs a name and a phone number."); return; }
            change("POST", "/api/emergency-contacts", Json.of("care_relationship_id", circle, "name", name, "phone", phone,
                    "relationship", ((TextView) v.findViewById(R.id.relationship)).getText().toString().trim()));
        }).show();
    }

    // ---- What the phone must allow ----
    private void permissions() {
        ViewGroup list = find(R.id.permissions);
        list.removeAllViews();
        android.content.Context c = requireContext();
        boolean receiver = Api.receiver(), notes = Notes.allowed(c);
        Ui.row(list, R.drawable.ic_bell, notes ? Ui.Tint.MINT : Ui.Tint.ROSE, "Notifications", notes ? "On" : receiver ? "Off. Medicine alarms can't ring." : "Off. You won't hear about an SOS or a missed medicine.", notes ? "Sounds" : "Turn on", () -> {
            if (notes || Build.VERSION.SDK_INT < 33) settings();
            else host().allowNotifications(() -> {
                if (!Notes.allowed(c) && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) settings(); // the system won't ask again
                Alarms.update(c, false);
                if (!gone()) draw();
            });
        });
        if (!receiver) return;
        if (!Alarms.exact(c)) Ui.row(list, R.drawable.ic_alarm, Ui.Tint.ROSE, "Alarms on time", "Off. Medicines may ring late.", "Turn on", () -> {
            if (Build.VERSION.SDK_INT >= 31) open(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + c.getPackageName())));
        });
        if (!Notes.fullScreen(c)) Ui.row(list, R.drawable.ic_shield, Ui.Tint.ROSE, "Alarm on the lock screen", "Off. You only get a notification.", "Turn on", () -> {
            if (Build.VERSION.SDK_INT >= 34) open(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + c.getPackageName())));
        });
        boolean place = Help.mayLocate(c);
        Ui.row(list, R.drawable.ic_pin, Ui.Tint.LILAC, "Location with an SOS", place ? "On. Sent only when you press SOS." : "Off", place ? null : "Turn on", () ->
                host().allow(() -> { if (!gone()) draw(); }, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION));
    }
    private void settings() { open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, requireContext().getPackageName())); }
    private void open(Intent i) {
        try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { Ui.toast(requireContext(), "Open this app in your phone's settings."); }
    }
}
