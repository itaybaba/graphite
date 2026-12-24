// One nutrient over time: streaks and what ends them, its usual range, the amounts nobody entered, and the foods behind it.
import {add, ago, count, date, dayName, daysBetween, exact, groupBy, letter, mean, meals, median, monthOf, nutrients, percent, range, shift, show, sum, typed, unitOf, weekDates, weekday} from '../tools.js';

const ranged = key=>['Calories','Carbs','Fat'].includes(key), limited = key=>key==='Sodium';
// Calories are always entered, so nothing can be missing there.
const optional = nutrients.filter(key=>key!=='Calories');
const none = (food,text)=>food.log.length?{none:text}:null;
const insideName = key=>key.startsWith('Vitamin')?key:key.toLowerCase();
const signed = n=>n===0?'0':(n>0?'+':'−')+show(Math.abs(n));
const goalText = (food,key)=>(ranged(key)?'within 10% of ':limited(key)?'at most ':'at least ')+typed(food.goal(key))+' '+unitOf(key);
// Over a limit or above a range: nothing eaten later can bring that day back.
const passed = (food,key,value)=>(ranged(key) || limited(key)) && !food.met(key,value) && value>food.goal(key);
// Reached, missed or null for not known. Today counts once nothing eaten later can change it.
const state = (food,key,day)=>{
  const value = food.amount(key,day), hit = food.met(key,value);
  return value==null || (day===food.today && (!hit || ranged(key) || limited(key)))?null:hit;
};
// Every run of goal days, the oldest first. missed is the day that ended it, if that was a known miss.
const runs = (food,key)=>{
  const list = [];
  for (const day of food.days()) {
    if (!state(food,key,day)) continue;
    const run = list.at(-1);
    if (run && shift(run.last,1)===day) { run.last = day; run.n++; } else list.push({first:day,last:day,n:1});
  }
  return list.map(run=>{ const next = shift(run.last,1); return {...run,missed:next<food.today && state(food,key,next)===false?next:null}; });
};
// Mar 3–9, Mar 28 – Apr 3, and the year where it is not this one.
const stretch = (a,b,today)=>a.slice(0,4)!==b.slice(0,4)?date(a,today)+' – '+date(b,today):monthOf(a)===monthOf(b)
  ?dayName(a)+'–'+ +b.slice(8)+(a.slice(0,4)===today.slice(0,4)?'':', '+a.slice(0,4)):dayName(a)+' – '+date(b,today);
const quantile = (sorted,share)=>{ const at = (sorted.length-1)*share, low = Math.floor(at); return sorted[low]+(sorted[Math.min(low+1,sorted.length-1)]-sorted[low])*(at-low); };
const named = item=>item.name.trim() && item.name!=='Quick add';
const idOf = item=>item.name.trim().toLowerCase();
const loggedDays = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);

export default ['Nutrients',[
  ['Reaching the goal',[
    {id:'nuth-runs', name:'Longest {nutrient1} streaks', kind:'list', asks:{key:0}, words:'goal days in a row record runs history best',
      get({food,of,size}) {
        const {today} = food, list = runs(food,of.key).filter(run=>run.n>1).sort((a,b)=>b.n-a.n || (a.last<b.last?1:-1));
        if (!list.length) return none(food,'No streak of 2 days yet');
        return {when:goalText(food,of.key), total:list.length, rows:list.slice(0,60).map(({first,last,n})=>[stretch(first,last,today),size[0]===2?n:count(n,'day')])};
      }},
    {id:'nuth-return', name:'Days back to {nutrient1} goal, 180 days', kind:'facts', asks:{key:0}, words:'missed again recover after miss mean break',
      get({food,of}) {
        const days = range(food.today,182).map(day=>state(food,of.key,day)), breaks = [];
        // The first day is only there to see whether the next one follows a goal day.
        for (let i=1;i<days.length;i++) {
          if (days[i]!==false || days[i-1]!==true) continue;
          let end = i;
          while (days[end]===false) end++;
          if (days[end]===true) breaks.push(end-i);
        }
        if (!breaks.length) return none(food,'No finished break in 180 days');
        return {cells:[[+mean(breaks).toFixed(1),undefined,'Average'],[Math.max(...breaks),undefined,'Longest'],[breaks.length,undefined,'Breaks']]};
      }},
    {id:'nuth-breaker', name:'Weekdays that end {nutrient1} streaks', kind:'rows', asks:{key:0}, words:'goal break missed monday friday weekend',
      get({food,of}) {
        const ended = runs(food,of.key).filter(run=>run.n>1 && run.missed);
        if (ended.length<3) return none(food,'Needs 3 streaks that ended');
        const by = groupBy(ended,run=>weekday(run.missed));
        return {note:'2 days or more, all time', rows:weekDates(food.today,food.weekStart).map(day=>{ const n = by.get(weekday(day))?.length || 0; return {name:dayName(day,{weekday:'long'}),value:n,text:count(n,'streak')}; })};
      }},
    {id:'nuth-rescued', name:'{Nutrient1} weeks behind by day 4', kind:'facts', asks:{key:0}, words:'caught up rescued slow start average goal finish',
      get({food,of}) {
        const {key} = of, days = range(shift(weekDates(food.today,food.weekStart)[0],-1),182), over = limited(key);
        const average = list=>mean(list.map(day=>food.amount(key,day)).filter(n=>n!=null));
        const name = over?{name:'Sodium weeks over by day 4'}:{}, weeks = Array.from({length:26},(_,i)=>days.slice(7*i,7*i+7)).filter(week=>week.filter(day=>food.amount(key,day)!=null).length>=6);
        if (!weeks.length) return food.log.length?{...name,none:'Needs a week with 6 known days'}:null;
        const late = list=>{ const value = average(list); return !food.met(key,value) && (over || value<food.goal(key)); }, behind = weeks.filter(week=>late(week.slice(0,4)));
        if (!behind.length) return {...name, none:over?'No week started over the limit':'No week started behind'};
        return {...name, cells:[[weeks.length+'/26',undefined,'With data'],[behind.length,undefined,over?'Over':'Behind'],[behind.filter(week=>!late(week)).length,undefined,over?'Came back':'Caught up']]};
      }},
    {id:'nuth-beatmonth', name:'{Nutrient1} goal days to beat', kind:'facts', asks:{key:0}, words:'last month more than previous needed',
      get({food,of}) {
        const {today} = food, day = +today.slice(8), before = shift(today,-day), past = range(before,+before.slice(8)).map(one=>state(food,of.key,one));
        if (past.every(one=>one==null)) return none(food,'No amount known last month');
        const hits = past.filter(Boolean).length, now = range(today,day).filter(one=>state(food,of.key,one)).length;
        const long = 32-+shift(today.slice(0,8)+'01',31).slice(8), left = long-day+(state(food,of.key,today) || passed(food,of.key,food.amount(of.key,today))?0:1), need = hits+1-now;
        return {note:need<=0?'beaten':need>left?'out of reach':show(need)+' to go', cells:[[now,undefined,'This month'],[hits,undefined,'Last month'],[left,undefined,'Days left']]};
      }}
  ]],
  ['Over time',[
    {id:'nuth-range', name:'Usual {nutrient1} range, {days}', kind:'range', asks:{key:0,days:[30,90]}, words:'typical normal median middle percentile band',
      get({food,of}) {
        const list = food.finished(of.days).map(day=>food.amount(of.key,day)).filter(n=>n!=null).sort((a,b)=>a-b), lacks = 8-list.length;
        if (lacks>0) return none(food,'Needs '+count(lacks,'more day')+' with an amount');
        const low = quantile(list,.25), high = quantile(list,.75), value = median(list);
        return {value, unit:unitOf(of.key), when:'middle of '+list.length+' days', low:show(low), high:show(high), at:high>low?(value-low)/(high-low):.5};
      }},
    {id:'nuth-balance', name:'{Nutrient1} total vs goal, {days}', kind:'swing', asks:{key:0,days:[30,7,14]}, words:'running balance ahead behind over under sum debt surplus',
      get({food,of}) {
        const days = food.finished(of.days), goal = food.goal(of.key);
        let total = null, known = 0;
        const points = days.map((day,i)=>{
          const value = food.amount(of.key,day);
          if (value!=null) { total = exact((total || 0)+value-goal); known++; }
          return {value:total, now:i===days.length-1, ...(of.days===7?{label:letter(day)}:{})};
        });
        return known?{value:signed(total), unit:unitOf(of.key), when:'over '+count(known,'day'), points}:none(food,'No amount known in '+of.days+' days');
      }},
    {id:'nuth-mealshift', name:'Meals behind the {nutrient1} change', kind:'swing', asks:{key:0}, words:'breakfast lunch dinner snacks more less compared why average',
      get({food,of}) {
        const days = food.finished(28), parts = [days.slice(0,14),days.slice(14)].map(list=>{
          const known = list.filter(day=>food.amount(of.key,day)!=null), by = groupBy(known.flatMap(food.itemsOn),item=>item.meal);
          return {n:known.length, meals:meals.map(meal=>(sum(by.get(meal) || [],of.key) || 0)/known.length)};
        });
        if (parts.some(({n})=>n<5)) return none(food,'Needs 5 known days per 2 weeks');
        const change = meals.map((_,i)=>exact(parts[1].meals[i]-parts[0].meals[i]));
        return {value:signed(exact(add(change))), unit:unitOf(of.key)+' a day', when:'14 days vs 14 before', points:change.map((value,i)=>({value,label:['Bkf','Lun','Din','Snk'][i]}))};
      }}
  ]],
  ['Your foods',[
    {id:'nuth-blanks', name:'Foods with {nutrient} unknown, {days}', kind:'list', asks:{key:optional,days:[30,7,90]}, words:'missing no amount blank empty not entered fill in',
      get({food,of}) {
        const items = food.recent(of.days), by = groupBy(items.filter(item=>item[of.key]==null),idOf);
        if (!items.length) return none(food,'No food in '+of.days+' days');
        if (!by.size) return {none:'Every food has an amount'};
        const list = [...by.values()].map(all=>({name:all.at(-1).name.trim() || 'No name',n:all.length,energy:add(all,item=>item.Calories)}));
        return {total:list.length, rows:list.sort((a,b)=>b.n-a.n || b.energy-a.energy).slice(0,60).map(({name,n})=>[name,count(n,'time')])};
      }},
    {id:'nuth-orunknown', name:'{Nutrient} goal and data gaps, {days}', kind:'stack', asks:{key:optional,days:[30,7,90]}, words:'reached missed missing unknown not sure amounts certain',
      get({food,of,size}) {
        const {key} = of, days = loggedDays(food,of.days), n = [0,0,0];
        if (!days.length) return none(food,'No food in '+of.days+' days');
        // What was not entered can only add. So a minimum that is reached stays reached, and a limit that is passed stays passed.
        for (const day of days) {
          const value = food.amount(key,day), all = food.itemsOn(day).every(item=>item[key]!=null), hit = food.met(key,value), most = ranged(key) || limited(key);
          n[hit && (all || !most)?0:all || passed(food,key,value)?1:2]++;
        }
        const words = limited(key)?['Within limit','Over']:ranged(key)?['On goal','Off goal']:['Reached','Missed'];
        return {parts:[...words,'Data missing'].map((name,i)=>({key:name,value:n[i]})), ...(size[1]>1?{note:count(days.length,'day')+' logged'}:{})};
      }}
  ]],
  ['Where it comes from',[
    {id:'nuth-lastseen', name:'Last food with {nutrient}', kind:'text', asks:{key:optional}, words:'latest recent newest when ago source',
      get({food,of,size}) {
        let last = null;
        for (const item of food.log) if (item.date<=food.today && item[of.key]>0 && (!last || item.date>last.date || (item.date===last.date && item[of.key]>last[of.key]))) last = item;
        const inside = insideName(of.key);
        if (!last) return none(food,'No '+inside+' logged yet');
        const when = ago(daysBetween(last.date,food.today)).toLowerCase(), note = show(last[of.key])+' '+unitOf(of.key)+', '+when, name = 'Last '+inside+': '+note;
        return {title:last.name.trim() || 'No name', note, ...(size[0]===2?{name:name.length>40?'Last '+inside+': '+when:name}:{})};
      }},
    {id:'nuth-newfoods', name:'{Nutrient} from new foods', kind:'ring', asks:{key:0}, words:'first time never before tried variety share',
      get({food,of}) {
        const from = shift(food.today,-29), old = new Set();
        let earlier = false;
        for (const item of food.log) if (item.date<from) { earlier = true; old.add(idOf(item)); }
        const items = food.recent(30), all = add(items,item=>item[of.key]);
        if (!earlier) return none(food,'Nothing logged before that');
        if (!all) return {none:'No '+insideName(of.key)+' in 30 days'};
        const share = add(items.filter(item=>named(item) && !old.has(idOf(item))),item=>item[of.key])/all;
        return {share, value:percent(share*100), note:'new in 30 days'};
      }}
  ]]
]];
