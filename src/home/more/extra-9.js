// The dishes behind your meals: which come back, what they add up to, and how a meal differs from the usual one.
import {add, daysBetween, macros, mean, meals, shift, show} from '../tools.js';
import {ems} from '../words.js';

const FOUR = ['Calories',...macros];
const low = meal=>meal.toLowerCase();
const idOf = item=>(item.name || '').trim().toLowerCase();
// A Quick add says how much was eaten, but not what.
const named = item=>!!idOf(item) && idOf(item)!=='quick add';
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,.–-]+$/,'')+'…':text;
// Up to a width in letter sizes, for the cells of a table.
const fit = (text,wide)=>{ let n = text.length; while (n>1 && ems(cut(text,n))>wide) n--; return cut(text,n); };
const nothing = (food,none)=>food.days().length?{none}:null;
const signed = n=>(n>0?'+':n<0?'−':'')+show(Math.abs(n));
// The foods of one meal, each once, with the calories of all its entries. Nothing without calories is in them.
const foodsIn = items=>{
  const by = new Map();
  for (const item of items) {
    const id = named(item)?idOf(item):'quick add', one = by.get(id) || {id, named:named(item), kcal:0};
    one.name = one.named?item.name.trim():'Quick add';
    one.kcal += item.Calories;
    by.set(id,one);
  }
  return [...by.values()];
};
const known = items=>items.every(item=>item.Calories!=null);
// Every day from one to another with this meal, in order.
const mealDays = (food,meal,from='',to=food.today)=>food.days().filter(day=>day>=from && day<=to)
  .map(day=>({day,items:food.mealItems(meal,day)})).filter(one=>one.items.length);
// The food with the most calories in a meal. Not known when that is a Quick add.
const mainOf = items=>{
  if (!known(items)) return null;
  const best = foodsIn(items).reduce((a,b)=>b.kcal>a.kcal?b:a);
  return best.named && best.kcal>0?best:null;
};
// Whole numbers that still add up to the whole sum.
const wholes = list=>{
  const parts = list.map((n,i)=>({i,n:Math.floor(n),rest:n-Math.floor(n)})), out = parts.map(p=>p.n);
  let over = Math.round(add(list))-add(out);
  for (const p of [...parts].sort((a,b)=>b.rest-a.rest)) if (over-->0) out[p.i]++;
  return out;
};
const plants = 'apple|apricot|artichoke|arugula|asparagus|aubergine|avocado|banana|beet|beetroot|blackberry|blueberry|bok choy|broccoli|brussels sprout|cabbage|carrot|cauliflower|celery|chard|cherry|clementine|courgette|cranberry|cucumber|date|eggplant|fennel|fig|grape|grapefruit|green bean|kale|kiwi|leek|lettuce|mandarin|mango|melon|mushroom|nectarine|okra|onion|orange|papaya|parsnip|peach|pear|pea|bell pepper|persimmon|pineapple|plum|pomegranate|pumpkin|radish|raspberry|rocket|spinach|squash|strawberry|sweetcorn|tangerine|tomato|turnip|watermelon|zucchini|berry|fruit|salad|vegetable|veggie|veg';
const forms = plants.split('|').flatMap(word=>[word,word+'s',word+'es',...(word.endsWith('y')?[word.slice(0,-1)+'ies']:[])]);
// Apple pie and orange soda have the word, but are something else.
const plant = new RegExp('\\b(?:'+[...forms,'peppers'].join('|')+')\\b(?![ -](?:pie|cake|bread|muffin|jam|jelly|candy|gum|soda|juice|drink|syrup|sauce|ketchup|dressing|oil|powder|flavou?r|flavou?red|chips|crisps|rings|tart|strudel|seed|spice|butter|bar|tea|shake|sorbet|marmalade|lemonade|cola|coke|snack|crumble|cider|punch|loops|cereal|yogh?urt|ice cream|milkshake|protein)s?\\b)','i');
const readable = item=>named(item) && /[a-z]/i.test(item.name);

export default ['Meals',[
  ['Foods in your meals',[
    {id:'eat-dishes', name:'{Meal}: main foods, longest ago first', kind:'list', asks:{meal:0}, words:'dishes ideas forgotten not eaten lately last time how often',
      get({food,of,size}) {
        const by = new Map();
        for (const {day,items} of mealDays(food,of.meal,shift(food.today,-179))) {
          const main = mainOf(items);
          if (main) by.set(main.id,{name:main.name, last:day, n:(by.get(main.id)?.n || 0)+1});
        }
        const rows = [...by.values()].filter(one=>one.n>2).sort((a,b)=>a.last<b.last?-1:a.last>b.last?1:b.n-a.n);
        if (rows.length<3) return nothing(food,'Not enough different dishes yet');
        // In a square the names need the room.
        return {when:'180 days', total:rows.length, rows:rows.slice(0,60).map(({name,last,n})=>{ const back = daysBetween(last,food.today); return [name,(back?back+' d ago':'Today')+(size[0]>2?', '+n+'×':'')]; })};
      }},
    {id:'eat-snackafter', name:'Snack calories by main {meal} food', kind:'rows', asks:{meal:meals.slice(0,3)}, words:'kcal later dish filling hungry average 90 days',
      get({food,of}) {
        const by = new Map(), all = [];
        for (const {day,items} of mealDays(food,of.meal,shift(food.today,-90),shift(food.today,-1))) {
          const snacks = food.mealItems('Snacks',day), main = mainOf(items);
          if (!known(snacks)) continue;
          const kcal = add(snacks,item=>item.Calories);
          all.push(kcal);
          if (main) by.set(main.id,{name:main.name, list:[...(by.get(main.id)?.list || []),kcal]});
        }
        const top = [...by.values()].filter(one=>one.list.length>3).sort((a,b)=>b.list.length-a.list.length).slice(0,6)
          .map(one=>({...one,value:mean(one.list)})).sort((a,b)=>a.value-b.value);
        if (top.length<2) return nothing(food,'Not enough repeated meals yet');
        if (!add(all)) return {none:'No snack calories in 90 days'};
        const used = new Set(), short = name=>{ let text = cut(name,18); for (let i=2;used.has(text);i++) text = cut(name,16)+' '+i; used.add(text); return text; };
        const row = (name,list,now)=>({name, value:mean(list), text:show(Math.round(mean(list)))+' kcal, '+list.length+'×', now});
        return {note:'average, 90 days', rows:[...top.map(one=>row(short(one.name),one.list,true)),row('All '+low(of.meal)+' days',all,false)]};
      }}
  ]],
  ['One meal',[
    {id:'eat-whylast', name:'What made {meal} bigger or smaller', kind:'list', asks:{meal:0}, words:'why last calories kcal difference average more less food reason 60 days',
      get({food,of,size}) {
        const last = mealDays(food,of.meal).at(-1);
        if (!last || !known(last.items)) return nothing(food,'Not enough meals yet');
        const before = mealDays(food,of.meal,shift(last.day,-60),shift(last.day,-1)).filter(one=>known(one.items)), n = before.length;
        if (n<5) return {none:'Not enough meals yet'};
        const by = new Map();
        for (const {items} of before) for (const {id,name,kcal} of foodsIn(items)) by.set(id,{name, more:(by.get(id)?.more || 0)-kcal/n});
        for (const {id,name,kcal} of foodsIn(last.items)) by.set(id,{name, more:(by.get(id)?.more || 0)+kcal});
        const foods = [...by.values()], parts = wholes(foods.map(one=>one.more)), all = add(parts), back = daysBetween(last.day,food.today);
        const rows = foods.map(({name},i)=>[name,parts[i]]).filter(([,more])=>more).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
        if (!rows.length) return {none:'Same as the average '+low(of.meal)};
        return {...(all?{name:'Why last '+low(of.meal)+(of.meal==='Snacks'?' were ':' was ')+(all>0?'above':'below')+' average'}:{}), when:(back?back+' d ago':size[0]>2?'today so far':'so far')+', '+signed(all)+' kcal',
          total:rows.length, rows:rows.slice(0,60).map(([name,more])=>[name,signed(more)])};
      }}
  ]],
  ['Size and share',[
    {id:'eat-vegmeal', name:'Meals with fruit or vegetables, {days}', kind:'lanes', asks:{days:[30,90]}, words:'veg veggies salad greens healthy breakfast lunch dinner snacks',
      get({food,of}) {
        const from = shift(food.today,-of.days), to = shift(food.today,-1);
        let logged = 0;
        const rows = meals.map(name=>{
          const all = mealDays(food,name,from,to), days = all.filter(one=>one.items.some(readable)), n = days.filter(one=>one.items.some(item=>readable(item) && plant.test(item.name))).length;
          logged = Math.max(logged,all.length);
          return days.length<3?{name,value:null,text:'—'}:{name, value:n/days.length*100, text:n+' of '+days.length};
        });
        if (rows.every(row=>row.value==null)) return nothing(food,logged<3?'Not enough meals yet':'Needs foods with English names');
        return {full:100, rows, note:'by food name'};
      }},
    {id:'eat-favday', name:'Your most usual meals added up, 60 days', kind:'table', words:'typical day sum total calories protein carbs fat goals favorite repeat four',
      get({food,size}) {
        const usual = meals.map(meal=>{
          const by = new Map();
          for (const {day,items} of mealDays(food,meal,shift(food.today,-60),shift(food.today,-1))) {
            if (!items.every(named)) continue;
            const id = [...new Set(items.map(idOf))].sort().join('\n');
            by.set(id,{day, first:items[0].name.trim(), times:[...(by.get(id)?.times || []),items]});
          }
          const best = [...by.values()].reduce((a,b)=>!a || b.times.length>a.times.length || (b.times.length===a.times.length && b.day>a.day)?b:a,null);
          if (!best || best.times.length<2) return {meal};
          // A food without an amount leaves the amount of the whole meal open.
          const amounts = FOUR.map(key=>{ const value = mean(best.times.filter(items=>items.every(item=>item[key]!=null)).map(items=>add(items,item=>item[key]))); return value==null?null:Math.round(value); });
          return {meal,first:best.first,amounts};
        });
        const have = usual.filter(one=>one.amounts), text = n=>n==null?'—':show(n);
        const write = ([kcal,...grams])=>[text(kcal),grams.every(n=>n==null)?null:grams.map(n=>text(n).replace(',','')).join('/')];
        if (have.length<2) return nothing(food,'Not enough repeated meals yet');
        const all = FOUR.map((_,i)=>have.some(one=>one.amounts[i]==null)?null:add(have,one=>one.amounts[i])), goals = FOUR.map(food.goal);
        const rows = usual.map(one=>one.amounts?[fit(one.first,6.4),...write(one.amounts)]:[one.meal,null,null]), tall = size[1]>2;
        return {head:['First food','kcal','Prot/carbs/fat'],
          when:tall || all[0]==null?'kcal and grams':show(all[0])+' of '+show(goals[0])+' kcal',
          rows:tall?[...rows,['Sum',...write(all)],['Goal',...write(goals)]]:rows};
      }}
  ]]
]];
