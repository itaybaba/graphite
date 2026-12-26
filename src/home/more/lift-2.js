// One exercise: how it fits the plan and the weights there are, its best days, and what more sets and reps did for it.
import {date, dateOf, dayName, daysBetween, exact, groupBy, mean, median, oneRep, oneRepMax, percent, shift, show, typed, weekday} from '../tools.js';
import {fill} from '../options.js';

const NONE = {none:'No weighted sets yet'}, OLD = {none:'No weighted set in 90 days'};
const top = (list,of)=>list.reduce((best,one)=>Math.max(best,of(one)),0);
const weighed = s=>s.sets.filter(set=>set.w>0 && set.r>0);
const heaviest = s=>top(weighed(s),set=>set.w);
// The sessions with weight and reps, oldest first. Warm-ups are already left out.
const lifted = (train,of)=>train.sessions(of.lift).filter(s=>s.max>0);
const bestSet = s=>weighed(s).reduce((a,b)=>exact(oneRepMax(b))>exact(oneRepMax(a))?b:a);
const most = sets=>top(sets,set=>set.r);
const inReps = (low,high)=>set=>set.w>0 && set.r>=low && set.r<=high;
const kg = w=>w==null?null:typed(w)+' kg';
const signed = n=>(n>0?'+':'')+(Math.abs(n)>=.05?typed(+n.toFixed(1)):show(n));
const nth = n=>n+(n%100>10 && n%100<14?'th':['th','st','nd','rd'][n%10] || 'th');
const clock = new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'});
// The best estimate of 90 days, as in the Workout tab. Without one it is that of the latest session.
const current = (train,of)=>train.lift(of.lift).max || lifted(train,of).at(-1)?.max || null;
// Says so when that estimate is older than 90 days.
const maxText = (train,of,max)=>(train.lift(of.lift).max?'':'old ')+'1RM '+oneRep(max)+' kg';
// The most reps this max allows at a weight. The max itself goes once.
const allowed = (max,w)=>w>max+1e-6?0:Math.max(1,Math.floor(exact(30*(max/w-1))));
// The weights ticked for this equipment in the Workout tab. With none ticked, the steps its plus and minus keys take.
function rack(train,of) {
  const {eq} = train.ex(of.lift), saved = train.S.weights[eq]?.on;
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
// The working sets the active plan asks for, from the next planned day that has the exercise.
function planned(train,of) {
  const {plan} = train;
  if (!plan) return {none:'No active plan'};
  let days = plan.days;
  if (plan.type==='num') { const from = Math.max(0,days.indexOf(train.nextPlanned()?.day)); days = [...days.slice(from),...days.slice(0,from)]; }
  else {
    const now = dateOf(train.today).getDay(), wait = d=>d.day==null?8:(d.day-now+7)%7 || (train.doneToday(d)?7:0);
    days = [...days].sort((a,b)=>wait(a)-wait(b));
  }
  const setsOf = d=>d.rest?[]:d.ex.filter(e=>e.x===of.lift).flatMap(e=>e.sets).filter(set=>set.t!=='W');
  const sets = days.map(setsOf).find(sets=>sets.length);
  return sets?{sets}:{none:'Not in your plan'};
}
// The last n calendar months, this one last.
const monthsTo = (today,n)=>Array.from({length:n},(_,i)=>{ const m = +today.slice(0,4)*12+ +today.slice(5,7)-n+i; return Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0'); });
const lift = {lift:0};

export default ['Exercises',[
  ['Plans and notes',[
    {id:'lift-planspare', name:'{Exercise} spare reps', kind:'facts', asks:lift, train:true, words:'planned weight too light too heavy enough 1rm reserve',
      get({train,of}) {
        const {sets,none} = planned(train,of);
        if (none) return {none};
        const known = sets.filter(set=>set.w>0 && set.r>0), {max} = train.lift(of.lift);
        if (!known.length) return {none:sets.some(set=>set.w>0)?'No planned reps':'No planned weight'};
        if (!max) return lifted(train,of).length?OLD:NONE;
        const {w,r} = known.reduce((a,b)=>oneRepMax(b)>oneRepMax(a)?b:a), can = allowed(max,w);
        return {cells:[[typed(w),'kg','Planned'],[r,undefined,'Plan reps'],[can,undefined,'1RM allows'],[Math.abs(can-r),undefined,can<r?'Short':'To spare']], note:'1RM '+oneRep(max)+' kg'};
      }},
    {id:'lift-ready', name:'{Exercise} reps hit', kind:'ticks', asks:lift, train:true, words:'planned on plan target reached met all sets ready for more weight',
      get({train,of,size}) {
        const {sets,none} = planned(train,of), list = train.sessions(of.lift).slice(-8);
        if (none) return {none};
        if (sets.some(set=>!set.r)) return {none:'No planned reps'};
        if (list.length<2) return {none:'Needs 2 sessions'};
        const marks = list.map(s=>s.sets.length>=sets.length && sets.every((set,i)=>s.sets[i].r>=set.r)), low = Math.min(...sets.map(set=>set.r)), high = most(sets);
        const plan = sets.length+' × '+(low===high?'':typed(low)+'-')+typed(high);
        return {value:marks.filter(Boolean).length, unit:'of '+marks.length+' times', marks, note:size[0]>2?'plan '+plan+(marks.at(-1) && marks.at(-2)?', last 2 met':''):plan};
      }},
    {id:'lift-platecap', name:'Enough weight for {exercise}', kind:'lanes', asks:lift, train:true, words:'plates dumbbells heaviest available home gym need more',
      get({train,of}) {
        const max = current(train,of), saved = train.S.weights[train.ex(of.lift).eq]?.on;
        if (!max) return NONE;
        if (!saved) return {none:'No available weights saved'};
        const high = saved.at(-1), left = exact(high-max);
        return {rows:[{name:train.lift(of.lift).max?'Your 1RM':'Your old 1RM',value:max,text:oneRep(max)+' kg'},{name:'You have up to',value:high,text:kg(high),now:false}], note:Math.abs(left)<.05?'just enough':oneRep(Math.abs(left))+' kg '+(left>0?'to spare':'short')};
      }},
    {id:'lift-schemes', name:'{Exercise} weights for sets and reps', kind:'table', asks:lift, train:true, words:'5x5 4x8 3x10 3x12 working weight how much',
      get({train,of}) {
        const max = current(train,of), lost = [];
        if (!max) return NONE;
        for (const s of lifted(train,of).slice(-10)) {
          const same = [...groupBy(weighed(s),set=>set.w).values()].reduce((a,b)=>b.length>a.length || (b.length===a.length && b[0].w>a[0].w)?b:a);
          if (same.length>1) lost.push(same[0].r-same.at(-1).r);
        }
        const drop = lost.length?Math.max(0,mean(lost)):2, r = rack(train,of);
        const rows = [[5,5],[4,8],[3,10],[3,12]].map(([sets,reps])=>[sets+' × '+reps,kg(atMost(r,max/(1+(reps+drop)/30)))]);
        return rows.some(row=>row[1])?{head:['Sets × reps','Weight'],rows,when:maxText(train,of,max)}:{none:'No weight light enough'};
      }},
    {id:'lift-attempts', name:'{Exercise} max test weights', kind:'lanes', asks:lift, train:true, words:'1rm attempts opener single heavy powerlifting',
      get({train,of}) {
        const {max,record} = train.lift(of.lift);
        if (!max) return lifted(train,of).length?OLD:NONE;
        const r = rack(train,of), next = atLeast(r,max*1.01), last = next>record.w || next==null?next:r.over(record.w);
        // With few weights to choose from two attempts can come out the same. Then it is one.
        const first = [max*.9,max*.97].map(w=>nearest(r,w)).map(w=>last!=null && w>=last?r.under(last):w).filter(w=>w!=null);
        const all = [...new Set(first)];
        if (!all.length && last==null) return {none:'Your saved weights are too light'};
        return {rows:[...all,last ?? null].map((w,i)=>({name:['First','Second','Third'][i],value:w,text:kg(w) || 'None heavy enough'})), note:'1RM '+oneRep(max)+' kg'};
      }},
    {id:'lift-moveup', name:'{Exercise} reps to move up', kind:'lanes', asks:lift, train:true, words:'before more weight when to go up progressive overload next heavier',
      get({train,of}) {
        const list = lifted(train,of), last = list.at(-1);
        if (!last) return NONE;
        if (last.date<shift(train.today,-59)) return {none:'No weighted set in 60 days'};
        const plain = list.slice(-5).flatMap(weighed).filter(set=>set.t!=='D'), w = heaviest(last), next = rack(train,of).over(w);
        if (next==null) return {none:'No heavier weight saved'};
        const reps = Math.round(median((plain.length?plain:weighed(last)).map(set=>set.r))), need = Math.max(reps+1,Math.ceil(exact(30*(oneRepMax({w:next,r:reps})/w-1))));
        const from = shift(train.today,-59), done = most(list.filter(s=>s.date>=from).flatMap(weighed).filter(set=>set.w===w));
        return {rows:[{name:'Done at '+kg(w),value:done,text:done+(done===1?' rep':' reps')},{name:'Needed',value:need,text:need+' reps',now:false}], note:'then '+kg(next)+' × '+reps};
      }},
    {id:'lift-dropset', name:'{Exercise} drop set weights', kind:'lanes', asks:lift, train:true, words:'drops lighter strip next how much off',
      get({train,of}) {
        const list = lifted(train,of), from = shift(train.today,-179), parts = [];
        if (!list.length) return NONE;
        for (const s of list) if (s.date>=from) s.sets.forEach((set,i)=>{ const was = s.sets[i-1]?.w; if (set.t==='D' && set.w>0 && set.w<was) parts.push(1-set.w/was); });
        // The whole percent that is shown, so the weights can be checked against it.
        const off = parts.length?Math.max(1,Math.round(mean(parts)*100))/100:.2, r = rack(train,of), start = heaviest(list.at(-1)), rows = [{name:'Last top set',value:start,text:kg(start),now:false}];
        for (let i=1, w=start;i<4;i++) { w = atMost(r,w*(1-off)); if (w==null) break; rows.push({name:nth(i)+' drop',value:w,text:kg(w)}); }
        return rows.length>1?{rows,note:parts.length?'your usual '+percent(off*100)+' off':'20% off, no drop sets yet'}:{none:'No lighter weight to drop to'};
      }}
  ]],
  ['Sets and reps',[
    {id:'lift-cloud', name:'{Exercise} weight and reps, {days}', kind:'scatter', asks:{lift:0,days:[90,30,180,365]}, train:true, words:'every set dots cloud chart',
      get({train,of}) {
        const from = shift(train.today,1-of.days), list = lifted(train,of).filter(s=>s.date>=from), last = list.at(-1), by = new Map();
        const sets = list.flatMap(weighed);
        if (sets.length<3) return lifted(train,of).length?{none:'Fewer than 3 sets in '+of.days+' days'}:NONE;
        // Sets that were the same lie on one spot, so they are one dot.
        for (const s of list) for (const {w,r} of weighed(s)) by.set(w+' '+r,{x:w,y:r,now:s===last || undefined});
        return {value:sets.length, unit:'sets', when:'latest in white', points:[...by.values()].sort((a,b)=>(a.now?1:0)-(b.now?1:0)).slice(-200), x:'Weight, kg', y:'Reps'};
      }},
    {id:'lift-sameweight', name:'{Exercise} reps at usual weight', kind:'pins', asks:lift, train:true, words:'same weight most reps progress sessions',
      get({train,of}) {
        const list = lifted(train,of), from = shift(train.today,-89), sets = list.filter(s=>s.date>=from).flatMap(weighed);
        if (!sets.length) return list.length?OLD:NONE;
        const [w] = [...groupBy(sets,set=>set.w)].reduce((a,b)=>b[1].length>a[1].length || (b[1].length===a[1].length && b[0]>a[0])?b:a);
        const reps = list.map(s=>most(weighed(s).filter(set=>set.w===w))).filter(n=>n>0).slice(-12);
        if (reps.length<2) return {none:'Only one session at '+kg(w)};
        return {value:reps.at(-1), unit:reps.at(-1)===1?'rep':'reps', when:'last time at '+kg(w), points:reps.map((value,i)=>({value,now:i===reps.length-1}))};
      }},
    {id:'lift-manysets', name:'{Exercise} best weight for several sets', kind:'rows', asks:lift, train:true, words:'heaviest 5x5 record straight sets of five',
      get({train,of}) {
        const best = [], list = lifted(train,of), {today} = train;
        for (const s of list) weighed(s).filter(set=>set.t!=='D' && set.r>=5).map(set=>set.w).sort((a,b)=>b-a).slice(0,5).forEach((w,i)=>{ if (!(best[i]?.w>=w)) best[i] = {w,day:s.date}; });
        if (!best.length) return list.length?{none:'No set of 5 reps or more'}:NONE;
        const when = day=>dayName(day,day.slice(0,4)===today.slice(0,4)?undefined:{month:'short',year:'numeric'});
        return {rows:[0,1,2,3,4].map(i=>({name:i?i+1+' sets':'1 set', value:best[i]?.w ?? null, text:best[i]?kg(best[i].w)+', '+when(best[i].day):'—'})), note:'5 reps or more in each'};
      }},
    {id:'lift-setsnext', name:'{Exercise} sets and the next session', kind:'table', asks:lift, train:true, words:'do more sets help volume 1rm change after',
      get({train,of,size}) {
        const list = lifted(train,of).slice(-31), pairs = list.slice(1).map((s,i)=>({n:list[i].sets.length,change:(s.max/list[i].max-1)*100}));
        if (!list.length) return NONE;
        if (pairs.length<6) return {none:'Needs 7 sessions'};
        const by = [...groupBy(pairs,p=>p.n)].sort((a,b)=>a[0]-b[0]), lines = size[1]>2?8:4;
        if (by.length<2) return {none:'Always '+by[0][0]+(by[0][0]===1?' set':' sets')+', none to compare'};
        // More numbers of sets than lines are joined to ranges with about as many sessions in each.
        let done = 0;
        const rows = by.length<=lines?by.map(([n,all])=>[String(n),all]):[...groupBy(by,([,all])=>{ const at = Math.floor(done/pairs.length*lines); done += all.length; return at; }).values()]
          .map(some=>[some[0][0]+(some.length>1?'-'+some.at(-1)[0]:''),some.flatMap(one=>one[1])]);
        return {head:['Sets','Sessions','1RM next time'], rows:rows.map(([n,all])=>[n,all.length,signed(exact(mean(all.map(p=>p.change))))+'%']), when:'average, last '+pairs.length+' times'};
      }}
  ]],
  ['Better or worse',[
    {id:'lift-updown', name:'{Exercise} vs last time', kind:'stack', asks:lift, train:true, words:'better same worse than the session before 1rm up down',
      get({train,of,size}) {
        const list = lifted(train,of).slice(-21), parts = [0,0,0];
        if (!list.length) return NONE;
        if (list.length<4) return {none:'Needs 4 sessions'};
        list.slice(1).forEach((s,i)=>{ const change = exact(s.max/list[i].max); parts[change>1.01?0:change<.99?2:1]++; });
        return {parts:['Better','About same','Worse'].map((key,i)=>({key,value:parts[i]})), note:size[1]===1?list.length-1+' times':'1RM, last '+(list.length-1)+' times'};
      }},
    {id:'lift-gainfrom', name:'How {exercise} went up', kind:'stack', asks:lift, train:true, words:'gains by more weight or more reps both stronger',
      get({train,of,size}) {
        const list = lifted(train,of), from = shift(train.today,-364), parts = [0,0,0];
        if (!list.length) return NONE;
        list.forEach((s,i)=>{
          if (!i || s.date<from || exact(s.max)<=exact(list[i-1].max)) return;
          const a = bestSet(list[i-1]), b = bestSet(s);
          parts[b.w>a.w?b.r>a.r?2:0:1]++;
        });
        const all = parts[0]+parts[1]+parts[2];
        return all<3?{none:'Fewer than 3 gains in a year'}:{parts:['More weight','More reps','Both'].map((key,i)=>({key,value:parts[i]})), note:all+(size[1]===1?'':' times')+' in a year'};
      }},
    {id:'lift-lighter', name:'Since a 10% lighter {exercise} day', kind:'num', asks:lift, train:true, words:'deload easy sessions break recovery',
      get({train,of}) {
        const list = lifted(train,of), tops = list.map(heaviest);
        if (list.length<4) return list.length?{none:'Needs 4 sessions'}:NONE;
        const i = tops.findLastIndex((w,i)=>i>2 && exact(w)<=exact((tops[i-1]+tops[i-2]+tops[i-3])*.3)), n = i<0?list.length-3:list.length-1-i;
        return {value:n, unit:n===1?'time':'times', ...(i<0?{name:fill('No 10% lighter {exercise} day yet',of,train)}:{period:date(list[i].date,train.today)})};
      }},
    {id:'lift-fastest', name:'{Exercise} best 90 days', kind:'facts', asks:lift, train:true, words:'when it grew most fastest progress 1rm gained period',
      get({train,of}) {
        const all = train.sessions(of.lift), list = all.filter(s=>s.sets.some(inReps(1,12))), first = list[0]?.date;
        if (!first) return all.some(s=>s.max>0)?{none:'No sets of 1 to 12 reps'}:NONE;
        // Days are counted from the first session, so a long history is one short loop.
        const days = daysBetween(first,train.today), best = new Array(days+1).fill(0);
        for (const s of list) { const d = daysBetween(first,s.date); best[d] = Math.max(best[d],top(s.sets.filter(inReps(1,12)),oneRepMax)); }
        let end = null, gain = 0;
        for (let d=1;d<=days;d++) { best[d] = Math.max(best[d],best[d-1]); if (d>=117) { const more = exact(best[d]-best[d-90]); if (more>0 && more>=gain) { gain = more; end = d; } } }
        if (days<117) return {none:'Not enough history yet'};
        if (end===null) return {none:'No gain after the first weeks'};
        const from = shift(first,end-89), to = shift(first,end), during = all.filter(s=>s.date>=from && s.date<=to);
        return {cells:[[dayName(from),undefined,'From'],['+'+oneRep(gain),'kg','1RM'],[show(during.length/90*7)+'×',undefined,'Per week'],[show(mean(during.map(s=>s.sets.length))),undefined,'Sets each']],
          note:'to '+dayName(to,to.slice(0,4)===train.today.slice(0,4)?undefined:{month:'short',year:'numeric'})};
      }}
  ]],
  ['Better or worse',[
    {id:'lift-bestday', name:'Best {exercise} day', kind:'facts', asks:lift, train:true, words:'what was it like strongest 1rm record time rest order',
      get({train,of}) {
        const list = lifted(train,of), all = train.sessions(of.lift);
        if (!list.length) return NONE;
        const best = list.reduce((a,b)=>exact(b.max)>=exact(a.max)?b:a), was = all[all.indexOf(best)-1];
        let place = 0, before = 0;
        for (const one of train.facts()[train.log.indexOf(best.w)].done) {
          place++;
          const i = one.x===of.lift?one.sets.findIndex(set=>exact(oneRepMax(set))===exact(best.max)):-1;
          if (i>=0) { before += i; break; }
          before += one.n;
        }
        const since = was?daysBetween(was.date,best.date):null;
        return {cells:[[best.at?clock.format(new Date(best.at)):null,undefined,'Started'],[since,since===1?'day':'days','Since last'],[nth(place),undefined,'In workout'],[before,before===1?'set':'sets','Before it']],
          note:weekday(best.date)+', '+date(best.date,train.today)};
      }},
    {id:'lift-bestnote', name:'Best {exercise} day note', kind:'text', asks:lift, train:true, words:'notes written strongest record 1rm',
      get({train,of}) {
        const list = lifted(train,of), notes = new Map();
        if (!list.length) return NONE;
        for (const note of train.S.notes[of.lift] || []) if (note.t.trim() && !(notes.get(note.d)?.at>(note.at||0))) notes.set(note.d,{at:note.at||0,text:note.t.trim()});
        const days = [...groupBy(list,s=>s.date).values()].map(all=>all.reduce((a,b)=>exact(b.max)>exact(a.max)?b:a)).sort((a,b)=>exact(b.max)-exact(a.max) || (a.date<b.date?1:-1));
        const i = days.findIndex(s=>notes.has(s.date));
        if (i<0) return {none:'No workout note'};
        return {title:notes.get(days[i].date).text, note:date(days[i].date,train.today), ...(i?{name:fill(nth(i+1)+' best {exercise} day',of,train)}:{})};
      }},
    {id:'lift-recmonth', name:'{Exercise} rep records by month', kind:'bars', asks:lift, train:true, words:'pr broken each month 12 months count',
      get({train,of}) {
        const list = lifted(train,of), best = new Map(), months = new Map();
        if (!list.length) return NONE;
        for (const [day,all] of groupBy(list,s=>s.date)) {
          const now = new Map();
          for (const {w,r} of all.flatMap(weighed)) if (r<=12 && !(now.get(r)>=w)) now.set(r,w);
          for (const [r,w] of now) { const was = best.get(r); if (w>was) months.set(day.slice(0,7),(months.get(day.slice(0,7))||0)+1); if (!(was>=w)) best.set(r,w); }
        }
        const start = list[0].date.slice(0,7), shown = monthsTo(train.today,12), total = shown.reduce((n,m)=>n+(months.get(m)||0),0);
        if (!total) return {none:'No rep records in 12 months'};
        return {value:total, unit:total===1?'record':'records', when:'12 months', points:shown.map((m,i)=>({value:m<start?null:months.get(m)||0,label:dayName(m+'-01',{month:'narrow'}),now:i===11}))};
      }},
    {id:'lift-oldrec', name:'Old {exercise} records, reps since', kind:'table', asks:lift, train:true, words:'easy now heaviest weights then pr progress',
      get({train,of}) {
        const days = [...groupBy(lifted(train,of),s=>s.date)].map(([day,all])=>({day,sets:all.flatMap(weighed)})), found = [], until = shift(train.today,-60);
        if (!days.length) return NONE;
        let high = 0;
        days.forEach(({day,sets},i)=>{ const w = top(sets,set=>set.w); if (w<=high) return; high = w; if (day<until) found.push({w,i,then:most(sets.filter(set=>set.w===w))}); });
        if (!found.length) return {none:'No records older than 60 days'};
        const rows = found.slice(-5).reverse().map(({w,i,then})=>[kg(w),then,most(days.slice(i+1).flatMap(d=>d.sets).filter(set=>set.w>=w)) || null]);
        return {head:['Weight','Reps then','Most since'], rows, when:'over 60 days old'};
      }}
  ]]
]];
