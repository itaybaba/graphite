// How Graphite updates itself, without anything of a browser in it, so that it can be tested (tests/update.test.js).
// The Android app looks on GitHub each time it is opened, fetches the newest page by itself and starts it. All of that is
// done here, in the page, so it can be changed without a new APK. The updater in the app itself (Updater.java) looks less
// often. It stays behind this one as a second way, and it fetches a new APK when there is one. In a browser that was
// opened from the Graphite server, the server says that its page changed, and loading it is enough.
import { isNewer } from './release.js';

// The repository is now called graphite-calorie-tracker. This stays its first name on purpose: GitHub goes on answering
// it, the app around the page knows no other, and no new repository may ever take it.
const REPO = 'itaybaba/graphite', FILES = `https://raw.githubusercontent.com/${REPO}/`, BRANCH = 'updates';
// What git itself asks first: the newest commit of each branch. It is the one answer from GitHub that is never an old copy.
const REFS = `https://github.com/${REPO}.git/info/refs?service=git-upload-pack`;
// The public half of the key the app is signed with. Nothing is taken that was not signed with the other half.
const KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAon2gRZa+t7Htyzr0rdSnbM1wUFC+IcZ2AysFi/s24QeyuDtqbxvAXApuGox1FwGOIrk0/qd9BooD5WKMosy74ceNXl33cbhj4X/lujnR6W7vyTZtrchxmm2KMuY1oN2iH6qbdzXKrjVdedCtoUS6Opfsxv1ZDKJSwOLLjZZcjoPDIsKBSuYwE33DgzU43ezXwIRoDj5JYBRUHzY+8GXpTwtc8Q/wh1nBR+wsORT7SSxQyKqUFay2X8Qrn1Krxz+JT9a5u0Y+RZ++wSCoCPBSOUMqUVcDIpFrREJtLWISWCphFl4VTC5T9KnSiLnA0Sy/DHqG/zvJKW8cod/qStPYdwIDAQAB';
// The app 0.3 cannot say which one it is, and no older one runs this page.
const SHELL = 514770;

const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)), utf8 = text => new TextEncoder().encode(text);
export async function readNote(text, key = KEY) {
  const { data, sign } = JSON.parse(text), rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  if (!await crypto.subtle.verify(rsa, await crypto.subtle.importKey('spki', bytes(key), rsa, false, ['verify']), bytes(sign), utf8(data))) throw new Error('wrong signature');
  return JSON.parse(data);
}
const sum = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text))), b => b.toString(16).padStart(2, '0')).join('');

const HELD = 'graphite.held', PAGE = 'graphite.held.page', TRIES = 'graphite.held.tries', SEEN = 'graphite.update.seen', TRIED = 'graphite.update.tried', FLAG = 'graphite.update.now';

// '0.3.4b' is shown as 0.34.
const shown = release => (release || '').replace(/^(\d+\.\d+)\.(\d+)[a-z]?$/, (_, main, small) => +small ? main + small : main);

// phone: what the Android app offers the page, or null in a browser. own: { build, release } of this page. shell: the
// release of the page the phone itself started, when that one handed over to this one.
export function makeUpdater({ phone, own, shell = '', shellBuild = '', store, session, fetch, restart, key = KEY, now = Date.now, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  // look: '', looking, none, offline. step: '', getting, starting, failed. found: the newer version, with its build and, when GitHub told of it, all of the note.
  let state = { look: '', step: '', found: null, asked: false }, note = null, told = '', looking = null, getting = null, looked = -1e9;
  const watchers = new Set();
  const say = next => { state = { ...state, ...next }; watchers.forEach(f => f()); };
  const pick = () => {
    const found = note || (told ? { build: told, version: told === shellBuild ? shown(shell) : '' } : null), was = state.found;
    if (found?.build !== was?.build || found?.version !== was?.version || !found?.news !== !was?.news) say({ found });
  };
  const read = k => { try { return store.getItem(k) || ''; } catch { return ''; } }, write = (k, v) => { try { store.setItem(k, v); } catch { /* full: it is only looked up again */ } };
  const kept = () => phone.get(HELD) || '';
  const waiting = () => { try { return JSON.parse(phone.waiting()).page || ''; } catch { return ''; } };
  // Whether the page that comes up without the kept copy is the one with this build.
  const phoneHas = build => waiting() === build || (!!shell && shellBuild === build);
  // It was tried here and did not start (src/handover.js).
  const broken = build => !!phone && phone.get('graphite.bad') === build;
  const text = async url => { const r = await fetch(url); if (!r.ok) throw new Error('http ' + r.status); return r.text(); };

  // ---------- where this page came from ----------
  let came = null;
  try { came = JSON.parse(session.getItem(FLAG)); } catch { /* nothing */ }
  const arrived = !!came && came.build === own.build, missed = !!came && !arrived && !!phone;
  if (arrived) try { store.removeItem(TRIED); } catch { /* storage is blocked */ }
  if (missed) write(TRIED, came.build + ' 2');
  // Started by a page that is newer than this one: automatic updates are off, and that one waits for a yes.
  const older = !!shell && isNewer(shell, own.release);
  if (older) { told = shellBuild; state.found = { build: told, version: shown(shell) }; }

  // ---------- looking ----------
  // The newest commit of the branch with the update. When git's answer does not come, the branch itself: up to five minutes old.
  async function newest() {
    try { return /([0-9a-f]{40}) refs\/heads\/updates\b/.exec(await text(REFS))[1]; } catch { return BRANCH; }
  }
  function look(asked) {
    if (!phone) return Promise.resolve();
    if (asked && state.found) { say({ asked: true }); return Promise.resolve(); }
    if (!looking && (asked || now() - looked >= 60_000)) {
      say({ look: 'looking' });
      looking = (async () => {
        try {
          const [at] = await Promise.all([newest(), asked && wait(500)]), mark = at + ' ' + own.build;
          let next = null;
          if (at === BRANCH || read(SEEN) !== mark) {
            const n = await readNote(await text(FILES + at + '/update.json'), key);
            if (isNewer(n.release, own.release) && n.page.needs <= (phone.code?.() ?? SHELL) && !broken(n.page.build)) next = { ...n.page, at, version: n.version, news: n.news };
            else if (at !== BRANCH) write(SEEN, mark);
          }
          looked = now(); note = next; looking = null;
          pick(); say({ look: note || told ? '' : 'none' });
        } catch { looking = null; say({ look: 'offline' }); }
      })();
    }
    return (looking || Promise.resolve()).then(() => { if (asked && state.found) say({ asked: true }); });
  }

  // ---------- fetching ----------
  // Leaves the version that was found ready to start. Each is fetched once, whoever wants it.
  function prepare() {
    const u = state.found;
    if (!phone || phoneHas(u.build) || kept() === u.build) return Promise.resolve();
    if (getting?.build === u.build) return getting.done;
    const mine = getting = { build: u.build };
    return mine.done = Promise.race([
      text(FILES + u.at + '/page.html').then(async html => {
        if (await sum(html) !== u.html || !html.includes('<meta name="graphite-build" content="' + u.build + '">')) throw new Error('not the page');
        if (phoneHas(u.build)) return;
        if (getting !== mine) throw new Error('a newer one was found meanwhile');
        phone.remove(TRIES); phone.put(PAGE, html); phone.put(HELD, u.build);
      }),
      new Promise(ok => { mine.here = ok; })   // the app's own updater was faster
    ]).catch(e => { if (!phoneHas(u.build)) throw e; }).finally(() => { if (getting === mine) getting = null; });
  }

  // ---------- starting it ----------
  // Whether it may start without a tap. Twice at the most: a version that does not come up must not restart the app forever.
  const itself = () => { const [build, times] = read(TRIED).split(' '); return !!state.found && !(build === state.found.build && +times >= 2); };
  function start(u, notesRead) {
    const [build, times] = read(TRIED).split(' ');
    write(TRIED, u.build + ' ' + (build === u.build ? +times + 1 : 1));
    if (phone && phoneHas(u.build)) for (const k of [HELD, PAGE, TRIES]) phone.remove(k);
    try { session.setItem(FLAG, JSON.stringify({ build: u.build, version: u.version || '', read: !!notesRead })); } catch { /* only the screen in between is missing */ }
    restart();
  }
  // With the screen that says so. notesRead: the person has just seen what is new.
  async function take(notesRead) {
    const u = state.found;
    if (!u || state.step === 'getting' || state.step === 'starting') return;
    say({ step: 'getting', asked: false });
    // The screen stays long enough to be read, also when everything is there already.
    const seen = wait(700);
    try { await prepare(); } catch { if (state.step === 'getting') say({ step: 'failed' }); return; }
    await seen;
    if (state.step !== 'getting') return;   // put off meanwhile
    say({ step: 'starting' });
    start(u, notesRead);
  }
  // Out of sight, or not at all.
  async function takeUnseen(still) {
    const u = state.found;
    if (!u || state.step || !itself()) return;
    try { await prepare(); } catch { return; }
    if (state.found === u && !state.step && still()) start(u);
  }

  // ---------- told by something else ----------
  // Something else has a newer page: the app's own updater, or the server this browser was opened from.
  function tell(build) {
    if (build === own.build || broken(build)) return;
    if (getting?.build === build) getting.here();
    // This page is newer than the one the phone started, and nobody can say whether that build is newer still.
    if (shell && !older && build !== note?.build) return;
    told = build; pick();
  }
  // It may have been fetched before this page could hear of it.
  if (phone && waiting()) tell(waiting());

  return {
    arrived, missed, notesRead: arrived && !!came.read,
    get: () => state, watch: f => { watchers.add(f); return () => watchers.delete(f); },
    look, prepare, take, takeUnseen, itself, tell,
    putOff: () => say({ step: '', asked: false }),
    // With automatic updates off this version leaves a copy of itself, which starts whatever else the phone has.
    hold(off, copy) {
      phone.remove('graphite.held.app');
      phone.auto?.(true);   // the app 0.32 could hold a page back itself: it no longer has to
      if (off) { phone.put('graphite.auto', 'off'); if (kept() !== own.build) { phone.put(PAGE, copy()); phone.put(HELD, own.build); } }
      // On: the copy goes, unless it is this very page and the phone itself has only an older one.
      else { phone.remove('graphite.auto'); if (!shell && kept()) for (const k of [HELD, PAGE]) phone.remove(k); }
    },
    started() { phone?.started?.(); phone?.remove(TRIES); try { session.removeItem(FLAG); } catch { /* blocked */ } }
  };
}
