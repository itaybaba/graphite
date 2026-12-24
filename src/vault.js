// Where everything is saved: first in this browser, then in a second place when there is one. That is the artifact's private
// database when the app runs as a Claude artifact, or the Graphite server when the app was opened from it (see hub.js).
// Nothing here runs on a tap: the tap saves to the browser, and the rest follows a moment later.
import {useSyncExternalStore} from 'react';
import {readData, storageKey} from './log.js';
import {makeBook, makeCloud, saveData} from './sync.js';
import {foodParts, workoutParts} from './records.js';
import {workoutKey, workoutFrom} from './workout/store.js';
import {hubDb, onBuild} from './hub.js';
import {newApp, store, takeUpdate} from './native.js';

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

function apply(book,records) {
  if (book===foodBook) {
    newest();
    if (due || !booted) follow();
    const got = book.merge(records(),food);
    if (got) { food = write(got.state); got.done(); later(); tell(); }
    return;
  }
  engine.reloadWorkout();
  // Pages and sheets hold on to the data they show, so wait until none is open.
  if (!engine.workoutIdle()) { waiting = true; return; }
  if (timer || !ran) note();
  const got = book.merge(records(),engine.liveWorkout());
  if (got) { engine.adoptWorkout(got.state); got.done(); tidy(); }
}
setInterval(()=>{ if (waiting && engine.workoutIdle()) { waiting = false; cloud?.pull(); } },700);

function refresh() {
  newest();
  engine?.reloadWorkout();
}
addEventListener('storage',e=>{
  if (e.key===storageKey && raw(storageKey)) { readFood(); tell(); soon(); }
  if (e.key===workoutKey) engine?.reloadWorkout(true);
});
addEventListener('focus',refresh);
function leave() { tidyNow(); cloud?.flush(); }
addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{ if (document.visibilityState==='hidden') leave(); else { refresh(); soon(); } });
addEventListener('online',soon);

// ---------- how the second copy is doing ----------
// kind: 'claude' (artifact database) or 'server' (Graphite server). mode: off, opening, saved, saving, problem, none.
let status = {mode:'off'};
const readers = new Set();
const say = next => { if (JSON.stringify(next)!==JSON.stringify(status)) { status = next; readers.forEach(f=>f()); } };
export const useBackup = () => useSyncExternalStore(f=>{readers.add(f);return ()=>readers.delete(f);},()=>status);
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
  cloud = makeCloud({db, books:[foodBook,workoutBook], apply, before:catchUp,
    status:({started,waiting:left,problem})=>say({kind,mode:problem?'problem':!started?'opening':left?'saving':'saved',problem})});
}
if (window.claude?.use || hubDb()) say({kind:window.claude?.use?'claude':'server',mode:'opening'});
// Sent on to a workout that is being run: nothing may reload or replace the page under it.
export const workoutRunning = () => !!(engine ? engine.liveWorkout().run : /"run":\{/.test(raw(workoutKey)||''));
export const emptyHere = () => !food.log.length && !food.saved.length &&
  !(engine ? engine.liveWorkout().plans.length || engine.liveWorkout().log.length : raw(workoutKey));

// ---------- a newer version of the app ----------
// The server says which build it has. A different one is loaded when nothing is open that could be lost.
let newer = '';
const builds = new Set();
export const useUpdate = () => useSyncExternalStore(f=>{builds.add(f);return ()=>builds.delete(f);},()=>newer);
onBuild(build=>{ newer = build; builds.forEach(f=>f()); });
// asked: the user tapped Update. Otherwise the app reloads by itself, once for each version, so a page that somehow
// stays old can never reload in circles.
export function applyUpdate(asked) {
  try { if (!asked && sessionStorage.getItem('graphite.updating')===newer) return; sessionStorage.setItem('graphite.updating',newer); } catch { if (!asked) return; }
  if (asked) takeUpdate();
  restart();
}
// The version this device showed last, when that was another one ('' when it is not known), and null when there is
// nothing to tell. A device where Graphite was never used has not been updated: it only notes the version.
const versionKey = 'graphite.version', usedBefore = [storageKey,storageKey+'.sync',workoutKey].some(k=>raw(k)!==null);
export function updatedTo(version,told) {
  const last = raw(versionKey);
  if (last===version) return null;
  if (!told && (last || usedBefore)) return last || '';
  try { store.setItem(versionKey,version); } catch { /* storage is full or blocked: it is told again next time */ }
  return null;
}
// A newer Android app is installed by the phone, which ends this one.
export const useNewApp = () => useSyncExternalStore(newApp.watch,newApp.get);
export function installApp() { leave(); newApp.install(); }
// Everything is saved first, then the page starts again.
export function restart() { leave(); location.reload(); }

// Start the engine once the first screen is drawn.
export const startLater = () => requestAnimationFrame(()=>setTimeout(()=>idle(loadWorkout),0));
