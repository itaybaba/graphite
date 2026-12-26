// The plan against what was done: days kept, moved and skipped, what the next workout holds, and the weights in the plan.
import {add, count, dateOf, daysBetween, groupBy, kilos, mean, oneRepMax, percent, shift, typed, weekday} from '../tools.js';

const working = e=>e.sets.filter(s=>s.t!=='W');
const clip = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
// The square only has room for the planned weight.
const change = (size,a,b,planned)=>size[0]===4?typed(a)+' → '+typed(b):typed(planned)+' kg';
const heaviest = sets=>Math.max(0,...sets.map(s=>s.w || 0));
const training = plan=>plan.days.filter(d=>!d.rest);
const noPlan = train=>({none:train.S.plans.length?'No plan chosen':'No plan yet'}), noWeekdays = {none:'The plan has no weekdays'};
// Two names that are cut to the same text get a number, so each bar has a name of its own.
const apart = (rows,n)=>{ const seen = new Map(); return rows.map(r=>{ const name = clip(r.name,n), k = (seen.get(name)||0)+1; seen.set(name,k); return {...r,name:k>1?clip(name,n-2)+' '+k:name}; }); };

// The day of the first workout from this plan. Days before it were never planned with it.
const begun = ({plan,log})=>{ const own = new Set(plan.days.map(d=>d.id)); return log.find(w=>w.plan===plan.id || own.has(w.day))?.date; };
const dateIn = (d,start)=>shift(start,(d.day-dateOf(start).getDay()+7)%7);
// Every planned day with a weekday from that day up to today, oldest first: if it was done on its date, and if it was done in its week.
function planned(train,from) {
  const days = training(train.plan).filter(d=>d.day!=null), weeks = Math.ceil(Math.max(0,daysBetween(from,train.week))/7)+1;
  return train.weeks(weeks).flatMap(start=>{
    const done = groupBy(train.between(start,shift(start,6)),f=>f.w.day);
    return days.map(d=>{ const day = dateIn(d,start), list = done.get(d.id) || []; return {day,start,onDay:list.some(f=>f.date===day),ahead:list.some(f=>f.date<day),done:list.length>0,open:start===train.week && !list.length}; });
  }).filter(p=>p.day>=from && p.day<=train.today).sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0);
}
const noFixed = train=>!train.plan?noPlan(train):train.plan.type==='num' || !training(train.plan).some(d=>d.day!=null)?noWeekdays:null;

// What the next workout is, with each exercise once: its sets are all the planned ones that are no warm-ups.
function upcoming(train,size) {
  const next = train.nextPlanned();
  if (!next) return !train.plan?noPlan(train):training(train.plan).length?noWeekdays:{none:'No workout planned'};
  const when = next.in==null?'':next.in===0?'today':next.in===1?'tomorrow':'in '+next.in+' days';
  const list = [...groupBy(next.day.ex,e=>e.x)].map(([x,all])=>({x,e:train.ex(x),sets:all.flatMap(working)}));
  // The square has no room for a long name and the day.
  const name = clip(next.day.name.trim() || 'Workout',14), both = name+(when && ', '+when);
  return list.length?{list,when:size[0]===4 || both.length<19?both:name}:{none:'No exercises in the next workout'};
}
const best = sets=>{
  const by = (...keys)=>[...sets].sort((a,b)=>keys.reduce((n,k)=>n || (b[k]||0)-(a[k]||0),0))[0], s = by('w','r','s','km','m');
  if (!s) return '—';
  if (s.w>0) return typed(s.w)+' kg'+(s.r?' × '+s.r:s.s?', '+s.s+' s':'');
  return s.r?count(s.r,'rep'):s.s?s.s+' s':s.km?typed(s.km)+' km':s.m?typed(s.m)+' min':'—';
};
const clock = s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
// The best estimated max from sets of 1 to 12 reps in the last 90 days.
const maxOf = (train,x)=>{ const from = shift(train.today,-90); return Math.max(0,...train.sessions(x).filter(s=>s.date>=from).flatMap(s=>s.sets).filter(s=>s.r<=12).map(oneRepMax)); };

export default ['Plan',[
  ['Days kept',[
    {id:'plan-week', name:'Planned days done this week', kind:'checks', train:true, words:'missed skipped to come schedule training days',
      get({train}) {
        const {plan,week,today} = train;
        if (!plan) return noPlan(train);
        const done = new Set(train.between(week,today).map(f=>f.w.day)), first = begun(train), any = plan.type==='num';
        const days = plan.days.map((d,i)=>({d,day:any || d.day==null?null:dateIn(d,week),name:any?'Day '+(i+1):d.day==null?'Any day':null})).filter(p=>!p.d.rest)
          .map(p=>({...p,name:p.name || weekday(p.day),on:done.has(p.d.id) || (p.day && p.day<today?false:null)}))
          // The plan was not in use yet.
          .filter(p=>p.on!==false || (first && p.day>=first)).sort((a,b)=>(a.day||'9')<(b.day||'9')?-1:(a.day||'9')>(b.day||'9')?1:0);
        if (!days.length) return {none:training(plan).length?'Plan not started yet':'No workout planned'};
        const n = on=>days.filter(p=>p.on===on).length, [missed,open] = [n(false),n(null)];
        return {value:n(true),unit:'of '+days.length,when:[missed && missed+' missed',open && open+(any?' not done yet':' to come')].filter(Boolean).join(', ') || undefined,
          items:apart(days,16).slice(0,15).map(p=>[p.name,p.on])};
      }},
    {id:'plan-kept', name:'Plan days kept, moved, skipped, {days}', kind:'stack', asks:{days:[30,90,180]}, train:true, words:'planned workouts missed on time schedule',
      get({train,of,size}) {
        const no = noFixed(train), first = !no && begun(train);
        if (no) return no;
        if (!first) return {none:'Plan not started yet'};
        const from = shift(train.today,-of.days), list = planned(train,from>first?from:first).filter(p=>p.day<train.today && !p.open);
        if (list.length<3) return {none:'Under 3 planned days so far'};
        const onDay = list.filter(p=>p.onDay).length, done = list.filter(p=>p.done).length;
        return {parts:[['On the day',onDay],['Moved',done-onDay],['Skipped',list.length-done]].map(([key,value])=>({key,value})),note:size[1]===1?undefined:list.length+' planned days'};
      }},
    {id:'plan-streak', name:'Planned workouts done in a row', small:'Planned in a row', kind:'num', train:true, words:'streak consistency without missing best run',
      get({train}) {
        const no = noFixed(train), first = !no && begun(train);
        if (no || !train.first) return no;
        if (!first) return {value:0};
        let run = 0, top = 0;
        // What is not done yet this week can still be done, so it neither counts nor ends the row.
        for (const p of planned(train,first)) if (!p.open) { run = p.done?run+1:0; top = Math.max(top,run); }
        return {value:run,note:'Best '+top};
      }},
    {id:'plan-skips', name:'Most skipped plan days', kind:'rows', train:true, words:'missed weekday least done which day',
      get({train}) {
        const {plan} = train;
        if (!plan) return noPlan(train);
        const first = begun(train), days = training(plan);
        if (!first) return {none:'Plan not started yet'};
        if (plan.type==='num') {
          const times = groupBy(train.log,w=>w.day), rows = days.map(d=>({name:d.name.trim() || 'Workout',n:times.get(d.id)?.length || 0})), most = Math.max(0,...rows.map(r=>r.n));
          if (add(rows,r=>r.n)<2) return {none:'Under 2 workouts from the plan'};
          const less = rows.map(r=>({name:r.name,value:most-r.n,text:most===r.n?'done most':most-r.n+' fewer'})).sort((a,b)=>b.value-a.value);
          return less[0].value?{name:'Least done plan days',rows:apart(less.slice(0,7),18),note:'all time, most '+count(most,'time')}:{none:'All plan days done equally often'};
        }
        const weeks = train.weeks(13).slice(0,-1).filter(start=>shift(start,6)>=first).map(start=>({start,done:new Set(train.between(start,shift(start,6)).map(f=>f.w.day))}));
        if (weeks.length<2) return {none:'Under 2 full weeks on the plan'};
        const rows = days.map(d=>{
          // In its first week the plan may have started after this day.
          const own = weeks.filter(w=>d.day==null?w.start>=first:dateIn(d,w.start)>=first), skipped = own.filter(w=>!w.done.has(d.id)).length;
          return {name:(d.day==null?'Any':weekday(dateIn(d,train.week)))+' '+d.name.trim(),value:skipped/own.length,text:skipped+' of '+own.length};
        }).sort((a,b)=>b.value-a.value);
        return rows[0]?.value?{rows:apart(rows.slice(0,7),18),full:1,note:'skipped, last '+weeks.length+' weeks'}:{none:rows.length?'None skipped in '+weeks.length+' weeks':'No workout planned'};
      }},
    {id:'plan-catch', name:'Days from a miss to the next workout', kind:'bars', train:true, words:'missed skipped train again back return comeback planned',
      get({train}) {
        const no = noFixed(train), first = !no && begun(train);
        if (no) return no;
        if (!first) return {none:'Plan not started yet'};
        const trained = [...new Set(train.log.map(w=>w.date))], waits = new Map();
        let i = 0;
        for (const {day,ahead} of planned(train,first)) {
          // Done earlier in its week, it is no miss.
          if (ahead) continue;
          while (i<trained.length && trained[i]<day) i++;
          // Several misses before the same workout are one, from the first of them.
          if (i<trained.length && trained[i]!==day && !waits.has(trained[i])) waits.set(trained[i],daysBetween(day,trained[i]));
        }
        const last = [...waits.values()].slice(-10), value = mean(last);
        return last.length?{value,unit:value===1?'day':'days',when:last.length===1?'the only miss':'average of last '+last.length,points:last.map((value,i)=>({value,now:i===last.length-1}))}
          :{none:'No missed day you came back from'};
      }}
  ]],
  ['Next workout',[
    {id:'plan-beat', name:'Next workout: best sets last time', kind:'list', train:true, words:'to beat previous session weight reps exercises',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        const rows = next.list.map(({x,e})=>[e.name,best(train.sessions(x).at(-1)?.sets || [])]);
        return rows.some(r=>r[1]!=='—')?{rows,when:next.when}:{none:'None of its exercises done yet'};
      }},
    {id:'plan-rests', name:'Rest times in the next workout', kind:'list', train:true, words:'pause break between sets timer seconds minutes',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        const rows = next.list.map(({e,sets})=>{
          const rest = sets.map(s=>s.rest).filter(n=>n>0), [a,b] = [Math.min(...rest),Math.max(...rest)];
          return [e.name,rest.length?clock(a)+(a<b?'–'+clock(b):'')+(size[0]===4?' min':''):'—'];
        });
        return rows.some(r=>r[1]!=='—')?{rows,when:next.when}:{none:'No rest times in the next workout'};
      }},
    {id:'plan-gear', name:'Equipment for the next workout', kind:'checks', train:true, words:'barbell dumbbell machine cable bands kit needed',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        const kit = list=>new Set(list.filter(e=>!e.gone).map(e=>e.eq)), now = kit(next.list.map(one=>one.e)), all = kit(training(train.plan).flatMap(d=>d.ex.map(e=>train.ex(e.x))));
        if (!now.size) return {none:'No equipment known for it'};
        return {value:now.size,unit:'of '+all.size,when:next.when,items:[...now,...[...all].filter(eq=>!now.has(eq))].map(eq=>[eq,now.has(eq)])};
      }}
  ]],
  ['Next workout',[
    {id:'plan-load', name:'Planned volume of the next workout', kind:'range', train:true, words:'heavy light kg weight lifted compare hard',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        // A set without a planned weight takes the top weight of last time, and the tile says so.
        let filled = false;
        const value = add(next.list,({x,sets})=>{ const last = sets.some(s=>s.r && !s.w)?heaviest(train.sessions(x).at(-1)?.sets || []):0; filled ||= last>0; return add(sets,s=>(s.w || last)*(s.r||0)); });
        if (!value) return {none:'No weights in the next workout'};
        const past = train.between(shift(train.today,-29),train.today).map(f=>f.volume).filter(n=>n>0);
        if (past.length<2) return {none:'Under 2 weight workouts in 30 days'};
        const wide = size[0]===4, low = Math.min(...past), high = Math.max(...past), at = value<=low?(low===high && value===low?.5:0):value>=high?1:(value-low)/(high-low);
        return {value:kilos(value),unit:'kg',when:filled?'using last weights':value>high?'above 30 days’ most':value<low?'below 30 days’ least':'against last 30 days',at,low:(wide?'Least ':'')+kilos(low),high:(wide?'Most ':'')+kilos(high)};
      }},
    {id:'plan-newrec', name:'Weight records in the next workout', kind:'list', train:true, words:'pr new best heaviest ever planned',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        const rows = next.list.map(({x,e,sets})=>({name:e.name,was:heaviest(train.sessions(x).flatMap(s=>s.sets)),now:heaviest(sets)})).filter(r=>r.was && r.now>r.was);
        return rows.length?{rows:rows.map(r=>[r.name,change(size,r.was,r.now,r.now)]),when:size[0]===4?'kg, best → plan':'planned weight'}:{none:'No planned weight above your best'};
      }},
    {id:'plan-effort', name:'Next workout’s weight against your max', kind:'rows', train:true, words:'percent 1rm intensity planned heavy estimated',
      get({train,size}) {
        const next = upcoming(train,size);
        if (next.none) return next;
        const rows = next.list.map(({x,e,sets})=>({name:e.name,w:heaviest(sets),max:maxOf(train,x)})).filter(r=>r.w && r.max).map(r=>({name:r.name,value:r.w/r.max*100,text:percent(r.w/r.max*100)}));
        return rows.length?{rows:apart(rows.slice(0,7),18),full:Math.max(100,...rows.map(r=>r.value)),note:'estimated max, 90 days'}:{none:'No planned weight with a known max'};
      }},
    {id:'plan-noload', name:'Plan weights you cannot load', kind:'list', train:true, words:'available plates dumbbells nearest equipment missing',
      get({train,size}) {
        if (!train.plan) return noPlan(train);
        const rows = new Map(), sets = train.S.weights;
        let seen = 0;
        for (const e of training(train.plan).flatMap(d=>d.ex)) {
          const {name,eq,gone} = train.ex(e.x), have = sets[eq]?.on;
          if (gone || !have?.length) continue;
          for (const {w} of working(e)) if (w>0) {
            seen++;
            const near = have.reduce((a,b)=>Math.abs(b-w)<Math.abs(a-w)-1e-9?b:a);
            if (Math.abs(near-w)>.001) rows.set(e.x+' '+w,[name,change(size,w,near,w)]);
          }
        }
        if (rows.size) return {rows:[...rows.values()],when:size[0]===4?'kg, plan → nearest':'planned weight'};
        return {none:!Object.keys(sets).length?'No available weights entered':seen?'None, by your available weights':'No plan weights to check'};
      }}
  ]]
]];
