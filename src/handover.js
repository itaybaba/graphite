// Runs right after the styles, before anything else of the page. The phone itself starts the newest page its own updater
// has. Another one can lie in the phone's storage (graphite.held): a newer page that src/update.js fetched, or the one
// that stays because automatic updates are off. When that one is to be used, this page puts it in its own place.
globalThis.graphiteUpdating = () => {
  try { const u = JSON.parse(sessionStorage.getItem('graphite.update.now')); return u ? '<div class="updating" id="updating">' + UPDATING(u.version, 'Starting…') + '</div>' : ''; }
  catch { return ''; }
};
(phone => {
  try {
    const meta = name => document.querySelector('meta[name="graphite-' + name + '"]').content;
    const held = phone?.get('graphite.held'), build = meta('build'), tries = +(phone?.get('graphite.held.tries') || 0);
    const drop = bad => { if (bad) phone.put('graphite.bad', held); for (const part of ['', '.page', '.tries']) phone.remove('graphite.held' + part); };
    if (!held) return;
    if (held === build) {
      // A page that was fetched a moment ago and breaks before it has started: back to the one the phone has.
      if (globalThis.graphiteShell && graphiteUpdating()) addEventListener('error', () => { if (!globalThis.graphiteStarted) { drop(true); location.reload(); } });
      return;
    }
    // The person installed a newer app. Its own page counts.
    const app = phone.get('graphite.held.app');
    if (app && JSON.parse(phone.waiting()).app !== app) return;
    const copy = phone.get('graphite.held.page') || '';
    if (tries > 2 || !copy.includes('<meta name="graphite-build" content="' + held + '">')) return drop(tries > 2);
    // The newer of the two starts, unless updates wait for a yes. A copy without a release is from before 0.35, when
    // that was the only reason to keep one.
    const release = /<meta name="graphite-release" content="([^"]*)">/.exec(copy)?.[1];
    if (release && phone.get('graphite.auto') !== 'off' && !NEWER(release, meta('release'))) return drop();
    // This page works. If the copy does not start, that is counted here, and the phone must not take it for a fault of this page.
    phone.started?.();
    phone.put('graphite.held.tries', String(tries + 1));
    globalThis.graphiteNewer = build;
    globalThis.graphiteShell = meta('release');
    // The rest of this page is not read: it all becomes hidden text.
    document.write(graphiteUpdating() + '<plaintext hidden>');
    document.addEventListener('DOMContentLoaded', () => { document.open(); document.write(copy); document.close(); });
  } catch { /* this page starts */ }
})(globalThis.GraphiteNative);
