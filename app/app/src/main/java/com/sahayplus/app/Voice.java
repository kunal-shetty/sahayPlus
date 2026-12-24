package com.sahayplus.app;

import android.content.Context;
import android.media.MediaRecorder;
import android.os.Build;
import android.util.Log;

import java.io.File;
import java.io.IOException;

/** Records a few words. Stops by itself after eight seconds. */
final class Voice {
    private static final int LONGEST = 8_000;
    private final Runnable stop = this::stop;
    private MediaRecorder mic;
    private File file;
    private Api.Ok<File> done;

    boolean on() { return mic != null; }
    @SuppressWarnings("deprecation")
    boolean start(Context c, Api.Ok<File> then) {
        file = new File(c.getCacheDir(), "said.m4a");
        MediaRecorder m = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(c) : new MediaRecorder();
        try {
            m.setAudioSource(MediaRecorder.AudioSource.MIC);
            m.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            m.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            m.setAudioSamplingRate(16_000);
            m.setAudioEncodingBitRate(48_000);
            m.setOutputFile(file.getPath());
            m.prepare();
            m.start();
        } catch (IOException | RuntimeException e) {
            Log.w("Voice", "Couldn't record", e);
            m.release();
            return false;
        }
        mic = m;
        done = then;
        Api.main.postDelayed(stop, LONGEST);
        return true;
    }
    void stop() { if (end()) done.on(file); }
    void cancel() { if (end()) drop(file); }
    /** False when nothing was recorded. */
    private boolean end() {
        if (mic == null) return false;
        Api.main.removeCallbacks(stop);
        try { mic.stop(); } catch (RuntimeException e) { Log.d("Voice", "Nothing recorded"); } // tapped twice at once: the empty file gets a clear answer
        mic.release();
        mic = null;
        return true;
    }
    static void drop(File f) { if (!f.delete()) Log.d("Voice", "The recording was gone already"); }
}
