// One exercise over time: how often it comes, how its sets go, the rest between them, and what it was before.
import {add, count, date, dateOf, dayName, daysBetween, duration, kilos, mean, median, monthOf, percent, shift, show, typed} from '../tools.js';

const never = {none:'Not done yet'}, few = {none:'Not enough sessions yet'}, noReps = {none:'Needs reps'};
const top = list=>list.reduce((best,n)=>Math.max(best,n||0),0);
const tenth = n=>+n.toFixed(1);
const signed = (n,unit)=>(n>0?'+':n<0?'−':'')+typed(Math.abs(n))+' '+unit;
// 0 is this week, -1 the week before.
const weekNo = (train,day)=>Math.floor(daysBetween(train.week,day)/7);
// What the best set of an exercise is judged by: its weight if it has one, otherwise reps, seconds, distance or minutes.
const tops = {w:'Heaviest, kg', r:'Most reps', s:'Longest set', km:'Farthest', m:'Longest time'};
const judged = sets=>Object.keys(tops).find(key=>sets.some(set=>set[key]>0));
const setText = (set,key='w')=>!set?null:key==='w' && set.w>0?typed(set.w)+(set.r>0?' × '+typed(set.r):' kg'):key==='w'?setText(set,judged([set]) || 'none')
  :!(set[key]>0)?null:key==='r'?typed(set.r)+(set.r===1?' rep':' reps'):typed(set[key])+' '+{s:'s',km:'km',m:'min'}[key];
const topSet = (sets,key)=>sets.filter(set=>set[key]>0).reduce((best,set)=>!best || set[key]>best[key] || (key==='w' && set.w===best.w && (set.r||0)>(best.r||0))?set:best,null);
const allSets = sessions=>sessions.flatMap(s=>s.sets);
const counted = sessions=>sessions.some(s=>s.sets.some(set=>set.r>0));
const monthsBack = (day,n)=>{
  const at = +day.slice(0,4)*12+ +day.slice(5,7)-1-n, first = m=>Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0')+'-01', last = shift(first(at+1),-1);
  return +day.slice(8)>+last.slice(8)?last:first(at).slice(0,8)+day.slice(8);
};
const clock = seconds=>{ const s = Math.round(seconds); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };

export default ['Exercises',[
  ['How often',[
    {id:'lifth-streak', name:'{Exercise} weeks in a row', kind:'facts', asks:{lift:0}, train:true, words:'streak longest current run consistency',
      get({train,of}) {
        if (!train.first) return null;
        const weeks = new Set(train.sessions(of.lift).map(s=>weekNo(train,s.date)));
        let now = weeks.has(0)?1:0, best = 0, run = 0, before = null;
        for (let k=-1;weeks.has(k);k--) now++;
        for (const k of weeks) { run = before===k-1?run+1:1; before = k; best = Math.max(best,run); }
        return {cells:[[now,undefined,'Now'],[best,undefined,'Longest'],[weeks.size,undefined,'Weeks in all']]};
      }},
    {id:'lifth-missed', name:'Weeks without {exercise}', kind:'stack', asks:{lift:0}, train:true, words:'missed skipped how often 12 weeks',
      get({train,of,size}) {
        const own = train.sessions(of.lift);
        if (!own.length) return never;
        const from = Math.max(-12,weekNo(train,own[0].date)), n = -from;
        if (n<2) return {none:'Not enough weeks yet'};
        const inside = list=>new Set(list.map(s=>weekNo(train,s.date)).filter(k=>k>=from && k<0)).size;
        const having = inside(own), any = inside(train.between(shift(train.week,7*from),shift(train.week,-1)));
        return {parts:[{key:'With it',value:having},{key:'Other workouts',value:any-having},{key:'No workout',value:n-any}], note:show(n-having)+(size[1]>1?' of last ':' of ')+n};
      }},
    {id:'lifth-gaps', name:'Days between {exercise}', kind:'range', asks:{lift:0}, train:true, words:'gap break rest days frequency shortest longest usual',
      get({train,of,size}) {
        const from = shift(train.today,-364), days = [...new Set(train.sessions(of.lift).map(s=>s.date))].filter(day=>day>=from);
        if (days.length<3) return train.sessions(of.lift).length?few:never;
        const gaps = days.slice(1).map((day,i)=>({n:daysBetween(days[i],day),from:days[i],to:day}));
        const long = gaps.reduce((a,b)=>b.n>=a.n?b:a), low = Math.min(...gaps.map(g=>g.n)), usual = median(gaps.map(g=>g.n));
        return {value:usual, unit:usual===1?'day':'days', when:'usual, past year', at:long.n>low?(usual-low)/(long.n-low):.5,
          low:size[0]>2?'Shortest '+low:count(low,'day'), high:size[0]>2?'Longest '+long.n+', '+dayName(long.from)+' – '+dayName(long.to):count(long.n,'day')};
      }},
    {id:'lifth-phases', name:'{Exercise} on and off', kind:'list', asks:{lift:0}, train:true, words:'phases periods stretches breaks history months',
      get({train,of,size}) {
        const own = train.sessions(of.lift), found = [];
        if (!own.length) return never;
        for (const {date:day} of own) {
          const last = found.at(-1);
          if (last && daysBetween(last.to,day)<=28) { last.to = day; last.n++; } else found.push({from:day,to:day,n:1});
        }
        const month = day=>dayName(day,{month:'short',year:'numeric'});
        // The small tile has no room for both ends.
        if (size[0]===2) return {when:'start and sessions', rows:found.reverse().map(({from,n})=>[month(from),n])};
        const goesOn = day=>daysBetween(day,train.today)<=28, whole = found.length===1 && goesOn(found[0].to);
        return {when:whole?'no break over 4 weeks':'a break is over 4 weeks', rows:found.reverse().map(({from,to,n})=>
          [month(from)+(goesOn(to)?' – now':monthOf(from)===monthOf(to)?'':' – '+month(to)),count(n,'session')])};
      }},
    {id:'lifth-next', name:'Next {exercise}', kind:'text', asks:{lift:0}, train:true, words:'plan planned upcoming when schedule',
      get({train,of,size}) {
        const {plan,today} = train, has = d=>!d.rest && d.ex.some(e=>e.x===of.lift), strip = size[0]>2, title = (when,d)=>({title:when+(d?.name.trim()?', '+d.name.trim():'')});
        if (!plan) return {none:'No active plan'};
        if (!plan.days.some(has)) return {none:'Not in your plan'};
        if (plan.type==='num') {
          const turn = plan.days.indexOf(train.nextPlanned()?.day), ahead = plan.days.map((_,i)=>plan.days[(turn+i)%plan.days.length]).filter(d=>!d.rest), n = ahead.findIndex(has);
          return title(n?'After '+count(n,'workout'):'Next workout',strip?ahead[n]:null);
        }
        for (let i=0;i<=7;i++) {
          const day = shift(today,i), d = plan.days.find(d=>d.day===dateOf(day).getDay() && has(d) && (i || !train.doneToday(d)));
          if (d) return title(i===0?'Today':i===1?'Tomorrow':i===7?'In 7 days':dayName(day,{weekday:strip?'long':'short'}),d);
        }
        const free = plan.days.find(d=>d.day==null && has(d));
        return free?title('Any day',free):null;
      }}
  ]],
  ['Sets and reps',[
    {id:'lifth-topsets', name:'{Exercise} sets at top weight', kind:'pins', asks:{lift:0}, train:true, words:'heaviest working top sets last 10',
      get({train,of}) {
        const own = train.sessions(of.lift);
        if (!own.length) return never;
        const list = own.map(({sets})=>{ const w = top(sets.map(set=>set.w)); return {w,n:sets.filter(set=>set.w===w).length}; }).filter(s=>s.w>0).slice(-10), last = list.at(-1);
        if (!last) return {none:'Needs weights'};
        return {value:last.n, unit:last.n===1?'set':'sets', when:'last time at '+typed(last.w)+' kg', points:list.map((s,i)=>({value:s.n,now:i===list.length-1}))};
      }}
  ]],
  ['Rest and results',[
    {id:'lifth-restkept', name:'{Exercise} reps kept by rest time', kind:'lanes', asks:{lift:0}, train:true, words:'pause next set share same weight recovery',
      get({train,of,size}) {
        const own = train.sessions(of.lift);
        if (!counted(own)) return own.length?noReps:never;
        const bands = [['Under 1 min',[]],['1:00–1:59 min',[]],['2:00–2:59 min',[]],['3 min or more',[]]];
        for (const {done} of train.between(shift(train.today,-179),train.today)) for (const {x,sets} of done) if (x===of.lift) sets.forEach((set,i)=>{
          const next = sets[i+1];
          if (next && set.rest>0 && set.r>0 && next.r>0 && (set.w||0)===(next.w||0)) bands[Math.min(3,Math.floor(set.rest/60))][1].push(next.r/set.r*100);
        });
        const rows = bands.filter(([,list])=>list.length>=5).map(([name,list])=>({name,value:mean(list),text:percent(mean(list))}));
        return rows.length>1?{note:size[0]>2?'in the next set, 180 days':'next set, 180 days',rows}:{none:'Not enough to compare'};
      }}
  ]],
  ['Better or worse',[
    {id:'lifth-total', name:'{Exercise}, all time', kind:'facts', asks:{lift:0}, train:true, words:'lifetime total sessions sets reps volume kg lifted',
      get({train,of}) {
        const own = train.sessions(of.lift), sets = allSets(own), sum = key=>add(sets,set=>set[key]);
        if (!own.length) return never;
        const kg = add(own,s=>s.volume), reps = sum('r'), seconds = sum('s')+sum('m')*60, km = sum('km');
        const cells = [[own.length,undefined,'Workouts'],[sets.length,undefined,'Sets']];
        if (reps) cells.push([reps,undefined,'Reps']);
        if (kg) cells.push([kg<1000?kilos(kg):kg,undefined,'kg lifted']);
        if (seconds) cells.push([duration(seconds/60,true),undefined,'Time']);
        if (km) cells.push([tenth(km),undefined,'km']);
        if (cells.length<3) cells.push([null,undefined,'Reps']);
        return {cells:cells.slice(0,4)};
      }},
    {id:'lifth-years', name:'{Exercise} year by year', kind:'table', asks:{lift:0}, train:true, words:'years history sessions sets heaviest yearly',
      get({train,of,size}) {
        const own = train.sessions(of.lift);
        if (!own.length) return never;
        const key = judged(allSets(own)), last = +train.today.slice(0,4), n = last-own[0].date.slice(0,4)+1, shown = Math.min(n,size[1]>2?5:4);
        const [head,when] = {w:['Heaviest','kg'],r:['Most reps'],s:['Longest','seconds'],km:['Farthest','km'],m:['Longest','minutes']}[key] || ['Best set'];
        return {when, head:['Year','Sessions','Sets',head], rows:Array.from({length:shown},(_,i)=>{
          const year = String(last-i), list = own.filter(s=>s.date.startsWith(year)), best = topSet(allSets(list),key);
          return [year,list.length,add(list,s=>s.sets.length),best && typed(best[key])];
        })};
      }},
    {id:'lifth-firstnow', name:'{Exercise}, first time and now', kind:'table', asks:{lift:0}, train:true, words:'start beginning latest progress compare then',
      get({train,of}) {
        const own = train.sessions(of.lift);
        if (!own.length) return never;
        const list = own.length>1?[own[0],own.at(-1)]:own, sets = allSets(list), key = judged(sets), has = field=>sets.some(set=>set[field]>0);
        const row = (name,value)=>[name,...list.map(value)], sum = (s,field)=>add(s.sets,set=>set[field]) || null;
        const rows = [row('Sets',s=>s.sets.length)];
        if (key) rows.unshift(row(tops[key],s=>setText(topSet(s.sets,key),key)));
        if (has('r')) rows.push(row('Reps',s=>sum(s,'r')));
        if (add(list,s=>s.volume)) rows.push(row('Lifted',s=>s.volume?kilos(s.volume)+' kg':null));
        else if (has('s') || has('m')) rows.push(row('Total time',s=>{ const seconds = add(s.sets,set=>(set.s||0)+(set.m||0)*60); return seconds?clock(seconds)+' min':null; }));
        return {head:['Date',...list.map(s=>date(s.date,train.today))], rows, when:own.length>1?undefined:'only once so far'};
      }},
    {id:'lifth-ago', name:'{Exercise} back then', kind:'table', asks:{lift:0}, train:true, words:'months ago year ago history compare heaviest',
      get({train,of}) {
        const own = train.sessions(of.lift);
        if (!own.length) return never;
        const found = [1,3,6,12].map(n=>{
          const point = monthsBack(train.today,n);
          let near = null, away = 15;
          for (const s of own) { const off = Math.abs(daysBetween(point,s.date)); if (off<away || (near && off===away)) { near = s; away = off; } }
          return [n,near];
        }), key = judged(allSets(found.flatMap(([,s])=>s || [])));
        if (!key) return {none:'Nothing 1, 3, 6 or 12 months ago'};
        return {head:['Ago',tops[key],'Date'], rows:found.map(([n,s])=>[count(n,'month'),s && setText(topSet(s.sets,key),key),s && dayName(s.date)])};
      }},
    {id:'lifth-live', name:'{Exercise} now and last time', kind:'table', asks:{lift:0}, train:true, words:'running workout live compare current set',
      get({train,of,size}) {
        const mine = train.S.run?.ex.filter(e=>e.x===of.lift);
        if (!mine?.length) return {none:'Starts when you do it'};
        const now = mine.flatMap(e=>e.sets).filter(set=>set.done && set.t!=='W'), last = train.sessions(of.lift).at(-1), before = last?.sets.slice(0,now.length) || [];
        if (!now.length) return {none:'No set done yet'};
        const both = [...now,...before], sum = (sets,of)=>add(sets,of), more = of=>+(sum(now,of)-sum(before,of)).toFixed(2), reps = more(set=>set.r), kg = more(set=>(set.w||0)*(set.r||0));
        const weighted = both.some(set=>set.w>0), parts = [...(both.some(set=>set.r>0)?[signed(reps,Math.abs(reps)===1?'rep':'reps')]:[]),...(both.some(set=>set.w>0 && set.r>0)?[signed(kg,'kg lifted')]:[])];
        return {when:!last?'first time':parts.join(', ') || undefined, head:['Set',...['Now','Last time'].map(h=>weighted?h+', kg':h)], rows:now.map((set,i)=>[String(i+1),setText(set),setText(before[i])]).slice(size[1]>2?-8:-4)};
      }}
  ]]
]];
