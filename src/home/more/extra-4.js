// Strength on each plan, plan workouts next to your own, what short workouts lack, slips in the log, and the angles, sides and weights you train with.
import {options} from '../options.js';
import {add, count, dayName, daysBetween, duration, exact, groupBy, median, percent, shift, show, typed} from '../tools.js';

const spans = first=>({days:[first,...[30,90,180,365].filter(n=>n!==first)]});
const recent = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Before the first workout the tile has its own words for it.
const none = (train,text)=>train.first?{none:text}:null;
const noWorkouts = (train,days)=>none(train,'No workouts in '+days+' days');
// The sets that train a muscle, without those of a deleted exercise: nothing is known about it any more.
const known = one=>one.trains && !one.e.gone;
const word = (x,train)=>options.lift.word(x,train).trim();
const called = w=>w.name.trim() || 'Workout';
// In the square a long value leaves too little of the name.
const narrow = size=>size[0]===2;
const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
// A change under one percent keeps its digits, so it does not read as none.
const signed = n=>!exact(n)?'0%':(n>0?'+':'−')+(Math.abs(n)<1?show(Math.abs(n)):show(Math.round(Math.abs(n))))+'%';

const tilt = name=>/\bincline\b/i.test(name)?'Incline':/\bdecline\b/i.test(name)?'Decline':'Flat';
const isPress = one=>known(one) && one.e.pt==='Horizontal Push' && one.e.p.includes('chest') && !/\bdips?\b|push[- ]?ups?\b/i.test(one.e.name);
const oneSided = /\b(single|one|1)[- ]?(arm|leg|side|hand)|\bunilateral\b|\balternat(e|ing)\b|\bsplit squat|\blunge|\bstep[- ]?(up|down)|\bpistol|\bside[- ]lying\b/i;

export default ['Training',[
  ['Plans and workouts',[
    {id:'gym-planwin', name:'Strength gained on each plan', kind:'list', train:true, words:'program progress 1rm max stronger percent weeks best routine compare',
      get({train,size}) {
        const plans = [...groupBy(train.log.filter(w=>w.plan),w=>w.plan)].map(([id,list])=>({id,first:list[0],last:list.at(-1),changes:[]}));
        if (!plans.length) return none(train,'No workouts from a plan yet');
        const long = plans.filter(p=>daysBetween(p.first.date,p.last.date)>=28), by = new Map(long.map(p=>[p.id,p]));
        if (!long.length) return {none:'No plan used long enough'};
        for (const {e,sessions} of train.done()) {
          // Less weight on an assisted exercise is more strength.
          if (/\bassist/i.test(e.name)) continue;
          for (const [id,list] of groupBy(sessions.filter(s=>s.max>0 && by.has(s.w.plan)),s=>s.w.plan)) {
            if (list.length<4) continue;
            const [was,now] = [list.slice(0,2),list.slice(-2)].map(two=>add(two,s=>s.max));
            by.get(id).changes.push((now/was-1)*100);
          }
        }
        const rows = long.filter(p=>p.changes.length>2).sort((a,b)=>train.log.indexOf(b.last)-train.log.indexOf(a.last));
        if (!rows.length) return {none:'No plan has 3 lifts done 4 times'};
        return {when:narrow(size)?'est. 1RM':'estimated 1RM', rows:rows.map(p=>{
          const plan = train.S.plans.find(one=>one.id===p.id), weeks = Math.round(daysBetween(p.first.date,p.last.date)/7);
          return [plan?plan.name.trim() || 'Plan':'Deleted plan',signed(median(p.changes))+(narrow(size)?'':', '+count(weeks,'week'))];
        })};
      }},
    {id:'gym-cutfirst', name:'Left out of your short workouts', kind:'list', train:true, words:'skipped exercises missing quick less time long 180 days',
      get({train,size}) {
        const all = recent(train,180);
        if (!all.length) return noWorkouts(train,180);
        const names = [...groupBy(all.filter(f=>f.time>0),f=>called(f.w).toLowerCase()).values()].filter(list=>list.length>5), found = [];
        if (!names.length) return {none:all.some(f=>f.time>0)?'Under 6 of one name in 180 days':'Workout lengths not known'};
        for (const list of names) {
          const sorted = [...list].sort((a,b)=>a.time-b.time), half = sorted.length>>1, sides = [sorted.slice(-half),sorted.slice(0,half)];
          const [long,short] = sides.map(side=>{ const by = new Map(); for (const f of side) for (const x of new Set(f.done.filter(one=>!one.e.gone).map(one=>one.x))) by.set(x,(by.get(x)||0)+1); return by; });
          for (const [x,n] of long) {
            const less = short.get(x)||0, [was,now] = [n,less].map(k=>k/half*100);
            // One workout more or less is chance, also when it is 30 points of a few workouts.
            if (was>=60 && exact(was-now)>=30 && n-less>1) found.push({x,was,now,name:word(x,train),in:called(list.at(-1).w)});
          }
        }
        if (!found.length) return {none:'None clearly left out, 180 days'};
        const times = groupBy(found,one=>one.x);
        return {...(narrow(size)?{name:'Left out of short workouts, 180 days',when:'long → short'}:{when:'long → short, 180 days'}), rows:found.sort((a,b)=>(b.was-b.now)-(a.was-a.now) || b.was-a.was)
          .map(one=>[one.name+(times.get(one.x).length>1?', '+one.in:''),(narrow(size)?percent(one.was).slice(0,-1):percent(one.was))+' → '+percent(one.now)])};
      }},
    {id:'gym-check', name:'Workout entries worth checking', kind:'list', train:true, words:'wrong typing mistake slip error too heavy long unusual 90 days',
      get({train,size}) {
        const from = shift(train.today,-89), facts = train.between(from,train.today), found = [];
        if (!facts.length) return noWorkouts(train,90);
        // A long name loses its end in the square, so there the date is last.
        const say = (w,name,value)=>found.push({w,row:[(narrow(size)?[name,dayName(w.date)]:[dayName(w.date),name]).join(', '),value]});
        for (const f of facts) {
          if (f.time>240) say(f.w,called(f.w),duration(f.time,narrow(size)));
          else if (f.time>0 && f.time<5 && f.sets>4) say(f.w,called(f.w),(narrow(size)?'':show(f.sets)+' sets, ')+(f.time<1?'<1':Math.floor(f.time))+' min');
        }
        for (const {id,sessions} of train.done()) {
          const heavy = sessions.map(s=>({s,w:top(s.sets.map(set=>set.w||0))})).filter(one=>one.w>0), [first,second] = [...heavy].sort((a,b)=>b.w-a.w);
          // The heaviest of all other sessions is the second one for the first, so only the first can be twice as heavy.
          if (heavy.length>3 && first.s.date>=from && first.w>second.w*2) say(first.s.w,word(id,train),typed(first.w)+' kg');
          for (const s of sessions) if (s.date>=from) { const reps = top(s.sets.map(set=>set.w>0?set.r||0:0)); if (reps>100) say(s.w,word(id,train),typed(reps)+' reps'); }
        }
        const at = new Map(facts.map((f,i)=>[f.w,i]));
        return found.length?{when:'90 days', rows:found.sort((a,b)=>at.get(b.w)-at.get(a.w)).map(one=>one.row)}:{none:'Nothing unusual in 90 days'};
      }}
  ]],
  ['Exercises and equipment',[
    {id:'gym-angles', name:'Incline, flat and decline, {days}', kind:'stack', asks:spans(30), train:true, words:'chest press bench angle upper lower sets',
      get({train,of}) {
        const n = {Incline:0, Flat:0, Decline:0};
        for (const f of recent(train,of.days)) for (const one of f.done) if (isPress(one)) n[tilt(one.e.name)] += one.n;
        const all = Object.entries(n).map(([key,value])=>({key,value})), used = all.filter(p=>p.value);
        if (!used.length) return none(train,'No chest presses in '+of.days+' days');
        // One angle alone is shown next to an empty one.
        return {parts:used.length>1?used:all.filter(p=>p.value || p.key===(n.Flat?'Incline':'Flat')), note:count(add(used,p=>p.value),'set')};
      }},
    {id:'gym-oneside', name:'One arm or leg at a time, {days}', kind:'list', asks:spans(30), train:true, words:'single unilateral one-sided alternating lunge split squat step-up pistol',
      get({train,of,size}) {
        const facts = recent(train,of.days), by = new Map();
        if (!facts.length) return noWorkouts(train,of.days);
        let all = 0;
        for (const f of facts) for (const one of f.done) if (known(one)) { all += one.n; if (oneSided.test(one.e.name)) by.set(one.x,(by.get(one.x)||0)+one.n); }
        const rows = [...by].sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:percent(add(rows,([,n])=>n)/all*100)+' of sets', rows:rows.map(([x,n])=>[word(x,train),narrow(size)?n:count(n,'set')])}:{none:'No one-sided sets in '+of.days+' days'};
      }}
  ]]
]];
