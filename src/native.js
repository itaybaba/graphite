// Inside the Android app the page gets a few things a browser cannot give it: storage that is on the phone's disk a
// moment after every change, requests to the Graphite server that the phone makes itself, and a way to save a file.
// Everywhere else this file changes nothing.
const N = globalThis.GraphiteNative || null;
export const native = !!N, phone = N;

// ---------- storage ----------
// In the app everything is kept in memory and handed to the phone on each change, which writes it to its own files
// (see android/java/.../Store.java). A browser keeps using its own storage, looked up only when it is used, because
// some browsers refuse even to be asked.
const mem = new Map();
export const store = N ? {
  getItem(k) { if (!mem.has(k)) mem.set(k, N.get(k) ?? null); return mem.get(k); },
  // The phone says no when it could not write the change before this one (no space left). It keeps trying, and the
  // app shows its warning, as it does when a browser refuses storage.
  setItem(k, v) { v = String(v); mem.set(k, v); checkSoon(); if (!N.put(k, v)) throw new Error('The phone could not save.'); },
  removeItem(k) { mem.set(k, null); N.remove(k); } 
} : { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) };

// The phone writes a moment after it was handed something, and only says how that went with the next thing it is handed. So a little
// later it gets one more small thing. As long as it says no, it is asked again, which also makes it try to write the rest again.
let first = 0, second = 0, failing = false, tell = () => {};
export const onWriteTrouble = f => { tell = f; };
function check() {
  let ok = false; try { ok = N.put('graphite.check', String(Date.now())) !== false; } catch { /* no */ }
  if (ok === failing) { failing = !ok; tell(failing); }
  if (!ok) { clearTimeout(second); second = setTimeout(check, 4000); }
}
function checkSoon() { clearTimeout(first); first = setTimeout(check, 700); clearTimeout(second); second = setTimeout(check, 3500); }

// ---------- the Graphite server ----------
// The phone asks the server itself and hands the answer back. `fetch` in the page could not reach a plain address on
// the home network from here.
// The numbers start somewhere else each time: after a restart the answer to an older question may still come in.
let seq = Math.floor(Math.random()*1e6)*1e5;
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
// ---------- files ----------
// Saves text as a file the person chooses a place for. Resolves when it is saved or they changed their mind.
export const saveFile = (name, text) => new Promise((ok, no) => {
  globalThis.__graphiteSaved = how => how === 'failed' ? no(Error('not saved')) : ok(how === 'saved');
  N.save(name, text);
});
