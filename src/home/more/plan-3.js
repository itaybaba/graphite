// Your plans next to each other, the plan next to what was done, notes, and the workout that is going on.
import {options} from '../options.js';
import {MUS, add, count, date, dateOf, dayName, daysBetween, exact, groupBy, kilos, mean, percent, shift, show, typed} from '../tools.js';
import {ems} from '../words.js';

const noPlan = {none:'No current plan'}, notRunning = {none:'No workout in progress'};
const working = sets=>sets.filter(set=>set.t!=='W');
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const word = (x,train)=>options.lift.word(x,train).trim();
const called = plan=>plan.name.trim() || 'Plan';
const more = n=>n>0?{when:'+'+n+' more'}:{};
const lines = size=>size[1]>2?8:4;
const daysOf = plan=>plan.days.filter(day=>!day.rest && day.ex.length);
// The other saved plan that was trained with last.
const planBefore = train=>{ const last = train.log.findLast(w=>w.plan && w.plan!==train.plan.id && train.S.plans.some(p=>p.id===w.plan)); return last && train.S.plans.find(p=>p.id===last.plan); };
const notCompared = {none:'No other saved plan used yet'};
// The sets for each main muscle. A set counts for every main muscle of its exercise.
function muscleSets(train,exercises,counts=()=>true) {
  const by = new Map();
  for (const {x,sets} of exercises) {
    const e = train.ex(x), n = working(sets).filter(counts).length;
    if (n && trains(e)) for (const muscle of e.p) by.set(muscle,(by.get(muscle)||0)+n);
  }
  return by;
}
const planSets = (train,plan)=>muscleSets(train,daysOf(plan).flatMap(day=>day.ex));
const weight = n=>n<1000?typed(n):show(n);
const signed = n=>(n>0?'+':n<0?'−':'')+show(Math.abs(n));
// Nov–Mar. A year is only written when the months alone would be read wrong.
function months(from,to,today) {
  const month = day=>dayName(day,{month:'short'}), short = day=>' ’'+day.slice(2,4), year = to.slice(0,4)===today.slice(0,4)?'':short(to);
  const apart = (to.slice(0,4)-from.slice(0,4))*12+(to.slice(5,7)-from.slice(5,7));
  return !apart?month(to)+year:apart<12?month(from)+'–'+month(to)+year:year?from.slice(0,4)+'–'+to.slice(0,4):month(from)+short(from)+'–'+month(to);
}
// A text in lines of a width in its own font size. What does not fit ends in dots.
function wrapped(text,wide,most) {
  const all = [];
  for (const part of text.split('\n').map(line=>line.trim()).filter(Boolean)) {
    let line = '';
    for (let one of part.split(/\s+/)) {
      if (line && ems(line+' '+one)<=wide) { line += ' '+one; continue; }
      if (line) all.push(line);
      while (ems(one)>wide) { let n = one.length; while (ems(one.slice(0,n))>wide) n--; all.push(one.slice(0,n)); one = one.slice(n); }
      line = one;
    }
    if (line) all.push(line);
  }
  if (all.length<=most) return all;
  let last = all[most-1];
  while (ems(last+'…')>wide) last = last.slice(0,-1).trim();
  return [...all.slice(0,most-1),last+'…'];
}
const target = set=>[set.w>0 && set.r>0?typed(set.w)+' kg × '+typed(set.r):set.w>0?typed(set.w)+' kg':set.r>0?count(set.r,'rep'):'',
  set.s>0?typed(set.s)+' sec':'', set.m>0?typed(set.m)+' min':'', set.km>0?typed(set.km)+' km':''].filter(Boolean).join(', ');

export default ['Plan',[
  ['Your plans compared',[
    {id:'plan-past', name:'Plans you have followed', kind:'table', train:true, words:'history old programs used months workouts earlier routines',
      get({train,size}) {
        const used = [...groupBy(train.log.filter(w=>w.plan),w=>w.plan)].map(([id,list])=>({plan:train.S.plans.find(p=>p.id===id),list,last:list.at(-1)}))
          .sort((a,b)=>a.last.date<b.last.date?1:a.last.date>b.last.date?-1:b.last.at-a.last.at);
        if (!used.length) return train.first?{none:'No workouts from a plan'}:null;
        return {head:['Plan','Workouts, months'], ...more(used.length-lines(size)), rows:used.map(({plan,list,last})=>[plan?cut(called(plan),16):'Deleted plan',show(list.length)+', '+months(list[0].date,last.date,train.today)])};
      }},
    {id:'plan-compare', name:'Your saved plans side by side', kind:'list', train:true, words:'programs routines training days sets week round',
      get({train,size}) {
        const {plans} = train.S, own = [...plans.filter(p=>p===train.plan),...plans.filter(p=>p!==train.plan)].filter(p=>daysOf(p).length);
        if (own.length<2) return plans.length?{none:own.length?'Only one plan with exercises':'No exercises in your plans'}:{none:'No plan yet'};
        const rounds = own.every(p=>p.type==='num'), wide = size[0]>2;
        return {when:rounds?'a round':'a week', rows:own.map(p=>{
          const days = daysOf(p), sets = count(add(days.flatMap(day=>day.ex),e=>working(e.sets).length),'set');
          return [cut(called(p),wide?20:60)+(p.type==='num' && !rounds?' (round)':''),(wide?count(days.length,'day')+', ':'')+sets];
        })};
      }},
    {id:'plan-changed', name:'Muscle sets against your last plan', kind:'table', train:true, words:'difference change more less planned previous program',
      get({train,size}) {
        if (!train.plan) return noPlan;
        const old = planBefore(train);
        if (!old) return notCompared;
        const [was,now] = [old,train.plan].map(p=>planSets(train,p));
        const rows = Object.keys(MUS).map(muscle=>({muscle,was:was.get(muscle)||0,now:now.get(muscle)||0})).filter(one=>one.was!==one.now)
          .sort((a,b)=>Math.abs(b.now-b.was)-Math.abs(a.now-a.was) || b.now-a.now), hidden = rows.length-lines(size);
        if (!rows.length) return {none:'Same sets for every muscle'};
        return {when:([old,train.plan].some(p=>p.type==='num')?'a week or round':'a week')+(hidden>0?', +'+hidden+' more':''), head:['Muscle','Last → now','Change'], rows:rows.map(one=>[MUS[one.muscle],show(one.was)+' → '+show(one.now),signed(one.now-one.was)])};
      }},
    {id:'plan-newold', name:'New and dropped exercises', kind:'table', train:true, words:'added removed changed last plan previous program swap',
      get({train,size}) {
        if (!train.plan) return noPlan;
        const old = planBefore(train);
        if (!old) return notCompared;
        const [was,now] = [old,train.plan].map(p=>new Set(daysOf(p).flatMap(day=>day.ex.map(e=>e.x)).filter(x=>!train.ex(x).gone)));
        const sides = [[...now].filter(x=>!was.has(x)),[...was].filter(x=>!now.has(x))], room = lines(size);
        if (!sides.some(list=>list.length)) return {none:'Same exercises as the last plan'};
        const [a,b] = sides.map(list=>{ const names = list.map(x=>cut(word(x,train),16)); return names.length>room?[...names.slice(0,room-1),'+'+(names.length-room+1)+' more']:names; });
        return {when:'since '+cut(called(old),18), head:['New: '+sides[0].length,'Dropped: '+sides[1].length], rows:Array.from({length:Math.max(a.length,b.length)},(_,i)=>[a[i] ?? '',b[i] ?? ''])};
      }},
    {id:'plan-before', name:'Weekly {total} before and on this plan', kind:'facts', asks:{measure:0}, train:true, words:'average change percent since new program started',
      get({train,of,size}) {
        if (!train.plan) return noPlan;
        const begun = train.log.find(w=>w.plan===train.plan.id)?.date;
        if (!begun) return {none:'No workouts from this plan yet'};
        const start = shift(begun,-((daysBetween(train.week,begun)%7+7)%7)), before = [], since = [];
        for (let i=8;i>0;i--) if (shift(start,6-7*i)>=train.first) before.push(shift(start,-7*i));
        for (let week=shift(start,7);week<train.week;week=shift(week,7)) since.push(week);
        if (!before.length) return {none:'No full week before this plan'};
        if (!since.length) return {none:'Needs a full week on this plan'};
        const known = [before,since].map(list=>list.map(week=>train.total(of.measure,week,shift(week,6))).filter(n=>n!=null)), [was,now] = known.map(mean);
        if (was==null && now==null) return {none:'No amounts logged'};
        if (was===0 && now===0) return {none:'None before or on this plan'};
        const unit = {volume:'kg',time:'min',cardio:'min',distance:'km',burned:'kcal'}[of.measure], text = n=>n==null?null:show(n<100?+n.toFixed(1):n), part = was && now!=null?(now/was-1)*100:null;
        const label = (i,word)=>size[1]>1?word[0].toUpperCase()+word.slice(1):known[i].length+' wk '+word;
        return {cells:[[text(was),unit,label(0,'before')],[text(now),unit,label(1,'since')],
          [part==null?null:!exact(part)?'0%':(part>0?'+':'−')+percent(Math.abs(part)),undefined,'Change']]};
      }}
  ]],
  ['Planned and done',[
    {id:'plan-open', name:'Done and still open today', kind:'checks', train:true, words:'checklist to do meals goals calories protein workout finished left',
      get({food,train}) {
        if (!food.log.length && !train.plan) return null;
        const {today} = food, eaten = food.itemsOn(today), planned = train.plan && train.plan.type!=='num'?daysOf(train.plan).filter(day=>day.day===dateOf(today).getDay()):[];
        const reached = key=>{ const value = food.amount(key,today); return value==null?eaten.length?null:false:value>=food.goal(key); };
        const items = [...['Breakfast','Lunch','Dinner'].map(meal=>[meal,eaten.some(item=>item.meal===meal)]),
          ...['Calories','Protein'].filter(key=>food.goal(key)>0).map(key=>[key+' goal',reached(key)]), ...(planned.length?[[planned.length>1?'Workouts':'Workout',planned.every(train.doneToday)]]:[])];
        return {value:items.filter(([,on])=>on).length, unit:'of '+items.length+' done', items};
      }},
    {id:'plan-cost', name:'Sets lost if you skip the next workout', kind:'rows', train:true, words:'skipping cost muscles share week missed',
      get({train}) {
        if (!train.plan) return noPlan;
        const next = train.nextPlanned();
        if (!next) return {none:'No planned workout'};
        const all = planSets(train,train.plan), rows = [...muscleSets(train,next.day.ex)].map(([muscle,n])=>({muscle,n,all:all.get(muscle)}))
          .sort((a,b)=>b.n/b.all-a.n/a.all || b.n-a.n).slice(0,7);
        if (!rows.length) return {none:'No strength sets in next workout'};
        return {full:1, note:'Next: '+cut(next.day.name.trim() || 'Workout',18), rows:rows.map(({muscle,n,all})=>({name:MUS[muscle],value:n/all,text:n+' of '+all+(train.plan.type==='num'?' a round':' a week')}))};
      }},
    {id:'plan-afterrest', name:'Planned days kept after rest or training', kind:'lanes', train:true, words:'skipped missed on schedule day before off consistency share',
      get({train}) {
        const {plan,today,log} = train;
        if (!plan) return noPlan;
        if (plan.type==='num') return {none:'Needs a weekly plan'};
        const first = log.find(w=>w.plan===plan.id)?.date, from = first>shift(today,-180)?first:shift(today,-180), on = groupBy(log.filter(w=>w.date>=shift(from,-1)),w=>w.date);
        const sides = [[0,0],[0,0]], days = daysOf(plan);
        if (first) for (let day=from;day<today;day=shift(day,1)) for (const own of days) {
          if (own.day!==dateOf(day).getDay()) continue;
          const side = sides[on.has(shift(day,-1))?1:0];
          side[1]++;
          if (on.get(day)?.some(w=>w.day===own.id)) side[0]++;
        }
        if (sides.some(([,all])=>all<5)) return {none:'Not enough planned days yet'};
        return {full:1, note:count(daysBetween(from,today),'day'), rows:sides.map(([kept,all],i)=>({name:i?'After training':'After a day off',value:kept/all,text:kept+' of '+all}))};
      }},
    {id:'plan-asweight', name:'Weights against the plan now, {days}', kind:'stack', asks:{days:[30,90,180]}, train:true, words:'lighter heavier than planned target load sets same',
      get({train,of,size}) {
        if (!train.plan) return noPlan;
        const plan = new Map(train.plan.days.map(day=>[day.id,groupBy(day.ex,e=>e.x)])), parts = [0,0,0];
        for (const {w,done} of train.between(shift(train.today,1-of.days),train.today)) {
          const own = plan.get(w.day);
          if (own) for (const [x,same] of groupBy(done,one=>one.x)) {
            const targets = working((own.get(x) || []).flatMap(e=>e.sets));
            same.flatMap(one=>one.sets).forEach((set,i)=>{
              const goal = targets[i];
              if (goal?.w>0 && set.w>0 && goal.t!=='D' && set.t!=='D') parts[1+Math.sign(exact(set.w-goal.w))]++;
            });
          }
        }
        const all = add(parts);
        return all?{...(size[1]>1?{note:count(all,'set')}:{}), parts:['Lighter','Same','Heavier'].map((key,i)=>({key,value:parts[i]}))}:{none:'No planned weights to compare'};
      }}
  ]],
  ['Changes and notes',[
    {id:'plan-note', name:'Plan note', kind:'list', train:true, words:'instructions text program description',
      get({train,size}) {
        if (!train.plan) return noPlan;
        const text = train.plan.note.trim();
        return text?{when:cut(called(train.plan),size[0]>2?20:14), rows:wrapped(text,size[0]>2?19.5:9.5,lines(size)).map(line=>[line])}:{none:'No note on this plan'};
      }},
    {id:'plan-sincenote', name:'Top weight before and after a note', kind:'list', train:true, words:'exercise notes heaviest since cue helped change',
      get({train,size}) {
        const {today,S} = train, newest = Object.entries(S.notes).flatMap(([x,notes])=>{ const days = notes.map(note=>note.d).filter(day=>day<=today).sort(); return days.length?[{x,day:days.at(-1)}]:[]; });
        if (!newest.length) return {none:'No exercise notes yet'};
        const rows = newest.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0).flatMap(({x,day})=>{
          const from = shift(day,-59), sides = [0,0];
          for (const {date:on,sets} of train.sessions(x)) if (on>=from) sides[on>day?1:0] = Math.max(sides[on>day?1:0],top(sets.map(set=>set.w||0)));
          return sides.some(Boolean)?[[cut(word(x,train),size[0]>2?16:60)+(size[0]>2?', '+date(day,today):''),sides.map(n=>n?weight(n):'—').join(' → ')]]:[];
        }).slice(0,5);
        return rows.length?{when:size[0]>2?'kg, 60 days before → since':'kg, before → since', rows}:{none:'No weights around your notes'};
      }}
  ]],
  ['Workout in progress',[
    {id:'plan-upnow', name:'Next set', kind:'text', train:true, words:'now current running exercise weight reps up next target',
      get({train}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const open = one=>one.sets.some(set=>!set.done), now = open(run.ex[run.i])?run.ex[run.i]:run.ex.find(open);
        if (!now) return {none:'All sets done'};
        const set = now.sets.find(one=>!one.done), warm = set.t==='W', same = now.sets.filter(one=>(one.t==='W')===warm), text = target(set);
        return {title:word(now.x,train), name:'Next: '+(warm?'warm-up ':'set ')+(same.indexOf(set)+1)+' of '+same.length+(text?', '+text:'')};
      }},
    {id:'plan-runlast', name:'Volume against last time', kind:'lanes', train:true, words:'this workout running now compare previous same day beat kg',
      get({train}) {
        const {run} = train.S;
        if (!run) return notRunning;
        if (!run.day) return {none:'Not from a plan day'};
        const last = train.facts().findLast(fact=>fact.w.day===run.day);
        if (!last) return {none:'First time you do this day'};
        if (!last.volume) return {none:'No weights last time'};
        const now = add(run.ex.flatMap(one=>working(one.sets)).filter(set=>set.done),set=>(set.w||0)*(set.r||0)), left = exact(last.volume-now);
        return {note:left>0?kilos(left)+' kg to go':left<0?kilos(-left)+' kg more':'the same', rows:[['Now',now],['Last time',last.volume]].map(([name,value])=>({name,value,text:kilos(value)+' kg'}))};
      }},
    {id:'plan-runrec', name:'Records in this workout', kind:'list', train:true, words:'personal best pr new heaviest most reps running now',
      get({train,size}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const rows = [], wide = size[0]>2;
        for (const [x,same] of groupBy(run.ex,one=>one.x)) {
          const e = train.ex(x), old = train.sessions(x).flatMap(s=>s.sets).filter(set=>set.r>0);
          // On a machine that helps, more weight is easier.
          if (!old.length || e.gone || !trains(e) || /assist/i.test(e.name)) continue;
          const now = working(same.flatMap(one=>one.sets)).filter(set=>set.done && set.r>0), heavy = top(now.map(set=>set.w||0)), was = top(old.map(set=>set.w||0));
          if (heavy>was) { rows.push([word(x,train),(wide?(was?weight(was):'—')+' → ':'')+weight(heavy)+' kg']); continue; }
          const best = now.map(set=>({w:set.w||0,r:set.r,was:top(old.filter(one=>(one.w||0)>=(set.w||0)).map(one=>one.r))})).filter(set=>set.r>set.was).sort((a,b)=>b.w-a.w || b.r-a.r)[0];
          if (!best) continue;
          if (wide) rows.push([best.w?cut(word(x,train),16)+', '+typed(best.w)+' kg':word(x,train),typed(best.was)+' → '+typed(best.r)+' reps']);
          else rows.push([word(x,train),best.w?typed(best.w)+' kg × '+typed(best.r):count(best.r,'rep')]);
        }
        return rows.length?{rows, when:wide?'old → new':'new best'}:{none:'No records yet in this workout'};
      }},
    {id:'plan-runbody', name:'Muscles still to come in this workout', kind:'body', train:true, words:'left remaining sets running now figure open',
      get({train}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const open = muscleSets(train,run.ex,set=>!set.done), most = top([...open.values()]);
        if (!open.size) return {none:run.ex.some(one=>one.sets.some(set=>!set.done))?'No strength sets left':'All sets done'};
        const sets = add(run.ex.filter(one=>trains(train.ex(one.x)) && train.ex(one.x).p.length),one=>working(one.sets).filter(set=>!set.done).length);
        return {note:count(open.size,'muscle')+', '+count(sets,'set'), lit:Object.fromEntries([...open].map(([muscle,n])=>[muscle,n>=most*.55?3:n>=most*.25?2:1]))};
      }}
  ]]
]];
