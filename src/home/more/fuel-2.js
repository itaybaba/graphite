// Food and training together: records, what was eaten before workouts, goal days and training weeks.
import {MUS, add, count, date, daysBetween, duration, exact, groupBy, kilos, mean, measures, nutrients, percent, range, shift, show, sum, unitOf} from '../tools.js';
import {fill} from '../options.js';

// Why there is nothing to show: no workouts, no food, or else the reason given.
const lacking = (food,train,none)=>train.first?{none:food.days().length?none:'No food logged yet'}:null;
const few = (food,train,what='days')=>lacking(food,train,'Too few '+what+' to compare yet');
const amount = (n,key)=>show(n)+' '+unitOf(key);
const known = (food,key,days)=>days.map(day=>food.amount(key,day)).filter(n=>n!=null);
const datesOf = train=>[...new Set(train.log.map(w=>w.date))];
// The start of the week a day is in.
const weekOf = (train,day)=>shift(day,-((daysBetween(train.week,day)%7+7)%7));
// Every time an exercise beat the best estimated max of all its earlier workouts. As in the Workout tab, less than 0.01 kg more is none.
const recordsOf = train=>train.done().flatMap(({name,sessions})=>{
  let best = 0;
  return sessions.filter(({max})=>{ const beaten = best>0 && max>best+.01; best = Math.max(best,max); return beaten; }).map(({date})=>({name,date}));
});
// An average of fewer than three says too little.
const twoLanes = (rows,note)=>rows.some(([,list])=>list.length<3)?null:{note,rows:rows.map(([name,list,write])=>({name,value:mean(list),text:write(mean(list))}))};
const ofMeasure = (measure,n)=>measure==='volume'?kilos(n)+' kg':measure==='time' || measure==='cardio'?n<60?show(n)+' min':duration(n):measures[measure].unit?show(n)+' '+measures[measure].unit:count(n,measure.slice(0,-1));
const foodName = item=>(item.name || '').trim() || 'No name';
// What the best set of a week is judged by: the first of these that the exercise has in enough weeks.
const judged = [['Estimated max',s=>s.max],['Most reps',s=>Math.max(...s.sets.map(set=>set.r||0))],['Longest hold',s=>Math.max(...s.sets.map(set=>set.s||0))],
  ['Longest distance',s=>Math.max(...s.sets.map(set=>set.km||0))],['Longest time',s=>Math.max(...s.sets.map(set=>set.m||0))]];

export default ['Food & training',[
  ['Records',[
    {id:'fuel-prerecord', name:'{Nutrient} the day before a record', kind:'lanes', asks:{key:0}, train:true, words:'pr personal best eaten average compare',
      get({food,train,of}) {
        const from = shift(food.today,-179), record = new Set(recordsOf(train).map(r=>r.date)), days = datesOf(train).filter(day=>day>=from);
        const before = test=>known(food,of.key,days.filter(test).map(day=>shift(day,-1))), write = n=>amount(n,of.key);
        return twoLanes([['Record',before(day=>record.has(day)),write],['No record',before(day=>!record.has(day)),write]],'180 days') || few(food,train);
      }},
    {id:'fuel-recordday', name:'Eaten on your last record day', kind:'list', train:true, words:'pr personal best foods calories',
      get({food,train,size}) {
        const all = recordsOf(train), day = all.reduce((last,r)=>r.date>last?r.date:last,'');
        if (!day) return train.first?{none:'No records yet'}:null;
        const when = day===food.today?'Today':date(day,food.today), items = food.itemsOn(day), names = [...new Set(all.filter(r=>r.date===day).map(r=>r.name))];
        if (!items.length) return {none:day===food.today?'No food logged today':'No food logged on '+when};
        const what = names.length===1 && (when+', '+names[0]).length<=26?names[0]:count(names.length,'record');
        const rows = [...groupBy(items,item=>foodName(item).toLowerCase()).values()].map(list=>[foodName(list.at(-1)),sum(list,'Calories')]);
        return {when:size[0]>2?when+', '+what:when, rows:rows.sort((a,b)=>b[1]-a[1]).map(([name,n])=>[name,n==null?null:amount(n,'Calories')])};
      }},
    {id:'fuel-recordweeks', name:'Records and weekly protein goal', kind:'lanes', train:true, words:'pr personal best good average met',
      get({food,train}) {
        const by = groupBy(recordsOf(train),r=>weekOf(train,r.date)), met = [], missed = [];
        for (const start of train.weeks(27).slice(0,-1)) {
          const eaten = known(food,'Protein',range(shift(start,6),7));
          if (eaten.length>=3 && train.between(start,shift(start,6)).length) (food.met('Protein',mean(eaten))?met:missed).push(by.get(start)?.length || 0);
        }
        const write = n=>show(n)+' a week';
        return twoLanes([['Goal met',met,write],['Not met',missed,write]],'26 weeks') || few(food,train,'weeks');
      }}
  ]],
  ['Before a workout',[
    {id:'fuel-after', name:'{Total} after high and low {nutrient}', kind:'lanes', asks:{measure:['sets','reps','volume','time','cardio','distance','burned'],key:0}, train:true, words:'day before average compare performance',
      get({food,train,of}) {
        const all = train.between(shift(food.today,-90),shift(food.today,-1)).map(f=>({eaten:food.amount(of.key,shift(f.date,-1)), done:train.summary(f.w)[of.measure]}));
        if (train.first && !all.some(w=>w.done>0)) return {none:'None logged in 90 days'};
        const both = all.filter(w=>w.eaten!=null && w.done!=null), usual = mean(both.map(w=>w.eaten));
        const side = test=>both.filter(test).map(w=>w.done), write = n=>ofMeasure(of.measure,n);
        return both.some(w=>w.done>0) && twoLanes([['Above average',side(w=>w.eaten>usual),write],['Below average',side(w=>w.eaten<usual),write]],'a workout, 90 days') || few(food,train,'workouts');
      }},
    {id:'fuel-lift', name:'{Exercise} and weekly {nutrient}', kind:'scatter', asks:{lift:0,key:0}, train:true, words:'1rm strength average compare dots',
      get({food,train,of,size}) {
        const by = groupBy(train.sessions(of.lift),s=>weekOf(train,s.date)), weeks = [];
        if (!by.size) return train.first?{none:'Not done yet'}:null;
        // The nutrient is under the dots too, so a long name of an exercise can have the room in a square.
        const lift = fill('{Exercise}',of,train), name = lift.length>40?lift.slice(0,39).trim()+'…':lift;
        for (const start of train.weeks(27).slice(0,-1)) if (by.has(start)) {
          const eaten = known(food,of.key,range(shift(start,6),7));
          if (eaten.length>=3) weeks.push({x:mean(eaten), list:by.get(start)});
        }
        for (const [y,best] of judged) {
          const points = weeks.map(({x,list})=>({x, y:Math.max(...list.map(best))})).filter(p=>p.y>0);
          if (points.length>=4) return {...(size[0]===2 && lift.length>26?{name}:{}), points, x:of.key+' a day', y, when:points.length+' weeks'};
        }
        return few(food,train,'weeks');
      }},
    {id:'fuel-reps', name:'Strength kept after low calories, {days}', kind:'lanes', asks:{days:[90,30,60,180]}, train:true, words:'lifts 1rm estimated max percentage day before under eating',
      get({food,train,of}) {
        const goal = exact(food.goal('Calories')*.9), from = shift(food.today,1-of.days), low = [], rest = [];
        for (const {sessions} of train.done()) sessions.forEach(({date,max},i)=>{
          const before = sessions[i-1]?.max, eaten = date>=from && max && before?food.amount('Calories',shift(date,-1)):null;
          if (eaten!=null) (eaten<goal?low:rest).push({date,kept:max>before-.01});
        });
        if ([low,rest].some(list=>new Set(list.map(l=>l.date)).size<3)) return few(food,train,'workouts');
        return {full:100, note:'lifts vs last time', rows:[['Under 90% of goal',low],['90% or more',rest]].map(([name,list])=>{ const value = list.filter(l=>l.kept).length/list.length*100; return {name,value,text:percent(value)}; })};
      }},
    {id:'fuel-bestfoods', name:'Food the day before your best workouts', kind:'list', train:true, words:'volume foods often share meals',
      get({food,train,size}) {
        const facts = train.between(shift(food.today,-89),food.today).filter(f=>f.volume>0), like = f=>f.w.day || f.w.name;
        const usual = new Map([...groupBy(facts,like)].filter(([,list])=>list.length>1).map(([key,list])=>[key,mean(list.map(f=>f.volume))]));
        const days = [...groupBy(facts.filter(f=>usual.has(like(f))),f=>f.date)].map(([day,list])=>({items:food.itemsOn(shift(day,-1)), level:add(list,f=>f.volume)/add(list,f=>usual.get(like(f)))}))
          .filter(d=>d.items.length).sort((a,b)=>b.level-a.level);
        if (days.length<9) return few(food,train,'workouts');
        const best = Math.floor(days.length/3), foods = new Map();
        days.forEach(({items},i)=>{
          for (const [id,name] of new Map(items.filter(item=>item.name?.trim() && item.name!=='Quick add').map(item=>[foodName(item).toLowerCase(),foodName(item)]))) {
            if (!foods.has(id)) foods.set(id,{name,best:0,rest:0});
            foods.get(id)[i<best?'best':'rest']++;
          }
        });
        const rows = [...foods.values()].filter(f=>f.best+f.rest>=3).map(f=>({...f, best:f.best/best*100, rest:f.rest/(days.length-best)*100})).filter(f=>f.best>f.rest).sort((a,b)=>(b.best-b.rest)-(a.best-a.rest));
        return rows.length?{when:size[0]>2?'vs other workouts, 90 days':'vs the rest, 90 days', rows:rows.map(f=>[f.name,(size[0]>2?percent(f.best):percent(f.best).slice(0,-1))+' vs '+percent(f.rest)])}:{none:'No food stands out'};
      }}
  ]],
  ['On target',[
    {id:'fuel-body', name:'Muscles trained on protein goal days', kind:'body', train:true, words:'map figure picture reached',
      get({food,train}) {
        const met = day=>food.met('Protein',food.amount('Protein',day)), lit = {};
        for (const {date,done} of train.between(shift(food.today,-13),food.today)) {
          if (date===food.today && !met(date)) continue;
          for (const one of done) if (one.trains) for (const muscle of one.e.p) if (MUS[muscle]) lit[muscle] = met(date)?3:1;
        }
        const levels = Object.values(lit);
        return levels.length?{lit, note:levels.filter(n=>n===3).length+' of '+levels.length+' in 14 days'}:train.first?{none:'No muscles to show in 14 days'}:null;
      }},
    {id:'fuel-weeks', name:'Weeks with plan and calorie goal met', kind:'heat', train:true, words:'good food training workouts both squares 12',
      get({food,train,size}) {
        if (!train.plan) return {none:'Choose a workout plan first'};
        // The days of a numbered plan do not belong to a week.
        if (train.plan.type==='num') return {none:'Needs a weekly plan'};
        const aim = train.plan.days.filter(d=>!d.rest).length;
        if (!aim) return {none:'Your plan has no training days'};
        if (!train.first || !food.days().length) return lacking(food,train);
        const weeks = train.weeks(13).slice(0,-1);
        const trained = weeks.map(start=>shift(start,6)<train.first?null:+(train.between(start,shift(start,6)).length>=aim));
        const eaten = weeks.map(start=>{ const list = known(food,'Calories',range(shift(start,6),7)); return list.length<4?null:+food.met('Calories',mean(list)); });
        if (!trained.some(n=>n!=null) && !eaten.some(n=>n!=null)) return {none:'No finished weeks to show yet'};
        return {value:weeks.filter((_,i)=>trained[i] && eaten[i]).length, unit:'of 12', ...(size[0]>2?{when:'by today’s plan and goal'}:{}), rows:[{label:'Training',cells:trained},{label:'Food',cells:eaten}]};
      }},
    {id:'fuel-twodays', name:'Protein on and after workouts', kind:'ticks', train:true, words:'goal kept up next day training both',
      get({food,train,size}) {
        const days = datesOf(train).filter(day=>day<=shift(food.today,-2)).slice(-10);
        if (days.length<2) return train.first?{none:'Too few workouts yet'}:null;
        const met = day=>{ const n = food.amount('Protein',day); return n==null?null:food.met('Protein',n); };
        const marks = days.map(day=>{ const two = [met(day),met(shift(day,1))]; return two.includes(false)?false:two.includes(null)?null:true; });
        if (!marks.some(m=>m!=null)) return {none:'No protein logged on those days'};
        return {...(size[0]>2?{}:{name:'Protein, workout + 1 day'}), value:marks.filter(Boolean).length, unit:'of '+marks.filter(m=>m!=null).length, note:size[0]>2?'goal on both days':'at goal', marks};
      }}
  ]],
  ['Training days and rest days',[
    {id:'fuel-topweek', name:'Daily food, best week: {total}', kind:'facts', asks:{measure:0}, train:true, words:'biggest highest most top average calories protein carbs fat',
      get({food,train,of,size}) {
        if (!train.first) return null;
        const weeks = [];
        for (let start=weekOf(train,train.first);start<train.week;start=shift(start,7)) { const value = train.total(of.measure,start,shift(start,6)); if (value>0) weeks.push({start,value}); }
        weeks.sort((a,b)=>b.value-a.value || (a.start<b.start?1:-1));
        const daysOf = w=>range(shift(w.start,6),7), top = weeks.find(w=>known(food,'Calories',daysOf(w)).length>=3);
        if (!top) return weeks.length?lacking(food,train,'No week with enough food logged'):{none:'No finished week with any yet'};
        const day = date(top.start,food.today), place = 1+weeks.filter(w=>w.value>top.value).length;
        // Without enough food in the very best week it is the next one, and the name says so.
        return {...(place>1?{name:'Daily food, No. '+place+' week: '+measures[of.measure].name.toLowerCase()}:{}), note:size[1]===1 && measures[of.measure].name.length>9?day:'from '+day, cells:nutrients.slice(0,4).map(key=>[mean(known(food,key,daysOf(top))),key==='Calories'?undefined:unitOf(key),key])};
      }},
    {id:'fuel-bigdays', name:'Workouts on top {nutrient1} days, {days}', kind:'list', asks:{key:0,days:[30,60,90,180]}, train:true, words:'highest most eaten rest',
      get({food,train,of,size}) {
        const top = food.finished(of.days).map(day=>({day,value:food.amount(of.key,day)})).filter(d=>d.value>0).sort((a,b)=>b.value-a.value || (a.day<b.day?1:-1)).slice(0,5);
        if (!top.length || !train.first) return lacking(food,train,'None logged in '+of.days+' days');
        return {...(size[0]>2?{}:{name:fill('Workouts on top {nutrient1} days',of), when:of.days+' days, '+unitOf(of.key)}), rows:top.map(({day,value})=>{
          const what = train.workoutsOn(day).map(w=>w.name || 'Workout').join(' + ') || (day<train.first?'No workout':'Rest');
          return [date(day,food.today)+', '+what,size[0]>2?amount(value,of.key):show(value)];
        })};
      }}
  ]]
]];
