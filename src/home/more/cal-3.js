// This week's calories up close: what the days left can hold, what each day was made of, and how big the portions were.
import {add, clamp, dayName, exact, groupBy, letter, mean, meals, percent, percents, range, shift, show, weekDates, weekday} from '../tools.js';

const setGoal = {none:'Set a calorie goal first'}, noFood = {none:'No calories logged this week'}, noFinished = {none:'No past day this week has calories'};
const kcal = (food,day)=>food.amount('Calories',day);
const week = food=>weekDates(food.today,food.weekStart);
const soFar = food=>week(food).filter(day=>day<=food.today);
const finished = food=>week(food).filter(day=>day<food.today && kcal(food,day)!=null);
const eaten = items=>items.filter(item=>item.Calories>0);
const total = items=>exact(add(items,item=>item.Calories));
const signed = n=>(n>0?'+':'')+show(n);
// In a narrow list the unit goes under it, so more of the food names can be read.
const listed = size=>size[0]>2?'this week':'kcal this week';
const withShare = (n,share,size)=>show(n)+' kcal'+(size[0]>2?', '+share:'');

const plain = item=>item.name?.trim() || 'No name';
const idOf = item=>plain(item).toLowerCase();
const named = item=>!!item.name?.trim() && idOf(item)!=='quick add';
// The same food is one line. Quick adds stay apart: they are not one food.
const foodsIn = items=>[...groupBy(eaten(items).map((item,i)=>({item,id:named(item)?idOf(item):i})),one=>one.id).values()]
  .map(list=>({id:list[0].id,name:plain(list.at(-1).item),value:total(list.map(one=>one.item))})).sort((a,b)=>b.value-a.value);

// What a day that is not over usually has: the last eight logged ones of its weekday, and never less than is logged for it already.
function expected(food,day) {
  const known = [];
  for (let n=1;n<=26 && known.length<8;n++) { const value = kcal(food,shift(day,-7*n)); if (value!=null) known.push(value); }
  const usual = known.length<3?null:mean(known);
  return {usual, value:Math.max(usual ?? food.goal('Calories'),kcal(food,day) || 0)};
}
// The whole week. A day that passed without food is unknown and counts as the goal.
function forecast(food) {
  const goal = food.goal('Calories'), days = week(food).map(day=>day<food.today?{day,value:kcal(food,day) ?? goal,known:kcal(food,day)!=null}:{day,left:true,...expected(food,day)});
  return {days, room:7*goal-add(days,one=>one.value)};
}
// The smallest and biggest entry, the sum and the number of entries of each food on these days.
function portions(food,days) {
  const by = new Map();
  for (const day of days) for (const item of eaten(food.itemsOn(day))) { if (!named(item)) continue;
    const id = idOf(item), n = item.Calories, was = by.get(id);
    by.set(id,was?{low:Math.min(was.low,n),high:Math.max(was.high,n),sum:was.sum+n,n:was.n+1}:{low:n,high:n,sum:n,n:1}); }
  return by;
}

export default ['Calories',[
  ['This week',[
    {id:'cal-bigday', name:'Largest day that keeps the week on goal', kind:'rows', words:'room big budget remaining allowed party weekend',
      get({food}) {
        if (!food.goal('Calories')) return setGoal;
        if (!food.days().length) return null;
        const {days,room} = forecast(food), left = days.filter(one=>one.left);
        const guessed = days.some(one=>one.left?left.length>1 && one.usual==null:!one.known);
        if (left.every(one=>exact(room+one.value)<=0)) return {none:'No single day can bring it to goal'};
        return {note:left.length>1?guessed?'others usual or at goal':'if the others are as usual':guessed?'empty days at goal':undefined,
          rows:left.map(one=>{ const value = Math.max(0,exact(room+one.value)); return {name:one.day===food.today?'Today':dayName(one.day,{weekday:'long'}),value,text:show(value)+' kcal'}; })};
      }},
    {id:'cal-habit', name:'Foods closest to this week’s excess', kind:'list', words:'gap habit over budget overshoot projected likely near',
      get({food,size}) {
        const goal = food.goal('Calories');
        if (!goal) return setGoal;
        if (!food.days().length) return null;
        const start = week(food)[0], before = range(shift(start,-1),28);
        if ([0,7,14,21].some(n=>!before.slice(n,n+7).some(day=>kcal(food,day)!=null))) return {none:'Needs food in each of 4 weeks'};
        const excess = exact(-forecast(food).room);
        if (excess<.5) return {none:'This week is heading within goal'};
        const foods = foodsIn(before.flatMap(food.itemsOn)).filter(one=>typeof one.id==='string').map(one=>({...one,value:one.value/4,off:Math.abs(one.value/4-excess)})).sort((a,b)=>a.off-b.off);
        if (!foods.length) return {none:'No food with a name in 4 weeks'};
        return {when:'likely +'+show(excess)+' kcal', rows:foods.slice(0,size[1]>2?8:4).map(one=>[one.name,show(one.value)+(size[0]>2?' a week':'/wk')])};
      }},
    {id:'cal-ahead', name:'Calories logged ahead', kind:'table', words:'planned future tomorrow next days',
      get({food,size}) {
        if (!food.log.length) return null;
        const goal = food.goal('Calories'), days = range(shift(food.today,7),7).filter(day=>kcal(food,day)!=null), shown = size[1]>2?days:days.slice(0,4);
        if (!days.length) return {none:'No calories logged ahead'};
        return {head:['Day','Logged','Left'], when:shown.length<days.length?'kcal, 4 of '+days.length+' days':'kcal, next 7 days', rows:shown.map(day=>{
          const value = kcal(food,day), left = goal?exact(goal-value):null;
          return [dayName(day,{weekday:'short',month:'short',day:'numeric'}),value,left==null?null:left<0?show(-left)+' over':left];
        })};
      }}
  ]],
  ['Day by day',[
    {id:'cal-miss', name:'Average miss of the goal this week', kind:'num', words:'off target distance over under closest day',
      get({food}) {
        const goal = food.goal('Calories');
        if (!goal) return setGoal;
        const days = finished(food).map(day=>({day,off:exact(Math.abs(kcal(food,day)-goal))}));
        if (!days.length) return food.log.length?noFinished:null;
        const best = days.reduce((a,b)=>b.off<=a.off?b:a);
        return {value:mean(days.map(one=>one.off)), unit:'kcal', ...(days.length>1?{name:'Average goal miss this week, closest '+weekday(best.day)}:{note:'1 day'})};
      }},
    {id:'cal-dinner', name:'Calories left before dinner this week', kind:'swing', words:'after breakfast lunch open evening remaining',
      get({food}) {
        const goal = food.goal('Calories');
        if (!goal) return setGoal;
        const points = week(food).map(day=>{
          const had = day>food.today?null:['Breakfast','Lunch'].map(meal=>food.mealAmount('Calories',meal,day)).filter(n=>n!=null);
          return {value:had?.length?exact(goal-add(had)):null,now:day===food.today,label:letter(day)};
        });
        const done = points.filter(p=>!p.now && p.value!=null), today = points.find(p=>p.now);
        if (!done.length && today.value==null) return food.log.length?{none:'No breakfast or lunch calories'}:null;
        const value = done.length?mean(done.map(p=>p.value)):today.value, passed = done.filter(p=>p.value<0).length;
        return {value:show(Math.abs(value)), unit:value<0?'kcal over':'kcal', when:done.length?passed && value>=0?'average, '+passed+(passed>1?' days':' day')+' over':'average':'today', points};
      }},
    {id:'cal-topfood', name:'Biggest food of each day', kind:'list', words:'largest most calories share top this week',
      get({food,size}) {
        const days = soFar(food).reverse().map(day=>({day,top:foodsIn(food.itemsOn(day))[0]}));
        if (!days.some(one=>one.top)) return food.log.length?noFood:null;
        return {when:listed(size), rows:days.map(({day,top})=>top?[weekday(day)+': '+top.name,size[0]>2?withShare(top.value,percent(top.value/kcal(food,day)*100),size):show(top.value)]:[weekday(day),'—'])};
      }},
    {id:'cal-hilo', name:'Highest and lowest day this week', kind:'table', words:'most least compare difference meals entries',
      get({food}) {
        const days = finished(food).filter(day=>kcal(food,day)>0);
        if (days.length<2) return food.log.length?{none:'Needs 2 past days with calories'}:null;
        const high = days.reduce((a,b)=>kcal(food,b)>=kcal(food,a)?b:a), low = days.filter(day=>day!==high).reduce((a,b)=>kcal(food,b)<=kcal(food,a)?b:a);
        if (kcal(food,high)===kcal(food,low)) return {none:'All days had the same calories'};
        const [a,b] = [high,low].map(day=>{
          const items = eaten(food.itemsOn(day)), parts = meals.map(name=>({name,value:total(items.filter(item=>item.meal===name))}));
          const top = parts.reduce((x,y)=>y.value>x.value?y:x);
          return [kcal(food,day),items.length,show(kcal(food,day)/items.length),top.name,top.value,parts.filter(part=>part.value>0).length+' of 4'];
        });
        return {head:['Day',weekday(high)+', high',weekday(low)+', low'], rows:['Calories','Entries','Per entry','Top meal','In that meal','Meals'].map((name,i)=>[name,a[i],b[i]])};
      }}
  ]],
  ['Portions and sources',[
    {id:'cal-sides', name:'Biggest food per meal, sides and snacks', kind:'lanes', words:'main largest sauces bread drinks split this week',
      get({food,size}) {
        const parts = [0,0,0];
        for (const day of soFar(food)) for (const meal of meals) {
          const foods = foodsIn(food.mealItems(meal,day)), all = add(foods,one=>one.value);
          if (meal==='Snacks') parts[2] += all;
          else if (foods.length) { parts[0] += foods[0].value; parts[1] += all-foods[0].value; }
        }
        if (!add(parts)) return food.log.length?noFood:null;
        const shares = percents(parts);
        return {note:'this week', rows:['Biggest foods','Sides','Snacks'].map((name,i)=>({name,value:exact(parts[i]),text:withShare(exact(parts[i]),shares[i],size)}))};
      }}
  ]],
  ['Portions and sources',[
    {id:'cal-perfood', name:'Calories per food entry this week', kind:'pins', words:'heavy light many few foods average size',
      get({food}) {
        const days = week(food).map(day=>({day,items:day>food.today?[]:eaten(food.itemsOn(day))})), all = days.flatMap(one=>one.items);
        if (!all.length) return food.log.length?noFood:null;
        return {value:total(all)/all.length, unit:'kcal', when:'average', points:days.map(({day,items})=>({value:items.length?total(items)/items.length:null,now:day===food.today,label:letter(day)}))};
      }},
    {id:'cal-portions2', name:'Portions off your usual', kind:'list', words:'bigger smaller serving size than normal different',
      get({food,size}) {
        const days = soFar(food), usual = portions(food,range(shift(days[0],-1),90)), items = days.flatMap(day=>eaten(food.itemsOn(day)).map(item=>({day,item})));
        if (!items.length) return food.log.length?noFood:null;
        const known = items.filter(({item})=>named(item) && usual.get(idOf(item))?.n>=3).map(({day,item})=>{ const one = usual.get(idOf(item)), normal = one.sum/one.n; return {day,item,normal,off:exact(item.Calories-normal)}; });
        if (!known.length) return {none:'Needs a food logged 3 times before'};
        const rows = known.filter(one=>Math.abs(one.off)>=50 && Math.abs(one.off)>=exact(one.normal*.25)).sort((a,b)=>Math.abs(b.off)-Math.abs(a.off));
        return rows.length?{when:listed(size), rows:rows.map(({day,item,off})=>[weekday(day)+': '+plain(item),signed(off)+(size[0]>2?' kcal':'')])}:{none:'No portion far off usual'};
      }},
    {id:'cal-portspan', name:'Today in small and big portions', kind:'range', words:'serving size lowest highest same foods span',
      get({food}) {
        const items = eaten(food.itemsOn(food.today));
        if (!items.length) return food.log.length?{none:'No calories logged today'}:null;
        const before = portions(food,food.finished(90)), both = portions(food,[...food.finished(90),food.today]);
        if (!items.some(item=>named(item) && before.has(idOf(item)))) return {none:'No earlier portions to compare'};
        const end = key=>exact(add(items,item=>named(item)?both.get(idOf(item))[key]:item.Calories)), low = end('low'), high = end('high'), value = total(items);
        if (low===high) return {none:'Always the same portions'};
        return {value, unit:'kcal', at:clamp((value-low)/(high-low)), low:show(low), high:show(high)};
      }},
    {id:'cal-trim', name:'Portion change to have hit goal', kind:'facts', words:'calories smaller bigger trim adjust per entry this week',
      get({food}) {
        const goal = food.goal('Calories'), days = finished(food), items = days.flatMap(day=>eaten(food.itemsOn(day)));
        if (!goal) return setGoal;
        if (!items.length) return food.log.length?noFinished:null;
        const all = total(items), change = exact(goal*days.length-all), share = Math.abs(change)/all*100, sign = change>0?'+':'-', each = change/items.length, whole = Math.round(each) || each;
        if (share<=1) return {none:'Within 1% of the goal'};
        return {note:'this week', cells:[[sign+percent(share),undefined,'Portions'],[signed(whole),'kcal','Per entry'],[items.length/days.length,undefined,'Entries/day']]};
      }}
  ]]
]];
