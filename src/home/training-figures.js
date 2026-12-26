// The numbers behind the training widgets, worked out from the workouts. No page access in here.
// null always means "not known", never zero: a day without food, or food without that nutrient entered.
import {dateOf, round, shift, weekDates} from '../log.js';
import {MUS} from '../workout/store.js';
import {mean, once, kept, range, daysBetween} from './sums.js';

// Warm-up sets never count, the same as in the Workout tab.
const working = sets=>sets.filter(set=>set.t!=='W');
export const oneRepMax = set=>set.w && set.r?set.r===1?set.w:set.w*(1+set.r/30):0;
const lifted = sets=>sets.reduce((total,set)=>total+(set.w||0)*(set.r||0),0);
const add = (sets,field)=>sets.reduce((total,set)=>total+(set[field]||0),0);
const top = numbers=>numbers.reduce((best,n)=>Math.max(best,n),0);
export function makeTraining(S,exerciseOf,today,weekStart) {
  const ex = kept(exerciseOf);
  // The weight of an assisted exercise makes it easier. It is not weight lifted, so here it is its own number: no volume, no record,
  // no estimated max and no advice to take more of it.
  const helped = ({x})=>{ const e = ex(x); return e.rt==='wr' && /\bassisted\b/i.test(e.name); };
  const own = w=>w.ex.some(helped)?{...w,ex:w.ex.map(one=>helped(one)?{...one,sets:one.sets.map(({w:help,...set})=>({...set,help}))}:one)}:w;
  const log = S.log.filter(w=>w.date<=today).map(own).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.at-b.at);
  const week = weekDates(today,weekStart)[0], first = log[0]?.date;
  const startOf = kept(day=>{ const into = daysBetween(week,day)%7; return shift(day,into<0?-7-into:-into); });
  // Cardio and stretches train no muscle here, the same as in the Workout tab.
  const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
  // Every workout added up once: its totals, and for each exercise the sets that count.
  const facts = once(()=>log.map(w=>{
    const done = w.ex.map(({x,sets})=>({x,e:ex(x),sets:working(sets)})).filter(one=>one.sets.length)
      .map(one=>({...one, n:one.sets.length, trains:trains(one.e), volume:lifted(one.sets), max:top(one.sets.map(oneRepMax))}));
    // The sets of a deleted exercise stay in the log. Only cardio has minutes, so its cardio still counts.
    const cardio = field=>done.reduce((n,one)=>n+(one.e.rt==='c' || one.e.gone?add(one.sets,field):0),0);
    const ran = done.some(one=>one.e.rt==='c' || (one.e.gone && one.sets.some(set=>set.m || set.km || set.kc)));
    return {w, date:w.date, done, workouts:1, time:w.dur/60, sets:add(done,'n'), reps:done.reduce((n,one)=>n+add(one.sets,'r'),0), volume:add(done,'volume'),
      cardio:cardio('m'), distance:cardio('km'), burned:cardio('kc'),
      // What these sets could have had an amount of. Without one it was never entered.
      open:{volume:done.some(one=>one.trains && (!one.e.gone || one.sets.some(set=>set.r!=null))), cardio:ran, distance:ran, burned:ran}};
  }));
  const figures = ['workouts','time','sets','reps','volume','cardio','distance','burned'];
  // The log is in order of date, so a stretch of days is found without reading all of it.
  const place = day=>{ let a = 0, b = log.length; while (a<b) { const m = (a+b)>>1; if (log[m].date<day) a = m+1; else b = m; } return a; };
  const between = (from,to)=>{ const list = []; for (let i=place(from);i<log.length && log[i].date<=to;i++) list.push(facts()[i]); return list; };
  // Nothing done is a zero. Done without an amount, such as a run without its distance, is not known.
  const sum = (facts,count,open)=>{ const n = round(facts.reduce((all,fact)=>all+count(fact),0)); return n || !facts.some(open)?n:null; };
  const of = measure=>[fact=>fact[measure],fact=>!!fact.open[measure]];
  const total = (measure,from,to=today)=>sum(between(from,to),...of(measure));
  // The start of each of the last n calendar weeks, this one last.
  const weeks = kept(n=>Array.from({length:n},(_,i)=>shift(week,-7*(n-1-i))));
  const inWeek = ([count,open],start)=>sum(between(start,shift(start,6)),count,open);
  // Full weeks only, from the first one with a workout. This week is not over, so it would pull the average down.
  const usual = (count,n)=>{
    const full = first?weeks(n+1).slice(0,-1).filter(start=>shift(start,6)>=first):[];
    const known = full.map(start=>inWeek(count,start)).filter(n=>n!==null);
    return {value:mean(known), weeks:known.length};
  };
  const onMuscle = (fact,muscle)=>fact.done.filter(one=>one.trains && one.e.p.includes(muscle));
  const helps = (fact,muscle)=>fact.done.some(one=>one.trains && one.e.s.includes(muscle));
  const muscleSets = muscle=>[fact=>add(onMuscle(fact,muscle),'n'),()=>false];
  const muscleVolume = muscle=>[fact=>add(onMuscle(fact,muscle),'volume'),fact=>onMuscle(fact,muscle).length>0];
  // A main muscle takes a full part of each set, a hard-working helper 0.6, another helper 0.35.
  const shares = list=>{
    const parts = {};
    let all = 0;
    const give = (muscle,n)=>{ parts[muscle] = (parts[muscle]||0)+n; all += n; };
    for (const fact of list) for (const {e,n,trains} of fact.done) {
      if (!trains) continue;
      e.p.forEach(muscle=>give(muscle,n));
      e.s.forEach(muscle=>give(muscle,n*(e.k?.includes(muscle)?.6:.35)));
    }
    for (const muscle in parts) parts[muscle] = parts[muscle]/all*100;
    return parts;
  };
  // Every exercise with its sessions, oldest first. Done twice in one workout, it is still one session.
  const byExercise = once(()=>{
    const by = new Map();
    for (const {w,done} of facts()) for (const {x,sets,volume,max} of done) {
      if (!by.has(x)) by.set(x,[]);
      const list = by.get(x), last = list.at(-1);
      if (last?.w===w) Object.assign(last,{sets:[...last.sets,...sets], volume:last.volume+volume, max:Math.max(last.max,max)});
      else list.push({w,date:w.date,at:w.at,sets,volume,max});
    }
    return by;
  });
  const sessions = id=>byExercise().get(id) || [];
  // One point for each day, as in the chart of the Workout tab.
  const daily = (list,join)=>{
    const by = new Map();
    for (const s of list) by.set(s.date,join(by.get(s.date)||0,s));
    return [...by].map(([day,value])=>({day,value})).filter(point=>point.value>0);
  };
  const lift = kept(id=>{
    const all = sessions(id), month3 = shift(today,-90);
    let record = null;
    for (const s of all) for (const set of s.sets) if (set.w>0 && set.r>0 && (!record || set.w>record.w || (set.w===record.w && set.r>record.r))) record = {w:set.w,r:set.r,date:s.date};
    return {
      sessions:all, record, max:top(all.filter(s=>s.date>=month3).map(s=>s.max)) || null, goal:S.goals[id] || null,
      progress:n=>daily(all,(best,s)=>Math.max(best,s.max)).slice(-n),
      // Two workouts on one day are two sessions.
      volume:n=>all.filter(s=>s.volume>0).map(s=>({day:s.date,value:round(s.volume)})).slice(-n),
      since:all.length?daysBetween(all.at(-1).date,today):null,
      reps:n=>{ const from = shift(today,1-n); return all.reduce((r,s)=>r+(s.date>=from?add(s.sets,'r'):0),0); }
    };
  });
  const plan = S.plans.find(p=>p.id===S.cur) || null;
  const doneAs = d=>log.slice(place(today)).findLast(w=>w.day===d.id);
  const doneToday = d=>!!doneAs(d);
  // What the plan says for a day. A weekly plan goes by weekday, a numbered one continues after the day done last.
  function planned(day) {
    if (!plan) return null;
    if (plan.type!=='num') {
      // Two workouts can be on one weekday. Today it is the first of them that is not done yet.
      const own = plan.days.filter(d=>d.day===dateOf(day).getDay());
      return (day===today && own.find(d=>!d.rest && !doneToday(d))) || own.find(d=>!d.rest) || own[0] || null;
    }
    if (day!==today) return null;
    const done = log.findLast(w=>plan.days.some(d=>d.id===w.day));
    if (done?.date===today) return plan.days.find(d=>d.id===done.day);
    const from = done?plan.days.findIndex(d=>d.id===done.day):-1;
    for (let i=1;i<=plan.days.length;i++) { const d = plan.days[(from+i)%plan.days.length]; if (!d.rest) return d; }
    return null;
  }
  return {
    S, ex, run:S.run && own(S.run), today, weekStart, log, facts, between, first,
    // Every exercise that was done: its id, what it is, and its sessions, oldest first. Warm-ups are left out.
    done:once(()=>[...byExercise()].map(([id,sessions])=>({id,e:ex(id),name:ex(id).name,sessions}))),
    week, weeks, plan, sessions, doneAs, doneToday, planned, planToday:()=>planned(today),
    total, thisWeek:measure=>total(measure,week), thisMonth:measure=>total(measure,today.slice(0,8)+'01'),
    ever:measure=>first?total(measure,first):0,
    days:(measure,n)=>range(today,n).map(day=>({day,value:total(measure,day,day)})),
    perWeek:(measure,n)=>weeks(n).map(day=>({day,value:inWeek(of(measure),day)})),
    average:measure=>usual(of(measure),8),
    // Up to the same weekday, so a Tuesday is not compared with a whole week.
    versus:measure=>{ const so = daysBetween(week,today); return {now:total(measure,week), then:total(measure,shift(week,-7),shift(week,so-7))}; },
    bestWeek(measure) {
      const by = new Map();
      for (const fact of facts()) { const start = startOf(fact.date); by.set(start,(by.get(start)||0)+fact[measure]); }
      let best = null;
      for (const [day,sum] of by) { const value = round(sum); if (value>0 && (!best || value>=best.value)) best = {day,value}; }
      return best;
    },
    months:measure=>Array.from({length:12},(_,i)=>{
      const month = today.slice(0,5)+String(i+1).padStart(2,'0');
      return {day:month+'-01', value:total(measure,month+'-01',month+'-31'), later:month>today.slice(0,7)};
    }),
    workoutsOn:day=>between(day,day).map(fact=>fact.w),
    weekStreak() {
      const trained = start=>log[place(start)]?.date<=shift(start,6);
      let n = trained(week)?1:0;
      for (let start=shift(week,-7);trained(start);start=shift(start,-7)) n++;
      return n;
    },
    since:()=>log.length?daysBetween(log.at(-1).date,today):null,
    last:()=>log.at(-1) || null,
    summary:w=>{ const fact = facts()[log.indexOf(w)]; return Object.fromEntries(figures.map(key=>[key,sum([fact],...of(key))])); },
    // Planks and other sets that are timed.
    seconds:w=>add(working(w.ex.flatMap(one=>one.sets)),'s'),
    shares:n=>shares(between(shift(today,1-n),today)), weekShares:once(()=>shares(between(week,today))),
    muscle:muscle=>({
      sets:()=>inWeek(muscleSets(muscle),week), volume:()=>inWeek(muscleVolume(muscle),week),
      weeks:n=>weeks(n).map(day=>({day,value:inWeek(muscleSets(muscle),day)})),
      average:()=>usual(muscleSets(muscle),8),
      since() { const fact = facts().findLast(fact=>onMuscle(fact,muscle).length); return fact?daysBetween(fact.date,today):null; },
      // Work as a helper only counts in the share. These say if there was any, and how long ago.
      helped:from=>between(from,today).some(fact=>helps(fact,muscle)),
      helpedSince() { const fact = facts().findLast(fact=>helps(fact,muscle)); return fact?daysBetween(fact.date,today):null; },
      top(n) {
        const by = new Map();
        for (const fact of between(shift(today,1-n),today)) for (const one of onMuscle(fact,muscle)) by.set(one.x,(by.get(one.x)||0)+one.n);
        return [...by].map(([id,value])=>({name:ex(id).name,value})).sort((a,b)=>b.value-a.value);
      }
    }),
    // The muscles that were trained at some time, the longest ago first.
    due() {
      const last = new Map();
      for (const fact of facts()) for (const one of fact.done) if (one.trains) for (const muscle of one.e.p) last.set(muscle,fact.date);
      return [...last].map(([muscle,day])=>({name:MUS[muscle],days:daysBetween(day,today)})).sort((a,b)=>b.days-a.days);
    },
    lift,
    // Lifts that in the last n days beat their best estimated 1RM of the 90 days before. That is what the Workout tab counts as a record:
    // without a best in those days there is none, and less than 0.01 kg more is none.
    records(n) {
      const from = shift(today,1-n), found = [];
      for (const [id,list] of byExercise()) {
        let record = null;
        list.forEach(({max,date},i)=>{
          if (date<from) return;
          const since = shift(date,-90), best = top(list.slice(0,i).map(s=>s.date>=since?s.max:0));
          if (best && max>best+.01) record = {name:ex(id).name,value:max,day:date};
        });
        if (record) found.push(record);
      }
      return found.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.value-a.value);
    },
    strongest(days) {
      const from = shift(today,-days);
      return [...byExercise()].map(([id,list])=>({name:ex(id).name,value:top(list.filter(s=>s.date>=from).map(s=>s.max))})).filter(lift=>lift.value>0).sort((a,b)=>b.value-a.value);
    },
    planDays:()=>plan?plan.days.map((d,i)=>{ const w = log.findLast(w=>w.day===d.id); return {...d, tag:plan.type==='num'?'Day '+(i+1):d.day==null?'Any day':null, last:w?daysBetween(w.date,today):null}; }):[],
    nextPlanned() {
      if (!plan) return null;
      const now = planned(today);
      if (now && !now.rest && !doneToday(now)) return {day:now,in:0};
      if (plan.type!=='num') { for (let i=1;i<=7;i++) { const d = planned(shift(today,i)); if (d && !d.rest) return {day:d,in:i}; } return null; }
      const from = plan.days.indexOf(now);
      for (let i=1;i<=plan.days.length;i++) { const d = plan.days[(from+i)%plan.days.length]; if (!d.rest) return {day:d,in:null}; }
      return null;
    },
    notes:()=>Object.entries(S.notes).flatMap(([id,notes])=>notes.map(note=>({name:ex(id).name,text:note.t,day:note.d,at:note.at||0})))
      .sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.at-a.at)
  };
}
