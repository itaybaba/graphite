// The sets of each muscle: where this week ends, what a workout adds, what one exercise brings, and what comes before a muscle’s own sets.
import {GROUPS, MUS, dateOf, daysBetween, exact, mean, shift, show} from '../tools.js';

const working = sets=>sets.filter(set=>set.t!=='W');
// Cardio and stretches train no muscle here, the same as in the figures.
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const tally = (by,key,n)=>by.set(key,(by.get(key)||0)+n);
// A table with four columns has room for eight letters or so.
const short = {Shoulders:'Delts', 'Upper Leg':'Thighs', 'Lower Leg':'Low Leg', Hamstrings:'Hams', 'Rotator Cuff':'Rot. Cuff', 'Lower Back':'Low Back', 'Rear Delts':'Rear Delt', 'Inner Thighs':'Adductor', 'Outer Hips':'Abductor'}, brief = name=>short[name] || name;
const tenth = n=>+n.toFixed(1);
// An exercise counts once for a group, also when it trains two muscles of it.
const groupsOf = e=>trains(e)?GROUPS.filter(([,muscles])=>muscles.some(muscle=>e.p.includes(muscle))).map(([name])=>name):[];
const byGroup = (list,into=new Map())=>{ for (const {e,n} of list) if (n) for (const group of groupsOf(e)) tally(into,group,n); return into; };
const byMuscle = (list,into=new Map())=>{ for (const {e,n} of list) if (trains(e)) for (const muscle of e.p) tally(into,muscle,n); return into; };

export default ['Muscles',[
  ['Against the plan',[
    {id:'mile-weekend', name:'Muscle sets by the end of this week', kind:'table', train:true, words:'forecast projection planned remaining usual groups weekly',
      get({train}) {
        const {plan,week,today,first} = train;
        if (!plan?.days.length || plan.type==='num') return {none:'Needs a weekly plan'};
        const past = train.weeks(9).slice(0,-1).filter(start=>first && shift(start,6)>=first), weeks = past.map(start=>byGroup(train.between(start,shift(start,6)).flatMap(fact=>fact.done)));
        const now = byGroup(train.between(week,today).flatMap(fact=>fact.done)), did = new Set(train.log.filter(w=>w.date>=week).map(w=>w.day)), left = new Set(Array.from({length:7},(_,i)=>shift(week,i)).filter(day=>day>=today).map(day=>dateOf(day).getDay()));
        const held = days=>byGroup(days.flatMap(d=>d.ex).map(one=>({e:train.ex(one.x),n:working(one.sets).length})));
        const days = plan.days.filter(d=>!d.rest), all = held(days), more = held(days.filter(d=>!did.has(d.id) && (d.day==null || left.has(d.day))));
        const rows = GROUPS.map(([name])=>name).filter(name=>all.has(name) || now.has(name) || weeks.some(by=>by.has(name))).map(name=>{
          const done = now.get(name)||0, end = done+(more.get(name)||0), usual = weeks.length<3?null:mean(weeks.map(by=>by.get(name)||0));
          return {name,done,end,usual,under:usual==null?0:usual-end};
        }).sort((a,b)=>b.under-a.under);
        return rows.length?{head:['Muscles','So far','At end','Usual'], rows:rows.map(({name,done,end,usual})=>[brief(name),done,end,usual==null?null:tenth(usual)]), when:'if you do the plan'}:{none:'No muscles in your plan'};
      }}
  ]],
  ['Inside a workout',[
    {id:'mile-withthis', name:'Week’s muscle sets with this workout', kind:'table', train:true, words:'now running live during session total last week',
      get({train}) {
        const {run} = train.S;
        if (!run) return {none:'Shows during a workout'};
        const own = byMuscle(run.ex.map(one=>({e:train.ex(one.x),n:working(one.sets).filter(set=>set.done).length})));
        if (!own.size) return {none:'No muscles in this workout'};
        const [before] = train.weeks(2), end = shift(before,6), week = byMuscle(train.between(train.week,train.today).flatMap(fact=>fact.done)), last = train.first<=end?byMuscle(train.between(before,end).flatMap(fact=>fact.done)):null;
        return {head:['Muscle','Workout','This week','Last week'], rows:[...own].sort((a,b)=>b[1]-a[1]).map(([muscle,n])=>[brief(MUS[muscle]),n,n+(week.get(muscle)||0),last && (last.get(muscle)||0)]), when:'finished sets'};
      }}
  ]],
  ['Exercises and strength',[
    {id:'mile-ifdropped', name:'Sets a muscle loses without {exercise}', kind:'rows', asks:{lift:0}, train:true, words:'drop remove skip replace share main helper contribution',
      get({train,of}) {
        const e = train.ex(of.lift);
        if (e.rt==='c') return {none:'Cardio trains no muscle here'};
        if (!trains(e)) return {none:'Stretches train no muscle here'};
        if (!train.first) return null;
        const main = new Map(), help = new Map();
        let own = 0;
        for (const {done} of train.between(shift(train.today,-27),train.today)) for (const one of done) {
          if (one.x===of.lift) own += one.n;
          if (!one.trains) continue;
          for (const muscle of one.e.p) tally(main,muscle,one.n);
          for (const muscle of one.e.s) tally(help,muscle,one.n);
        }
        if (!own) return {none:'Not done in 28 days'};
        // Someone who started less than 28 days ago has fewer weeks. Two amounts that differ are not written the same.
        const days = Math.min(28,Math.max(7,daysBetween(train.first,train.today)+1)), a = own*7/days, whole = n=>show(n<10?tenth(n):Math.round(n)), told = all=>{ const texts = [a,all].map(whole); return (a<all && texts[0]===texts[1]?[a,all].map(n=>n.toFixed(1)):texts).join(' of '); };
        const rows = [[e.p,main,''],[e.s,help,' helper']].flatMap(([muscles,sets,mark])=>muscles.map(muscle=>{ const all = sets.get(muscle)*7/days; return {name:MUS[muscle], value:exact(a/all), text:told(all)+mark, now:!mark}; }).sort((a,b)=>b.value-a.value));
        return rows.length?{full:1, note:'sets a week, '+days+' days', rows:rows.slice(0,7)}:{none:'No muscles known for it'};
      }}
  ]]
]];
