// The Graphite server's copy of everything: the same documents the app keeps in the artifact database (see src/sync.js),
// held in memory and in one file. Two writers never lose each other's work here, because a document is merged record by
// record and the newer record wins.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { canon, hash } from '../src/sync.js';

const colOf = path => path.slice(0, path.lastIndexOf('/'));
const okPath = p => typeof p === 'string' && p.length <= 80 && /^[a-z]+(\/[\w-]+){1,3}$/.test(p);
const okRow = r => Array.isArray(r) && r.length === 5 && typeof r[0] === 'string' && r[0].length <= 300 && Number.isSafeInteger(r[1]) && r[1] >= 0 && Number.isFinite(r[2]) && Number.isFinite(r[3]) && r[4] !== undefined;

export function makeStore({ file = '', books = [], log = () => {} } = {}) {
  const docs = new Map(), watchers = new Set(); let rev = 0, epoch = randomBytes(6).toString('hex'), timer = 0, dirty = false, kept = false, told = false;
  // The same fingerprint the app uses, so two records changed in the same millisecond are settled the same way everywhere.
  const print = row => { if (row[4] === null) return ''; const b = books.find(b => b.valid(row[0])); try { return hash(canon(b ? b.mark(row[4], row[0]) : row[4])); } catch { return ''; } };
  const newer = (a, b) => !b || (a[1] !== b[1] ? a[1] > b[1] : a[2] !== b[2] ? a[2] > b[2] : print(a) > print(b));

  if (file && existsSync(file)) {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8')); if (j?.v !== 1 || !j.docs || typeof j.docs !== 'object') throw new Error('not a Graphite data file');
      epoch = j.epoch || epoch; rev = j.rev || 0;
      for (const [p, d] of Object.entries(j.docs)) if (okPath(p) && Array.isArray(d?.r)) docs.set(p, { body: { r: d.r.filter(okRow) }, rev: d.rev || 0 });
    } catch (e) {
      // Never write over a file that could not be read. It is set aside, and the app sends its copy again.
      const aside = `${file}.damaged-${Date.now()}`; renameSync(file, aside); docs.clear(); rev = 0;
      log(`The data file could not be read (${e.message}). It was moved to ${aside}.`);
    }
  }
  function save() {
    clearTimeout(timer); timer = 0; if (!file || !dirty) return;
    mkdirSync(dirname(file), { recursive: true });
    // One copy of the file as it was when this run started, in case something goes badly wrong.
    if (!kept) { kept = true; if (existsSync(file)) copyFileSync(file, file + '.bak'); }
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify({ v: 1, epoch, rev, docs: Object.fromEntries([...docs].map(([p, d]) => [p, { rev: d.rev, r: d.body.r }])) }));
    renameSync(tmp, file); // in one step, so a crash leaves the old file or the new one, never half of one
    dirty = told = false;
  }
  // Another program, such as a virus scan or a backup, can hold the file for a moment. The change stays in memory and is tried again.
  const later = (ms = 250) => { dirty = true; timer ||= setTimeout(() => { try { save(); } catch (e) { held(e); } }, ms); timer.unref?.(); };
  const held = e => { if (!told) log(`The data file could not be written (${e.message}). Trying again.`); told = true; later(1000); };
  // Resolves when everything is in the file. Gives up after a few seconds, and then the timer above goes on trying.
  async function saved(ms = 3000) {
    for (const end = Date.now() + ms; ;) try { return save(); } catch (e) { if (Date.now() >= end) { held(e); throw e; } await new Promise(r => setTimeout(r, 100)); }
  }
  // pairs: [[path, {r: rows}]]. Returns the paths that changed.
  function merge(pairs) {
    const changed = new Set();
    for (const [path, body] of pairs) {
      if (!okPath(path) || !Array.isArray(body?.r)) continue;
      const old = docs.get(path), rows = new Map((old?.body.r || []).map(r => [r[0], r])); let any = false;
      for (const row of body.r) if (okRow(row) && newer(row, rows.get(row[0]))) { rows.set(row[0], row); any = true; }
      if (any || !old) { docs.set(path, { body: { r: [...rows.values()] }, rev: ++rev }); changed.add(path); }
    }
    if (changed.size) { later(); for (const w of [...watchers]) w(changed); }
    return changed;
  }
  const watch = f => { watchers.add(f); return () => watchers.delete(f); };
  return {
    merge, save, saved, watch,
    get rev() { return rev; }, get epoch() { return epoch; },
    since: n => Object.fromEntries([...docs].filter(([, d]) => d.rev > n).map(([p, d]) => [p, d.body])),
    count: () => docs.size,
    // What src/sync.js expects of a database, for the server's own copy of the app state.
    db: () => ({
      collection: col => ({
        onSnapshot(cb) {
          let off = false;
          const fire = () => queueMicrotask(() => { if (!off) cb({ metadata: { fromCache: false, hasPendingWrites: false }, docs: [...docs].filter(([p]) => colOf(p) === col).map(([p, d]) => ({ id: p.slice(col.length + 1), data: () => d.body })) }); });
          const stop = watch(changed => { if ([...changed].some(p => colOf(p) === col)) fire(); }); fire();
          return () => { off = true; stop(); };
        }
      }),
      doc: path => ({ set: async body => { merge([[path, body]]); } })
    })
  };
}
