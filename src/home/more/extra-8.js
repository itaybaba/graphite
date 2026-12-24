// The macros of portions, servings and whole meals, next to each other and next to your goals.
import {add, date, exact, groupBy, macros, median, micros, percent, show, sum} from '../tools.js';
import {ems} from '../words.js';

const PER = [4,4,9];
const targets = micros.filter(m=>m.key!=='Sodium');
const energyOf = grams=>grams.map((n,i)=>n*PER[i]);
const whole = item=>macros.every(key=>item[key]!=null);
const idOf = item=>(item.name||'').trim().toLowerCase();
const named = item=>!['','quick add'].includes(idOf(item));
// The different foods in these entries, under the name each had last.
const foodsIn = items=>[...groupBy(items.filter(named),idOf)].map(([id,items])=>({id, name:items.at(-1).name.trim(), items, days:new Set(items.map(item=>item.date)).size}));
const middle = (items,key)=>median(items.filter(item=>item[key]!=null).map(item=>item[key]));
const mean = (list,least=1)=>list.length<least?null:add(list)/list.length;
// Three amounts share one column, so they are whole grams from 10 on.
const gram = n=>n==null?'—':show(n>=9.95?Math.round(n):n>=.05?+n.toFixed(1):n);
// More than seven digits leave no room for the spaces on the narrowest phone.
const trio = grams=>{ if (grams.every(n=>n==null)) return null; const texts = grams.map(gram); return texts.join(texts.join('').replace(/\D/g,'').length>7?'/':' / '); };
const kcal = n=>n==null?null:n>=.5?Math.round(n):n;
const PCF = 'P / C / F, g';
// Cuts names to a third of the table on the narrowest phone. Two that would read the same keep their ends.
const cutter = ()=>{
  const used = new Set(), fits = text=>ems(text)<=6.7, end = text=>text.replace(/[\s,]+$/,'');
  return name=>{
    let text = name, n = name.length;
    while (!fits(text)) text = end(name.slice(0,--n))+'…';
    if (used.has(text)) { n = 5; do text = end(name.slice(0,n))+'…'+name.slice(-4).trim(); while (!fits(text) && --n); }
    used.add(text);
    return text;
  };
};
const many = {Breakfast:'breakfasts', Lunch:'lunches', Dinner:'dinners', Snacks:'snacks'};
const signed = n=>{ const r = Math.round(n); return (r>0?'+':r<0?'−':'')+show(Math.abs(r)); };
// Each time the meal was logged in these days.
const mealsOf = (food,meal,days)=>days.map(day=>({day,items:food.mealItems(meal,day)})).filter(one=>one.items.length);

export default ['Macros',[
  ['Foods',[
    {id:'mix-topmacros', name:'Macros in your most eaten foods', kind:'table', words:'protein carbs fat calories usual portion regular often compare',
      get({food}) {
        if (!food.days().length) return null;
        const items = food.recent(60), foods = foodsIn(items).filter(f=>f.days>2).sort((a,b)=>b.days-a.days || b.items.length-a.items.length).slice(0,8), short = cutter();
        if (!foods.length) return {none:items.length?'No regular foods yet':'Nothing logged in 60 days'};
        if (!foods.some(f=>f.items.some(item=>macros.some(key=>item[key]!=null)))) return {none:'No macros in your regular foods'};
        return {head:['Usual portion','kcal',PCF], when:'60 days', rows:foods.map(f=>[short(f.name),kcal(middle(f.items,'Calories')),trio(macros.map(key=>middle(f.items,key)))])};
      }},
    {id:'mix-seconds', name:'One more serving of today’s foods', kind:'table', words:'seconds again protein carbs fat calories left add extra',
      get({food,size}) {
        const items = food.itemsOn(food.today), foods = new Map(), short = cutter(), lines = size[1]>2?8:4;
        if (!items.length) return food.log.length?{none:'Nothing logged today'}:null;
        for (const item of [...items].reverse()) if (named(item) && !foods.has(idOf(item))) foods.set(idOf(item),item);
        if (!foods.size) return {none:'No named foods today'};
        const one = (item,key)=>item.perServing?.[key] ?? (item[key]==null?null:item[key]/(item.servings || 1)), left = Math.round(food.left('Calories'));
        return {head:[foods.size>lines?'Latest '+lines+' of '+foods.size:'One serving','kcal',PCF], when:show(Math.abs(left))+(left<0?' kcal over goal':' kcal left'), rows:[...foods.values()].map(item=>[short(item.name.trim()),kcal(one(item,'Calories')),trio(macros.map(key=>one(item,key)))])};
      }}
  ]],
  ['Split of the calories',[
    {id:'mix-plate', name:'{Meal}: missing for goal split', kind:'facts', asks:{meal:0}, words:'protein carbs fat macro balance lacks add grams today',
      get({food,of:{meal},size}) {
        const items = food.mealItems(meal), full = items.filter(whole), out = items.length-full.length;
        if (!items.length) return food.log.length?{none:'No '+meal.toLowerCase()+' logged today'}:null;
        const eaten = energyOf(macros.map(key=>add(full,item=>item[key]))), all = add(eaten), goal = energyOf(macros.map(key=>food.goal(key))), aim = goal.map(n=>n/add(goal));
        if (!all) return {none:out?'Macros of this meal not known':'No macros in this meal'};
        if (aim.every((n,i)=>exact(Math.abs(eaten[i]/all-n)*100)<=3)) return {none:out?'Matches goal split, '+show(out)+' left out':'Matches your goal split'};
        // As big as the meal has to get for its largest macro to be only its share.
        const total = Math.max(...eaten.map((n,i)=>n/aim[i])), more = aim.map((n,i)=>exact((n*total-eaten[i])/PER[i]));
        const text = n=>n>0 && n<.5?'<1':Math.round(n), extra = Math.round(total-all);
        return {cells:[...macros.map((key,i)=>[text(more[i]),'g',key]),[extra,size[1]>1 && extra>999?undefined:'kcal','Calories']], ...(out?{note:show(out)+' left out'}:{})};
      }},
    {id:'mix-goalshift', name:'Macro goals at other calorie levels', kind:'table', words:'protein carbs fat grams more less 250 500 kcal cut bulk what if',
      get({food,size}) {
        const now = food.goal('Calories'), goals = macros.map(key=>food.goal(key)), energy = energyOf(goals), all = add(energy);
        const every = [-500,-250,0,250,500].map(n=>now+n).filter(n=>n===now || n>=1000), levels = size[1]>2 || every.length<5?every:[now-500,now,now+500];
        const at = level=>energy.map((n,i)=>Math.round(n/all*level/PER[i])), same = at(now).every((n,i)=>n===Math.round(goals[i]));
        return {head:['kcal',...macros], rows:levels.map(level=>[show(level)+(level===now?' •':''),...at(level).map(n=>show(n)+' g')]),
          // Macro goals that add up to other calories than the calorie goal are not the grams in the marked row.
          ...(same?{when:'• now, same split'}:{name:'Your macro split at other calorie levels', when:'• calorie goal'})};
      }}
  ]],
  ['Meals',[
    {id:'mix-othermeal', name:'Other {meal}, similar macros', kind:'list', asks:{meal:0}, words:'protein carbs fat alternative swap instead same ideas change',
      get({food,of:{meal},size}) {
        if (!food.days().length) return null;
        const past = mealsOf(food,meal,food.finished(180)), [first] = food.finished(30), recent = past.filter(one=>one.day>=first), known = recent.filter(one=>one.items.every(whole));
        if (recent.length<7) return {none:'Under 7 past '+many[meal]+' in 30 days'};
        if (known.length<7) return {none:'Under 7 '+many[meal]+' with macros'};
        const gramsOf = items=>macros.map(key=>add(items,item=>item[key])), usual = energyOf(macros.map((_,i)=>median(known.map(one=>gramsOf(one.items)[i])))), calories = median(known.map(one=>sum(one.items,'Calories')));
        const [top] = foodsIn(recent.flatMap(one=>one.items)).sort((a,b)=>b.days-a.days || b.items.length-a.items.length);
        if (!top) return {none:'No named foods in 30 days'};
        const sets = new Map();
        for (const {day,items} of past) {
          // A Quick add has no food to name.
          if (!items.every(item=>whole(item) && named(item))) continue;
          const foods = foodsIn(items).sort((a,b)=>add(b.items,item=>item.Calories)-add(a.items,item=>item.Calories)), id = foods.map(f=>f.id).sort().join('\n');
          if (foods.some(f=>f.id===top.id)) continue;
          const off = add(energyOf(gramsOf(items)),(n,i)=>Math.abs(n-usual[i]));
          if (exact(off)<=exact(add(usual)*.25) && !(sets.get(id)?.off<off)) sets.set(id,{off, day, foods, more:sum(items,'Calories')-calories});
        }
        const rows = [...sets.values()].sort((a,b)=>a.off-b.off).slice(0,4);
        return rows.length?{rows:rows.map(one=>[(size[0]>2?date(one.day,food.today)+': ':'')+one.foods.map(f=>f.name).join(', '),signed(one.more)]), when:'kcal vs usual'}:{none:'No other one comes close'};
      }},
    {id:'mix-twomeals', name:'{Meal}: your two main foods compared', kind:'table', asks:{meal:0}, words:'protein carbs fat calories vitamins minerals versus which better difference',
      get({food,of:{meal},size}) {
        if (!food.days().length) return null;
        const by = new Map();
        for (const {items} of mealsOf(food,meal,food.finished(90))) {
          // Without a name for the largest part, the main food of that meal is not known.
          const parts = [...groupBy(items,item=>named(item)?idOf(item):'')].map(([id,items])=>({id,items,kcal:add(items,item=>item.Calories)})).sort((a,b)=>b.kcal-a.kcal), [main] = parts;
          if (!main.id || !main.kcal) continue;
          if (!by.has(main.id)) by.set(main.id,{meals:[]});
          const one = by.get(main.id);
          one.name = main.items.at(-1).name.trim(); one.meals.push(items);
        }
        const two = [...by.values()].sort((a,b)=>b.meals.length-a.meals.length).slice(0,2);
        if (two.length<2 || two[1].meals.length<3) return {none:'No two regular ones in 90 days'};
        const short = cutter(), average = key=>two.map(({meals})=>mean(meals.filter(items=>items.every(item=>item[key]!=null)).map(items=>sum(items,key)),3));
        // Only what is known for both, so that neither looks better for being filled in more.
        const covers = targets.map(({key})=>two.map(({meals})=>mean(meals.map(items=>sum(items,key)).filter(n=>n!=null).map(n=>Math.min(1,n/food.goal(key))),3))).filter(pair=>!pair.includes(null));
        const grams = macros.map(average), times = ['Times',...two.map(one=>one.meals.length)], calories = ['Calories',...average('Calories').map(kcal)];
        const cover = [covers.length && covers.length<targets.length?covers.length+' micros':'Micro targets',...two.map((_,i)=>covers.length?percent(mean(covers.map(pair=>pair[i]))*100):null)];
        const amounts = size[1]>2?macros.map((key,i)=>[key,...grams[i].map(n=>n==null?null:gram(n)+' g')]):[[PCF,...two.map((_,i)=>trio(grams.map(pair=>pair[i])))]];
        return {head:[meal+' with',...two.map(one=>short(one.name))], rows:[times,calories,...amounts,cover], when:'average, 90 days'};
      }}
  ]]
]];
