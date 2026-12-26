// Where everything is saved: first in this browser, then in a second place when there is one. That is the artifact's private
// database when the app runs as a Claude artifact, or the Graphite server when the app was opened from it (see hub.js).
// Nothing here runs on a tap: the tap saves to the browser, and the rest follows a moment later.
import {useSyncExternalStore} from 'react';
import {readData, storageKey} from './log.js';
import {makeBook, makeCloud, saveData} from './sync.js';
import {foodParts, workoutParts} from './records.js';
import {workoutKey, workoutFrom} from './workout/store.js';
import {hubDb} from './hub.js';
import {onHubTrouble} from './hub.js';
import {onWriteTrouble, store} from './native.js';
import {hash, canon} from './sync.js';
import {mergeRun} from './workout/runmerge.js';

// Some browsers refuse storage altogether, even to look at it. In the Android app this is the phone's own storage.
const storage = store;
const raw = key => { try { return storage.getItem(key); } catch { return null; } };
const idle = f => window.requestIdleCallback ? requestIdleCallback(f,{timeout:1200}) : setTimeout(f,80);
let cloud = null;
const soon = () => cloud?.soon();

// ---------- food ----------
const foodBook = makeBook({metaKey:storageKey+'.sync', storage, immutable:true, changed:soon, current:()=>raw(storageKey)===seen, failed:()=>!booted || !!food.temporary, ...foodParts});
const watchers = new Set();
let food, seen, had, booted = false, due = 0;
function readFood() {
  const home = food?.home;
  seen = raw(storageKey);
  food = readData();
  had = !!seen && !food.repaired && !food.temporary;
  booted = false;
  // An older version of the app in another window saves without Home. One that was emptied here is an empty list.
  const dropped = home && !food.home && !food.temporary;
  // The notes still name what could not be read. They must not make it look deleted.
  if (food.repaired) try { storage.removeItem(storageKey+'.sync'); } catch { /* storage is gone */ }
  if (food.repaired || dropped) { const {repaired,...rest}=food; food = write(dropped?{...rest,home}:rest); }
  later();
}
// Entries are never changed in place, so each one is turned into text once.
const texts = new WeakMap();
const text = item => { let t = texts.get(item); if (!t) texts.set(item,t = JSON.stringify(item)); return t; };
const serialize = data => '{'+Object.keys(data).filter(k=>data[k]!==undefined).map(k=>JSON.stringify(k)+':'+
  (k==='log' || k==='saved' ? '['+data[k].map(text).join()+']' : JSON.stringify(data[k]))).join()+'}';
function write(next) {
  const {temporary,...rest} = next;
  // Try every time. One failed save must not turn saving off for the rest of the visit.
  try { const s = serialize(rest); foodBook.touch(); saveData(storage,storageKey,s); seen = s; if (booted) lookAfter(storageKey); return rest; }
  catch { seen = raw(storageKey); return {...rest,temporary:true}; }
}
// Storage is so full that not all the notes fit. Those about this change are then written right away, or a crash would make it look old.
const lookAfter = key => { if (raw(key) && !raw(key+'.sync')?.startsWith('{"v":1')) setTimeout(tidyNow); };
// The records for the second copy follow the saved data.
function follow() {
  clearTimeout(due); due = 0;
  if (!booted) { booted = true; foodBook.boot(food,had); had = true; soon(); } else foodBook.commit(food);
  tidy();
}
const later = () => { due ||= setTimeout(follow,250); };
const tell = () => watchers.forEach(f=>f());
// Another window of this browser may have saved since. Never write over that.
function newest() {
  const now = raw(storageKey);
  // Nothing there at all means the browser cleared it. What is on screen is then the better copy.
  if (!food.temporary && now && now!==seen) { readFood(); tell(); }
  return food;
}
export function setFood(next) {
  food = write(food.home && !next.home?{...next,home:[]}:next);
  later();
  tell();
  return !food.temporary;
}
export const currentFood = newest;
const watch = f => { watchers.add(f); return ()=>watchers.delete(f); };
export const useFood = () => useSyncExternalStore(watch,()=>food);
readFood();

// ---------- workouts ----------
// The workout engine is a big piece of code with a big exercise library. It starts after the first screen is up,
// or at once when something needs it.
// A number that goes up with every change of the workouts, for the Home widgets.
let edition = 0;
const editions = new Set();
const changedWorkout = () => { edition++; editions.forEach(f=>f()); };
export const useWorkoutEdition = () => useSyncExternalStore(f=>{editions.add(f);return ()=>editions.delete(f);},()=>edition);
let engine = null, loading = null, ran = false, timer = 0, waiting = false;
const engineWatchers = new Set();
// What storage held before the last save of the workouts. If it still does, and that is not what is on screen, the save did not fit.
let before;
const notSaved = ()=>{ const now = raw(workoutKey); return now===before && now!==JSON.stringify(engine.liveWorkout()); };
// With one of its pages open the workout tab holds on to its own copy, while another window may have saved more. The records follow what is saved.
let noted; // what storage held when the records were last brought up to date
const behind = ()=>!!raw(workoutKey) && !engine.workoutStored();
const workoutBook = makeBook({metaKey:workoutKey+'.sync', storage, changed:soon, current:()=>raw(workoutKey)===noted, failed:notSaved, ...workoutParts});
function bootRun() { clearTimeout(timer); timer = 0; noted = raw(workoutKey); workoutBook.boot(behind()?workoutFrom(noted):engine.liveWorkout(),!!noted && !engine.workoutDamaged()); ran = true; soon(); }
function note() { clearTimeout(timer); timer = 0; if (!ran || behind()) bootRun(); else { noted = raw(workoutKey); workoutBook.commit(engine.liveWorkout()); } tidy(); }
export function loadWorkout() {
  return loading ??= import('./workout/app.js').then(app=>{
    engine = app;
    app.onWorkoutSaved(()=>{ before = raw(workoutKey); workoutBook.touch(); timer ||= setTimeout(note,300); queueMicrotask(()=>{ changedWorkout(); if (ran) lookAfter(workoutKey); }); });
    app.onWorkoutTaken(()=>{ bootRun(); changedWorkout(); });
    engineWatchers.forEach(f=>f());
    idle(connect);
    return app;
  });
}
export const useWorkoutEngine = () => useSyncExternalStore(f=>{engineWatchers.add(f);return ()=>engineWatchers.delete(f);},()=>engine);
export const workoutEngine = () => engine;

// ---------- both ----------
// The notes that go with the records are written when things are quiet, and before anything is sent.
let tidying = 0;
// They are brought up to date first: another window may have saved just now, and notes from before that would make its copy look incomplete.
function tidyNow() { catchUp(); clearTimeout(tidying); tidying = 0; foodBook.flush(); workoutBook.flush(); }
const tidy = () => { clearTimeout(tidying); tidying = setTimeout(()=>idle(tidyNow),1500); };
function catchUp() { if (due || !booted) follow(); if (engine && (timer || !ran)) note(); }

// The running workout is changed on two sides at once: sets are checked here, and an assistant logs some on the server. So it is not taken
// or sent as a whole. baseKey keeps the version both sides had last, and what was sent from here since.
const baseKey = 'graphite.run.base';
let holding = false;
const readBase = key => { try { const b = JSON.parse(raw(baseKey)); return b?.key===key?b:null; } catch { return null; } };
const keepBase = b => { const text = JSON.stringify(b); if (raw(baseKey)!==text) try { storage.setItem(baseKey,text); } catch { /* then the newer version wins, as for everything else */ } };
const printRun = (key,v) => hash(canon(workoutBook.mark(v,key)));
function meetRun(all) {
  const run = engine.liveWorkout().run, key = run && 'r/'+run.start, theirs = key && all.find(([k])=>k===key)?.[1];
  holding = false;
  if (!theirs || theirs.v===null) return;
  if (engine.workoutHeld()) { holding = true; return; }
  note();
  const own = workoutBook.records().get(key), base = readBase(key);
  if (!own || own.v===null) return;
  const mine = theirs.h===own.h || base?.sent.some(([t,h])=>t===theirs.t && h===theirs.h);
  if (!mine && base && printRun(key,base.v)!==theirs.h) {
    engine.takeRun(mergeRun(base.v,own.v,theirs.v));
    note();
    workoutBook.outdo(key,theirs);
  }
  keepBase({key,v:theirs.v,sent:mine && base && theirs.h!==own.h?base.sent:[]});
}
function sending(path,rows) {
  if (path!=='state/run') return;
  for (const [key,r] of rows) if (r.v!==null) { const base = readBase(key) || {key,v:r.v,sent:[]}; keepBase({...base,sent:[...base.sent,[r.t,r.h]].slice(-30)}); }
}
// Everything here is what a backup held a moment ago. Nothing older may take it away.
export function restoredBackup() { catchUp(); if (engine && !ran) note(); foodBook.restored(); if (ran) workoutBook.restored(); tidy(); soon(); }
// The phone could not write the last change, or it can again.
onWriteTrouble(bad=>{
  if (bad===!!food.temporary) return;
  const {temporary,...rest} = food;
  food = bad?{...rest,temporary:true}:rest;
  if (!bad) { later(); tidy(); }
  tell();
});

function apply(book,records) {
  if (book===foodBook) {
    newest();
    if (due || !booted) follow();
    const got = book.merge(records(),food);
    if (got) { food = write(got.state); got.done(); later(); tell(); }
    return;
  }
  engine.reloadWorkout();
  meetRun(records());
  // Pages and sheets hold on to the data they show, so wait until none is open.
  if (!engine.workoutIdle()) { waiting = true; return; }
  if (timer || !ran) note();
  const got = book.merge(records(),engine.liveWorkout());
  if (got) { engine.adoptWorkout(got.state); got.done(); tidy(); }
}
setInterval(()=>{ if (holding && !engine.workoutHeld()) cloud?.pull(); if (waiting && engine.workoutIdle()) { waiting = false; cloud?.pull(); } },700);

function refresh() {
  newest();
  engine?.reloadWorkout();
}
addEventListener('storage',e=>{
  if (e.key===storageKey && raw(storageKey)) { readFood(); tell(); soon(); }
  if (e.key===workoutKey) engine?.reloadWorkout(true);
});
addEventListener('focus',refresh);
export function leave() { tidyNow(); cloud?.flush(); }
addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{ if (document.visibilityState==='hidden') leave(); else { refresh(); soon(); } });
addEventListener('online',soon);

// ---------- how the second copy is doing ----------
// kind: 'claude' (artifact database) or 'server' (Graphite server). mode: off, opening, saved, saving, problem, none.
let status = {mode:'off'};
const readers = new Set();
let trouble = '', latest = status;
const say = next => { latest = next; next = trouble?{...next,trouble}:next; if (JSON.stringify(next)!==JSON.stringify(status)) { status = next; readers.forEach(f=>f()); } };
export const useBackup = () => useSyncExternalStore(f=>{readers.add(f);return ()=>readers.delete(f);},()=>status);
onHubTrouble(t=>{ trouble = t; say(latest); });
let connecting = false;
async function connect() {
  if (connecting) return; connecting = true;
  catchUp();
  const hub = hubDb(), kind = window.claude?.use ? 'claude' : hub ? 'server' : '';
  if (!kind) return;
  say({kind,mode:'opening'});
  let db = hub;
  if (kind==='claude') try { db = await window.claude.use('db'); } catch { db = null; }
  if (!db) return say({kind,mode:'none'});
  cloud = makeCloud({db, books:[foodBook,workoutBook], apply, before:catchUp, sending, held:path=>holding && path==='state/run',
    status:({started,waiting:left,problem})=>{ if (started && !left && !problem) { foodBook.settled(); workoutBook.settled(); } say({kind,mode:problem?'problem':!started?'opening':left?'saving':'saved',problem}); }});
}
if (window.claude?.use || hubDb()) say({kind:window.claude?.use?'claude':'server',mode:'opening'});
// Sent on to a workout that is being run: nothing may reload or replace the page under it.
export const workoutRunning = () => !!(engine ? engine.liveWorkout().run : /"run":\{/.test(raw(workoutKey)||''));
export const emptyHere = () => !food.log.length && !food.saved.length &&
  !(engine ? engine.liveWorkout().plans.length || engine.liveWorkout().log.length : raw(workoutKey));

// ---------- starting again ----------
// Whether Graphite was used here before this visit (see updatedTo in update.js).
export const usedBefore = [storageKey,storageKey+'.sync',workoutKey].some(k=>raw(k)!==null);
// Everything is saved first, then the page starts again.
export function restart() { leave(); location.reload(); }

// Start the engine once the first screen is drawn.
export const startLater = () => requestAnimationFrame(()=>setTimeout(()=>idle(loadWorkout),0));
