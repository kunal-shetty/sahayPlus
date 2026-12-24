package com.sahayplus.app;

import android.os.Bundle;
import android.view.View;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

/** One screen. It draws from the saved copies, and draws again whenever they change. */
public abstract class Screen extends Fragment {
    private View root;

    Screen(int layout) { super(layout); }
    /** Which tab lights up, or 0 to hide the bar. */
    int tab() { return 0; }
    /** What this screen reads besides today, or null. */
    String path() { return null; }
    /** Screens from before the day itself have coloured corners. */
    boolean corners() { return false; }
    abstract void ready();
    /** Something may have changed. */
    void draw() {}

    MainActivity host() { return (MainActivity) requireActivity(); }
    <T extends View> T find(int id) { return root.findViewById(id); }
    void tap(int id, Runnable r) { find(id).setOnClickListener(v -> r.run()); }

    @Override public final void onViewCreated(@NonNull View v, @Nullable Bundle saved) {
        root = v;
        ready();
        draw();
    }
    @Override public void onStart() { super.onStart(); host().shown(this); }
    @Override public void onDestroyView() { super.onDestroyView(); root = null; }
    boolean gone() { return root == null; }

    /** Wraps a callback so it's dropped if this view has gone. */
    <T> Api.Ok<T> live(Api.Ok<T> f) {
        View at = root;
        return v -> { if (root != null && root == at) f.on(v); };
    }
    /** Says what went wrong, and turns the button back on. */
    Api.Err oops(View button) {
        View at = root;
        return e -> {
            if (root == null || root != at) return;
            button.setEnabled(true);
            Ui.toast(requireContext(), e.getMessage());
        };
    }
}
