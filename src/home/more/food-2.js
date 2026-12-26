// What the foods bring toward the goals, how big their portions are, and which ones belong together.
import {add, count, date, dateOf, daysBetween, exact, macros, median, minerals, nutrients, percent, percents, shift, show, unitOf, vitamins, weekDates} from '../tools.js';

const idOf = item=>(item.name||'').trim().toLowerCase();
const named = item=>idOf(item)!=='' && idOf(item)!=='quick add';
// The different foods in these entries, under the name each had last, with the days they were eaten on.
const foodsIn = items=>{
  const by = new Map();
  for (const item of items) if (named(item)) {
    const id = idOf(item);
    if (!by.has(id)) by.set(id,{id,items:[],days:new Set()});
    const one = by.get(id);
    one.name = item.name.trim(); one.items.push(item); one.days.add(item.date);
  }
  return [...by.values()];
};
const oftenest = (foods,n)=>[...foods].sort((a,b)=>b.days.size-a.days.size || b.items.length-a.items.length).slice(0,n);
const known = (items,key)=>items.filter(item=>item[key]!=null).map(item=>item[key]);
const signed = (n,text)=>n>0?'+'+text:n<0?'−'+text:text;
const change = share=>{ const n = Math.round(Math.abs(share)*100); return share?signed(share,n?show(n)+'%':'<1%'):'0%'; };
// A part without anything would still be drawn as a bar. Two parts are the least a stack can have.
const filled = parts=>{ const some = parts.filter(p=>p.value>0); return some.length>1?some:parts; };
const groups = {vitamins, minerals:minerals.filter(m=>m.key!=='Sodium')};
const brief = key=>key.replace('Vitamin ','');
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const joined = (texts,size)=>{ const wide = texts.join(' / '); return size[0]<4 || wide.length>16?texts.join('/'):wide; };
// The name of the widget says what it counts, so the small tile leaves the room to the food.
const many = (n,word,size)=>size[0]<4?show(n):count(n,word);
const energy = grams=>grams.map((n,i)=>n*(macros[i]==='Fat'?9:4));
const shares = parts=>parts.map(n=>n/add(parts)*100);
const splitText = (parts,size)=>joined(percents(parts).map((p,i)=>i<2 || size[0]<4?p.replace('%',''):p),size);

export default ['Foods',[
  ['Toward your goals',[
    {id:'food-goodfor', name:'Main {kind} in today’s foods', kind:'list', asks:{group:0}, words:'good for rich source best micronutrients',
      get({food,of,size}) {
        const items = food.itemsOn(food.today), foods = foodsIn(items);
        if (!foods.length) return {none:items.length?'No named foods today':'Nothing logged today'};
        const rows = foods.map(({name,items})=>{
          let best = null;
          for (const {key} of groups[of.group]) { const share = add(known(items,key))/food.goal(key)*100; if (share>(best?.share || 0)) best = {key,share}; }
          return {name,best};
        }).sort((a,b)=>(b.best?.share ?? -1)-(a.best?.share ?? -1));
        if (!rows[0].best) return {none:'No '+of.group.slice(0,-1)+' amounts today'};
        // The long names of the minerals leave no room for the percentage in the small tile.
        const only = size[0]<4 && of.group==='minerals';
        const text = ({key,share})=>{ const n = share>=999.5?'>999%':percent(share), full = key+' '+n; return only?key:size[0]<4 || full.length>16?brief(key)+' '+n:full; };
        return {rows:rows.map(({name,best})=>[name,best?text(best):'—']), ...(only?{}:{when:'of the daily target'})};
      }},
    {id:'food-uncovered', name:'{Kind} your top foods cover', kind:'checks', asks:{group:0}, words:'missing gaps regular micronutrients target',
      get({food,of}) {
        const foods = oftenest(foodsIn(food.recent(30)),10);
        if (!foods.length) return food.log.length?{none:'No named foods in 30 days'}:null;
        const items = groups[of.group].map(({key})=>{
          const portions = foods.map(f=>median(known(f.items,key))).filter(n=>n!=null);
          return [brief(key),portions.length?exact(add(portions))>=exact(food.goal(key)):null];
        });
        if (items.every(([,on])=>on===null)) return {none:'Top foods have no '+of.group.slice(0,-1)+' amounts'};
        const kind = of.group==='vitamins'?'Vitamins':'Minerals';
        return {name:foods.length===1?kind+' your top food covers':kind+' your top '+foods.length+' foods cover', value:items.filter(([,on])=>on).length, unit:'of '+items.length, when:'a portion each, 30 days', items};
      }},
    {id:'food-fill', name:'Portions to reach {nutrient1} goal', kind:'list', asks:{key:['Protein',...nutrients.filter(key=>key!=='Protein' && key!=='Sodium')]}, words:'fill what to eat left need',
      get({food,of,size}) {
        const {key} = of;
        if (!food.log.length) return null;
        if (!(food.goal(key)>0)) return {none:'No goal set'};
        const left = food.left(key);
        if (left===null) return {none:'Amount eaten today is not known'};
        if (left<=0) return {none:'Goal reached today'};
        const foods = oftenest(foodsIn(food.recent(60)).map(f=>({...f,portion:median(known(f.items,key))})).filter(f=>f.portion>0),15);
        if (!foods.length) return {none:'No food with this in 60 days'};
        const rows = foods.map(f=>({name:f.name,need:exact(left/f.portion)})).filter(f=>f.need<=10).sort((a,b)=>a.need-b.need);
        return rows.length?{rows:rows.map(f=>[f.name,many(Math.ceil(f.need*2)/2,'portion',size)]), when:show(left)+' '+unitOf(key)+' left today'}:{none:'Over 10 portions of your top foods'};
      }},
    {id:'food-likegoal', name:'Foods nearest your goal split, 90 days', kind:'list', words:'closest macros macro protein carbs fat balance similar',
      get({food,size}) {
        const goal = shares(energy(macros.map(food.goal)));
        const rows = foodsIn(food.recent(90)).flatMap(({name,items})=>{
          const full = items.filter(item=>macros.every(key=>item[key]!=null));
          if (!full.length || add(full,item=>item.Calories)/full.length<50) return [];
          const parts = energy(macros.map(key=>add(full,item=>item[key])));
          return add(parts)>0?[{name,parts,off:add(shares(parts),(n,i)=>Math.abs(n-goal[i]))}]:[];
        }).sort((a,b)=>a.off-b.off);
        return rows.length?{rows:[[size[0]<4?'Goal':'Your goal',splitText(goal,size)],...rows.map(f=>[f.name,splitText(f.parts,size)])], when:size[0]<4?'protein/carbs/fat, %':'protein / carbs / fat'}:food.log.length?{none:'No food to compare in 90 days'}:null;
      }}
  ]],
  ['Portions and combinations',[
    {id:'food-onego', name:'Top {nutrient1} entry, {days}', kind:'text', asks:{key:0,days:[30,90,365]}, words:'most highest biggest one single record food',
      get({food,of}) {
        const {key,days} = of; let best = null;
        const items = food.recent(days);
        for (const item of items) if (item[key]!=null && (!best || item[key]>=best[key])) best = item;
        if (!best) return items.length?{none:'No amounts in '+days+' days'}:null;
        if (!best[key]) return {none:'None in '+days+' days'};
        const day = date(best.date,food.today), note = day+', '+(best.servings?count(best.servings,'serving'):best.meal.toLowerCase());
        // The strip has room for some forty letters beside each other.
        return {title:show(best[key])+' '+unitOf(key)+', '+((best.name||'').trim() || 'no name'), note:(key+note).length>25?day:note};
      }},
    {id:'food-portvary', name:'Smallest, usual and biggest portion', kind:'list', words:'servings range median lowest highest',
      get({food,size}) {
        const foods = foodsIn(food.recent(90)).map(f=>({name:f.name,all:known(f.items,'servings')})).filter(f=>f.all.length>2).sort((a,b)=>b.all.length-a.all.length);
        return foods.length?{rows:foods.map(({name,all})=>[name,joined([Math.min(...all),median(all),Math.max(...all)].map(show),size)]), when:'servings, 90 days'}:food.log.length?{none:'Too few servings in 90 days'}:null;
      }},
    {id:'food-portdrift', name:'Portions growing or shrinking, 30 days', kind:'list', words:'servings bigger smaller change trend size',
      get({food}) {
        if (!food.log.length) return null;
        const from = shift(food.today,-29), foods = foodsIn(food.recent(120)).flatMap(({name,items})=>{
          const now = known(items.filter(item=>item.date>=from),'servings'), was = known(items.filter(item=>item.date<from),'servings');
          return now.length>2 && was.length>2?[{name,by:exact(add(now)/now.length/(add(was)/was.length)-1)}]:[];
        });
        if (!foods.length) return {none:'Too few servings to compare'};
        const rows = foods.filter(f=>Math.abs(f.by)>=.05).sort((a,b)=>Math.abs(b.by)-Math.abs(a.by));
        return rows.length?{rows:rows.map(f=>[f.name,change(f.by)]), when:'vs the 90 before'}:{none:'No portion changed 5% or more'};
      }},
    {id:'food-wkndsize', name:'Portion calories, weekend vs weekdays', kind:'list', words:'saturday sunday size bigger smaller kcal',
      get({food}) {
        if (!food.log.length) return null;
        const off = new Set(food.recent(90).map(item=>item.date).filter(day=>[0,6].includes(dateOf(day).getDay())));
        const rows = foodsIn(food.recent(90)).flatMap(({name,items})=>{
          const end = known(items.filter(item=>off.has(item.date)),'Calories'), rest = known(items.filter(item=>!off.has(item.date)),'Calories');
          return end.length>2 && rest.length>2 && add(rest)>0?[{name,by:exact(add(end)/end.length/(add(rest)/rest.length)-1)}]:[];
        }).sort((a,b)=>Math.abs(b.by)-Math.abs(a.by));
        return rows.length?{rows:rows.map(f=>[f.name,change(f.by)]), when:'Sat/Sun, 90 days'}:{none:'Too few weekend foods to compare'};
      }},
    {id:'food-servings', name:'Servings per entry, {days}', kind:'stack', asks:{days:[30,7,90]}, words:'under exactly over one serving portion size share',
      get({food,of,size}) {
        const items = food.recent(of.days), all = known(items,'servings'), without = items.length-all.length, one = all.filter(n=>n===1).length, less = all.filter(n=>n<1).length;
        if (!all.length) return items.length?{none:'No servings in '+of.days+' days'}:null;
        return {parts:filled([{key:'Less than 1',value:less},{key:'Exactly 1',value:one},{key:'More than 1',value:all.length-less-one}]), note:without?show(without)+(size[1]===1?' unknown':' without servings'):all.length===1?'1 entry':show(all.length)+' entries'};
      }}
  ]],
  ['Habits',[
    {id:'food-shop', name:'Servings for a usual week', kind:'list', words:'shopping groceries buy amount average weekly',
      get({food,size}) {
        const [first] = food.days();
        if (!first) return null;
        const start = weekDates(food.today,food.weekStart)[0], from = shift(start,-28);
        if (first>from) return {none:'Needs 4 full weeks of food'};
        const weekOf = day=>Math.floor(daysBetween(from,day)/7);
        const rows = foodsIn(food.recent(35).filter(item=>item.date>=from && item.date<start)).filter(f=>new Set([...f.days].map(weekOf)).size>2)
          .map(f=>({name:f.name,n:add(f.items,item=>item.servings ?? 1)/4})).sort((a,b)=>b.n-a.n);
        return rows.length?{rows:rows.map(({name,n})=>[name,many(n>=1?+n.toFixed(1):n,'serving',size)]), when:'average of 4 weeks'}:{none:'No food in 3 of the last 4 weeks'};
      }},
    {id:'food-withday', name:'Daily {nutrient} with vs without a food', kind:'list', asks:{key:0}, words:'days difference effect more less average',
      get({food,of}) {
        const {key} = of, days = food.finished(90).filter(day=>food.amount(key,day)!=null), all = add(days,day=>food.amount(key,day));
        if (!food.log.length) return null;
        const rows = oftenest(foodsIn(food.finished(90).flatMap(food.itemsOn)),10).flatMap(f=>{
          const on = days.filter(day=>f.days.has(day)), rest = days.length-on.length, sum = add(on,day=>food.amount(key,day));
          return on.length>4 && rest>4?[{name:f.name,by:exact(sum/on.length-(all-sum)/rest)}]:[];
        }).sort((a,b)=>Math.abs(b.by)-Math.abs(a.by));
        return rows.length?{rows:rows.map(f=>[f.name,signed(f.by,show(Math.abs(f.by))+' '+unitOf(key))]), when:'average, 90 days'}:{none:'Too few days to compare'};
      }},
    {id:'food-addup', name:'Small foods that add up, {days}', kind:'rows', asks:{days:[30,90]}, words:'little extras snacks calories total kcal',
      get({food,of}) {
        const foods = foodsIn(food.recent(of.days)).map(f=>({name:f.name,all:known(f.items,'Calories')})).filter(({all})=>all.length>2 && median(all)>0 && median(all)<100)
          .map(f=>({...f,value:add(f.all)})).sort((a,b)=>b.value-a.value).slice(0,6), used = new Set();
        const only = name=>{ let text = cut(name,18); for (let n=2;used.has(text);n++) text = cut(name,16)+' '+n; used.add(text); return text; };
        return foods.length?{rows:foods.map(({name,all,value})=>({name:only(name),value,text:show(value)+' kcal, '+all.length+'×'})), note:'usually under 100 kcal'}:food.log.length?{none:'No small foods logged often yet'}:null;
      }},
    {id:'food-mixes', name:'Foods eaten with the most others', kind:'list', words:'go combinations together meals versatile pairs mix',
      get({food,size}) {
        if (!food.log.length) return null;
        const meals = new Map(), foods = foodsIn(food.recent(90)), withs = new Map(foods.map(f=>[f.id,{name:f.name,meals:0,others:new Set()}]));
        for (const f of foods) for (const item of f.items) { const id = item.date+item.meal; if (!meals.has(id)) meals.set(id,new Set()); meals.get(id).add(f.id); }
        for (const ids of meals.values()) for (const id of ids) { const one = withs.get(id); one.meals++; for (const other of ids) if (other!==id) one.others.add(other); }
        const often = [...withs.values()].filter(f=>f.meals>4), rows = often.filter(f=>f.others.size).sort((a,b)=>b.others.size-a.others.size || a.meals-b.meals);
        return rows.length?{rows:rows.map(f=>[f.name,(size[0]<4?'':'with ')+count(f.others.size,'other')]), when:'90 days'}:{none:often.length?'No foods eaten together':'Log a few more meals first'};
      }},
    {id:'food-replaced', name:'Old regulars and what you eat more now', kind:'table', words:'replaced stopped instead new swapped switched meal',
      get({food}) {
        const [first] = food.days();
        if (!first) return null;
        if (first>shift(food.today,-119)) return {none:'Needs 120 days of food'};
        const from = shift(food.today,-29), was = new Map(), now = new Map(), lately = food.recent(30), before = food.recent(120).filter(item=>item.date<from);
        if (new Set(lately.map(item=>item.date)).size<10) return {none:'Too few days in the last 30'};
        // meal → food → the days it was in that meal
        const fill = (by,items)=>{ for (const item of items) if (named(item)) { if (!by.has(item.meal)) by.set(item.meal,new Map()); const foods = by.get(item.meal), id = idOf(item); if (!foods.has(id)) foods.set(id,new Set()); foods.get(id).add(item.date); } };
        fill(was,before); fill(now,lately);
        const names = new Map(foodsIn(lately).map(f=>[f.id,f.name])), regulars = oftenest(foodsIn(before),60).filter(f=>f.days.size>7);
        if (!regulars.length) return {none:'No regulars in the months before'};
        const gone = regulars.filter(f=>!names.has(f.id));
        if (!gone.length) return {none:'All your regulars are still here'};
        return {head:['Old regular','More in its meal'], when:'last 30 days', rows:gone.map(f=>{
          const times = new Map(); for (const item of f.items) times.set(item.meal,(times.get(item.meal)||0)+1);
          const [meal] = [...times].sort((a,b)=>b[1]-a[1])[0]; let best = null;
          for (const [id,days] of now.get(meal) || []) { const rise = days.size-(was.get(meal).get(id)?.size||0)/3; if (rise>=3 && (!best || rise>best.rise)) best = {id,rise}; }
          return [cut(f.name,16),best?cut(names.get(best.id),16):null];
        })};
      }}
  ]],
  ['What you enter',[
    {id:'food-samename', name:'Same name, different calories, 180 days', kind:'list', words:'duplicate other wrong check kcal serving entries differ',
      get({food,size}) {
        if (!food.log.length) return null;
        const foods = foodsIn(food.recent(180)).map(f=>({name:f.name,all:f.items.filter(item=>item.servings>0 && item.Calories!=null).map(item=>item.Calories/item.servings)})).filter(f=>f.all.length>1)
          .map(({name,all})=>({name,low:Math.min(...all),high:Math.max(...all)}));
        if (!foods.length) return {none:'No servings to compare yet'};
        const rows = foods.filter(f=>exact(f.high)>exact(f.low*1.1)).sort((a,b)=>(b.high-b.low)-(a.high-a.low));
        return rows.length?{rows:rows.map(f=>[f.name,show(f.low)+(size[0]<4?'–':' to ')+show(f.high)]), when:'kcal a serving'}:{none:'No food differs by more than 10%'};
      }}
  ]]
]];
