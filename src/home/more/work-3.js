// Your latest workouts: what was in them, and how they compare with the ones before.
import {add, count, date, duration, exact, groupBy, mean, median, oneRepMax, percent, percents, shift, show, typed} from '../tools.js';

const month = {days:[30,7,14,60,90,180,365]}, season = {days:[90,30,60,180,365]};
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
// Names for bars: cut short, and with a number where two would read the same.
const barNames = ()=>{
  const used = new Set();
  return text=>{
    let name = cut(text,18);
    for (let i=2;used.has(name);i++) name = cut(text,16)+' '+i;
    used.add(name);
    return name;
  };
};
const nameOf = fact=>fact.w.name.trim() || 'Workout';
const same = fact=>nameOf(fact).toLowerCase();
const dayOf = (train,fact)=>date(fact.date,train.today);
const within = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Without any workout the tile says so by itself.
const noneIn = train=>train.first?{none:'No workouts in this time'}:null;
// The latest workout, and the one before it with the same name.
const lastTwo = train=>{ const all = train.facts(), last = all.at(-1); return {last, before:last && all.slice(0,-1).findLast(fact=>same(fact)===same(last))}; };
const idsOf = fact=>new Set(fact.done.map(one=>one.x));
const musclesOf = fact=>new Set(fact.done.filter(one=>one.trains).flatMap(one=>one.e.p));

// Null where nothing was entered. Rounded first, so that a change is exactly the difference of the two numbers beside it.
const some = n=>n>0?n:null;
const tenth = n=>n==null?null:+n.toFixed(1), whole = n=>n==null?null:Math.round(n);
const minutes = fact=>some(fact.time), volume = fact=>some(exact(fact.volume));
const heavy = n=>n==null?null:n<1000?tenth(n):whole(n);
const signed = (n,text)=>(n>0?'+':n<0?'−':'')+text(Math.abs(n));
const compare = (name,a,b,text=show)=>[name,a==null?null:text(a),b==null?null:text(b),a==null || b==null?null:signed(exact(b-a),text)];
const long = n=>n?duration(n,true):'0 min';

const amounts = [['km',n=>show(n)+' km'],['r',n=>count(n,'rep')],['s',n=>show(n)+' s'],['m',n=>show(n)+' min']];
// The best set of an exercise in one workout, and what it is judged by.
const bestSet = sets=>{
  const max = Math.max(...sets.map(oneRepMax));
  if (max>0) { const set = sets.find(set=>oneRepMax(set)===max); return {by:'max',value:max,text:typed(set.w)+' kg × '+typed(set.r)}; }
  for (const [by,text] of amounts) { const value = Math.max(...sets.map(set=>set[by]||0)); if (value>0) return {by,value,text:text(value)}; }
  return null;
};
// Up, down or equal. Nothing when the two were not measured in the same way.
const step = (now,was)=>now.by!==was?.by?null:Math.abs(now.value-was.value)<.01?0:now.value>was.value?1:-1;
const arrows = {'1':' ↑','0':' =','-1':' ↓'}, steps = {'1':'Up','0':'Same','-1':'Down'};
const place = n=>n+(n%100>10 && n%100<14?'th':['th','st','nd','rd'][n%10] || 'th');

export default ['Training',[
  ['The last workout',[
    {id:'work-recent', name:'Recent workouts', kind:'list', train:true, words:'last latest sessions history log length',
      get({train,size}) {
        const rows = train.facts().slice(size[1]>2?-8:-4).reverse()
          .map(fact=>size[0]>2?[dayOf(train,fact)+' · '+nameOf(fact),minutes(fact) && duration(fact.time) || '—']:[nameOf(fact),dayOf(train,fact)]);
        return rows.length?{rows}:null;
      }},
    {id:'work-vssame', name:'Last workout vs the time before', kind:'table', train:true, words:'compare previous same session change sets reps volume length',
      get({train}) {
        const {last,before} = lastTwo(train);
        if (!last) return null;
        if (!before) return {none:'First time for this workout'};
        const days = [before,last].map(fact=>dayOf(train,fact)), line = (name,of,text)=>compare(name,of(before),of(last),text);
        const rows = [line('Length',fact=>whole(minutes(fact)),long),line('Sets',fact=>fact.sets),line('Reps',fact=>some(fact.reps)),line('Kg lifted',fact=>heavy(volume(fact)))];
        return {head:['',...(days[0]===days[1]?['Before','Last']:days),'Change'],rows:rows.filter(row=>row[1]!=null || row[2]!=null),when:cut(nameOf(last),24)};
      }},
    {id:'work-rank', name:'How big was the last workout', kind:'facts', train:true, words:'rank place biggest longest size volume sets length',
      get({train}) {
        const list = train.facts().slice(-30), last = list.at(-1);
        if (!last) return null;
        if (list.length<5) return {none:'Needs 5 workouts'};
        const cells = [['Volume',volume],['Sets',fact=>fact.sets],['Length',minutes]].map(([label,of])=>{
          const mine = of(last), known = list.map(of).filter(n=>n!=null);
          return mine==null?[null,undefined,label]:[place(known.filter(n=>n>mine).length+1),'of '+known.length,label];
        });
        return {cells,note:'1st = biggest'};
      }},
    {id:'work-liftbylift', name:'Last workout, exercise by exercise', kind:'list', train:true, words:'best sets up down compare previous progress lifts',
      get({train,size}) {
        const {last} = lastTwo(train);
        if (!last) return null;
        const rows = [...idsOf(last)].map(id=>{
          const [was,now] = train.sessions(id).slice(-2), name = train.ex(id).name;
          if (!now) return [name,'New'];
          const best = bestSet(now.sets), way = best && step(best,bestSet(was.sets));
          return [name,size[0]>2?best?best.text+(arrows[way] || ''):'—':steps[way] || '—'];
        });
        return rows.length?{rows,when:size[0]>2?'best set vs time before':'best set'}:{none:'No sets in the last workout'};
      }},
    {id:'work-swapped', name:'Exercises changed in the last workout', kind:'list', train:true, words:'added left out swapped different new missing same',
      get({train}) {
        const {last,before} = lastTwo(train);
        if (!last) return null;
        if (!before) return {none:'First time for this workout'};
        const [now,was] = [last,before].map(idsOf), only = (a,b,text)=>[...a].filter(id=>!b.has(id)).map(id=>[train.ex(id).name,text]);
        const rows = [...only(now,was,'Added'),...only(was,now,'Left out')];
        return rows.length?{rows,when:'vs '+dayOf(train,before)}:{none:'Same exercises as last time'};
      }},
    {id:'work-lastbody', name:'Last workout on the body', kind:'body', train:true, words:'muscles worked trained figure map',
      get({train,size}) {
        const {last} = lastTwo(train);
        if (!last) return null;
        const sets = {}, lit = {};
        for (const {e,n,trains} of last.done) if (trains) { e.s.forEach(muscle=>{ lit[muscle] = 1; }); e.p.forEach(muscle=>{ sets[muscle] = (sets[muscle]||0)+n; }); }
        const most = Math.max(0,...Object.values(sets));
        for (const muscle in sets) lit[muscle] = sets[muscle]>most/2?3:2;
        const day = dayOf(train,last), note = cut(nameOf(last),12)+', '+day;
        return Object.keys(lit).length?{lit,note:size[0]>2 || note.length<18?note:day}:{none:'No muscles in the last workout'};
      }},
    {id:'work-lastvolume', name:'Volume by exercise, last workout', kind:'rows', train:true, words:'share made up biggest part percentage sets',
      get({train}) {
        const {last} = lastTwo(train);
        if (!last) return null;
        const key = last.volume>0?'volume':'n', all = add(last.done,one=>one[key]);
        if (!all) return {none:'No sets in the last workout'};
        const by = [...groupBy(last.done,one=>one.x)].map(([id,list])=>({name:train.ex(id).name,value:add(list,one=>one[key])})).filter(one=>one.value>0).sort((a,b)=>b.value-a.value);
        const shown = by.length>7?[...by.slice(0,6),{name:'Other',value:add(by.slice(6),one=>one.value)}]:by, named = barNames(), parts = percents(shown.map(one=>one.value));
        const rows = shown.map(({name,value},i)=>({name:named(name),value,text:parts[i]}));
        return key==='volume'?{rows,full:all,note:'of '+show(heavy(all))+' kg'}:{name:'Sets by exercise, last workout',rows,full:all,note:'of '+count(all,'set')+', no volume'};
      }},
    {id:'work-whylength', name:'Why the last workout took longer', kind:'facts', train:true, words:'length duration slower faster shorter less time minutes sets pace usual',
      get({train}) {
        const cardio = w=>w.ex.some(({x,sets})=>train.ex(x).rt==='c' || sets.some(set=>set.m || set.km || set.kc));
        // Warm-ups take time too, so here they count.
        const list = train.facts().filter(({w})=>w.dur>0 && w.ex.length && !cardio(w)).map(fact=>({fact,minutes:fact.time,sets:add(fact.w.ex,one=>one.sets.length)}));
        const last = list.at(-1), before = last?list.slice(0,-1).filter(one=>same(one.fact)===same(last.fact)).slice(-5):[];
        if (before.length<3) return train.first?{none:'Needs 4 without cardio, same name'}:null;
        const pace = add(before,one=>one.minutes)/add(before,one=>one.sets), usual = add(before,one=>one.sets)/before.length;
        const all = Math.round(exact(last.minutes-usual*pace)), sets = Math.round(exact((last.sets-usual)*pace)), rest = all-sets, more = exact(last.sets-usual);
        const cell = (n,label)=>[signed(n,show),'min',label];
        const which = last.fact.w===train.last()?'last':dayOf(train,last.fact);
        return {name:all?'Why the '+which+' workout took '+(all>0?'longer':'less time'):'The '+which+' workout took the usual time',
          cells:[cell(all,'vs usual'),cell(sets,more>0?'More sets':more<0?'Fewer sets':'Same sets'),cell(rest,rest>0?'Slower sets':rest<0?'Faster sets':'Same pace')],note:cut(nameOf(last.fact),12)};
      }}
  ]],
  ['One workout and the next',[
    {id:'work-exercises', name:'Exercises in each workout', kind:'pins', train:true, words:'number how many different average last 15',
      get({train}) {
        const list = train.facts().slice(-15), points = list.map((fact,i)=>({value:idsOf(fact).size,now:i===list.length-1}));
        if (!points.some(p=>p.value)) return train.first?{none:'No sets in these workouts'}:null;
        return {value:tenth(mean(points.map(p=>p.value))),unit:'average',when:list.length<15?count(list.length,'workout'):'last 15',points};
      }},
    {id:'work-openers', name:'How workouts begin and end, {days}', kind:'list', train:true, asks:season, words:'first last exercise opener finisher order start most often',
      get({train,of,size}) {
        const list = within(train,of.days), longer = list.filter(fact=>idsOf(fact).size>1);
        if (!list.length) return noneIn(train);
        if (!longer.length) return {none:'No workouts with 2 exercises'};
        const most = (at,word)=>[...groupBy(longer,fact=>fact.done.at(at).x)].sort((a,b)=>b[1].length-a[1].length).slice(0,size[1]>2?3:2).map(([id,found])=>[word+': '+train.ex(id).name,found.length+'×']);
        const rows = [...most(0,'First'),...most(-1,'Last')];
        return {rows,total:rows.length,when:'in '+count(longer.length,'workout')};
      }},
    {id:'work-muscles', name:'Muscles per workout, {days}', kind:'stack', train:true, asks:month, words:'split whole full body how many main different',
      get({train,of,size}) {
        const list = within(train,of.days), n = list.map(fact=>musclesOf(fact).size).filter(n=>n);
        if (!list.length) return noneIn(train);
        if (!n.length) return {none:'No muscles trained in this time'};
        return {parts:[['1-2',1,2],['3-4',3,4],['5-6',5,6],['7+',7,Infinity]].map(([key,a,b])=>({key,value:n.filter(n=>n>=a && n<=b).length})),...(size[1]>1?{note:count(n.length,'workout')}:{})};
      }},
    {id:'work-repeated', name:'New and repeated workouts, {days}', kind:'stack', train:true, asks:month, words:'variety mix routine changed identical',
      get({train,of,size}) {
        const start = shift(train.today,1-of.days), seen = new Map(), n = [0,0,0];
        for (const fact of train.facts()) {
          const ids = [...idsOf(fact)].sort(), key = ids.join('|');
          if (!ids.length) continue;
          if (fact.date>=start) {
            const alike = other=>{ const shared = ids.filter(id=>other.has(id)).length; return shared/(ids.length+other.size-shared)>=.5; };
            n[seen.has(key)?0:[...seen.values()].some(alike)?1:2]++;
          }
          if (!seen.has(key)) seen.set(key,new Set(ids));
        }
        return add(n)?{parts:[size[1]>1?'Same exercises':'Same','Partly changed','New mix'].map((key,i)=>({key,value:n[i]})),...(size[1]>1?{note:count(add(n),'workout')}:{})}:within(train,of.days).length?{none:'No sets in this time'}:noneIn(train);
      }}
  ]],
  ['Better and worse',[
    {id:'work-recorddots', name:'Workouts with a new record', kind:'dots', train:true, words:'pr personal best heaviest 1rm last 30',
      get({train}) {
        const list = train.facts().slice(-30), found = new Set();
        if (!list.length) return null;
        for (const {sessions} of train.done()) {
          let max = 0, weight = 0;
          for (const s of sessions) {
            const top = Math.max(...s.sets.map(set=>set.r>0 && set.w || 0));
            if (max && (s.max>max+.01 || top>weight)) found.add(s.w);
            max = Math.max(max,s.max); weight = Math.max(weight,top);
          }
        }
        const dots = list.map(fact=>found.has(fact.w)?1:0);
        return {value:add(dots)+' of '+dots.length,when:'weight or est. 1RM',dots};
      }},
    {id:'work-short', name:'Workouts with few sets, {days}', kind:'list', train:true, asks:season, words:'fewer than usual cut short unfinished stopped early half',
      get({train,of,size}) {
        const list = within(train,of.days);
        if (!list.length) return noneIn(train);
        const usual = new Map([...groupBy(train.facts(),same)].filter(([,all])=>all.length>3).map(([name,all])=>[name,median(all.map(fact=>fact.sets))]));
        if (!list.some(fact=>usual.has(same(fact)))) return {none:'None of these was done 4 times'};
        const rows = list.filter(fact=>exact(fact.sets-usual.get(same(fact))*.7)<0).reverse().map(fact=>[dayOf(train,fact)+' · '+nameOf(fact),fact.sets+(size[0]>2?' of ':'/')+show(usual.get(same(fact)))+(size[0]>2?' sets':'')]);
        return rows.length?{rows:rows.slice(0,60),total:rows.length,when:size[0]>2?'under 70% of usual':'sets / usual sets'}:{none:'None under 70% of the usual sets'};
      }},
    {id:'work-ownbest', name:'Latest vs best volume of each workout', kind:'rows', train:true, words:'record percentage highest name compare',
      get({train}) {
        // Newest first, so the names are in order of their latest workout.
        const all = [...groupBy(train.facts().filter(volume).reverse(),same).values()].filter(list=>list.length>2), start = shift(train.today,-59);
        const recent = all.filter(([last])=>last.date>=start).slice(0,7);
        if (!recent.length) return train.first?{none:all.length?'Nothing to compare in 60 days':'Needs 3 with weights, same name'}:null;
        const named = barNames();
        return {full:100,note:'date of the best',rows:recent.map(list=>{
          const [last] = list, best = list.reduce((top,fact)=>volume(fact)>volume(top)?fact:top), value = volume(last)/volume(best)*100;
          return {name:named(nameOf(last)),value,text:best===last?'100% · best yet':percent(value)+' · '+dayOf(train,best)};
        })};
      }},
    {id:'work-firstlast', name:'First 10 workouts and last 10', kind:'table', train:true, words:'average then now progress beginning start change',
      get({train}) {
        const all = train.facts();
        if (!all.length) return null;
        if (all.length<20) return {none:'Needs 20 workouts, '+all.length+' so far'};
        const ends = [all.slice(0,10),all.slice(-10)];
        const line = (name,of,round,text)=>compare(name,...ends.map(list=>round(mean(list.map(of).filter(n=>n!=null)))),text);
        const rows = [line('Length',minutes,whole,long),line('Exercises',fact=>idsOf(fact).size,tenth),line('Sets',fact=>fact.sets,tenth),line('Kg lifted',volume,heavy)];
        return {head:['','First 10','Last 10','Change'],rows:rows.filter(row=>row[1]!=null || row[2]!=null),when:'average'};
      }}
  ]]
]];
