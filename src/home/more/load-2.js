// How volume moves from week to week: light and heavy weeks, what they lead to, and what would add more.
import {add, count, date, dayName, daysBetween, dateOf, duration, exact, kilos, letter, mean, measures, monthOf, show, shift, typed, weekday} from '../tools.js';

const totals = {measure:['volume','workouts','sets','reps','time','cardio','distance','burned']};
const load = s=>s.w*s.r;
const isWeighted = s=>s.w>0 && s.r>0;
const weighted = facts=>facts.flatMap(f=>f.done.flatMap(one=>one.sets.filter(isWeighted)));
const kg = n=>kilos(n)+' kg';
// An amount as the other training widgets write it: the text and its unit.
const amount = (key,n,short)=>{
  if (key==='volume') return [kilos(n),'kg'];
  if (key!=='time' && key!=='cardio') return [show(n),measures[key].unit || undefined];
  return Math.round(n)>=60 || (n>0 && n<.5)?[duration(n,short)]:[show(Math.round(n)),'min'];
};
const counted = {workouts:'workout',sets:'set',reps:'rep'};
const inWords = (key,n)=>counted[key]?count(n,counted[key]):amount(key,n).filter(Boolean).join(' ');
const inside = key=>measures[key].name.toLowerCase();
const sign = n=>n>0?'+':n<0?'−':'';
const signedKg = n=>sign(n)+kg(Math.abs(n));
const change = p=>{ const n = +p.toFixed(Math.abs(p)<1?1:0); return sign(n)+Math.abs(n)+'%'; };
// Before the first workout the widget says that there are none, after it what is missing.
const none = (train,text)=>train.first?{none:text}:null;
const early = train=>none(train,'Not enough weeks yet');

// The last n weeks that are over, from the week of the first workout on.
const finished = (train,n)=>train.first && n>0?train.weeks(n+1).slice(0,-1).filter(start=>shift(start,6)>=train.first):[];
const every = train=>finished(train,train.first?Math.ceil(daysBetween(train.first,train.week)/7):0);
const factsOf = (train,start)=>train.between(start,shift(start,6));
const inWeek = (train,key,start)=>train.total(key,start,shift(start,6));
const lastWeek = train=>factsOf(train,shift(train.week,-7));
const lately = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Mar 2–Apr 6, with the year when it is not this one.
const span = (a,b,today)=>(a.slice(0,4)===b.slice(0,4)?dayName(a):date(a,today))+'–'+date(b,today);
const sumsBy = (facts,key,value)=>{ const by = new Map(); for (const f of facts) { const n = value(f); if (n!=null) by.set(key(f),(by.get(key(f))||0)+n); } return by; };

// How many workouts the plan still has this week. A day without a weekday counts until it was done this week.
function workoutsLeft({plan,today,week,doneToday,between}) {
  const own = plan.days.filter(d=>!d.rest), end = shift(week,6), log = between(week,today);
  let n = own.filter(d=>d.day==null && !log.some(f=>f.w.day===d.id)).length;
  for (let day=today;day<=end;day=shift(day,1)) n += own.filter(d=>d.day===dateOf(day).getDay() && !(day===today && doneToday(d))).length;
  return n;
}
// For each week how many exercises beat their best max of the 90 days before, as the app counts records.
function recordsByWeek(train,starts) {
  const by = new Map(starts.map(start=>[start,0])), first = starts[0], origin = train.week;
  const startOf = day=>shift(origin,-7*Math.ceil(daysBetween(day,origin)/7));
  for (const {sessions} of train.done()) {
    const weeks = new Set();
    for (let i=sessions.length-1;i>0 && sessions[i].date>=first;i--) {
      const {date:day,max} = sessions[i], since = shift(day,-90);
      let best = 0;
      for (let j=i-1;j>=0 && sessions[j].date>=since;j--) best = Math.max(best,sessions[j].max);
      if (best && max>best+.01 && day<origin) weeks.add(startOf(day));
    }
    for (const start of weeks) if (by.has(start)) by.set(start,by.get(start)+1);
  }
  return by;
}
// The best estimated max of a session from sets of 1 to 12 reps.
const bestOf = sets=>Math.max(0,...sets.filter(s=>isWeighted(s) && s.r<=12).map(s=>s.r===1?s.w:s.w*(1+s.r/30)));
// What a week's volume is made of: these four multiplied.
const factors = facts=>{ const sets = weighted(facts), reps = add(sets,s=>s.r); return [facts.length,facts.length?sets.length/facts.length:null,sets.length?reps/sets.length:null,reps?add(sets,load)/reps:null]; };

export default ['Training',[
  ['Week by week',[
    {id:'load-need', name:'Volume needed per workout left', kind:'facts', train:true, words:'usual week remaining plan kg reach average',
      get({train,size}) {
        const weeks = finished(train,4);
        if (weeks.length<4) return early(train);
        const usual = mean(weeks.map(start=>inWeek(train,'volume',start)).filter(n=>n!=null));
        if (!usual) return {none:'No volume in the last 4 weeks'};
        const missing = exact(usual-(train.thisWeek('volume') || 0));
        if (missing<=0) return {none:'Usual week’s volume reached'};
        if (!train.plan) return {none:'No plan chosen'};
        if (train.plan.type==='num') return {none:'The plan has no weekdays'};
        const left = workoutsLeft(train);
        return left?{cells:[[kilos(missing/left),'kg',size[1]>1?'Each':'Per workout'],[left,undefined,'Left'],[kilos(usual),'kg',size[1]>1?'Usual':'Usual week']]}:{none:'No workouts left this week'};
      }},
    {id:'load-half', name:'Day you reach half your week’s {total}', kind:'bars', asks:totals, train:true, words:'weekday middle early late done',
      get({train,of}) {
        const days = Array(7).fill(0);
        const weeks = every(train).filter(start=>inWeek(train,of.measure,start)>0).slice(-12);
        if (weeks.length<3) return none(train,'Under 3 weeks with '+inside(of.measure));
        for (const start of weeks) {
          const all = inWeek(train,of.measure,start);
          let sum = 0, i = 0;
          for (;i<7;i++) { sum += train.total(of.measure,shift(start,i),shift(start,i)) || 0; if (exact(sum*2)>=exact(all)) break; }
          days[Math.min(i,6)]++;
        }
        const n = Math.max(...days), most = days.lastIndexOf(n), on = i=>shift(train.week,i);
        return {value:weekday(on(most)),when:n+' of '+weeks.length+' weeks',points:days.map((value,i)=>({value,now:i===most,label:letter(on(i))}))};
      }},
    {id:'load-movers', name:'Volume change by exercise, last week', kind:'list', train:true, words:'behind difference more less up down kg compare',
      get({train}) {
        const [was,now] = [factsOf(train,shift(train.week,-14)),lastWeek(train)], by = new Map();
        if (!add(now,f=>f.volume)) return none(train,'No volume last week');
        if (!add(was,f=>f.volume)) return {none:'No volume the week before last'};
        for (const [facts,way] of [[was,-1],[now,1]]) for (const f of facts) for (const one of f.done) by.set(one.x,(by.get(one.x)||0)+way*one.volume);
        const rows = [...by].map(([x,n])=>[train.ex(x).name,exact(n)]).filter(([,n])=>n).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
        return rows.length?{rows:rows.map(([name,n])=>[name,signedKg(n)]),when:'vs the week before'}:{none:'No change from the week before'};
      }},
    {id:'load-catchup', name:'Slow starts caught up: {total}', kind:'facts', asks:totals, train:true, words:'behind weeks made up recovered average',
      get({train,of}) {
        const weeks = finished(train,26).map(start=>({all:inWeek(train,of.measure,start),so:train.total(of.measure,start,shift(start,2))})).filter(w=>w.all!=null && w.so!=null);
        if (weeks.length<6) return none(train,'Under 6 weeks with '+inside(of.measure));
        if (!add(weeks,w=>w.all)) return {none:'No '+inside(of.measure)+' in '+count(weeks.length,'week')};
        const [usual,point] = [mean(weeks.map(w=>w.all)),mean(weeks.map(w=>w.so))], slow = weeks.filter(w=>exact(w.so)<exact(point)), made = slow.filter(w=>exact(w.all)>=exact(usual)).length;
        return slow.length?{cells:[[made,undefined,'Caught up'],[slow.length,undefined,'Slow starts'],[weeks.length,undefined,'Weeks']]}:{none:'No slow start in '+count(weeks.length,'week')};
      }}
  ]],
  ['Light and heavy',[
    {id:'load-daymix', name:'Light, medium and heavy days, {days}', kind:'stack', asks:{days:[30,90,180]}, train:true, words:'volume easy hard mix share',
      get({train,of,size}) {
        const days = [...sumsBy(lately(train,of.days),f=>f.date,f=>f.volume).values()].filter(n=>n>0), usual = mean(days);
        if (days.length<4) return none(train,'Under 4 days with volume');
        const light = days.filter(n=>n<usual*.75).length, heavy = days.filter(n=>n>usual*1.25).length;
        return {parts:[['Light',light],['Medium',days.length-light-heavy],['Heavy',heavy]].map(([key,value])=>({key,value})),note:size[1]===1?undefined:days.length+' days, by volume'};
      }},
    {id:'load-afterheavy', name:'Volume the week after a heavy week', kind:'lanes', train:true, words:'next following big hard recovery deload average',
      get({train}) {
        const values = finished(train,26).map(start=>inWeek(train,'volume',start)), known = values.filter(n=>n!=null);
        if (known.length<8) return none(train,'Under 8 weeks with volume');
        if (!add(known)) return {none:'No volume in '+count(known.length,'week')};
        const heavy = values.map((n,i)=>({n,next:values[i+1]})).filter(w=>w.n>0).sort((a,b)=>b.n-a.n).slice(0,Math.floor(known.length/4)).filter(w=>w.next!=null);
        if (!heavy.length) return {none:'No heavy week to look at'};
        return {rows:[['Heavy weeks',mean(heavy.map(w=>w.n)),false],['Week after',mean(heavy.map(w=>w.next)),true],['All weeks',mean(known),false]].map(([name,value,now])=>({name,value,now,text:kg(value)})),
          note:heavy.length+' heavy of '+known.length+' weeks'};
      }},
    {id:'load-recweeks', name:'New records in light and heavy weeks', kind:'lanes', train:true, words:'pr best max volume middle average',
      get({train,size}) {
        const weeks = every(train).map(start=>({start,n:inWeek(train,'volume',start)})).filter(w=>w.n>0).slice(-24);
        if (weeks.length<9) return none(train,'Under 9 weeks with volume');
        const records = recordsByWeek(train,weeks.map(w=>w.start)), sorted = [...weeks].sort((a,b)=>a.n-b.n);
        if (!add([...records.values()])) return {none:'No records in '+weeks.length+' weeks'};
        const third = i=>sorted.slice(Math.round(i*sorted.length/3),Math.round((i+1)*sorted.length/3));
        return {rows:['Light weeks','Middle weeks','Heavy weeks'].map((name,i)=>{ const value = mean(third(i).map(w=>records.get(w.start))); return {name,value,text:show(value)+' a week'}; }),note:'by volume, '+weeks.length+(size[0]>2?' weeks':' wk')};
      }},
    {id:'load-strongaft', name:'Strength after light and heavy weeks', kind:'table', train:true, words:'volume max 1rm recovery fatigue fresh',
      get({train}) {
        const from = shift(train.today,-179), scores = new Map(), groups = [[],[],[]];
        for (const {sessions} of train.done()) {
          const best = sessions.map(s=>bestOf(s.sets));
          for (let i=sessions.length-1;i>0 && sessions[i].date>=from;i--) {
            const {w,date:day} = sessions[i], since = shift(day,-90);
            let before = 0;
            for (let j=i-1;j>=0 && sessions[j].date>=since;j--) if (sessions[j].date<day) before = Math.max(before,best[j]);
            if (before && best[i]) scores.set(w,[...(scores.get(w)||[]),best[i]/before*100]);
          }
        }
        for (const [w,list] of scores) {
          // The four weeks before have to lie in the log as a whole, or they look lighter than they were.
          if (shift(w.date,-35)<train.first) continue;
          const now = train.total('volume',shift(w.date,-7),shift(w.date,-1)), usual = train.total('volume',shift(w.date,-35),shift(w.date,-8))/4;
          if (now!=null && usual) groups[now<usual*.8?0:now>usual*1.2?2:1].push(mean(list));
        }
        if (add(groups,list=>list.length)<6) return none(train,'Not enough to compare yet');
        if (groups.filter(list=>list.length>2).length<2) return {none:'Too few light or heavy weeks'};
        return {head:['7 days before','Strength','Workouts'],rows:groups.map((list,i)=>[['Light','Usual','Heavy'][i],list.length>2?(+mean(list).toFixed(1))+'%':null,list.length]),when:'% of 90-day best, 180 days'};
      }},
    {id:'load-easycut', name:'What changes in easy weeks', kind:'list', train:true, words:'deload cut less volume workouts sets reps kg light',
      get({train,size}) {
        const weeks = finished(train,30), all = weeks.map(start=>({facts:factsOf(train,start),volume:inWeek(train,'volume',start)})), diffs = [[],[],[],[]];
        let easy = 0, judged = 0;
        for (let i=Math.max(4,all.length-26);i<all.length;i++) {
          const before = all.slice(i-4,i), usual = before.some(w=>w.volume==null)?null:mean(before.map(w=>w.volume)), {facts,volume} = all[i];
          if (!usual || volume==null) continue;
          judged++;
          if (!facts.length || volume>=usual*.7) continue;
          easy++;
          const now = factors(facts), was = factors(before.flatMap(w=>w.facts));
          was[0] /= 4;
          now.forEach((n,k)=>{ if (n!=null && was[k]) diffs[k].push((n/was[k]-1)*100); });
        }
        if (!judged) return none(train,'Not enough weeks with volume');
        if (!easy) return {none:'No easy week in '+count(judged,'week')};
        const rows = (size[0]>2?['Workouts a week','Sets a workout','Reps a set','Kg a rep']:['Workouts','Sets each','Reps a set','Kg a rep']).map((name,k)=>[name,mean(diffs[k])]).filter(([,n])=>n!=null).sort((a,b)=>a[1]-b[1]);
        return {rows:rows.map(([name,n])=>[name,change(n)]),when:size[0]>2?count(easy,'week')+' under 70% volume':count(easy,'low-volume week')};
      }}
  ]],
  ['Per workout',[
    {id:'load-levers', name:'What would have added volume last week', kind:'lanes', train:true, words:'more rep set weight kg increase progress',
      get({train}) {
        const facts = lastWeek(train), sets = weighted(facts);
        if (!sets.length) return none(train,'No weighted sets last week');
        let extra = 0;
        for (const f of facts) {
          const by = new Map();
          for (const one of f.done) by.set(one.x,[...(by.get(one.x)||[]),...one.sets.filter(isWeighted)]);
          for (const list of by.values()) if (list.length) extra += add(list,load)/list.length;
        }
        const rows = [['+1 rep a set',add(sets,s=>s.w)],['+2.5 kg a set',add(sets,s=>s.r)*2.5],['+1 set a lift',extra]];
        return {rows:rows.map(([name,value])=>({name,value,text:signedKg(value)})),note:'on top of '+kg(add(sets,load))};
      }},
    {id:'load-uncounted', name:'Sets with and without volume, {days}', kind:'stack', asks:{days:[30,7,90,365]}, train:true, words:'bodyweight reps timed holds cardio uncounted share',
      get({train,of,size}) {
        const parts = ['With weight','Reps only','Timed','Cardio'].map(key=>({key,value:0}));
        for (const f of lately(train,of.days)) for (const {e,sets} of f.done) for (const s of sets) {
          const i = e.rt==='c' || s.m || s.km || s.kc?3:isWeighted(s)?0:s.r>0?1:s.s>0?2:-1;
          if (i>=0) parts[i].value++;
        }
        const n = add(parts,p=>p.value), some = parts.filter(p=>p.value);
        return n?{parts:some.length>1?some:parts.filter((p,i)=>p.value || i===(parts[0].value?1:0)),note:size[1]===1?undefined:count(n,'set')}:none(train,'No sets in '+of.days+' days');
      }},
    {id:'load-bigsets', name:'Most volume in one set, by exercise', kind:'list', train:true, words:'biggest heaviest sets moved weight kg reps single best top',
      get({train,size}) {
        const rows = train.done().flatMap(({name,sessions})=>{
          let best = null;
          for (const {sets,at} of sessions) for (const s of sets) if (isWeighted(s) && (!best || load(s)>=load(best))) best = {...s,at};
          return best?[{name,best}]:[];
        }).sort((a,b)=>load(b.best)-load(a.best) || b.best.at-a.best.at);
        return rows.length?{rows:rows.slice(0,60).map(({name,best})=>[(size[0]>2?typed(best.w)+' × '+typed(best.r)+' ':'')+name,kg(load(best))]),total:rows.length,when:'all time'}:none(train,'No sets with weight yet');
      }}
  ]],
  ['Better and worse',[
    {id:'load-then', name:'Training now and 3 months ago', kind:'table', train:true, words:'compare 13 weeks earlier workouts sets volume kg per rep',
      get({train}) {
        const starts = [-28,-119].map(n=>shift(train.week,n)), stretch = start=>[0,7,14,21].map(n=>shift(start,n));
        if (!train.first || shift(train.first,-6)>starts[1]) return early(train);
        const [now,was] = starts.map(start=>{
          const weeks = stretch(start), facts = weeks.flatMap(day=>factsOf(train,day)), volumes = weeks.map(day=>inWeek(train,'volume',day)).filter(n=>n!=null), sets = weighted(facts);
          return [facts.length/4,add(facts,f=>f.sets)/4,volumes.length?kg(mean(volumes)):null,sets.length?kg(add(sets,load)/add(sets,s=>s.r)):null];
        });
        if (!was[0]) return {none:'No workouts 3 months ago'};
        return {head:['Average','Then','Now'],rows:['Workouts','Sets','Volume','Weight a rep'].map((name,i)=>[name,was[i],now[i]]),when:'weekly, over 4 weeks'};
      }},
    {id:'load-climb', name:'Longest climb in volume', kind:'facts', train:true, words:'weekly row streak rising higher growing more weeks',
      get({train,size}) {
        const weeks = every(train).map(start=>({start,n:inWeek(train,'volume',start)}));
        if (weeks.length<2) return early(train);
        let run = 0, best = {run:0};
        weeks.forEach((w,i)=>{ run = i && w.n!=null && weeks[i-1].n!=null && w.n>weeks[i-1].n?run+1:0; if (run && run>=best.run) best = {run,from:weeks[i-run],to:w}; });
        if (!best.run) return {none:weeks.some(w=>w.n)?'No week beat the one before':'No volume yet'};
        const end = (w,label)=>size[1]>1?[kilos(w.n),undefined,label+', kg']:[kilos(w.n),'kg',label];
        return {cells:[[best.run,'wk','Longest'],end(best.from,'From'),end(best.to,'To'),[run,'wk','Current']],note:span(best.from.start,best.to.start,train.today)};
      }},
    {id:'load-jumps', name:'Biggest jump and drop: {total}', kind:'lanes', asks:totals, train:true, words:'rise fall change most week to week',
      get({train,of,size}) {
        const weeks = every(train).map(start=>({start,n:inWeek(train,of.measure,start)}));
        if (weeks.length<3) return early(train);
        let up = null, down = null;
        weeks.forEach(({start,n},i)=>{
          const was = i?weeks[i-1].n:null;
          if (n==null || was==null) return;
          const by = exact(n-was);
          if (by>0 && (!up || by>=up.by)) up = {by,start};
          if (by<0 && (!down || by<=down.by)) down = {by,start};
        });
        const rows = [['Jump',up],['Drop',down]].filter(([,one])=>one).map(([name,{by,start}])=>({name:(size[0]>2?name+', ':'')+date(start,train.today),value:Math.abs(by),now:by>0,text:sign(by)+inWords(of.measure,Math.abs(by))}));
        return rows.length?{rows,note:'vs the week before'}:{none:weeks.some(w=>w.n)?'No change between weeks':'No '+inside(of.measure)+' yet'};
      }},
    {id:'load-monthpeak', name:'Biggest day each month: {total}', kind:'pins', asks:{measure:totals.measure.filter(key=>key!=='workouts')}, train:true, words:'best highest most peak record 12 months year',
      get({train,of}) {
        const months = [monthOf(train.today)], best = new Map();
        while (months.length<12) months.unshift(monthOf(shift(months[0]+'-01',-1)));
        for (const day of new Set(train.between(months[0]+'-01',train.today).map(f=>f.date))) {
          const n = train.total(of.measure,day,day), month = monthOf(day);
          if (n!=null && (!best.has(month) || n>=best.get(month).n)) best.set(month,{day,n});
        }
        const last = months.findLast(m=>best.get(m)?.n>0);
        if (!last) return none(train,'No '+inside(of.measure)+' in 12 months');
        const [value,unit] = amount(of.measure,best.get(last).n);
        return {value,unit,when:date(best.get(last).day,train.today),points:months.map(m=>({value:best.get(m)?.n ?? null,now:m===last,label:dayName(m+'-01',{month:'narrow'})}))};
      }},
    {id:'load-oncebest', name:'First week at your usual {total}', kind:'facts', asks:totals, train:true, words:'normal average now peak earlier progress ago',
      get({train,of,size}) {
        const weeks = every(train).map(start=>({start,n:inWeek(train,of.measure,start)}));
        if (weeks.length<12) return early(train);
        const usual = mean(weeks.slice(-4).map(w=>w.n).filter(n=>n!=null));
        if (!usual) return {none:'No '+inside(of.measure)+' in 4 weeks'};
        const one = weeks.find(w=>w.n!=null && exact(w.n)>=exact(usual));
        return {cells:[[daysBetween(one.start,train.week)/7,undefined,'Weeks ago'],[...amount(of.measure,one.n,true),size[1]>1?'That week':date(one.start,train.today)],[...amount(of.measure,usual,true),'Usual now']].map(c=>c.length<3?[c[0],undefined,c[1]]:c)};
      }}
  ]]
]];
