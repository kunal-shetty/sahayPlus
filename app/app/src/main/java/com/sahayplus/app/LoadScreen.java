package com.sahayplus.app;

/** Signed in, but nothing saved on the phone yet. */
public class LoadScreen extends Screen {
    public LoadScreen() { super(R.layout.screen_load); }
    @Override boolean corners() { return true; }
    @Override void ready() { tap(R.id.out, Api::signOut); }
    @Override void draw() { if (Api.home() != null) host().go(host()::begin); }
}
