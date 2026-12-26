// One muscle: the days it is trained on, what the plan holds for it, its exercises, and how its strength moves.
import {TT} from '../../workout/tinytrain.js';
import {MUS, add, count, date, dateOf, daysBetween, exact, mean, oneRepMax, percent, shift, show, weekdays} from '../tools.js';

const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
// Cardio and stretches train no muscle here, the same as in the figures.
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const works = (e,muscle)=>trains(e) && e.p.includes(muscle);
const working = sets=>sets.filter(set=>set.t!=='W');
// The exercises of a workout that have the muscle as a main one, and all their sets.
const on = (fact,muscle)=>fact.done.filter(one=>works(one.e,muscle));
const setsOn = (fact,muscle)=>add(on(fact,muscle),one=>one.n);
const lately = (train,n)=>train.between(shift(train.today,1-n),train.today);
const daysOf = (facts,muscle)=>[...new Set(facts.filter(fact=>on(fact,muscle).length).map(fact=>fact.date))];
const none = (train,n)=>train.first?{none:'Not trained in '+n+' days'}:null;
const tally = (by,key,n=1)=>by.set(key,(by.get(key)||0)+n);
const ranked = by=>[...by].sort((a,b)=>b[1]-a[1]);
const nameOf = (train,x)=>train.ex(x).name.trim() || 'Exercise';
// Parts with nothing in them are left out, unless only one would stay. Then that one comes first.
const parts = pairs=>{ const all = pairs.map(([key,value])=>({key,value})), full = all.filter(p=>p.value>0); return full.length>1?full:all.sort((a,b)=>b.value-a.value).slice(0,2); };
// More than 12 reps say little about a max. On a machine that helps, more weight is easier.
const maxOf = (e,sets)=>/assist/i.test(e.name)?0:top(sets.map(set=>set.r<=12?oneRepMax(set):0));
const noMax = {none:'Needs weight and 12 reps or fewer'};
const change = share=>{
  const part = exact(share-1), n = +(Math.abs(part)*100).toFixed(1);
  return (part>0?'+':part<0?'−':'')+(part && !n?'<0.1':show(n))+'%';
};

// The exercises and the working sets a plan day holds for the muscle.
const plannedOn = (train,day,muscle)=>day.rest?[]:day.ex.filter(one=>works(train.ex(one.x),muscle) && working(one.sets).length);
const plannedSets = (train,day,muscle)=>add(plannedOn(train,day,muscle),one=>working(one.sets).length);
const noPlan = {none:'No plan chosen'}, notIn = {none:'Not in your plan'};
const lookBack = [30,90,180], lookFar = [90,30,180];

export default ['Muscles',[
  ['Training days',[
    {id:'mus-freq', name:'{Muscle} days per week, 12 weeks', kind:'bars', asks:{muscle:0}, train:true, words:'frequency times a week how often',
      get({train,of}) {
        const starts = train.weeks(12), days = daysOf(train.between(starts[0],train.today),of.muscle);
        if (!days.length) return train.first?{none:'Not trained in 12 weeks'}:null;
        const points = starts.map((start,i)=>{ const end = shift(start,6); return {value:end<train.first?null:days.filter(day=>day>=start && day<=end).length, now:i===11}; });
        return {value:points[11].value, unit:points[11].value===1?'day':'days', when:'this week', points};
      }},
    {id:'mus-weekday', name:'Weekdays you train {muscle}, {days}', kind:'rows', asks:{muscle:0,days:lookFar}, train:true, words:'usual day monday tuesday wednesday thursday friday saturday sunday',
      get({train,of}) {
        const days = daysOf(lately(train,of.days),of.muscle), n = Array(7).fill(0), first = weekdays.indexOf(train.weekStart);
        if (!days.length) return none(train,of.days);
        for (const day of days) n[dateOf(day).getDay()]++;
        return {rows:n.map((_,i)=>{ const at = (first+i)%7; return {name:weekdays[at], value:n[at], text:count(n[at],'time'), now:n[at]===top(n)}; })};
      }},
    {id:'mus-gaps', name:'Days between {muscle} workouts, {days}', kind:'rows', asks:{muscle:0,days:lookFar}, train:true, words:'gap rest recovery how long until next frequency',
      get({train,of}) {
        const days = daysOf(lately(train,of.days),of.muscle), n = Array(7).fill(0);
        if (days.length<2) return train.first?{none:'Fewer than 2 in '+of.days+' days'}:null;
        for (let i=1;i<days.length;i++) n[Math.min(7,daysBetween(days[i-1],days[i]))-1]++;
        return {rows:n.map((value,i)=>({name:i===6?'7 days or more':count(i+1,'day'), value, text:count(value,'time'), now:value===top(n)}))};
      }},
    {id:'mus-bestweek', name:'{Muscle} sets against your best week', kind:'track', asks:{muscle:0}, train:true, words:'record most this week compare',
      get({train,of,size}) {
        const by = new Map();
        for (const fact of train.facts()) { const n = setsOn(fact,of.muscle); if (n) tally(by,shift(fact.date,-((daysBetween(train.week,fact.date)%7+7)%7)),n); }
        if (!by.size) return train.first?{none:'Never trained'}:null;
        const now = by.get(train.week)||0, wide = size[0]>2;
        by.delete(train.week);
        // The name of the big one does not fit the small one.
        const unit = now===1?'set':'sets', name = wide?{}:{name:MUS[of.muscle]+' this week'};
        if (!by.size) return {...name, value:now, unit, note:wide?'no week before this one':'first week'};
        const best = top([...by.values()]), day = [...by].findLast(([,n])=>n===best)[0], start = 'week of '+date(day,train.today);
        return {...name, value:now, unit, share:now/best, note:now>best?wide?'most so far, before '+show(best):'before '+show(best):wide?'best '+show(best)+', '+start:'best '+show(best)};
      }}
  ]],
  ['Against the plan',[
    {id:'mus-next', name:'Next {muscle} day in the plan', kind:'text', asks:{muscle:0}, train:true, words:'when upcoming scheduled routine workout',
      get({train,of}) {
        const {plan} = train;
        if (!plan) return noPlan;
        const sets = day=>plannedSets(train,day,of.muscle), told = (when,day)=>({title:[when,day.name.trim()].filter(Boolean).join(', '), note:count(sets(day),'set')});
        if (plan.type==='num') {
          const last = train.log.findLast(w=>plan.days.some(d=>d.id===w.day)), from = last?plan.days.findIndex(d=>d.id===last.day):-1;
          for (let i=1;i<=plan.days.length;i++) { const at = (from+i)%plan.days.length; if (sets(plan.days[at])) return told('Day '+(at+1),plan.days[at]); }
          return notIn;
        }
        const has = plan.days.filter(sets), now = dateOf(train.today).getDay();
        for (let i=0;i<=7;i++) {
          const day = has.find(d=>d.day===(now+i)%7 && (i || !train.doneToday(d)));
          if (day) return told(i===0?'Today':i===1?'Tomorrow':i===7?'In 7 days':weekdays[day.day],day);
        }
        return has.length?told('Any day',has[0]):notIn;
      }},
    {id:'mus-plandone', name:'{Muscle} sets vs plan', kind:'track', asks:{muscle:0}, train:true, words:'planned done this week left progress routine',
      get({train,of}) {
        const {plan} = train;
        if (!plan) return noPlan;
        const goal = add(plan.days,day=>plannedSets(train,day,of.muscle));
        if (!goal) return notIn;
        if (!train.first) return null;
        let facts;
        if (plan.type==='num') {
          // A round starts with the first day of the plan. Before that was ever done it starts with the first workout from the plan.
          const first = plan.days.find(d=>!d.rest).id, ids = new Set(plan.days.map(d=>d.id)), last = train.log.findLastIndex(w=>w.day===first), start = last<0?train.log.findIndex(w=>ids.has(w.day)):last;
          facts = start<0?[]:train.facts().slice(start);
        } else facts = train.between(train.week,train.today);
        const done = add(facts,fact=>setsOn(fact,of.muscle));
        return {value:done, unit:'of '+show(goal), share:done/goal, note:plan.type==='num'?'this round':'this week'};
      }},
    {id:'mus-skipped', name:'Planned {muscle} exercises you skip', kind:'list', asks:{muscle:0}, train:true, words:'missed left out not done routine',
      get({train,of}) {
        if (!train.plan) return noPlan;
        if (!train.plan.days.some(day=>plannedOn(train,day,of.muscle).length)) return notIn;
        const days = new Map(train.plan.days.map(day=>[day.id,new Set(plannedOn(train,day,of.muscle).map(one=>one.x))])), by = new Map();
        for (const {w,done} of lately(train,28)) for (const x of days.get(w.day)||[]) {
          if (!by.has(x)) by.set(x,[0,0]);
          const n = by.get(x);
          n[1]++;
          if (!done.some(one=>one.x===x)) n[0]++;
        }
        if (!by.size) return train.first?{none:'Its plan day not done in 28 days'}:null;
        const rows = [...by].filter(([,[n]])=>n).sort(([,a],[,b])=>b[0]-a[0] || a[1]-b[1]);
        return rows.length?{when:'28 days', rows:rows.map(([x,[n,all]])=>[nameOf(train,x),show(n)+' of '+count(all,'time')])}:{none:'None skipped in 28 days'};
      }},
    {id:'mus-extra', name:'{Muscle} sets outside the plan, {days}', kind:'ring', asks:{muscle:0,days:lookBack}, train:true, words:'extra unplanned share added',
      get({train,of}) {
        if (!train.plan) return noPlan;
        // A workout is held against its own plan day, also when that is in another plan. If the day is deleted, what it held is not known.
        const days = new Map(train.S.plans.flatMap(plan=>plan.days).map(day=>[day.id,new Set(day.ex.map(one=>one.x))]));
        let all = 0, extra = 0, lost = false;
        for (const fact of lately(train,of.days)) {
          const held = fact.w.day?days.get(fact.w.day):new Set();
          for (const {x,n} of on(fact,of.muscle)) if (!held) lost = true; else { all += n; if (!held.has(x)) extra += n; }
        }
        return all?{share:extra/all, value:percent(extra/all*100), note:show(extra)+' of '+count(all,'set')}:lost?{none:'Its plan day was deleted'}:none(train,of.days);
      }}
  ]],
  ['Inside a workout',[
    {id:'mus-order', name:'When {muscle} comes in a workout, {days}', kind:'stack', asks:{muscle:0,days:lookBack}, train:true, words:'exercise order first last position start',
      get({train,of,size}) {
        const n = [0,0,0,0];
        for (const {done} of lately(train,of.days)) {
          const i = done.findIndex(one=>works(one.e,of.muscle));
          if (i>=0) n[Math.min(3,new Set(done.slice(0,i).map(one=>one.x)).size)]++;
        }
        const all = add(n);
        return all?{parts:parts(['First','Second','Third','Later'].map((key,i)=>[key,n[i]])), ...(size[1]>1?{note:count(all,'workout')}:{})}:none(train,of.days);
      }},
    {id:'mus-opener', name:'What you start {muscle} with, {days}', kind:'list', asks:{muscle:0,days:lookFar}, train:true, words:'first exercise opener begin order',
      get({train,of}) {
        const by = new Map();
        for (const fact of lately(train,of.days)) { const one = on(fact,of.muscle)[0]; if (one) tally(by,one.x); }
        return by.size?{rows:ranked(by).slice(0,60).map(([x,n])=>[nameOf(train,x),count(n,'time')]), total:by.size}:none(train,of.days);
      }},
    {id:'mus-mainhelp', name:'{Muscle}: main and helper work, {days}', kind:'stack', asks:{muscle:0,days:lookBack}, train:true, words:'direct indirect secondary sets share',
      get({train,of,size}) {
        let main = 0, helper = 0;
        for (const {done} of lately(train,of.days)) for (const {e,n} of done) if (works(e,of.muscle)) main += n; else if (trains(e) && e.s.includes(of.muscle)) helper += n;
        return main+helper?{parts:parts([['Main',main],['Helper',helper]]), ...(size[1]>1?{note:count(main+helper,'set')}:{})}:none(train,of.days);
      }},
    {id:'mus-helpers', name:'Helper work for {muscle}, {days}', kind:'list', asks:{muscle:0,days:lookBack}, train:true, words:'hidden indirect secondary exercises sets also',
      get({train,of}) {
        const by = new Map();
        for (const {done} of lately(train,of.days)) for (const {x,e,n} of done) if (trains(e) && !e.p.includes(of.muscle) && e.s.includes(of.muscle)) tally(by,x,n);
        return by.size?{rows:ranked(by).slice(0,60).map(([x,n])=>[nameOf(train,x),count(n,'set')]), total:by.size}:train.first?{none:'No helper work in '+of.days+' days'}:null;
      }},
    {id:'mus-heavylight', name:'Reps per set by {muscle} day', kind:'pins', asks:{muscle:0}, train:true, words:'heavy light average low high',
      get({train,of}) {
        const by = new Map();
        for (const fact of train.facts()) for (const {sets} of on(fact,of.muscle)) for (const {r} of sets) if (r>0) { if (!by.has(fact.date)) by.set(fact.date,[]); by.get(fact.date).push(r); }
        const days = [...by].slice(-10);
        if (days.length<3) return train.first?{none:'Needs 3 days with reps'}:null;
        const points = days.map(([,reps],i)=>({value:mean(reps), now:i===days.length-1})), [day] = days.at(-1);
        return {value:show(+points.at(-1).value.toFixed(1)), unit:'reps', when:day===train.today?'today':date(day,train.today), points};
      }}
  ]],
  ['Exercises and strength',[
    {id:'mus-untried', name:'{Muscle} exercises you never did', kind:'list', asks:{muscle:0}, train:true, words:'new ideas untried library list equipment',
      get({train,of}) {
        if (!train.first) return null;
        const did = new Set(train.log.flatMap(w=>w.ex.map(one=>one.x))), used = new Set(lately(train,90).flatMap(({done})=>done.map(one=>one.e.eq)));
        // The list has the most common exercises first.
        const all = [...TT.map(([id,name,eq,p,,pt,rt])=>({id,name,eq,p,pt,rt})),...train.S.custom].filter(e=>works(e,of.muscle));
        if (!all.length) return {none:'No exercises for it'};
        const rows = all.filter(e=>!did.has(e.id)).sort((a,b)=>used.has(b.eq)-used.has(a.eq));
        return rows.length?{total:rows.length, rows:rows.slice(0,60).map(e=>[e.name.trim() || 'Exercise',e.eq])}:{none:'You have done them all'};
      }}
  ]],
  ['Exercises and strength',[
    {id:'mus-strength', name:'{Muscle} strength over time', kind:'line', asks:{muscle:0}, train:true, words:'1rm max trend progress stronger weaker 12 weeks percent',
      get({train,of}) {
        const starts = train.weeks(12), lifts = [], week = day=>Math.floor(daysBetween(starts[0],day)/7);
        let why = {none:'Needs 3 weeks of one lift'};
        for (const {e,sessions} of train.done()) {
          const recent = works(e,of.muscle)?sessions.filter(s=>s.date>=starts[0]):[];
          if (new Set(recent.map(s=>week(s.date))).size<3) continue;
          // Without the body weight, shares of the added weight alone say nothing about strength.
          if (e.eq==='Body weight') { why = {none:'Body weight exercises do not count'}; continue; }
          const best = Array(12).fill(0), days = [];
          for (const {date:day,sets} of recent) { const max = maxOf(e,sets); if (max) { best[week(day)] = Math.max(best[week(day)],max); days.push(day); } }
          if (best.filter(Boolean).length>=3) lifts.push({best,days,first:0,level:0}); else why = noMax;
        }
        if (!lifts.length) return train.first?why:null;
        // An exercise that starts later starts at the level the others have then, and one without sets in a week keeps its last level.
        let level = 1;
        const points = starts.map((_,i)=>{
          const old = lifts.filter(one=>one.first);
          for (const one of old) if (one.best[i]) one.level = one.best[i]/one.first;
          if (old.length) level = mean(old.map(one=>one.level));
          for (const one of lifts) if (!one.first && one.best[i]) { one.first = one.best[i]/level; one.level = level; }
          return {value:lifts.some(one=>one.first)?exact(level*100):null};
        });
        const days = lifts.flatMap(one=>one.days).sort();
        return {value:change(level), when:date(days[0],train.today)+' – '+date(days.at(-1),train.today), points:points.slice(week(days[0]),week(days.at(-1))+1)};
      }},
    {id:'mus-stuck', name:'{Muscle} exercises without a new best', kind:'list', asks:{muscle:0}, train:true, words:'stuck plateau stalled 1rm max record weeks',
      get({train,of}) {
        const from = shift(train.today,-41), rows = [];
        let often = false, rated = false;
        for (const {e,name,sessions} of train.done()) {
          if (!works(e,of.muscle) || new Set(sessions.filter(s=>s.date>=from).map(s=>s.date)).size<3) continue;
          often = true;
          let best = 0, day = null;
          for (const s of sessions) { const max = maxOf(e,s.sets); if (max>best+.01) { best = max; day = s.date; } }
          if (!day) continue;
          rated = true;
          const days = daysBetween(day,train.today);
          if (days>28) rows.push([name.trim() || 'Exercise',days]);
        }
        if (!rows.length) return rated?{none:'All had a new best in 28 days'}:often?noMax:train.first?{none:'None done 3 times in 6 weeks'}:null;
        rows.sort((a,b)=>b[1]-a[1]);
        return {when:'since the best 1RM', total:rows.length, rows:rows.slice(0,60).map(([name,days])=>[name,count(Math.floor(days/7),'week')])};
      }}
  ]]
]];
