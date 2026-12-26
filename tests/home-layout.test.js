import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COLUMNS, add, move, nearest, reading, remove, resize, rows, settle, step, validHome} from '../src/home/layout.js';
import {catalog as widgets, idOf} from '../src/home/catalog.js';
const catalog = widgets.map(w=>({...w,id:idOf(w.id)}));

const random = seed => () => { seed = seed+0x6D2B79F5|0; let t = Math.imul(seed^seed>>>15,1|seed); t = t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const picture = list => settle(list).sort((p,q)=>p.id<q.id?-1:1);
// The same picture, saved in another order.
function mixed(list,rnd) {
  const from = settle(list), out = [];
  const under = (a,b)=>a.x<b.x+b.w && b.x<a.x+a.w && a.y<b.y; // b lies somewhere under a
  while (from.length) { const free = from.filter(b=>!from.some(a=>under(a,b))), [{y,...item}] = from.splice(from.indexOf(free[Math.floor(rnd()*free.length)]),1); out.push(item); }
  return out;
}
// Each square of the grid belongs to one widget at most, and every widget rests on the top or on another one.
function check(list,why) {
  const taken = new Map();
  for (const {id,x,y,w,h} of settle(list)) {
    assert.ok(x>=0 && w>=1 && h>=1 && x+w<=COLUMNS && y>=0,why+': outside the grid');
    let rests = y===0;
    for (let i=x;i<x+w;i++) {
      rests ||= taken.has(i+' '+(y-1));
      for (let j=y;j<y+h;j++) { assert.ok(!taken.has(i+' '+j),why+': '+id+' lies on '+taken.get(i+' '+j)); taken.set(i+' '+j,id); }
    }
    assert.ok(rests,why+': '+id+' floats');
  }
  assert.deepEqual(validHome(JSON.parse(JSON.stringify(list))),list,why+': would not survive saving');
  assert.deepEqual(reading(list),settle(list),why+': not saved in the order on the screen');
}

test('a broken list keeps every widget that is still good, in order',()=>{
  const good = [{id:'o.day',x:0,w:4,h:2},{id:'n.Vitamin B1.left',x:2,w:2,h:1}];
  for (const none of [undefined,null,'',0,'text',{},{0:good[0],length:1},true]) assert.deepEqual(validHome(none),[]);
  const broken = [null,undefined,5,'o.day',[],{},{id:'a'},{id:5,x:0,w:1,h:1},{id:'',x:0,w:1,h:1},{id:'<b>',x:0,w:1,h:1},{id:'x'.repeat(81),x:0,w:1,h:1},
    {id:'b',x:-1,w:1,h:1},{id:'b',x:4,w:1,h:1},{id:'b',x:3,w:2,h:1},{id:'b',x:0,w:5,h:1},{id:'b',x:0,w:0,h:1},{id:'b',x:0,w:1,h:0},{id:'b',x:0,w:1,h:7},
    {id:'b',x:.5,w:1,h:1},{id:'b',x:'0',w:1,h:1},{id:'b',x:0,w:NaN,h:1},{id:'b',x:0,w:1,h:Infinity},{id:'o.day',x:1,w:1,h:1}];
  assert.deepEqual(validHome([good[0],...broken,{...good[1],y:9,extra:true}]),good);
  assert.deepEqual(validHome(validHome(good)),good);
});

test('2,000 random changes in a row never overlap, lose or double a widget',()=>{
  for (let seed=1;seed<=4;seed++) {
    const rnd = random(seed), pick = l=>l[Math.floor(rnd()*l.length)], want = new Map();
    let list = [];
    for (let i=0;i<2000;i++) {
      const before = JSON.stringify(list), old = list, r = rnd(), item = list.length?pick(list):null, sizesOf = id=>catalog.find(w=>w.id===id).sizes;
      let what;
      if (!item || r<(list.length<40?.35:.1)) { const w = pick(catalog), size = pick(w.sizes); what = 'add '+w.id; list = add(list,w.id,size); if (!want.has(w.id)) want.set(w.id,size.join()); }
      else if (r<.6) { const x = rnd()*7-2, y = rnd()*(rows(list)+4)-2; what = `move ${item.id} ${x} ${y}`; list = move(list,item.id,x,y); assert.equal(list.find(o=>o.id===item.id).x,Math.max(0,Math.min(COLUMNS-item.w,Math.round(x))),what); }
      else if (r<.75) { const size = pick(sizesOf(item.id)); what = `resize ${item.id} ${size}`; list = resize(list,item.id,size); want.set(item.id,size.join()); assert.deepEqual(list.map(o=>o.id).sort(),old.map(o=>o.id).sort(),what); }
      else if (r<.85) { what = 'remove '+item.id; list = remove(list,item.id); want.delete(item.id); assert.deepEqual(picture(list),picture(old.filter(o=>o.id!==item.id)),what); }
      else { const by = pick([-1,1]); what = `step ${item.id} ${by}`; list = step(list,item.id,by); }
      what = `seed ${seed}, change ${i}, ${what}`;
      check(list,what);
      assert.equal(JSON.stringify(old),before,what+': changed the old list in place');
      assert.deepEqual(new Map(list.map(o=>[o.id,[o.w,o.h].join()])),want,what);
      assert.equal(list.length,want.size,what);
      assert.ok(rows(list)<=list.reduce((n,o)=>n+o.h,0),what);
    }
  }
});

test('changes to a widget that is not there, or past the ends, change nothing',()=>{
  const list = [{id:'a',x:0,w:2,h:1},{id:'b',x:2,w:2,h:1}];
  for (const same of [add(list,'a',[1,1]),remove(list,'z'),resize(list,'z',[1,1]),move(list,'z',0,0),step(list,'z',1),step(list,'a',-1),step(list,'b',1)]) assert.deepEqual(same,list);
  assert.deepEqual(settle([]),[]); assert.equal(rows([]),0);
});

test('a new widget takes the highest free place, and a moved one lands where it is held',()=>{
  let list = [];
  for (const [id,size] of [['a',[2,2]],['b',[1,1]],['c',[1,1]],['d',[2,1]],['e',[4,1]]]) list = add(list,id,size);
  assert.deepEqual(settle(list).map(({id,x,y})=>[id,x,y]),[['a',0,0],['b',2,0],['c',3,0],['d',2,1],['e',0,2]]);
  const at = (l,id)=>{ const {x,y} = settle(l).find(o=>o.id===id); return [x,y]; };
  assert.deepEqual(at(move(list,'e',0,0),'e'),[0,0]);
  assert.deepEqual(at(move(list,'a',2,1),'a'),[2,1]);
  // Held exactly where it already is: nothing moves.
  for (const o of settle(list)) assert.deepEqual(settle(move(list,o.id,o.x,o.y)).sort((p,q)=>p.id<q.id?-1:1),settle(list).sort((p,q)=>p.id<q.id?-1:1));
});

test('growing a widget at the right edge keeps it on the screen, and the corner picks the closest size',()=>{
  assert.deepEqual(resize([{id:'a',x:3,w:1,h:1}],'a',[4,2]),[{id:'a',x:0,w:4,h:2}]);
  const sizes = [[2,2],[4,2],[4,3]];
  assert.deepEqual(nearest(sizes,2.2,1.8),[2,2]); assert.deepEqual(nearest(sizes,3.6,2.1),[4,2]); assert.deepEqual(nearest(sizes,9,9),[4,3]); assert.deepEqual(nearest(sizes,-3,-3),[2,2]);
  // Between two sizes the last one stays until the other is clearly closer.
  assert.deepEqual(nearest(sizes,3.04,2,[2,2]),[2,2]); assert.deepEqual(nearest(sizes,2.96,2,[4,2]),[4,2]); assert.deepEqual(nearest(sizes,3.2,2,[2,2]),[4,2]);
});

test('what is saved never matters, only what is on the screen',()=>{
  const rnd = random(9), pick = l=>l[Math.floor(rnd()*l.length)];
  let list = [];
  for (let i=0;i<3000;i++) {
    const other = mixed(list,rnd), item = list.length?pick(list):null, r = rnd(), why = 'change '+i;
    assert.deepEqual(picture(other),picture(list),why);
    let f;
    if (!item || r<(list.length<16?.35:.05)) { const w = pick(catalog); f = l=>add(l,w.id,pick([w.sizes[0]])); }
    else if (r<.55) { const x = rnd()*5-1, y = rnd()*(rows(list)+2)-1; f = l=>move(l,item.id,x,y); }
    else if (r<.75) { const size = pick(catalog.find(w=>w.id===item.id).sizes); f = l=>resize(l,item.id,size); }
    else if (r<.85) f = l=>remove(l,item.id);
    else { const by = pick([-1,1]); f = l=>step(l,item.id,by); }
    assert.deepEqual(picture(f(other)),picture(f(list)),why);
    if (item) { const {x,y} = settle(list).find(o=>o.id===item.id), slack = rnd()*.9-.45; assert.equal(move(other,item.id,x+slack,y+slack),other,why+': held where it is, the list stays the same one'); }
    list = f(list);
  }
});

test('a wide widget goes below or above a whole row of small ones, without holes',()=>{
  const wide = {id:'wide',x:0,w:4,h:2}, at = (list,id='wide')=>settle(list).find(o=>o.id===id).y;
  for (const [n,w,h] of [[2,2,1],[2,2,2],[4,1,1]]) {
    const small = Array.from({length:n},(_,i)=>({id:'s'+i,x:i*w,w,h})), top = [wide,...small], low = [...small,wide];
    for (const next of [move(top,'wide',0,h),move(top,'wide',0,h+1.5),move(top,'wide',0,40),step(top,'wide',1)]) assert.deepEqual(next,low);
    for (const next of [move(low,'wide',0,0),move(low,'wide',0,-3),step(low,'wide',-1)]) assert.deepEqual(next,top);
    // One that was left with holes before is put right by the next drag down.
    const holes = [small[0],wide,...small.slice(1)]; assert.equal(at(holes),h); assert.deepEqual(move(holes,'wide',0,h+2),low);
  }
});

test('a widget that grows stays as high as it can, whatever was moved before',()=>{
  const four = ['a','b','c','d'].map((id,i)=>({id,x:i%2*2,w:2,h:2})), y = (list,id)=>settle(list).find(o=>o.id===id).y;
  assert.equal(y(resize([four[1],four[3],four[0],four[2]],'a',[4,2]),'a'),0);
  // Taken away and another one added in its place.
  const again = add(remove(four.slice(0,2),'a'),'e',[2,2]);
  assert.deepEqual(again.map(o=>o.id),['e','b']); assert.equal(y(resize(again,'e',[4,2]),'e'),0);
});

test('a small pull that does not get a widget to another place moves nothing',()=>{
  // Letting go of the middle one after a little pull up once made the ring jump over it.
  const list = [{id:'kcal',x:0,w:2,h:2},{id:'day',x:0,w:4,h:2},{id:'ring',x:2,w:2,h:2},{id:'eaten',x:0,w:4,h:3}];
  for (const by of [-1,-.9,-.5,.5,.9]) assert.equal(move(list,'day',0,2+by),list,'by '+by);
  assert.deepEqual(move(list,'day',0,.75).map(o=>o.id),['day','kcal','ring','eaten']);
  assert.deepEqual(move(list,'day',0,3).map(o=>o.id),['kcal','ring','day','eaten']);
  const rnd = random(5);
  for (let i=0;i<300;i++) {
    let some = [];
    for (let k=0;k<9;k++) { const w = catalog[Math.floor(rnd()*catalog.length)]; some = add(some,w.id,w.sizes[Math.floor(rnd()*w.sizes.length)]); }
    for (const o of settle(some)) for (const by of [-3,-2,-1.5,-1,-.75,-.5,.5,.75,.95]) {
      const next = move(some,o.id,o.x,o.y+by);
      if (settle(next).find(p=>p.id===o.id).y===o.y) assert.equal(next,some,`layout ${i}, ${o.id} by ${by}`);
    }
  }
});

test('a widget held over one of the same size changes places with it',()=>{
  const four = ['a','b','c','d'].map((id,i)=>({id,x:i%2*2,w:2,h:2})), at = list=>settle(list).map(o=>[o.id,o.x,o.y].join(' '));
  assert.deepEqual(at(move(four,'a',2,0)),['b 0 0','a 2 0','c 0 2','d 2 2']);
  assert.deepEqual(at(move(four,'a',2,2)),['d 0 0','b 2 0','c 0 2','a 2 2']);
  const small = ['a','b','c','d'].map((id,x)=>({id,x,w:1,h:1}));
  assert.deepEqual(at(move(small,'a',2,0)),['c 0 0','b 1 0','a 2 0','d 3 0']);
});
