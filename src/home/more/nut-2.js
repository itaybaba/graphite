// One nutrient of choice: the foods and meals it comes from, and what it takes to reach its goal.
import {add, clamp, count, date, dateOf, exact, groupBy, meals, median, micros, nutrients, percent, range, show, sum, tidy, unitOf} from '../tools.js';

const low = key=>key.startsWith('Vitamin')?key:key.toLowerCase();
const cut = (text,n)=>text.length>n?[...text].slice(0,n-1).join('').trim()+'…':text;
const amount = (n,key)=>show(n)+' '+unitOf(key);
const signed = (n,unit)=>(n>0?'+':n<0?'−':'±')+show(Math.abs(n))+' '+unit;
// Two values of a food in one row, closer together in the narrow tile.
const pair = (texts,size)=>texts.join(size[0]<4?'/':' / ');
const none = (food,text)=>food.log.length?{none:text}:null;
// A number has no room for a reason in place of it, so the reason stands beside the dash.
const dash = (food,note)=>food.log.length?{value:'—',note}:null;
// All entries of the last n days that are over.
const past = (food,n)=>food.finished(n).flatMap(food.itemsOn);
const entered = (key,n)=>'No '+low(key)+' entered in '+n+' days';
const earlier = n=>'None in the '+n+' days before today';
const without = (...left)=>['Protein',...nutrients.filter(key=>key!=='Protein' && !left.includes(key))];
const idOf = item=>(item.name||'').trim().toLowerCase();
const named = item=>idOf(item)!=='' && idOf(item)!=='quick add';
const known = (items,key)=>items.filter(item=>item[key]!=null).map(item=>item[key]);
// The different foods in these entries, each under the name it had last.
const foodsIn = items=>[...groupBy(items.filter(named),idOf)].map(([id,items])=>({id,items,name:items.at(-1).name.trim()}));
// Those that gave any of it, the most first.
const givers = (items,key)=>foodsIn(items).map(f=>({...f,value:sum(f.items,key)})).filter(f=>f.value>0).sort((a,b)=>b.value-a.value);
// Why there is no food to show: nothing entered, or only entries that do not say which food it was.
const nameless = (food,items,key,text)=>none(food,sum(items,key)>0?'Only entries without a food name':text);
const portion = (f,key)=>median(known(f.items,key));
const mainOf = (items,key)=>{
  const [top] = [...groupBy(items.filter(item=>item[key]>0),idOf).values()].map(list=>({name:(list.at(-1).name||'').trim() || 'No name',value:sum(list,key)})).sort((a,b)=>b.value-a.value);
  return top || null;
};
const daysIn = items=>new Set(items.map(item=>item.date)).size;
// Under the goal. Calories, carbs and fat count as reached from 10% below it, as everywhere in the app.
const short = (food,key,value)=>value<food.goal(key) && !food.met(key,value);
const quartile = list=>{ const s = [...list].sort((a,b)=>a-b), at = (s.length-1)*.75, i = Math.floor(at); return s[i]+((s[i+1] ?? s[i])-s[i])*(at-i); };
const skipped = new Set('gram grams kilo kcal cal calories pcs piece pieces slice slices cup cups tbsp tsp serving servings portion portions with and the for from without plus big small large medium'.split(' '));
const wordsOf = name=>[...new Set(name.split(/[^\p{L}\p{M}\p{N}'’]+/u).map(w=>w.replace(/^['’]+|['’]+$/g,'')).filter(w=>w.length>2 && !/\p{N}/u.test(w) && !skipped.has(w)))];
const gaps = micros.map(m=>m.key).filter(key=>key!=='Sodium');

export default ['Nutrients',[
  ['Where it comes from',[
    {id:'nut-cost', name:'Foods for 80% of {nutrient}, 30 days', kind:'facts', asks:{key:without('Calories')}, words:'main sources calories cost share kcal',
      get({food,of}) {
        const items = past(food,30), all = sum(items,of.key), kcal = sum(items,'Calories');
        if (!all) return none(food,earlier(30));
        const top = []; let have = 0;
        for (const f of givers(items,of.key)) { if (exact(have)>=exact(all*.8)) break; top.push(f); have += f.value; }
        if (exact(have)<exact(all*.8)) return {none:'Too much without a food name'};
        const theirs = add(top,f=>sum(f.items,'Calories'));
        return {cells:[[top.length,undefined,top.length===1?'Food':'Foods'],[theirs/daysIn(items),'kcal','A day'],[kcal?percent(theirs/kcal*100):null,undefined,'Of calories']]};
      }},
    {id:'nut-along', name:'Also in your top 5 {nutrient1} foods', kind:'list', asks:{key:without()}, words:'comes with vitamins minerals together bring',
      get({food,of,size}) {
        const items = past(food,30), top = givers(items,of.key).slice(0,5).flatMap(f=>f.items), days = daysIn(items);
        if (!top.length) return nameless(food,items,of.key,earlier(30));
        const rows = gaps.filter(key=>key!==of.key).map(key=>({key,share:(sum(top,key)||0)/days/food.goal(key)*100})).filter(r=>r.share>0).sort((a,b)=>b.share-a.share);
        return rows.length?{rows:rows.map(r=>[r.key,percent(r.share)]), when:size[0]<4?'of target, 30 days':'of target a day, 30 days'}:{none:'No vitamins or minerals entered'};
      }},
    {id:'nut-foodweek', name:'{Nutrient} foods through the week', kind:'heat', asks:{key:without()}, words:'days share sources squares',
      get({food,of,size}) {
        const days = range(food.today,7), items = food.recent(7), top = givers(items,of.key).slice(0,5);
        if (!top.length) return nameless(food,items,of.key,entered(of.key,7));
        return {when:size[0]<4?'share of day, 7 days':'share of the day, 7 days', rows:top.map(f=>({label:cut(f.name,size[0]<4?7:10), cells:days.map(day=>{ const value = sum(f.items.filter(item=>item.date===day),of.key); return value==null?null:value && clamp(value/food.amount(of.key,day)); })}))};
      }},
    {id:'nut-weekend', name:'{Nutrient} foods, week/weekend, 60 days', kind:'list', asks:{key:without()}, words:'weekday saturday sunday monday friday sources compare share',
      get({food,of,size}) {
        const items = food.recent(60), off = new Set([...new Set(items.map(item=>item.date))].filter(day=>[0,6].includes(dateOf(day).getDay())));
        const [week,end] = [false,true].map(side=>{ const list = items.filter(item=>off.has(item.date)===side), all = sum(list,of.key), by = new Map(foodsIn(list).map(f=>[f.id,sum(f.items,of.key)]));
          return id=>!all || by.get(id)===null?null:(by.get(id)||0)/all*100; });
        const rows = givers(items,of.key).map(f=>({name:f.name,parts:[week,end].map(side=>side(f.id))})).sort((a,b)=>Math.max(...b.parts)-Math.max(...a.parts));
        const text = n=>n==null?'—':percent(n);
        return rows.length?{rows:rows.slice(0,60).map(f=>[f.name,pair(f.parts.map(text),size)]), total:rows.length, when:'Mon–Fri / Sat–Sun'}:nameless(food,items,of.key,entered(of.key,60));
      }},
    {id:'nut-words', name:'{Nutrient} by food word, {days}', kind:'rows', asks:{key:without(),days:[30,90,365]}, words:'words names kind group sort chicken yogurt share',
      get({food,of}) {
        const items = food.recent(of.days), all = sum(items,of.key), by = new Map();
        if (!all) return none(food,entered(of.key,of.days));
        for (const f of foodsIn(items)) for (const word of wordsOf(f.id)) { if (!by.has(word)) by.set(word,{ids:[],value:0}); const one = by.get(word); one.ids.push(f.id); one.value += sum(f.items,of.key)||0; }
        // Words that always stand together, such as greek and yogurt, are one kind.
        const kinds = [...groupBy([...by].filter(([,one])=>one.ids.length>1 && one.value>0),([,one])=>one.ids.join('\n')).values()]
          .map(list=>{ const text = list.map(([word])=>word).join(' '), name = text.length>18?list[0][0]:text; return {name:cut(name[0].toUpperCase()+name.slice(1),18),value:list[0][1].value/all*100}; }).sort((a,b)=>b.value-a.value).slice(0,7);
        return kinds.length?{rows:kinds.map(k=>({...k,text:percent(k.value)})), note:'shares can overlap'}:{none:'No word shared by two foods yet'};
      }},
    {id:'nut-heavy', name:'Foods low in {nutrient}, {days}', kind:'list', asks:{key:without('Calories','Sodium'),days:[30,7,90]}, words:'many calories kcal little poor empty density',
      get({food,of,size}) {
        const items = food.recent(of.days), full = items.filter(item=>item[of.key]!=null), kcal = add(full,item=>item.Calories), usual = add(full,item=>item[of.key])/kcal;
        if (!kcal || !usual) return none(food,entered(of.key,of.days));
        const rows = foodsIn(items).map(f=>{ const mine = f.items.filter(item=>item[of.key]!=null); return {name:f.name,kcal:add(f.items,item=>item.Calories),own:add(mine,item=>item.Calories),value:add(mine,item=>item[of.key])}; })
          .filter(f=>f.own>0 && exact(f.value/f.own/usual)<.5).sort((a,b)=>b.kcal-a.kcal);
        return rows.length?{rows:rows.slice(0,60).map(f=>[f.name,show(f.kcal)+' kcal']), total:rows.length, when:size[0]<4?'under half usual':'under half usual per kcal'}:{none:'No food under half your usual'};
      }},
    {id:'nut-richoften', name:'How often you eat {nutrient1}-rich foods', kind:'scatter', asks:{key:without()}, words:'rare seldom portion days',
      get({food,of,size}) {
        const items = food.recent(60), foods = foodsIn(items).map(f=>({name:f.name,x:daysIn(f.items),y:portion(f,of.key)})).filter(f=>f.x>1 && f.y!=null).sort((a,b)=>b.x-a.x).slice(0,200);
        if (foods.length<5) return none(food,sum(items,of.key)==null?entered(of.key,60):'Not enough foods yet');
        const middle = median(foods.map(f=>f.x)), rare = foods.filter(f=>f.x<middle && f.y>0).sort((a,b)=>b.y-a.y)[0];
        return {points:foods.map(f=>({x:f.x,y:f.y,now:f===rare})), x:'Days eaten, of 60', y:size[0]<4 && of.key.length>9?of.key:of.key+' a portion', ...(rare?{when:'Rarer: '+cut(rare.name,size[0]<4?12:19)}:{})};
      }}
  ]],
  ['Reaching the goal',[
    {id:'nut-calneeded', name:'Kcal for {nutrient} goal', kind:'track', asks:{key:without('Calories','Sodium')}, words:'calories needed takes reach energy density',
      get({food,of,size}) {
        const items = past(food,30).filter(item=>item[of.key]!=null), kcal = add(items,item=>item.Calories), all = add(items,item=>item[of.key]);
        if (daysIn(items)<5) return dash(food,'under 5 days');
        if (!all || !kcal) return dash(food,'none in 30 days');
        const need = food.goal(of.key)/(all/kcal), goal = food.goal('Calories');
        return {value:need, unit:'of '+show(goal), share:need/goal, ...(size[0]===4?{note:'kcal, last 30 days'}:{})};
      }},
    {id:'nut-leanday', name:'Least kcal, {nutrient} goal met, 90 days', kind:'num', asks:{key:without('Calories','Sodium')}, words:'lowest fewest calories day reached lean',
      get({food,of}) {
        let best = null;
        for (const day of food.finished(90)) {
          const kcal = food.amount('Calories',day);
          if (kcal!=null && food.met(of.key,food.amount(of.key,day)) && new Set(food.itemsOn(day).map(item=>item.meal)).size>1 && (!best || kcal<=best.kcal)) best = {day,kcal};
        }
        return best?{value:best.kcal, period:date(best.day,best.day)}:dash(food,'no such day');
      }},
    {id:'nut-weekly', name:'Extra portions a week for {nutrient}', kind:'list', asks:{key:without('Sodium')}, words:'more goal average how many add',
      get({food,of,size}) {
        const {value,days} = food.average(of.key,food.finished(30));
        if (days<5) return none(food,days?'Not enough days yet':earlier(30));
        const gap = exact(food.goal(of.key)-value);
        if (gap<=0) return {none:'Average reaches the goal'};
        const rows = givers(past(food,30),of.key).slice(0,5).map(f=>({name:f.name,size:portion(f,of.key)})).filter(f=>f.size>0).map(f=>[f.name,Math.ceil(exact(gap*7/f.size))]).sort((a,b)=>a[1]-b[1]);
        return rows.length?{rows:rows.map(([name,n])=>[name,'+'+show(n)]), when:size[0]<4?'any one, 30 days':'any one alone, 30 days'}:{none:'No food gives any'};
      }},
    {id:'nut-standin', name:'Instead of your main {nutrient} food', kind:'list', asks:{key:without()}, words:'swap alternative replace similar other',
      get({food,of,size}) {
        const {key} = of, items = food.recent(30), [main] = givers(items,key);
        if (!main) return nameless(food,items,key,entered(key,30));
        const other = key==='Calories'?'Protein':'Calories', foods = foodsIn(food.recent(90)).map(f=>({...f,size:portion(f,key),more:portion(f,other)})), own = foods.find(f=>f.id===main.id);
        const rows = foods.filter(f=>f!==own && f.size!=null && own.size>0).map(f=>({...f,off:exact(Math.abs(f.size/own.size-1))})).filter(f=>f.off<=.15).sort((a,b)=>a.off-b.off);
        if (!rows.length) return {none:'No other food gives about as much'};
        return {name:'Instead of '+cut(main.name,29), total:rows.length, rows:rows.slice(0,60).map(f=>[f.name,f.more==null || own.more==null?'—':signed(Math.round(f.more-own.more),key==='Calories'?'g protein':'kcal')]), when:'similar '+low(key)+(size[0]<4 || low(key).length>8?'':', 90 days')};
      }},
    {id:'nut-rescue', name:'Foods the {nutrient} goal depended on', kind:'list', asks:{key:without('Sodium')}, words:'saved without missed decisive days',
      get({food,of,size}) {
        const {key} = of, on = food.finished(60).filter(day=>food.met(key,food.amount(key,day))), by = new Map();
        if (!on.length) return none(food,food.average(key,food.finished(60)).days?'No past goal day in 60 days':earlier(60));
        for (const day of on) for (const f of givers(food.itemsOn(day),key)) if (short(food,key,tidy(key,food.amount(key,day)-f.value))) by.set(f.id,{name:f.name,n:(by.get(f.id)?.n||0)+1});
        const rows = [...by.values()].sort((a,b)=>b.n-a.n);
        return rows.length?{rows:rows.slice(0,60).map(f=>[f.name,count(f.n,'day')]), when:size[0]<4?'of '+on.length+' in 60 days':'of '+count(on.length,'goal day')+' in 60', total:rows.length}:{none:'No goal day depended on one food'};
      }},
    {id:'nut-together', name:'Also short when {nutrient} is short', kind:'list', asks:{key:without('Sodium')}, words:'missed together same days low linked',
      get({food,of,size}) {
        const {key} = of, days = food.finished(60).filter(day=>food.amount(key,day)!=null), missed = new Set(days.filter(day=>short(food,key,food.amount(key,day))));
        if (days.length<10) return none(food,days.length?'Not enough days yet':earlier(60));
        if (missed.size<5) return {none:'Fewer than 5 short days'};
        if (days.length-missed.size<5) return {none:'Fewer than 5 days on goal'};
        const others = nutrients.filter(other=>![key,'Calories','Sodium'].includes(other) && days.some(day=>food.amount(other,day)!=null));
        if (!others.length) return {none:'No other nutrients entered'};
        const rows = others.flatMap(other=>{
          const n = [0,0], hit = [0,0];
          for (const day of days) { const value = food.amount(other,day), side = missed.has(day)?0:1; if (value!=null) { n[side]++; if (short(food,other,value)) hit[side]++; } }
          const shares = hit.map((h,i)=>h/n[i]*100), more = shares[0]-shares[1];
          return n[0]>4 && n[1]>4 && exact(more)>=10?[{other,more,shares}]:[];
        }).sort((a,b)=>b.more-a.more);
        return rows.length?{rows:rows.map(r=>[r.other,r.shares.map(percent).slice(0,size[0]<4?1:2).join(' / ')]), when:size[0]<4?'of those, in 60 days':'short/other days, 60 days'}:{none:'Nothing else falls short with it'};
      }}
  ]],
  ['Today',[
    {id:'nut-lastadded', name:'{Nutrient} in the last food you added', kind:'lanes', asks:{key:without()}, words:'latest entry newest just logged today',
      get({food,of,size}) {
        const {key} = of, items = food.itemsOn(food.today), last = items.at(-1);
        if (!last) return none(food,'Nothing logged today');
        const goal = food.goal(key), rest = sum(items.slice(0,-1),key), mine = last[key];
        return {full:goal, rows:[{name:cut((last.name||'').trim() || 'No name',size[0]<4?12:18),value:mine ?? null,text:mine==null?'Not known':amount(mine,key)},{name:'Others today',value:rest,text:items.length===1?'None yet':rest==null?'Not known':amount(rest,key),now:false}],
          note:mine==null?'goal '+amount(goal,key):percent(mine/goal*100)+' of the '+(key==='Sodium'?'limit':'goal')};
      }},
    {id:'nut-alsolow', name:'Foods for {nutrient} and one more gap', kind:'list', asks:{key:without('Calories','Sodium')}, words:'fill low both what to eat left',
      get({food,of,size}) {
        const {key} = of, {today} = food;
        if (!food.itemsOn(today).length) return none(food,'Nothing logged today');
        const left = food.left(key);
        if (left==null) return {none:'Amount eaten today is not known'};
        if (left<=0) return {none:'Goal reached today'};
        const [other] = gaps.filter(k=>k!==key && food.amount(k,today)!=null && food.left(k)>0).sort((a,b)=>food.amount(a,today)/food.goal(a)-food.amount(b,today)/food.goal(b));
        if (!other) return {none:'No other gap known today'};
        const rows = foodsIn(food.recent(90)).map(f=>({name:f.name,shares:[key,other].map(k=>Math.min(1,(portion(f,k)||0)/food.left(k)))})).map(f=>({...f,least:Math.min(...f.shares)})).filter(f=>f.least>0).sort((a,b)=>b.least-a.least || add(b.shares)-add(a.shares));
        return rows.length?{name:'Foods for '+low(key)+' and '+low(other), rows:rows.slice(0,60).map(f=>[f.name,pair(f.shares.map(n=>percent(n*100)),size)]), total:rows.length, when:'of what is left today'}:{none:'No food has both in 90 days'};
      }}
  ]],
  ['Days, meals and entries',[
    {id:'nut-repeat', name:'Last day {nutrient} and kcal were met', kind:'list', asks:{key:without('Calories')}, words:'calories goal repeat both foods meals example',
      get({food,of,size}) {
        const day = food.finished(90).findLast(day=>food.met('Calories',food.amount('Calories',day)) && food.met(of.key,food.amount(of.key,day)));
        if (!day) return none(food,'No such day in 90 days');
        const rows = meals.flatMap(meal=>{ const top = mainOf(food.mealItems(meal,day),of.key); return top?[[(size[0]<4?'':meal+': ')+top.name,amount(top.value,of.key)]]:[]; });
        return rows.length?{rows, when:date(day,day)+', main foods'}:{none:'No '+low(of.key)+' on '+date(day,day)};
      }},
    {id:'nut-bestmeals', name:'Most {nutrient} in each meal, 90 days', kind:'table', asks:{key:without()}, words:'best highest record breakfast lunch dinner snacks',
      get({food,of}) {
        const by = groupBy(food.recent(90),item=>item.meal), rows = meals.map(meal=>{
          let best = null;
          for (const items of groupBy(by.get(meal)||[],item=>item.date).values()) { const value = sum(items,of.key); if (value>0 && (!best || value>=best.value)) best = {value,items}; }
          return best?[meal,amount(best.value,of.key),cut(mainOf(best.items,of.key).name,10)]:[meal,null,null];
        });
        return rows.some(r=>r[1])?{head:['Meal','Most','Mainly'], rows}:none(food,entered(of.key,90));
      }},
    {id:'nut-mealroom', name:'{Nutrient}: usual vs high meal, 60 days', kind:'lanes', asks:{key:without('Sodium')}, words:'room for more good better breakfast lunch dinner snacks goal',
      get({food,of,size}) {
        const {key} = of, by = groupBy(past(food,60),item=>item.meal), list = meals.map(meal=>{
          const all = [...groupBy(by.get(meal)||[],item=>item.date).values()].map(items=>sum(items,key)).filter(n=>n!=null);
          return all.length<5?{meal}:{meal,usual:median(all),high:quartile(all)};
        }), there = list.filter(m=>m.high!=null);
        if (!there.length) return none(food,'Too few known meals in 60 days');
        return {rows:list.map(m=>({name:m.meal,value:m.high ?? null,text:m.high==null?'—':show(m.usual)+(size[0]<4?'→':' → ')+(key==='Calories'?show(m.high):amount(m.high,key))})), note:(size[0]<4?'high: ':'all high: ')+show(add(there,m=>m.high))+' of '+show(food.goal(key))};
      }},
    {id:'nut-sourceday', name:'One food gave 20%+ of {nutrient} goal', kind:'dots', asks:{key:without()}, words:'strong rich source single entry days',
      get({food,of}) {
        const dots = range(food.today,30).map(day=>{ const all = known(food.itemsOn(day),of.key); return all.length?+(exact(Math.max(...all))>=exact(food.goal(of.key)*.2)):null; }), n = add(dots);
        return dots.some(d=>d!=null)?{...(of.key==='Sodium'?{name:'One food gave 20%+ of sodium limit'}:{}), value:n, unit:n===1?'day':'days', when:'of 30', dots}:none(food,entered(of.key,30));
      }},
    {id:'nut-size', name:'{Nutrient} by entry size, 30 days', kind:'stack', asks:{key:without('Calories')}, words:'small big bits portions sources share percent goal',
      get({food,of,size}) {
        const parts = ['Under 5%','5–20%','Over 20%'].map(key=>({key,value:0})), goal = food.goal(of.key);
        for (const value of known(food.recent(30),of.key)) parts[exact(value)<exact(goal*.05)?0:exact(value)<=exact(goal*.2)?1:2].value += value;
        const some = parts.filter(p=>p.value>0), part = '% of '+(of.key==='Sodium'?'limit':'goal');
        return some.length?{parts:some.length>1?some:parts, ...(size[1]===1?{name:of.key+' by entry, '+part,note:'30 days'}:{note:'in '+part})}:none(food,entered(of.key,30));
      }}
  ]]
]];
