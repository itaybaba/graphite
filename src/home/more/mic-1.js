// Which vitamin and mineral targets are reached, which foods bring them, and how much of it was filled in.
import {add, ago, beside, clamp, count, date, daysBetween, exact, groupBy, letter, mean, meals, median, minerals, percent, percents, range, shift, show, vitamins, weekDates, weekday} from '../tools.js';

// Sodium is a limit, so it is left out wherever a target has to be reached.
const groups = {vitamins, minerals:minerals.filter(m=>m.key!=='Sodium')}, targets = [...vitamins,...groups.minerals];
const spans = [30,7,90];
const one = group=>group.slice(0,-1);
const brief = key=>key.replace('Vitamin ','');
const none = (food,text)=>food.log.length?{none:text}:null;
const noAmounts = (food,group,days)=>none(food,'No '+one(group)+' amounts in '+days+' days');
// The same for widgets that leave out today: with food only today, they start tomorrow.
const noFinished = (food,group,days)=>known(food,groups[group],food.today)?{none:'Needs a finished day'}:noAmounts(food,group,days);
const fewDays = food=>food.recent(31).length?{none:'Needs 5 days with food'}:none(food,'No food in 30 days');
const decimal = n=>show(n>=.05?+n.toFixed(1):n);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;

const known = (food,list,day)=>list.some(({key})=>food.amount(key,day)!=null);
const reached = (food,list,day)=>list.filter(({key})=>food.met(key,food.amount(key,day))).length;
const finished = (food,days)=>food.finished(days).filter(day=>food.itemsOn(day).length);
// How much of the daily targets an entry brings: 1 is one whole target.
const cover = (food,list,item)=>add(list,({key})=>(item[key]||0)/food.goal(key));

const idOf = item=>(item.name||'').trim().toLowerCase();
// The different foods in these entries, under the name each had last. Quick adds and entries without a name are no food.
const foodsIn = items=>[...groupBy(items.filter(item=>!['','quick add'].includes(idOf(item))),idOf).values()].map(items=>({name:items.at(-1).name.trim(),items}));
// What one entry of a food usually holds of a nutrient, or null when it was never filled in.
const typical = (items,key)=>median(items.filter(item=>item[key]!=null).map(item=>item[key]));
// Two long names can be the same once they are cut.
const cutter = ()=>{ const used = new Set(); return name=>{ let text = cut(name,18); for (let n=2;used.has(text);n++) text = cut(name,16)+' '+n; used.add(text); return text; }; };
const bars = (foods,text)=>{ const short = cutter(); return foods.map(f=>({name:short(f.name), value:f.value, text:text(f.value), ...(f.now===false?{now:false}:{})})); };

export default ['Vitamins & minerals',[
  ['Reaching your targets',[
    {id:'mic-perday', name:'{Kind} at target per day, {days}', kind:'bars', asks:{group:0,days:[14,7,30]}, words:'reached goals count micronutrients daily',
      get({food,of:{group,days},size}) {
        const list = groups[group], points = range(food.today,days).map(day=>({value:known(food,list,day)?reached(food,list,day):null, now:day===food.today, ...(days===7 || (days<30 && size[0]>2)?{label:letter(day)}:{})}));
        const got = points.filter(p=>p.value!==null), past = got.filter(p=>!p.now);
        if (!got.length) return noAmounts(food,group,days);
        if (!got.some(p=>p.value)) return {none:'No target reached in '+days+' days'};
        return {value:past.length?decimal(mean(past.map(p=>p.value))):got[0].value, unit:'of '+list.length, when:past.length?'average':'today', points, least:list.length};
      }},
    {id:'mic-weekday', name:'Best weekdays for {kind}, 12 weeks', kind:'pins', asks:{group:0}, words:'monday saturday sunday average targets reached weakest',
      get({food,of:{group}}) {
        const list = groups[group], days = food.finished(84).filter(day=>known(food,list,day));
        if (!days.length) return known(food,list,food.today)?{none:'Needs 14 days with '+group}:none(food,'No '+one(group)+' amounts in 12 weeks');
        if (days.length<14) return {none:'Needs 14 days with '+group};
        const by = groupBy(days,weekday), points = weekDates(food.today,food.weekStart).map(day=>{
          const own = by.get(weekday(day)) || [];
          return {day:weekday(day), label:letter(day), value:own.length>1?mean(own.map(d=>reached(food,list,d))):null};
        });
        const got = points.filter(p=>p.value!==null).sort((a,b)=>b.value-a.value), best = got[0], last = got.at(-1);
        if (got.length<2) return {none:'Needs two different weekdays'};
        if (!best.value) return {none:'No target reached in 12 weeks'};
        const even = best.value===last.value;
        return {value:even?'Even':best.day, when:even?decimal(best.value)+' of '+list.length+' a day':last.day+' is weakest', points:points.map(({day,...p})=>({...p,now:!even && day===best.day}))};
      }},
    {id:'mic-build', name:'{Kind} at target, meal by meal', kind:'lanes', asks:{group:0}, words:'after breakfast lunch snacks dinner reached build up adds',
      get({food,of:{group}}) {
        const list = groups[group], days = food.finished(30).filter(day=>known(food,list,day));
        if (!days.length) return noFinished(food,group,30);
        if (days.length<5) return {none:'Needs 5 days with '+group};
        const order = ['Breakfast','Lunch','Snacks','Dinner'], sums = order.map(()=>0);
        for (const day of days) {
          const by = groupBy(food.itemsOn(day),item=>item.meal);
          for (const {key} of list) { let had = 0; order.forEach((meal,i)=>{ had += add(by.get(meal) || [],item=>item[key]); if (exact(had)>=exact(food.goal(key))) sums[i]++; }); }
        }
        return {rows:order.map((meal,i)=>({name:(i?'+ ':'')+meal, value:sums[i]/days.length, text:decimal(sums[i]/days.length)+' of '+list.length})), full:list.length, note:'30-day average'};
      }},
    {id:'mic-bestday', name:'Your best day for {kind}', kind:'list', asks:{group:0}, words:'record most targets reached highest date',
      get({food,of:{group},size}) {
        const list = groups[group]; let best = null;
        for (const day of food.days()) {
          const items = food.itemsOn(day); let n = 0, share = 0;
          for (const {key} of list) { let had = 0; for (const item of items) had += item[key]||0; const part = exact(had/food.goal(key)); if (part>=1) n++; share += Math.min(1,part); }
          if (n && (!best || n>best.n || (n===best.n && share>=best.share))) best = {day,n,share};
        }
        if (!best) return none(food,'No '+one(group)+' target reached yet');
        const top = foodsIn(food.itemsOn(best.day)).map(f=>({name:f.name,value:add(f.items,item=>cover(food,list,item))})).filter(f=>f.value>0).sort((a,b)=>b.value-a.value).slice(0,size[1]>2?4:1), kcal = food.amount('Calories',best.day);
        return {rows:[['Date',date(best.day,food.today)],[size[0]<4?'Targets':'Targets reached',best.n+' of '+list.length],['Calories',kcal==null?'—':show(kcal)+' kcal'],...top.map((f,i)=>[['Top food','2nd food','3rd food','4th food'][i],cut(f.name,size[0]<4?8:16)])]};
      }},
    {id:'mic-missed', name:'Most often missed {kind}, {days}', kind:'rows', asks:{group:0,days:[14,30,90]}, words:'short under target low gaps',
      get({food,of:{group,days}}) {
        const eaten = finished(food,days), all = groups[group].map(({key})=>{ const had = eaten.filter(day=>food.amount(key,day)!=null); return {name:key, days:had.length, value:had.filter(day=>!food.met(key,food.amount(key,day))).length}; }).filter(n=>n.days);
        if (!all.length) return noFinished(food,group,days);
        const rows = all.filter(n=>n.value).sort((a,b)=>b.value-a.value || a.days-b.days).slice(0,7);
        return rows.length?{rows:rows.map(({name,value,days})=>({name,value,text:value+' of '+count(days,'day')})), full:eaten.length, note:'under target'}:{none:'No '+one(group)+' target missed'};
      }},
    {id:'mic-since', name:'Longest since the target was reached', kind:'list', words:'vitamins minerals never last time days ago waiting gaps',
      get({food,size}) {
        const days = [...food.days()].reverse(), rows = targets.flatMap(({key})=>{
          const first = days.findLast(day=>food.amount(key,day)!=null);
          if (!first) return [];
          const last = days.find(day=>food.met(key,food.amount(key,day)));
          return [{key, last, from:last || first}];
        }).sort((a,b)=>!!a.last-!!b.last || (a.from<b.from?-1:a.from>b.from?1:0));
        if (!rows.length) return none(food,'No vitamins or minerals entered');
        return {rows:rows.map(({key,last})=>{ const text = last?ago(daysBetween(last,food.today)):'Never'; return size[0]<4?[key.replace('Vitamin','Vit.'),text.replace(' ago','')]:[key,text]; })};
      }},
    {id:'mic-certain', name:'Vitamin and mineral targets', kind:'lanes', words:'yesterday reached short unknown certain sure missing values',
      get({food}) {
        const day = food.days().findLast(day=>day<food.today);
        if (!day) return none(food,'Nothing logged before today');
        const items = food.itemsOn(day), n = [0,0,0];
        for (const {key} of targets) n[food.met(key,food.amount(key,day))?0:items.every(item=>item[key]!=null)?1:2]++;
        return {rows:['Reached','Short','Unknown'].map((name,i)=>({name,value:n[i],text:n[i]+' of '+targets.length})), full:targets.length, note:day===shift(food.today,-1)?'Yesterday':date(day,food.today)};
      }}
  ]],
  ['What your foods bring',[
    {id:'mic-topfoods', name:'Top foods for {kind}, {days}', kind:'rows', asks:{group:0,days:spans}, words:'best sources most share main',
      get({food,of:{group,days}}) {
        const list = groups[group], items = food.recent(days), all = add(items,item=>cover(food,list,item));
        if (!all) return noAmounts(food,group,days);
        const foods = foodsIn(items).map(f=>({name:f.name,value:add(f.items,item=>cover(food,list,item))/all*100})).filter(f=>f.value>0).sort((a,b)=>b.value-a.value).slice(0,7);
        return foods.length?{rows:bars(foods,percent), note:'of all '+group+' logged'}:{none:'No named foods with '+group};
      }},
    {id:'mic-foodgrid', name:'{Kind} in your usual foods, {days}', kind:'rows', asks:{group:0,days:[30,90]}, words:'most logged often regular portion percent target',
      get({food,of:{group,days}}) {
        const list = groups[group], items = food.recent(days), often = foodsIn(items).filter(f=>f.items.length>1), foods = often.sort((a,b)=>b.items.length-a.items.length).flatMap(({name,items})=>{
          const got = list.map(({key})=>({key,n:typical(items,key)})).filter(({n})=>n!=null);
          return got.length*2>=list.length?[{name,value:mean(got.map(({key,n})=>clamp(n/food.goal(key))))*100}]:[];
        }).slice(0,7).sort((a,b)=>b.value-a.value);
        return foods.length?{rows:bars(foods,percent), full:100, note:'of the targets, a portion'}:items.some(item=>list.some(({key})=>item[key]!=null))?{none:often.length?'Too few foods with '+group:'No food logged twice'}:noAmounts(food,group,days);
      }},
    {id:'mic-dense', name:'Most and fewest {kind} per 100 kcal', kind:'rows', asks:{group:0}, words:'dense density rich poor calorie foods',
      get({food,of:{group}}) {
        const list = groups[group], foods = foodsIn(food.recent(90).filter(item=>item.Calories!=null)).flatMap(({name,items})=>{
          if (add(items,item=>item.Calories)<50) return [];
          const got = list.flatMap(({key})=>{ const own = items.filter(item=>item[key]!=null), kcal = add(own,item=>item.Calories); return kcal>0?[add(own,item=>item[key])/food.goal(key)/kcal*100]:[]; });
          return got.length*2>=list.length?[{name,value:mean(got)*100}]:[];
        }).sort((a,b)=>b.value-a.value);
        if (foods.length<2) return none(food,'Too few foods with '+group);
        const half = Math.min(3,Math.floor(foods.length/2));
        return {rows:bars([...foods.slice(0,half),...foods.slice(-half).map(f=>({...f,now:false}))],percent), note:'of daily targets, 90 days'};
      }},
    {id:'mic-onefood', name:'Main food of each nutrient, {days}', kind:'list', asks:{days:spans}, words:'vitamins minerals relying depend one single source share',
      get({food,of:{days},size}) {
        const items = food.recent(days), foods = foodsIn(items), rows = targets.flatMap(({key})=>{
          const own = foods.filter(f=>f.items.some(item=>item[key]!=null)).map(f=>({name:f.name,value:add(f.items,item=>item[key])})).sort((a,b)=>b.value-a.value);
          return own.length>2 && own[0].value?[{key,name:own[0].name,share:own[0].value/add(items,item=>item[key])*100}]:[];
        }).sort((a,b)=>b.share-a.share);
        return rows.length?{rows:rows.map(({key,name,share})=>size[0]<4?[name,brief(key)]:[key+' '+percent(share),cut(name,16)]), ...(size[0]<4?{}:{when:'of all you ate of it'})}:none(food,'Too few foods with details');
      }},
    {id:'mic-without', name:'Foods your targets depend on', kind:'rows', words:'vitamins minerals without removed lose needed important',
      get({food}) {
        const days = finished(food,30);
        if (days.length<5) return fewDays(food);
        const met = targets.flatMap(({key})=>{ const own = days.map(day=>food.amount(key,day)).filter(n=>n!=null), all = add(own), need = food.goal(key)*own.length; return own.length && exact(all)>=exact(need)?[{key,all,need}]:[]; });
        if (!met.length) return {none:'No target reached on average'};
        const foods = foodsIn(days.flatMap(food.itemsOn)).map(f=>({name:f.name,value:met.filter(({key,all,need})=>exact(all-add(f.items,item=>item[key]))<exact(need)).length})).filter(f=>f.value).sort((a,b)=>b.value-a.value).slice(0,7);
        return foods.length?{rows:bars(foods,n=>count(n,'target')), full:met.length, note:'missed without it, 30 days'}:{none:'No single food makes a difference'};
      }},
    {id:'mic-fillgaps', name:'Saved foods for today’s gaps', kind:'list', words:'my foods vitamins minerals missing fill what to eat',
      get({food,size}) {
        if (!food.saved.length) return {none:'No saved foods yet'};
        const open = targets.map(({key})=>({key,goal:food.goal(key),left:food.left(key)})).filter(n=>n.left!==null);
        if (!open.length) return {none:'Amounts eaten today not known'};
        const gaps = open.filter(n=>n.left>0), all = add(gaps,n=>n.left/n.goal);
        if (!gaps.length) return {none:'All targets reached today'};
        const rows = food.saved.map(item=>({name:(item.name||'').trim() || 'No name',value:add(gaps,({key,goal,left})=>Math.min(item[key]||0,left)/goal)/all*100})).filter(f=>f.value>0).sort((a,b)=>b.value-a.value);
        return rows.length?{rows:rows.map(({name,value})=>[name,percent(value)]), when:size[0]<4?'of all missing':'of missing micronutrients'}:{none:'None listed in your saved foods'};
      }}
  ]],
  ['Amounts and calories',[
    {id:'mic-meals', name:'{Kind} and calories by meal, {days}', kind:'table', asks:{group:0,days:spans}, words:'breakfast lunch dinner snacks share compare',
      get({food,of:{group,days}}) {
        const list = groups[group], by = groupBy(food.recent(days),item=>item.meal), own = meals.map(meal=>by.get(meal) || []);
        const kcal = own.map(items=>add(items,item=>item.Calories)), got = own.map(items=>add(items,item=>cover(food,list,item)));
        if (!add(got)) return noAmounts(food,group,days);
        const [a,b] = [percents(kcal),percents(got)];
        return {head:['Meal','Calories',group==='vitamins'?'Vitamins':'Minerals'], when:'share of the total', rows:meals.map((meal,i)=>[meal,own[i].some(item=>item.Calories!=null) && add(kcal)?a[i]:null,own[i].some(item=>list.some(({key})=>item[key]!=null))?b[i]:null])};
      }},
    {id:'mic-tablets', name:'{Kind} from calorie-free food, {days}', kind:'ring', asks:{group:0,days:spans}, words:'tablets pills supplements without calories drinks share',
      get({food,of:{group,days}}) {
        const list = groups[group], items = food.recent(days), all = add(items,item=>cover(food,list,item));
        if (!all) return noAmounts(food,group,days);
        const share = add(items.filter(item=>item.Calories!=null && item.Calories<10),item=>cover(food,list,item))/all;
        return {share, value:percent(share*100), note:'under 10 kcal'};
      }},
    {id:'mic-over', name:'Over 3 times the target, {days}', kind:'table', asks:{days:spans}, words:'vitamins minerals too much far above high excess',
      get({food,of:{days}}) {
        const eaten = range(food.today,days).filter(day=>food.itemsOn(day).length);
        if (!eaten.length) return none(food,'No food in '+days+' days');
        const high = targets.map(({key})=>{
          let day = '', n = 0;
          for (const one of eaten) { const value = food.amount(key,one); if (value!=null && value/food.goal(key)>=n) { day = one; n = value/food.goal(key); } }
          return {key,day,n};
        }).filter(({n})=>exact(n)>3).sort((a,b)=>b.n-a.n);
        if (!high.length) return {none:eaten.some(day=>known(food,targets,day))?'Nothing over 3 times the target':'No amounts in '+days+' days'};
        const times = n=>{ const text = n>=9.95?show(Math.round(n)):n.toFixed(1); return (text==='3.0'?beside(n,3):text)+'×'; };
        return {head:['Highest day','Main food'], rows:high.map(({key,day,n})=>{
          const full = key+' '+times(n), items = food.itemsOn(day), foods = foodsIn(items).map(f=>({name:f.name,value:add(f.items,item=>item[key])})).sort((a,b)=>b.value-a.value), top = foods[0];
          // What entries without a name brought may be more than any food with one.
          return [full.length>16?brief(key)+' '+times(n):full,top?.value && top.value>=add(items,item=>item[key])-add(foods,f=>f.value)?cut(top.name,16):null];
        })};
      }},
    {id:'mic-pairs', name:'Mineral ratios, {days}', kind:'table', asks:{days:spans}, words:'potassium sodium calcium magnesium zinc copper balance pairs',
      get({food,of:{days}}) {
        const items = food.finished(days).flatMap(food.itemsOn);
        const rows = [['Potassium','Sodium'],['Calcium','Magnesium'],['Zinc','Copper']].map(([a,b])=>{
          const both = items.filter(item=>item[a]!=null && item[b]!=null), under = add(both,item=>item[b]);
          return {a,b,eaten:under?show(add(both,item=>item[a])/under):null,goal:show(food.goal(a)/food.goal(b))};
        });
        if (rows.every(r=>r.eaten===null)) return items.some(item=>groups.minerals.some(({key})=>item[key]!=null))?{none:'No food has both of a pair'}:noFinished(food,'minerals',days);
        return {head:['mg of','per mg of','Eaten / target'], rows:rows.map(({a,b,eaten,goal})=>[a,b,(eaten ?? '—')+' / '+goal])};
      }}
  ]],
  ['Missing details',[
    {id:'mic-leastknown', name:'{Kind} most often left blank, {days}', kind:'rows', asks:{group:0,days:spans}, words:'missing least information values unknown empty entries',
      get({food,of:{group,days}}) {
        const items = food.recent(days), all = {vitamins,minerals}[group].map(({key})=>({name:key,value:items.filter(item=>item[key]==null).length/(items.length || 1)*100}));
        if (!items.length) return none(food,'No food in '+days+' days');
        if (all.every(n=>n.value===100)) return noAmounts(food,group,days);
        const rows = all.filter(n=>n.value).sort((a,b)=>b.value-a.value).slice(0,7);
        return rows.length?{rows:rows.map(n=>({...n,text:percent(n.value)})), full:100, note:items.length===1?'of 1 entry':'of '+show(items.length)+' entries'}:{none:'Every amount is filled in'};
      }},
    {id:'mic-estimate', name:'Estimate with blanks filled in, {days}', kind:'table', asks:{days:spans}, words:'vitamins minerals missing average recorded guess percent target',
      get({food,of:{days}}) {
        const eaten = finished(food,days);
        if (eaten.length<5) return food.recent(days+1).length?{none:'Needs 5 days with food'}:none(food,'No food in '+days+' days');
        const total = add(eaten,day=>food.amount('Calories',day));
        const got = targets.flatMap(({key})=>{
          const own = eaten.filter(day=>food.amount(key,day)!=null); let sum = 0, some = 0, energy = 0, all = 0;
          // Tablets have an amount and no calories. They say nothing about the food that was left blank.
          for (const day of own) for (const item of food.itemsOn(day)) { all += item.Calories||0; if (item[key]!=null) { sum += item[key]; energy += item.Calories||0; if (item.Calories>=10) some += item[key]; } }
          const part = n=>n/own.length/food.goal(key)*100;
          return energy && energy*2>=total?[{key,now:part(sum),then:part(sum+some/energy*(all-energy))}]:[];
        });
        if (!got.length) return {none:'Too many blanks to estimate'};
        const rows = got.filter(n=>percent(n.now)!==percent(n.then)).sort((a,b)=>(b.then-b.now)-(a.then-a.now)).slice(0,8);
        return rows.length?{head:['Nutrient','Recorded','Estimate'], rows:rows.map(n=>[n.key,percent(n.now),percent(n.then)]), when:'of target, daily average'}:{none:'Blanks make no difference'};
      }}
  ]]
]];
