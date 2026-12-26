// One exercise: what to lift next, its records, and how the estimated max moves.
import {count, date, dayName, daysBetween, exact, mean, oneRep, oneRepMax, percent, range, shift, show, typed, weekday} from '../tools.js';
import {fill} from '../options.js';

const NONE = {none:'No weighted sets yet'}, LIGHT = {none:'Your saved weights are too light'}, counts = [1,2,3,4,5,6,7,8,9,10,11,12];
const top = (list,of)=>list.reduce((best,one)=>Math.max(best,of(one)),0);
const weighed = s=>s.sets.filter(set=>set.w>0 && set.r>0);
const heaviest = s=>top(weighed(s),set=>set.w);
// The sessions with weight and reps, oldest first. Warm-ups are already left out.
const lifted = (train,of)=>train.sessions(of.lift).filter(s=>s.max>0);
const reps = n=>show(n)+(n===1?' rep':' reps');
const signed = n=>{ const v = exact(n); return (v>0?'+':'')+(Math.abs(v)>=.05?typed(+v.toFixed(1)):show(v)); };
// The best estimate of 90 days, as in the Workout tab. Without one it is that of the latest session.
function current(train,of) {
  const max = train.lift(of.lift).max, last = lifted(train,of).at(-1);
  return max?{max,from:'90 days'}:last?{max:last.max,from:date(last.date,train.today)}:null;
}
// The weight for n reps with this max, and the fewest reps that come out above it.
const weightFor = (max,n)=>exact(n===1?max:max/(1+n/30));
const repsOver = (w,max)=>{ let n = 1; while (n<100 && exact(oneRepMax({w,r:n}))<=exact(max)) n++; return n; };
// The weights ticked for this equipment in the Workout tab. With none ticked, the steps its plus and minus keys take.
function rack(train,of) {
  const {eq} = train.ex(of.lift), on = train.S.weights[eq]?.on, saved = on && [...on].sort((a,b)=>a-b);
  if (saved) return {over:w=>saved.find(v=>v>w+.001), under:w=>saved.findLast(v=>v<w-.001), low:saved[0], high:saved.at(-1)};
  const step = w=>eq==='Dumbbell'?w<10?1:2:eq==='Kettlebell'?4:2.5, low = {Barbell:20,'EZ bar':10,Kettlebell:4,Dumbbell:1}[eq] || 2.5;
  return {low, high:Infinity,
    over:w=>{ const s = step(w+.001); return Math.max(low,(Math.floor((w+.001)/s)+1)*s); },
    under:w=>{ const s = step(w-.001), v = (Math.ceil((w-.001)/s)-1)*s; return v>=low?v:undefined; }};
}
const atLeast = (r,w)=>r.over(w-.002), atMost = (r,w)=>r.under(w+.002);
// Nothing when the weight lies outside what there is.
function nearest(r,w) {
  if (w<r.low-1.25 || w>r.high+1.25) return null;
  const a = atMost(r,w), b = atLeast(r,w);
  return a==null?b:b==null || w-a<b-w?a:b;
}
const kg = w=>w==null?null:typed(w)+' kg';
// Eight rows as two columns of four, so the flat tile shows all of them.
const paired = (head,rows)=>({head:[...head,...head],rows:rows.slice(0,4).map((row,i)=>[...row,...rows[i+4]])});
// The heaviest weight really lifted for exactly n reps, and the day it was first lifted.
function records(list) {
  const by = new Map();
  for (const s of list) for (const {w,r} of weighed(s)) if (counts.includes(r) && !(by.get(r)?.w>=w)) by.set(r,{w,day:s.date});
  return by;
}
// Each session of a year as a share of the best in the 90 days up to it. Without an earlier one in those days there is nothing to compare with.
function strength(train,of) {
  const list = lifted(train,of), from = shift(train.today,-364), found = [];
  list.forEach((s,i)=>{
    if (s.date<from) return;
    const since = shift(s.date,-89);
    let best = 0;
    for (let k=i-1;k>=0 && list[k].date>=since;k--) best = Math.max(best,list[k].max);
    if (best) found.push({s,share:s.max/Math.max(best,s.max)*100});
  });
  return found;
}
const lift = {lift:0};

export default ['Exercises',[
  ['Weights to use',[
    {id:'lift-repmax', name:'{Exercise} rep max table', kind:'table', asks:lift, train:true, words:'1rm estimated how much can i lift calculator',
      get({train,of,size}) {
        const now = current(train,of);
        if (!now) return NONE;
        const head = ['Reps','Weight'], rows = [1,2,3,5,6,8,10,12].map(n=>[String(n),oneRep(weightFor(now.max,n))+' kg']);
        return {...(size[1]>2?{head,rows}:paired(head,rows)),when:'estimated, '+now.from};
      }},
    {id:'lift-percent', name:'{Exercise} weights by percent', kind:'table', asks:lift, train:true, words:'percentage of 1rm max training load',
      get({train,of,size}) {
        const now = current(train,of);
        if (!now) return NONE;
        const r = rack(train,of), rows = [95,90,85,80,75,70,65,60].map(p=>[p+'%',oneRep(now.max*p/100)+' kg',kg(nearest(r,now.max*p/100))]);
        if (!rows.some(row=>row[2])) return now.max<r.low?{none:'Lighter than your lightest weight'}:LIGHT;
        return {...(size[1]>2?{head:['Of max','Exact','Closest'],rows}:paired(['Of max','Closest'],rows.map(([p,,w])=>[p,w]))),when:'max '+oneRep(now.max)+' kg, '+now.from};
      }},
    {id:'lift-next', name:'To beat your last {exercise}', kind:'list', asks:lift, train:true, words:'next target progressive overload add weight',
      get({train,of,size}) {
        const last = lifted(train,of).at(-1);
        if (!last) return NONE;
        const best = weighed(last).reduce((a,b)=>oneRepMax(b)>oneRepMax(a)?b:a), more = rack(train,of).over(best.w), wide = size[0]>2;
        const [was,rep,up] = wide?['Last best set','One more rep','More weight']:['Last','+1 rep','Heavier'], text = (w,r)=>typed(w)+(wide?' kg × ':' × ')+typed(r);
        return {when:(wide?'last: ':'kg × reps, ')+date(last.date,train.today), rows:[[was,text(best.w,best.r)],[rep,text(best.w,best.r+1)],
          [up,more==null?'None saved':text(more,repsOver(more,last.max))]]};
      }},
    {id:'lift-goalsets', name:'Sets that reach your {exercise} goal', kind:'table', asks:lift, train:true, words:'1rm target reps instead of a single',
      get({train,of,size}) {
        const {goal} = train.lift(of.lift);
        if (!goal) return {none:'No 1RM goal set'};
        const r = rack(train,of), sets = lifted(train,of).flatMap(weighed);
        const rows = [2,3,5,8,10].slice(0,size[1]>2?5:4).map(n=>{ const w = atLeast(r,weightFor(goal,n)); return [String(n),kg(w),w==null?null:sets.some(set=>set.w>=w && set.r>=n)?'Yes':'Not yet']; });
        return rows.some(row=>row[1])?{head:['Reps','Weight','Done'],rows,when:'goal '+typed(goal)+' kg'}:LIGHT;
      }},
    {id:'lift-plates', name:'Plates for {exercise}', kind:'list', asks:lift, train:true, words:'bar loading each side calculator',
      get({train,of}) {
        if (train.ex(of.lift).eq!=='Barbell') return {none:'Only for barbell exercises'};
        const last = lifted(train,of).at(-1);
        if (!last) return NONE;
        const w = heaviest(last), rows = [];
        if (w<20) return {none:'Lighter than a 20 kg bar'};
        let left = exact((w-20)/2);
        for (const plate of [25,20,15,10,5,2.5,1.25]) { const n = Math.floor(left/plate+1e-9); if (n) rows.push([typed(plate)+' kg plates','× '+n]); left = exact(left-n*plate); }
        if (!rows.length) rows.push(['No plates, only the bar',null]);
        if (left>0) rows.push(['Missing',typed(left)+' kg']);
        return {name:'Plates for '+typed(w)+' kg '+fill('{exercise}',of,train), when:'each side, 20 kg bar', rows};
      }}
  ]],
  ['Records',[
    {id:'lift-repbest', name:'{Exercise} best at each rep count', kind:'bars', asks:lift, train:true, words:'rep records pr heaviest weight 1 to 12 reps',
      get({train,of,size}) {
        const list = lifted(train,of), by = records(list);
        if (!by.size) return list.length?{none:'No sets of 1 to 12 reps'}:NONE;
        // The square has no room for twelve labels.
        const best = [...by].reduce((a,b)=>b[1].w>a[1].w || (b[1].w===a[1].w && b[0]>a[0])?b:a);
        return {value:typed(best[1].w), unit:'kg', when:'for '+reps(best[0]), points:counts.map(n=>({value:by.get(n)?.w ?? null,label:size[0]>2 || (n%2 && n<10)?String(n):undefined,now:n===best[0]}))};
      }},
    {id:'lift-beat', name:'Reps for a new {exercise} best', kind:'table', asks:lift, train:true, words:'1rm record pr how many reps',
      get({train,of,size}) {
        const list = lifted(train,of);
        if (!list.length) return NONE;
        const best = top(list,s=>s.max), r = rack(train,of), w = heaviest(list.at(-1)), low = r.under(w), high = r.over(w);
        const all = [size[1]>2 && low!=null?r.under(low):null,low,w,high,high==null?null:r.over(high)].filter(v=>v!=null);
        return {head:['Weight','Reps'], when:'to beat '+oneRep(best)+' kg 1RM', rows:all.map(v=>{ const n = repsOver(v,best); return [kg(v)+(v===w?', last':''),n>15?'over 15':String(n)]; })};
      }},
    {id:'lift-easyrec', name:'Easiest new {exercise} record', kind:'text', asks:lift, train:true, words:'rep pr weakest next to beat',
      get({train,of}) {
        const list = lifted(train,of), by = records(list), now = current(train,of), r = rack(train,of);
        if (!by.size) return list.length?{none:'No sets of 1 to 12 reps'}:NONE;
        const sets = list.flatMap(weighed);
        let easy = null;
        // 80 kg for 10 reps is also the best for 9, so a new record has to beat the sets of more reps as well.
        for (const n of by.keys()) { const w = top(sets,set=>set.r>=n?set.w:0), could = weightFor(now.max,n), to = atMost(r,could); if (to>w && (!easy || could-w>easy.gap)) easy = {n,w,to,gap:could-w}; }
        return easy?{title:typed(easy.to)+' kg × '+easy.n,note:'beats '+typed(easy.w)+' kg'}:{title:'None within reach'};
      }},
    {id:'lift-recage', name:'Age of your {exercise} rep records', kind:'list', asks:lift, train:true, words:'oldest pr how long ago',
      get({train,of,size}) {
        const list = lifted(train,of), by = [...records(list)].sort((a,b)=>a[1].day<b[1].day?-1:a[1].day>b[1].day?1:a[0]-b[0]);
        return by.length?{rows:by.map(([n,{w,day}])=>[reps(n)+(size[0]>2?', '+typed(w)+' kg':''),day===train.today?'Today':count(daysBetween(day,train.today),'day')])}:list.length?{none:'No sets of 1 to 12 reps'}:NONE;
      }},
    {id:'lift-volrec', name:'Reps to a {exercise} volume record', kind:'facts', asks:lift, train:true, words:'most kg in one session total pr',
      get({train,of}) {
        const list = lifted(train,of);
        if (!list.length) return NONE;
        const w = heaviest(list.at(-1)), best = top(list,s=>s.volume);
        return {cells:[[show(Math.floor(exact(best/w))+1),'reps','Needed'],[typed(w),'kg','Weight'],[show(best),'kg','Record']]};
      }},
    {id:'lift-round', name:'Next {exercise} milestone', kind:'num', asks:lift, train:true, words:'round number weight 10 kg 100 kg heaviest',
      get({train,of}) {
        const best = top(lifted(train,of),heaviest);
        if (!best) return NONE;
        const next = (Math.floor(best/10+1e-9)+1)*10;
        return {value:typed(next), unit:'kg', note:typed(exact(next-best))+' left'};
      }}
  ]],
  ['Strength over time',[
    {id:'lift-goaldate', name:'{Exercise} goal at this pace', kind:'text', asks:lift, train:true, words:'1rm target date when reach forecast',
      get({train,of}) {
        const {goal,max} = train.lift(of.lift), {today} = train;
        if (!goal) return {none:'No 1RM goal set'};
        const note = typed(goal)+' kg', all = lifted(train,of), list = all.filter(s=>s.date>=shift(today,-90));
        if (!all.length) return NONE;
        if (max && exact(max)>=goal) return {name:fill('{Exercise} goal',of,train),title:'Reached',note};
        if (!list.length || daysBetween(list.at(-1).date,today)>=30) return {none:'Not done in 30 days'};
        if (list.length<4 || daysBetween(list[0].date,list.at(-1).date)<21) return {none:'Needs 4 sessions over 3 weeks'};
        const xs = list.map(s=>daysBetween(today,s.date)), x = mean(xs), y = mean(list.map(s=>s.max));
        const slope = exact(list.reduce((n,s,i)=>n+(xs[i]-x)*(s.max-y),0)/xs.reduce((n,v)=>n+(v-x)**2,0));
        if (slope<=0) return {title:'Not getting closer',note};
        const days = Math.max(0,Math.ceil(x+(goal-y)/slope));
        return {title:days>1095?'More than 3 years':dayName(shift(today,days),{month:'long',year:'numeric'}),note};
      }},
    {id:'lift-monthgain', name:'{Exercise} gain each month', kind:'swing', asks:lift, train:true, words:'1rm monthly change stronger',
      get({train,of}) {
        const by = new Map(), gains = new Map(), now = train.today.slice(0,7);
        for (const s of lifted(train,of)) { const month = s.date.slice(0,7); by.set(month,Math.max(by.get(month)||0,s.max)); }
        if (!by.size) return NONE;
        let before = null;
        for (const [month,max] of by) { if (before!=null) gains.set(month,exact(max-before)); before = max; }
        const year = +now.slice(0,4), at = +now.slice(5), months = [5,4,3,2,1,0].map(n=>{ const m = at-n; return (m>0?year:year-1)+'-'+String(m>0?m:m+12).padStart(2,'0'); });
        const last = months.findLast(m=>gains.has(m)), name = (m,month)=>dayName(m+'-01',{month});
        return last?{value:signed(gains.get(last)), unit:'kg', when:'1RM, '+(last===now?name(last,'short')+' so far':name(last,'long')), points:months.map(m=>({value:gains.get(m) ?? null,label:name(m,'short'),now:m===last}))}
          :{none:by.size<2?'Needs 2 months with it':'Not done in 6 months'};
      }},
    {id:'lift-steptime', name:'Weeks per 10 kg on {exercise}', kind:'rows', asks:lift, train:true, words:'how long milestone progress speed',
      get({train,of}) {
        const steps = [];
        for (const s of lifted(train,of)) { const level = Math.floor(heaviest(s)/10+1e-9)*10; if (level>(steps.at(-1)?.level||0)) steps.push({level,day:s.date}); }
        if (!steps.length) return lifted(train,of).length?{none:'Not at 10 kg yet'}:NONE;
        const rows = steps.map(({level,day},i)=>{
          const next = steps[i+1], days = daysBetween(day,next?.day||train.today), weeks = Math.round(days/7);
          return {name:typed(level)+' to '+typed(next?.level||level+10)+' kg', value:days, text:(weeks?weeks+(weeks===1?' week':' weeks'):'<1 week')+(next?'':' so far'), now:!next};
        });
        return {rows:rows.slice(-6), note:rows.length>6?'last 6 steps':'all time'};
      }},
    {id:'lift-jumps', name:'{Exercise} weight increases', kind:'pins', asks:lift, train:true, words:'heaviest set went up kg added jumps',
      get({train,of,size}) {
        const list = lifted(train,of), jumps = [];
        let best = 0;
        for (const s of list) { const w = heaviest(s); if (best && w>best) jumps.push({value:exact(w-best),day:s.date}); best = Math.max(best,w); }
        if (!jumps.length) return list.length?{none:'No weight increase yet'}:NONE;
        const shown = jumps.slice(-10), last = shown.at(-1);
        return {value:'+'+typed(last.value), unit:'kg', when:date(last.day,train.today), points:shown.map(j=>({value:j.value,now:j===last,label:size[0]>2?dayName(j.day,{month:'short'}):undefined}))};
      }},
    {id:'lift-kept', name:'{Exercise} strength kept, 30 days', kind:'ring', asks:lift, train:true, words:'1rm percent of best ever peak',
      get({train,of}) {
        const list = lifted(train,of), from = shift(train.today,-29), best = top(list,s=>s.max), now = top(list.filter(s=>s.date>=from),s=>s.max);
        if (!best) return NONE;
        return now?{share:now/best, value:percent(now/best*100), note:'of your best'}:{share:0, value:'—', note:'not in 30 days'};
      }}
  ]],
  ['Session by session',[
    {id:'lift-stall', name:'{Exercise} sessions without a best', kind:'lanes', asks:lift, train:true, words:'plateau stuck since last record pr 1rm',
      get({train,of}) {
        const list = lifted(train,of), bests = [];
        if (!list.length) return NONE;
        if (list.length<2) return {none:'Needs 2 sessions'};
        let max = list[0].max;
        list.forEach((s,i)=>{ if (exact(s.max)>exact(max)) { bests.push(i); max = s.max; } });
        const n = list.length-1-(bests.at(-1)||0), usual = bests.length>2?(bests.at(-1)-bests[0])/(bests.length-1)-1:null;
        const row = (name,value,now)=>({name,value,now,text:value==null?'—':typed(value)+(value===1?' session':' sessions')});
        return {rows:[row(bests.length?'Since the last':'So far',n,true),row('Usually',usual==null?null:+usual.toFixed(1),false)], note:'by 1RM'};
      }},
    {id:'lift-hold', name:'Sessions at this {exercise} weight', kind:'facts', asks:lift, train:true, words:'same weight in a row stuck',
      get({train,of}) {
        const list = lifted(train,of);
        if (!list.length) return NONE;
        const w = heaviest(list.at(-1));
        let i = list.length-1;
        while (i>0 && heaviest(list[i-1])===w) i--;
        const day = list[i].date, old = day.slice(0,4)!==train.today.slice(0,4);
        return {cells:[[list.length-i,undefined,'In a row'],[typed(w),'kg','Weight'],[old?dayName(day,{month:'short',year:'numeric'}):date(day,train.today),undefined,'Since']]};
      }},
    {id:'lift-usual', name:'Last {exercise} and your usual', kind:'range', asks:lift, train:true, words:'was it normal 1rm range compare sessions',
      get({train,of}) {
        const list = lifted(train,of), last = list.at(-1), before = list.slice(-11,-1).map(s=>exact(s.max));
        if (!last) return NONE;
        if (before.length<4) return {none:'Needs 5 sessions'};
        const low = Math.min(...before), high = Math.max(...before), max = exact(last.max);
        return {value:oneRep(max), unit:'kg', when:'1RM, '+(max<low?'below':max>high?'above':'inside')+' usual', low:oneRep(low)+' kg', high:oneRep(high)+' kg',
          at:max<low?0:max>high?1:high>low?(max-low)/(high-low):.5};
      }},
    {id:'lift-weekday', name:'{Exercise} strength by weekday', kind:'bars', asks:lift, train:true, words:'best day of the week strongest 1rm',
      get({train,of}) {
        if (!lifted(train,of).length) return NONE;
        const by = new Map();
        for (const {s,share} of strength(train,of)) { const day = weekday(s.date); by.set(day,[...by.get(day)||[],share]); }
        const days = range(shift(train.week,6),7).map(day=>({day,list:by.get(weekday(day))||[]})).map(({day,list})=>({day,value:list.length>1?mean(list):null}));
        const known = days.filter(d=>d.value!=null);
        if (known.length<2) return {none:'Needs 2 weekdays, twice each'};
        const best = known.reduce((a,b)=>b.value>a.value?b:a);
        return {value:percent(best.value), when:'of 90-day best, '+weekday(best.day), points:days.map(d=>({value:d.value,label:dayName(d.day,{weekday:'narrow'}),now:d===best}))};
      }},
    {id:'lift-daytime', name:'{Exercise} strength by time of day', kind:'lanes', asks:lift, train:true, words:'morning afternoon evening strongest 1rm',
      get({train,of}) {
        if (!lifted(train,of).length) return NONE;
        const parts = [[],[],[]];
        for (const {s,share} of strength(train,of)) if (s.at) { const hour = new Date(s.at).getHours(); parts[hour<12?0:hour<17?1:2].push(share); }
        const rows = ['Before 12:00','12:00 to 17:00','After 17:00'].map((name,i)=>{ const value = parts[i].length>2?mean(parts[i]):null; return {name,value,text:value==null?'—':percent(value)}; });
        return rows.some(r=>r.value!=null)?{rows,full:100,note:'of 90-day best'}:{none:'Needs 3 sessions at one time'};
      }}
  ]]
]];
