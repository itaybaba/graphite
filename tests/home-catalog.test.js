import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {add, validHome} from '../src/home/layout.js';
import {byId, catalog, find, lifts, parts} from '../src/home/catalog.js';
import {defaultPreferences, initialGoals, meals, shift} from '../src/log.js';
import {microKeys} from '../src/nutrients.js';
import {makeFood, makeTraining} from '../src/home/figures.js';
import {library} from '../src/workout/library.js';
import {MUS, blankWorkout, validWorkout} from '../src/workout/store.js';

test('there are exactly 900 widgets, each with its own id and its own name',()=>{
  assert.equal(catalog.length,900); assert.equal(byId.size,900);
  assert.equal(new Set(catalog.map(w=>w.name.toLowerCase())).size,900);
  for (const w of catalog) { assert.ok(w.name.trim()===w.name && w.name && w.about,w.id); assert.ok(parts.includes(w.part),w.id); }
  for (const part of parts) assert.ok(catalog.some(w=>w.part===part),part);
});

test('every size a widget has fits the grid and survives saving',()=>{
  for (const w of catalog) {
    assert.ok(w.sizes.length,w.id); assert.equal(new Set(w.sizes.map(String)).size,w.sizes.length,w.id);
    for (const size of w.sizes) { const list = add([],w.id,size); assert.deepEqual(validHome(list),list,w.id+' '+size); }
  }
  const all = catalog.reduce((list,w)=>add(list,w.id,w.sizes[0]),[]);
  assert.equal(validHome(all).length,900);
});

test('every widget is about something the app has',()=>{
  const known = new Set(library().filter(e=>!e.old).map(e=>e.id)), keys = new Set([...Object.keys(initialGoals),...microKeys]);
  assert.equal(Object.keys(lifts).length,20);
  for (const [id] of Object.values(lifts)) assert.ok(known.has(id),id);
  for (const {id,of} of catalog) {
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
  for (const view of new Set(catalog.map(w=>w.view))) assert.ok(known(view),view);
  for (const [data,work] of states) {
    const food = makeFood(data,today,defaultPreferences.weekStart), train = work && makeTraining(work,exOf,today,defaultPreferences.weekStart);
    for (const widget of catalog) for (const size of widget.sizes) {
      const html = renderToStaticMarkup(createElement(Widget,{widget,size,food,train}));
      assert.ok(html,widget.id+' '+size+' is empty');
      assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object|null/,widget.id+' '+size);
    }
  }
});

test('searching finds what was asked for',()=>{
  const top = (text,n=1)=>find(text).slice(0,n).map(w=>w.name);
  for (const empty of ['','   ','!?','qqqq','protein qqqq']) assert.deepEqual(find(empty),[]);
  for (const w of catalog) assert.ok(find(w.name).includes(w),'“'+w.name+'” does not find itself');
  for (const [text,about] of [['protein','Protein'],['vitamin c','Vitamin C'],['chest','Chest'],['bench press','Bench Press'],['breakfast','Breakfast'],['iron','Iron']])
    for (const w of find(text).slice(0,5)) assert.equal(w.about,about,text+' → '+w.name);
  assert.deepEqual(top('protein left'),['Protein left']); assert.deepEqual(top('LEFT   protein'),['Protein left']);
  assert.ok(top('1rm squat',8).some(n=>n==='Back Squat max')); assert.ok(find('streak').length>5);
  assert.equal(new Set(find('week')).size,find('week').length);
});

test('searching forgives a plural, a missing space and one wrong letter',()=>{
  const about = text=>new Set(find(text).map(w=>w.about));
  for (const [text,name] of [['squats','Back Squat'],['protien','Protein'],['proteins','Protein'],['fats','Fat'],['curls','Barbell Curl'],['pullups','Weighted Pull-up'],['benchpress','Bench Press'],
    ['vitc','Vitamin C'],['potasium','Potassium'],['dumbell','Dumbbell Bench'],['calory','Calories'],['magnesuim','Magnesium']]) assert.equal(find(text)[0]?.about===name || about(text).has(name),true,text);
  for (const text of ['b 12','b-12','B12','vitamin b 12']) assert.deepEqual([...about(text)],['Vitamin B12'],text);
  for (const text of ['legs','leg','upper leg']) assert.ok(about(text).has('Quads') && about(text).has('Hamstrings'),text);
  for (const muscle of ['Lats','Traps','Lower Back']) assert.ok(about('back').has(muscle),muscle);
  assert.ok(about('lower leg').has('Calves'));
  for (const text of ['water','sleep','steps','caffeine','protein qqqq']) assert.deepEqual(find(text),[],text);
});

test('searching knows everyday words, and the d of vitamin d is not the d of days',()=>{
  const first = (text,n)=>[...new Set(find(text).slice(0,n).map(w=>w.about))];
  for (const [text,about] of [['vitamin d','Vitamin D'],['vit d','Vitamin D'],['vitamin b','Vitamin B1'],['zink','Zinc'],['salt','Sodium'],['running','Distance'],['km','Distance'],['rdl','Romanian Deadlift'],['ohp','Overhead Press'],['work outs','Workouts']]) assert.deepEqual(first(text,8),[about],text);
  for (const text of ['weekly','percentage','graph','vitamins and minerals']) assert.ok(find(text).length,text);
  assert.deepEqual(new Set(find('arms').map(w=>w.about)),new Set(['Triceps','Biceps','Forearms']));
  assert.equal(find('calories for breakfast')[0].name,'Breakfast calories'); assert.equal(find('my foods')[0].name,'My foods'); assert.deepEqual(find('milk'),[]);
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
