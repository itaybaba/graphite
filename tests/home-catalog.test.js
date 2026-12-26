import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {add, rename, validHome} from '../src/home/layout.js';
import {called, catalog, chooser, find, idNow, idOf, parts, types, widgetOf} from '../src/home/catalog.js';
import {lifts, options} from '../src/home/options.js';
import {defaultPreferences, initialGoals, meals, shift} from '../src/log.js';
import {microKeys} from '../src/nutrients.js';
import {makeFood, makeTraining} from '../src/home/figures.js';
import {library} from '../src/workout/library.js';
import {MUS, blankWorkout, validWorkout} from '../src/workout/store.js';

// What a widget starts with, and then every other value of each of its settings.
const settings = w=>{ const start = Object.fromEntries(w.asks.map(({kind,all})=>[kind,all[0]])); return [start,...w.asks.flatMap(({kind,all})=>all.slice(1).map(value=>({...start,[kind]:value})))]; };
const every = catalog.flatMap(w=>settings(w).map(of=>widgetOf(idOf(w.id,of))));
const nameOf = ({w,of})=>widgetOf(idOf(w.id,of)).name;

test('there are exactly 900 widgets, each with its own id and its own name',()=>{
  assert.equal(catalog.length,900); assert.equal(types.size,900);
  assert.equal(new Set(catalog.map(w=>w.name.toLowerCase())).size,900);
  for (const w of catalog) { assert.ok(w.name.trim()===w.name && w.name && w.about,w.id); assert.ok(parts.includes(w.part),w.id); assert.match(w.id,/^[a-z]+-[a-z0-9-]+$/); }
  for (const part of parts) assert.ok(catalog.some(w=>w.part===part),part);
});

test('no widget is another one with a different nutrient, muscle, exercise, meal, total or time',()=>{
  // Without the names of the things that can be chosen, and without a time, no two names are the same.
  const slots = {key:'nutrient',meal:'meal',muscle:'muscle',lift:'exercise',measure:'total'};
  const things = Object.entries(slots).flatMap(([kind,slot])=>options[kind].all.map(value=>[options[kind].word(value).toLowerCase(),slot])).sort((a,b)=>b[0].length-a[0].length);
  const seen = new Map();
  for (const w of catalog) {
    let bare = ' '+w.name.toLowerCase().replace(/[^a-z0-9{}]+/g,' ')+' ';
    for (const [thing,slot] of things) bare = bare.replaceAll(' '+thing.replace(/[^a-z0-9]+/g,' ')+' ',' {'+slot+'} ');
    bare = bare.replaceAll('nutrient1','nutrient').replace(/ \d+ (days|weeks|months) /g,' ').trim();
    if (!bare.includes('{')) continue;
    assert.ok(!seen.has(bare),w.id+' is '+seen.get(bare)+' with another setting'); seen.set(bare,w.id);
  }
});

test('a widget keeps what it was set to, and can be set to something else in place',()=>{
  assert.equal(new Set(every.map(w=>w.id)).size,every.length);
  for (const w of every) {
    assert.ok(w,'a setting got lost'); assert.equal(idOf(w.type,w.of),w.id); assert.ok(!/[{}]|undefined/.test(called(w)),w.id+' '+called(w));
    assert.ok(w.id.length<=80,w.id);
  }
  for (const w of catalog.filter(w=>w.asks.some(ask=>ask.kind==='lift' && ask.all===options.lift.all))) for (const {id} of library()) {
    const own = idOf(w.id,{lift:id,days:365}); assert.equal(widgetOf(own)?.of.lift,id,own); assert.deepEqual(validHome([{id:own,x:0,w:2,h:1}]).map(item=>item.id),[own]);
  }
  for (const id of ['n-left','n-left.Gold','n-left.Protein.7','n-average.Protein.8','x-none','','.']) assert.equal(widgetOf(id),null,id);
  const list = add(add([],'n-left.Protein',[2,1]),'n-left.Iron',[2,1]);
  assert.deepEqual(rename(list,'n-left.Protein','n-left.Zinc').map(({id,...at})=>[id,at]),[['n-left.Zinc',{x:list[0].x,w:2,h:1}],['n-left.Iron',{x:list[1].x,w:2,h:1}]]);
  assert.equal(rename(list,'n-left.Protein','n-left.Iron'),list);
  for (const part of parts) if (chooser[part]) assert.ok(options[chooser[part]],part);
});

test('a Home from 0.28 has the same widgets as before',()=>{
  // All 900 ids of 0.28, by the way they were put together there.
  const old = {n:[options.key.all,'left today ring week month average streak meals foods trend most hits weekday versus'],m:[meals,'calories protein list macros share usual week often last add'],t:[options.measure.all,'week days month weeks average versus best ever year'],
    u:[Object.keys(MUS),'sets since weeks share map volume top average'],l:[Object.keys(lifts),'max progress last record goal volume since reps']};
  let n = 0;
  for (const [letter,[things,kinds]] of Object.entries(old)) for (const thing of things) for (const kind of kinds.split(' ')) {
    const id = letter+'.'+thing+'.'+kind, now = widgetOf(idNow(id)); assert.ok(now,id+' → '+idNow(id)); n++;
    assert.ok(Object.values(now.of).includes(letter==='l'?lifts[thing][0]:thing),id);
  }
  for (const kind of 'day macros split split7 eaten recent saved add vitamins minerals lowest logged foodstreak entries burned meals plan next last map7 map30 due groups trained weekstreak since records strongest days running start notes date week'.split(' ')) { assert.ok(widgetOf(idNow('o.'+kind)),kind); n++; }
  assert.ok(n>800,n+'');
  assert.equal(idNow('o.split7'),'o-split.7'); assert.equal(idNow('n.Iron.ring'),'n-today.Iron.ring'); assert.equal(idNow('t.sets.ever'),'t-total.sets.ever'); assert.equal(idNow('n.Vitamin B12.left'),'n-left.Vitamin B12'); assert.equal(idNow('m.Lunch.protein'),'m-amount.Lunch.Protein');
  for (const w of every) assert.equal(idNow(w.id),w.id);
  assert.equal(idNow('z.new.one'),'z.new.one');
});

test('every size a widget has fits the grid and survives saving',()=>{
  for (const w of catalog) {
    assert.ok(w.sizes.length,w.id); assert.equal(new Set(w.sizes.map(String)).size,w.sizes.length,w.id);
    for (const size of w.sizes) { const list = add([],idOf(w.id),size); assert.deepEqual(validHome(list),list,w.id+' '+size); }
  }
  const all = catalog.reduce((list,w)=>add(list,idOf(w.id),w.sizes[0]),[]);
  assert.equal(validHome(all).length,900);
});

test('every widget is about something the app has',()=>{
  const known = new Set(library().filter(e=>!e.old).map(e=>e.id)), keys = new Set([...Object.keys(initialGoals),...microKeys]);
  assert.equal(Object.keys(lifts).length,20);
  for (const [id] of Object.values(lifts)) assert.ok(known.has(id),id);
  for (const {id,of} of every) {
    if (of.lift) assert.ok(known.has(of.lift),id);
    if (of.muscle) assert.ok(Object.hasOwn(MUS,of.muscle),id);
    if (of.meal) assert.ok(meals.includes(of.meal),id);
    if (of.key) assert.ok(keys.has(of.key),id);
  }
});

// widgets.jsx is JSX, so it is built here the way the app builds it.
const {outputFiles:[{text}]} = await build({stdin:{contents:`export * from './src/home/widgets.jsx'; export * as pieces from './src/home/pieces.jsx'; export {renderToStaticMarkup} from 'react-dom/server'; export {createElement} from 'react';`,
  resolveDir:fileURLToPath(new URL('..',import.meta.url)),loader:'js'},bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',logLevel:'silent'});
const made = {exports:{}};
new Function('module','exports','require',text)(made,made.exports,createRequire(import.meta.url));
const {Widget,known,pieces,createElement,renderToStaticMarkup} = made.exports;

test('every widget is drawn in all its sizes, with nothing logged and with a log',()=>{
  const today = '2026-12-22', exercises = new Map(library().map(e=>[e.id,e])), exOf = id=>exercises.get(id);
  const day = n=>shift(today,-n), bench = lifts.bench[0];
  const none = {log:[],saved:[],goals:initialGoals};
  const some = {...none,saved:[{id:'s',name:'Oats',Calories:300}],log:Array.from({length:40},(_,i)=>({id:'e'+i,name:'Food '+i%7,Calories:400+i,Protein:20,Iron:2,date:day(i%20),meal:meals[i%4]}))};
  const S = validWorkout({...blankWorkout(),plans:[{id:'p',name:'Plan',type:'week',days:[{id:'d',name:'Push',day:2,ex:[{id:'x',x:bench,sets:[{w:60,r:8}]}]}]}],cur:'p',notes:{[bench]:[{id:'n',d:day(1),t:'Slow'}]},
    log:[1,4,9].map(n=>({id:'l'+n,plan:'p',day:'d',date:day(n),at:Date.parse(day(n)+'T12:00'),name:'Push',dur:3000,ex:[{x:bench,sets:[{t:'N',w:60+n,r:8}]}]}))});
  const states = [[none,null],[none,blankWorkout()],[some,S]];
  for (const w of catalog) assert.ok(w.get || known(w.view),w.id);
  for (const [data,work] of states) {
    const food = makeFood(data,today,defaultPreferences.weekStart), train = work && makeTraining(work,exOf,today,defaultPreferences.weekStart);
    for (const widget of every) for (const size of widget.sizes) {
      const html = renderToStaticMarkup(createElement(Widget,{widget,size,food,train}));
      assert.ok(html,widget.id+' '+size+' is empty');
      assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object|null/,widget.id+' '+size);
    }
  }
});

test('searching finds what was asked for',()=>{
  const top = (text,n=1)=>find(text).slice(0,n).map(nameOf);
  for (const empty of ['','   ','!?','qqqq','protein qqqq']) assert.deepEqual(find(empty),[]);
  for (const w of catalog) assert.ok(find(widgetOf(idOf(w.id)).name).some(one=>one.w.id===w.id),'“'+w.name+'” does not find itself');
  // Something that can be chosen is found set to it.
  for (const [text,kind,value] of [['protein left','key','Protein'],['vitamin c today','key','Vitamin C'],['chest sets','muscle','chest'],['bench press max','lift',lifts.bench[0]],['breakfast macros','meal','Breakfast'],['iron streak','key','Iron']]) assert.equal(find(text)[0].of[kind],value,text);
  assert.equal(find('macro split 30 days')[0].of.days,30); assert.equal(find('average protein days')[0].of.days,7);
  assert.deepEqual(top('protein left'),['Protein left']); assert.deepEqual(top('LEFT   protein'),['Protein left']);
  assert.ok(top('1rm squat',8).some(n=>n==='Back Squat max')); assert.ok(find('streak').length>5);
  assert.equal(new Set(find('week').map(one=>one.w)).size,find('week').length);
});

const chosen = text=>new Set(find(text).flatMap(one=>Object.entries(one.of).filter(([kind])=>kind!=='days').map(([kind,value])=>options[kind].word(value))));
test('searching forgives a plural, a missing space and one wrong letter',()=>{
  for (const [text,name] of [['squats','Back Squat'],['protien','Protein'],['proteins','Protein'],['fats','Fat'],['curls','Barbell Curl'],['pullups','Weighted Pull-up'],['benchpress','Bench Press'],
    ['vitc','Vitamin C'],['potasium','Potassium'],['calory','Calories'],['magnesuim','Magnesium']]) assert.ok(chosen(text).has(name),text+' → '+[...chosen(text)]);
  for (const text of ['b 12','b-12','B12','vitamin b 12']) assert.ok(chosen(text).has('Vitamin B12'),text);
  for (const text of ['water','sleep','caffeine','protein qqqq']) assert.deepEqual(find(text),[],text);
});

test('searching knows everyday words, and the d of vitamin d is not the d of days',()=>{
  for (const [text,name] of [['vitamin d','Vitamin D'],['vit d','Vitamin D'],['zink','Zinc'],['salt','Sodium'],['rdl','Romanian Deadlift'],['ohp','Overhead Press']]) assert.ok(chosen(text).has(name),text+' → '+[...chosen(text)]);
  for (const text of ['weekly','percentage','graph','vitamins and minerals','km','running']) assert.ok(find(text).length,text);
  assert.equal(nameOf(find('calories for breakfast')[0]),'Breakfast calories'); assert.equal(nameOf(find('my foods')[0]),'My foods');
});

test('a number never reads as something it is not',()=>{
  const {show,typed,beside,percent,percents,duration,date} = pieces;
  assert.deepEqual([0,.004,.0001,.04,2.397,12.34,99.96,1234.5].map(show),['0','0.004','<0.001','0.04','2.4','12.3','100','1,235']);
  assert.deepEqual([102.5,61.25,1000,112.125].map(typed),['102.5','61.25','1,000','112.125']);
  assert.deepEqual([[2.397,2.4],[2.4,2.4],[899.7,900],[900.2,900],[17.95,18],[1200,2000],[120.45,120.4],[.001,90]].map(([a,b])=>beside(a,b)),['2.397','2.4','899.7','900.2','17.95','1,200','120.5','0.001']);
  assert.deepEqual([0,.2,.6,50,99.75,100,100.0000000001,100.2,117.4,1051].map(percent),['0%','<1%','1%','50%','99%','100%','100%','101%','117%','1,051%']);
  assert.deepEqual([[26.6,43.2,30.2],[1,1,1],[5,1995],[0,0,7],[.1,.1,99.8],[0,0]].map(percents),[['27%','43%','30%'],['34%','33%','33%'],['<1%','99%'],['0%','0%','100%'],['<1%','<1%','98%'],['0%','0%']]);
  let seed = 5; const rnd = ()=>(seed = seed*16807%2147483647)/2147483647;
  for (let i=0;i<500;i++) { const list = Array.from({length:2+i%6},()=>rnd()**4*900); assert.equal(percents(list).reduce((n,t)=>n+(t==='<1%'?1:parseInt(t)),0),100,list.join()); }
  assert.deepEqual([0,.3,45,59.7,60,125,951].map(m=>duration(m)),['0 min','<1 min','45 min','1 h','1 h','2 h 5 min','15 h 51 min']);
  assert.equal(duration(951,true),'15h 51m'); assert.equal(duration(60000),'1,000 h');
  assert.equal(date('2026-12-21','2026-12-22'),'Dec 21'); assert.equal(date('2025-12-21','2026-12-22'),'Dec 21, 2025');
});

test('a real 0, an unknown and an amount are three different drawings',()=>{
  const {Bars,Lanes,Line,List,Num} = pieces, html = (part,props)=>renderToStaticMarkup(createElement(part,props));
  assert.deepEqual([...html(Bars,{points:[{value:null},{value:0},{value:5,now:true},{value:0,now:true}]}).matchAll(/class="(bar[^"s]*)"/g)].map(m=>m[1]),['bar none','bar zero','bar now','bar zero now']);
  assert.equal([...html(Lanes,{rows:[{name:'a',value:null,text:'—'},{name:'b',value:0,text:'0'},{name:'c',value:3,text:'3'}]}).matchAll(/<i/g)].length,2);
  assert.doesNotMatch(html(Line,{points:[{value:null}]}),/mark|now/); assert.doesNotMatch(html(Line,{points:[{value:4},{value:null}]}),/now/);
  assert.match(html(List,{name:'x',size:[4,2],rows:Array.from({length:7},()=>({name:'y'}))}),/\+3 more/); assert.match(html(List,{name:'x',size:[4,2],total:60,rows:Array.from({length:20},()=>({name:'y'}))}),/\+56 more/);
  assert.doesNotMatch(html(List,{name:'x',size:[4,2],rows:Array.from({length:4},()=>({name:'y'}))}),/more/);
  assert.match(html(Num,{size:[1,1],value:'5',unit:'mg',name:'Zinc left'}),/mg/); assert.doesNotMatch(html(Num,{size:[1,1],value:null,unit:'mg',name:'Zinc left'}),/mg/);
});
