package app.graphite.tracker;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.util.function.BiConsumer;
import java.util.zip.GZIPInputStream;

/**
 * Keeps the app up to date from its releases on GitHub.
 *
 * A release has a note, update.json, signed with the key the app itself is signed with. It names the newest page (all
 * of the app's own code) and the newest APK (this small shell around it). Almost every update is only a page. An APK is
 * needed only when the shell changed, and a page says which shell it needs.
 */
final class Updater {
    private static final String TAG = "GraphiteUpdate";
    private static final String RELEASES = "https://github.com/itaybaba/graphite/releases";
    private static final long PAUSE = 30 * 60_000, RETRY = 60_000;

    private final Context app;
    private final String releases;
    private final BiConsumer<String, String> tell;
    /** The page that was fetched: index.html, and a note with its build, its time, the shell it was fetched by and whether it reports that it started. */
    private final File dir, page, note, trying, bad;
    /** A newer page that has not been shown yet, with its note, and a mark that it has to wait until the person takes it. */
    private final File next, nextNote, ask;
    /** The APK that was fetched: app.apk, and a note with its code and version. */
    private final File apk, apkNote;
    private long pause;
    private boolean checking;

    /** @param test where a test build looks instead of GitHub, or null */
    Updater(Context context, String test, BiConsumer<String, String> tell) {
        app = context.getApplicationContext();
        releases = test == null ? RELEASES : test;
        this.tell = tell;
        dir = new File(app.getNoBackupFilesDir(), "app");
        page = new File(dir, "index.html"); note = new File(dir, "note"); trying = new File(dir, "trying"); bad = new File(dir, "bad");
        next = new File(dir, "next.html"); nextNote = new File(dir, "next-note"); ask = new File(dir, "ask");
        apk = new File(dir, "app.apk"); apkNote = new File(dir, "apk-note");
    }

    // ---------- the page ----------

    private static String[] lines(File f) {
        try { return f.isFile() ? Store.text(f).split("\n") : new String[0]; }
        catch (IOException | RuntimeException e) { Log.w(TAG, f.getName(), e); return new String[0]; }
    }
    private static void write(File f, byte[] bytes) throws IOException {
        File tmp = new File(f.getPath() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(bytes); out.getFD().sync(); }
        if (!tmp.renameTo(f)) throw new IOException("rename " + f.getName());
    }
    private static void write(File f, String text) throws IOException { write(f, text.getBytes(StandardCharsets.UTF_8)); }

    /** The note of the fetched page, if that belongs to this version of the app and is newer than the one built in. */
    private String[] fetched() {
        String[] l = usable(page, note);
        if (l == null) trying.delete();
        return l;
    }
    private static String[] usable(File page, File note) {
        String[] l = lines(note);
        try { if (page.isFile() && l.length >= 3 && l[2].equals(String.valueOf(BuildInfo.VERSION_CODE)) && Long.parseLong(l[1]) > BuildInfo.BUILT) return l; }
        catch (NumberFormatException e) { Log.w(TAG, "note", e); }
        // From an older version of the app, or unreadable: the built-in page is the newer one.
        note.delete(); page.delete();
        return null;
    }
    /** The note of the newest page here, shown already or not, or null when that is the one built in. */
    private String[] newest() {
        String[] l = usable(next, nextNote);
        return l == null ? fetched() : l;
    }

    /** Whether a newer page is shown by itself. If not, it waits for take(). */
    synchronized void auto(boolean on) {
        if (on) { ask.delete(); return; }
        dir.mkdirs();
        try { if (!ask.isFile()) write(ask, "1"); } catch (IOException e) { Log.w(TAG, "ask", e); }
    }
    /** From here on the newer page is the one to show. */
    synchronized void take() {
        if (usable(next, nextNote) == null) return;
        note.delete(); trying.delete();
        if (!next.renameTo(page) || !nextNote.renameTo(note)) Log.w(TAG, "take");
    }

    /** The page to show, or null for the one built in. A fetched page that failed to start three times in a row is dropped for good. */
    synchronized File pageToShow() {
        if (!ask.isFile()) take();
        String[] l = fetched();
        if (l == null) return null;
        if (l.length < 4 || !l[3].equals("1")) return page;
        String[] t = lines(trying);
        int times = t.length == 2 && t[0].equals(l[0]) && t[1].matches("\\d") ? Integer.parseInt(t[1]) : 0;
        try {
            if (times >= 3) {
                Log.e(TAG, "page " + l[0] + " does not start, back to the built-in one");
                write(bad, l[0]);
                note.delete(); page.delete(); trying.delete();
                return null;
            }
            write(trying, l[0] + "\n" + (times + 1));
        } catch (IOException e) { Log.w(TAG, "trying", e); }
        return page;
    }
    /** The page has drawn its first screen. */
    synchronized void started() { trying.delete(); }

    synchronized boolean isNewer(String build, long time) {
        String[] l = newest(), b = lines(bad);
        if (b.length > 0 && b[0].equals(build)) return false;
        return !build.equals(l == null ? BuildInfo.PAGE : l[0]) && time > (l == null ? BuildInfo.BUILT : Long.parseLong(l[1]));
    }
    /** Keeps a newer page for the next start, if it is the Graphite page, whole, and the version that was announced. */
    void keep(String html, String build, long time) throws IOException {
        if (!html.contains("<meta name=\"graphite-build\" content=\"" + build + "\">") || !html.contains("<title>Graphite") || !html.trim().endsWith("</html>")) throw new IOException("not the page");
        synchronized (this) {
            if (!isNewer(build, time)) return;
            dir.mkdirs();
            nextNote.delete();
            write(next, html.getBytes(StandardCharsets.UTF_8));
            write(nextNote, build + "\n" + time + "\n" + BuildInfo.VERSION_CODE + "\n" + (html.contains("<meta name=\"graphite-starts\"") ? 1 : 0) + "\n");
        }
        tell.accept("__graphiteUpdated", "'" + build + "'");
    }

    /** What is ready, for a page that was not there yet when it was announced. */
    synchronized String waiting() {
        String[] l = newest(), a = readyApk();
        try { return new JSONObject().put("page", l == null ? "" : l[0]).put("app", a == null ? "" : a[1]).toString(); }
        catch (JSONException e) { return "{}"; }
    }

    // ---------- GitHub ----------

    /** Looks for something newer, at most every half hour. Without a network it tries again the next time the app comes up. */
    void check() {
        synchronized (this) {
            long now = SystemClock.elapsedRealtime();
            if (checking || pause != 0 && now < pause) return;
            checking = true;
        }
        new Thread(() -> {
            boolean ok = false;
            try { look(); ok = true; }
            catch (IOException | GeneralSecurityException | JSONException | RuntimeException e) { Log.w(TAG, "check: " + e); }
            synchronized (this) { checking = false; pause = SystemClock.elapsedRealtime() + (ok ? PAUSE : RETRY); }
        }, "update").start();
    }

    private void look() throws IOException, GeneralSecurityException, JSONException {
        JSONObject signed = new JSONObject(new String(download(releases + "/latest/download/update.json", 1 << 16), StandardCharsets.UTF_8));
        byte[] data = signed.getString("data").getBytes(StandardCharsets.UTF_8);
        java.security.Signature check = java.security.Signature.getInstance("SHA256withRSA");
        check.initVerify(CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(ownSignature().toByteArray())));
        check.update(data);
        if (!check.verify(Base64.decode(signed.getString("sign"), Base64.DEFAULT))) throw new GeneralSecurityException("wrong signature");

        JSONObject news = new JSONObject(new String(data, StandardCharsets.UTF_8)), p = news.getJSONObject("page"), a = news.getJSONObject("apk");
        String from = releases + "/download/" + name(news.getString("tag")) + "/";
        String build = name(p.getString("build"));
        if (p.getInt("needs") <= BuildInfo.VERSION_CODE && isNewer(build, p.getLong("built"))) {
            try (InputStream in = new GZIPInputStream(new ByteArrayInputStream(file(from, p, 16 << 20)))) { keep(new String(all(in, 32 << 20), StandardCharsets.UTF_8), build, p.getLong("built")); }
        }
        int code = a.getInt("code");
        String version = name(a.getString("version"));
        if (code > BuildInfo.VERSION_CODE) {
            String[] have;
            synchronized (this) { have = readyApk(); }
            if (have == null || Integer.parseInt(have[0]) < code) {
                byte[] bytes = file(from, a, 64 << 20);
                synchronized (this) { dir.mkdirs(); apkNote.delete(); write(apk, bytes); write(apkNote, code + "\n" + version + "\n"); }
            }
            tell.accept("__graphiteApp", "'" + version + "'");
        }
    }

    private static String name(String s) throws IOException { if (!s.matches("[\\w.-]{1,60}")) throw new IOException("bad name"); return s; }

    @SuppressWarnings("deprecation")
    private Signature ownSignature() throws GeneralSecurityException {
        try {
            PackageManager pm = app.getPackageManager();
            if (Build.VERSION.SDK_INT >= 28) return pm.getPackageInfo(app.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners()[0];
            PackageInfo info = pm.getPackageInfo(app.getPackageName(), PackageManager.GET_SIGNATURES);
            return info.signatures[0];
        } catch (PackageManager.NameNotFoundException e) { throw new GeneralSecurityException(e); }
    }

    /** A file of the release: exactly the one the signed note describes. */
    private byte[] file(String from, JSONObject what, int limit) throws IOException, GeneralSecurityException, JSONException {
        byte[] bytes = download(from + name(what.getString("file")), limit);
        StringBuilder hex = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(bytes)) hex.append(String.format("%02x", b));
        if (!hex.toString().equals(what.getString("sha256"))) throw new IOException("damaged download");
        return bytes;
    }
    private static byte[] download(String url, int limit) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode() + " " + url);
            try (InputStream in = c.getInputStream()) { return all(in, limit); }
        } finally { c.disconnect(); }
    }
    private static byte[] all(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 16);
        byte[] buf = new byte[1 << 16];
        for (int n; (n = in.read(buf)) > 0; ) { out.write(buf, 0, n); if (out.size() > limit) throw new IOException("too large"); }
        return out.toByteArray();
    }

    // ---------- a new APK ----------

    /** The note of an APK that is waiting, or null. */
    private String[] readyApk() {
        String[] l = lines(apkNote);
        if (l.length >= 2 && l[0].matches("\\d{1,9}") && Integer.parseInt(l[0]) > BuildInfo.VERSION_CODE && apk.isFile()) return l;
        apkNote.delete(); apk.delete();
        return null;
    }
    boolean allowed() { return app.getPackageManager().canRequestPackageInstalls(); }

    /**
     * Installs the APK that is waiting, when the person tapped Install. Android ends the app to do it. It is never started
     * by itself: Google Play Protect may put its own question on the screen, over whatever the person is doing.
     */
    void install() {
        synchronized (this) { if (readyApk() == null || !allowed()) return; }
        new Thread(() -> {
            PackageInstaller installer = app.getPackageManager().getPackageInstaller();
            int id = -1;
            try {
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(app.getPackageName());
                if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                id = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("app", 0, apk.length())) {
                        byte[] buf = new byte[1 << 16];
                        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        session.fsync(out);
                    }
                    Intent result = new Intent(app, Result.class);
                    session.commit(PendingIntent.getBroadcast(app, id, result, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
                }
            } catch (IOException | RuntimeException e) {
                Log.e(TAG, "install", e);
                if (id >= 0) try { installer.abandonSession(id); } catch (RuntimeException x) { Log.w(TAG, "abandon", x); }
            }
        }, "install").start();
    }

    /** What Android says about the installation. Only Android itself can reach this. */
    public static final class Result extends BroadcastReceiver {
        @SuppressWarnings("deprecation")
        @Override public void onReceive(Context context, Intent intent) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent question = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (question != null) context.startActivity(question.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } else if (status != PackageInstaller.STATUS_SUCCESS) Log.w(TAG, "install: " + status + " " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
    }
}
