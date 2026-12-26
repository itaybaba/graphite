package app.graphite.tracker;

import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Where the app keeps its data: one file for each key, in the app's own folder.
 *
 * The page hands over every change the moment it is made. A change is written to a new file, forced onto the disk, and
 * only then put in the place of the old file, so a file is always whole: either the old one or the new one. The page's
 * own storage in a WebView is written a second or more after the change, which a swipe that closes the app can beat.
 */
final class Store {
    private static final String TAG = "GraphiteStore";
    private static final Object GONE = new Object();
    private static final String NOTES = ".sync";

    private final File dir;
    /** What was on disk when the app started, read while the page is still loading. Each key is handed out once. */
    private final ConcurrentHashMap<String, String> early = new ConcurrentHashMap<>();
    private final CountDownLatch read = new CountDownLatch(1);
    /**
     * Changes not on disk yet, in the order they are written. A key stays here until its newest value is written.
     * The notes about some data (its key and ".sync") always come after the data itself, see change() and drain().
     */
    private final Map<String, Object> pending = new LinkedHashMap<>();
    private volatile boolean failed;
    private final ExecutorService writer = Executors.newSingleThreadExecutor(r -> new Thread(r, "graphite-store"));

    Store(File dir) {
        this.dir = dir;
        new Thread(() -> {
            try {
                dir.mkdirs();
                File[] files = dir.listFiles();
                if (files != null) for (File f : files) {
                    // A new file that never took its place: the app was stopped while writing. The old file is the truth.
                    if (f.getName().endsWith(".tmp")) { f.delete(); continue; }
                    try { early.put(URLDecoder.decode(f.getName(), "UTF-8"), text(f)); }
                    catch (IOException | RuntimeException e) { Log.w(TAG, "could not read " + f.getName(), e); }
                }
            } finally { read.countDown(); }
        }, "graphite-read").start();
    }

    String get(String key) {
        Object waiting = waiting(key);
        if (waiting != null) return waiting == GONE ? null : (String) waiting;
        try { read.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        String first = early.remove(key);
        if (first != null) return first;
        // The write may have finished between the two looks above.
        waiting = waiting(key);
        if (waiting != null) return waiting == GONE ? null : (String) waiting;
        File f = file(key);
        try { return f.isFile() ? text(f) : null; } catch (IOException e) { Log.w(TAG, "could not read " + key, e); return null; }
    }

    private Object waiting(String key) { synchronized (pending) { return pending.get(key); } }

    /** False when the change before this one could not be written. This one is kept and tried all the same. */
    boolean put(String key, String value) { change(key, value); return !failed; }
    void remove(String key) { change(key, GONE); }

    private void change(String key, Object value) {
        synchronized (pending) {
            // Newer notes may speak of newer data, so they go to the end of the line. Newer data takes the place of the older.
            if (key.contains(NOTES)) pending.remove(key);
            pending.put(key, value);
        }
        early.remove(key);
        writer.execute(this::drain);
    }

    private void drain() {
        boolean bad = false;
        // Notes that got ahead of their data would make the next start take what is missing for deleted. So once something could not
        // be written, whatever else belongs to the same data waits too.
        Set<String> stuck = new HashSet<>();
        Map<String, Object> now;
        synchronized (pending) { now = new LinkedHashMap<>(pending); }
        for (Map.Entry<String, Object> e : now.entrySet()) {
            String key = e.getKey(), data = key.contains(NOTES) ? key.substring(0, key.indexOf(NOTES)) : key;
            Object value = e.getValue();
            if (stuck.contains(data)) continue;
            try {
                File f = file(key);
                if (value == GONE) { if (f.exists() && !f.delete()) throw new IOException("delete failed"); }
                else write(f, (String) value);
                // Gone from the list only if nothing newer came in meanwhile.
                synchronized (pending) { pending.remove(key, value); }
            } catch (IOException | RuntimeException x) {
                // Kept in the list: the page still gets the newest value, and the next change tries again.
                Log.e(TAG, "could not save " + key, x);
                bad = true;
                stuck.add(data);
            }
        }
        failed = bad;
    }

    /** Waits until everything handed over so far is on disk. Called when the app leaves the screen. */
    void flush() {
        try { writer.submit(this::drain).get(3, TimeUnit.SECONDS); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        catch (Exception e) { Log.w(TAG, "flush", e); }
    }

    private File file(String key) {
        try { return new File(dir, URLEncoder.encode(key, "UTF-8")); }
        catch (IOException e) { throw new IllegalStateException(e); }
    }

    private void write(File f, String value) throws IOException {
        File tmp = new File(dir, f.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(value.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        }
        if (!tmp.renameTo(f)) { tmp.delete(); throw new IOException("rename failed"); }
    }

    static String text(File f) throws IOException {
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.max(32, f.length()));
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
