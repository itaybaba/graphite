// The current plan next to what was really done, and what the plan is made of.
import {options} from '../options.js';
import {MUS, PATTERNS, add, count, date, dayName, daysBetween, duration, groupBy, kilos, mean, measures, percent, shift, show, weekdays} from '../tools.js';

const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const word = (x,train)=>options.lift.word(x,train).trim();
// Names of up to n letters: the short one of the app, then 1-Arm, 30°, DB and BB, then cut. No two in one widget are the same.
const brief = (ids,train,n)=>{
  const used = new Set();
  return ids.map(x=>{
    const name = word(x,train), less = name.length>n?name.replace('Single Arm','1-Arm').replace(' Degree','°').replace(/Dumbbell/g,'DB').replace(/Barbell/g,'BB'):name;
    let text = cut(less,n);
    for (let i=2;used.has(text);i++) text = cut(less,n-2)+' '+i;
    used.add(text);
    return text;
  });
};
const working = set=>set.t!=='W';
// Cardio and stretches train no muscle, the same as in the Workout tab.
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const training = plan=>plan.days.filter(d=>!d.rest && d.ex.length);
const numbered = train=>train.plan.type==='num';
const per = train=>numbered(train)?'a round':'a week';
const noPlan = train=>!train.plan?{none:'No plan chosen'}:training(train.plan).length?null:{none:'No training days in the plan'};
// Exercise → its number of sets. An exercise that stands there twice is one.
const setsBy = (list,test=working)=>{ const by = new Map(); for (const {x,sets} of list) { const n = sets.filter(test).length; if (n) by.set(x,(by.get(x)||0)+n); } return by; };
// Every exercise of the plan on every day it stands on, with its sets that are no warm-ups.
const planned = train=>training(train.plan).flatMap(day=>[...setsBy(day.ex)].map(([x,n])=>({x,n,day,e:train.ex(x)})));
const inPlan = train=>{ const by = new Map(); for (const {x,n} of planned(train)) by.set(x,(by.get(x)||0)+n); return by; };
// The workouts that came from a day of the current plan, oldest first, each with that day. since: when an exercise was first done from that day.
const followed = (train,days,plans=[train.plan])=>{
  const of = new Map(plans.flatMap(training).map(d=>[d.id,d])), from = days?shift(train.today,1-days):'', since = new Map();
  const list = train.log.filter(w=>of.has(w.day)).map(w=>{
    for (const {x} of w.ex) if (!since.has(w.day+'|'+x)) since.set(w.day+'|'+x,w.date);
    return {w,day:of.get(w.day),since};
  });
  return list.filter(({w})=>w.date>=from);
};
// Planned sets and how many of them were done. More than planned does not count. What was added to the plan after a workout was not planned in it.
const kept = ({w,day,since},test)=>{
  const done = setsBy(w.ex,test);
  return [...setsBy(day.ex,test)].map(([x,n],at)=>({x,at,planned:n,done:Math.min(n,done.get(x)||0)})).filter(({x})=>!(since.get(w.day+'|'+x)>w.date));
};
const share = list=>{ const all = add(list,one=>one.planned); return all?add(list,one=>one.done)/all:null; };

// What the plan writes down for one day: a number, or null when a target is missing.
const written = (sets,field,wanted=()=>true)=>sets.filter(wanted).reduce((all,one)=>all==null || !one[field]?null:all+one[field],0);
const setsOf = (day,train)=>day.ex.flatMap(({x,sets})=>sets.filter(working).map(s=>({...s,e:train.ex(x),load:s.w>0 && s.r>0?s.w*s.r:0})));
const cardio = s=>s.e.rt==='c';
const targets = {
  workouts:()=>1, sets:sets=>sets.length, reps:sets=>written(sets,'r',s=>!['c','d','wd'].includes(s.e.rt)),
  volume:sets=>written(sets,'load',s=>s.e.rt==='wr' && trains(s.e) && (s.w>0 || s.e.eq!=='Body weight')),
  time:()=>null, cardio:sets=>written(sets,'m',cardio), distance:sets=>written(sets,'km',cardio), burned:sets=>written(sets,'kc',cardio)
};
// A day without a target takes the average of the last three workouts from it that have the amount.
function goalOf(train,key) {
  const facts = train.facts();
  let goal = 0, usual = 0, left = 0;
  for (const day of training(train.plan)) {
    let n = targets[key](setsOf(day,train));
    if (n==null) {
      n = mean(facts.filter(f=>f.w.day===day.id && f[key]>0).slice(-3).map(f=>f[key]));
      if (n==null) left++; else usual++;
    }
    goal += n || 0;
  }
  return {goal,usual,left};
}
const inWords = (key,n)=>key==='time' || key==='cardio'?duration(n):(key==='volume'?kilos(n):show(n))+(measures[key].unit && ' '+measures[key].unit);

const parts = [['Before 12:00',0,12],['12:00–17:00',12,17],['From 17:00',17,24]];
const patterns = {'Squat / Lunge Pattern':'Squat and lunge','Hinge Pattern':'Hinge','Horizontal Push':'Horizontal push','Vertical Push':'Vertical push','Horizontal Pull':'Horizontal pull','Vertical Pull':'Vertical pull',
  'Rotate / Twist':'Rotate and twist','Anti-Rotate':'Resist rotation','Locomotion':'Walk, run, cycle','Jump / Land':'Jump and land','Olympic Lift':'Olympic lift','Isolation':'Isolation','Joint Action':'Joint action','Stretch / Mobility':'Stretching'};
const place = n=>n+(['th','st','nd','rd'][n] || 'th');

export default ['Plan',[
  ['Planned and done',[
    {id:'plan-last', name:'Sets done in your last plan workout', kind:'lanes', train:true, words:'latest missing planned against skipped exercises finished complete',
      get({train}) {
        const last = followed(train,0,train.S.plans).findLast(one=>setsBy(one.day.ex).size);
        if (!last) return train.first?{none:'No plan workouts yet'}:null;
        const all = kept(last).sort((a,b)=>(b.planned-b.done)-(a.planned-a.done)), rows = all.slice(0,4), names = brief(rows.map(r=>r.x),train,18), {date:on} = last.w;
        const day = on.slice(0,4)===train.today.slice(0,4)?date(on,train.today):dayName(on,{month:'short',year:'numeric'});
        return {rows:rows.map((r,i)=>({name:names[i],value:r.done/r.planned,text:r.done+' of '+r.planned})), full:1, note:day+(all.length>4?', +'+(all.length-4)+' more':'')};
      }},
    {id:'plan-done', name:'{Total} this week against plan', kind:'lanes', asks:{measure:0}, train:true, words:'planned done target progress weekly',
      get({train,of}) {
        if (noPlan(train)) return noPlan(train);
        const key = of.measure, {goal,usual,left} = goalOf(train,key), value = train.thisWeek(key);
        if (!goal) return {none:'No '+measures[key].name.toLowerCase()+(left?' in plan workouts':' in the plan')};
        return {rows:[{name:'Done',value,text:value==null?'—':inWords(key,value)},{name:numbered(train)?'One round':'Planned',value:goal,text:inWords(key,goal),now:false}],
          ...(left?{note:count(left,'plan day')+' not known'}:usual?{note:'by recent workouts'}:{})};
      }},
    {id:'plan-warm', name:'Warm-ups done, {days}', kind:'track', asks:{days:[30,7,90,180,365]}, train:true, words:'warmup sets planned skipped',
      get({train,of}) {
        // A tile with one number has no room for a reason but its name.
        const why = noPlan(train);
        if (why) return {...why,name:'Warm-ups: '+why.none.toLowerCase()};
        const warm = set=>set.t==='W';
        if (!training(train.plan).some(d=>setsBy(d.ex,warm).size)) return {none:'No warm-ups in the plan',name:'No warm-up sets in your plan'};
        const done = followed(train,of.days), all = done.flatMap(one=>kept(one,warm)), sets = add(all,one=>one.planned);
        return sets?{value:add(all,one=>one.done), unit:'of '+show(sets), note:'planned', share:share(all)}:{none:'Nothing planned',name:done.length?'No warm-ups planned, '+of.days+' days':'No plan workouts in '+of.days+' days'};
      }},
    {id:'plan-position', name:'Planned sets done by exercise order', kind:'rows', train:true, words:'where stop short skip end last first position',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const last = followed(train).slice(-20), at = [];
        if (last.length<3) return {none:'Not enough plan workouts yet'};
        for (const one of last) for (const k of kept(one)) (at[Math.min(k.at,6)] ??= []).push(k);
        return at.length<2?{none:'One exercise a day in the plan'}:{rows:at.map((list,i)=>{ const n = share(list); return {name:i===6?'7th and later':place(i+1)+' exercise',value:n,text:percent(n*100)}; }), full:1, note:'last '+last.length+' plan workouts'};
      }},
    {id:'plan-daypart', name:'Planned sets done by time of day', kind:'lanes', train:true, words:'morning afternoon evening finished complete start hour',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const all = followed(train,180).filter(({w})=>w.at>0), hour = ({w})=>new Date(w.at).getHours();
        const rows = parts.map(([name,from,to])=>{
          const some = all.filter(one=>hour(one)>=from && hour(one)<to), n = some.length<2?null:share(some.flatMap(one=>kept(one)));
          return {name,value:n,text:n==null?'—':percent(n*100)+(size[0]>2?', '+count(some.length,'workout'):'')};
        });
        return rows.some(r=>r.value!=null)?{rows,full:1,note:'180 days'}:{none:'Not enough plan workouts yet'};
      }},
    {id:'plan-rounds', name:'Days to get through the whole plan', kind:'pins', train:true, words:'rounds cycle complete every workout how long',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const days = training(train.plan).length, rounds = [];
        if (days<2) return {none:'The plan has one training day'};
        let start = null, seen = new Set();
        for (const {w} of followed(train)) {
          start ??= w.date;
          seen.add(w.day);
          if (seen.size===days) { rounds.push(daysBetween(start,w.date)+1); start = null; seen = new Set(); }
        }
        const shown = rounds.slice(-8);
        return shown.length?{value:shown.at(-1), unit:shown.at(-1)===1?'day':'days', when:'last time', points:shown.map((value,i)=>({value,now:i===shown.length-1}))}:{none:'Not every plan day done yet'};
      }}
  ]],
  ['Changes and notes',[
    {id:'plan-swaps', name:'What you do instead', kind:'list', train:true, words:'swap replace substitute other exercise skipped alternative',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const all = followed(train,90), pairs = new Map();
        if (!all.length) return {none:'No plan workouts in 90 days'};
        for (const one of all) {
          const done = setsBy(one.w.ex), plan = setsBy(one.day.ex), missing = kept(one).filter(k=>!k.done && trains(train.ex(k.x))).map(k=>k.x);
          for (const x of done.keys()) {
            if (plan.has(x) || !trains(train.ex(x))) continue;
            const i = missing.findIndex(m=>train.ex(m).p.some(muscle=>train.ex(x).p.includes(muscle)));
            if (i<0) continue;
            const [from] = missing.splice(i,1), key = from+'|'+x, pair = pairs.get(key) || {from,to:x,n:0};
            pair.n++;
            pairs.set(key,pair);
          }
        }
        const rows = [...pairs.values()].sort((a,b)=>b.n-a.n), times = n=>count(n,'time');
        if (!rows.length) return {none:'No exercise swapped in 90 days'};
        // Two names do not fit in the small tile. It says only what was done instead.
        if (size[0]===2) return {rows:[...groupBy(rows,r=>r.to)].map(([x,list])=>[word(x,train),add(list,r=>r.n)]).sort((a,b)=>b[1]-a[1]).map(([name,n])=>[name,times(n)]), when:'90 days'};
        const ids = [...new Set(rows.flatMap(r=>[r.from,r.to]))], names = brief(ids,train,20), name = x=>names[ids.indexOf(x)];
        return {rows:rows.map(r=>[name(r.to)+' for '+name(r.from),times(r.n)]), when:'90 days'};
      }},
    {id:'plan-order', name:'Exercises you move up or back', kind:'list', train:true, words:'order earlier later first last place sequence',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const moves = new Map();
        for (const {w,day} of followed(train)) {
          const done = [...setsBy(w.ex).keys()], plan = [...setsBy(day.ex).keys()].filter(x=>done.includes(x)), order = done.filter(x=>plan.includes(x));
          if (plan.length>1) plan.forEach((x,i)=>moves.set(x,[...(moves.get(x) || []),order.indexOf(x)-i]));
        }
        const known = [...moves].filter(([,list])=>list.length>=3).map(([x,list])=>[x,mean(list.slice(-10))]);
        if (!known.length) return {none:'Not enough plan workouts yet'};
        const rows = known.filter(([,n])=>Math.abs(n)>=.5).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
        return rows.length?{rows:rows.map(([x,n])=>[word(x,train),show(+Math.abs(n).toFixed(1))+(n>0?' later':' earlier')]), when:size[0]===2?'places':'places, last 10 workouts'}:{none:'Mostly in the planned order'};
      }}
  ]],
  ['Muscles and sets',[
    {id:'plan-body', name:'Muscles your plan covers', kind:'body', train:true, words:'trained missing reached figure weak gaps',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const main = {}, helped = new Set();
        for (const {n,e} of planned(train)) if (trains(e)) { for (const m of e.p) main[m] = (main[m]||0)+n; e.s.forEach(m=>helped.add(m)); }
        const top = Math.max(0,...Object.values(main)), lit = Object.fromEntries([...[...helped].map(m=>[m,1]),...Object.entries(main).map(([m,n])=>[m,n>=top/2?3:2])]);
        if (!Object.keys(lit).length) return {none:'No muscles in the plan'};
        const missing = Object.keys(MUS).filter(m=>!lit[m]).map(m=>MUS[m]);
        if (!missing.length) return {lit,note:'all 20 muscles'};
        const room = size[0]>2?26:18, some = n=>'Missing: '+missing.slice(0,n).join(', ')+(n<missing.length?' +'+(missing.length-n):'');
        let n = missing.length;
        while (n>1 && some(n).length>room) n--;
        return {lit,note:some(n).length>room?'Missing: '+count(missing.length,'muscle'):some(n)};
      }},
    {id:'plan-spacing', name:'Shortest gap per muscle in the plan', kind:'list', train:true, words:'days between rest recovery twice a week frequency spacing',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const round = numbered(train), long = round?train.plan.days.length:7, first = weekdays.indexOf(train.weekStart), at = new Map();
        for (const {day,e} of planned(train)) {
          if (!trains(e) || (!round && day.day==null)) continue;
          const n = round?train.plan.days.indexOf(day):(day.day-first+7)%7;
          for (const m of e.p) at.set(m,(at.get(m) || new Set()).add(n));
        }
        const label = n=>round?n+1:weekdays[(n+first)%7].slice(0,3);
        const rows = [...at].filter(([,set])=>set.size>1).map(([m,set])=>{
          const days = [...set].sort((a,b)=>a-b), gaps = days.map((n,i)=>{ const next = days[(i+1)%days.length]; return {n,next,gap:(next-n+long)%long}; });
          return {m,...gaps.reduce((a,b)=>b.gap<a.gap?b:a)};
        }).sort((a,b)=>a.gap-b.gap || a.n-b.n);
        const text = ({n,next,gap})=>{ const wide = (round?'Day ':'')+label(n)+'–'+label(next)+', '+count(gap,'day'); return size[0]===2 || wide.length>16?count(gap,'day'):wide; };
        return rows.length?{rows:rows.map(r=>[MUS[r.m],text(r)])}:{none:'No muscle on two '+(round?'plan days':'weekdays')};
      }},
    {id:'plan-reps', name:'Rep ranges in the plan', kind:'lanes', train:true, words:'heavy light low high strength split sets',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const n = [0,0,0,0];
        let open = 0;
        for (const s of training(train.plan).flatMap(d=>setsOf(d,train))) {
          if (['c','d','wd'].includes(s.e.rt)) n[3]++; else if (s.r>0) n[s.r<6?0:s.r<13?1:2]++; else if (s.s || s.m || s.km) n[3]++; else open++;
        }
        const all = add(n);
        return all?{rows:['1–5 reps','6–12 reps','13 or more reps','Timed or cardio'].map((name,i)=>({name,value:n[i],text:count(n[i],'set')})), note:open?count(open,'set')+' without target':count(all,'set')+' '+per(train)}:{none:'No sets with a target'};
      }},
    {id:'plan-patterns', name:'Movement patterns in the plan', kind:'rows', train:true, words:'push pull squat hinge balance sets',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const by = new Map(PATTERNS.map(p=>[p,0]));
        for (const {n,e} of planned(train)) if (!e.gone) by.set(e.pt,(by.get(e.pt)||0)+n);
        const rows = [...by].sort((a,b)=>b[1]-a[1]), more = rows.slice(7).filter(([,n])=>n).length;
        return rows[0][1]?{rows:rows.slice(0,7).map(([p,n])=>({name:patterns[p] || cut(p,18),value:n,text:show(n)})), note:'sets '+per(train)+(more?', +'+more+' more':'')}:{none:'No movement patterns in the plan'};
      }}
  ]],
  ['Exercises and goals',[
    {id:'plan-about', name:'Your plan', kind:'list', train:true, words:'current goal level training days weeks started name',
      get({train,size}) {
        const {plan} = train;
        if (!plan) return noPlan(train);
        const first = train.log.find(w=>w.plan===plan.id)?.date, days = first && daysBetween(first,train.today), n = training(plan).length, small = size[0]===2;
        return {name:plan.name.trim()?'Your plan: '+cut(plan.name.trim(),29):'Your plan', rows:[['Goal',plan.goal],['Level',plan.level],[small?'Days':'Training days',n+' '+per(train)],
          ['Started',!first?'Not yet':days<7?(days?count(days,'day')+' ago':'Today'):small?show(Math.floor(days/7))+' wk ago':count(Math.floor(days/7),'week')+' ago']]};
      }},
    {id:'plan-twice', name:'Exercises on more than one plan day', kind:'list', train:true, words:'repeat repeated twice same often',
      get({train,size}) {
        if (noPlan(train)) return noPlan(train);
        const first = weekdays.indexOf(train.weekStart), round = numbered(train), order = d=>round?train.plan.days.indexOf(d):d.day==null?7:(d.day-first+7)%7;
        const rows = [...groupBy(planned(train),one=>one.x)].filter(([,list])=>list.length>1).map(([x,list])=>({x,days:list.map(one=>one.day).sort((a,b)=>order(a)-order(b)),n:add(list,one=>one.n)}))
          .sort((a,b)=>b.days.length-a.days.length || b.n-a.n);
        const text = ({days,n})=>{
          const all = (round?'Day ':'')+days.map(d=>round?order(d)+1:d.day==null?'Any':weekdays[d.day].slice(0,3)).join('+'), sets = ', '+count(n,'set'), some = days.length+' days';
          return size[0]===2?(all.length>8?some:all):(all+sets).length>16?some+sets:all+sets;
        };
        return rows.length?{rows:rows.map(r=>[word(r.x,train),text(r)])}:{none:'No exercise is repeated'};
      }},
    {id:'plan-favs', name:'Favorites in your plan', kind:'checks', train:true, words:'favourites favourite exercises starred missing',
      get({train}) {
        const favs = [...new Set(train.S.favs)].filter(x=>!train.ex(x).gone);
        if (!favs.length) return {none:'No favorite exercises'};
        if (noPlan(train)) return noPlan(train);
        const have = new Set(training(train.plan).flatMap(d=>d.ex.map(e=>e.x))), ids = [...favs.filter(x=>have.has(x)),...favs.filter(x=>!have.has(x))].slice(0,12), names = brief(ids,train,16);
        return {value:favs.filter(x=>have.has(x)).length, unit:'of '+favs.length, items:ids.map((x,i)=>[names[i],have.has(x)])};
      }},
    {id:'plan-goals', name:'Plan sets for your 1RM goals', kind:'list', train:true, words:'one rep max target lifts strength work',
      get({train,size}) {
        const goals = Object.keys(train.S.goals).filter(x=>!train.ex(x).gone);
        if (!goals.length) return {none:'No 1RM goals set'};
        if (noPlan(train)) return noPlan(train);
        const sets = inPlan(train), open = goals.filter(x=>!(train.lift(x).record?.w>=train.S.goals[x])).map(x=>[x,sets.get(x) || 0]).sort((a,b)=>a[1]-b[1]);
        return open.length?{rows:open.map(([x,n])=>[word(x,train),n || size[0]===2?count(n,'set'):'not in the plan']), when:per(train)}:{none:'All 1RM goals reached'};
      }}
  ]]
]];
