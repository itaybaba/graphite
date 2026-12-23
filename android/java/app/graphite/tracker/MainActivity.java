package app.graphite.tracker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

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
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The whole Android app: one screen that shows the Graphite page.
 *
 * The page is inside the app, so it opens with no network. The app gives the page what a browser cannot: storage that
 * is on disk at once (Store), requests to the Graphite server on the home network, a place to save a backup file, and
 * the phone's Back button. Nothing but the page itself is ever loaded into the WebView.
 */
public class MainActivity extends Activity {
    private static final String TAG = "Graphite";
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final int PICK = 1, SAVE = 2;
    private static final int BACKGROUND = 0xFF09090B;
    /** What the page may do: run its own inline code and styles, show its own pictures. No network at all. */
    private static final String RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
            + "font-src data:; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";

    private WebView web;
    private Store store;
    private File pageDir;
    private ValueCallback<Uri[]> picking;
    private String saving;
    private final ExecutorService net = Executors.newCachedThreadPool();
    private final ConcurrentHashMap<String, String> replies = new ConcurrentHashMap<>();

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // First of all: start reading the data, so it is in memory by the time the page asks for it.
        store = new Store(new File(getFilesDir(), "store"));
        pageDir = new File(getNoBackupFilesDir(), "app");
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (debug) WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        // Test builds only: the Android emulator's graphics can fall over on the page's blur, so there the page is drawn
        // without the graphics chip. The app people install never takes this path.
        if (debug && "ranchu".equals(Build.HARDWARE)) web.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);   // the rest timer's beep
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setSupportMultipleWindows(false);
        s.setGeolocationEnabled(false);
        s.setSafeBrowsingEnabled(false);                // only the app's own page is ever shown
        web.setBackgroundColor(BACKGROUND);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(), "GraphiteNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        // The page fills the space between the system bars and above the keyboard. The bars sit on the app's own dark.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);

        web.loadUrl(HOME);
        web.requestFocus();
    }

    // ---------- the page ----------

    /** A newer page fetched from the server, if it belongs to this version of the app. Otherwise the one built in. */
    private File fetchedPage() {
        File page = new File(pageDir, "index.html"), note = new File(pageDir, "note");
        if (!page.isFile() || !note.isFile()) return null;
        try {
            String[] l = Store.text(note).split("\n");
            if (l.length >= 3 && l[2].equals(String.valueOf(BuildInfo.VERSION_CODE)) && Long.parseLong(l[1]) > BuildInfo.BUILT) return page;
        } catch (IOException | RuntimeException e) { Log.w(TAG, "page note", e); }
        // From an older version of the app, or unreadable: the built-in page is the newer one.
        page.delete(); note.delete();
        return null;
    }
    private long pageTime() {
        File note = new File(pageDir, "note");
        try { if (fetchedPage() != null) return Long.parseLong(Store.text(note).split("\n")[1]); } catch (IOException | RuntimeException e) { Log.w(TAG, "page time", e); }
        return BuildInfo.BUILT;
    }

    private static WebResourceResponse answer(int code, String reason, InputStream body) {
        Map<String, String> head = new HashMap<>();
        head.put("Cache-Control", "no-store");
        head.put("Content-Security-Policy", RULES);
        head.put("X-Content-Type-Options", "nosniff");
        head.put("Referrer-Policy", "no-referrer");
        return new WebResourceResponse("text/html", "utf-8", code, reason, head, body);
    }
    private static WebResourceResponse nothing(int code, String reason) { return answer(code, reason, new ByteArrayInputStream(new byte[0])); }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if (!"https".equals(scheme) && !"http".equals(scheme)) return null;   // data: and blob: made by the page itself
            if (!HOST.equals(u.getHost())) return nothing(403, "Forbidden");
            String path = u.getPath();
            if (path != null && !path.equals("/") && !path.equals("/index.html")) return nothing(404, "Not Found");
            try {
                File fetched = fetchedPage();
                return answer(200, "OK", fetched != null ? new FileInputStream(fetched) : getAssets().open("index.html"));
            } catch (IOException e) {
                Log.e(TAG, "page", e);
                try { return answer(200, "OK", getAssets().open("index.html")); } catch (IOException x) { return nothing(500, "Error"); }
            }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (HOST.equals(u.getHost())) return false;
            // A link in a note or an exercise: the phone's browser opens it, never this window.
            if ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException | SecurityException e) { Log.w(TAG, "link", e); }
            }
            return true;
        }
        /** Android may take the page's process away when memory is short. Everything is saved, so start the screen again. */
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "page process gone, crashed=" + detail.didCrash());
            ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
            web = null;
            recreate();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        /** Restore from backup: let the person choose the file. */
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = callback;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
            try { startActivityForResult(i, PICK); }
            catch (ActivityNotFoundException e) { picking = null; callback.onReceiveValue(null); }
            return true;
        }
        @Override public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.e(TAG, "page: " + m.message() + " (line " + m.lineNumber() + ")");
            return true;
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK) {
            if (picking != null) picking.onReceiveValue(uri == null ? null : new Uri[]{uri});
            picking = null;
        } else if (request == SAVE) {
            String text = saving;
            saving = null;
            if (uri == null || text == null) { tell("__graphiteSaved", "'cancelled'"); return; }
            net.execute(() -> {
                boolean ok = false;
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out != null) { out.write(text.getBytes(StandardCharsets.UTF_8)); ok = true; }
                } catch (IOException | RuntimeException e) { Log.e(TAG, "save", e); }
                tell("__graphiteSaved", ok ? "'saved'" : "'failed'");
            });
        }
    }

    /** Calls a function of the page. */
    private void tell(String function, String arguments) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window." + function + "&&window." + function + "(" + arguments + ")", null); });
    }

    // ---------- Back ----------

    /** Back closes what is open on top (a sheet, a page of the workout, Settings). With nothing open the app steps aside. */
    private void back() {
        if (web == null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("(function(){var h=document.querySelector('.workout-host');"
                + "return document.querySelector('dialog[open]')||(h&&h.shadowRoot&&h.shadowRoot.querySelector('dialog[open]'))?1:window.graphiteBack&&window.graphiteBack()?2:0})()", open -> {
            if (web == null) return;
            if ("1".equals(open)) {
                // The page treats Escape as "close the top one", and asks first where it has to.
                web.requestFocus();
                web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE));
                web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE));
            } else if ("2".equals(open)) return;   // the page of a day closed
            else if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    // ---------- leaving ----------

    @Override protected void onPause() { super.onPause(); store.flush(); }
    @Override protected void onStop() { super.onStop(); store.flush(); }
    @Override protected void onDestroy() {
        net.shutdownNow();
        store.flush();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    // ---------- what the page can ask for ----------

    private final class Bridge {
        @JavascriptInterface public String get(String key) { return store.get(key); }
        @JavascriptInterface public boolean put(String key, String value) { return store.put(key, value); }
        @JavascriptInterface public void remove(String key) { store.remove(key); }

        /** A number wheel moved one value: a short detent tick. */
        @JavascriptInterface public void tick() { runOnUiThread(() -> { if (web != null) web.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK); }); }

        /** A request to the Graphite server. The answer waits in `replies` until the page takes it. */
        @JavascriptInterface public void http(String id, String method, String url, String authorization, String body) {
            if (!id.matches("\\d{1,12}") || !url.matches("(?i)https?://.+")) return;
            net.execute(() -> {
                int status = 0;
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(5000);
                    c.setReadTimeout(45000);
                    c.setUseCaches(false);
                    c.setInstanceFollowRedirects(false);
                    c.setRequestProperty("Accept", "application/json");
                    if (!authorization.isEmpty()) c.setRequestProperty("Authorization", authorization);
                    if ("POST".equals(method)) {
                        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        c.setFixedLengthStreamingMode(bytes.length);
                        c.setRequestProperty("Content-Type", "application/json");
                        try (OutputStream out = c.getOutputStream()) { out.write(bytes); }
                    }
                    int code = c.getResponseCode();
                    try (InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream()) { replies.put(id, in == null ? "" : read(in, 64 << 20)); }
                    status = code;
                } catch (IOException | RuntimeException e) {
                    replies.remove(id);
                } finally { if (c != null) c.disconnect(); }
                tell("__graphiteReply", "'" + id + "'," + status);
            });
        }
        @JavascriptInterface public String take(String id) { String text = replies.remove(id); return text == null ? "" : text; }

        /** Download backup: the person chooses where the file goes. */
        @JavascriptInterface public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); }
                catch (ActivityNotFoundException e) { saving = null; tell("__graphiteSaved", "'failed'"); }
            });
        }

        /** The server has another version of the page. Take it if it is newer than the one in use, then tell the page. */
        @JavascriptInterface public void update(String base, String build, String built) {
            if (!build.matches("[\\w-]{1,40}") || !base.matches("(?i)https?://[^/]+")) return;
            net.execute(() -> {
                HttpURLConnection c = null;
                try {
                    long time = (long) Double.parseDouble(built);
                    if (time <= pageTime()) return;
                    c = (HttpURLConnection) new URL(base + "/").openConnection();
                    c.setConnectTimeout(5000);
                    c.setReadTimeout(30000);
                    c.setUseCaches(false);
                    c.setInstanceFollowRedirects(false);
                    if (c.getResponseCode() != 200) return;
                    String html;
                    try (InputStream in = c.getInputStream()) { html = read(in, 16 << 20); }
                    // It has to be the Graphite page, whole, and the version that was announced.
                    if (!html.contains("<meta name=\"graphite-build\" content=\"" + build + "\">") || !html.contains("<title>Graphite") || !html.trim().endsWith("</html>")) return;
                    pageDir.mkdirs();
                    File tmp = new File(pageDir, "index.html.tmp"), page = new File(pageDir, "index.html"), note = new File(pageDir, "note");
                    note.delete();
                    try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(html.getBytes(StandardCharsets.UTF_8)); out.getFD().sync(); }
                    if (!tmp.renameTo(page)) return;
                    try (FileOutputStream out = new FileOutputStream(note)) { out.write((build + "\n" + time + "\n" + BuildInfo.VERSION_CODE + "\n").getBytes(StandardCharsets.UTF_8)); out.getFD().sync(); }
                    tell("__graphiteUpdated", "'" + build + "'");
                } catch (IOException | RuntimeException e) {
                    Log.w(TAG, "update", e);
                } finally { if (c != null) c.disconnect(); }
            });
        }
    }

    private static String read(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(8192);
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) { out.write(buf, 0, n); if (out.size() > limit) throw new IOException("too large"); }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}
