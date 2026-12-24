// The first thing in the page. With automatic updates off, the version the person chose left a copy of itself in the
// phone's storage (holdUpdates in src/native.js). A newer page that is started all the same puts that copy in its own
// place. A copy that does not start three times in a row is given up, and the newer page stays.
(phone => {
  try {
    const held = phone?.get('graphite.held'), build = document.querySelector('meta[name="graphite-build"]').content;
    if (!held || held === build) return;
    const app = phone.get('graphite.held.app'), tries = +(phone.get('graphite.held.tries') || 0);
    if (app && JSON.parse(phone.waiting()).app !== app) return;
    const copy = tries < 3 && phone.get('graphite.held.page');
    if (!copy || !copy.includes('<meta name="graphite-build" content="' + held + '">')) { phone.remove('graphite.held.tries'); phone.remove('graphite.held'); return; }
    phone.put('graphite.held.tries', String(tries + 1));
    globalThis.graphiteNewer = build;
    // The rest of this page is not read: it all becomes hidden text.
    document.write('<plaintext hidden>');
    document.addEventListener('DOMContentLoaded', () => { document.open(); document.write(copy); document.close(); });
  } catch { /* this page starts */ }
})(globalThis.GraphiteNative);
