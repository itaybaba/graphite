// The updater (src/updater.js) at work in the app. The screens are in updates.jsx, and src/handover.js picks the page at the start.
import { useSyncExternalStore } from 'react';
import { makeUpdater } from './updater.js';
import { native, nativeFetch, phone, store } from './native.js';
import { onServerBuild } from './hub.js';
import { leave, restart, usedBefore } from './vault.js';

const meta = name => globalThis.document?.querySelector(`meta[name="graphite-${name}"]`)?.content || '';
const tab = { getItem: k => sessionStorage.getItem(k), setItem: (k, v) => sessionStorage.setItem(k, v), removeItem: k => sessionStorage.removeItem(k) };
export const updater = makeUpdater({ phone, own: { build: meta('build'), release: meta('release') }, shell: globalThis.graphiteShell, shellBuild: globalThis.graphiteNewer, store, session: tab, fetch: nativeFetch, restart });
export const useUpdate = () => useSyncExternalStore(updater.watch, updater.get);
if (native) globalThis.__graphiteUpdated = updater.tell; else onServerBuild(updater.tell);

// It looks when the app is opened, when it comes back, and every five minutes while it stays open. A phone that has just
// woken up may not have its network yet, so without an answer it asks again after 2 seconds, 4, 8, 16 and 32.
let since = Date.now(), touched = false, next = 0;
const seen = () => document.visibilityState === 'visible';
async function look(again = 0) {
  clearTimeout(next);
  if (!native || !seen()) return;
  await updater.look();
  const soon = updater.get().look === 'offline' && again < 5;
  clearTimeout(next);
  next = setTimeout(look, soon ? 2000 * 2 ** again : 5 * 60_000, soon ? again + 1 : 0);
}
export function lookOften() {
  document.addEventListener('visibilitychange', () => { if (seen()) { since = Date.now(); touched = false; look(); } });
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { touched = true; }, { capture: true, passive: true });
  look();
}
// Just opened, and nothing was touched yet. Only then the app may go and update in plain sight without asking.
export const justOpened = () => !touched && Date.now() - since < 10_000;

export const hold = off => { if (native) updater.hold(off, () => { const copy = document.documentElement.cloneNode(true); copy.querySelector('#root').replaceChildren(); copy.querySelector('#updating')?.remove(); return '<!doctype html>\n' + copy.outerHTML; }); };
// The app is there, so the screen of the update goes (src/handover.js). Before the first picture, or it would show through.
export const uncover = () => { document.getElementById('updating')?.remove(); };
// The first screen is drawn: this version works.
export function started() { globalThis.graphiteStarted = true; updater.started(); }

// ---------- a newer app around the page ----------
// The app's own updater fetches it. 0.32 was out as an app for a short while and has nothing the page needs.
const offered = version => version === '0.32' ? '' : version;
let app = offered((() => { try { return JSON.parse(phone.waiting()).app || ''; } catch { return ''; } })());
const apps = new Set();
if (native) globalThis.__graphiteApp = version => { app = offered(version); apps.forEach(f => f()); };
export const useNewApp = () => useSyncExternalStore(f => { apps.add(f); return () => apps.delete(f); }, () => app);
export function installApp() { leave(); phone.put('graphite.held.app', app); phone.install(); }

// ---------- what is new ----------
// The version this device showed last, when that was another one ('' when it is not known), and null when there is
// nothing to tell. A device where Graphite was never used has not been updated: it only notes the version.
const VERSION = 'graphite.version';
export function updatedTo(version, told) {
  let last = null;
  try { last = store.getItem(VERSION); } catch { /* storage is blocked */ }
  if (last === version) return null;
  if (!told && (last || usedBefore)) return last || '';
  try { store.setItem(VERSION, version); } catch { /* storage is full or blocked: it is told again next time */ }
  return null;
}
