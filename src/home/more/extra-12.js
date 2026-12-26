// The workout that is going on, what the next one needs, and what the plan still lacks.
import {add, count, dateOf, daysBetween, duration, groupBy, median, mean, oneRepMax, percent, shift, typed, weekday} from '../tools.js';

const working = sets=>sets.filter(s=>s.t!=='W');
const clip = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
const heaviest = sets=>top(sets.map(s=>s.w || 0));
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const training = plan=>plan.days.filter(d=>!d.rest);
const notRunning = {none:'No workout running'}, noWeekdays = {none:'The plan has no weekdays'};
const noPlan = train=>({none:train.S.plans.length?'No plan chosen':'No plan yet'});
const isOpen = one=>one.sets.some(s=>!s.done);
const sets = n=>count(n,'set');
// Two names that are cut to the same text get a number, so each bar has a name of its own.
const apart = (rows,n)=>{ const seen = new Map(); return rows.map(r=>{ const name = clip(r.name,n), k = (seen.get(name)||0)+1; seen.set(name,k); return {...r,name:k>1?clip(name,n-2)+' '+k:name}; }); };

// Seconds for a set and the rest after it, as the Workout tab estimates a plan day.
const setTime = (e,s)=>e.rt==='c'?(s.m||0)*60:['d','rd','wd'].includes(e.rt)?s.s||30:40;
const untimed = (train,x,s)=>train.ex(x).rt==='c' && !s.m;
const planTime = (train,ex)=>add(ex,one=>{ const e = train.ex(one.x); return add(one.sets,s=>setTime(e,s)+(s.rest||0)); });
// The last n workouts that a condition holds for, the latest first.
const latest = (train,n,fits)=>{ const list = []; for (let i=train.log.length-1;i>=0 && list.length<n;i--) if (fits(train.log[i])) list.push(train.log[i]); return list; };
// Minutes for one lifting set with everything around it. Cardio without its minutes leaves the rest of that workout unknown.
function pace(train,w) {
  let n = 0, cardio = 0;
  for (const {x,sets} of w.ex) {
    const e = train.ex(x);
    if (e.rt!=='c' && !(e.gone && sets.some(s=>s.m || s.km || s.kc))) { n += sets.length; continue; }
    if (sets.some(s=>!s.m)) return null;
    cardio += add(sets,s=>s.m);
  }
  const each = (w.dur/60-cardio)/n;
  return n && each>0?each:null;
}

function upcoming(train) {
  const next = train.nextPlanned();
  if (!next) return !train.plan?noPlan(train):training(train.plan).length?noWeekdays:{none:'Nothing planned'};
  const name = clip(next.day.name.trim() || 'Workout',14), at = next.in==null?'':next.in===0?'today':next.in===1?'tomorrow':'in '+next.in+' days', both = name+(at && ', '+at);
  return {day:next.day,name,when:wide=>wide || both.length<19?both:name};
}
// A superset is done in rounds: one set of each of its exercises, then the next.
function inOrder(list) {
  const order = [];
  for (let a=0;a<list.length;) {
    let b = a;
    while (list[b].ss && b<list.length-1) b++;
    const ring = list.slice(a,b+1);
    for (let i=0;i<top(ring.map(one=>one.sets.length));i++) for (const one of ring) if (one.sets[i]) order.push({x:one.x,s:one.sets[i]});
    a = b+1;
  }
  return order;
}

// Body weight exercises to suggest, by main muscle. All are in the exercise list and need nothing but the floor.
const floor = {chest:['Pushups','Push-Ups - Close Triceps Position','Single-Arm Push-Up'],triceps:['Push-Ups - Close Triceps Position'],quads:['Lateral Lunge','Cossack Squat','Skater Squat','Shrimp Squat','Pistol Squat'],
  glutes:['Single Leg Glute Bridge','Frog Pump','Single Leg Frog Pump'],hamstrings:['Nordic Hamstring Curl'],abs:['Crunches','Plank','Sit-Up','Reverse Crunch','Dead Bug','V-Up'],obliques:['Side Plank'],
  lowerback:['Bird Dog'],abductors:['Side Lying Hip Abduction'],adductors:['Side Lying Hip Adduction']};
const kit = /weighted|\bring\b|band|rack|towel|parallette|back extension|ghd|roman|decline|deficit|bench|ball|dumbbell|incline|elevated|step-up|body saw|copenhagen/i, bar = /pull-?up|chin|hang|\bdips?\b/i;
const bodyOnly = e=>e.eq==='Body weight' && !e.gone && trains(e) && !kit.test(e.name);
const bestSet = list=>{ const all = list.flatMap(s=>s.sets), r = top(all.map(s=>s.r||0)), s = top(all.map(s=>s.s||0)); return r?count(r,'rep'):s?typed(s)+' s':'done'; };

// What finishing the workout would write over the sets of an exercise in the plan, the most telling part of it.
const parts = [['r','reps'],['w','kg'],['s','s'],['m','min'],['km','km'],['rest','s rest'],['kc','kcal']], warmUps = sets=>sets.filter(s=>s.t==='W').map(s=>parts.map(([key])=>s[key]||0).join()).join(';');
function edited(was,now) {
  const [a,b] = [was,now].map(working), tops = [a,b].map(heaviest);
  const arrow = (from,to,unit)=>{ const end = (to?typed(to):'—')+' '+(to===1?unit.replace(/(rep|set)s/,'$1'):unit), text = (from?typed(from):'—')+' → '+end; return text.length>16?'now '+end:text; };
  if (tops[0]!==tops[1]) return arrow(...tops,'kg');
  if (a.length!==b.length) return arrow(a.length,b.length,'sets');
  for (const [key,unit] of parts) { const i = a.findIndex((s,i)=>(s[key]||0)!==(b[i][key]||0)); if (i>=0) return arrow(a[i][key],b[i][key],unit); }
  return a.some((s,i)=>(s.t||'N')!==(b[i].t||'N'))?'set type':warmUps(was)!==warmUps(now)?'warm-ups':null;
}

export default ['Plan',[
  ['Workout in progress',[
    {id:'gym-timeleft', name:'Time for the sets left in this workout', small:'Workout time left', kind:'num', train:true, words:'remaining minutes how long until finished running now',
      get({train,size}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const open = run.ex.flatMap(one=>{ const cardio = train.ex(one.x).rt==='c'; return one.sets.filter(s=>!s.done).map(s=>({cardio,m:s.m||0})); });
        if (!open.length) return {none:'All sets done'};
        const lifting = open.filter(s=>!s.cardio).length, cardio = open.filter(s=>s.cardio), unknown = cardio.some(s=>!s.m);
        if (!lifting && unknown) return {none:'No minutes set for the cardio'};
        let each = 0;
        if (lifting) {
          const known = w=>w.dur>0 && pace(train,w)!==null, same = run.day?latest(train,5,w=>w.day===run.day && known(w)):[], from = same.length>2?same:latest(train,10,known);
          if (from.length<3) return {none:'Under 3 earlier workouts'};
          each = median(from.map(w=>pace(train,w)));
        }
        const minutes = Math.max(1,Math.round(lifting*each+add(cardio,s=>s.m)));
        return {value:size[0]===1?minutes:'about '+minutes, unit:'min', name:unknown?'For '+sets(lifting)+' left, cardio time not set':open.length>1?'For the '+open.length+' sets left in this workout':'For the last set of this workout',...(unknown && {small:'Time minus cardio'})};
      }},
    {id:'gym-nextex', name:'Next exercise in this workout', kind:'text', train:true, words:'after this one up following then coming running now equipment',
      get({train}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const {ex,i} = run;
        if (!ex.some(isOpen)) return {none:'All sets done'};
        let a = i, b = i;
        while (a>0 && ex[a-1].ss) a--;
        while (b<ex.length-1 && ex[b].ss) b++;
        const next = [...ex.slice(b+1),...ex.slice(0,a)].find(isOpen);
        if (!next) return {none:a<b?'This is the last superset':'This is the last exercise'};
        const e = train.ex(next.x), open = next.sets.filter(s=>!s.done);
        return {title:e.name, name:'Next: '+[!e.gone && e.eq,sets(open.length),open[0].w>0 && 'first '+typed(open[0].w)+' kg'].filter(Boolean).join(', ')};
      }},
    {id:'gym-exdone', name:'Sets done in this workout', kind:'rows', train:true, words:'progress finished exercises left running now',
      get({train}) {
        const {run} = train.S;
        if (!run) return notRunning;
        const all = [...groupBy(run.ex,one=>one.x)].map(([x,same])=>{ const list = same.flatMap(one=>working(one.sets)); return {name:train.ex(x).name,n:list.length,done:list.filter(s=>s.done).length}; }).filter(r=>r.n);
        if (!all.length) return {none:'Only warm-ups in this workout'};
        const shown = (all.length>7?[...all.filter(r=>r.done<r.n),...all.filter(r=>r.done===r.n)]:all).slice(0,7);
        return {rows:apart(shown,18).map(r=>({name:r.name,value:r.done/r.n,text:r.done+' of '+r.n})), full:1, note:add(all,r=>r.done)+' of '+(all.length>7?add(all,r=>r.n)+' in '+all.length+' exercises':sets(add(all,r=>r.n)))};
      }},
    {id:'gym-form', name:'Strength so far in this workout', kind:'lanes', train:true, words:'form today 1rm estimated max compare usual percent running now',
      get({train,size}) {
        const {run} = train.S;
        if (!run) return notRunning;
        // Sets of more than 12 reps say little about a max, and a drop set starts tired.
        const best = list=>top(list.filter(s=>s.t!=='W' && s.t!=='D' && s.r<=12).map(oneRepMax));
        const lifts = [...groupBy([...run.ex.slice(0,run.i+1).reverse(),...run.ex.slice(run.i+1).reverse()],one=>one.x)].flatMap(([x,same])=>{
          const e = train.ex(x), now = best(same.flatMap(one=>one.sets).filter(s=>s.done));
          // The weight on a belt is only a part of what is lifted, and on a machine that helps more weight is easier.
          if (!now || e.gone || !trains(e) || e.eq==='Body weight' || /assist/i.test(e.name)) return [];
          const past = train.sessions(x).map(s=>best(s.sets)).filter(Boolean).slice(-5);
          return past.length>2?[{name:e.name,value:now/mean(past)*100,times:past.length}]:[];
        });
        if (!lifts.length) return {none:'No lift to compare yet'};
        const all = percent(mean(lifts.map(r=>r.value))), times = lifts.map(r=>r.times), [a,b] = [Math.min(...times),Math.max(...times)], of = 'of last '+(a<b?a+'–'+b:b)+' times';
        return {rows:apart(lifts.slice(0,4),18).map(({name,value})=>({name,value,text:percent(value)})), full:Math.max(100,...lifts.map(r=>r.value)), note:lifts.length<2?of:size[0]===4?'avg '+all+' '+of:'average '+all};
      }},
    {id:'gym-planedit', name:'What this workout changes in the plan', kind:'list', train:true, words:'update save overwrite new weights reps running now',
      get({train,size}) {
        const {run,plans} = train.S;
        if (!run) return notRunning;
        const saved = plans.find(p=>p.id===run.plan)?.days.find(d=>d.id===run.day)?.ex;
        if (!saved) return {none:'Not from a plan day'};
        if (!run.ex.some(one=>one.sets.some(s=>s.done))) return {none:'Nothing changes so far'};
        const rows = run.ex.flatMap(one=>{
          const {name} = train.ex(one.x), old = saved.find(e=>e.id===one.id);
          if (!old) return one.add?[[name,'added']]:[];
          const change = old.x===one.x && one.sets.some(s=>s.done) && edited(old.sets,one.sets);
          // The square has no room for the old value next to a name.
          return change?[[name,size[0]===4?change:change.split(' → ').at(-1)]]:[];
        });
        return rows.length?{rows,when:size[0]===4?'plan → now':'new values'}:{none:'Nothing changes so far'};
      }}
  ]],
  ['Next workout',[
    {id:'gym-layout', name:'Weights for the next workout', kind:'list', train:true, words:'prepare lay out plates dumbbells barbell set up kg',
      get({train,size}) {
        const next = upcoming(train), wide = size[0]===4;
        if (next.none) return next;
        const by = new Map();
        let filled = false;
        for (const one of next.day.ex) {
          const e = train.ex(one.x);
          if (e.rt!=='wr') continue;
          for (const s of one.sets) {
            const last = !s.w && s.t!=='W'?heaviest(train.sessions(one.x).at(-1)?.sets || []):0, w = s.w || last;
            filled ||= last>0;
            if (w) { const eq = e.gone?'Deleted exercise':e.eq; by.set(eq,(by.get(eq) || new Set()).add(w)); }
          }
        }
        if (!by.size) return {none:'No weights in the next workout'};
        // Weights that do not fit in one line go on in the next one.
        const rows = [...by].flatMap(([eq,weights])=>{
          const lines = [], start = (eq==='Body weight'?'Added weight':eq)+': ', room = wide?34:20;
          for (const w of [...weights].sort((a,b)=>a-b).map(typed)) lines.length && (lines.at(-1)+', '+w).length<=room?lines[lines.length-1] += ', '+w:lines.push(start+w);
          return lines.map(line=>[line+(wide?' kg':''),null]);
        });
        return {rows,when:filled?(wide?'using last weights':'kg, last weights'):wide?next.when(true):'kg, '+next.name};
      }},
    {id:'gym-fitin', name:'Next workout in 20, 40 and 60 minutes', kind:'table', train:true, words:'short on time how far hurry quick sets fit',
      get({train}) {
        const next = upcoming(train);
        if (next.none) return next;
        const all = inOrder(next.day.ex), order = all.filter(({x,s})=>!untimed(train,x,s)).map(({x,s})=>({x,rest:s.rest||0,time:setTime(train.ex(x),s)})), total = order.length;
        if (!total) return {none:all.length?'No minutes set for the cardio':'Nothing planned'};
        const took = latest(train,5,w=>w.day===next.day.id && w.dur>0 && w.ex.length && !w.ex.some(({x,sets})=>sets.some(s=>untimed(train,x,s)))).map(w=>w.dur/planTime(train,w.ex)), stretch = took.length>1?median(took):1;
        const rows = [];
        for (const limit of [20,40,60]) {
          let n = 0, spent = 0;
          while (n<total && (spent+order[n].time)*stretch<=limit*60) spent += order[n].time+order[n++].rest;
          rows.push([limit+' min',n===total?'all'+(n>1?' '+n:''):n+' of '+total,n?clip(train.ex(order[n-1].x).name,11):null]);
          if (n===total) break;
        }
        return {head:['Time','Sets','Gets to'],rows,when:total<all.length?'cardio time not set':next.name+(took.length>1?', at your pace':', as planned')};
      }},
    {id:'gym-nokit', name:'Next workout without equipment', kind:'list', train:true, words:'body weight bodyweight home travel no gym alternative instead',
      get({train,size}) {
        const next = upcoming(train), wide = size[0]===4;
        if (next.none) return next;
        const lifts = [...new Set(next.day.ex.map(one=>one.x))].map(x=>({x,e:train.ex(x)})).filter(({e})=>trains(e) && !e.gone);
        if (!lifts.length) return {none:'No lifts in the next workout'};
        const known = train.done().filter(one=>bodyOnly(one.e)).sort((a,b)=>b.sessions.length-a.sessions.length), used = new Set(lifts.filter(({e})=>bodyOnly(e)).map(({x})=>x));
        let needsBar = false;
        const rows = lifts.map(({x,e})=>{
          const same = used.has(x), [main] = e.p, id = same?x:known.find(one=>!used.has(one.id) && one.e.p.includes(main))?.id || (floor[main] || []).find(id=>!used.has(id) && !train.ex(id).gone);
          if (!id) return [e.name,'none'];
          used.add(id);
          const {name} = train.ex(id), past = train.sessions(id);
          needsBar ||= bar.test(name);
          return [name+(wide && !same?', for '+e.name:''),past.length?bestSet(past):'new'];
        });
        return {...(needsBar && {name:'Next workout with body weight and a bar'}),rows,when:rows.some(r=>!['none','new'].includes(r[1]))?(wide?next.name+', best sets':'best sets'):next.when(wide)};
      }}
  ]],
  ['Days and exercises',[
    {id:'gym-spare', name:'Workouts and days left this week', kind:'facts', train:true, words:'spare rest days time remaining missed catch up still to do',
      get({train}) {
        const {plan,week,today,log} = train;
        if (!plan) return noPlan(train);
        const days = training(plan);
        if (plan.type==='num' || !days.some(d=>d.day!=null)) return noWeekdays;
        const own = new Set(plan.days.map(d=>d.id)), first = log.find(w=>w.plan===plan.id || own.has(w.day))?.date || today, done = new Set(train.between(week,today).map(f=>f.w.day));
        const dateIn = d=>shift(week,(d.day-dateOf(week).getDay()+7)%7);
        // A day before the plan was in use was never missed.
        const due = days.filter(d=>done.has(d.id) || d.day==null || dateIn(d)>=first), left = due.filter(d=>!done.has(d.id));
        if (!left.length) return {none:due.length?'All planned workouts done':'No planned workout left'};
        const free = daysBetween(today,shift(week,6))+(log.at(-1)?.date===today?0:1), spare = free-left.length, missed = left.filter(d=>d.day!=null && dateIn(d)<today).length;
        return {cells:[[left.length,'',left.length===1?'Workout':'Workouts'],[free,'',free===1?'Day left':'Days left'],[Math.abs(spare),'',spare<0?'Too many':spare===1?'Spare day':'Spare days']],...(missed && {note:missed+' missed'})};
      }},
    {id:'gym-daylen', name:'Plan days: planned and real minutes', kind:'table', train:true, words:'how long duration length estimate time took workout',
      get({train,size}) {
        const {plan,week} = train;
        if (!plan) return noPlan(train);
        const into = d=>d.day==null?7:(d.day-dateOf(week).getDay()+7)%7, days = plan.days.map((d,i)=>({d,i})).filter(({d})=>!d.rest);
        if (plan.type!=='num') days.sort((a,b)=>into(a.d)-into(b.d));
        if (!days.some(({d})=>d.ex.length)) return {none:'No sets in the plan'};
        const lines = size[1]>2?8:4, soon = train.nextPlanned()?.day, next = days.length>lines?Math.max(0,days.findIndex(({d})=>d===soon)):0;
        const rows = [...days.slice(next),...days.slice(0,next)].slice(0,lines).map(({d,i})=>{
          const planned = planTime(train,d.ex)/60, took = median(latest(train,5,w=>w.day===d.id && w.dur>0).map(w=>w.dur/60));
          return [clip((plan.type==='num'?i+1:d.day==null?'Any':weekday(shift(week,into(d))))+' '+(d.name.trim() || 'Workout'),16),planned?duration(planned,true):null,took?duration(took,true):null];
        });
        return {head:['Day','Planned','Took'],rows,when:days.length>lines?'next '+lines+' of '+days.length+' days':'took: median of last 5'};
      }},
    {id:'gym-firsts', name:'Plan exercises you have never done', kind:'list', train:true, words:'new unknown first time try similar start weight',
      get({train,size}) {
        if (!train.plan) return noPlan(train);
        if (!train.first) return null;
        const all = [...new Set(training(train.plan).flatMap(d=>d.ex.map(one=>one.x)))].filter(x=>!train.ex(x).gone), done = new Set(train.log.flatMap(w=>w.ex.map(one=>one.x)));
        if (!all.length) return {none:'No exercises in the plan'};
        const fresh = all.filter(x=>!done.has(x)), known = train.done().filter(one=>!one.e.gone).sort((a,b)=>b.sessions.length-a.sessions.length);
        const rows = fresh.map(x=>{
          const e = train.ex(x), near = e.p.length && known.find(one=>one.e.pt===e.pt && (one.e.rt==='c')===(e.rt==='c') && one.e.p[0]===e.p[0]), w = near && heaviest(near.sessions.at(-1).sets);
          // The square has no room for two names, and a weight alone would look like the weight of this exercise.
          return size[0]<4?[e.name,null]:near?[clip(e.name,18)+', like '+near.name,w?typed(w)+' kg':null]:[e.name,'nothing like it'];
        });
        return rows.length?{rows,when:fresh.length+' of '+all.length}:{none:'All done before'};
      }},
    {id:'gym-blanks', name:'Plan exercises with blanks', kind:'list', train:true, words:'missing empty incomplete no weight reps rest time fill in',
      get({train,size}) {
        if (!train.plan) return noPlan(train);
        const by = new Map();
        for (const {ex} of training(train.plan)) ex.forEach((one,i)=>{
          const e = train.ex(one.x), {rt} = e;
          if (e.gone) return;
          const row = by.get(one.x) || {name:e.name,sets:0,blanks:0,what:new Set()};
          by.set(one.x,row);
          one.sets.forEach((s,j)=>{
            if (s.t==='W') return;
            const last = i===ex.length-1 && j===one.sets.length-1;
            // In a superset the next exercise follows without a rest, and so does a drop set.
            const none = [['wr','wd'].includes(rt) && e.eq!=='Body weight' && !s.w && 'weight',['wr','r','rd'].includes(rt) && !s.r && 'reps',(rt==='c'?!s.m:['d','rd','wd'].includes(rt) && !s.s) && 'time',rt!=='c' && !last && !one.ss && one.sets[j+1]?.t!=='D' && !s.rest && 'rest'].filter(Boolean);
            none.forEach(what=>row.what.add(what));
            row.sets += none.length?1:0;
            row.blanks += none.length;
          });
        });
        if (!by.size) return {none:'No exercises in the plan'};
        const rows = [...by.values()].filter(r=>r.sets).sort((a,b)=>b.blanks-a.blanks), text = ({what,sets,blanks})=>what.size>2?(blanks===sets*3?'all blank':count(blanks,'blank')):what.size<2 && what.has('rest')?'no rest time':'no '+[...what].join('/');
        return rows.length?{rows:rows.map(r=>[size[0]===4?clip(r.name,24)+', '+sets(r.sets):r.name,text(r)]),when:rows.length+' of '+by.size}:{none:'Nothing left blank'};
      }}
  ]]
]];
