// Which foods come back at which meal, what changes there, and how much each meal brings.
import {count, date, dayName, daysBetween, macros, meals, median, microKeys, percent, range, shift, show, sum, weekDates} from '../tools.js';

const idOf = item=>item.name.trim().toLowerCase();
// A Quick add says how much was eaten, but not what.
const named = item=>!!item.name?.trim() && idOf(item)!=='quick add';
const low = meal=>meal.toLowerCase();
const nothing = (food,none)=>food.days().length?{none}:null;
const onDays = (food,days)=>days.flatMap(food.itemsOn);
const byDays = (a,b)=>b.days-a.days || (a.last<b.last?1:a.last>b.last?-1:0);

// The foods in a list of entries in order of date, under the name each had last, with the number of days they are on.
function foodsIn(items) {
  const by = new Map();
  for (const item of items) {
    if (!named(item)) continue;
    const id = idOf(item);
    if (!by.has(id)) by.set(id,{id,days:0,last:''});
    const one = by.get(id);
    one.name = item.name.trim();
    if (one.last!==item.date) { one.days++; one.last = item.date; }
  }
  return by;
}
// Every day up to today with this meal, in order. quick: it has a Quick add, so not all of its foods are known.
const mealDays = (food,meal)=>food.days().map(day=>{
  const items = food.mealItems(meal,day);
  return {day, items, foods:foodsIn(items), quick:items.some(item=>!named(item))};
}).filter(one=>one.items.length);
const knownDays = (food,meal)=>mealDays(food,meal).filter(one=>one.foods.size);
const setOf = one=>[...one.foods.keys()].sort().join('\n');

const cut = (text,n)=>text.length<=n?text:text.slice(0,n-1).replace(/[\s,.–-]+$/,'')+'…';

const gaps = [['Next day',1],['2 to 3 days',3],['4 to 7 days',7],['8 to 14 days',14],['15 or more days',Infinity]];

export default ['Meals',[
  ['One meal',[
    {id:'meal-changes', name:'What changed in {meal}', kind:'list', asks:{meal:0}, words:'new foods left out different compare last time',
      get({food,of}) {
        const days = knownDays(food,of.meal);
        if (days.length<2) return nothing(food,'Needs foods by name on 2 days');
        const [was,now] = days.slice(-2), names = (one,test)=>[...one.foods.values()].filter(test).map(f=>f.name);
        const day = now.day===food.today?'today':dayName(now.day);
        return {when:day+' vs '+date(was.day,food.today), rows:[
          ...names(now,f=>!was.foods.has(f.id)).map(name=>[name,'New']),
          ...names(was,f=>!now.foods.has(f.id)).map(name=>[name,day==='today'?'Not today':'Left out']),
          ...names(now,f=>was.foods.has(f.id)).map(name=>[name,'Same'])]};
      }},
    {id:'meal-again', name:'Last time you had the same {meal}', kind:'text', asks:{meal:0}, words:'when again identical repeat foods date',
      get({food,of}) {
        const all = mealDays(food,of.meal), days = all.filter(one=>!one.quick), now = days.at(-1);
        if (!now) return nothing(food,all.length?'Quick adds cannot be compared':'No '+low(of.meal)+' logged yet');
        const set = setOf(now), same = days.filter(one=>setOf(one)===set), back = daysBetween(now.day,food.today);
        return {name:'Same '+low(of.meal)+' as '+(back===0?'today':back===1?'yesterday':back<365?dayName(now.day):date(now.day,food.today))+', last time',
          title:same.length>1?date(same.at(-2).day,food.today):'Never before', note:same.length>1?count(same.length,'time'):'first time'};
      }}
  ]],
  ['Foods in your meals',[
    {id:'meal-typical', name:'Typical {meal} for each weekday', kind:'rows', asks:{meal:0}, words:'usual food monday tuesday wednesday thursday friday saturday sunday',
      get({food,of}) {
        const first = weekDates(food.today,food.weekStart)[0], days = range(shift(first,-1),84);
        const rows = days.slice(0,7).map((day,i)=>{
          const [best] = [...foodsIn(onDays(food,days.filter((_,k)=>k%7===i)).filter(item=>item.meal===of.meal)).values()].sort(byDays);
          const name = dayName(day,{weekday:'long'});
          return best?.days>1?{name:name+', '+best.days+'×', value:best.days, text:cut(best.name,18)}:{name, value:0, text:'—'};
        });
        return rows.some(row=>row.value)?{rows, full:12, note:'last 12 full weeks'}:nothing(food,'No weekday repeats in 12 weeks');
      }},
    {id:'meal-samefood', name:'Same food in a row at {meal}', kind:'list', asks:{meal:0}, words:'streak run repeat longest every day',
      get({food,of}) {
        const days = knownDays(food,of.meal), runs = new Map();
        if (days.length<2) return nothing(food,'Needs foods by name on 2 days');
        days.forEach((one,i)=>{ for (const {id,name} of one.foods.values()) {
          const was = runs.get(id), now = was?.at===i-1?was.now+1:1;
          runs.set(id,{name, at:i, now, best:Math.max(now,was?.best || 0)});
        } });
        const rows = [...runs.values()].filter(r=>r.best>1).map(r=>({...r,now:r.at===days.length-1 && r.now>1?r.now:0}))
          .sort((a,b)=>b.now-a.now || b.best-a.best || b.at-a.at);
        return rows.length?{when:'days with '+low(of.meal), rows:rows.map(r=>[r.name,(r.now?r.now+' now, ':'')+r.best+' max'])}:{none:'No food twice in a row yet'};
      }},
    {id:'meal-returns', name:'How soon main foods return at {meal}', kind:'rows', asks:{meal:0}, words:'days until again same repeat gap variety',
      get({food,of}) {
        const seen = new Map(), found = [], from = shift(food.today,-179);
        for (const {day,items} of mealDays(food,of.meal)) {
          if (items.some(item=>item.Calories==null)) continue;
          const parts = new Map();
          for (const item of items) { const id = named(item)?idOf(item):''; parts.set(id,(parts.get(id) || 0)+item.Calories); }
          const [main] = [...parts].reduce((a,b)=>b[1]>a[1]?b:a);
          if (!main) continue;
          if (seen.has(main) && day>=from) found.push(daysBetween(seen.get(main),day));
          seen.set(main,day);
        }
        if (found.length<5) return nothing(food,'Under 5 repeats in 180 days');
        return {note:'180 days, median '+count(median(found),'day'), rows:gaps.map(([name,to],i)=>{ const n = found.filter(gap=>gap<=to && gap>(gaps[i-1]?.[1] || 0)).length; return {name, value:n, text:count(n,'time')}; })};
      }},
    {id:'meal-repeat', name:'New or repeated {meal}, {days}', kind:'lanes', asks:{meal:0,days:[30,90,365]}, words:'same foods again variety mix',
      get({food,of}) {
        const from = shift(food.today,1-of.days), eaten = new Set(), sets = new Set(), parts = [0,0,0];
        let left = 0;
        for (const one of mealDays(food,of.meal)) {
          const set = setOf(one), fresh = [...one.foods.keys()].some(id=>!eaten.has(id));
          if (one.day>=from) { if (one.quick) left++; else parts[sets.has(set)?0:fresh?2:1]++; }
          if (!one.quick) sets.add(set);
          for (const id of one.foods.keys()) eaten.add(id);
        }
        const all = parts[0]+parts[1]+parts[2];
        if (all<5) return nothing(food,'Under 5 days to compare');
        return {full:all, note:left?'of '+all+' known days':'of '+count(all,'day'), rows:['Eaten before','New mix','With a new food'].map((name,i)=>({name, value:parts[i], text:count(parts[i],'day')}))};
      }},
    {id:'meal-planb', name:'At {meal} without your usual food', kind:'list', asks:{meal:0}, words:'instead replace other alternative not most logged',
      get({food,of}) {
        const days = knownDays(food,of.meal).filter(one=>one.day>shift(food.today,-90)), foods = [...foodsIn(days.flatMap(one=>one.items)).values()].sort(byDays);
        if (!foods.length || foods[0].days<5) return nothing(food,'No regular food in 90 days');
        const without = days.filter(one=>!one.foods.has(foods[0].id));
        if (without.length<5) return {none:'Under 5 days without your usual'};
        return {name:of.meal+' without '+cut(foods[0].name,31-of.meal.length), when:'days of the last 90',
          rows:[...foodsIn(without.flatMap(one=>one.items)).values()].sort(byDays).map(one=>[one.name,one.days+' of '+without.length])};
      }},
    {id:'meal-newfoods', name:'Newest foods at {meal}', kind:'list', asks:{meal:0}, words:'first time tried latest',
      get({food,of}) {
        const first = new Map(), items = mealDays(food,of.meal).flatMap(one=>one.items);
        for (const item of items) if (named(item)) first.set(idOf(item),{day:first.get(idOf(item))?.day || item.date, name:item.name.trim()});
        const rows = [...first.values()].reverse().sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);
        return rows.length?{when:'first logged', total:rows.length, rows:rows.slice(0,60).map(one=>[one.name,date(one.day,food.today)])}:nothing(food,'No named food at '+low(of.meal)+' yet');
      }}
  ]],
  ['Goals and other meals',[
    {id:'meal-variety', name:'Different foods at each meal, {days}', kind:'lanes', asks:{days:[30,90,365]}, words:'variety how many breakfast lunch dinner snacks',
      get({food,of}) {
        const items = food.recent(of.days);
        if (!items.some(named)) return nothing(food,'No named food in '+of.days+' days');
        return {rows:meals.map(meal=>{ const list = items.filter(item=>item.meal===meal), n = foodsIn(list).size, known = n || !list.length; return {name:meal, value:known?n:null, text:known?count(n,'food'):'—'}; })};
      }},
    {id:'meal-leftover', name:'Dinner foods at other meals next day', kind:'list', words:'leftovers again breakfast lunch snacks following',
      get({food}) {
        const days = range(food.today,90), found = new Map();
        if (!days.some(day=>food.mealItems('Dinner',day).length)) return nothing(food,'No dinner in 90 days');
        days.slice(1).forEach((day,i)=>{
          const dinner = foodsIn(food.mealItems('Dinner',days[i]));
          for (const {id,name} of foodsIn(food.itemsOn(day).filter(item=>item.meal!=='Dinner')).values()) if (dinner.has(id)) found.set(id,{name, days:(found.get(id)?.days || 0)+1, last:day});
        });
        const rows = [...found.values()].sort(byDays);
        return rows.length?{when:'90 days', rows:rows.map(one=>[one.name,count(one.days,'time')])}:{none:'None in 90 days'};
      }}
  ]],
  ['Size and share',[
    {id:'meal-portion', name:'Same food, bigger portion at one meal', kind:'list', words:'calories kcal different smaller size breakfast lunch dinner snacks',
      get({food}) {
        const by = new Map();
        for (const item of food.recent(180)) {
          if (!named(item) || item.Calories==null) continue;
          const id = idOf(item);
          if (!by.has(id)) by.set(id,{at:new Map()});
          const one = by.get(id), at = one.at.get(item.meal) || {meal:item.meal, days:0, last:'', all:0};
          one.name = item.name.trim();
          one.at.set(item.meal,at);
          at.all += item.Calories;
          if (at.last!==item.date) { at.days++; at.last = item.date; }
        }
        const foods = [...by.values()].map(one=>{ const sizes = [...one.at.values()].filter(at=>at.days>1).map(at=>({meal:at.meal,value:at.all/at.days})).sort((a,b)=>b.value-a.value); return {name:one.name, meal:sizes[0]?.meal, more:sizes.length>1?sizes[0].value-sizes.at(-1).value:null}; });
        const rows = foods.filter(one=>one.more>=1).sort((a,b)=>b.more-a.more);
        if (rows.length) return {when:'more kcal, 180 days', rows:rows.map(one=>[one.name,one.meal+' +'+show(Math.round(one.more))])};
        return nothing(food,foods.some(one=>one.more!=null)?'Every portion is the same size':'No food twice at two meals lately');
      }},
    {id:'meal-heavy', name:'Heaviest and lightest foods at {meal}', kind:'list', asks:{meal:0}, words:'most fewest calories kcal big small highest lowest',
      get({food,of,size}) {
        const by = new Map(), half = size[1]>2?3:2;
        for (const item of food.recent(90)) if (item.meal===of.meal && named(item) && item.Calories!=null) { const one = by.get(idOf(item)) || {n:0,all:0}; by.set(idOf(item),{name:item.name.trim(), n:one.n+1, all:one.all+item.Calories}); }
        const foods = [...by.values()].filter(one=>one.n>1).map(one=>[one.name,one.all/one.n]).sort((a,b)=>b[1]-a[1]);
        if (foods.length<2) return nothing(food,'Needs 2 foods logged twice');
        return {when:'average, 90 days', rows:(foods.length>half*2?[...foods.slice(0,half),...foods.slice(-half)]:foods).map(([name,value])=>[name,show(value)+' kcal'])};
      }},
    {id:'meal-snackover', name:'Snacks bigger than a meal, {days}', kind:'lanes', asks:{days:[30,90,180]}, words:'calories kcal more breakfast lunch dinner',
      get({food,of}) {
        const days = food.finished(of.days).map(day=>meals.map(meal=>food.mealAmount('Calories',meal,day))).filter(day=>day[3]!=null);
        const rows = meals.slice(0,3).map((name,i)=>{ const both = days.filter(day=>day[i]!=null), n = both.filter(day=>day[3]>day[i]).length; return {name, value:both.length?n/both.length*100:null, text:both.length?n+' of '+count(both.length,'day'):'—'}; });
        return rows.some(row=>row.value!=null)?{full:100, rows, note:'by calories'}:nothing(food,'No days with snacks and a meal');
      }},
    {id:'meal-source', name:'Nutrient shares from {meal}, {days}', kind:'list', asks:{meal:0,days:[7,30,90]}, words:'most vitamins minerals protein carbs fat percent source',
      get({food,of}) {
        const items = food.recent(of.days), mine = items.filter(item=>item.meal===of.meal);
        if (!mine.length) return nothing(food,'No '+low(of.meal)+' in '+of.days+' days');
        const rows = [...macros,...microKeys].flatMap(key=>{
          const all = sum(items,key), part = sum(mine,key);
          return all>0 && part>0 && new Set(items.filter(item=>item[key]!=null).map(item=>item.date)).size>4?[[key,part/all*100]]:[];
        }).sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:'of all logged', rows:rows.map(([key,share])=>[key,percent(share)])}:{none:'Not enough nutrient amounts'};
      }},
    {id:'meal-sharetime', name:'{Nutrient1} share from {meal}, 12 weeks', kind:'line', asks:{key:0,meal:0}, words:'percent trend part of the day over time',
      get({food,of}) {
        const first = weekDates(food.today,food.weekStart)[0];
        const points = Array.from({length:12},(_,i)=>{
          const week = shift(first,7*(i-11)), items = onDays(food,range(shift(week,6),7).filter(day=>day<=food.today)), mine = items.filter(item=>item.meal===of.meal);
          const all = sum(items,of.key), part = mine.length?sum(mine,of.key):0;
          return {week, value:all>0 && part!=null?part/all*100:null};
        });
        const known = points.filter(p=>p.value!=null), last = known.at(-1);
        if (known.length<4) return nothing(food,'Needs 4 weeks with amounts');
        return {value:percent(last.value), when:last.week===first?'this week':'week of '+dayName(last.week), points:points.map(({value})=>({value}))};
      }}
  ]]
]];
