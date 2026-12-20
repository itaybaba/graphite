import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeBook, makeCloud, bucketOf, canon} from '../src/sync.js';
import {foodParts, workoutParts} from '../src/records.js';
import {defaultPreferences, initialGoals, portionOf, totals, undoChange, readData, validEntry} from '../src/log.js';
import {blankWorkout, runId, validWorkout} from '../src/workout/store.js';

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
