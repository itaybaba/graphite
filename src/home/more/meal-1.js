// Which meals are eaten or left out, how big they are, which foods are in them and what they do to the rest of the day.
import {add, count, date, dayName, groupBy, mean, meals, median, percent, range, shift, show, sum, typed, unitOf, weekDates, weekday} from '../tools.js';

const low = text=>text.toLowerCase();
const none = (food,text)=>food.log.length?{none:text}:null;
const nothing = (food,n)=>none(food,food.days().some(day=>day<food.today)?'No food in the last '+n+' days':'No finished day with food yet');
const eaten = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);
const energy = (food,meal,day)=>food.mealAmount('Calories',meal,day);
// Calories of a meal that may be skipped: nothing eaten is 0, food without calories is not known.
const orNone = (food,meal,day)=>food.mealItems(meal,day).length?energy(food,meal,day):0;
const withMeal = (food,meal,n)=>food.finished(n).map(day=>({day,kcal:energy(food,meal,day)})).filter(one=>one.kcal!=null);
const whole = n=>n>=1?Math.round(n):n;
// A rounded difference can be -0.
const signed = n=>(n>0?'+':'')+show(n||0);
// The date first: a narrow tile cuts the end, and the start of a meal is enough to know it. No year, these are never far back.
const named = ({day,meal})=>dayName(day)+', '+low(meal);
const lines = size=>size[1]>2?8:4;
const share = (n,all)=>percent(n/all*100);
// All of the day but one meal. A day with nothing else logged is not known.
const others = (food,meal,day)=>sum(food.itemsOn(day).filter(item=>item.meal!==meal),'Calories');

const plainId = item=>low((item.name||'').trim());
const isNamed = item=>plainId(item) && plainId(item)!=='quick add';
// The different foods of a meal, each once: {id, name, kcal}.
const foodsIn = items=>{
  const by = new Map();
  for (const item of items) {
    const id = plainId(item), one = by.get(id) || {id,kcal:0};
    one.name = (item.name||'').trim() || 'Unnamed food';
    one.kcal += item.Calories||0;
    by.set(id,one);
  }
  return [...by.values()];
};
// Foods in one row. When they are too long together the longest are cut, so every one of them can be read.
const joined = (names,size)=>{
  let room = (size[0]>2?46:18)-3*(names.length-1);
  const cut = [...names].sort((a,b)=>a.length-b.length).map((name,i,all)=>{ const most = Math.max(4,Math.floor(room/(all.length-i))), text = name.length>most?name.slice(0,most-1).trim()+'…':name; room -= text.length; return [name,text]; });
  const texts = new Map(cut);
  return names.map(name=>texts.get(name)).join(' + ');
};
// How often each group of foods was there, most often first.
const tally = (food,meal,days,groupsOf,least,size)=>{
  const by = new Map(), names = new Map();
  for (const day of days) {
    const items = food.mealItems(meal,day);
    if (!items.length) continue;
    const foods = foodsIn(items);
    for (const one of foods) names.set(one.id,one.name);
    for (const ids of groupsOf(foods.map(one=>one.id).sort(),items)) {
      const id = ids.join('\n'), one = by.get(id) || {ids,n:0};
      one.n++; one.last = day;
      by.set(id,one);
    }
  }
  return [...by.values()].filter(one=>one.n>=least).sort((a,b)=>b.n-a.n || (a.last<b.last?1:-1))
    .map(one=>({n:one.n, name:joined(one.ids.map(id=>names.get(id)),size)}));
};

const setName = on=>{
  const off = meals.filter(meal=>!on.includes(meal));
  return !off.length?'All four meals':off.length===1?'All but '+low(off[0]):on.length===1?'Only '+low(on[0]):on[0]+', '+low(on[1]);
};
// The goal cut into parts that add up to it as they are written.
const portions = (goal,values)=>{
  const digits = Math.min(4,Math.max(goal>=100?0:goal>=10?1:2,(String(goal).split('.')[1]||'').length)), unit = 10**digits;
  const all = Math.round(goal*unit), total = add(values), parts = values.map((v,i)=>({i,exact:(v||0)/total*all})).map(p=>({...p,n:Math.floor(p.exact+1e-9)}));
  let over = all-add(parts,p=>p.n);
  for (const p of [...parts].sort((a,b)=>(b.exact-b.n)-(a.exact-a.n))) if (over-->0) p.n++;
  return parts.map(p=>({value:p.n/unit, text:p.n===0 && p.exact>0?'<'+typed(1/unit):typed(p.n/unit)}));
};

export default ['Meals',[
  ['Eaten or skipped',[
    {id:'meal-skip', name:'Skipped meals, {days}', kind:'lanes', asks:{days:[30,7,14,60,90]}, words:'missed left out breakfast lunch dinner snacks',
      get({food,of}) {
        const days = eaten(food,of.days);
        if (!days.length) return nothing(food,of.days);
        return {full:days.length, note:'of days with food', rows:meals.map(meal=>{
          const n = days.filter(day=>!food.mealItems(meal,day).length).length;
          return {name:meal, value:n, text:n+' of '+days.length};
        })};
      }},
    {id:'meal-run', name:'Days in a row with {meal}', kind:'facts', asks:{meal:0}, words:'streak longest record',
      get({food,of}) {
        let best = 0, end = '', n = 0, last = '';
        for (const day of food.days()) {
          if (!food.mealItems(of.meal,day).length) continue;
          n = last && shift(last,1)===day?n+1:1;
          last = day;
          if (n>=best) { best = n; end = day; }
        }
        if (!best) return none(food,'No '+low(of.meal)+' logged yet');
        const now = last>=shift(food.today,-1)?n:0, sameYear = end.slice(0,4)===food.today.slice(0,4);
        return {cells:[[now,undefined,'Now'],[best,undefined,'Longest'],[now && end===last?'Not yet':dayName(end,sameYear?undefined:{month:'short',year:'numeric'}),undefined,'It ended']]};
      }},
    {id:'meal-pattern', name:'Which meals you eat in a day, {days}', kind:'list', asks:{days:[30,14,60,90]}, words:'pattern routine breakfast lunch dinner snacks',
      get({food,of,size}) {
        const days = eaten(food,of.days);
        if (!days.length) return nothing(food,of.days);
        const sets = groupBy(days,day=>setName(meals.filter(meal=>food.mealItems(meal,day).length)));
        const wide = size[0]>2;
        return {...(wide?{}:{when:'number of days'}), rows:[...sets].sort((a,b)=>b[1].length-a[1].length).map(([name,list])=>[name,wide?count(list.length,'day'):list.length])};
      }},
    {id:'meal-perday', name:'Meals a day, 8 weeks', kind:'line', words:'number of meals average weekly trend',
      get({food}) {
        const [first] = weekDates(food.today,food.weekStart);
        const weeks = range(first,50).filter((_,i)=>i%7===0).map(start=>({start,value:mean(range(shift(start,6),7).filter(day=>day<food.today && food.itemsOn(day).length)
          .map(day=>meals.filter(meal=>food.mealItems(meal,day).length).length))}));
        const known = weeks.filter(week=>week.value!=null), last = known.at(-1);
        if (known.length<4) return none(food,'Needs food in 4 weeks');
        return {value:show(+last.value.toFixed(1)), unit:'a day', when:last.start===first?'this week':last.start===shift(first,-7)?'last week':'week of '+date(last.start,food.today), points:weeks.map(({value})=>({value}))};
      }},
    {id:'meal-skipday', name:'Weekdays without {meal}, {days}', kind:'rows', asks:{meal:0,days:[90,180,365]}, words:'skipped missed day of the week monday sunday',
      get({food,of}) {
        const days = eaten(food,of.days);
        if (days.length<21) return none(food,'Needs 21 days with food');
        const by = groupBy(days,weekday);
        return {full:100, note:'of days with food', rows:weekDates(food.today,food.weekStart).map(first=>{
          const list = by.get(weekday(first)) || [], n = list.filter(day=>!food.mealItems(of.meal,day).length).length;
          return {name:dayName(first,{weekday:'long'}), value:list.length?n/list.length*100:null, text:list.length?share(n,list.length):'—'};
        })};
      }}
  ]],
  ['Size and share',[
    {id:'meal-biggest', name:'Biggest meal of the day, {days}', kind:'lanes', asks:{days:[30,7,14,60,90]}, words:'most calories main heaviest breakfast lunch dinner snacks',
      get({food,of}) {
        const days = eaten(food,of.days).map(day=>meals.map(meal=>orNone(food,meal,day))).filter(list=>!list.includes(null) && list.filter(n=>n>0).length>1);
        if (!days.length) return none(food,'No day with 2 meals in '+of.days+' days');
        return {full:days.length, note:'of '+count(days.length,'day'), rows:meals.map((name,i)=>{
          const n = days.filter(list=>list[i]===Math.max(...list)).length;
          return {name, value:n, text:count(n,'day')};
        })};
      }},
    {id:'meal-half', name:'Meals over half the calorie goal, {days}', kind:'list', asks:{days:[30,7,14,60,90]}, words:'big large 50% kcal biggest',
      get({food,of}) {
        const goal = food.goal('Calories'), days = range(food.today,of.days);
        if (!(goal>0)) return none(food,'No calorie goal set');
        if (!days.some(day=>food.itemsOn(day).length)) return none(food,'No food in the last '+of.days+' days');
        const found = days.flatMap(day=>meals.map(meal=>({day,meal,kcal:energy(food,meal,day)}))).filter(one=>one.kcal>goal/2).sort((a,b)=>b.kcal-a.kcal || (a.day<b.day?1:-1));
        if (!found.length) return none(food,'No such meal in '+of.days+' days');
        return {when:'% of goal', total:found.length, rows:found.slice(0,60).map(one=>[named(one),share(one.kcal,goal)])};
      }},
    {id:'meal-unusual', name:'Most unusual meals, {days}', kind:'list', asks:{days:[30,60,90]}, words:'different from average outlier bigger smaller calories',
      get({food,of,size}) {
        const known = meals.map(meal=>({meal,list:withMeal(food,meal,of.days)})).filter(one=>one.list.length>=5);
        if (!known.length) return none(food,'Needs the same meal on 5 days');
        const found = known.flatMap(({meal,list})=>{ const usual = mean(list.map(one=>one.kcal)); return list.map(one=>({meal,day:one.day,off:Math.round(one.kcal-usual)})); })
          .filter(one=>one.off).sort((a,b)=>Math.abs(b.off)-Math.abs(a.off) || (a.day<b.day?1:-1));
        if (!found.length) return none(food,'Every meal had its usual size');
        return {when:'kcal against average', rows:found.slice(0,lines(size)).map(one=>[named(one),signed(one.off)])};
      }},
    {id:'meal-range', name:'Lightest to biggest {meal}, {days}', kind:'range', asks:{meal:0,days:[30,60,90,180,365]}, words:'smallest largest calories least most',
      get({food,of,size}) {
        const list = withMeal(food,of.meal,of.days);
        if (list.length<3) return none(food,'Needs 3 days with '+low(of.meal));
        const least = list.reduce((a,b)=>b.kcal<=a.kcal?b:a), most = list.reduce((a,b)=>b.kcal>=a.kcal?b:a);
        const now = energy(food,of.meal,food.today), last = list.at(-1), kcal = now ?? last.kcal, room = most.kcal-least.kcal;
        const end = one=>show(whole(one.kcal))+(size[0]>2?' · '+date(one.day,food.today):'');
        // A meal of today can still grow, so it is never called the lightest.
        return {value:whole(kcal), unit:'kcal', when:now==null?date(last.day,food.today):now>most.kcal?'today, new biggest':'today so far', at:room?Math.max(0,Math.min(1,(kcal-least.kcal)/room)):.5, low:end(least), high:end(most)};
      }},
    {id:'meal-steady', name:'How much meal calories vary, {days}', kind:'lanes', asks:{days:[30,60,90]}, words:'steady regular consistent each spread varies',
      get({food,of}) {
        const rows = meals.map(name=>{
          const list = withMeal(food,name,of.days).map(one=>one.kcal), usual = mean(list);
          if (list.length<5 || !usual) return {name, value:null, text:'—'};
          const off = mean(list.map(n=>Math.abs(n-usual)))/usual*100;
          return {name, value:off, text:off?'±'+percent(off):'0%'};
        });
        if (rows.every(row=>row.value==null)) return none(food,'Needs the same meal on 5 days');
        return {full:100, note:'around its average', rows:rows.sort((a,b)=>(a.value ?? Infinity)-(b.value ?? Infinity) || 0)};
      }},
    {id:'meal-plate', name:'Foods per meal and kcal each, {days}', kind:'table', asks:{days:[30,7,14,60,90]}, words:'number of foods calories per food why big',
      get({food,of}) {
        const days = eaten(food,of.days);
        if (!days.length) return nothing(food,of.days);
        return {when:'on average', head:['Meal','Foods','kcal a food'], rows:meals.map(meal=>{
          const plates = days.map(day=>food.mealItems(meal,day)).filter(items=>items.length), known = plates.flat().filter(item=>item.Calories!=null);
          return [meal,plates.length?+mean(plates.map(items=>items.length)).toFixed(1):null,known.length?whole(mean(known.map(item=>item.Calories))):null];
        })};
      }}
  ]],
  ['Foods in your meals',[
    {id:'meal-menu', name:'{Meal} menu, 7 days', kind:'list', asks:{meal:0}, words:'foods eaten this week what did i eat',
      get({food,of,size}) {
        const days = range(food.today,7).reverse();
        if (!days.some(day=>food.mealItems(of.meal,day).length)) return none(food,'No '+low(of.meal)+' in 7 days');
        return {rows:days.map(day=>{
          const foods = foodsIn(food.mealItems(of.meal,day)).sort((a,b)=>b.kcal-a.kcal);
          return [weekday(day)+': '+(foods.length?joined(foods.slice(0,2).map(one=>one.name),size):'—'),foods.length>2?foods.length-2+' more':null];
        })};
      }},
    {id:'meal-combos', name:'Repeated {meal} combinations', kind:'list', asks:{meal:0}, words:'same foods again regular usual combos sets',
      get({food,of,size}) {
        // With a quick add or a food without a name it is not known what was eaten.
        const rows = tally(food,of.meal,food.finished(180),(ids,items)=>ids.length>1 && items.every(isNamed)?[ids]:[],2,size);
        return rows.length?{when:'times in 180 days', total:rows.length, rows:rows.slice(0,60).map(one=>[one.name,one.n])}:none(food,'No combination repeated yet');
      }}
  ]],
  ['Goals and other meals',[
    {id:'meal-guide', name:'Your {nutrient1} goal split over meals', kind:'lanes', asks:{key:0}, words:'share each meal target breakfast lunch dinner snacks how much',
      get({food,of}) {
        const goal = food.goal(of.key), days = food.finished(30);
        if (!(goal>0)) return none(food,'No goal set');
        if (food.average(of.key,days).days<3) return none(food,'Needs 3 days with amounts');
        const items = days.flatMap(food.itemsOn), sums = meals.map(meal=>sum(items.filter(item=>item.meal===meal),of.key));
        if (!add(sums)) return none(food,'Nothing eaten to split it by');
        const parts = portions(goal,sums);
        return {...(of.key==='Sodium'?{name:'Your sodium limit split over meals'}:{}), full:goal, note:'as in the last 30 days', rows:meals.map((name,i)=>
          // A meal with food but without a single amount is not known. One that was never logged had nothing.
          sums[i]==null && items.some(item=>item.meal===name)?{name, value:null, text:'—'}:{name, value:parts[i].value, text:parts[i].text+' '+unitOf(of.key)})};
      }},
    {id:'meal-sizegoal', name:'Days within calorie goal by {meal} size', kind:'lanes', asks:{meal:0}, words:'small middle big under kcal target',
      get({food,of}) {
        const goal = food.goal('Calories'), list = withMeal(food,of.meal,90), sizes = list.map(one=>one.kcal).sort((a,b)=>a-b);
        if (!(goal>0)) return none(food,'No calorie goal set');
        if (list.length<15) return none(food,'Needs 15 days with '+low(of.meal));
        const [first,second] = [1,2].map(n=>sizes[Math.ceil(sizes.length*n/3)-1]), [a,b] = [first,second].map(n=>show(whole(n)));
        const groups = [list.filter(one=>one.kcal<=first),list.filter(one=>one.kcal>first && one.kcal<=second),list.filter(one=>one.kcal>second)];
        if (a===b || groups.some(group=>group.length<3)) return none(food,'Sizes too alike to compare');
        return {full:100, note:'90 days', rows:['Up to '+a+' kcal',a+' to '+b,'Over '+b+' kcal'].map((name,i)=>{
          const n = groups[i].filter(one=>food.amount('Calories',one.day)<=goal).length;
          return {name, value:n/groups[i].length*100, text:share(n,groups[i].length)};
        })};
      }},
    {id:'meal-rest', name:'{Meal} against the rest of the day', kind:'scatter', asks:{meal:0}, words:'calories other meals compare bigger',
      get({food,of,size}) {
        const points = withMeal(food,of.meal,60).map(one=>({x:one.kcal,y:others(food,of.meal,one.day)})).filter(p=>p.y!=null);
        if (points.length<8) return none(food,'Needs 8 days with other meals');
        const middle = median(points.map(p=>p.x)), [big,small] = [true,false].map(want=>points.filter(p=>p.x>middle===want));
        if (big.length<3) return none(food,'Sizes too alike to compare');
        return {value:signed(Math.round(mean(big.map(p=>p.y))-mean(small.map(p=>p.y)))), unit:'kcal', when:size[0]<4?'when bigger':of.meal==='Snacks'?'with bigger snacks':'with a bigger '+low(of.meal), points, x:of.meal+' kcal', y:'Other meals kcal'};
      }},
    {id:'meal-nextday', name:'Breakfast after a big dinner', kind:'table', words:'next day morning skipped calories',
      get({food}) {
        const days = food.finished(60), pairs = days.slice(0,-1).map((day,i)=>({kcal:energy(food,'Dinner',day),next:days[i+1]})).filter(one=>one.kcal!=null && food.itemsOn(one.next).length);
        const usual = Math.floor(mean(withMeal(food,'Dinner',60).map(one=>one.kcal))), [big,rest] = [true,false].map(want=>pairs.filter(one=>one.kcal>usual===want).map(one=>one.next));
        if (big.length<5 || rest.length<5) return none(food,'Needs more dinners to compare');
        const row = (name,list)=>{
          const known = list.map(day=>energy(food,'Breakfast',day)).filter(n=>n!=null), skipped = list.filter(day=>!food.mealItems('Breakfast',day).length).length;
          return [name,known.length<3?null:show(whole(mean(known)))+' kcal',skipped+' of '+list.length];
        };
        return {when:'60 days', head:['Dinner kcal','Breakfast','Skipped'], rows:[row('Over '+show(usual),big),row('Up to '+show(usual),rest)]};
      }}
  ]]
]];
