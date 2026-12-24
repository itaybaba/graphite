// Calories today against other days, and this week against seven times the daily goal.
import {add, ago, clamp, count, date, daysBetween, exact, groupBy, mean, meals, median, shift, show, weekDates, weekday} from '../tools.js';

const total = (food,day)=>food.amount('Calories',day);
const totals = (food,days)=>days.map(day=>total(food,day)).filter(n=>n!=null);
const none = text=>({none:text});
// Facts in the square have no room for the unit, so their names say calories.
const kcal = size=>size[0]>3?'kcal':undefined;
const nameOf = item=>(item.name || '').trim();
// The same food under one name. An entry without a food name is left out.
const byName = items=>groupBy(items.filter(item=>nameOf(item) && nameOf(item)!=='Quick add'),item=>nameOf(item).toLowerCase().replace(/\s+/g,' '));

const nothingToday = none('Nothing logged today yet'), nothingWeek = none('Nothing logged this week'), nothingFinished = none('No finished day logged this week');
const firstDay = none('Week starts today'), few = none('Not enough days');

// This week. known: the finished days with food. spent: what they had, and the goal for each finished day without food.
function week(food) {
  const days = weekDates(food.today,food.weekStart), at = days.indexOf(food.today), goal = food.goal('Calories');
  const past = days.slice(0,at), later = days.slice(at+1), known = past.filter(day=>total(food,day)!=null), now = total(food,food.today);
  const eaten = add(known,day=>total(food,day)), empty = past.length-known.length, spent = eaten+empty*goal, open = exact(goal*7-spent);
  return {days, past, later, known, now, goal, eaten, empty, spent, open, budget:goal*7, perDay:open/(later.length+1), started:known.length>0 || now!=null || (!past.length && food.log.length>0)};
}
const usedUp = w=>none(w.empty?'Used up, empty days at goal':'Week budget is used up');
const missing = w=>w.empty?count(w.empty,'empty day'):undefined;
// The totals of the last n logged days on the weekday of this day, at most 26 weeks back, the latest first. Today is not one of them.
function sameWeekday(food,day,n) {
  const found = [], back = Math.ceil((daysBetween(food.today,day)+1)/7);
  for (let i=back;i<back+26 && found.length<n;i++) { const value = total(food,shift(day,-7*i)); if (value!=null) found.push(value); }
  return found;
}

export default ['Calories',[
  ['Today so far',[
    {id:'cal-since', name:'Last day above today’s calories', kind:'text', words:'most since highest record date',
      get({food,size}) {
        if (!food.log.length) return null;
        const now = total(food,food.today), days = food.days().filter(day=>day<food.today);
        if (now==null) return nothingToday;
        if (!days.length) return none('No earlier day to compare');
        const day = days.filter(one=>total(food,one)>now).at(-1);
        if (!day) return {title:'No earlier day', note:'of '+count(days.length,'day')};
        const n = daysBetween(day,food.today);
        return {title:date(day,food.today)+(size[0]>3?', '+ago(n).toLowerCase():''), note:show(total(food,day))+' kcal'};
      }},
    {id:'cal-bylunch', name:'Calories by lunch and all day, 30 days', kind:'scatter', words:'breakfast morning end of day total compare',
      get({food}) {
        if (!food.log.length) return null;
        const early = day=>{ const items = food.itemsOn(day).filter(item=>item.meal==='Breakfast' || item.meal==='Lunch'); return items.length?exact(add(items,item=>item.Calories)):null; };
        const points = food.finished(30).filter(day=>early(day)!=null && food.itemsOn(day).some(item=>item.meal==='Dinner' || item.meal==='Snacks')).map(day=>({x:early(day), y:total(food,day)}));
        if (points.length<8) return none('Too few full days in 30 days');
        const now = early(food.today);
        return {...(now==null?{}:{value:now, unit:'kcal', when:'by lunch today'}), points:now==null?points:[...points,{x:now, y:total(food,food.today), now:true}], x:'By lunch', y:'All day'};
      }},
    {id:'cal-twice', name:'Logged twice today', kind:'list', words:'double duplicate same food again mistake',
      get({food,size}) {
        if (!food.log.length) return null;
        const items = food.itemsOn(food.today);
        if (!items.length) return nothingToday;
        const twice = [...byName(items).values()].filter(list=>list.length>1).map(list=>({name:nameOf(list.at(-1)), n:list.length, extra:add(list.slice(1),item=>item.Calories), at:meals.filter(meal=>list.some(item=>item.meal===meal))}));
        if (!twice.length) return none('Nothing logged twice');
        return {when:'kcal after the first', rows:twice.sort((a,b)=>b.extra-a.extra).map(one=>[one.name+(size[0]>3?', '+one.at.join(' + ').toLowerCase():''),one.n+'× +'+show(one.extra)])};
      }}
  ]],
  ['This week',[
    {id:'cal-budget', name:'Week calorie budget', kind:'stack', words:'this weekly goal left remaining eaten later days',
      get({food}) {
        if (!food.log.length) return null;
        const w = week(food), left = exact(w.open-(w.now || 0)), [name,unit] = w.empty?['Week budget, empty days at goal','']:[undefined,' kcal'];
        if (!w.started) return nothingWeek;
        if (left<0) return {name, parts:[{key:'Budget',value:w.budget},{key:'Over',value:-left}], note:show(-left)+unit+' over'};
        const today = w.later.length?Math.min(left,Math.max(0,w.goal-(w.now || 0))):left;
        const parts = [['Before today',w.spent],['Today',w.now || 0],['Left today',today],['Later days',exact(left-today)]].filter(([,value])=>value>0).map(([key,value])=>({key,value}));
        if (parts.length<2) parts.push({key:'Left',value:0});
        return {name, parts, note:show(left)+unit+' left'};
      }},
    {id:'cal-perday', name:'Calories a day, rest of week', kind:'facts', words:'per budget weekly remaining left average so far allowance',
      get({food,size}) {
        if (!food.log.length) return null;
        const w = week(food), today = exact(w.perDay-(w.now || 0));
        if (!w.started) return nothingWeek;
        if (w.perDay<=0) return usedUp(w);
        return {cells:[[w.perDay,kcal(size),'From today'],[mean(totals(food,w.known)),kcal(size),'Avg so far'],[Math.abs(today),kcal(size),today<0?'Over today':'Left today']], note:missing(w)};
      }},
    {id:'cal-evenout', name:'Days under goal to even out', kind:'facts', words:'week make up overspent over compensate surplus',
      get({food}) {
        if (!food.log.length) return null;
        const w = week(food), over = exact(w.eaten-w.known.length*w.goal);
        if (!w.past.length) return firstDay;
        if (!w.known.length) return nothingFinished;
        if (over<=0) return none('Not over goal this week');
        return {note:show(over)+' kcal over', cells:[100,200,300].map(less=>{ const n = Math.ceil(over/less); return [n,n===1?'day':'days',less+' under']; })};
      }},
    {id:'cal-saveup', name:'Saving calories for the biggest day', kind:'facts', words:'next big weekday weekend bank ahead average under goal',
      get({food,size}) {
        if (!food.log.length) return null;
        const w = week(food), next = w.later.length?w.later:Array.from({length:7},(_,i)=>shift(food.today,i+1));
        const usual = next.map(day=>({day, list:sameWeekday(food,day,8)})).filter(one=>one.list.length>2).map(one=>({day:one.day, value:mean(one.list)}));
        if (!usual.length) return none('Too few of each weekday logged');
        const big = usual.reduce((a,b)=>b.value>a.value?b:a), n = daysBetween(food.today,big.day);
        if (big.value<=w.goal) return none('No later day is usually over goal');
        return {note:'in '+count(n,'day'), cells:[[weekday(big.day),undefined,'Biggest day'],[big.value,kcal(size),'Its average'],[(big.value-w.goal)/n,kcal(size),'Less per day']]};
      }},
    {id:'cal-lowdays', name:'Days as low as the week needs', kind:'dots', words:'realistic budget rest of the week possible often',
      get({food}) {
        if (!food.log.length) return null;
        const w = week(food), list = food.finished(30).map(day=>total(food,day)), known = list.filter(n=>n!=null);
        if (!w.started) return nothingWeek;
        if (w.perDay<=0) return usedUp(w);
        if (known.length<7) return few;
        const low = n=>exact(n)<=exact(w.perDay);
        return {value:known.filter(low).length, unit:'of '+known.length+' days', when:show(w.perDay)+' kcal or less', dots:list.map(n=>n==null?null:low(n)?1:0)};
      }}
  ]],
  ['This week',[
    {id:'cal-weekend', name:'Where this week’s calories can end', kind:'range', words:'projection forecast total budget lowest highest estimate',
      get({food}) {
        if (!food.log.length) return null;
        const w = week(food), lately = totals(food,food.finished(28)), usual = mean(lately);
        if (lately.length<7) return few;
        const start = w.eaten+w.empty*usual, ends = [0,0,0];
        for (const day of [food.today,...w.later]) {
          const list = sameWeekday(food,day,6), three = list.length?[Math.min(...list),mean(list),Math.max(...list)]:[usual,usual,usual];
          three.forEach((n,i)=>{ ends[i] += day===food.today?Math.max(n,w.now || 0):n; });
        }
        const [low,value,high] = ends.map(n=>exact(start+n)), place = n=>high>low?(n-low)/(high-low):.5;
        return {value, unit:'kcal', when:'budget '+show(w.budget), at:clamp(place(value)), mark:w.budget>=low && w.budget<=high?clamp(place(w.budget)):undefined, low, high};
      }},
    {id:'cal-gaps', name:'Week so far, gaps filled', kind:'stack', words:'missing meals estimate not logged real total',
      get({food}) {
        if (!food.log.length) return null;
        const w = week(food), first = w.days[0], before = Array.from({length:28},(_,i)=>shift(first,i-28)).filter(day=>total(food,day)!=null);
        if (!w.past.length) return firstDay;
        if (!w.known.length) return nothingFinished;
        if (before.length<7) return few;
        // Only a meal that is logged on at least half of the days is missing when it is not there.
        const guess = add(meals.slice(0,3),meal=>{
          const list = before.map(day=>food.mealAmount('Calories',meal,day)).filter(n=>n!=null);
          return list.length*2<before.length?0:mean(list)*w.past.filter(day=>food.mealAmount('Calories',meal,day)==null).length;
        });
        if (!guess) return none('No main meal is missing');
        return {parts:[{key:'Logged',value:w.eaten},{key:'Estimated',value:guess}], note:show(w.eaten)+' + '+show(guess)+' kcal'};
      }},
    {id:'cal-unfinish', name:'Likely unfinished food logs', kind:'ticks', words:'days incomplete missing forgot not fully logged gaps',
      get({food,size}) {
        if (!food.log.length) return null;
        const w = week(food), before = totals(food,Array.from({length:60},(_,i)=>shift(w.days[0],i-60)));
        if (!w.past.length) return firstDay;
        if (before.length<10) return few;
        const least = median(before)*.6, whole = day=>total(food,day)>=least && total(food,day)!=null, open = w.past.filter(day=>!whole(day));
        return {value:open.length, unit:'this week', note:size[0]>3 && open.length?open.map(weekday).join(open.length>4?' ':', '):undefined, marks:w.days.map((day,i)=>i<w.past.length?whole(day):null)};
      }}
  ]]
]];
