// How much work the workouts hold: volume against time, sets and weights, and one week against the others.
import {add, daysBetween, duration, exact, kilos, mean, measures, percent, percents, range, shift, show} from '../tools.js';

const period = {days:[90,30,180,365]};
const lately = (train,days)=>train.between(shift(train.today,1-days),train.today);
const weighted = facts=>facts.flatMap(f=>f.done.flatMap(one=>one.sets.filter(s=>s.w>0 && s.r>0)));
const load = s=>s.w*s.r;
// An amount as the other training widgets write it: the text and its unit.
const amount = (key,n)=>{
  if (key==='volume') return [kilos(n),'kg'];
  if (key!=='time' && key!=='cardio') return [show(n),measures[key].unit || undefined];
  return Math.round(n)>=60 || (n>0 && n<.5)?[duration(n)]:[show(Math.round(n)),'min'];
};
const inWords = (key,n)=>amount(key,n).filter(Boolean).join(' ');
const counted = {workouts:'workout',sets:'set',reps:'rep'};
const inside = key=>measures[key].name.toLowerCase();
const signed = (n,write=show)=>(n>0?'+':n<0?'−':'')+write(Math.abs(n));
// Before the first workout the widget says that there are none, after it what is missing.
const none = (train,text)=>train.first?{none:text}:null;
const early = train=>none(train,'Not enough weeks yet');

// The last n weeks that are over, from the week of the first workout on.
const finished = (train,n)=>train.first && n>0?train.weeks(n+1).slice(0,-1).filter(start=>shift(start,6)>=train.first):[];
const inWeek = (train,key,start)=>train.total(key,start,shift(start,6));

const pace = facts=>{ const timed = facts.filter(f=>f.volume>0 && f.time>0); return {n:timed.length, value:timed.length?add(timed,f=>f.volume)/add(timed,f=>f.time):null}; };
const lengths = [['Under 30 min',0,30],['30–44 min',30,45],['45–59 min',45,60],['60–74 min',60,75],['75–89 min',75,90],['90 min or more',90,Infinity]];
const times = [['Before 11:00',0,11],['11:00–16:00',11,16],['16:00–20:00',16,20],['From 20:00',20,24]];
const weights = [['Under 10 kg',0,10],['10–19.9 kg',10,20],['20–39.9 kg',20,40],['40–59.9 kg',40,60],['60–79.9 kg',60,80],['80–99.9 kg',80,100],['100 kg or more',100,Infinity]];

// What a week's volume is made of: these four multiplied.
const factors = facts=>{
  const lists = facts.map(f=>weighted([f])).filter(list=>list.length), sets = lists.flat(), reps = add(sets,s=>s.r), volume = add(sets,load);
  return sets.length?{volume, parts:[lists.length,sets.length/lists.length,reps/sets.length,volume/reps]}:null;
};
const change = (now,was)=>{ const p = exact((now/was-1)*100); return signed(Math.abs(p)<1?+p.toFixed(1):Math.round(p))+'%'; };

export default ['Training',[
  ['Time and pace',[
    {id:'load-bylength', name:'Pace by workout length, {days}', kind:'rows', asks:period, train:true, words:'volume kg per minute short long duration density speed',
      get({train,of}) {
        const facts = lately(train,of.days);
        // By whole minutes, as the length of a workout is written.
        const rows = lengths.map(([name,from,to])=>({name,...pace(facts.filter(f=>Math.round(f.time)>=from && Math.round(f.time)<to))})).filter(r=>r.n);
        return rows.length?{rows:rows.map(({name,value})=>({name,value,text:kilos(value)+' kg/min'})),note:'volume per minute'}:none(train,'No timed volume in '+of.days+' days');
      }},
    {id:'load-daytime', name:'Pace by time of day, {days}', kind:'lanes', asks:period, train:true, words:'volume kg per minute morning noon afternoon evening hour density speed',
      get({train,of,size}) {
        const facts = lately(train,of.days).filter(f=>f.w.at>0), hour = f=>new Date(f.w.at).getHours();
        const rows = times.map(([name,from,to])=>({name,...pace(facts.filter(f=>hour(f)>=from && hour(f)<to))}));
        return rows.some(r=>r.n)?{rows:rows.map(({name,value,n})=>({name,value,text:n?kilos(value)+' kg/min'+(size[0]===4?', '+n+'×':''):'—'})),note:'volume per minute'}:none(train,'No timed volume in '+of.days+' days');
      }},
    {id:'load-paceweight', name:'Sets per hour against weight', kind:'scatter', train:true, words:'pace heavier slower speed rest density',
      get({train}) {
        const points = train.facts().filter(f=>f.time>0 && f.volume>0).slice(-30).map(f=>({x:f.volume/add(weighted([f]),s=>s.r),y:f.sets/f.time*60}));
        return points.length<5?none(train,'Not enough workouts yet'):{points,x:'Kg per rep',y:'Sets per hour',when:'last '+points.length+' workouts'};
      }}
  ]],
  ['Sets and weights',[
    {id:'load-avgset', name:'Average weighted set, {days}', kind:'facts', asks:{days:[30,7,90,365]}, train:true, words:'reps kg volume mean usual typical',
      get({train,of}) {
        const sets = weighted(lately(train,of.days)), reps = add(sets,s=>s.r), volume = add(sets,load);
        return sets.length?{cells:[[reps/sets.length,undefined,'Reps per set'],[kilos(volume/reps),'kg','Per rep'],[kilos(volume/sets.length),'kg','Per set']]}:none(train,'No weighted sets in '+of.days+' days');
      }},
    {id:'load-byweight', name:'Volume by weight used, {days}', kind:'rows', asks:period, train:true, words:'light heavy kg share load',
      get({train,of}) {
        const sets = weighted(lately(train,of.days)), values = weights.map(([,from,to])=>add(sets,s=>s.w>=from && s.w<to?load(s):0)), texts = percents(values);
        return sets.length?{rows:weights.map(([name],i)=>({name,value:values[i],text:texts[i]})),note:'of '+kilos(add(values))+' kg'}:none(train,'No volume in '+of.days+' days');
      }},
    {id:'load-setsper', name:'Sets per exercise, {days}', kind:'rows', asks:period, train:true, words:'how many share',
      get({train,of}) {
        const values = [0,0,0,0,0,0];
        for (const f of lately(train,of.days)) {
          const by = new Map();
          for (const {x,e,n,sets} of f.done) if (e.rt!=='c' && !(e.gone && sets.some(s=>s.m || s.km || s.kc))) by.set(x,(by.get(x)||0)+n);
          for (const n of by.values()) values[Math.min(n,6)-1]++;
        }
        const texts = percents(values);
        return add(values)?{rows:values.map((value,i)=>({name:i===0?'1 set':i===5?'6 sets or more':i+1+' sets',value,text:texts[i]})),note:'share of exercises'}:none(train,'No sets in '+of.days+' days');
      }},
    {id:'load-exercises', name:'Volume by number of exercises, {days}', kind:'scatter', asks:{days:[90,30,180]}, train:true, words:'more workout size',
      get({train,of}) {
        const points = lately(train,of.days).filter(f=>f.volume>0).slice(-200).map(f=>({x:new Set(f.done.map(one=>one.x)).size,y:f.volume}));
        return points.length<5?none(train,'Not enough workouts in '+of.days+' days'):{points,x:'Exercises',y:'Volume',when:points.length+' workouts'};
      }}
  ]],
  ['Week by week',[
    {id:'load-forecast', name:'{Total} by week’s end', kind:'track', asks:{measure:0}, train:true, words:'expected this week forecast projection end finish will',
      get({train,of,size}) {
        const weeks = finished(train,8), into = daysBetween(train.week,train.today), so = train.thisWeek(of.measure);
        if (weeks.length<4) return early(train);
        if (so==null) return null;
        let end = so;
        for (let day=into+1;day<7;day++) end += mean(weeks.map(start=>shift(start,day)).filter(d=>d>=train.first).map(d=>train.total(of.measure,d,d)).filter(n=>n!=null)) || 0;
        const [value,unit] = amount(of.measure,of.measure==='workouts'?+end.toFixed(1):end);
        if (!(end>0)) return null;
        // The small tile has no room for a long note or name.
        const wide = size[0]===4, name = wide?'Expected '+inside(of.measure)+' by week’s end':{time:'Training by week’s end',burned:'Cardio kcal by week’s end'}[of.measure];
        return {value,unit,share:so/end,note:wide || counted[of.measure]?inWords(of.measure,so)+' so far':undefined,...(name && {name})};
      }},
    {id:'load-why', name:'Why volume changed last week', kind:'table', train:true, words:'compare workouts sets reps weight kg reason',
      get({train}) {
        const [was,now] = [-14,-7].map(n=>factors(train.between(shift(train.week,n),shift(train.week,n+6))));
        if (!was || !now) return none(train,'Nothing to compare');
        return {when:'volume '+change(now.volume,was.volume),head:['','Before','Last week','Change'],
          rows:['Workouts','Sets each','Reps/set','Kg/rep'].map((name,i)=>[name,show(was.parts[i]),show(now.parts[i]),change(now.parts[i],was.parts[i])])};
      }}
  ]],
  ['Week by week',[
    {id:'load-easy', name:'Weeks since an easy week', kind:'ticks', train:true, words:'deload light rest recovery off volume',
      get({train,size}) {
        const known = new Set(finished(train,16)), starts = train.weeks(17).slice(0,-1), values = starts.map(start=>known.has(start)?inWeek(train,'volume',start):null);
        const marks = values.map((n,i)=>{ const before = values.slice(Math.max(0,i-4),i); return i<4 || n==null || before.some(b=>b==null)?null:n===0 || n<mean(before)*.7; }).slice(4);
        const judged = marks.filter(m=>m!=null).length, newest = marks.lastIndexOf(true), since = marks.length-1-newest;
        if (!judged) return none(train,'Not enough weeks with volume');
        return {...(newest<0?{value:'None',unit:'in '+judged+(judged===1?' week':' weeks')}:{value:since,unit:since===1?'week':'weeks'}),note:size[0]===4?'easy: under 70% of usual':undefined,marks};
      }},
    {id:'load-steady', name:'Steady {total}', kind:'ticks', asks:{measure:0}, train:true, words:'weeks close near average consistent regular same',
      get({train,of,size}) {
        const values = finished(train,12).map(start=>inWeek(train,of.measure,start)), known = values.filter(n=>n!=null), middle = mean(known);
        if (known.length<4) return values.length<4?early(train):{none:'Amounts missing in these weeks'};
        if (!middle) return {none:'No '+inside(of.measure)+' in '+known.length+' weeks'};
        const marks = values.map(n=>n==null?null:exact(Math.abs(n-middle))<=exact(middle*.2));
        return {value:marks.filter(Boolean).length,unit:'of '+known.length+' weeks',note:size[0]===4?'within 20% of average':undefined,marks};
      }},
    {id:'load-topday', name:'Biggest day’s share of a week’s volume', kind:'ring', train:true, words:'part spread even mean top 8 weeks',
      get({train}) {
        const weeks = finished(train,8).flatMap(start=>{
          const by = new Map();
          for (const f of train.between(start,shift(start,6))) if (f.volume>0) by.set(f.date,(by.get(f.date)||0)+f.volume);
          const days = [...by.values()];
          return days.length>1?[Math.max(...days)/add(days)]:[];
        });
        const share = mean(weeks);
        return weeks.length?{value:percent(share*100),share,note:weeks.length===1?'1 week':weeks.length+'-week average'}:none(train,'No week with two training days');
      }},
    {id:'load-backtoback', name:'Above-average volume days in a row', kind:'dots', train:true, words:'big heavy hard consecutive two back to back',
      get({train}) {
        const by = new Map();
        for (const f of lately(train,90)) by.set(f.date,(by.get(f.date)||0)+f.volume);
        const volumes = [...by.values()].filter(n=>n>0), usual = mean(volumes);
        if (!volumes.length) return none(train,'No volume in 90 days');
        if (volumes.length<5) return none(train,'Not enough workouts yet');
        const big = day=>by.get(day)>usual, days = range(train.today,30);
        if (!days.some(day=>by.get(day)>0)) return none(train,'No volume in 30 days');
        const n = days.filter((day,i)=>i && big(day) && big(days[i-1])).length;
        return {value:n,unit:n===1?'time':'times',when:'30 days',dots:days.map(day=>day<train.first?null:big(day)?1:by.has(day)?.12:0)};
      }}
  ]]
]];
