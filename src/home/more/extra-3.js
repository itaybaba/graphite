// Cardio next to other cardio: the same kcal, the muscles, outdoors or on a machine, with lifting or without, and since a note.
import {add, duration, groupBy, kilos, mean, MUS, shift, show} from '../tools.js';

const SPAN = 180;
// The cardio that people log a distance for, and the rest of it.
const FAR = ['Bicycling, Stationary','Running, Treadmill','Running, Outdoor','Walking, Treadmill','Walking, Outdoor','Bicycling','Rowing, Stationary','Elliptical Trainer','Stairmaster','Ski Erg','Fan Bike','Recumbent Bike',
  'Swimming, Freestyle','Swimming, Breaststroke','Swimming, Backstroke','Swimming, Butterfly'];
const ALL = [...FAR,'Rope Jumping','Jumping Jacks','Burpees','Shadow Boxing'];
const PAIRS = [['Running','Running, Outdoor','Running, Treadmill'],['Walking','Walking, Outdoor','Walking, Treadmill'],['Cycling','Bicycling','Bicycling, Stationary']];
const brief = {'Bicycling, Stationary':'Indoor cycling', 'Running, Treadmill':'Treadmill run', 'Running, Outdoor':'Outdoor run', 'Walking, Treadmill':'Treadmill walk', 'Walking, Outdoor':'Outdoor walk', 'Rowing, Stationary':'Rowing machine',
  'Elliptical Trainer':'Elliptical', 'Swimming, Freestyle':'Freestyle swim', 'Swimming, Breaststroke':'Breaststroke', 'Swimming, Backstroke':'Backstroke', 'Swimming, Butterfly':'Butterfly swim'};
const sports = 'running cycling biking rowing walking swimming';

// The sets of a deleted exercise stay in the log. Only cardio has minutes, km and kcal.
const isCardio = one=>one.e.rt==='c' || (!!one.e.gone && one.sets.some(set=>set.m || set.km || set.kc));
const isLifting = one=>one.trains && !isCardio(one);
const nameOf = (train,id)=>brief[id] || train.ex(id).name;
const from = (train,n)=>shift(train.today,1-n);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;
// A 0 was never entered: minutes, km and kcal start at 0 in the app.
const all = (sets,key)=>sets.every(set=>set[key]>0)?add(sets,set=>set[key]):null;
const noCardio = (train,text)=>({none:train.facts().some(fact=>fact.done.some(isCardio))?text:'No cardio logged yet'});

function swapped({train,of}) {
  const last = train.sessions(of.lift).at(-1), start = from(train,SPAN);
  if (!train.first) return null;
  if (!last) return {none:'Not logged yet'};
  const kcal = all(last.sets,'kc'), minutes = all(last.sets,'m');
  if (!kcal) return {none:last.sets.some(set=>set.kc>0)?'A set has no kcal':'No kcal logged'};
  const others = train.done().filter(one=>one.e.rt==='c' && one.id!==of.lift), rows = [];
  for (const {id,sessions} of others) {
    const sets = sessions.flatMap(s=>s.date<start?[]:s.sets.filter(set=>set.kc>0 && set.m>0));
    if (sets.length>2) rows.push({name:nameOf(train,id),m:kcal*add(sets,set=>set.m)/add(sets,set=>set.kc)});
  }
  if (!rows.length) return {none:others.length?'Too few others with kcal and min':'Only one cardio to go by'};
  return {name:'Last '+nameOf(train,of.lift).toLowerCase()+' in other cardio', when:show(kcal)+' kcal'+(minutes?', '+duration(minutes,true):''), rows:rows.sort((a,b)=>a.m-b.m).map(({name,m})=>[name,duration(m)])};
}
function muscles({train,of}) {
  const parts = {};
  let ran = 0;
  for (const {done} of train.between(from(train,of.days),train.today)) for (const one of done) if (isCardio(one)) {
    const m = add(one.sets,set=>set.m);
    if (!m) continue;
    ran += m;
    for (const muscle of one.e.p) parts[muscle] = (parts[muscle]||0)+m;
    for (const muscle of one.e.s) parts[muscle] = (parts[muscle]||0)+m/2;
  }
  if (!ran) return noCardio(train,'No cardio minutes in this time');
  const list = Object.entries(parts).sort((a,b)=>b[1]-a[1]), top = list[0]?.[1];
  if (!top) return {none:'Muscles of it are not known'};
  // Two are only named when no third one was used as much as the second.
  const two = list.length>1 && !(list[2]?.[1]===list[1][1]);
  return {name:'Muscles in cardio, not lifting, '+of.days+' days', lit:Object.fromEntries(list.map(([muscle,m])=>[muscle,Math.min(3,Math.ceil(m/top*3))])),
    note:two?list.slice(0,2).map(([muscle])=>MUS[muscle]).join(', '):list[1]?.[1]===top?'several the same':'mostly '+MUS[list[0][0]].toLowerCase()};
}
function bothWays({train}) {
  const start = from(train,SPAN);
  let best = null;
  for (const [name,...ids] of PAIRS) {
    const sides = ids.map(id=>train.sessions(id).flatMap(({date:day,sets})=>{ const km = all(sets,'km'), m = all(sets,'m'); return day>=start && km && m?[{km,m}]:[]; }));
    const [low,sum] = [Math.min(...sides.map(list=>list.length)),add(sides,list=>list.length)];
    if (low>1 && (!best || low>best.low || (low===best.low && sum>best.sum))) best = {name,sides,low,sum};
  }
  if (!best) return noCardio(train,PAIRS.some(([,...ids])=>ids.every(id=>train.sessions(id).length))?'Too few with km and min, 180 days':'Not done both ways yet');
  const row = (name,of)=>[name,...best.sides.map(list=>show(of(list)))];
  return {name:best.name+' outdoors and on the machine', head:['180 days','Outdoors','Machine'], rows:[row('Workouts',list=>list.length),row('Average km',list=>mean(list.map(w=>w.km))),
    row('Average min',list=>mean(list.map(w=>w.m))),row('km/h',list=>add(list,w=>w.km)/add(list,w=>w.m)*60)]};
}
function withCardio({train}) {
  if (!train.first) return null;
  // Without a lifting set it is not the same workout.
  const facts = train.between(from(train,SPAN),train.today).filter(fact=>fact.w.name.trim() && fact.done.some(isLifting));
  let best = null;
  for (const list of groupBy(facts,fact=>fact.w.name.trim().toLowerCase()).values()) {
    const sides = [true,false].map(ran=>list.filter(fact=>fact.done.some(isCardio)===ran)), low = Math.min(...sides.map(side=>side.length));
    if (low>1 && (!best || low>best.low || (low===best.low && list.length>best.n))) best = {name:list.at(-1).w.name.trim(),sides,low,n:list.length};
  }
  if (!best) return {none:'Nothing to compare yet'};
  // Without weights the volume is not known, and without a length the time is not.
  const average = (list,of)=>mean(list.map(of).filter(n=>n>0)), row = (name,of,write)=>[name,...best.sides.map(list=>{ const n = average(list,of); return n==null?null:write(n); })];
  const [a,b] = best.sides.map(list=>list.length);
  return {name:cut(best.name,16)+' with and without cardio', when:a+' and '+b+' times, 180 days', head:['Average','With','Without'], rows:[
    row('Lifting sets',fact=>add(fact.done,one=>isLifting(one)?one.n:0),n=>show(+n.toFixed(1))),
    row('Volume, kg',fact=>add(fact.done,one=>isLifting(one)?one.volume:0),kilos),
    row('Length',fact=>fact.time,n=>duration(n,true))]};
}

export default ['Cardio',[
  ['Minutes and effort',[
    {id:'move-swap', name:'Last {exercise} in other cardio', kind:'list', asks:{lift:ALL}, train:true, words:sports+' same kcal calories minutes instead equal swap', get:swapped},
    {id:'move-cardiobody', name:'Muscles your cardio uses, {days}', kind:'body', asks:{days:[30,7,90,180,365]}, train:true, words:sports+' body map minutes legs', get:muscles}
  ]],
  ['Pace and speed',[
    {id:'move-inout', name:'Outdoors and on the machine', kind:'table', train:true, words:'running walking cycling treadmill outside inside speed km/h compare', get:bothWays}
  ]],
  ['Next to lifting',[
    {id:'move-withcardio', name:'The same workout with and without cardio', kind:'table', train:true, words:'sets volume length compare lifting strength', get:withCardio}
  ]]
]];
