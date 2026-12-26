import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash, generateKeyPairSync, randomBytes, sign as signature} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isNewer, updating} from '../src/release.js';
import {makeUpdater, readNote} from '../src/updater.js';

const pair = generateKeyPairSync('rsa',{modulusLength:2048}), key = pair.publicKey.export({type:'spki',format:'der'}).toString('base64');
const signed = data => { const text = JSON.stringify(data); return JSON.stringify({data:text,sign:signature('sha256',Buffer.from(text),pair.privateKey).toString('base64')}); };
const page = (build,release) => `<meta name="graphite-build" content="${build}">${release?`<meta name="graphite-release" content="${release}">`:''}<p>é</p></html>`;
const sha = text => createHash('sha256').update(text).digest('hex');
const keep = (start={}) => { const m = new Map(Object.entries(start)); return {m, getItem:k=>m.get(k)??null, setItem:(k,v)=>{m.set(k,String(v));}, removeItem:k=>{m.delete(k);}}; };

// A phone with page `own`, and a GitHub that has `out`.
function world({own={build:'a',release:'0.3.4b'}, out=null, kept={}, shell, shellBuild, waiting=own.build, session=keep(), bridge={}}={}) {
  const w = {asked:[], restarts:0, time:1e6, waiting, out, session, store:keep(kept)};
  const s = w.store, commit = randomBytes(20).toString('hex');
  w.phone = {get:s.getItem, put:s.setItem, remove:s.removeItem, waiting:()=>JSON.stringify({page:w.waiting,app:''}), ...bridge};
  w.publish = (build,release,extra={}) => { const html = page(build,release); w.out = {html, at:randomBytes(20).toString('hex'), note:signed({release,version:'x'+release,news:[[release,['new']]],page:{build,needs:514770,html:sha(html),...extra}})}; };
  const fetch = async url => {
    w.asked.push(url.split('/').at(-1));
    if (w.offline) throw new TypeError('no answer');
    if (w.hold && url.endsWith('page.html')) { const html = w.out.html; await w.hold(); return {ok:true,text:async()=>html}; }
    const text = url.includes('info/refs') ? `003f${commit} refs/heads/main\n`+(w.out?`003f${w.out.at} refs/heads/updates\n`:'') : url.endsWith('update.json') ? w.out?.note : w.out?.html;
    return {ok:text!=null && !(w.drop && url.endsWith('page.html')), status:404, text:async()=>text};
  };
  w.make = (more={}) => makeUpdater({phone:w.phone, own, shell, shellBuild, store:s, session, fetch, key, now:()=>w.time, wait:async()=>{}, restart:()=>{w.restarts++;}, ...more});
  if (out) w.publish(...out);
  return w;
}

test('which release is newer',()=>{
  for (const [a,b] of [['0.3.4','0.3.3c'],['0.3.4b','0.3.4'],['0.3.4c','0.3.4b'],['0.3.10','0.3.9'],['0.4.0','0.3.12'],['1.0.0','0.9.9z']]) { assert.ok(isNewer(a,b),a); assert.ok(!isNewer(b,a),b); }
  for (const [a,b] of [['0.3.4b','0.3.4b'],['','0.3.4'],['0.3.4',''],['x','0.3.4'],[undefined,undefined]]) assert.ok(!isNewer(a,b));
});

test('only a note that was signed with the app\'s key is read',async()=>{
  assert.equal((await readNote(signed({release:'0.3.5'}),key)).release,'0.3.5');
  await assert.rejects(readNote(signed({release:'0.3.5'}).replace('0.3.5','0.3.6'),key),/signature/);
  await assert.rejects(readNote(signed({release:'0.3.5'})),/signature/);
});

test('it finds a newer version, fetches it and starts it',async()=>{
  const w = world({out:['b','0.3.5']}), u = w.make();
  await u.look();
  assert.deepEqual([u.get().found.build,u.get().found.version,u.get().look],['b','x0.3.5','']);
  await u.take(true);
  assert.deepEqual([w.store.getItem('graphite.held'),w.store.getItem('graphite.held.page'),w.restarts],['b',page('b','0.3.5'),1]);
  assert.deepEqual(JSON.parse(w.session.getItem('graphite.update.now')),{build:'b',version:'x0.3.5',read:true});
  // The new page: it knows that it came from an update, and has nothing more to do.
  const n = w.make({own:{build:'b',release:'0.3.5'},shell:'0.3.4b',shellBuild:'a'});
  assert.deepEqual([n.arrived,n.missed,n.notesRead,n.get().found],[true,false,true,null]);
  n.hold(false); n.started(); await n.look();
  assert.equal(w.store.getItem('graphite.held'),'b','the phone itself has only the older page: the copy stays');
  assert.deepEqual([n.get().look,w.session.getItem('graphite.update.now'),w.store.getItem('graphite.update.tried')],['none',null,null]);
  // Later the phone fetched it as well: the copy is not needed any more.
  const l = w.make({own:{build:'b',release:'0.3.5'}}); l.hold(false);
  assert.deepEqual([w.store.getItem('graphite.held'),w.store.getItem('graphite.held.page')],[null,null]);
});

test('it asks little: once a minute, and one small question when nothing changed',async()=>{
  const w = world({out:['a','0.3.4b']}), u = w.make();
  await u.look(); assert.deepEqual([w.asked.length,u.get().look],[2,'none']);
  await u.look(); assert.equal(w.asked.length,2);
  w.time += 60_000; await u.look(); assert.equal(w.asked.length,3);
  await u.look(true); assert.equal(w.asked.length,4,'asked for by hand it always looks');
  w.offline = true; await u.look(true); assert.equal(u.get().look,'offline');
  w.offline = false; w.publish('b','0.3.5'); w.time += 60_000; await u.look(); assert.equal(u.get().found.build,'b');
});

test('what it does not take: an older one, one for a newer app, one that did not start before',async()=>{
  for (const [out,kept,found] of [[['z','0.3.3c'],{},null],[['b','0.3.5',{needs:600000}],{},null],[['b','0.3.5'],{'graphite.bad':'b'},null],[['b','0.3.5'],{'graphite.bad':'z'},'b']]) {
    const u = world({out,kept}).make(); await u.look(); assert.equal(u.get().found?.build??null,found);
  }
  const w = world({out:['b','0.3.5',{needs:600000}],bridge:{code:()=>600001}}), u = w.make();
  await u.look(); assert.equal(u.get().found.build,'b','an app that says which one it is');
});

test('a page that is not the announced one, or a dropped line, changes nothing',async()=>{
  for (const spoil of [w=>{w.out.html+=' ';},w=>{w.drop=true;}]) {
    const w = world({out:['b','0.3.5']}), u = w.make(); spoil(w);
    await u.look(); await u.take();
    assert.deepEqual([u.get().step,w.restarts,w.store.getItem('graphite.held')],['failed',0,null]);
    u.putOff(); assert.equal(u.get().step,'');
    w.drop = false; w.publish('b','0.3.5'); w.time += 60_000; await u.look(); await u.take(); assert.equal(w.restarts,1);
  }
});

test('what the phone has already is not fetched again',async()=>{
  const w = world({out:['b','0.3.5']}), u = w.make();
  await u.look(); w.waiting = 'b'; u.tell('b'); await u.take();
  assert.deepEqual([w.asked.includes('page.html'),w.store.getItem('graphite.held'),w.restarts],[false,null,1]);
  // Told only by the phone, without GitHub.
  const p = world(), v = p.make(); v.tell('a'); assert.equal(v.get().found,null,'its own build is nothing new');
  p.waiting = 'c'; v.tell('c'); assert.equal(v.get().found.build,'c'); await v.take(); assert.equal(p.restarts,1);
});

test('by itself it tries a version twice at the most',async()=>{
  const w = world({out:['b','0.3.5']});
  for (const times of [1,2]) { const u = w.make({session:keep()}); await u.look(); assert.ok(u.itself()); await u.takeUnseen(()=>true); assert.equal(w.restarts,times); }
  const session = keep(), u = w.make({session}); await u.look(); assert.ok(!u.itself()); await u.takeUnseen(()=>true); assert.equal(w.restarts,2);
  await u.take(); assert.equal(w.restarts,3,'a tap still does it');
  const back = w.make({session}); assert.deepEqual([back.missed,back.arrived],[true,false]);
});

test('put away, it restarts only while it is still out of sight',async()=>{
  const w = world({out:['b','0.3.5']}), u = w.make(); await u.look();
  await u.takeUnseen(()=>false); assert.deepEqual([w.restarts,w.store.getItem('graphite.held')],[0,'b']);
  await u.takeUnseen(()=>true); assert.equal(w.restarts,1);
});

test('with automatic updates off this version stays until the person says so',async()=>{
  const w = world(), u = w.make(); u.hold(true,()=>page('a','0.3.4b'));
  assert.deepEqual([w.store.getItem('graphite.held'),w.store.getItem('graphite.auto')],['a','off']);
  // The phone fetched and started a newer one, which handed over to this one.
  w.waiting = 'b'; const v = w.make({shell:'0.3.5',shellBuild:'b'});
  assert.deepEqual(v.get().found,{build:'b',version:'0.35'});
  await v.take(); assert.deepEqual([w.restarts,w.store.getItem('graphite.held')],[1,null]);
});

test('a newer one that turns up during a fetch takes its place',async()=>{
  const w = world({out:['b','0.3.5']}), u = w.make(); await u.look();
  const slow = []; w.hold = () => new Promise(ok=>slow.push(ok));
  const first = u.takeUnseen(()=>true); await 0;
  w.publish('c','0.3.6'); w.time += 60_000; await u.look(); assert.equal(u.get().found.build,'c');
  const second = u.takeUnseen(()=>true); await 0;
  slow.reverse().forEach(ok=>ok()); await first; await second;
  assert.deepEqual([w.store.getItem('graphite.held'),w.store.getItem('graphite.held.page'),w.restarts],['c',page('c','0.3.6'),1]);
});

test('what the phone says',async()=>{
  // It fetched a page before this one could hear of it.
  assert.equal(world({waiting:'b'}).make().get().found.build,'b');
  // One that did not start here is not started again.
  const w = world({kept:{'graphite.bad':'b'}}), u = w.make(); u.tell('b'); assert.equal(u.get().found,null);
  // This page is newer than the one the phone has.
  const n = world({waiting:'s'}).make({shell:'0.3.3',shellBuild:'s'}); assert.equal(n.get().found,null); n.tell('t'); assert.equal(n.get().found,null);
});

test('the name and the list of what is new are added when GitHub answers',async()=>{
  const w = world({waiting:'b'}), u = w.make({shell:'0.3.5',shellBuild:'b'}); w.publish('b','0.3.5');
  assert.deepEqual(u.get().found,{build:'b',version:'0.35'});
  await u.look(); assert.deepEqual(u.get().found.news,[['0.3.5',['new']]]);
  const found = u.get().found; w.time += 60_000; await u.look(); assert.equal(u.get().found,found,'and then it stays the same one');
});

// ---------- the start of the page ----------
// Runs src/handover.js as a page would, and says which page comes up.
const script = readFileSync(new URL('../src/handover.js',import.meta.url),'utf8').replace('UPDATING(',()=>'('+updating+')(').replace('NEWER(',()=>'('+isNewer+')(');
function starts({build='s',release='0.3.4b',store={},now,app=''}) {
  const s = keep(store), written = []; let ready, fine = 0;
  const document = {querySelector:q=>({content:{build,release}[/graphite-(\w+)/.exec(q)[1]]}),write:t=>written.push(t),open(){},close(){},addEventListener:(_,f)=>{ready=f;}};
  const page = {document,sessionStorage:keep(now?{'graphite.update.now':JSON.stringify(now)}:{}),addEventListener(){},GraphiteNative:{get:s.getItem,put:s.setItem,remove:s.removeItem,waiting:()=>JSON.stringify({app}),started:()=>{fine++;}}};
  vm.runInNewContext(script,page); ready?.();
  return {up:/build" content="(\w+)"/.exec(written.at(-1)||'')?.[1]||build,first:written[0],s:s.m,fine};
}
const kept = (build,release,more={}) => ({'graphite.held':build,'graphite.held.page':page(build,release),...more});

test('at the start the newer of the two pages comes up',()=>{
  assert.equal(starts({}).up,'s');
  const next = starts({store:kept('h','0.3.5')}); assert.deepEqual([next.up,next.fine],['h',1],'and the phone hears that its own page is fine');
  const old = starts({store:kept('h','0.3.3c')}); assert.equal(old.up,'s'); assert.equal(old.s.size,0,'and an older copy goes');
  assert.equal(starts({store:kept('h','0.3.3c',{'graphite.auto':'off'})}).up,'h','updates are off: the copy stays');
  assert.equal(starts({store:kept('h','')}).up,'h','a copy from before 0.35: updates were off');
  assert.equal(starts({store:kept('s','0.3.4b')}).up,'s');
});

test('a kept page that is broken is given up',()=>{
  const store = kept('h','0.3.5'), seen = [];
  for (let i=0;i<4;i++) { const r = starts({store}); seen.push(r.up); for (const k of Object.keys(store)) delete store[k]; Object.assign(store,Object.fromEntries(r.s)); }
  assert.deepEqual(seen,['h','h','h','s']); assert.deepEqual(store,{'graphite.bad':'h'});
  assert.equal(starts({store:{...kept('h','0.3.5'),'graphite.held.page':'half of it'}}).up,'s');
  assert.equal(starts({store:{'graphite.held':'h'}}).up,'s');
});

test('a newer app that was installed starts its own page',()=>{
  const store = kept('h','0.3.5',{'graphite.held.app':'0.4','graphite.auto':'off'});
  assert.equal(starts({store,app:'0.4'}).up,'h','not installed yet'); assert.equal(starts({store,app:''}).up,'s');
});

test('while it changes over, the screen of the update is drawn first',()=>{
  assert.match(starts({store:kept('h','0.3.5'),now:{build:'h',version:'0.35'}}).first,/^<div class="updating" id="updating">.*Updating Graphite.*Version 0\.35.*Starting….*<plaintext hidden>$/);
  assert.equal(starts({store:kept('h','0.3.5')}).first,'<plaintext hidden>');
  assert.ok(!updating('<b>','').includes('<b>'));
});
