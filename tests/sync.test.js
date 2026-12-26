import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AsyncLocalStorage} from 'node:async_hooks';
import {registerHooks} from 'node:module';
import {makeBook, makeCloud, bucketOf, canon} from '../src/sync.js';
import {foodParts, joinWorkouts, workoutParts} from '../src/records.js';
import {defaultPreferences, initialGoals, portionOf, totals, undoChange, readData, validEntry} from '../src/log.js';
import {blankWorkout, readWorkout, runId, validWorkout} from '../src/workout/store.js';
import {makeHub} from '../hub/core.js';
import {mergeRun} from '../src/workout/runmerge.js';

const random = seed => () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15,1|seed); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const turn = () => new Promise(r=>setImmediate(r));
const copy = x => JSON.parse(JSON.stringify(x));
const freeze = x => { if (x && typeof x==='object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };

// Stands in for the artifact database: whole-document writes, the last one wins, snapshots arrive late, keys come back in another order.
function server(rnd) {
  const docs = new Map(), listeners = new Set();
  const snapshot = col => { const list = [...docs].filter(([p])=>p.slice(0,p.lastIndexOf('/'))===col).map(([p,d])=>({id:p.slice(p.lastIndexOf('/')+1),exists:true,data:()=>d})); return {docs:list,metadata:{fromCache:false,hasPendingWrites:false}}; };
  const send = l => setImmediate(()=>{ if (listeners.has(l) && l.net.up) l.next(snapshot(l.col)); });
  const client = net => ({
    collection: col => ({onSnapshot(next,error) { const l = {col,next,error,net}; listeners.add(l); net.mine.add(l); next({docs:[],metadata:{fromCache:true,hasPendingWrites:false}}); send(l); return ()=>{listeners.delete(l);net.mine.delete(l);}; }}),
    doc: path => ({async set(body) {
      assert.equal(path.split('/').length%2,0,path); assert.ok(path.split('/').every(s=>/^[\w\-.~:@+]+$/.test(s)),path);
      assert.ok(JSON.stringify(body).length<256*1024,path+' is too large'); const data = copy(body);
      await turn(); if (!net.up || rnd()<net.fail) throw {code:'unavailable'};
      docs.set(path,freeze(data)); for (const l of listeners) if (l.col===path.slice(0,path.lastIndexOf('/'))) send(l);
      await turn(); if (rnd()<net.fail) throw {code:'unavailable'}; // saved, but the answer got lost
    }})
  });
  return {docs,client,wake:net=>net.mine.forEach(send)};
}
let time = 1.8e12;
const now = skew => () => time+skew;
const clocks = {setTimeout:f=>{const t=setTimeout(f,1);t.unref();return t;},clearTimeout};
const blankFood = () => ({log:[],saved:[],goals:initialGoals,preferences:defaultPreferences});

function device(srv,rnd,skew=0) {
  const disk = new Map(), storage = {getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}, net = {up:true,fail:0,mine:new Set()};
  const d = {net,disk,busy:false};
  const foodBook = makeBook({metaKey:'f',storage,now:now(skew),immutable:true,changed:()=>d.cloud?.soon(),...foodParts});
  const workBook = makeBook({metaKey:'w',storage,now:now(skew),changed:()=>d.cloud?.soon(),...workoutParts});
  const books = [foodBook,workBook];
  const tidy = () => { if (rnd()<.4) foodBook.flush(); if (rnd()<.4) workBook.flush(); }; // the notes are written later, or never if the app is closed first
  d.saveFood = next => { d.food = next; foodBook.touch(); disk.set('food',JSON.stringify(next)); if (rnd()<.8) foodBook.commit(next); tidy(); };
  d.saveWork = () => { workBook.touch(); disk.set('work',JSON.stringify(d.S)); if (rnd()<.8) workBook.commit(d.S); tidy(); };
  d.start = () => {
    d.cloud?.stop();
    d.food = disk.has('food')?JSON.parse(disk.get('food')):blankFood(); d.S = disk.has('work')?validWorkout(JSON.parse(disk.get('work'))):blankWorkout();
    foodBook.boot(d.food,disk.has('food')); workBook.boot(d.S,disk.has('work'));
    d.cloud = makeCloud({db:srv.client(net),books,timers:clocks,wait:1,status:s=>{d.status=s;},apply(b,records) {
      if (b===foodBook) { foodBook.commit(d.food); const got = b.merge(records(),d.food); if (got) { d.food = got.state; disk.set('food',JSON.stringify(d.food)); got.done(); tidy(); } return; }
      if (d.busy) return; workBook.commit(d.S); const got = b.merge(records(),d.S); if (got) { d.S = got.state; disk.set('work',JSON.stringify(d.S)); got.done(); tidy(); }
    }});
  };
  d.crash = () => d.start(); // closed between two writes
  d.wipe = () => { disk.clear(); d.start(); };
  d.start(); return d;
}
async function settle(srv,devices) {
  for (const d of devices) { d.net.up = true; d.net.fail = 0; d.busy = false; }
  for (let i=0;i<60;i++) { for (const d of devices) { srv.wake(d.net); d.cloud.pull(); d.cloud.flush(); } for (let k=0;k<12;k++) await turn(); if (devices.every(d=>d.status.started&&!d.status.waiting) && i>4) break; }
}
const day = n => '2026-12-'+String(10+n).padStart(2,'0');
let ids = 0;
const meal = rnd => { const base = {name:'Food '+ids,Calories:Math.floor(rnd()*90000)/100,Protein:Math.floor(rnd()*500)/10,...(rnd()<.3?{Iron:rnd()*3}:{})}; return {...(rnd()<.5?portionOf(base,[.5,1.5,2,3][Math.floor(rnd()*4)]):base),id:'id'+(++ids),date:rnd()<.05?'2027-01-0'+(1+Math.floor(rnd()*5)):day(Math.floor(rnd()*5)),meal:'Lunch'}; };

for (let seed=1;seed<=+(process.env.ROUNDS||40);seed++) test('devices that drop out, crash and write over each other lose and double nothing, round '+seed,async()=>{
  const rnd = random(seed), srv = server(rnd), devices = [device(srv,rnd),device(srv,rnd,-9e5),device(srv,rnd,4e5)];
  const entries = new Map(), finished = new Map(), dropped = new Set(); let runs = 0;
  for (let step=0;step<140;step++) {
    time += 1000+Math.floor(rnd()*4000); const d = devices[Math.floor(rnd()*3)], r = rnd(), log = d.food.log;
    if (r<.35) { const e = meal(rnd); entries.set(e.id,e); d.saveFood({...d.food,log:[...log,e]}); }
    else if (r<.42 && log.length) { const e = log[Math.floor(rnd()*log.length)], now = {...e,Calories:Math.floor(rnd()*90000)/100}; if (now.perServing) now.perServing = {...now.perServing}; d.saveFood({...d.food,log:log.map(x=>x.id===e.id?now:x)}); }
    else if (r<.48 && log.length) { const e = log[Math.floor(rnd()*log.length)]; dropped.add(e.id); d.saveFood({...d.food,log:log.filter(x=>x.id!==e.id)}); }
    else if (r<.52) d.saveFood({...d.food,goals:{...d.food.goals,Protein:100+Math.floor(rnd()*99)}});
    else if (r<.56) d.net.up = !d.net.up;
    else if (r<.6) d.net.fail = rnd()<.5?.4:0;
    else if (r<.64) d.crash();
    else if (r<.68) { d.net.up = true; srv.wake(d.net); }
    else if (r<.74 && !d.S.run) { runs++; d.S.run = {day:null,plan:null,name:'Run',start:time,i:0,ex:[{id:'x1',x:'Pullups',sets:[{r:8},{r:8},{r:8}]}],auto:false,work:null,rest:null}; d.saveWork(); }
    else if (r<.86 && d.S.run) { const s = d.S.run.ex[0].sets.find(s=>!s.done); if (s) { s.done = true; s.r = 1+Math.floor(rnd()*20); d.S.run.rest = {until:time+6e4,total:60,from:'x1',j:0}; d.saveWork(); } }
    else if (r<.93 && d.S.run?.ex[0].sets.some(s=>s.done)) { const run = d.S.run, id = runId(run.start); finished.set(id,run.start); d.S.log = d.S.log.filter(l=>l.id!==id); d.S.log.push({id,plan:null,day:null,date:day(1),at:run.start,name:'Run',dur:60,ex:run.ex.map(e=>({x:e.x,sets:e.sets.filter(s=>s.done).map(({done,...s})=>s)}))}); d.S.run = null; d.saveWork(); }
    else if (d.S.run) { d.S.run.rest = null; d.saveWork(); } // a timer ran out
    for (let k=Math.floor(rnd()*4);k>0;k--) await turn();
  }
  await settle(srv,devices); const fresh = device(srv,rnd); devices.push(fresh); await settle(srv,devices);
  for (const d of devices) {
    const have = d.food.log.map(e=>e.id); assert.equal(new Set(have).size,have.length,'an entry twice');
    for (const id of entries.keys()) if (!dropped.has(id)) assert.ok(have.includes(id),'lost '+id);
    for (const id of have) assert.ok(entries.has(id) && !dropped.has(id),'came back '+id);
    assert.equal(canon([...d.food.log].sort((a,b)=>a.id<b.id?-1:1)),canon([...fresh.food.log].sort((a,b)=>a.id<b.id?-1:1)));
    assert.deepEqual(totals(d.food.log),totals(fresh.food.log)); assert.deepEqual(d.food.goals,fresh.food.goals);
    const logs = d.S.log.map(l=>l.id).sort(); assert.deepEqual(logs,[...finished.keys()].sort(),'workouts');
    assert.ok(!d.S.run || !finished.has(runId(d.S.run.start)),'a finished workout is running again');
    assert.ok(d.food.log.every(e=>validEntry(e,true)));
  }
  // Every browser is emptied at once. The database alone brings it all back.
  const want = canon([...fresh.food.log].sort((a,b)=>a.id<b.id?-1:1)); for (const d of devices) d.wipe(); await settle(srv,devices);
  for (const d of devices) { assert.equal(canon([...d.food.log].sort((a,b)=>a.id<b.id?-1:1)),want); assert.equal(d.S.log.length,finished.size); }
  for (const d of devices) d.cloud.stop();
});

test('everything the app can hold survives the trip to another device',async()=>{
  const srv = server(random(1)), a = device(srv,random(2)), x = 'Barbell Bench Press - Medium Grip', set = {t:'N',w:60,r:8,rest:90};
  a.saveFood({...blankFood(),log:[meal(random(3)),meal(random(4))],saved:[{id:'s2',name:'New',Calories:2},{id:'s1',name:'Old',Calories:1}],microGoals:{Iron:8},goals:{...initialGoals,Fat:70},preferences:{...defaultPreferences,startPage:'Home'}});
  a.S = validWorkout({...blankWorkout(),plans:[{id:'p1',name:'A',type:'week',goal:'Bulking',level:'Advanced',days:[{id:'d1',name:'Push',day:1,ex:[{id:'e1',x,sets:[set],ss:true},{id:'e2',x:'Pullups',sets:[{r:5}]}]}]},{id:'p2',name:'B',type:'num',goal:'Cutting',level:'Beginner',days:[]}],cur:'p2',
    log:[{id:'l1',plan:'p1',day:'d1',date:day(0),at:5,name:'Push',dur:60,ex:[{x,sets:[set]}]}],notes:{[x]:[{id:'n2',d:day(2),t:'two'},{id:'n1',d:day(1),t:'one'}]},goals:{[x]:90},favs:[x],weights:{'EZ bar':{all:[10,20],on:[20]}},auto:30,keep:false,
    custom:[{id:'c-2',name:'Two',eq:'Other',p:['abs'],rt:'r'},{id:'c-1',name:'One',eq:'Other',p:['abs'],rt:'r'}],run:{day:'d1',plan:'p1',name:'Push Workout',start:time,i:1,ex:[{id:'e1',x,sets:[{...set,done:true},set]},{id:'e2',x:'Pullups',sets:[{r:5}]}]}});
  a.saveWork(); await settle(srv,[a]); const b = device(srv,random(5)); await settle(srv,[a,b]);
  assert.deepEqual(b.food,a.food); assert.deepEqual({...b.S,sel:null},{...a.S,sel:null}); assert.equal(srv.docs.size>5,true);
  const writes = JSON.stringify([...srv.docs]); await settle(srv,[a,b]); assert.equal(JSON.stringify([...srv.docs]),writes);
  a.cloud.stop(); b.cloud.stop();
});

test('a rest timer that runs out on an idle device cannot hide a set logged on the other',async()=>{
  const srv = server(random(1)), a = device(srv,random(2)), b = device(srv,random(3));
  a.S.run = {day:null,plan:null,name:'Run',start:time,i:0,ex:[{id:'x1',x:'Pullups',sets:[{r:8},{r:8}]}],auto:false,work:null,rest:{until:time+1,total:60,from:'x1',j:0}}; a.saveWork(); await settle(srv,[a,b]);
  b.net.up = false; time += 1000; a.S.run.ex[0].sets[0].done = true; a.saveWork(); time += 1000; b.S.run.rest = null; b.saveWork(); await settle(srv,[a,b]);
  assert.equal(a.S.run.ex[0].sets[0].done,true); assert.equal(b.S.run.ex[0].sets[0].done,true); a.cloud.stop(); b.cloud.stop();
});

test('a year of heavy logging stays under the document limit',()=>{
  const size = {}; for (let i=0;i<40;i++) { const base = {name:'x'.repeat(100),Calories:99999,...Object.fromEntries(Array.from({length:27},(_,k)=>['Nutrient number '+k,1234.123456]))}; const k = 'e/2026-12-19/'+i; size[bucketOf(k)] = (size[bucketOf(k)]||0)+JSON.stringify([k,0,time,time,{...base,perServing:base}]).length; }
  assert.ok(Object.values(size).every(s=>s<250*1024),JSON.stringify(size));
});

test('servings and day totals match exact arithmetic',()=>{
  const rnd = random(7);
  for (let i=0;i<50000;i++) { const c = Math.floor(rnd()*300000), q = 1+Math.floor(rnd()*1000); assert.equal(portionOf({name:'x',Calories:c/100},q/100).Calories,Number((BigInt(c)*BigInt(q)+50n)/100n)/100); }
  for (let i=0;i<5000;i++) { const l = Array.from({length:1+i%30},()=>Math.floor(rnd()*300000)); assert.equal(totals(l.map(c=>({Calories:c/100}))).Calories,l.reduce((a,b)=>a+b,0)/100); }
});

test('Undo takes back one change and keeps what came in since',()=>{
  const e = id=>({id,name:id,Calories:1}), base = {log:[e('a'),e('b')],saved:[]};
  const added = {...base,log:[...base.log,e('c')]}, later = {...added,log:[...added.log,e('far')]};
  assert.deepEqual(undoChange(later,base,added).log.map(x=>x.id),['a','b','far']);
  const removed = {...base,log:[base.log[1]]}; assert.deepEqual(undoChange({...removed,log:[...removed.log,e('far')]},base,removed).log.map(x=>x.id),['a','b','far']);
  const edited = {...base,log:[{...base.log[0],Calories:9},base.log[1]]}; assert.equal(undoChange(edited,base,edited).log[0].Calories,1);
});

test('one unreadable entry does not hide the rest of the log',()=>{
  const disk = new Map([['graphite.food.v1',JSON.stringify({...blankFood(),goals:{...initialGoals,Fat:99},log:[{...meal(random(1))},{id:'bad',name:'x'}]})]]);
  globalThis.localStorage = {getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
  try { const d = readData(); assert.equal(d.log.length,1); assert.equal(d.goals.Fat,99); assert.ok(disk.has('graphite.food.v1.damaged')); } finally { delete globalThis.localStorage; }
});

// ---------- the page itself ----------
// src/vault.js as the app runs it, with a browser storage that can fill up and the Graphite server's own store. Only the workout pages
// are left out: they need a real page, so this part does what workout/app.js does with the data. Time runs ten times faster.
const page = new AsyncLocalStorage(), at = path => new URL('../src/'+path,import.meta.url).href;
const workoutPart = `import {store} from '${at('native.js')}'; import {workoutKey, readWorkout, damaged} from '${at('workout/store.js')}'; import {joinWorkouts} from '${at('records.js')}'; import {saveData} from '${at('sync.js')}';
  let S = readWorkout(), saved = () => {}, taken = () => {}, written = store.getItem(workoutKey), stale = false, open = false;
  const put = () => { const text = JSON.stringify(S), now = store.getItem(workoutKey), all = now!==written && now!==null ? joinWorkouts(written,text,now) : text; saved(); try { saveData(store,workoutKey,all); written = text; stale ||= all!==text; } catch { /* full */ } };
  const fresh = () => { if (!stale || open) return; stale = false; S = readWorkout(); written = store.getItem(workoutKey); taken(); };
  export const change = f => { f(S); put(); }, liveWorkout = () => S, onWorkoutSaved = f => { saved = f; }, onWorkoutTaken = f => { taken = f; }, workoutDamaged = () => !!damaged, workoutIdle = () => !open && !stale;
  export const pageOpen = yes => { open = yes; fresh(); };
  export const workoutStored = () => store.getItem(workoutKey)===written, reloadWorkout = sure => { const now = store.getItem(workoutKey); if (sure || (now!==written && now!==null)) { stale = true; fresh(); } }, adoptWorkout = next => { S = next; put(); }, workoutHeld = () => false, takeRun = run => { S.run = run; put(); };`;
registerHooks({
  resolve: (name,context,next) => name==='./workout/app.js' && context.parentURL.includes('vault.js?') ? {url:'part:'+context.parentURL.split('?')[1],shortCircuit:true} : next(name,context),
  load: (url,context,next) => url.startsWith('part:') ? {format:'module',source:workoutPart,shortCircuit:true} : next(url,context)
});
function browser(hub) {
  const disk = new Map(), used = () => [...disk].reduce((n,[k,v])=>n+k.length+v.length,0); let limit = 5.2e6, current = null, opened = 0;
  const real = {setTimeout,setInterval}, b = {disk,down:false,fill:spare=>{ limit = used()+spare; },empty:()=>{ limit = 5.2e6; }};
  const events = {};
  Object.assign(globalThis,{
    localStorage:{getItem:k=>disk.get(k)??null,removeItem:k=>disk.delete(k),setItem(k,v) { v = String(v); if (used()+v.length+(disk.has(k)?-disk.get(k).length:k.length)>limit) throw Error('QuotaExceededError'); disk.set(k,v); }},
    setTimeout:(f,ms=0,...rest)=>{ const mine = page.getStore(); return real.setTimeout(()=>{ if (!mine || mine===current) f(...rest); },mine?ms/10:ms); }, setInterval:()=>0,
    window:globalThis, document:{visibilityState:'visible',addEventListener() {},querySelector:()=>null}, addEventListener:(name,f)=>{ (events[name] ??= []).push([page.getStore(),f]); },
    claude:{use:async()=>{ const mine = page.getStore(), db = hub.store.db(); return {
      collection:col=>({onSnapshot:next=>page.exit(()=>db.collection(col).onSnapshot(s=>page.run(mine,()=>{ if (mine===current && !b.unseen) next(s); })))}),
      doc:path=>({set:async body=>{ if (b.down || mine!==current) throw {code:'unavailable'}; const text = JSON.stringify(body); await page.exit(()=>db.doc(path).set(JSON.parse(text))); }})}; }}
  });
  // Opens the app, or closes it without warning and opens it again.
  b.open = async()=>{ current = {}; b.app = await page.run(current,async()=>{ const app = await import('../src/vault.js?'+hub.name+(++opened)); b.work = await app.loadWorkout(); return app; }); b.now = f=>page.run(current,f); await b.wait(); };
  b.wait = (ms=500)=>new Promise(r=>real.setTimeout(r,ms));
  b.other = async(key = 'graphite.food.v1')=>{ for (const [mine,f] of events.storage) if (mine===current) b.now(()=>f({key})); await b.wait(); }; // another window saved
  b.saved = ()=>JSON.parse(disk.get('graphite.food.v1')||'{}');
  b.close = ()=>{ current = null; hub.stop(); Object.assign(globalThis,real); for (const k of ['localStorage','window','document','addEventListener','claude']) delete globalThis[k]; };
  return b;
}
const food1 = (id,more)=>({id,name:'Food '+id,Calories:100,date:day(1),meal:'Lunch',...more}), done1 = id=>({id,plan:null,day:null,date:day(1),at:5,name:'Push',dur:60,ex:[{x:'Pullups',sets:[{r:8}]}]});
const names = food => food.log.map(e=>e.id).sort().join();
const home1 = [{id:'o.day',x:0,w:4,h:2}], home2 = [...home1,{id:'o.week',x:0,w:4,h:1}];
let hubs = 0;
async function app(start={},work) {
  const hub = makeHub(); hub.name = 'page'+(++hubs)+'-'; const b = browser(hub); b.hub = hub;
  b.disk.set('graphite.food.v1',JSON.stringify({...blankFood(),log:[food1('a'),food1('b')],...start})); b.disk.set('graphite.workout.v1',JSON.stringify(validWorkout({...blankWorkout(),log:[done1('w1')],...work})));
  await b.open(); return b;
}

for (const spare of [0,30,45,60,100,150,240,400]) test('storage is full, '+spare+' characters left: what already reached the server is not deleted at the next start',async()=>{
  const b = await app({home:home1});
  try {
    assert.equal(names(b.hub.food()),'a,b'); assert.equal(b.hub.work().log.length,1); b.fill(spare);
    const long = 'x'.repeat(100);
    b.now(()=>{ const f = b.app.currentFood(); b.app.setFood({...f,log:[...f.log,food1('c',{name:long+long+long+long}),food1('d')]}); });
    await b.wait(60); b.now(()=>{ const {home,...rest} = b.app.currentFood(); b.app.setFood({...rest,home:home2}); });
    b.now(()=>b.work.change(S=>{ S.log.push(done1('w2')); S.log.at(-1).name = long.slice(0,80); S.log.at(-1).ex.push(...Array(20).fill({x:'Pullups',sets:[{r:8}]})); }));
    await b.wait();
    const all = async when=>{ assert.equal(names(b.hub.food()),'a,b,c,d,far',when); assert.deepEqual(b.hub.food().home,home2,when); assert.deepEqual(b.hub.work().log.map(l=>l.id).sort(),['far','w1','w2'],when);
      assert.equal(names(b.app.currentFood()),'a,b,c,d,far',when); assert.equal(b.work.liveWorkout().log.length,3,when); };
    // Something from another device has no room here either. That must not delete it there.
    b.hub.setFood({...b.hub.food(),log:[...b.hub.food().log,food1('far',{name:long+long+long+long+long})]}); b.hub.setWork(w=>w.log.push({...done1('far'),name:long.slice(0,80)})); await b.wait(); await all('before');
    await b.open(); await all('still full'); await b.open(); await all('again'); b.empty(); await b.open(); await all('room again');
    assert.equal(names(b.saved()),'a,b,c,d,far');
  } finally { b.close(); }
});

test('storage is full: a change made before that without a server is still the newest one at the next start',async()=>{
  const b = await app();
  try {
    b.down = true; b.now(()=>{ const f = b.app.currentFood(); b.app.setFood({...f,log:[food1('a',{Calories:555})]}); }); await b.wait();
    b.fill(60); b.now(()=>{ const f = b.app.currentFood(); assert.equal(b.app.setFood({...f,log:[...f.log,food1('c',{name:'x'.repeat(300)})]}),false); }); await b.wait();
    b.down = false; await b.open(); assert.equal(names(b.hub.food()),'a'); assert.equal(b.hub.food().log[0].Calories,555);
  } finally { b.close(); }
});

test('a change from elsewhere does not hold back the changes that still have to be sent',async()=>{
  const b = await app({home:home1});
  try {
    b.down = true; b.now(()=>{ const f = b.app.currentFood(); b.app.setFood({...f,log:[...f.log,food1('soup')],home:home2}); }); await b.wait();
    b.hub.setFood({...b.hub.food(),log:[...b.hub.food().log,food1('salad')]}); await b.wait(); assert.equal(names(b.app.currentFood()),'a,b,salad,soup'); assert.equal(names(b.hub.food()),'a,b,salad');
    b.down = false; await b.wait(1500); assert.equal(names(b.hub.food()),'a,b,salad,soup'); assert.deepEqual(b.hub.food().home,home2);
  } finally { b.close(); }
});

test('an unreadable entry in a log too long to copy costs only itself, and is set aside',async()=>{
  const many = Array.from({length:3000},(_,i)=>food1('n'+i,{name:'y'.repeat(900)})), b = await app();
  try {
    b.down = b.unseen = true; const text = JSON.stringify({...blankFood(),log:[...many,{id:'bad',Calories:7}],home:home1}); assert.ok(text.length>2.7e6);
    b.disk.clear(); b.disk.set('graphite.food.v1',text); await b.open(); assert.equal(b.app.currentFood().log.length,3000);
    b.now(()=>b.app.setFood({...b.app.currentFood(),home:home2})); assert.equal(b.saved().log.length,3000); assert.deepEqual(b.saved().home,home2);
    assert.deepEqual(JSON.parse(b.disk.get('graphite.food.v1.damaged')).log,[{id:'bad',Calories:7}]);
    // No room even for that: what can be read is shown, and the next save keeps it.
    b.disk.clear(); b.disk.set('graphite.food.v1',text); b.fill(0); await b.open(); assert.equal(b.app.currentFood().temporary,true); assert.equal(b.app.currentFood().log.length,3000); assert.equal(b.disk.get('graphite.food.v1'),text);
    b.now(()=>b.app.setFood({...b.app.currentFood(),home:[]})); assert.equal(b.saved().log.length,3000);
    // Nothing in it can be read at all: the original is moved aside whole before anything new is saved.
    b.empty(); b.disk.clear(); b.disk.set('graphite.food.v1',text.slice(0,-9)); await b.open(); b.now(()=>b.app.setFood({...b.app.currentFood(),home:home1}));
    assert.equal(b.disk.get('graphite.food.v1.damaged'),text.slice(0,-9)); assert.deepEqual(b.saved().home,home1);
  } finally { b.close(); }
});

test('a window still running the version from before Home does not wipe Home',async()=>{
  const b = await app({home:home1});
  try {
    // It saves a food without Home, and its notes and its message to the server say that Home was deleted.
    const {home,...rest} = b.saved(); b.disk.set('graphite.food.v1',JSON.stringify({...rest,log:[...rest.log,food1('old')]})); await b.other();
    assert.deepEqual(b.app.currentFood().home,home1); assert.deepEqual(b.saved().home,home1); assert.equal(names(b.hub.food()),'a,b,old');
    b.hub.store.merge([['state/home',{r:[['set/home',1,time+1e9,1,null]]}]]); await b.wait(); assert.deepEqual(b.hub.food().home,home1); assert.deepEqual(b.app.currentFood().home,home1);
    assert.deepEqual(b.hub.store.since(0)['state/home'].r[0][4],home1);
    // Closed, and only the old version used in the meantime.
    const {home:gone,...left} = b.saved(); b.disk.set('graphite.food.v1',JSON.stringify(left)); await b.open(); assert.deepEqual(b.hub.food().home,home1); assert.deepEqual(b.app.currentFood().home,home1);
    // Really emptied: that is kept everywhere.
    b.now(()=>{ const {home,...rest} = b.app.currentFood(); b.app.setFood(rest); }); await b.wait(); await b.open(); assert.deepEqual(b.hub.food().home,[]); assert.deepEqual(b.app.currentFood().home,[]);
  } finally { b.close(); }
});

test('two windows changed the workouts: what this one changed goes on top of what the other one saved',()=>{
  const run = more=>({start:7,name:'Push Workout',i:0,ex:[{id:'e1',x:'Pullups',sets:[{r:8},{r:8}]}],...more}), text = more=>JSON.stringify(validWorkout({...blankWorkout(),log:[done1('w1'),done1('w2')],run:run(),...more}));
  const rest = {until:5000,total:60,from:null,j:0}, ticked = run({ex:[{id:'e1',x:'Pullups',sets:[{r:8,done:true},{r:8}]}],rest});
  const both = JSON.parse(joinWorkouts(text(),text({log:[done1('w1')],run:ticked,favs:['Pullups']}),text({log:[done1('w1'),done1('w2'),done1('far')],goals:{Pullups:20}})));
  assert.deepEqual(both.log.map(l=>l.id),['w1','far']); assert.equal(both.run.ex[0].sets[0].done,true); assert.deepEqual(both.run.rest,rest); assert.deepEqual(both.favs,['Pullups']); assert.deepEqual(both.goals,{Pullups:20});
  // Only the rest timer moved here: the set ticked in the other window stays.
  assert.equal(JSON.parse(joinWorkouts(text(),text({run:run({rest})}),text({run:ticked}))).run.ex[0].sets[0].done,true);
  // Ended here while the other window still shows it running.
  const ended = JSON.parse(joinWorkouts(text(),text({run:null,log:[done1('w1'),done1('w2'),done1(runId(7))]}),text({log:[done1('w1'),done1('w2'),done1('far')]})));
  assert.equal(ended.run,null); assert.deepEqual(ended.log.map(l=>l.id).sort(),['far','w1','w2','w7']);
  assert.equal(joinWorkouts(text(),text(),text()),text()); assert.equal(JSON.parse(joinWorkouts(null,text(),text({log:[done1('far')]}))).log.length,3);
});

test('a page of the workout tab is open while another window saves a workout from the phone: the next set does not delete it',async()=>{
  const b = await app();
  try {
    b.now(()=>b.work.pageOpen(true));
    // The other window took the workout in, and wrote it down with its notes. It also renamed one, and was closed before that was sent.
    b.hub.setWork(w=>w.log.push(done1('far'))); await b.wait(); const mine = JSON.parse(b.disk.get('graphite.workout.v1')); assert.equal(mine.log.length,1);
    const notes = JSON.parse(b.disk.get('graphite.workout.v1.sync')), row = b.hub.store.since(0)['workouts/2026/days/'+day(1)].r.find(r=>r[0].endsWith('/far'));
    notes.m[row[0]] = [row[1],row[2],row[3],'x']; b.disk.set('graphite.workout.v1.sync',JSON.stringify(notes)); b.disk.set('graphite.workout.v1.sync.open','other');
    b.disk.set('graphite.workout.v1',JSON.stringify({...mine,log:[{...mine.log[0],name:'Renamed'},done1('far')]})); await b.other('graphite.workout.v1');
    b.now(()=>b.work.change(S=>{ S.run = {start:7,name:'Push Workout',i:0,ex:[{id:'e1',x:'Pullups',sets:[{r:8,done:true}]}]}; })); await b.wait();
    const all = when=>{ for (const w of [JSON.parse(b.disk.get('graphite.workout.v1')),b.hub.work()]) { assert.deepEqual(w.log.map(l=>l.id).sort(),['far','w1'],when); assert.equal(w.run?.start,7,when); assert.equal(w.log.find(l=>l.id==='w1').name,'Renamed',when); } };
    all('page open'); b.now(()=>b.work.pageOpen(false)); await b.wait(); all('page closed'); assert.equal(b.work.liveWorkout().log.length,2); await b.open(); all('opened again');
  } finally { b.close(); }
});

test('storage is full and another window saves: what did not fit but reached the server is not deleted, whenever that happens',async()=>{
  const b = await app();
  try {
    for (const gap of [150,158,164,170,175,180]) {
      const id = 'big'+gap; b.empty(); await b.open(); const before = b.disk.get('graphite.food.v1'); b.fill(20);
      b.now(()=>{ const f = b.app.currentFood(); assert.equal(b.app.setFood({...f,log:[...f.log,food1(id,{name:'x'.repeat(3000)})]}),false); }); await b.wait(gap);
      b.disk.set('graphite.food.v1',before); await b.other(); assert.ok(names(b.hub.food()).includes(id),id);
    }
  } finally { b.close(); }
});

test('storage has no room for all the notes: changes made without the server still win at the next start',async()=>{
  const many = Array.from({length:300},(_,i)=>food1('n'+i)), b = await app({log:many,home:home1});
  try {
    b.down = true; b.fill(400); b.now(()=>{ const f = b.app.currentFood(); assert.equal(b.app.setFood({...f,log:[...f.log,food1('new',{name:'x'.repeat(2000)})]}),true); }); await b.wait();
    assert.equal(JSON.parse(b.disk.get('graphite.food.v1.sync')).v,2);
    // Closed the moment after the change.
    b.now(()=>{ const f = b.app.currentFood(); assert.equal(b.app.setFood({...f,log:f.log.filter(e=>e.id!=='n7').map(e=>e.id==='n8'?{...e,Calories:555}:e),home:home2}),true); }); await b.wait(5);
    b.down = false; await b.open();
    for (const f of [b.saved(),b.hub.food()]) { assert.equal(f.log.length,300); assert.ok(!f.log.some(e=>e.id==='n7')); assert.equal(f.log.find(e=>e.id==='n8').Calories,555); assert.deepEqual(f.home,home2); }
  } finally { b.close(); }
});

test('a setting put back by one device does not win over a newer one on another',()=>{
  const book = home=>{ const m = new Map(), b = makeBook({metaKey:'x',storage:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)},immutable:true,...foodParts}); b.boot({...blankFood()},false); b.commit({...blankFood(),home}); return b; };
  const row = b=>[['set/home',b.records().get('set/home')]], old = book(home1), late = book(home2), late0 = late.records().get('set/home'); late0.t = old.records().get('set/home').t+1000;
  const gone = {g:1,t:late0.t+5000,n:0,v:null,h:''}; assert.deepEqual(old.merge([['set/home',gone]],{...blankFood(),home:home1}).state.home,home1);
  assert.deepEqual(late.merge(row(old),{...blankFood(),home:home2}).state.home,home2); assert.deepEqual(old.merge(row(late),{...blankFood(),home:home1}).state.home,home2);
});

test('an unreadable workout costs only itself, and the original is set aside',()=>{
  const key = 'graphite.workout.v1', good = {...blankWorkout(),log:[done1('w1'),done1('w3')],goals:{Pullups:20},notes:{Pullups:[{id:'n1',d:day(1),t:'Slow'}]}}, bad = {...done1('w2'),date:'2026-13-45'};
  const text = JSON.stringify({...good,log:[good.log[0],bad,good.log[1]],notes:{Pullups:[...good.notes.Pullups,{id:'n2',d:'?',t:''}]}});
  const read = (raw,spare)=>{ const disk = new Map([[key,raw],[key+'.sync','notes']]), used = ()=>[...disk].reduce((n,[k,v])=>n+k.length+v.length,0), limit = used()+spare;
    globalThis.localStorage = {getItem:k=>disk.get(k)??null,removeItem:k=>disk.delete(k),setItem(k,v) { if (used()+v.length+(disk.has(k)?-disk.get(k).length:k.length)>limit) throw Error('full'); disk.set(k,v); }};
    try { return {disk,S:readWorkout()}; } finally { delete globalThis.localStorage; } };
  for (const spare of [1e6,400,0]) { const {disk,S} = read(text,spare); assert.deepEqual(S,validWorkout(good),String(spare)); assert.equal(disk.has(key+'.sync'),false);
    if (spare===1e6) assert.equal(disk.get(key+'.damaged'),text); if (spare===400) assert.deepEqual(JSON.parse(disk.get(key+'.damaged')).log,[bad]); if (!spare) assert.equal(disk.get(key),text); }
  const cut = text.slice(0,-9), {disk,S} = read(cut,0); assert.deepEqual(S,blankWorkout()); assert.equal(disk.get(key+'.damaged') ?? disk.get(key),cut);
});

test('a running workout that changed on both sides keeps both changes', () => {
  const set = (w, r, done) => ({ t: 'N', w, r, ...(done && { done: true }) }), ex = (id, ...sets) => ({ id, x: id, sets });
  const was = { start: 1, name: 'Push', i: 0, ex: [ex('a', set(60, 8), set(60, 8), set(60, 8)), ex('b', set(20, 10))] }, put = (r, f) => { const c = structuredClone(r); f(c); return c; };
  const mine = put(was, r => { r.ex[0].sets[1].done = true; r.last = 5; r.rest = { until: 9, total: 9 }; }), theirs = put(was, r => { Object.assign(r.ex[0].sets[0], { w: 70, r: 10, done: true }); r.last = 7; });
  assert.deepEqual(mergeRun(was, mine, theirs), { start: 1, name: 'Push', last: 7, i: 0, rest: { until: 9, total: 9 }, ex: [ex('a', set(70, 10, true), set(60, 8, true), set(60, 8)), ex('b', set(20, 10))] });
  // Nothing changed on one side: the other side's version, whatever it did.
  assert.deepEqual(mergeRun(was, was, theirs), theirs); assert.deepEqual(mergeRun(was, mine, was), mine);
  // Unchecked on purpose here, untouched there.
  const checked = put(was, r => { r.ex[0].sets[0].done = true; }); assert.equal(mergeRun(checked, was, checked).ex[0].sets[0].done, undefined);
  // Added on both sides, taken away on one, and the exercise on screen stays the same one.
  const added = put(was, r => { r.ex[0].sets.push(set(50, 12, true)); r.ex.push(ex('c', set(1, 1))); r.i = 1; }), other = put(was, r => { r.ex[0].sets.push(set(40, 15, true)); r.ex.unshift(ex('d', set(2, 2))); });
  const both = mergeRun(was, added, other); assert.deepEqual(both.ex.map(e => e.id), ['d', 'a', 'b', 'c']); assert.equal(both.i, 2); assert.deepEqual(both.ex[1].sets.slice(3), [set(50, 12, true), set(40, 15, true)]);
  const fewer = put(was, r => { r.ex[0].sets.splice(2, 1); r.ex.splice(1, 1); }); assert.deepEqual(mergeRun(was, theirs, fewer).ex, [ex('a', set(70, 10, true), set(60, 8))]);
  const logged = put(was, r => { r.ex[1].sets[0].done = true; }); assert.deepEqual(mergeRun(was, logged, fewer).ex.map(e => e.id), ['a', 'b']);
});

test('what a restored backup brought back is not taken away by a deletion from before it', () => {
  let clock = 1000; const disk = new Map(), storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) };
  const food = { log: [], saved: [], goals: initialGoals, preferences: defaultPreferences }, egg = { id: 'a', name: 'Egg', Calories: 80, date: '2026-12-20', meal: 'Lunch' }, key = 'e/2026-12-20/a';
  const book = makeBook({ metaKey: 'f', storage, immutable: true, now: () => clock, ...foodParts }), gone = t => new Map([[key, { g: 1, t, n: 1, v: null, h: '' }]]);
  book.boot(food, false); clock = 2000; const back = { ...food, log: [egg] }; book.commit(back); book.restored();
  assert.equal(book.merge(gone(1500), back), null); const own = book.records().get(key); assert.equal(own.g, 2); assert.equal(own.v.name, 'Egg');
  // Deleted after that, it goes. And once everything is in the other copy too, all is as always.
  clock = 3000; assert.deepEqual(book.merge(new Map([[key, { g: 3, t: 2500, n: 1, v: null, h: '' }]]), back).state.log, []);
  const second = makeBook({ metaKey: 'g', storage, immutable: true, now: () => clock, ...foodParts }); second.boot(food, false); second.commit(back); second.restored(); second.settled(); assert.deepEqual(second.merge(gone(1500), back).state.log, []);
});
