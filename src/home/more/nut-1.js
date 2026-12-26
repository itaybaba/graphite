// Where one nutrient comes from: what today still needs, which foods and meals bring it, and what would change it.
import {count, daysBetween, exact, macros, mean, meals, median, microKeys, nutrients, percent, shift, show, sum, tidy, unitOf} from '../tools.js';
import {fill} from '../options.js';

// Every food up to today. Days are counted back from today: 0 is today, 1 yesterday. An entry without a name of its own is kept apart as Quick add.
const have = new WeakMap();
function foodsOf(food) {
  if (have.has(food)) return have.get(food);
  const back = new Map(food.days().map(day=>[day,daysBetween(day,food.today)])), by = new Map();
  for (const item of food.log) {
    const n = back.get(item.date), name = item.name?.trim() || 'Quick add', id = name.toLowerCase();
    if (n===undefined) continue;
    if (!by.has(id)) by.set(id,{entries:[]});
    const one = by.get(id);
    one.name = name;
    one.quick = id==='quick add';
    one.entries.push({n,item});
  }
  const all = [...by.values()], got = {all, named:all.filter(one=>!one.quick), logged:[...back.values()].sort((a,b)=>a-b)};
  have.set(food,got);
  return got;
}
const between = (one,from,to)=>one.entries.filter(e=>e.n>=from && e.n<=to);
const withAmount = (one,key,from,to)=>between(one,from,to).filter(e=>e.item[key]!=null);
const daysIn = ({logged},from,to)=>logged.filter(n=>n>=from && n<=to).length;
const total = (entries,key)=>sum(entries.map(e=>e.item),key);
// Logged days that are over, as dates, and those of them with an amount.
const past = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);
const pastWith = (food,key,n)=>past(food,n).filter(day=>food.amount(key,day)!=null);
// The usual portion: the middle one of the entries that have the amount.
const portion = (one,key,from,to)=>{ const own = withAmount(one,key,from,to); return own.length?{name:one.name, amount:median(own.map(e=>e.item[key])), kcal:median(own.map(e=>e.item.Calories).filter(n=>n!=null))}:null; };
const topFoods = (food,key,from,to)=>foodsOf(food).named.map(one=>({...one,value:total(between(one,from,to),key) || 0})).filter(one=>one.value>0).sort((a,b)=>b.value-a.value);
// What a food brings per logged day. A day on which it was eaten without the amount says nothing about it.
function perDay(one,key,from,to,logged) {
  const own = between(one,from,to), known = new Set(own.filter(e=>e.item[key]!=null).map(e=>e.n)), blank = new Set(own.filter(e=>!known.has(e.n)).map(e=>e.n));
  return logged>blank.size && (known.size || !blank.size)?(total(own,key) || 0)/(logged-blank.size):null;
}
// The biggest rises first, then the falls with the biggest last. Half of the rows for each, if there are enough.
function bothWays(rows,room) {
  const up = rows.filter(one=>one.more>0).sort((a,b)=>b.more-a.more), down = rows.filter(one=>one.more<0).sort((a,b)=>b.more-a.more);
  const ups = Math.min(up.length,Math.max(room/2,room-down.length)), downs = Math.min(down.length,room-ups);
  return [...up.slice(0,ups),...down.slice(down.length-downs)];
}
const signed = (n,key)=>(n>0?'+':'−')+show(exact(Math.abs(n)))+' '+unitOf(key);
const amount = (n,key)=>n==null?'—':show(exact(n))+' '+unitOf(key);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;
// Two long names that start alike keep their ends, so that they can be told apart.
const shortNames = (names,n)=>names.map(name=>names.some(other=>other!==name && cut(other,n)===cut(name,n))?name.slice(0,n/2-1).trim()+'…'+name.slice(-n/2).trim():cut(name,n));
const none = (food,text)=>food.log.length?{none:text}:null;
const word = of=>fill('{nutrient}',of), limit = key=>key==='Sodium'?'limit':'goal';
const perEnergy = (entries,key)=>{ const known = entries.filter(e=>e.item.Calories!=null), energy = total(known,'Calories'); return energy>0?total(known,key)/energy*100:null; };
// What is left of today, in the nutrient and in calories, or why there is nothing to work out.
function open(food,of) {
  const left = food.left(of.key), room = food.left('Calories');
  if (!food.log.length) return {stop:null};
  if (left==null) return {stop:{none:'No '+word(of)+' amounts today'}};
  if (left<=0) return {stop:{none:fill('{Nutrient}',of)+' goal reached today'}};
  if (room==null) return {stop:{none:'No calorie amounts today'}};
  return room<=0?{stop:{none:'No calories left today'}}:{left,room};
}
const noCalories = nutrients.slice(1), toReach = nutrients.filter(key=>key!=='Sodium'), noBoth = [...macros,...microKeys.filter(key=>key!=='Sodium')];

export default ['Nutrients',[
  ['Today',[
    {id:'nut-restneeds', name:'{Nutrient} needed per 100 kcal today', kind:'range', asks:{key:noBoth}, words:'rest remaining left rich dense density calories goal',
      get({food,of,size}) {
        const {key} = of, {stop,left,room} = open(food,of);
        if (stop!==undefined) return stop;
        if (room<50) return {none:'Under 50 kcal left today'};
        const {all,named} = foodsOf(food), usual = perEnergy(all.flatMap(one=>withAmount(one,key,1,30)),key);
        const best = Math.max(0,...named.map(one=>perEnergy(withAmount(one,key,1,30).filter(e=>e.item.Calories>=20),key) || 0));
        if (usual==null || best<=usual) return {none:'Not enough foods in 30 days'};
        const value = left/room*100;
        return {value:show(value), unit:unitOf(key), when:show(room)+' kcal left', at:Math.max(0,Math.min(1,(value-usual)/(best-usual))), low:(size[0]<4?'usual ':'30-day average ')+show(usual), high:(size[0]<4?'most ':'richest food ')+show(best)};
      }},
    {id:'nut-fits', name:'Finishes {nutrient}, fits calories', kind:'list', asks:{key:noBoth}, words:'foods reach goal left remaining what to eat one portion',
      get({food,of}) {
        const {stop,left,room} = open(food,of);
        if (stop!==undefined) return stop;
        const rows = foodsOf(food).named.map(one=>portion(one,of.key,0,89)).filter(one=>one && exact(one.amount)>=exact(left) && one.kcal<=room).sort((a,b)=>a.kcal-b.kcal || b.amount-a.amount);
        return rows.length?{rows:rows.map(one=>[one.name,show(one.kcal)+' kcal']), when:'one portion'}:{none:'No single food fits both'};
      }},
    {id:'nut-known', name:'Today’s calories with {nutrient} known', kind:'ring', asks:{key:noCalories}, words:'complete missing blank data share filled in',
      get({food,of:{key}}) {
        const items = food.itemsOn(food.today), all = sum(items,'Calories');
        if (!all) return null;
        const share = (sum(items.filter(item=>item[key]!=null),'Calories') || 0)/all;
        const blank = new Set(items.filter(item=>item[key]==null).map(item=>item.name?.trim().toLowerCase())).size;
        return {share, value:percent(share*100), note:blank?count(blank,'food')+' without':'in every food'};
      }},
    {id:'nut-differs', name:'What is different about {nutrient} today', kind:'list', asks:{key:0}, words:'foods more less than usual average change',
      get({food,of:{key},size}) {
        const all = foodsOf(food), logged = daysIn(all,1,30);
        if (!food.itemsOn(food.today).length) return none(food,'Nothing logged yet today');
        if (food.amount(key,food.today)==null) return {none:'No amounts today'};
        if (logged<5) return {none:'Needs 5 days of food in 30 days'};
        const rows = all.all.map(one=>{ const now = between(one,0,0), was = perDay(one,key,1,30,logged), is = now.length?total(now,key):0; return {name:one.name, more:is==null || was==null?0:is-was}; })
          .filter(one=>Math.abs(one.more)>=food.goal(key)*.01);
        if (!rows.length) return {none:'Same as usual today'};
        return {rows:bothWays(rows,size[1]>2?8:4).map(one=>[one.name,signed(one.more,key)]), total:rows.length, when:'vs 30-day average'};
      }}
  ]],
  ['Your foods',[
    {id:'nut-swap', name:'Swaps for more {nutrient}', kind:'list', asks:{key:noBoth}, words:'replace instead better food same calories exchange',
      get({food,of:{key},size}) {
        const mealOf = own=>meals.map(meal=>[meal,own.filter(e=>e.item.meal===meal).length]).reduce((a,b)=>b[1]>a[1]?b:a)[0];
        const all = foodsOf(food).named.map(one=>({...portion(one,key,0,89),often:between(one,0,29).length,own:between(one,0,89)})).filter(one=>one.kcal>0).map(one=>({...one,meal:mealOf(one.own)}));
        const rows = all.filter(one=>one.often>=3).map(from=>{
          const to = all.filter(one=>one!==from && one.meal===from.meal && Math.abs(one.kcal-from.kcal)<=from.kcal*.15).reduce((a,b)=>!a || b.amount>a.amount?b:a,null);
          return to && {from:from.name, to:to.name, was:from.amount, now:to.amount, more:to.amount-from.amount};
        }).filter(one=>one && one.more>=food.goal(key)*.05).sort((a,b)=>b.more-a.more);
        if (!rows.length) return none(food,'No better swap in your foods');
        // Two names do not fit beside each other in the square: there each swap takes two rows.
        if (size[0]<4) return {rows:rows.slice(0,2).flatMap(one=>[[one.from,amount(one.was,key)],['→ '+one.to,amount(one.now,key)]]), total:Math.min(4,rows.length*2)+Math.max(0,rows.length-2), when:'similar calories'};
        const names = shortNames(rows.flatMap(one=>[one.from,one.to]),16);
        return {rows:rows.map((one,i)=>[names[2*i]+' → '+names[2*i+1],signed(one.more,key)]), when:'same meal, similar kcal'};
      }},
    {id:'nut-uneven', name:'Foods with uneven {nutrient} values', kind:'list', asks:{key:noCalories}, words:'differ lowest highest entries check same food',
      get({food,of:{key},size}) {
        const twice = foodsOf(food).named.map(one=>({name:one.name, values:withAmount(one,key,0,89).filter(e=>e.item.Calories>=20).map(e=>e.item[key]/e.item.Calories*100)})).filter(one=>one.values.length>1)
          .map(({name,values})=>({name,low:Math.min(...values),high:Math.max(...values)}));
        if (!twice.length) return none(food,'No food with 2 amounts in 90 days');
        const rows = twice.filter(one=>exact(one.high)>exact(one.low*1.25) && show(one.low)!==show(one.high)).sort((a,b)=>a.low/a.high-b.low/b.high || b.high-a.high);
        if (!rows.length) return {none:'None differ by more than 25%'};
        const square = size[0]<4, unit = unitOf(key);
        return {rows:rows.map(one=>[one.name,show(one.low)+'–'+show(one.high)+(square?'':' '+unit)]), when:square?unit+' per 100 kcal':'per 100 kcal, 90 days'};
      }},
    {id:'nut-variety', name:'Foods rich in {nutrient}, {days}', kind:'num', asks:{key:0,days:[30,7,90]}, words:'variety real sources different number good',
      get({food,of:{key,days}}) {
        const known = foodsOf(food).named.map(one=>withAmount(one,key,0,days-1)).filter(own=>own.length), least = exact(food.goal(key)*.1);
        return known.length?{value:known.filter(own=>own.some(e=>exact(e.item[key])>=least)).length, period:'10%+ of '+limit(key)}:null;
      }},
    {id:'nut-without', name:'{Nutrient} without your top food', kind:'facts', asks:{key:0}, words:'main source depend rely average goal what if',
      get({food,of,size}) {
        const {key} = of, days = pastWith(food,key,30), top = topFoods(food,key,1,30)[0];
        if (days.length<5) return none(food,'Needs 5 days with amounts in 30');
        if (!top) return {none:'No named food with '+word(of)};
        const goal = food.goal(key), all = mean(days.map(day=>food.amount(key,day))), less = Math.max(0,all-top.value/days.length), unit = unitOf(key), start = fill('{Nutrient}',of)+' without ';
        return {name:start+cut(top.name,40-start.length), cells:[[show(all),unit,size[0]<4?'Average':'30-day avg'],[show(less),unit,size[0]<4?'Without':'Without it'],[show(goal),unit,key==='Sodium'?'Limit':'Goal']]};
      }},
    {id:'nut-whatif', name:'{Nutrient1} goals one portion would meet', kind:'rows', asks:{key:toReach}, words:'more extra serving what if goal reach missed days',
      get({food,of:{key}}) {
        const days = pastWith(food,key,30), missed = days.map(day=>food.amount(key,day)).filter(value=>!food.met(key,value));
        if (days.length<5) return none(food,'Needs 5 days with amounts in 30');
        if (!missed.length) return {none:'No missed days in 30 days'};
        const rows = topFoods(food,key,1,30).slice(0,5).map(one=>{ const more = portion(one,key,1,30).amount, value = missed.filter(was=>food.met(key,tidy(key,was+more))).length; return {name:one.name, value, text:count(value,'day')}; });
        const names = shortNames(rows.map(one=>one.name),18);
        return rows.length?{rows:rows.map((one,i)=>({...one,name:names[i]})).sort((a,b)=>b.value-a.value), full:missed.length, note:'of '+missed.length+' missed in 30 days'}:{none:'No named food with any in 30 days'};
      }},
    {id:'nut-habit', name:'{Nutrient} by how often eaten, 30 days', kind:'stack', asks:{key:0}, words:'everyday regular rare staples foods habit share',
      get({food,of:{key}}) {
        const parts = {'10+ days':0,'3–9 days':0,'1–2 days':0,'Quick add':0};
        for (const one of foodsOf(food).all) {
          const own = between(one,0,29), n = new Set(own.map(e=>e.n)).size;
          if (n) parts[one.quick?'Quick add':n>9?'10+ days':n>2?'3–9 days':'1–2 days'] += total(own,key) || 0;
        }
        const list = Object.entries(parts).map(([key,value])=>({key,value})), full = list.filter(part=>part.value>0);
        if (!full.length) return none(food,'None known in 30 days');
        return {parts:full.length>1?full:list.sort((a,b)=>b.value-a.value).slice(0,2)};
      }}
  ]],
  ['Your meals',[
    {id:'nut-mealtop', name:'Main {nutrient1} food by meal, {days}', kind:'list', asks:{key:0,days:[30,7,90]}, words:'top source breakfast lunch dinner snacks share',
      get({food,of:{key,days},size}) {
        const rows = meals.map(meal=>{
          let all = 0, top = null;
          for (const one of foodsOf(food).all) {
            const value = total(between(one,0,days-1).filter(e=>e.item.meal===meal),key) || 0;
            all += value;
            if (value>0 && !one.quick && (!top || value>top.value)) top = {name:one.name,value};
          }
          return {meal, name:top?top.name:'—', share:top?percent(top.value/all*100):undefined};
        });
        if (!rows.some(one=>one.share)) return none(food,'No named food with any in '+days+' days');
        // The square has room for the food or the share, not for both beside the meal.
        return size[0]<4?{rows:rows.map(one=>[one.name,one.meal])}:{rows:rows.map(one=>[one.meal+': '+one.name,one.share]), when:'share of the meal'};
      }},
    {id:'nut-quarter', name:'Meals with ¼ of the {nutrient1} goal', kind:'lanes', asks:{key:0}, words:'quarter good share enough breakfast lunch dinner snacks days',
      get({food,of}) {
        const {key} = of, days = pastWith(food,key,30), least = exact(food.goal(key)/4);
        if (days.length<5) return none(food,'Needs 5 days with amounts in 30');
        const rows = meals.map(meal=>{
          // A meal that was logged without an amount may have had it.
          const known = days.filter(day=>!food.mealItems(meal,day).length || food.mealAmount(key,meal,day)!=null), n = known.filter(day=>food.mealAmount(key,meal,day)>=least).length;
          return {name:meal, value:known.length?n/known.length:null, text:known.length?n+' of '+count(known.length,'day'):'—'};
        });
        return {...(key==='Sodium'?{name:'Meals with ¼ of the sodium limit'}:{}), rows, full:1, note:'30 days'};
      }},
    {id:'nut-mealdens', name:'{Nutrient} per 100 kcal by meal', kind:'lanes', asks:{key:noCalories}, words:'richest dense density calories breakfast lunch dinner snacks',
      get({food,of:{key}}) {
        const items = past(food,30).flatMap(food.itemsOn).filter(item=>item[key]!=null && item.Calories!=null);
        const rows = meals.map(name=>{ const own = items.filter(item=>item.meal===name), energy = sum(own,'Calories'); return energy>0 && {name, value:sum(own,key)/energy*100}; }).filter(Boolean);
        return rows.length>1?{rows:rows.map(one=>({...one,text:amount(one.value,key)})), note:'30 days'}:none(food,'Needs two meals with amounts');
      }},
    {id:'nut-skipmeal', name:'{Nutrient} when a meal is missing', kind:'table', asks:{key:0}, words:'skipped skip without breakfast lunch dinner snacks day total',
      get({food,of:{key}}) {
        const days = pastWith(food,key,60), side = list=>list.length<3?null:mean(list.map(day=>food.amount(key,day)));
        const rows = meals.map(meal=>[meal,side(days.filter(day=>food.mealItems(meal,day).length)),side(days.filter(day=>!food.mealItems(meal,day).length))]);
        return rows.some(([,a,b])=>a!=null && b!=null)?{head:['Meal','Days with it','Without it'], rows:rows.map(([meal,a,b])=>[meal,amount(a,key),amount(b,key)]), when:'average day, 60 days'}:none(food,'Too few days to compare');
      }},
    {id:'nut-goalmeals', name:'{Nutrient} by meal on goal days', kind:'table', asks:{key:['Protein',...microKeys]}, words:'which decides missed difference breakfast lunch dinner snacks',
      get({food,of:{key}}) {
        const days = pastWith(food,key,60), met = days.filter(day=>food.met(key,food.amount(key,day))), missed = days.filter(day=>!food.met(key,food.amount(key,day)));
        if (Math.min(met.length,missed.length)<3) return none(food,key==='Sodium'?'Needs 3 days under and 3 over':'Needs 3 goal and 3 missed days');
        const side = (meal,list)=>mean(list.filter(day=>!food.mealItems(meal,day).length || food.mealAmount(key,meal,day)!=null).map(day=>food.mealAmount(key,meal,day) || 0));
        const rows = meals.map(meal=>[meal,side(meal,met),side(meal,missed)]), gap = ([,a,b])=>a==null || b==null?-1:Math.abs(a-b);
        return {...(key==='Sodium'?{name:'Sodium by meal, under and over limit'}:{}), head:['Meal',key==='Sodium'?'Under limit':'Goal days',key==='Sodium'?'Over limit':'Missed days'], rows:rows.sort((a,b)=>gap(b)-gap(a)).map(([meal,a,b])=>[meal,amount(a,key),amount(b,key)]), when:'biggest gap first, 60 days'};
      }}
  ]],
  ['Over time',[
    {id:'nut-foodcount', name:'Foods a day and {nutrient}, 30 days', kind:'scatter', asks:{key:0}, words:'do more different variety number bring dots compare',
      get({food,of:{key}}) {
        const on = new Map();
        for (const one of foodsOf(food).named) for (const n of new Set(between(one,1,30).map(e=>e.n))) on.set(n,(on.get(n) || 0)+1);
        const points = [...on].sort((a,b)=>b[0]-a[0]).map(([n,x])=>({x, y:food.amount(key,shift(food.today,-n))})).filter(p=>p.y!=null);
        if (points.length<8) return none(food,'Needs foods and amounts on 8 days');
        if (new Set(points.map(p=>p.x)).size<2) return {none:'Same number of foods every day'};
        // How much the line through the dots rises with each food.
        const [mx,my] = [mean(points.map(p=>p.x)),mean(points.map(p=>p.y))], rise = exact(points.reduce((n,p)=>n+(p.x-mx)*(p.y-my),0)/points.reduce((n,p)=>n+(p.x-mx)**2,0));
        return {value:(rise>0?'+':rise<0?'−':'')+show(Math.abs(rise)), unit:unitOf(key), when:'per extra food', points, x:'different foods', y:unitOf(key)};
      }}
  ]]
]];
