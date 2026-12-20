// Where everything is saved: first in this browser, then in a second place when there is one. That is the artifact's private
// database when the app runs as a Claude artifact, or the Graphite server when the app was opened from it (see hub.js).
// Nothing here runs on a tap: the tap saves to the browser, and the rest follows a moment later.
import {useSyncExternalStore} from 'react';
import {readData, storageKey} from './log.js';
import {makeBook, makeCloud} from './sync.js';
import {foodParts, workoutParts} from './records.js';
import {workoutKey} from './workout/store.js';
import {hubDb, onBuild} from './hub.js';
import {store} from './native.js';

// Some browsers refuse storage altogether, even to look at it. In the Android app this is the phone's own storage.
const storage = store;
const raw = key => { try { return storage.getItem(key); } catch { return null; } };
const idle = f => window.requestIdleCallback ? requestIdleCallback(f,{timeout:1200}) : setTimeout(f,80);
let cloud = null;
const soon = () => cloud?.soon();

// ---------- food ----------
const foodBook = makeBook({metaKey:storageKey+'.sync', storage, immutable:true, changed:soon, current:()=>raw(storageKey)===seen, ...foodParts});
const watchers = new Set();
let food, seen, had, booted = false, due = 0;
function readFood() {
  seen = raw(storageKey);
  food = readData();
  had = !!seen && !food.repaired && !food.temporary;
  booted = false;
  if (food.repaired) { const {repaired,...rest}=food; food=rest; write(food); }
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
  try { const s = serialize(rest); foodBook.touch(); storage.setItem(storageKey,s); seen = s; return rest; }
  catch { seen = raw(storageKey); return {...rest,temporary:true}; }
}
// The records for the second copy follow the saved data.
function follow() {
  clearTimeout(due); due = 0;
  if (!booted) { foodBook.boot(food,had); had = true; booted = true; soon(); } else foodBook.commit(food);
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
  food = write(next);
  later();
  tell();
  return !food.temporary;
}
export const currentFood = newest;
const watch = f => { watchers.add(f); return ()=>watchers.delete(f); };
export const useFood = () => useSyncExternalStore(watch,()=>food);
readFood();

// ---------- workouts ----------
// The workout engine is a big piece of code with a library of 870 exercises. It starts after the first screen is up,
// or at once when something needs it.
let engine = null, loading = null, ran = false, timer = 0, waiting = false;
const engineWatchers = new Set();
const workoutBook = makeBook({metaKey:workoutKey+'.sync', storage, changed:soon, current:()=>!!engine?.workoutStored(), ...workoutParts});
function bootRun() { clearTimeout(timer); timer = 0; workoutBook.boot(engine.liveWorkout(),!!raw(workoutKey) && !engine.workoutDamaged()); ran = true; }
function note() { clearTimeout(timer); timer = 0; if (!ran) bootRun(); else workoutBook.commit(engine.liveWorkout()); tidy(); }
export function loadWorkout() {
  return loading ??= import('./workout/app.js').then(app=>{
    engine = app;
    app.onWorkoutSaved(()=>{ workoutBook.touch(); timer ||= setTimeout(note,300); });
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
function tidyNow() { clearTimeout(tidying); tidying = 0; foodBook.flush(); workoutBook.flush(); }
const tidy = () => { clearTimeout(tidying); tidying = setTimeout(()=>idle(tidyNow),1500); };
function catchUp() { if (due || !booted) follow(); if (engine && (timer || !ran)) note(); }

function apply(book,records) {
  if (book===foodBook) {
    newest();
    if (due || !booted) follow();
    const got = book.merge(records(),food);
    if (got) { food = write({...got.state,...(food.temporary?{temporary:true}:{})}); got.done(); tell(); tidy(); }
    return;
  }
  // Pages and sheets hold on to the data they show, so wait until none is open.
  if (!engine.workoutIdle()) { waiting = true; return; }
  if (timer || !ran) note();
  const got = book.merge(records(),engine.liveWorkout());
  if (got) { engine.adoptWorkout(got.state); got.done(); tidy(); }
}
setInterval(()=>{ if (waiting && engine.workoutIdle()) { waiting = false; cloud?.pull(); } },700);

function refresh() {
  newest();
  if (engine?.reloadWorkout()) bootRun();
}
addEventListener('storage',e=>{
  if (e.key===storageKey && raw(storageKey)) { readFood(); tell(); soon(); }
  if (e.key===workoutKey && engine?.reloadWorkout(true)) { bootRun(); soon(); }
});
addEventListener('focus',refresh);
function leave() { catchUp(); tidyNow(); cloud?.flush(); }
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
  restart();
}
// Everything is saved first, then the page starts again.
export function restart() { leave(); location.reload(); }

// Start the engine once the first screen is drawn.
export const startLater = () => requestAnimationFrame(()=>setTimeout(()=>idle(loadWorkout),0));
