// Food and training side by side: workout days, whole weeks, the day before a workout, plans and training breaks.
import {MUS, add, count, dateOf, dayName, daysBetween, exact, groupBy, kilos, mean, oneRepMax, range, shift, show, typed, unitOf} from '../tools.js';

const few = {none:'Not enough days to compare yet'}, fewWeeks = {none:'Not enough weeks to compare yet'};
const noPlan = {none:'Needs a workout plan'}, emptyPlan = {none:'Your plan has no training days'};
const amount = (n,key)=>n==null?'—':show(n)+' '+unitOf(key);
const datesOf = train=>[...new Set(train.log.map(w=>w.date))];
// Finished days since the first workout: before it nobody knows if a day was a rest day.
const known = (food,train,n)=>train.first?food.finished(n).filter(day=>day>=train.first):[];
const reached = (food,key,day)=>food.met(key,food.amount(key,day));
// How many days a week the plan has training on. Two workouts on one weekday are one day.
const aimOf = plan=>Math.min(7,new Set(plan.days.filter(d=>!d.rest).map(d=>d.day ?? d.id)).size);
const weekDays = start=>range(shift(start,6),7);
// A week with five days on the calorie goal. With days that were not logged it can be open whether it was one.
const onCalories = (food,start)=>{
  const values = weekDays(start).map(day=>food.amount('Calories',day)).filter(n=>n!=null), met = values.filter(n=>food.met('Calories',n)).length;
  return met>=5?true:values.length-met>=3?false:null;
};
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const when = (day,today)=>daysBetween(day,today)<300?dayName(day):dayName(day,{month:'numeric',day:'numeric',year:'2-digit'});
const signed = n=>{ const size = +Math.abs(n).toFixed(1); return (size?n>0?'+':'−':'')+typed(size); };

export default ['Food & training',[
  ['Around your workouts',[
    {id:'fuel-weekend', name:'{Nutrient} by weekend and workout', kind:'lanes', asks:{key:0}, train:true, words:'weekday saturday sunday training rest average difference',
      get({food,train,of,size}) {
        const trained = new Set(datesOf(train)), lists = [[],[],[],[]];
        for (const day of known(food,train,90)) { const n = food.amount(of.key,day); if (n!=null) lists[(dateOf(day).getDay()%6?0:2)+(trained.has(day)?0:1)].push(n); }
        const values = lists.map(list=>list.length<3?null:mean(list));
        if (values.filter(n=>n!=null).length<2) return train.first?few:null;
        const wide = size[0]>2, unit = unitOf(of.key);
        return {note:wide?'average, 90 days':unit+' a day, 90 days', rows:['Mon–Fri, workout','Mon–Fri, rest','Sat–Sun, workout','Sat–Sun, rest'].map((name,i)=>({name,value:values[i],text:values[i]==null?'—':wide?amount(values[i],of.key):show(values[i])}))};
      }},
    {id:'fuel-streak', name:'Workout days in a row at protein goal', kind:'num', train:true, words:'streak training reached longest run',
      get({food,train}) {
        const met = day=>reached(food,'Protein',day), days = datesOf(train).filter(day=>day<food.today || met(day));
        if (!days.some(day=>food.amount('Protein',day)!=null)) return null;
        let run = 0, longest = 0;
        for (const day of days) { run = met(day)?run+1:0; longest = Math.max(longest,run); }
        return {value:run, note:'longest '+show(longest)};
      }},
    {id:'fuel-allgoals', name:'Workout days on calorie and macro goals', kind:'facts', train:true, words:'calories protein carbs fat all four met reached training perfect',
      get({food,train}) {
        const keys = ['Calories','Protein','Carbs','Fat'], days = datesOf(train).filter(day=>day<food.today && keys.every(key=>food.amount(key,day)!=null));
        if (!days.length) return null;
        const hits = days.filter(day=>keys.every(key=>reached(food,key,day))), last = hits.at(-1), year = food.today.slice(0,4);
        if (!last) return {none:'No workout day with all four yet'};
        return {cells:[[hits.length,undefined,'Ever'],[hits.filter(day=>day.startsWith(year)).length,undefined,'This year'],[last.startsWith(year)?dayName(last):dayName(last,{month:'short',year:'numeric'}),undefined,'Last one']]};
      }},
    {id:'fuel-why', name:'Food count and size, training vs rest', kind:'table', train:true, words:'more foods bigger portions number different calories per food days',
      get({food,train}) {
        const trained = new Set(datesOf(train)), days = known(food,train,60).filter(day=>food.itemsOn(day).length);
        const sides = [true,false].map(side=>days.filter(day=>trained.has(day)===side).map(food.itemsOn));
        if (sides.some(list=>list.length<3)) return train.first?few:null;
        const different = items=>new Set(items.map(item=>(item.name || '').trim().toLowerCase()).filter(name=>name && name!=='quick add')).size;
        const each = list=>mean(list.flat().map(item=>item.Calories).filter(n=>n!=null));
        return {when:'60 days', head:['','Training','Rest'], rows:[['Foods a day',...sides.map(list=>mean(list.map(items=>items.length)))],['Unique foods',...sides.map(list=>mean(list.map(different)))],['kcal per food',...sides.map(each)]]};
      }}
  ]],
  ['Week by week',[
    {id:'fuel-muscleweek', name:'{Muscle} and protein together', kind:'ticks', asks:{muscle:0}, train:true, words:'weeks sets average goal both reached 12',
      get({food,train,of,size}) {
        const wide = size[0]>2, short = wide?{}:{name:MUS[of.muscle]+' sets + protein'};
        if (!train.first) return wide?null:{none:'No workouts yet', ...short};
        const weeks = train.muscle(of.muscle).weeks(13).slice(0,-1).filter(({day})=>shift(day,6)>=train.first), usual = mean(weeks.map(w=>w.value));
        if (weeks.length<4) return {none:wide?fewWeeks.none:'Too few weeks', ...short};
        if (!usual) return {none:wide?'No sets in '+weeks.length+' weeks':'No recent sets', ...short};
        const protein = weeks.map(({day})=>{ const {value,days} = food.average('Protein',weekDays(day)); return days<3?null:food.met('Protein',value); });
        if (!protein.some(met=>met!=null)) return {none:wide?'No protein logged in '+weeks.length+' weeks':'Protein missing', ...short};
        const marks = weeks.map(({value},i)=>value<usual?false:protein[i]);
        return {value:marks.filter(Boolean).length, unit:'of '+weeks.length+' weeks', marks, ...short, ...(wide?{note:'usual sets, protein goal'}:{})};
      }},
    {id:'fuel-carryover', name:'Full training after good calorie weeks', kind:'lanes', train:true, words:'plan done next week following food goal carry over',
      get({food,train,size}) {
        if (!train.plan) return noPlan;
        const aim = aimOf(train.plan), after = [[],[]];
        if (!aim) return emptyPlan;
        if (!food.log.length || !train.first) return null;
        for (const start of train.weeks(27).slice(0,-1)) {
          const good = shift(start,6)<train.first?null:onCalories(food,shift(start,-7));
          if (good!=null) after[good?0:1].push(new Set(train.between(start,shift(start,6)).map(fact=>fact.date)).size>=aim);
        }
        if (after.some(list=>list.length<3)) return fewWeeks;
        const wide = size[0]>2;
        return {full:100, note:wide?'5+ days on goal, 26 weeks':'in 26 weeks', rows:after.map((list,i)=>{ const n = list.filter(Boolean).length; return {name:(i?['After others','After other weeks']:['After good','After a good week'])[+wide],value:n/list.length*100,text:n+' of '+list.length+(wide?' weeks':'')}; })};
      }},
    {id:'fuel-goodends', name:'What ended weeks on plan and calories', kind:'lanes', train:true, words:'good week broke fell short training both why',
      get({food,train,size}) {
        if (!food.log.length || !train.first) return null;
        const plan = train.plan?aimOf(train.plan):0, aim = plan || 3, ended = [0,0,0];
        const weeks = train.weeks(54).slice(0,-1).map(start=>({trained:new Set(train.between(start,shift(start,6)).map(fact=>fact.date)).size>=aim, eaten:onCalories(food,start)}));
        if (!weeks.slice(0,-1).some(({trained,eaten})=>trained && eaten)) return {none:'No week on both in 52 weeks'};
        weeks.forEach(({trained,eaten},i)=>{ const last = weeks[i-1]; if (last?.trained && last.eaten && eaten!=null && !(trained && eaten)) ended[trained?1:eaten?0:2]++; });
        if (!add(ended)) return {none:'None known to have ended yet'};
        return {...(plan?{}:{name:'What ended 3-workout weeks on calories'}), note:size[0]>2?'5+ calorie days, 52 weeks':'52 weeks', full:add(ended), rows:['Workouts short','Calories off','Both'].map((name,i)=>({name,value:ended[i],text:count(ended[i],'week')}))};
      }},
    {id:'fuel-logtrain', name:'Workouts a week by days food was logged', kind:'rows', train:true, words:'logging habit average together',
      get({food,train}) {
        if (!food.log.length || !train.first) return null;
        const weeks = train.perWeek('workouts',27).slice(0,-1).filter(({day})=>shift(day,6)>=train.first), groups = [[],[],[],[],[]];
        if (weeks.length<4) return fewWeeks;
        for (const {day,value} of weeks) groups[Math.ceil(weekDays(day).filter(one=>food.itemsOn(one).length).length/2)].push(value);
        return {note:'last '+weeks.length+' weeks', rows:['No days','1 to 2 days','3 to 4 days','5 to 6 days','7 days'].map((name,i)=>({name,value:mean(groups[i]),text:groups[i].length?show(mean(groups[i]))+' · '+count(groups[i].length,'week'):'—'}))};
      }}
  ]],
  ['Before a workout',[
    {id:'fuel-fade', name:'{Exercise} fade by {nutrient}', kind:'lanes', asks:{lift:0,key:0}, train:true, words:'reps lost tired last set first high low day before drop',
      get({food,train,of}) {
        const from = shift(food.today,-179), done = [];
        if (!train.sessions(of.lift).length) return train.first?{none:'Not done yet'}:null;
        for (const {date:day,sets} of train.sessions(of.lift)) {
          const eaten = day<from?null:food.amount(of.key,shift(day,-1));
          if (eaten==null) continue;
          // The weight that most of the normal sets were done with, the heavier one of two.
          const same = [...groupBy(sets.filter(set=>(!set.t || set.t==='N') && set.r!=null),set=>set.w || 0)].sort((a,b)=>b[1].length-a[1].length || b[0]-a[0])[0]?.[1];
          if (same?.length>1) done.push({eaten,lost:same[0].r-same.at(-1).r});
        }
        const usual = mean(done.map(d=>d.eaten)), sides = [done.filter(d=>d.eaten>usual),done.filter(d=>d.eaten<usual)];
        if (sides.some(list=>list.length<3)) return {none:'Too few workouts to compare yet'};
        return {full:Math.max(1,...sides.map(list=>mean(list.map(d=>d.lost)))), note:'set 1–last, 180 days', rows:sides.map((list,i)=>{ const lost = mean(list.map(d=>d.lost)), text = signed(-lost); return {name:i?'Low day before':'High day before',value:Math.max(0,lost),text:text+(text.slice(1)==='1'?' rep':' reps')}; })};
      }},
    {id:'fuel-pastruns', name:'Next workout: past volume and food', kind:'table', train:true, words:'last times plan day calories eaten day before history',
      get({food,train}) {
        if (!train.plan) return noPlan;
        const next = train.nextPlanned()?.day;
        if (!next) return emptyPlan;
        const past = train.facts().filter(fact=>fact.w.day===next.id).slice(-5).reverse();
        if (!past.length) return {none:'Next workout was never done before'};
        return {when:cut(next.name.trim() || 'Workout',26), head:['Date','Volume','Day before'],
          rows:past.map(fact=>{ const eaten = food.amount('Calories',shift(fact.date,-1)); return [fact.date===food.today?'Today':when(fact.date,food.today),fact.volume>0?kilos(fact.volume)+' kg':null,eaten==null?null:amount(eaten,'Calories')]; })};
      }},
    {id:'fuel-gotrain', name:'Workout days by calories the day before', kind:'lanes', train:true, words:'do you train after a high low share goal',
      get({food,train}) {
        const trained = new Set(datesOf(train)), groups = [[],[],[]], goal = food.goal('Calories');
        for (const day of known(food,train,90)) {
          const eaten = food.amount('Calories',shift(day,-1));
          if (eaten!=null) groups[food.met('Calories',eaten)?1:eaten<goal?0:2].push(trained.has(day));
        }
        if (!groups.some(list=>list.length>=5)) return train.first?few:null;
        return {full:100, note:'of goal, 90 days', rows:['Under 90%','90 to 110%','Over 110%'].map((name,i)=>{ const all = groups[i].length, n = groups[i].filter(Boolean).length; return all<5?{name,value:null,text:'—'}:{name,value:n/all*100,text:n+' of '+all+' days'}; })};
      }}
  ]],
  ['Plans and training breaks',[
    {id:'fuel-plans', name:'Average {nutrient} in your latest plans', kind:'lanes', asks:{key:0}, train:true, words:'during each plan program compare workout',
      get({food,train,of,size}) {
        const wide = size[0]>2, names = new Map(train.S.plans.map(p=>[p.id,p.name.trim() || 'Plan'])), spans = new Map(), used = new Set();
        for (const w of train.log) if (w.plan) { if (!spans.has(w.plan)) spans.set(w.plan,{from:w.date}); spans.get(w.plan).to = w.date; }
        const latest = [...spans].sort((a,b)=>a[1].to<b[1].to?1:a[1].to>b[1].to?-1:0).slice(0,4);
        if (!latest.length) return train.first?{none:'No workouts from a plan yet'}:null;
        const rows = latest.map(([id,{from,to}])=>{
          const {value,days} = food.average(of.key,food.days().filter(day=>day>=from && day<=to && day<food.today)), title = names.get(id) || 'Deleted plan';
          let name = cut(title,wide?18:14);
          for (let n=2;used.has(name);n++) name = cut(title,wide?15:12)+' '+n;
          used.add(name);
          return {name,value:days<5?null:value,text:days<5?'—':wide?amount(value,of.key):show(value)};
        });
        if (!rows.some(row=>row.value!=null)) return few;
        return {full:Math.max(food.goal(of.key),...rows.map(row=>row.value || 0)), note:(of.key==='Sodium'?'limit ':'goal ')+amount(food.goal(of.key),of.key), rows};
      }},
    {id:'fuel-strphase', name:'Strength when you eat more or less', kind:'table', train:true, words:'1rm estimated max change calories bulk cut surplus deficit',
      get({food,train}) {
        const {today} = food, best = Array.from({length:13},()=>new Map()), groups = [[],[],[]];
        for (const {date:day,done} of train.between(shift(today,-364),shift(today,-1))) {
          const block = best[Math.floor((364-daysBetween(day,today))/28)];
          for (const {x,sets} of done) for (const set of sets) if (set.w>0 && set.r>=1 && set.r<=12) block.set(x,Math.max(block.get(x) || 0,oneRepMax(set)));
        }
        const days = food.finished(364);
        for (let i=1;i<13;i++) {
          const {value,days:logged} = food.average('Calories',days.slice(i*28,i*28+28)), both = [...best[i]].filter(([x])=>best[i-1].has(x));
          if (logged<14 || !both.length) continue;
          const share = exact(value/food.goal('Calories')*100);
          groups[share<95?0:share>105?2:1].push(mean(both.map(([x,max])=>(max/best[i-1].get(x)-1)*100)));
        }
        if (!add(groups,list=>list.length)) return train.first?{none:'Not enough data yet'}:null;
        return {when:'4-week change, past year', head:['Calorie goal','Est. max','Times'], rows:['Under 95%','95 to 105%','Over 105%'].map((name,i)=>[name,groups[i].length?signed(mean(groups[i]))+'%':null,groups[i].length])};
      }},
    {id:'fuel-daysoff', name:'Daily {nutrient}, last training break', kind:'facts', asks:{key:0}, train:true, words:'days off holiday rest week before during after average',
      get({food,train,of,size}) {
        const days = datesOf(train), at = days.findLastIndex((day,i)=>i>0 && daysBetween(days[i-1],day)>7);
        if (at<0) return train.first?{none:'No finished break of 7+ days yet'}:null;
        const last = days[at-1], back = days[at], off = daysBetween(last,back)-1, tall = size[1]>1, during = off+' days off';
        const averages = [['Before',range(last,14)],[tall || during.length>12?'During':during,range(shift(back,-1),off)],['After',range(shift(back,13),14).filter(day=>day<food.today)]].map(([label,list])=>{ const {value,days:logged} = food.average(of.key,list); return [logged<3?null:value,unitOf(of.key),label]; });
        if (!averages.some(([value])=>value!=null)) return {none:'Not logged around the last break'};
        return tall?{cells:[[off,'days','Break'],...averages], note:'2 weeks each side'}:{cells:averages};
      }}
  ]]
]];
