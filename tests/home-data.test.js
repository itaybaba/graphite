// The Home screen in the save, in backups, and on its way between devices and the Graphite server.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {defaultPreferences, initialGoals, makeBackup, readBackup, readData, storageKey, undoChange} from '../src/log.js';
import {foodParts, workoutParts} from '../src/records.js';
import {makeBook, makeCloud} from '../src/sync.js';
import {blankWorkout, validWorkout} from '../src/workout/store.js';
import {makeHub} from '../hub/core.js';
import {makeStore} from '../hub/store.js';

const copy = x=>JSON.parse(JSON.stringify(x));
const home = [{id:'o.day',x:0,w:4,h:2},{id:'n.Protein.left',x:0,w:2,h:1},{id:'l.bench.max',x:2,w:2,h:1}], other = [{id:'o.week',x:0,w:4,h:1}];
const entry = (id,more)=>({id,name:'Food '+id,Calories:100,date:'2026-12-20',meal:'Lunch',...more});
const blank = ()=>({log:[],saved:[],goals:initialGoals,preferences:defaultPreferences});
const full = ()=>({...blank(),log:[entry('a'),entry('b')],saved:[{id:'s',name:'Oats',Calories:300}]});
const work = ()=>validWorkout({...blankWorkout(),log:[{id:'l1',plan:null,day:null,date:'2026-12-19',at:5,name:'Push',dur:60,ex:[{x:'Pullups',sets:[{r:8}]}]}]});
function reading(text) {
  const disk = new Map([[storageKey,text]]);
  globalThis.localStorage = {getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
  try { return {data:readData(),disk}; } finally { delete globalThis.localStorage; }
}

// ---------- saving and backups ----------
test('Home is saved and read back, and is only there once it was designed',()=>{
  assert.deepEqual(reading(JSON.stringify({...full(),home})).data,{...full(),home});
  assert.equal('home' in reading(JSON.stringify(full())).data,false);
  // Emptied again is kept as an empty list, so it can be told from a save by a version that does not know Home.
  assert.deepEqual(reading(JSON.stringify({...full(),home:[]})).data.home,[]);
});

test('a damaged Home costs only its broken parts, never food',()=>{
  for (const bad of ['text',5,null,{},[null,7,'x'],[{id:'o.day'}]]) {
    const {data,disk} = reading(JSON.stringify({...full(),home:bad}));
    assert.deepEqual(data,full(),JSON.stringify(bad)); assert.equal(disk.has(storageKey+'.damaged'),false);
  }
  assert.deepEqual(reading(JSON.stringify({...full(),home:[null,home[0],{...home[1],x:9},home[2],home[2]]})).data.home,[home[0],home[2]]);
});

test('a damaged food entry costs only itself, and Home stays',()=>{
  const text = JSON.stringify({...full(),home,log:[entry('a'),{id:'bad'},entry('b')]}), {data,disk} = reading(text);
  assert.deepEqual(data,{...full(),home,repaired:true}); assert.equal(disk.get(storageKey+'.damaged'),text);
  const cut = text.slice(0,-9); assert.equal(reading(cut).disk.get(storageKey+'.damaged'),cut);
});

test('a backup carries Home, food and workouts there and back',()=>{
  const out = readBackup(makeBackup({...full(),home},work()));
  assert.deepEqual({...out},{...full(),home,workout:work()});
});

test('a backup without Home, or with a damaged one, says nothing about Home',()=>{
  // The app then keeps the Home it has: see restoreBackup in main.jsx.
  const old = JSON.parse(makeBackup(full(),work())); assert.equal('home' in old,false);
  for (const home of [undefined,null,[],'x',{},[{id:1}]]) { const out = readBackup(JSON.stringify({...old,home})); assert.equal('home' in out,false); assert.deepEqual(out.log,full().log); assert.equal(out.workout.log.length,1); }
  assert.deepEqual(readBackup(JSON.stringify({...old,home:[home[0],{id:1}]})).home,[home[0]]);
});

test('Undo of a food change leaves Home as it is now',()=>{
  const before = {...full(),home}, after = {...before,log:[]};
  const undone = undoChange({...after,home:other},before,after);
  assert.deepEqual(undone.home,other); assert.equal(undone.log.length,2);
});

// ---------- between devices ----------
let time = 1.8e12;
// An app from before Home: it knows nothing about that record.
const before = {...foodParts,
  *flatten(state) { for (const pair of foodParts.flatten(state)) if (pair[0]!=='set/home') yield pair; },
  valid:(key,v)=>key!=='set/home' && foodParts.valid(key,v),
  project(R,state) { const {home,...rest} = foodParts.project(R,state); return rest; }};
const clocks = {setTimeout:f=>{const t=setTimeout(f,1);t.unref();return t;},clearTimeout};
const devices = [];
function device(db,start=blank(),{parts=foodParts,disk=new Map()}={}) {
  const storage = {getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}, now = ()=>++time;
  const d = {disk,food:disk.has('food')?JSON.parse(disk.get('food')):start,S:work()}, had = disk.has('food') || start.log.length>0;
  const foodBook = makeBook({metaKey:'f',storage,now,immutable:true,...parts}), workBook = makeBook({metaKey:'w',storage,now,...workoutParts});
  const put = ()=>disk.set('food',JSON.stringify(d.food));
  put(); foodBook.boot(d.food,had); workBook.boot(d.S,true);
  const cloud = makeCloud({db,books:[foodBook,workBook],timers:clocks,wait:1,status:s=>{d.status=s;},apply(b,records) {
    if (b===foodBook) { b.commit(d.food); const got = b.merge(records(),d.food); if (got) { d.food = got.state; put(); got.done(); } return; }
    b.commit(d.S); const got = b.merge(records(),d.S); if (got) { d.S = got.state; got.done(); }
  }});
  // As setFood() in vault.js saves it: a Home without widgets is an empty list.
  d.design = list=>d.save({...d.food,home:list});
  d.save = next=>{ foodBook.touch(); d.food = next; put(); foodBook.commit(next); foodBook.flush(); };
  d.sync = ()=>{ cloud.pull(); return cloud.flush(); };
  d.stop = ()=>cloud.stop(); devices.push(d); return d;
}
async function settle(...all) {
  for (let i=0;i<80;i++) { for (const d of all) d.sync(); for (let k=0;k<6;k++) await new Promise(r=>setImmediate(r)); if (i>6 && all.every(d=>d.status.started && !d.status.waiting)) return; }
  assert.fail('never settled');
}
const safe = d=>{ assert.deepEqual(d.food.log.map(e=>e.id).sort(),['a','b']); assert.equal(d.food.saved.length,1); assert.equal(d.S.log.length,1); };
test.afterEach(()=>{ for (const d of devices.splice(0)) d.stop(); });

for (const first of ['designed','blank']) test('a designed Home reaches a blank device, '+first+' device first',async()=>{
  const hub = makeHub(), db = ()=>hub.store.db();
  try {
    let a, b;
    if (first==='designed') { a = device(db(),full()); a.design(home); await settle(a); b = device(db()); }
    else { b = device(db()); await settle(b); a = device(db(),full()); a.design(home); }
    await settle(a,b); await hub.settle();
    for (const d of [a,b]) { assert.deepEqual(d.food.home,home); safe(d); }
    assert.deepEqual(hub.food().home,home);
    // The blank one is opened again and used for food. That says nothing about Home either.
    b.stop(); b = device(db(),undefined,{disk:b.disk}); b.save({...b.food,goals:{...b.food.goals,Fat:80}}); await settle(a,b);
    assert.deepEqual(a.food.home,home); assert.equal(a.food.goals.Fat,80); safe(a);
  } finally { hub.stop(); }
});

test('a blank device never sends an empty Home, not even with food of its own',async()=>{
  const hub = makeHub();
  try {
    const b = device(hub.store.db(),{...blank(),log:[entry('b')]});
    b.save({...b.food,preferences:{...defaultPreferences,startPage:'Home'}});
    await settle(b); assert.equal(Object.keys(hub.store.since(0)).includes('state/home'),false);
    const a = device(hub.store.db(),full()); a.design(home); await settle(b,a); for (const d of [a,b]) assert.deepEqual(d.food.home,home);
  } finally { hub.stop(); }
});

for (const reopened of [false,true]) test('removing the last widget reaches the other device and stays'+(reopened?', also when the app was closed right after':''),async()=>{
  const hub = makeHub();
  try {
    let a = device(hub.store.db(),full()), b = device(hub.store.db()); a.design(home); await settle(a,b); assert.deepEqual(b.food.home,home);
    if (reopened) { // saved, but closed before the notes about it were written
      a.stop(); a.disk.set('food',JSON.stringify({...a.food,home:[]})); a.disk.set('f.open','x'); a = device(hub.store.db(),undefined,{disk:a.disk});
    } else a.design([]);
    await settle(a,b); await hub.settle();
    for (const d of [a,b]) { assert.deepEqual(d.food.home,[]); safe(d); }
    assert.deepEqual(hub.food().home,[]);
    const c = device(hub.store.db()); await settle(a,b,c); assert.deepEqual(c.food.home,[]); safe(c);
    // And it can be designed again, from the other side.
    b.design(other); await settle(a,b,c); for (const d of [a,b,c]) assert.deepEqual(d.food.home,other);
  } finally { hub.stop(); }
});

test('designed on two devices: both end with the later one, whichever comes online first',async()=>{
  for (const turned of [false,true]) {
    const hub = makeHub();
    try {
      const a = device(hub.store.db(),full()), b = device(hub.store.db()); a.design(home); b.design(other);
      await settle(...(turned?[b]:[a])); await settle(a,b); for (const d of [a,b]) { assert.deepEqual(d.food.home,other); safe(d); }
    } finally { hub.stop(); }
  }
});

test('Home is still on the server after a restart, and an assistant that logs food or changes settings leaves it alone',async()=>{
  const dir = mkdtempSync(join(tmpdir(),'graphite-home-')), file = join(dir,'data.json');
  try {
    let hub = makeHub({file}); const a = device(hub.store.db(),full()); a.design(home); await settle(a); await hub.settle(); a.stop(); hub.stop();
    hub = makeHub({file}); await hub.ready(); await hub.settle(); assert.deepEqual(hub.food().home,home);
    hub.setFood({...hub.food(),log:hub.food().log.concat(entry('c'))}); await hub.settle();
    const b = device(hub.store.db()); await settle(b); assert.deepEqual(b.food.home,home); assert.equal(b.food.log.length,3);
    assert.deepEqual(readBackup(makeBackup(hub.food(),hub.work())).home,home); hub.stop();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('a server from before Home still passes it on',async()=>{
  const book = parts=>makeBook({metaKey:'x',storage:new Map(),...parts}), store = makeStore({books:[book(before),book(workoutParts)]});
  const a = device(store.db(),full()), b = device(store.db()); a.design(home); await settle(a,b);
  for (const d of [a,b]) { assert.deepEqual(d.food.home,home); safe(d); }
  b.design([]); await settle(a,b); assert.deepEqual(a.food.home,[]); safe(a);
});

test('an app from before Home neither loses nor changes it',async()=>{
  const hub = makeHub();
  try {
    const a = device(hub.store.db(),full()), old = device(hub.store.db(),undefined,{parts:before}); a.design(home); await settle(a,old);
    assert.equal('home' in old.food,false); safe(old);
    old.save({...old.food,goals:{...old.food.goals,Fat:81}}); await settle(a,old); assert.deepEqual(a.food.home,home); assert.equal(a.food.goals.Fat,81);
    // That device gets the new version: Home arrives.
    old.stop(); const next = device(hub.store.db(),undefined,{disk:old.disk}); await settle(a,next); for (const d of [a,next]) { assert.deepEqual(d.food.home,home); safe(d); }
  } finally { hub.stop(); }
});

test('going back to an app from before Home on one device does not empty Home on the others',async()=>{
  const hub = makeHub();
  try {
    const a = device(hub.store.db(),full()), b = device(hub.store.db()); a.design(home); await settle(a,b);
    b.stop(); const old = device(hub.store.db(),undefined,{parts:before,disk:b.disk}); await settle(a,old);
    assert.deepEqual(a.food.home,home); safe(a); safe(old);
    // With the new version again, that device gets it back, also when it is the only one left.
    a.stop(); old.stop(); const next = device(hub.store.db(),undefined,{disk:old.disk}); await settle(next); assert.deepEqual(next.food.home,home); assert.deepEqual(hub.food().home,home); safe(next);
  } finally { hub.stop(); }
});

test('a broken Home from elsewhere is not taken, and food still travels',async()=>{
  for (const bad of ['text',{},5,[{id:1}],[null,'x']]) {
    const hub = makeHub();
    try {
      const a = device(hub.store.db(),full()); a.design(home); await settle(a);
      hub.store.merge([['state/home',{r:[['set/home',9,time+1e6,1,bad]]}]]);
      const b = device(hub.store.db()); await settle(a,b); assert.deepEqual(a.food.home,home,JSON.stringify(bad)); safe(a); safe(b);
      a.save({...a.food,log:a.food.log.concat(entry('c'))}); await settle(a,b); assert.equal(b.food.log.length,3);
    } finally { hub.stop(); }
  }
});

test('after the browser is emptied or its save is unreadable, everything comes back, Home too',async()=>{
  const hub = makeHub();
  try {
    let a = device(hub.store.db(),full()); a.design(home); await settle(a); a.stop();
    a = device(hub.store.db()); await settle(a); assert.deepEqual(a.food.home,home); safe(a); a.stop();
    // vault.js starts a repaired save without the old notes, as here.
    const disk = new Map([...a.disk].filter(([k])=>k!=='food')); const {data} = reading('{"log":[{"id"'); const {repaired,...rest} = data; assert.ok(repaired);
    a = device(hub.store.db(),rest,{disk}); await settle(a); assert.deepEqual(a.food.home,home); safe(a);
  } finally { hub.stop(); }
});

test('random changes on three devices, in any order, end the same everywhere with no food lost',async()=>{
  for (let seed=1;seed<=12;seed++) {
    let s = seed; const rnd = ()=>{ s = s*48271%2147483647; return s/2147483647; }; rnd();
    const hub = makeHub(), all = [device(hub.store.db()),device(hub.store.db()),device(hub.store.db())], ids = []; let last;
    try {
      for (let i=0;i<40;i++) {
        const d = all[Math.floor(rnd()*3)], r = rnd();
        if (r<.35) { ids.push('i'+seed+'-'+i); d.save({...d.food,log:d.food.log.concat(entry(ids.at(-1)))}); }
        else if (r<.7) { const next = r<.45?[]:[...home,...other].filter(()=>rnd()<.6); if (JSON.stringify(next)!==JSON.stringify(d.food.home||[])) { last = next; d.design(next); } }
        else d.sync();
        if (rnd()<.5) await new Promise(r=>setImmediate(r));
      }
      await settle(...all); await hub.settle(); await settle(...all);
      for (const f of [...all.map(d=>d.food),hub.food()]) { assert.deepEqual(f.home||[],last||[],'seed '+seed); assert.deepEqual(f.log.map(e=>e.id).sort(),[...ids].sort()); }
    } finally { hub.stop(); for (const d of devices.splice(0)) d.stop(); }
  }
});
