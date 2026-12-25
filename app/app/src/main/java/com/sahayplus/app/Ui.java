package com.sahayplus.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

final class Ui {
    /** A pastel and the darker shade of it that goes on top. */
    enum Tint {
        MINT(R.color.mint, R.color.mint_ink), LILAC(R.color.lilac, R.color.lilac_ink), SKY(R.color.sky, R.color.sky_ink),
        SUN(R.color.sun, R.color.sun_ink), PEACH(R.color.peach, R.color.peach_ink), ROSE(R.color.rose, R.color.rose_ink);
        final int back, ink;
        Tint(int back, int ink) { this.back = back; this.ink = ink; }
    }
    static final String EMERGENCY = "112";

    static void show(View v, boolean on) { v.setVisibility(on ? View.VISIBLE : View.GONE); }
    /** Sets a text, and hides the view when there's nothing to say. */
    static void text(TextView v, String s) { v.setText(s); show(v, !s.isEmpty()); }
    static void toast(Context c, String s) { Toast.makeText(c, s, Toast.LENGTH_LONG).show(); }
    /** The ones that aren't empty. */
    static List<String> parts(String... all) {
        List<String> out = new ArrayList<>();
        for (String s : all) if (s != null && !s.isEmpty()) out.add(s);
        return out;
    }
    /** A number stays on one line with its unit: "4:34 PM", "20 days". */
    static String join(String... all) { return String.join(" · ", parts(all)).replaceAll("(\\d) (?=\\w)", "$1\u00a0").replace("days left", "days\u00a0left"); }
    static void ask(Context c, String title, String text, String yes, Runnable then) {
        new MaterialAlertDialogBuilder(c).setTitle(title).setMessage(text).setPositiveButton(yes, (d, w) -> then.run()).setNegativeButton("Cancel", null).show();
    }
    /** One line of a list: an icon, a title, a line under it, and maybe a button. */
    static View row(ViewGroup into, int icon, Tint tint, String title, String sub, String button, Runnable tap) {
        View v = LayoutInflater.from(into.getContext()).inflate(R.layout.row, into, false);
        ImageView i = v.findViewById(R.id.icon);
        i.setImageResource(icon);
        i.setImageTintList(v.getContext().getColorStateList(tint.ink));
        i.setBackgroundTintList(v.getContext().getColorStateList(tint.back));
        ((TextView) v.findViewById(R.id.title)).setText(title);
        text(v.findViewById(R.id.sub), sub);
        Button b = v.findViewById(R.id.button);
        show(b, button != null);
        if (button != null) {
            b.setText(button);
            b.setContentDescription(button + ", " + title);
            b.setOnClickListener(x -> tap.run());
        }
        into.addView(v);
        return v;
    }
    static void empty(ViewGroup into, String text) { row(into, R.drawable.ic_heart, Tint.MINT, text, "", null, null); }
    /** Opens the dialler with the number filled in. The person presses call. */
    static void dial(Context c, String number) {
        try { c.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))); }
        catch (android.content.ActivityNotFoundException e) { toast(c, "This device can't make calls. The number is " + number); }
    }
    static void contacts(ViewGroup into, JSONObject circle) {
        for (JSONObject p : Json.list(circle, "contacts"))
            row(into, R.drawable.ic_phone, Tint.SKY, Json.str(p, "name"), join(Json.str(p, "relationship"), Json.str(p, "phone")), "Call", () -> dial(into.getContext(), Json.str(p, "phone")));
        row(into, R.drawable.ic_sos, Tint.ROSE, "Emergency services", EMERGENCY, "Call", () -> dial(into.getContext(), EMERGENCY));
    }
    /** Side by side is too narrow for large letters, so then they go under each other. */
    static void stack(LinearLayout cards) {
        if (cards.getResources().getConfiguration().fontScale <= 1.2f) return;
        cards.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; i < cards.getChildCount(); i++) {
            LinearLayout.LayoutParams p = (LinearLayout.LayoutParams) cards.getChildAt(i).getLayoutParams();
            p.width = LinearLayout.LayoutParams.MATCH_PARENT;
            p.weight = 0;
            p.setMarginStart(0);
            if (i > 0) p.topMargin = (int) (12 * cards.getResources().getDisplayMetrics().density);
        }
    }
    static void call(Context c, JSONObject circle) {
        LinearLayout list = new LinearLayout(c);
        list.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * c.getResources().getDisplayMetrics().density);
        list.setPadding(pad, 0, pad, 0);
        contacts(list, circle);
        new MaterialAlertDialogBuilder(c).setTitle("Call someone").setView(list).setNegativeButton("Close", null).show();
    }
    static String greeting() {
        int h = java.time.LocalTime.now(Day.ZONE).getHour();
        return h < 12 ? "Good morning," : h < 17 ? "Good afternoon," : "Good evening,";
    }
    /** Medicines take turns with the colours, so they are easier to tell apart. */
    static Tint tint(int i) { Tint[] t = {Tint.MINT, Tint.LILAC, Tint.PEACH, Tint.SKY}; return t[i % t.length]; }
    static int face(String level) { return level.equals("great") ? R.drawable.face_great : level.equals("not_great") ? R.drawable.face_low : R.drawable.face_okay; }
    static String feeling(String level) { return level.equals("great") ? "Feeling great" : level.equals("okay") ? "Feeling okay" : "Not feeling good"; }

    private Ui() {}
}
