// Keeps a second copy of everything in the artifact's private database, and brings it back on a new or cleared device.
// The browser copy is always written first and the app never waits for this. Nothing here knows about pages or React.
//
// The app's state is split into records (one food entry, one workout, one plan). Each record has
//   g  how many times it was deleted or brought back. The higher one wins, so an old copy on another device can't revive it.
//   t  when it last changed. Within the same g, the later change wins.
//   n  its place in lists, v its value (null: deleted), h a fingerprint of v.
// Merging two copies record by record gives the same answer in any order, so devices always end up equal.

export const canon = x => x === null || typeof x !== 'object' ? JSON.stringify(x) ?? 'null'
  : Array.isArray(x) ? '[' + x.map(canon).join() + ']'
  : '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}';
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const plain = x => JSON.parse(JSON.stringify(x));
export const newer = (a, b) => !b || (a.g !== b.g ? a.g > b.g : a.t !== b.t ? a.t > b.t : a.h > b.h);
const setting = key => key.startsWith('set/');
const shard = id => hash(id).slice(-1);
// Documents have a size cap, so anything that grows is split by day or by a letter.
export function bucketOf(key) {
  const [kind, a] = key.split('/');
  if (kind === 'e') return `food/${a.slice(0, 4)}/days/${a}`;
  if (kind === 'l') return `workouts/${a.slice(0, 4)}/days/${a}`;
  if (kind === 's') return `saved/${shard(a)}`;
  if (kind === 'n') return `notes/${shard(a)}`;
  if (kind === 'p') return `plans/${a}`;
  if (kind === 'r') return 'state/run';
  if (kind === 'y') return 'state/years';
  return 'state/' + (kind === 'set' ? a : 'lists');
}
const fixed = ['state', 'saved', 'notes', 'plans'];
const yearOf = key => /^[el]\//.test(key) ? `y/${key[0] === 'e' ? 'food' : 'workouts'}${key.slice(2, 6)}` : null;

// Saves the data itself. When it does not fit, its notes make room, and the caller writes as many of them as still fit.
export function saveData(storage, key, text) {
  try { storage.setItem(key, text); } catch (e) {
    const notes = storage.getItem(key + '.sync');
    if (!notes || storage.getItem(key) === text) throw e; // the phone keeps it all the same and tries again
    storage.removeItem(key + '.sync');
    try { storage.setItem(key, text); } catch { storage.setItem(key + '.sync', notes); throw e; }
  }
}

// One half of the app's data: food, or workouts.
//   flatten(state) → [[key, value]], project(records, state) → state, valid(key, value)
export function makeBook({ metaKey, storage, now = Date.now, flatten, project, valid, mark = v => v, immutable = false, isDefault = () => false, changed = () => {}, current = () => true, failed = () => false }) {
  const backKey = metaKey + '.back'; let backAt = 0; // when a backup was restored here, until the other copy has it all
  let R = null, here = new Set(), clock = 0, place = 0, cache = new WeakMap(), stale = false, open = false; // open: the data was saved and commit() has not seen it yet
  // The notes (which record changed when) are written a moment after the data, never on the tap itself. While they are behind,
  // a mark with this window's name sits in storage, and the next start then rechecks every record instead of trusting them.
  const flag = metaKey + '.open', me = Math.random().toString(36).slice(2), copy = immutable ? v => v : plain;
  const mark1 = () => {
    stale = true;
    try { if (storage.getItem(flag) !== me) storage.setItem(flag, me); } catch { try { storage.removeItem(metaKey); } catch { /* storage is gone */ } }
  };
  // Call right before the app saves its data.
  function touch() { open = true; mark1(); }
  // failed(): the last save did not fit, so storage still holds the data from before it. The notes there belong to that data and stay as
  // they are, with the mark. Notes about anything newer would make the next start take it for deleted, and delete it everywhere.
  function flush() {
    if (!R || !stale || open || failed() || !current()) return;
    keep(); stale = false;
    try { if (storage.getItem(flag) === me) storage.removeItem(flag); } catch { /* stays marked: only slower next time */ }
  }
  const tick = () => clock = Math.max(now(), clock + 1);
  const texts = new Map();
  const print = (key, v) => {
    if (immutable && v && typeof v === 'object') { let h = cache.get(v); if (!h) cache.set(v, h = hash(canon(mark(v, key)))); return h; }
    // Workouts are edited in place, so there is no telling by sight what changed. The browser's own text of a record is quick to
    // make and to compare, and only a record whose text changed gets a new fingerprint.
    const m = mark(v, key), text = JSON.stringify(m), old = texts.get(key); if (old && old[0] === text) return old[1];
    const h = hash(canon(m)); texts.set(key, [text, h]); return h;
  };
  const write = (v, records) => {
    const m = {}; for (const [k, r] of records) m[k] = r.v === null ? [r.g, r.t, r.n] : here.has(k) || k.startsWith('y/') ? [r.g, r.t, r.n, r.sh] : [r.g, r.t, r.n, r.sh, r.v]; // last: a record the app isn't showing, such as a second running workout
    storage.setItem(metaKey, JSON.stringify({ v, m: Object.fromEntries(Object.entries(m).sort((a, b) => a[0] < b[0] ? -1 : 1)) }));
  };
  // No room for all the notes: only those about the newest changes then, as many as fit (v 2). Without them a change that the other copy
  // has not seen yet would look like the oldest one there is, and be undone.
  const keep = () => {
    try { return write(1, R); } catch { try { storage.removeItem(metaKey); } catch { /* storage is gone */ } }
    const last = [...R].filter(([, r]) => r.t > 1).sort((a, b) => b[1].t - a[1].t);
    for (let n = Math.min(400, last.length); n; n -= Math.ceil(n / 8)) try { return write(2, last.slice(0, n)); } catch { /* fewer */ }
  };
  // Start from what the browser holds. Without the state itself the old notes mean nothing: an emptied browser is not a deletion.
  function boot(state, had) {
    let m = null, part = false, first = 0, sure = false, odd = false; if (had) try { const x = JSON.parse(storage.getItem(metaKey)); if (x?.v === 1 || x?.v === 2) { m = x.m; part = x.v === 2; sure = storage.getItem(flag) === null; } } catch { /* unreadable: start over */ }
    try { backAt = +storage.getItem(backKey) || 0; } catch { backAt = 0; }
    const was = R; R = new Map(); here = new Set(); clock = 0; place = 0;
    if (m) for (const [k, [g, t, n, h, v]] of Object.entries(m)) { clock = Math.max(clock, t); place = Math.max(place, n); if (h === undefined) R.set(k, { g, t, n, v: null, h: '', sh: '' }); else if (v !== undefined) R.set(k, { g, t, n, v, h, sh: h }); }
    for (const [k, v] of flatten(state)) {
      const old = m?.[k]; here.add(k);
      if (!old && isDefault(k, v)) { here.delete(k); continue; }
      // The notes were finished after the last change, so the fingerprint in them is this record's.
      if (sure && old && old[3] !== undefined) { R.set(k, { g: old[0], t: old[1], n: old[2], v: copy(v), h: old[3], sh: old[3] }); if (immutable && v && typeof v === 'object') cache.set(v, old[3]); continue; }
      const sh = print(k, v); odd = true;
      // A setting that a version without it left out, put back by this window: it did not change, so it keeps its time.
      const back = setting(k) && old?.[3] === undefined && was?.get(k)?.sh === sh && was.get(k).t;
      const same = old && old[3] === sh, g = old ? old[0] + (old[3] === undefined ? 1 : 0) : 0;
      R.set(k, { g, t: same ? old[1] : back || (m && (old || !part) ? tick() : 1), n: old ? old[2] : part ? ++first : ++place, v: copy(v), h: sh, sh });
    }
    // Deleted just before the app was closed, so these notes were never brought up to date. A setting is never deleted: when it is missing,
    // a version of the app that did not know it has saved. t 0 lets any other copy win.
    if (m) for (const [k, [g, , n, h, v]] of Object.entries(m)) if (h !== undefined && v === undefined && !k.startsWith('y/') && !here.has(k)) { R.set(k, setting(k) ? { g, t: 0, n, v: null, h: '', sh: '' } : { g: g + 1, t: tick(), n, v: null, h: '', sh: '' }); odd = true; }
    years(); open = false; stale = failed();
    if (!stale && (odd || !sure)) { keep(); try { storage.removeItem(flag); } catch { /* slower next time */ } }
  }
  function years() { for (const [k, r] of R) { const y = r.v !== null && yearOf(k); if (y && !R.has(y)) R.set(y, { g: 0, t: 1, n: 0, v: true, h: hash('true'), sh: hash('true') }); } }
  // The app changed its state. Work out which records that touched.
  function commit(state) {
    const seen = new Set(); let any = false; open = false;
    for (const [k, v] of flatten(state)) {
      const r = R.get(k); if (!r && isDefault(k, v)) continue; const sh = print(k, v); seen.add(k);
      if (!r) { place = Math.max(place + 1, now()); R.set(k, { g: 0, t: tick(), n: place, v: copy(v), h: sh, sh }); }
      else if (r.v === null) R.set(k, { g: r.g + 1, t: tick(), n: r.n, v: copy(v), h: sh, sh });
      else if (r.sh !== sh) R.set(k, { ...r, t: tick(), v: copy(v), h: sh, sh });
      else continue; any = true;
    }
    for (const k of here) if (!seen.has(k) && !setting(k) && R.get(k)?.v !== null) { const r = R.get(k); R.set(k, { g: r.g + 1, t: tick(), n: r.n, v: null, h: '', sh: '' }); any = true; }
    here = seen; if (any) { years(); mark1(); changed(); } return any;
  }
  // Take in newer records from the other copy. Returns the new state, or null when there is nothing new.
  // A backup was restored: what is here now is what the person asked for. A change or a deletion from before that, which this device
  // may never have heard of, does not take any of it away again.
  function restored(at = now()) { backAt = at; try { storage.setItem(backKey, String(at)); } catch { /* only for this visit then */ } }
  function settled() { if (!backAt) return; backAt = 0; try { storage.removeItem(backKey); } catch { /* storage is gone */ } }
  // This record holds the other copy's version too now, so it is the newer one of the two.
  function outdo(k, q) {
    const own = R.get(k); if (!own || own.v === null) return; clock = Math.max(clock, q.t);
    if (own.h === q.h) R.set(k, { ...own, g: q.g, t: q.t, n: q.n }); else if (!newer(own, q)) R.set(k, { ...own, g: Math.max(own.g, q.g), t: tick() }); else return;
    mark1(); open = false; changed();
  }
  function merge(records, state) {
    let any = false, kept = false;
    for (const [k, q] of records) if (newer(q, R.get(k))) {
      const own = R.get(k); clock = Math.max(clock, q.t); place = Math.max(place, q.n);
      if (backAt && own && own.v !== null && q.t < backAt && !setting(k)) { R.set(k, { ...own, g: q.v === null ? q.g + 1 : q.g, t: tick() }); kept = true; continue; }
      any = true;
      // A setting is never deleted. A version that does not know it saves without it, and another device then puts its own copy back, which
      // may be older than this one. So for a setting only the time counts.
      const mine = setting(k) && own && own.v !== null && (q.v === null || own.t > q.t);
      R.set(k, mine ? { ...own, g: q.v === null ? q.g + 1 : q.g } : { ...q, sh: q.h });
    }
    if (kept) { mark1(); changed(); }
    if (!any) return null;
    mark1(); // the caller saves the new state next
    const next = project(R, state); here = new Set();
    for (const [k, v] of flatten(next)) { const r = R.get(k); if (r && r.v !== null) { r.sh = print(k, v); here.add(k); } }
    return { state: next, done: years };
  }
  return { boot, commit, merge, restored, settled, outdo, touch, flush, valid, mark, records: () => R || new Map(), clean: () => !!R && (!stale || (!open && failed())) };
}

export const asRecord = (k, [g, t, n, v], { valid, mark }) => Number.isSafeInteger(g) && g >= 0 && Number.isFinite(t) && Number.isFinite(n) && (v === null || valid(k, v)) ? { g, t, n, v, h: v === null ? '' : hash(canon(mark(v, k))) } : null;

// Moves records between the books and the database. One write at a time for each document, and never before that part has been read.
export function makeCloud({ db, books, apply, before = () => {}, status = () => {}, sending = () => {}, held = () => false, wait = 900, timers = globalThis }) {
  const parts = new Map(), docs = new Map(), busy = new Map(), off = []; let t = 0, stopped = false, problem = '', pulling = false, last = 0;
  const colOf = path => path.slice(0, path.lastIndexOf('/')), later = (f, ms) => { const x = timers.setTimeout(f, ms); x?.unref?.(); return x; };
  const bookOf = key => books.find(b => b.valid(key));
  function listen(col) {
    if (parts.has(col) || stopped) return; const part = { ready: false }; parts.set(col, part);
    const again = e => { part.stop?.(); parts.delete(col); if (stopped) return; problem = e?.code || 'unavailable'; report(); later(() => listen(col), 20000); };
    try {
      part.stop = db.collection(col).onSnapshot(snap => {
        if (stopped || parts.get(col) !== part || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        const have = new Set();
        for (const d of snap.docs) { have.add(`${col}/${d.id}`); take(`${col}/${d.id}`, d.data()); }
        for (const p of docs.keys()) if (colOf(p) === col && !have.has(p)) docs.delete(p);
        part.ready = true; problem = ''; pull(); push();
      }, again); off.push(() => part.stop?.());
    } catch (e) { again(e); }
  }
  const read = new WeakMap(); // an unchanged document is the same object every time
  function take(path, body) {
    if (body && read.has(body)) return docs.set(path, read.get(body));
    const m = new Map(), odd = []; for (const row of Array.isArray(body?.r) ? body.r : []) { const k = row?.[0], b = typeof k === 'string' && bookOf(k), q = b && asRecord(k, row.slice(1), b); if (q) m.set(k, q); else odd.push(row); }
    const d = { m, odd }; docs.set(path, d); if (body) read.set(body, d);
  }
  // Records from the database go into the app when it says the moment is right.
  function pull() {
    if (pulling) return; pulling = true;
    try {
      for (const b of books) apply(b, () => [...docs.values()].flatMap(d => [...d.m].filter(([k]) => b.valid(k))));
      for (const b of books) for (const [k, r] of b.records()) if (k.startsWith('y/') && r.v) listen(`${k.slice(2, -4)}/${k.slice(-4)}/days`);
      for (const d of docs.values()) for (const k of d.m.keys()) if (k.startsWith('y/')) listen(`${k.slice(2, -4)}/${k.slice(-4)}/days`);
    } finally { pulling = false; }
    report();
  }
  function waiting(only = books) {
    const todo = new Map();
    for (const b of only) for (const [k, r] of b.records()) { const path = bucketOf(k); if (!held(path) && newer(r, docs.get(path)?.m.get(k))) todo.has(path) ? todo.get(path).push([k, r]) : todo.set(path, [[k, r]]); }
    return todo;
  }
  async function write(path, rows) {
    const d = docs.get(path), m = new Map(d?.m); for (const [k, r] of rows) m.set(k, { g: r.g, t: r.t, n: r.n, v: r.v, h: r.h });
    sending(path, rows); busy.set(path, true); let ok = false;
    try {
      await db.doc(path).set({ r: [...[...m].map(([k, r]) => [k, r.g, r.t, r.n, r.v]), ...(d?.odd || [])] }); ok = true;
      // The listener may already have brought something newer.
      const now = docs.get(path), merged = new Map(now?.m); for (const [k, r] of m) if (newer(r, merged.get(k))) merged.set(k, r); docs.set(path, { m: merged, odd: now?.odd || d?.odd || [] }); problem = '';
    } catch (e) { if (e?.code !== 'stale') problem = e?.code || 'unavailable'; } finally { busy.delete(path); } // stale: something newer is on its way here
    return ok;
  }
  let retry = 2000;
  async function push() {
    timers.clearTimeout(t); t = 0; if (stopped) return;
    // A record leaves this device only after the notes that mention it are in storage. Otherwise a food added, sent, deleted and
    // then cut off by a crash would look like someone else's new food on the next start, and come back.
    before(); for (const b of books) b.flush(); const sure = books.filter(b => b.clean());
    const todo = [...waiting(sure)].filter(([p]) => parts.get(colOf(p))?.ready && !busy.has(p)); let ok = true;
    for (const b of books) for (const k of b.records().keys()) if (k.startsWith('y/')) listen(`${k.slice(2, -4)}/${k.slice(-4)}/days`);
    for (let i = 0; i < todo.length; i += 4) { report(); const done = await Promise.all(todo.slice(i, i + 4).map(([p, rows]) => write(p, rows))); if (done.includes(false)) { ok = false; break; } }
    if (stopped) return; if (ok) { retry = 2000; if (todo.length) last = Date.now(); if ((todo.length || sure.length < books.length) && waiting().size) soon(); } else { t = later(push, retry); retry = Math.min(60000, retry * 2); } report();
  }
  function soon(ms = wait) { if (stopped || t) return report(); t = later(push, ms); report(); }
  const started = () => fixed.every(c => parts.get(c)?.ready) && [...parts.values()].every(p => p.ready);
  function report() { status({ started: started(), waiting: waiting().size > 0, problem, last }); }
  for (const c of fixed) listen(c);
  return { soon, pull, flush: () => push(), report, stop() { stopped = true; timers.clearTimeout(t); for (const f of off) f(); } };
}
