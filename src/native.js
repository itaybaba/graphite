// Inside the Android app the page gets a few things a browser cannot give it: storage that is on the phone's disk a
// moment after every change, requests to the Graphite server that the phone makes itself, and a way to save a file.
// Everywhere else this file changes nothing.
const N = globalThis.GraphiteNative || null;
export const native = !!N;

// ---------- storage ----------
// In the app everything is kept in memory and handed to the phone on each change, which writes it to its own files
// (see android/java/.../Store.java). A browser keeps using its own storage, looked up only when it is used, because
// some browsers refuse even to be asked.
const mem = new Map();
export const store = N ? {
  getItem(k) { if (!mem.has(k)) mem.set(k, N.get(k) ?? null); return mem.get(k); },
  // The phone says no when it could not write the change before this one (no space left). It keeps trying, and the
  // app shows its warning, as it does when a browser refuses storage.
  setItem(k, v) { v = String(v); mem.set(k, v); if (!N.put(k, v)) throw new Error('The phone could not save.'); },
  removeItem(k) { mem.set(k, null); N.remove(k); } 
} : { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) };

// ---------- the Graphite server ----------
// The phone asks the server itself and hands the answer back. `fetch` in the page could not reach a plain address on
// the home network from here.
let seq = 0;
const asked = new Map();
if (N) globalThis.__graphiteReply = (id, status) => { const f = asked.get(id); if (!f) return; asked.delete(id); f(status, status ? N.take(id) : ''); };
export const nativeFetch = (url, { method = 'GET', headers = {}, body = '' } = {}) => new Promise((ok, no) => {
  const id = String(++seq);
  asked.set(id, (status, text) => status ? ok({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(text), text: async () => text }) : no(new TypeError('The server did not answer.')));
  N.http(id, method, url, headers.Authorization || '', body || '');
});
// Where the server is, and its key. Written as the address the server prints: http://192.168.1.5:4190/#key=...
const linkKey = 'graphite.hub.link';
export function link() { try { const l = JSON.parse(store.getItem(linkKey) || 'null'); return l && typeof l.base === 'string' ? l : null; } catch { return null; } }
export function readLink(text) {
  try {
    const u = new URL(String(text).trim().replace(/^(?![a-z]+:\/\/)/i, 'http://'));
    if (!/^https?:$/.test(u.protocol) || !u.hostname) return null;
    return { base: u.origin, key: /[#?&]key=([\w-]+)/.exec(u.hash + u.search)?.[1] || '' };
  } catch { return null; }
}
export function setLink(next) { try { if (next) store.setItem(linkKey, JSON.stringify(next)); else store.removeItem(linkKey); return true; } catch { return false; } }
// A newer version of the app on the server: the phone fetches the page and keeps it, then says so.
const fetched = new Set();
if (N) globalThis.__graphiteUpdated = build => fetched.forEach(f => f(build));
export const requestUpdate = (base, build, built) => N.update(base, build, String(built || 0));
export const onUpdated = f => { fetched.add(f); };
// The app also looks on GitHub by itself. Nearly always it finds only a newer page, and sometimes a newer app.
// `waiting` is what was already there when the page opened.
const waiting = (() => { try { return JSON.parse(N?.waiting?.() || '{}'); } catch { return {}; } })();
export const waitingPage = waiting.page || '';
// 0.32 was out as an app for a short while. It has nothing the page needs, so a phone that fetched it leaves it.
const offered = version => version === '0.32' ? '' : version;
let app = offered(waiting.app || '');
const apps = new Set();
if (N) globalThis.__graphiteApp = version => { app = offered(version); apps.forEach(f => f()); };
export const newApp = { get: () => app, watch: f => { apps.add(f); return () => apps.delete(f); }, install: () => { takeApp(); N.install(); } };

// ---------- automatic updates off ----------
// The phone itself always starts the newest page it has. So with automatic updates off this page leaves a copy of
// itself in the phone's storage, and a newer one that was not asked for hands over to that copy (src/handover.js).
const held = 'graphite.held', heldPage = 'graphite.held.page', heldApp = 'graphite.held.app';
export function holdUpdates(hold) {
  if (!N) return;
  const build = document.querySelector('meta[name="graphite-build"]').content;
  N.remove(heldApp);
  N.auto?.(true); // the app 0.32 could hold a page back itself: it no longer has to
  if (!hold) { if (N.get(held)) { N.remove(held); N.remove(heldPage); } }
  else if (N.get(held) !== build) {
    const copy = document.documentElement.cloneNode(true);
    copy.querySelector('#root').replaceChildren();
    N.put(heldPage, '<!doctype html>\n' + copy.outerHTML);
    N.put(held, build);
  }
}
// The person wants the newer page, or the newer app with the page inside it.
export const takeUpdate = () => { N?.remove(held); };
const takeApp = () => { N.put(heldApp, app); };
// Tells the phone that this version of the page works. One that never says so is dropped after three tries.
export const started = () => { N?.started?.(); if (globalThis.graphiteNewer) N.remove('graphite.held.tries'); };

// ---------- files ----------
// Saves text as a file the person chooses a place for. Resolves when it is saved or they changed their mind.
export const saveFile = (name, text) => new Promise((ok, no) => {
  globalThis.__graphiteSaved = how => how === 'failed' ? no(Error('not saved')) : ok(how === 'saved');
  N.save(name, text);
});
