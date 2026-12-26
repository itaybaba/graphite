import {options} from '../options.js';
import {add, ago, count, date, dateOf, daysBetween, duration, exact, kilos, measures, oneRep, oneRepMax, percent, shift, show, weekdays} from '../tools.js';

const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
// The best estimated max of some sets. More than 12 reps say little about it.
const maxOf = sets=>top(sets.map(set=>set.r<=12?oneRepMax(set):0));
// On a machine that helps, more weight is easier.
const helped = e=>/assist/i.test(e.name);
// Without the body weight, shares of the added weight alone say nothing about strength.
const whole = lift=>lift.e.eq!=='Body weight';
// Every exercise with its days, oldest first, and the best max of each. A max of 0 is a day without one.
const known = new WeakMap();
function liftsOf(train) {
  if (!known.has(train)) known.set(train,train.done().filter(({e})=>!e.gone).map(({id,e,name,sessions})=>{
    const days = [];
    for (const s of sessions) {
      const max = helped(e)?0:maxOf(s.sets);
      if (days.at(-1)?.day===s.date) days.at(-1).max = Math.max(days.at(-1).max,max);
      else days.push({day:s.date,max});
    }
    return {id,e,name,days,max:top(days.map(d=>d.max))};
  }));
  return known.get(train);
}
const maxIn = (lift,from,to)=>top(lift.days.map(d=>d.day>=from && d.day<=to?d.max:0));
// How much more or less than before, from one share: 1.08 is +8%.
const change = share=>{
  const part = exact(share-1), n = +(Math.abs(part)*100).toFixed(1);
  return (part>0?'+':part<0?'−':'')+(part && !n?'<0.1':show(n))+'%';
};
// A name that fits a narrow row: the short one of the app, then DB and BB, then cut. No two in one widget are the same.
function brief(ids,train) {
  const used = new Set();
  return ids.map(id=>{
    let name = options.lift.word(id,train).trim();
    if (name.length>18) name = name.replace(/Dumbbell/g,'DB').replace(/Barbell/g,'BB');
    const cut = n=>name.length>n?name.slice(0,n-1).trim()+'…':name;
    let text = cut(18);
    for (let n=2;used.has(text);n++) text = cut(16)+' '+n;
    used.add(text);
    return text;
  });
}

// The narrow tile has no room for a date with a year next to a name, so it counts the days.
const dayIn = (size,day,today)=>size[0]>2?date(day,today):daysBetween(day,today);

const cardioOf = field=>one=>one.e.rt==='c' || one.e.gone?add(one.sets,set=>set[field]):0;
const amounts = {
  workouts:null, sets:one=>one.n, reps:one=>add(one.sets,set=>set.r), volume:one=>one.volume,
  time:(one,fact)=>fact.time*one.n/fact.sets, cardio:cardioOf('m'), distance:cardioOf('km'), burned:cardioOf('kc')
};
const written = (measure,n)=>measure==='time' || measure==='cardio'?duration(n):measure==='volume'?kilos(n)+' kg'
  :['workouts','sets','reps'].includes(measure)?count(n,measure.slice(0,-1)):show(n)+' '+measures[measure].unit;
const setsBy = list=>{ const by = new Map(); for (const fact of list) for (const {x,n} of fact.done) by.set(x,(by.get(x)||0)+n); return by; };
// Numbers and rings show only the name when there is nothing, so the reason goes there.
const noSets = days=>({none:'No sets in '+days+' days', name:'No sets logged in '+days+' days'});
const lately = (train,n)=>train.between(shift(train.today,1-n),train.today);

const SQUAT = 'Barbell Squat', BENCH = 'Barbell Bench Press - Medium Grip', DEADLIFT = 'Barbell Deadlift', PRESS = 'Standing Military Press', ROW = 'Bent Over Barbell Row';
const bests = (train,ids)=>ids.map(id=>liftsOf(train).find(lift=>lift.id===id)?.max || null);
// Isolation says how an exercise moves and not what it is for, so those also need a main muscle in common.
const alike = (a,b)=>a.pt===b.pt && (!['Isolation','Joint Action'].includes(a.pt) || a.p.some(muscle=>b.p.includes(muscle)));

export default ['Exercises',[
  ['Strength over time',[
    {id:'lifts-change', name:'Strength change by lift, {days}', kind:'list', asks:{days:[30,90,180]}, train:true, words:'1rm max gain loss progress stronger weaker percent',
      get({train,of}) {
        if (!train.first) return null;
        const n = of.days, from = shift(train.today,1-n), rows = [];
        for (const lift of liftsOf(train).filter(whole)) {
          const now = maxIn(lift,from,train.today), then = maxIn(lift,shift(from,-n),shift(from,-1));
          if (now && then) rows.push([lift.name,now/then]);
        }
        rows.sort((a,b)=>Math.abs(b[1]-1)-Math.abs(a[1]-1));
        return rows.length?{when:'vs '+n+' days before', rows:rows.slice(0,60).map(([name,share])=>[name,change(share)])}:{none:'No lift with a max in both periods'};
      }},
    // Stretches of 30 days that end today: a calendar month that has just begun would look like a loss.
    {id:'lifts-overall', name:'Overall strength change', kind:'line', train:true, words:'1rm max all lifts progress trend index average',
      get({train}) {
        if (!train.first) return null;
        const all = liftsOf(train).filter(whole).map(lift=>{
          const best = Array(6).fill(0);
          for (const {day,max} of lift.days) { const i = 5-Math.floor(daysBetween(day,train.today)/30); if (i>=0) best[i] = Math.max(best[i],max); }
          return best;
        }).filter(best=>best.every(Boolean));
        if (all.length<2) return {none:'Needs 2 lifts done every 30 days'};
        const points = best=>add(all,one=>one[best]/one[0])/all.length;
        return {value:change(points(5)), when:all.length+' lifts, 180 days', points:[0,1,2,3,4,5].map(i=>({value:exact(points(i)*100)}))};
      }},
    {id:'lifts-comeback', name:'Strength after a break', kind:'list', train:true, words:'1rm max pause return comeback time off layoff',
      get({train,size}) {
        if (!train.first) return null;
        const found = [];
        // One row for each lift: its latest break.
        for (const lift of liftsOf(train).filter(whole)) for (let i=lift.days.length-1;i>0;i--) {
          const now = lift.days[i], last = lift.days[i-1], away = daysBetween(last.day,now.day);
          if (away<28 || !now.max || !last.max) continue;
          found.push({id:lift.id,day:now.day,away,share:now.max/last.max});
          break;
        }
        if (!found.length) return {none:'No weighted lift after 28 days off'};
        const rows = found.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.away-a.away).slice(0,60), names = brief(rows.map(({id})=>id),train);
        // The narrow tile has no room for the length of the break.
        return {when:'of last max before', rows:rows.map(({away,share},i)=>[names[i]+(size[0]>2?' after '+show(away)+' days':''),percent(share*100)])};
      }}
  ]],
  ['Records',[
    {id:'lifts-ages', name:'How old your records are', kind:'lanes', train:true, words:'1rm max best age stale',
      get({train}) {
        const ages = [0,0,0,0];
        for (const lift of liftsOf(train)) {
          let best = null;
          for (const one of lift.days) if (one.max>(best?best.max+.01:0)) best = one;
          if (!best) continue;
          const age = daysBetween(best.day,train.today);
          ages[age<=30?0:age<=90?1:age<=365?2:3]++;
        }
        return add(ages)?{note:count(add(ages),'exercise'), rows:['Up to 30 days','31–90 days','91–365 days','Over 365 days'].map((name,i)=>({name,value:ages[i],text:show(ages[i])}))}:train.first?{none:'No weighted sets of 1–12 reps'}:null;
      }},
    {id:'lifts-weekday', name:'Workouts with a record by weekday', kind:'rows', train:true, words:'1rm max best day chance monday sunday',
      get({train}) {
        if (!train.first) return null;
        const from = shift(train.today,-364), seen = new Map(), days = weekdays.map(()=>[0,0]);
        for (const {date:day,done} of train.facts()) {
          let record = false;
          for (const {x,e,sets} of done) {
            const max = helped(e)?0:maxOf(sets);
            if (!max) continue;
            const one = seen.get(x) || {day,before:0,best:0};
            if (one.day!==day) Object.assign(one,{day,before:one.best});
            if (one.before && max>one.before+.01) record = true;
            one.best = Math.max(one.best,max);
            seen.set(x,one);
          }
          if (day<from) continue;
          const on = days[dateOf(day).getDay()];
          on[0]++;
          if (record) on[1]++;
        }
        if (!days.some(([all])=>all>=3)) return {none:'Needs 3 workouts on a weekday'};
        const first = weekdays.indexOf(train.weekStart);
        return {note:'365 days', full:100, rows:weekdays.map((_,i)=>{
          const at = (first+i)%7, [all,records] = days[at], share = all<3?null:records/all*100;
          return {name:weekdays[at], value:share, text:all<3?'—':show(records)+' of '+show(all)};
        })};
      }},
    {id:'lifts-idlegoal', name:'Goals you are not training, {days}', kind:'list', asks:{days:[14,30,60]}, train:true, words:'1rm target neglected forgotten',
      get({train,of,size}) {
        const goals = Object.entries(train.S.goals).filter(([id,goal])=>goal>0 && !train.ex(id).gone);
        if (!goals.length) return {none:'No 1RM goals set'};
        const open = goals.filter(([id,goal])=>exact(top(train.sessions(id).map(s=>s.max)))<goal);
        if (!open.length) return {none:'All goals reached'};
        const idle = open.map(([id])=>({name:train.ex(id).name,days:train.lift(id).since})).filter(({days})=>days==null || days>=of.days);
        const long = days=>days ?? Infinity;
        idle.sort((a,b)=>long(a.days)===long(b.days)?0:long(b.days)-long(a.days));
        return idle.length?{when:size[0]>2?'last done':'last done, days ago', rows:idle.slice(0,60).map(({name,days})=>[name,days==null?'Never':size[0]>2?ago(days):days])}:{none:'All open goals trained'};
      }},
    {id:'lifts-nogoal', name:'Most trained lifts without a goal', kind:'list', train:true, words:'1rm main target max missing',
      get({train}) {
        if (!train.first) return null;
        const from = shift(train.today,-89), lifts = [];
        for (const lift of liftsOf(train)) { const max = maxIn(lift,from,train.today); if (max) lifts.push({...lift,now:max,times:lift.days.filter(d=>d.day>=from).length}); }
        if (!lifts.length) return {none:'No max from 1–12 reps in 90 days'};
        const open = lifts.filter(lift=>!train.S.goals[lift.id]).sort((a,b)=>b.times-a.times || b.now-a.now);
        return open.length?{when:'max, 90 days', rows:open.slice(0,60).map(lift=>[lift.name,oneRep(lift.now)+' kg'])}:{none:'Every lift has a goal'};
      }}
  ]],
  ['Lifts side by side',[
    {id:'lifts-total', name:'Squat, bench and deadlift total', kind:'facts', train:true, words:'1rm max powerlifting big three sbd',
      get({train}) {
        const all = bests(train,[SQUAT,BENCH,DEADLIFT]);
        if (!all.some(Boolean)) return train.first?{none:'No squat, bench or deadlift max'}:null;
        // The total is that of the three numbers next to it, so each is rounded first.
        const total = add(all,max=>+(max||0).toFixed(1)), cell = (max,name)=>[max && oneRep(max),max?'kg':undefined,name];
        return {note:'all-time max', cells:[...['Squat','Bench','Deadlift'].map((name,i)=>cell(all[i],name)),cell(all.every(Boolean)?total:null,'Total')]};
      }},
    {id:'lifts-ratios', name:'How your main lifts compare', kind:'lanes', train:true, words:'1rm max ratio balance squat bench deadlift overhead press row percent',
      get({train}) {
        const [squat,bench,deadlift,press,row] = bests(train,[SQUAT,BENCH,DEADLIFT,PRESS,ROW]);
        const rows = [['Bench ÷ squat',bench,squat],['Squat ÷ deadlift',squat,deadlift],['Overhead ÷ bench',press,bench],['Row ÷ bench',row,bench]]
          .map(([name,a,b])=>({name,value:a && b?a/b*100:null,text:a && b?percent(a/b*100):'—'}));
        return rows.some(row=>row.value)?{note:'all-time max', full:100, rows}:train.first?{none:'No pair of main lifts to compare'}:null;
      }},
    {id:'lifts-alike', name:'Lifts like {exercise}', kind:'rows', asks:{lift:0}, train:true, words:'1rm max similar variation movement pattern compare',
      get({train,of}) {
        if (!train.first) return null;
        const chosen = train.ex(of.lift);
        if (chosen.eq==='Body weight' || helped(chosen)) return {none:'Not for body weight or assisted'};
        const all = liftsOf(train).filter(lift=>whole(lift) && lift.max), one = all.find(lift=>lift.id===of.lift);
        if (!one) return {none:'No weighted sets of 1–12 reps'};
        const others = all.filter(lift=>lift!==one && alike(one.e,lift.e)).sort((a,b)=>b.days.length-a.days.length).slice(0,6);
        if (!others.length) return {none:'No lifts like it yet'};
        const list = [one,...others].sort((a,b)=>b.max-a.max), names = brief(list.map(lift=>lift.id),train);
        return {note:'best max as logged', rows:list.map((lift,i)=>({name:names[i],value:lift.max/one.max*100,text:percent(lift.max/one.max*100),now:lift===one}))};
      }}
  ]],
  ['What you train',[
    {id:'lifts-top', name:'Exercises by {total}, {days}', kind:'rows', asks:{measure:['volume','sets','reps','workouts','time','cardio','distance','burned'],days:[30,7,90,365]}, train:true, words:'most top ranking',
      get({train,of}) {
        if (!train.first) return null;
        const by = new Map(), {measure} = of;
        for (const fact of lately(train,of.days)) {
          const seen = new Set();
          for (const one of fact.done) {
            // Deleted exercises have one name, so they are one row.
            const id = one.e.gone?'':one.x, n = measure==='workouts'?(seen.has(id)?0:1):amounts[measure](one,fact);
            seen.add(id);
            if (n>0) by.set(id,(by.get(id)||0)+n);
          }
        }
        if (!by.size) return {none:'No '+measures[measure].name.toLowerCase()+' in '+of.days+' days'};
        const list = [...by].sort((a,b)=>b[1]-a[1]).slice(0,7), names = brief(list.map(([id])=>id),train);
        return {note:measure==='time'?'time split by sets':by.size>7?'top 7 of '+by.size:undefined, rows:list.map(([id,n],i)=>({name:id?names[i]:'Deleted exercise',value:n,text:written(measure,exact(n))}))};
      }},
    {id:'lifts-variety', name:'Different exercises, {days}', small:'Exercises, {days}', kind:'num', asks:{days:[30,7,90]}, train:true, words:'variety number of how many',
      get({train,of}) {
        if (!train.first) return null;
        const n = of.days, from = shift(train.today,1-n), before = shift(from,-n), kinds = list=>new Set(list.flatMap(fact=>fact.done.map(one=>one.x))).size;
        const now = kinds(train.between(from,train.today));
        return {value:now, note:train.first<=before?'before that '+kinds(train.between(before,shift(from,-1))):undefined};
      }},
    {id:'lifts-core', name:'Exercises behind 80% of sets, {days}', kind:'num', asks:{days:[30,90,365]}, train:true, words:'most core main few',
      get({train,of}) {
        const sets = [...setsBy(lately(train,of.days)).values()].sort((a,b)=>b-a), all = add(sets);
        if (!all) return train.first?noSets(of.days):null;
        let n = 0;
        for (let sum=0;sum*5<all*4;n++) sum += sets[n];
        return {value:n, note:'of '+sets.length};
      }},
    {id:'lifts-favshare', name:'Sets spent on favorites, {days}', kind:'ring', asks:{days:[30,7,90,365]}, train:true, words:'favourites starred share percent',
      get({train,of}) {
        if (!train.first) return null;
        const favorites = new Set(train.S.favs.filter(id=>!train.ex(id).gone));
        if (!favorites.size) return {none:'No favorites marked', name:'No favorite exercises marked yet'};
        const sets = [...setsBy(lately(train,of.days))], all = add(sets,([,n])=>n), mine = add(sets,([id,n])=>favorites.has(id)?n:0);
        return all?{share:mine/all, value:percent(mine/all*100), note:show(mine)+' of '+show(all)}:noSets(of.days);
      }}
  ]],
  ['What you train',[
    {id:'lifts-new', name:'Newest exercises', kind:'list', train:true, words:'first time started latest recent',
      get({train,size}) {
        if (!train.first) return null;
        // The log can start with a warm-up only workout, so the first day is that of the first sets that count.
        const lifts = liftsOf(train).map(({name,days})=>({name,day:days[0].day})), start = lifts.reduce((a,{day})=>a && a<day?a:day,null);
        const rows = lifts.filter(({day})=>day>start).sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);
        return rows.length?{when:size[0]>2?'first done':'first done, days ago', rows:rows.slice(0,60).map(({name,day})=>[name,dayIn(size,day,train.today)])}:{none:'Nothing new since the first day'};
      }},
    {id:'lifts-once', name:'Exercises tried only once', kind:'list', train:true, words:'single one time never repeated',
      get({train,size}) {
        if (!train.first) return null;
        const until = shift(train.today,-14), rows = liftsOf(train).filter(({days})=>days.length===1 && days[0].day<=until).sort((a,b)=>a.days[0].day<b.days[0].day?1:a.days[0].day>b.days[0].day?-1:0);
        return rows.length?{when:size[0]>2?'14 or more days ago':'days ago', rows:rows.slice(0,60).map(({name,days})=>[name,dayIn(size,days[0].day,train.today)])}:{none:'None before the last 14 days'};
      }},
    {id:'lifts-own', name:'Your own exercises', kind:'list', train:true, words:'custom created made used',
      get({train}) {
        const own = new Map(train.S.custom.map(e=>[e.id,{name:e.name,days:new Set()}]));
        if (!own.size) return {none:'No exercises of your own'};
        for (const w of train.log) for (const {x} of w.ex) own.get(x)?.days.add(w.date);
        const rows = [...own.values()].sort((a,b)=>b.days.size-a.days.size);
        return {when:'days done', rows:rows.slice(0,60).map(({name,days})=>[name,days.size])};
      }}
  ]]
]];
