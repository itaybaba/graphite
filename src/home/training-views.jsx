// What the training widgets draw.
import {useEffect, useState} from 'react';
import {dayName, shift, weekdays} from '../log.js';
import {GROUPS, MUS} from '../workout/store.js';
import {measures} from './options.js';
import {range} from './figures.js';
import {exact} from './sums.js';
import {show, typed, beside, count, amountOf, ago, weekday, letter, date, duration, percent, percents, clamp, Name, Figure, Title, Num, Facts, Chart, Bars, Line, Lanes, List, Ring, Month, Body, boxes, spots, spotBox, levels, noTraining, noneIn} from './pieces.jsx';

function Clock({since}) {
  const [now,tick] = useState(()=>Date.now());
  useEffect(()=>{ const timer = setInterval(()=>tick(Date.now()),1000); return ()=>clearInterval(timer); },[]);
  const s = Math.max(0,Math.floor((now-since)/1000)), two = n=>String(n).padStart(2,'0');
  return <Figure value={(s>=3600?Math.floor(s/3600)+':'+two(Math.floor(s/60)%60):Math.floor(s/60))+':'+two(s%60)}/>;
}
// Volume, written as in the Workout tab: up to a ton with the half kilo.
const kilos = n=>n>=.05 && n<1000?typed(+n.toFixed(1)):show(n);
// A number and its unit. An hour or more of time has its units inside: 2 h 5 min.
const measure = (key,value,short)=>{
  if (value==null) return [null];
  if (key!=='time' && key!=='cardio') return [key==='volume'?kilos(value):show(value),measures[key].unit||undefined];
  return short || Math.round(value)>=60 || (value>0 && value<.5)?[duration(value,short)]:[show(Math.round(value)),'min'];
};
// The smallest tile has the unit under the number, so the calories are named by it.
const brief = of=>of.measure==='burned'?'Cardio':measures[of.measure].name;
const inWords = (key,value)=>value==null?'—':measure(key,value).filter(Boolean).join(' ');
// Before the first workout nothing is known. After it, a day or a week without one is a zero.
const known = (train,value)=>train.first?value:null;
const from = (train,end,value)=>train.first && end>=train.first?value:null;
const Total = ({of,value,...rest})=>{ const [text,unit] = measure(of.measure,value,rest.size[0]===1); return <Num {...rest} value={text} unit={unit}/>; };
const days = n=>n==null?[null,undefined]:n===0?['Today',undefined]:[show(n),n===1?'day ago':'days ago'];
function Since({n,...rest}) { const [value,unit] = days(n), tiny = rest.size[0]===1; return <Num {...rest} value={tiny && n>0?value+'d ago':value} unit={tiny?undefined:unit}/>; }
// An estimated one-rep max has one decimal, as in the Workout tab.
const oneRep = n=>show(n).includes('<')?show(n):typed(+n.toFixed(1));
const cardioText = set=>[set.m && typed(set.m)+' min',set.km && typed(set.km)+' km',set.kc && typed(set.kc)+' kcal'].filter(Boolean).join(', ');
const setText = set=>set.m || set.km || set.kc?cardioText(set):set.help?typed(set.help)+' kg assist'+(set.r!=null?' × '+typed(set.r):''):set.w && set.s && !set.r?typed(set.w)+' kg, '+typed(set.s)+' s':set.w?typed(set.w)+' kg'+(set.r!=null?' × '+typed(set.r):''):set.r!=null?typed(set.r)+(set.r===1?' rep':' reps'):set.s!=null?typed(set.s)+' s':'—';
const whole = n=>n>0 && n<.5?'<1':show(Math.round(n));
const planned = e=>{ const sets = e.sets.filter(s=>s.t!=='W'), r = sets[0]?.r; return !sets.length && e.sets.length?count(e.sets.length,'warm-up'):sets.length+(r && sets.every(s=>s.r===r)?' × '+r:sets.length===1?' set':' sets'); };
export const trainingViews = {
  total:({train,of,size,name})=><Total of={of} size={size} name={name} small={brief(of)+', '+of.span.replace('ever','in all')}
    value={known(train,of.span==='week'?train.thisWeek(of.measure):of.span==='month'?train.thisMonth(of.measure):of.span==='year'?train.total(of.measure,train.today.slice(0,4)+'-01-01'):train.ever(of.measure))}/>,
  totalChart:props=>trainingViews[{days:'totalDays',weeks:'totalWeeks',year:'totalYear'}[props.of.span]](props),
  totalDays({train,of,name}) {
    const list = train.days(of.measure,7).map(d=>({...d,value:from(train,d.day,d.value)})), [value,unit] = measure(of.measure,list.at(-1).value);
    return <Chart value={value} unit={unit} when="today" name={name}><Bars least={of.measure==='workouts'?2:0} points={list.map(d=>({value:d.value,now:d.day===train.today,label:letter(d.day)}))}/></Chart>;
  },
  totalWeeks({train,of,name}) {
    const list = train.perWeek(of.measure,12).map(d=>({...d,value:from(train,shift(d.day,6),d.value)})), [value,unit] = measure(of.measure,list.at(-1).value);
    return <Chart value={value} unit={unit} when="this week" name={name}><Bars points={list.map((d,i)=>({value:d.value,now:i===11}))}/></Chart>;
  },
  totalAverage({train,of,size,name}) { const {value,weeks} = train.average(of.measure); return <Total of={of} size={size} name={weeks?name+', '+count(weeks,'week'):name} value={value}/>; },
  // Last week only counts up to the same weekday, so the name says which days are compared.
  totalVersus({train,of,size}) {
    const {now,then} = train.versus(of.measure), rows = [['This week',known(train,now)],['Last week',from(train,shift(train.today,-7),then)]], first = weekday(train.week), last = weekday(train.today);
    return <><span className="w-plot"><Lanes rows={rows.map(([name,value],i)=>({name,value,text:inWords(of.measure,value),now:!i}))}/></span>
      <Name one={size[1]===1}>{(of.measure==='burned'?'Cardio kcal':measures[of.measure].name)+', '+(first===last?first:first+'–'+last)}</Name></>;
  },
  totalBest({train,of,size,name}) { const best = train.bestWeek(of.measure); return <Total of={of} size={size} name={name} value={best?.value} note={best?date(best.day):undefined}/>; },
  totalYear({train,of,name}) {
    const list = train.months(of.measure), [value,unit] = measure(of.measure,known(train,train.total(of.measure,train.today.slice(0,4)+'-01-01')));
    return <Chart value={value} unit={unit} when={train.today.slice(0,4)} name={name}><Bars points={list.map(m=>({value:m.later?null:from(train,m.day.slice(0,8)+'31',m.value),now:m.day.slice(0,7)===train.today.slice(0,7),label:dayName(m.day,{month:'narrow'})}))}/></Chart>;
  },
  // The sets of a muscle are the ones it is the main muscle of. When it only helped, a 0 says it counts main sets.
  muscleWeek:props=>props.size[1]===2?trainingViews.muscleSpot(props):trainingViews[props.of.measure==='volume'?'muscleVolume':'muscleSets'](props),
  muscleSets({train,of,size,name}) {
    const muscle = train.muscle(of.muscle), n = known(train,muscle.sets()), main = n===0 && muscle.helped(train.week);
    return <Num size={size} value={n==null?null:show(n)} unit={size[0]===1?undefined:n===1?'set':'sets'} name={MUS[of.muscle]+(main?', main sets':'')+' this week'} small={MUS[of.muscle]+(main?' main':'')+' sets, week'}/>;
  },
  // The last work of any kind. The words say when that was as a helper.
  muscleSince({train,of,size,name}) {
    const muscle = train.muscle(of.muscle), main = muscle.since(), help = muscle.helpedSince(), helper = help!=null && (main==null || help<main), n = helper?help:main;
    return <Since n={n} size={size} name={helper?MUS[of.muscle]+' last trained, as helper':name} small={MUS[of.muscle]+(helper?' helped':' trained')}/>;
  },
  muscleWeeks({train,of,name}) {
    const list = train.muscle(of.muscle).weeks(8).map(d=>({...d,value:from(train,shift(d.day,6),d.value)})), n = list.at(-1).value, main = n===0 && train.muscle(of.muscle).helped(train.weeks(8)[0]);
    return <Chart value={n==null?null:show(n)} unit={main?'main sets':n===1?'set':'sets'} when="this week" name={name}><Bars points={list.map((d,i)=>({value:d.value,now:i===7}))}/></Chart>;
  },
  // The only one of these that counts helper sets too, as in the Workout tab.
  musclePart({train,of,size}) {
    const all = train.weekShares(), share = all[of.muscle]||0, value = Object.keys(all).length?percent(share):null;
    if (size[1]>1) return <><Ring share={share/100}><Figure value={value}/><span className="w-note">this week</span></Ring><Name>{MUS[of.muscle]+' share, with helper sets'}</Name></>;
    return <Num size={size} value={value} name={MUS[of.muscle]+' share of week, with helper sets'}/>;
  },
  muscleSpot({train,of}) {
    const muscle = train.muscle(of.muscle), n = known(train,muscle.sets()), main = !n && muscle.helped(train.week)?'main set':'set', kg = of.measure==='volume' && n?muscle.volume():null;
    return <><Body side={spots[of.muscle][0]} box={spotBox(of.muscle)} lit={{[of.muscle]:n?3:'none'}}/><span className="w-foot over"><Name>{MUS[of.muscle]}</Name><span className="w-note">{n==null?'No workouts yet':(kg==null?count(n,main):kilos(kg)+' kg')+(main==='set'?' this week':', week')}</span></span></>;
  },
  muscleVolume({train,of,size,name}) {
    const muscle = train.muscle(of.muscle), n = known(train,muscle.volume()), main = n===0 && muscle.helped(train.week);
    return <Num size={size} value={n==null?null:kilos(n)} unit={size[0]===1?undefined:'kg'} name={main?MUS[of.muscle]+' volume as main muscle, week':name} small={MUS[of.muscle]+(main?' main':'')+' kg, week'}/>;
  },
  muscleTop({train,of,size,name}) {
    const muscle = train.muscle(of.muscle), empty = !train.first?noTraining:muscle.helped(shift(train.today,-29))?'None as main muscle in 30 days':'No '+MUS[of.muscle].toLowerCase()+' sets in 30 days';
    return <List size={size} name={name} when={size[0]===4?'30 days':'sets, 30 days'} empty={empty} rows={muscle.top(30).map(e=>({name:e.name,value:size[0]===4?count(e.value,'set'):show(e.value)}))}/>;
  },
  muscleAverage({train,of,size,name}) {
    const muscle = train.muscle(of.muscle), {value,weeks} = muscle.average(), title = value===0 && muscle.helped(train.weeks(9)[0])?name.replace(' sets',' main sets'):name;
    return <Num size={size} value={value==null?null:show(value)} unit="a week" name={weeks?title+', '+count(weeks,'week'):title}/>;
  },
  liftMax({train,of,size,name}) { const {max} = train.lift(of.lift); return <Num size={size} value={max==null?null:oneRep(max)} unit="kg" name={name+', 3 months'} small={name+', 90d'} note={max==null?undefined:'1RM'}/>; },
  liftProgress({train,of,size,name}) {
    const list = train.lift(of.lift).progress(12);
    return <Chart value={list.length?oneRep(list.at(-1).value):null} unit="kg" when={list.length?'1RM, '+date(list.at(-1).day):undefined} name={name} label={list.length?'Estimated one-rep max of the last '+count(list.length,'session')+', in kg: '+list.map(point=>oneRep(point.value)).join(', '):undefined}><Line points={list} mark={train.lift(of.lift).goal}/></Chart>;
  },
  liftLast({train,of,size,name}) { const last = train.lift(of.lift).sessions.at(-1); return <List size={size} name={name} when={last && date(last.date)} empty="Not logged yet" rows={(last?.sets||[]).map(set=>({name:setText(set)}))}/>; },
  liftRecord({train,of,size,name}) { const {record} = train.lift(of.lift); return <Num size={size} value={record && typed(record.w)} unit="kg" after={record?' × '+typed(record.r):''} name={name} note={record?date(record.date):undefined}/>; },
  liftGoal({train,of,size,name}) {
    const {max,goal} = train.lift(of.lift), best = max && exact(max), known = goal && best;
    // The best of the last 3 months.
    return <Num size={size} one name={!goal?name:size[0]===4?name+', 3 months':name+', 90d'} value={known?percent(best/goal*100):null} period={!goal?'No goal set':known?undefined:'of '+typed(goal)+' kg'}
      unit={known?(size[0]===4?(Math.sign(+best.toFixed(1)-goal)===Math.sign(best-goal)?oneRep(best):beside(best,goal))+' / ':'of ')+typed(goal)+' kg':undefined}>
      <span className="lane-track solo">{known && <i style={{width:clamp(best/goal)*100+'%'}}/>}</span></Num>;
  },
  liftVolume({train,of,name}) {
    const list = train.lift(of.lift).volume(8), blank = Array.from({length:8-list.length},()=>({value:null}));
    return <Chart value={list.length?kilos(list.at(-1).value):null} unit={list.length?'kg':undefined} when={list.length?date(list.at(-1).day):undefined} name={name}><Bars points={[...blank,...list.map((s,i)=>({value:s.value,now:i===list.length-1}))]}/></Chart>;
  },
  liftSince:({train,of,size,name})=><Since n={train.lift(of.lift).since} size={size} name={name} small={name.replace(' last','')}/>,
  liftReps({train,of,size,name}) { const n = known(train,train.lift(of.lift).reps(30)); return <Num size={size} value={n==null?null:show(n)} unit={size[0]===1?undefined:n===1?'rep':'reps'} name={name.replace(' reps,',',')} small={name.replace('30 days','30d')}/>; },
  burned({train,food,size,name}) {
    const eaten = food.amount('Calories',food.today), burned = known(train,train.total('burned',train.today));
    return <><span className="w-plot"><Lanes rows={[{name:'Eaten',value:eaten,text:amountOf(eaten,'kcal')},{name:'Cardio',value:burned,text:amountOf(burned,'kcal')}]}/></span><Name one={size[1]===1}>{size[1]===1?'Today':name+' today'}</Name></>;
  },
  planToday({train,size,name}) {
    // Once it is done, the sets are the ones that were logged and not the ones of the plan.
    const day = train.planToday(), rest = day?.rest, done = day && train.doneAs(day);
    return <List size={size} name={day && !rest?day.name:name} when={day && !rest?(done?'Done today':'Today'):undefined} empty={!train.plan?'No plan yet':rest?'Rest day':'Nothing planned today'}
      rows={day && !rest?(done||day).ex.map(e=>({name:train.ex(e.x).name,value:planned(e)})):[]}/>;
  },
  planNext({train,size,name}) {
    const next = train.nextPlanned(), when = !next || next.in===null?'':next.in===0?'Today':next.in===1?'Tomorrow':'In '+next.in+' days';
    return <><Title>{next?next.day.name:!train.plan?'No plan yet':train.plan.days.some(day=>!day.rest)?'No fixed day':'Nothing planned'}</Title><span className="w-foot"><Name>{size[0]===2 && when?'Next: '+when.toLowerCase():name}</Name>{when && size[0]===4 && <span className="w-note">{when}</span>}</span></>;
  },
  lastWorkout({train,size,name}) {
    const last = train.last();
    if (!last) return <List size={size} name={name} rows={[]} empty={noTraining}/>;
    const s = train.summary(last), held = train.seconds(last);
    // The most telling amount there is. Without any the place is left out: a plank is not 0 reps.
    const work = s.volume?[kilos(s.volume),undefined,'kg lifted']:s.cardio?[whole(s.cardio),undefined,'min cardio']:s.reps?[show(s.reps),undefined,s.reps===1?'Rep':'Reps']
      :s.distance?[show(s.distance),undefined,'km cardio']:held?[show(held),undefined,held===1?'Second held':'Seconds held']:null;
    const cells = [[whole(s.time),undefined,whole(s.time)==='1'?'Minute':'Minutes'],[show(s.sets),undefined,s.sets===1?'Set':'Sets'],work,[last.ex.length,undefined,last.ex.length===1?'Exercise':'Exercises']].filter(Boolean);
    return <><Title>{last.name}</Title><Facts kind="facts" cells={cells}/>
      <span className="w-foot"><Name>{name}</Name><span className="w-note">{date(last.date)}</span></span></>;
  },
  muscleMap({train,of,name}) {
    const lit = levels(train.shares(of.days));
    return <><span className="bodies" role="img" aria-label={Object.keys(lit).length?'Trained: '+Object.keys(lit).map(m=>MUS[m]).join(', '):noneIn(train,of.days,noTraining)}><Body side="front" box={boxes.front} lit={lit}/><Body side="back" box={boxes.back} lit={lit}/></span><Name>{name}</Name></>;
  },
  muscleDue:({train,size,name})=><List size={size} name={name} empty={train.first?'No muscles trained yet':noTraining} rows={train.due().map(m=>({name:m.name,value:size[0]===2 && m.days?m.days+'d':ago(m.days)}))}/>,
  groupSplit({train,of,size,name}) {
    const parts = train.shares(of.days), rows = GROUPS.map(([group,list])=>({name:group,value:list.reduce((n,m)=>n+(parts[m]||0),0)})).filter(g=>g.value>0).sort((a,b)=>b.value-a.value);
    if (!rows.length) return <List size={size} name={name} rows={[]} empty={noneIn(train,of.days,noTraining)}/>;
    const texts = percents(rows.map(g=>g.value)), shown = size[1]>2?7:4;
    return <><span className="w-plot"><Lanes rows={rows.slice(0,shown).map((g,i)=>({...g,text:texts[i]}))}/></span><span className="w-foot"><Name>{name}</Name>{rows.length>shown && <span className="w-note">+{rows.length-shown} more</span>}</span></>;
  },
  workoutDays({train,food,name}) { const n = range(train.today,+train.today.slice(8)).filter(day=>train.workoutsOn(day).length).length; return <Month food={food} name={name} value={n} unit={n===1?'day':'days'} has={day=>train.workoutsOn(day).length>0}/>; },
  weekStreak({train,size,name}) { const n = train.weekStreak(); return <Num size={size} value={n} unit={n===1?'week':'weeks'} name={name} small="Training in a row"/>; },
  sinceWorkout:({train,size,name})=><Since n={train.since()} size={size} name="Last workout"/>,
  records:({train,size,name})=><List size={size} name={name} when="1RM, 90-day best" empty="No new records" rows={train.records(30).map(r=>({name:r.name,value:oneRep(r.value)+' kg'}))}/>,
  strongest:({train,size,name})=><List size={size} name={name} when="1RM, 90 days" empty={noneIn(train,90,'No lifts logged yet')} rows={train.strongest(90).map(r=>({name:r.name,value:oneRep(r.value)+' kg'}))}/>,
  planDays:({train,size,name})=><List size={size} name={train.plan?.name||name} empty={train.plan?'Nothing planned':'No plan yet'} rows={train.planDays().map(d=>({name:d.name,value:d.rest?'Rest':d.last==null?d.tag || weekdays[d.day].slice(0,3):size[0]===2 && d.last?d.last+'d':ago(d.last)}))}/>,
  running({train,name}) {
    const {run} = train.S;
    if (!run) return <><Title quiet>None running</Title><Name>{name}</Name></>;
    return <><span className="w-top w-line"><Clock since={run.start}/><span className="w-note w-long" dir="auto">{train.ex(run.ex[run.i].x).name}</span></span><Name>{run.name||name}</Name></>;
  },
  notes:({train,size,name})=><List size={size} name={name} empty="No notes yet" rows={train.notes().map(n=>({name:n.text,value:size[0]===4?n.name:undefined}))}/>,
  weekStrip({train,food}) {
    return <span className="week-strip">{Array.from({length:7},(_,i)=>shift(train.week,i)).map(day=>{
      const ate = day<=food.today && food.itemsOn(day).length>0, trained = train.workoutsOn(day).length>0;
      return <span key={day} className={day===food.today?'now':undefined} aria-label={dayName(day,{weekday:'long'})+(ate?', food logged':'')+(trained?', workout done':'')}><span>{letter(day)}</span><b>{+day.slice(8)}</b><span className="marks"><i className={ate?'ate':undefined}/><i className={trained?'trained':undefined}/></span></span>;
    })}<span className="week-key"><i className="ate"/>Food<i className="trained"/>Workout</span></span>;
  }
};
