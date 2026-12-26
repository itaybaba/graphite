// Talks to the Graphite server (hub/server.js) when the app was opened from one. To sync.js it looks like the artifact's
// database: collections that report their documents, and documents that can be set.
import { link, native, nativeFetch, phone, store } from './native.js';

const colOf = path => path.slice(0, path.lastIndexOf('/'));

export function makeHubDb({ base = '', key = '', build = '', onBuild = () => {}, onTrouble = () => {}, fetch = (...a) => globalThis.fetch(...a), timers = globalThis }) {
  const docs = new Map(), parts = new Map(); let rev = 0, epoch = '', loaded = false, running = false, stopped = false, told = '', queue = [];
  const auth = () => (key ? { Authorization: 'Bearer ' + key } : {});
  const sleep = ms => new Promise(r => { const t = timers.setTimeout(r, ms); t?.unref?.(); });
  function fire(col, only) {
    const list = [...docs].filter(([p]) => colOf(p) === col).map(([p, body]) => ({ id: p.slice(col.length + 1), data: () => body }));
    for (const l of only ? [only] : parts.get(col) || []) l({ metadata: { fromCache: false, hasPendingWrites: false }, docs: list });
  }
  // One request stays open until something changes on the server, so a change made elsewhere shows up at once.
  async function loop() {
    let fails = 0;
    while (!stopped) {
      try {
        const r = await fetch(`${base}/api/sync?since=${rev}&epoch=${epoch}&wait=${loaded ? 25 : 0}`, { headers: auth(), cache: 'no-store' });
        if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status });
        const j = await r.json(), touched = new Set(Object.keys(j.docs).map(colOf));
        // Another data file than last time: forget what the old one had.
        if (epoch && j.epoch !== epoch) { docs.clear(); for (const col of parts.keys()) touched.add(col); }
        epoch = j.epoch; rev = j.rev; fails = 0; onTrouble('');
        for (const [p, body] of Object.entries(j.docs)) docs.set(p, body);
        if (stopped) return;
        if (!loaded) { loaded = true; for (const col of parts.keys()) fire(col); } else for (const col of touched) fire(col);
        if (j.build && build && j.build !== build && j.build !== told) { told = j.build; onBuild(j.build, j.built); }
      } catch (e) { if (stopped) return; fails++; onTrouble(e?.status === 401 ? 'key' : 'away'); await sleep(Math.min(15000, 400 * 2 ** fails)); }
    }
  }
  // Writes made in the same moment travel together.
  function send() {
    const batch = queue; queue = [];
    fetch(base + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ rev, epoch, docs: batch.map(b => [b.path, b.body]) }) })
      .then(r => { if (!r.ok) throw Object.assign(new Error('http ' + r.status), { code: r.status === 401 || r.status === 403 ? 'permission-denied' : 'unavailable' }); return r; })
      .then(async r => { let stale = []; try { stale = (await r.json()).stale || []; } catch { /* an older server */ } return stale; })
      .then(stale => batch.forEach(b => stale.includes(b.path) ? b.no(Object.assign(new Error('stale'), { code: 'stale' })) : b.ok()), e => batch.forEach(b => b.no(Object.assign(e, { code: e.code || 'unavailable' }))));
  }
  return {
    collection: col => ({
      onSnapshot(cb) {
        if (!parts.has(col)) parts.set(col, new Set()); parts.get(col).add(cb);
        if (!running) { running = true; loop(); } else if (loaded) Promise.resolve().then(() => { if (parts.get(col)?.has(cb)) fire(col, cb); });
        return () => parts.get(col)?.delete(cb);
      }
    }),
    doc: path => ({ set: body => new Promise((ok, no) => { queue.push({ path, body, ok, no }); if (queue.length === 1) timers.setTimeout(send, 0); }) }),
    stop() { stopped = true; }
  };
}

// ---------- in the app ----------
// The server marks the page it serves. Opened any other way (as a file, or inside Claude) there is no server to talk to.
const meta = name => globalThis.document?.querySelector(`meta[name="${name}"]`)?.content || '';
const builds = new Set();
// Why the server cannot be used right now: 'key' (it says no), 'away' (no answer), or '' when it answers.
let trouble = '', told = () => {};
const onTrouble = t => { if (t !== trouble) { trouble = t; told(t); } };
export const onHubTrouble = f => { told = f; };
let shared = null;
if (native) {
  // The Android app carries its own copy of the page. It talks to the server it was given in Settings, when that is in
  // reach, and takes a newer version of the page from it: the phone fetches the page, and only then is the app told.
  const l = link();
  if (l) shared = makeHubDb({ base: l.base, key: l.key, build: meta('graphite-build'), fetch: nativeFetch, onTrouble, onBuild: (b, built) => phone.update(l.base, b, String(built || 0)) });
} else if (meta('graphite-hub')) {
  // On a home network the server asks for a key. It comes once, after the # of the address, and is kept in this browser.
  let key = '';
  try {
    const given = /[#&]key=([\w-]+)/.exec(location.hash)?.[1];
    if (given) { store.setItem('graphite.hub.key', given); history.replaceState(null, '', location.pathname + location.search); }
    key = store.getItem('graphite.hub.key') || '';
  } catch { /* storage is blocked: the server will say no, and the app says the backup is not working */ }
  shared = makeHubDb({ key, build: meta('graphite-build'), onTrouble, onBuild: b => builds.forEach(f => f(b)) });
}
export const hubDb = () => shared;
// Only in a browser: the server has another page now.
export const onServerBuild = f => { builds.add(f); };
