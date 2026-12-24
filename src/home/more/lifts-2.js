// All exercises next to each other: their records, how their strength moves, and which ones are done.
import {add, count, date, dayName, daysBetween, mean, monthOf, oneRepMax, shift, show, typed} from '../tools.js';
import {options} from '../options.js';

const lifted = set=>set.w>0 && set.r>0;
// The estimated max is only worked out from sets of 1 to 12 reps. With more it says little.
const maxOf = set=>lifted(set) && set.r<=12?oneRepMax(set):0;
const topMax = sets=>sets.reduce((best,set)=>Math.max(best,maxOf(set)),0);
// Every exercise with the days it was done. was is its best max of all days before that one, and a record is a day that beats it.
const known = new WeakMap();
function lifts(train) {
  if (known.has(train)) return known.get(train);
  const all = train.done().map(({id,e,sessions})=>{
    const days = [];
    for (const {date,sets} of sessions) { const last = days.at(-1); if (last?.day===date) last.sets = [...last.sets,...sets]; else days.push({day:date,sets}); }
    let best = 0;
    for (const one of days) {
      const weights = one.sets.filter(lifted).map(set=>set.w);
      Object.assign(one,{max:topMax(one.sets), heavy:weights.length?Math.max(...weights):0, was:best});
      one.record = best>0 && one.max>best+.01;
      best = Math.max(best,one.max);
    }
    return {id,e,days,best,name:options.lift.word(id,train)};
  });
  known.set(train,all);
  return all;
}
const named = train=>lifts(train).filter(lift=>!lift.e.gone);
const since = (lift,from,to='9999')=>lift.days.filter(({day})=>day>=from && day<=to);
const bestOf = days=>days.reduce((best,one)=>Math.max(best,one.max),0);
const none = (train,text)=>train.first?{none:text}:null;
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
// Names short enough for a row, and no two the same.
const shorten = (list,n)=>{
  const used = new Set();
  return list.map(({name})=>{ let text = cut(name,n); for (let i=2;used.has(text);i++) text = cut(name,n-2)+' '+i; used.add(text); return text; });
};
const tenth = n=>typed(+n.toFixed(1));
const change = n=>{ const text = tenth(Math.abs(n)); return (text==='0'?'':n>0?'+':'−')+text+'%'; };
// A loss has no bar, its text says how much it is.
const gainRow = (name,list,word,least=1)=>{
  if (list.length<least) return {name,value:null,text:'—'};
  const value = mean(list);
  return {name,value:Math.max(0,value),text:change(value)+', '+count(list.length,word)};
};
const filled = rows=>rows.some(row=>row.value!==null);
const days = n=>n===1?'day':'days';
const between = (low,high,write)=>low===high?write(low):write(low)+'–'+write(high);
// In a narrow tile each row takes two lines, so there is room for two of them.
const twoLines = (list,when)=>({rows:list.slice(0,2).flatMap(([name,value,under])=>[[name,value],[under,null]]),total:list.length+Math.min(2,list.length),when});
// Two exercises and a value.
const pairList = (pairs,size,when)=>size[0]>2?{rows:pairs.map(([a,word,b,value])=>[a+' '+word+' '+b,value]),when}
  :twoLines(pairs.map(([a,word,b,value])=>[a,value,word+' '+b]),when);
const push = (map,key,value)=>map.set(key,[...(map.get(key) || []),value]);
// The last n calendar months as 2026-12, this one last.
const months = (today,n)=>Array.from({length:n},(_,i)=>{ const at = +today.slice(0,4)*12+ +today.slice(5,7)-n+i; return Math.floor(at/12)+'-'+String(at%12+1).padStart(2,'0'); });

export default ['Exercises',[
  ['Records',[
    {id:'lifts-waits', name:'Waits between records', kind:'facts', train:true, words:'new best max pr gap days longest average since',
      get({train}) {
        const found = [...new Set(lifts(train).flatMap(lift=>lift.days.filter(one=>one.record).map(one=>one.day)))].sort();
        if (found.length<2) return none(train,'Needs two days with a record');
        const gaps = found.slice(1).map((day,i)=>daysBetween(found[i],day)), now = daysBetween(found.at(-1),train.today), usual = +mean(gaps).toFixed(1), longest = Math.max(now,...gaps);
        return {cells:[[now,days(now),'Since last'],[usual,days(usual),'Average'],[longest,days(longest),'Longest']], note:'all exercises'};
      }},
    {id:'lifts-beat', name:'Records to beat today', kind:'list', train:true, words:'plan best set pr max',
      get({train,size}) {
        if (!train.plan) return {none:'No plan yet'};
        const day = train.planToday(), wide = size[0]>2;
        if (!day) return {none:'Nothing planned today'};
        if (day.rest) return {none:'Rest day'};
        if (train.doneToday(day) && train.S.run?.day!==day.id) return {none:'Today’s workout is done'};
        const by = new Map(lifts(train).map(lift=>[lift.id,lift]));
        const rows = [...new Set(day.ex.map(one=>one.x))].map(x=>({x,e:train.ex(x),sets:(by.get(x)?.days || []).flatMap(one=>one.sets).filter(lifted)}))
          .filter(({e,sets})=>!e.gone && (e.rt==='wr' || sets.length)).map(({x,sets})=>{
            // Someone who always does more than 12 reps still has a best set.
            const fair = sets.filter(set=>set.r<=12), top = (fair.length?fair:sets).reduce((best,set)=>!best || oneRepMax(set)>oneRepMax(best)?set:best,null);
            return [options.lift.word(x,train),top?typed(top.w)+(wide?' kg × ':' × ')+typed(top.r):by.has(x)?'No weight yet':'First time'];
          });
        return rows.length?{rows,when:wide?cut(day.name.trim(),26) || undefined:'kg × reps'}:{none:'No weighted lifts today'};
      }},
    {id:'lifts-heaviest', name:'Heaviest lift of each month', kind:'pins', train:true, words:'top weight kg year 12 months',
      get({train,size}) {
        const top = new Map();
        for (const {name,days} of lifts(train)) for (const {day,heavy} of days) { const month = monthOf(day); if (heavy>(top.get(month)?.heavy || 0)) top.set(month,{heavy,name}); }
        const list = months(train.today,12), last = list.findLast(month=>top.has(month));
        if (!last) return none(train,'No weights in 12 months');
        const label = (month,style)=>dayName(month+'-01',{month:style});
        return {value:typed(top.get(last).heavy), unit:'kg', when:cut(top.get(last).name,size[0]>2?21:12)+', '+label(last,'short'),
          points:list.map((month,i)=>({value:top.get(month)?.heavy ?? null,now:i===11,label:label(month,'narrow')}))};
      }}
  ]],
  ['Strength over time',[
    {id:'lifts-steady', name:'Steady and changeable lifts', kind:'rows', train:true, words:'stable consistent varying max spread percent',
      get({train}) {
        const all = named(train).map(lift=>({...lift,last:lift.days.filter(one=>one.max).slice(-6).map(one=>one.max)})).filter(lift=>lift.last.length===6)
          .map(lift=>({...lift,gap:(Math.max(...lift.last)-Math.min(...lift.last))/mean(lift.last)*100})).sort((a,b)=>a.gap-b.gap);
        if (!all.length) return none(train,'Needs a lift done on 6 days');
        const ends = all.length>6?[...all.slice(0,3),...all.slice(-3)]:all, names = shorten(ends,18);
        return {rows:ends.map(({gap},i)=>({name:names[i],value:gap,text:tenth(gap)+'%'})), note:'gap in max, last 6 times'};
      }},
    {id:'lifts-repgain', name:'Strength change by rep range', kind:'rows', train:true, words:'reps progress gain percent max heavy light 120 days',
      get({train}) {
        const from = shift(train.today,-119), half = shift(train.today,-59), groups = [['Up to 5 reps',5],['5 to 8 reps',8],['8 to 12 reps',12],['Over 12 reps',Infinity]].map(([name,to])=>({name,to,list:[]}));
        for (const lift of lifts(train)) {
          const all = since(lift,from), before = bestOf(all.filter(one=>one.day<half)), now = bestOf(all.filter(one=>one.day>=half));
          if (before && now) groups.find(group=>mean(all.flatMap(one=>one.sets).filter(lifted).map(set=>set.r))<=group.to).list.push((now/before-1)*100);
        }
        const rows = groups.map(({name,list})=>gainRow(name,list,'lift'));
        return filled(rows)?{rows,note:'60 days vs prior 60'}:none(train,'Not enough workouts to compare');
      }},
    {id:'lifts-gap', name:'Strength change by days between sessions', kind:'rows', train:true, words:'rest recovery frequency percent max',
      get({train}) {
        const from = shift(train.today,-179), groups = [[1,2],[3,4],[5,7],[8,14],[15,27]].map(([low,high])=>({name:low+' to '+high+' days',high,list:[]}));
        for (const {days} of lifts(train)) days.forEach((one,i)=>{
          const last = days[i-1];
          if (one.day<from || !last?.max || !one.max) return;
          const gap = daysBetween(last.day,one.day);
          groups.find(group=>gap<=group.high)?.list.push((one.max/last.max-1)*100);
        });
        const rows = groups.map(({name,list})=>gainRow(name,list,'time',3));
        return filled(rows)?{rows,note:'vs time before, 180 days'}:none(train,'Not enough repeats to compare');
      }},
    {id:'lifts-known', name:'Gain per session as you repeat a lift', kind:'rows', train:true, words:'progress slows new exercise familiar beginner strength percent max',
      get({train}) {
        const steps = [[1,5],[5,10],[10,20],[20,40],[40,80]].map(([a,b])=>({a,b,list:[]}));
        for (const lift of lifts(train)) {
          const best = lift.days.filter(one=>one.heavy).map(one=>Math.max(one.was,one.max));
          for (const {a,b,list} of steps) if (best.length>=b && best[a-1]) list.push((best[b-1]/best[a-1]-1)*100/(b-a));
        }
        const rows = steps.map(({a,b,list})=>{
          const name = 'Sessions '+a+' to '+b;
          if (list.length<2) return {name,value:null,text:'—'};
          const value = mean(list);
          return {name,value,text:(!value?'0':value<.005?'<0.01':'+'+show(value))+'%, '+count(list.length,'lift')};
        });
        return filled(rows)?{rows,note:'best max so far'}:none(train,'Needs two lifts done 5 times');
      }},
    {id:'lifts-favgain', name:'Strength change, favorites and others', kind:'lanes', train:true, words:'favourite progress gain percent max rest',
      get({train}) {
        if (!train.S.favs.length) return none(train,'No favorite exercises yet');
        const from = shift(train.today,-179), half = shift(train.today,-89), lists = [[],[]];
        for (const lift of lifts(train)) {
          const all = since(lift,from), before = bestOf(all.filter(one=>one.day<half)), now = bestOf(all.filter(one=>one.day>=half));
          if (before && now) lists[train.S.favs.includes(lift.id)?0:1].push((now/before-1)*100);
        }
        const rows = ['Favorites','Others'].map((name,i)=>gainRow(name,lists[i],'lift'));
        return filled(rows)?{rows,note:'90 days vs prior 90'}:none(train,'Not enough workouts to compare');
      }},
    {id:'lifts-before', name:'Strength after another exercise', kind:'list', train:true, words:'order stronger weaker affect next lift tired sequence max',
      get({train,size}) {
        const by = new Map();
        for (const {done} of train.between(shift(train.today,-179),train.today)) {
          const max = new Map();
          for (const {x,sets} of done) max.set(x,Math.max(max.get(x) || 0,topMax(sets)));
          const before = [];
          for (const [x,value] of max) {
            if (value) {
              if (!by.has(x)) by.set(x,{all:[],after:new Map()});
              by.get(x).all.push(value);
              for (const other of before) push(by.get(x).after,other,value);
            }
            before.push(x);
          }
        }
        const pairs = [], fine = x=>!train.ex(x).gone, name = x=>options.lift.word(x,train);
        for (const [x,{all,after}] of by) for (const [other,list] of after) {
          const n = all.length-list.length;
          if (list.length<4 || n<4 || !fine(x) || !fine(other)) continue;
          const alone = (add(all)-add(list))/n;
          pairs.push({x,other,value:(mean(list)/alone-1)*100});
        }
        if (!pairs.length) return none(train,'Not enough workouts to compare');
        pairs.sort((a,b)=>Math.abs(b.value)-Math.abs(a.value));
        return pairList(pairs.slice(0,6).map(({x,other,value})=>[name(x),'after',name(other),change(value)]),size,'vs without, 180 days');
      }}
  ]],
  ['What you train',[
    {id:'lifts-due', name:'Exercises past their usual gap', kind:'list', train:true, words:'due again overdue neglected skipped days since',
      get({train}) {
        const from = shift(train.today,-89), often = named(train).map(lift=>({...lift,days:since(lift,from)})).filter(lift=>lift.days.length>=4);
        if (!often.length) return none(train,'Nothing done 4 times in 90 days');
        const late = often.map(({name,days})=>{ const last = days.at(-1).day; return {name,over:Math.round(daysBetween(last,train.today)-daysBetween(days[0].day,last)/(days.length-1))}; })
          .filter(lift=>lift.over>0).sort((a,b)=>b.over-a.over);
        return late.length?{rows:late.map(({name,over})=>[name,'+'+over+' '+days(over)]), when:'gap of last 90 days'}:{none:'None past the usual gap'};
      }},
    {id:'lifts-usual', name:'Weight and reps used, {days}', kind:'table', train:true, asks:{days:[30,90,180,365]}, words:'usual working range lowest highest kg',
      get({train,of}) {
        const from = shift(train.today,1-of.days);
        const top = named(train).map(lift=>({...lift,sets:since(lift,from).flatMap(one=>one.sets).filter(set=>lifted(set) && set.t!=='D')})).filter(lift=>lift.sets.length)
          .sort((a,b)=>b.sets.length-a.sets.length).slice(0,5);
        if (!top.length) return none(train,'No weights in '+of.days+' days');
        const ends = (sets,key,write)=>{ const all = sets.map(set=>set[key]); return between(Math.min(...all),Math.max(...all),write); };
        const rows = top.map(({sets})=>{ const kg = ends(sets,'w',typed); return [kg.length>11?ends(sets,'w',show):kg,ends(sets,'r',typed)]; });
        // 72.5–82.5 × 7–10 is all that fits beside a whole name. With more, the reps get their own column.
        const one = rows.every(cells=>cells.join(' × ').length<=16), names = shorten(top,one?16:12);
        return {when:'most done, no drop sets', head:one?['Exercise','kg × reps']:['Exercise','kg','Reps'], rows:rows.map((cells,i)=>[names[i],...(one?[cells.join(' × ')]:cells)])};
      }},
    {id:'lifts-repeat', name:'Exercises also done last week', kind:'ring', train:true, words:'same kept repeated variety this week share',
      get({train}) {
        const start = shift(train.week,-7), did = (from,to)=>new Set(train.between(from,to).flatMap(fact=>fact.done.map(one=>one.x)));
        const now = did(train.week,train.today), then = did(start,shift(start,6));
        if (!now.size || !then.size) return null;
        const same = [...now].filter(x=>then.has(x)).length;
        return {share:same/now.size, value:same, unit:'of '+now.size, note:'this week'};
      }},
    {id:'lifts-replaced', name:'Exercises you replaced', kind:'list', train:true, words:'swapped changed new instead old before now',
      get({train,size}) {
        const fair = named(train).filter(({e,days})=>days.length>=4 && e.rt!=='c' && e.pt!=='Stretch / Mobility').map(lift=>({...lift,first:lift.days[0].day,last:lift.days.at(-1).day}));
        const limit = shift(train.today,-41), pairs = [];
        for (const old of fair) {
          if (old.last>=limit) continue;
          let best = null;
          for (const next of fair) {
            if (next===old || next.first<=old.first || Math.abs(daysBetween(old.last,next.first))>28 || !next.e.p.some(muscle=>old.e.p.includes(muscle))) continue;
            const n = next.days.filter(({day})=>day>old.last).length;
            if (n>=4 && (!best || n>best.n)) best = {next,n};
          }
          if (best) pairs.push({old,next:best.next});
        }
        if (!pairs.length) return none(train,'No exercise replaced yet');
        pairs.sort((a,b)=>a.next.first<b.next.first?1:a.next.first>b.next.first?-1:0);
        return pairList(pairs.slice(0,5).map(({old,next})=>[old.name,'→',next.name,date(next.first,train.today)]),size,'since');
      }}
  ]]
]];
