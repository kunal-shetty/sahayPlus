package com.sahayplus.app;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager2.widget.ViewPager2;

/** What Sahay+ does, in three pictures, then who this phone is for. Shown once on each phone. */
public class IntroScreen extends Screen {
    private static final int[] ART = {R.drawable.art_home, R.drawable.art_medicine, R.drawable.art_help};
    private static final String[] TITLES = {"Care that stays close", "Never miss a medicine", "Help is one tap away"};
    private static final String[] TEXTS = {
            "One calm place for a family to look after someone they love.",
            "A gentle alarm rings on time, even offline. If a dose is late, caregivers are told.",
            "Press SOS and every caregiver hears it. A hard jolt makes the phone ask if you're okay."};
    private static final int ROLE = ART.length;

    public IntroScreen() { super(R.layout.screen_intro); }
    static boolean seen(Context c) { return c.getSharedPreferences("phone", Context.MODE_PRIVATE).getBoolean("intro", false); }

    @Override boolean corners() { return true; }
    @Override void ready() {
        ViewPager2 pages = find(R.id.pages);
        pages.setAdapter(new Pages());
        pages.getChildAt(0).setDefaultFocusHighlightEnabled(false); // or a keyboard greys out the whole page
        // The picture drifts slower than the words, so the page has some depth
        pages.setPageTransformer((page, at) -> {
            View art = page.findViewById(R.id.art);
            float away = Math.min(1, Math.abs(at));
            if (art != null) {
                art.setTranslationX(-at * page.getWidth() * 0.35f);
                art.setScaleX(1 - 0.25f * away);
                art.setScaleY(1 - 0.25f * away);
            }
            page.setAlpha(1 - away);
        });
        LinearLayout dots = find(R.id.dots);
        for (int i = 0; i <= ROLE; i++) {
            View d = new View(requireContext());
            d.setBackgroundResource(R.drawable.dot);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(9), dp(9));
            p.setMargins(dp(4), 0, dp(4), 0);
            dots.addView(d, p);
        }
        pages.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() {
            @Override public void onPageSelected(int at) {
                if (gone()) return;
                for (int i = 0; i <= ROLE; i++) mark(dots.getChildAt(i), i == at);
                find(R.id.next).setVisibility(at == ROLE ? View.INVISIBLE : View.VISIBLE);
                IntroScreen.this.<TextView>find(R.id.skip).setText(at == ROLE ? "I already have an account" : "Skip for now");
            }
        });
        tap(R.id.next, () -> pages.setCurrentItem(pages.getCurrentItem() + 1));
        tap(R.id.skip, () -> { if (pages.getCurrentItem() == ROLE) sign(null); else pages.setCurrentItem(ROLE); });
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    /** The dot of this page stretches into a bar. */
    private void mark(View dot, boolean on) {
        ValueAnimator a = ValueAnimator.ofInt(dot.getLayoutParams().width, dp(on ? 28 : 9)).setDuration(260);
        a.addUpdateListener(v -> { dot.getLayoutParams().width = (int) v.getAnimatedValue(); dot.requestLayout(); });
        a.start();
        dot.animate().alpha(on ? 1 : 0.25f).setDuration(260);
    }
    private void sign(String role) {
        requireContext().getSharedPreferences("phone", Context.MODE_PRIVATE).edit().putBoolean("intro", true).apply();
        SignScreen s = new SignScreen();
        Bundle b = new Bundle();
        b.putString("role", role);
        s.setArguments(b);
        host().push(s);
    }

    private final class Pages extends RecyclerView.Adapter<RecyclerView.ViewHolder> {
        @Override public int getItemCount() { return ROLE + 1; }
        @Override public int getItemViewType(int at) { return at == ROLE ? 1 : 0; }
        @NonNull @Override public RecyclerView.ViewHolder onCreateViewHolder(@NonNull ViewGroup into, int type) {
            View v = LayoutInflater.from(into.getContext()).inflate(type == 1 ? R.layout.intro_role : R.layout.intro_page, into, false);
            if (type == 1) {
                v.findViewById(R.id.receiver).setOnClickListener(x -> sign("receiver"));
                v.findViewById(R.id.giver).setOnClickListener(x -> sign("giver"));
            } else { // floats a little, and stands still when animations are off
                View art = v.findViewById(R.id.art);
                ObjectAnimator f = ObjectAnimator.ofFloat(art, View.TRANSLATION_Y, -dp(6), dp(6)).setDuration(2600);
                f.setRepeatCount(ValueAnimator.INFINITE);
                f.setRepeatMode(ValueAnimator.REVERSE);
                f.setInterpolator(new AccelerateDecelerateInterpolator());
                v.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
                    @Override public void onViewAttachedToWindow(@NonNull View x) { if (ValueAnimator.areAnimatorsEnabled()) f.start(); }
                    @Override public void onViewDetachedFromWindow(@NonNull View x) { f.cancel(); }
                });
            }
            return new RecyclerView.ViewHolder(v) {};
        }
        @Override public void onBindViewHolder(@NonNull RecyclerView.ViewHolder h, int at) {
            if (at == ROLE) return;
            ((ImageView) h.itemView.findViewById(R.id.art)).setImageResource(ART[at]);
            ((TextView) h.itemView.findViewById(R.id.title)).setText(TITLES[at]);
            ((TextView) h.itemView.findViewById(R.id.text)).setText(TEXTS[at]);
        }
    }
}
