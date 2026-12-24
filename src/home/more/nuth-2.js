// One nutrient over weeks and months: what usually comes in, when the goal is reached, and which foods are behind it.
import {fill} from '../options.js';
import {add, beside, count, dayName, daysBetween, exact, groupBy, mean, meals, microKeys, nutrients, percent, range, shift, show, sum, tidy, unitOf, weekday, weekDates} from '../tools.js';

const some = nutrients.slice(1), floors = ['Protein',...microKeys];
// Sodium has a limit: the goal is to stay under it. The figures know which way each nutrient goes.
const limit = key=>key==='Sodium';
const few = food=>({none:food.log.length?'Too few days with known amounts':'No food logged yet'});
const amount = (n,key)=>show(n)+' '+unitOf(key);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const idOf = item=>item.name.trim().toLowerCase();
const named = item=>!!item.name.trim() && item.name!=='Quick add';
// The finished days with a known amount, oldest first.
const known = (food,key,n)=>food.finished(n).map(day=>({day,value:food.amount(key,day)})).filter(d=>d.value!=null);
const values = (food,key,n)=>known(food,key,n).map(d=>d.value);

export default ['Nutrients',[
  ['Over time',[
    {id:'nuth-realistic', name:'{Nutrient} you reach 4 days in 5', kind:'facts', asks:{key:0}, words:'realistic reliable most days usual minimum 60 days',
      get({food,of,size}) {
        const list = values(food,of.key,60).sort((a,b)=>limit(of.key)?a-b:b-a), name = limit(of.key)?{name:'Sodium you stay under 4 days in 5'}:{};
        if (list.length<15) return {...few(food),...name};
        const goal = food.goal(of.key);
        return {cells:[[beside(list[Math.ceil(list.length*4/5)-1],goal),unitOf(of.key),limit(of.key)?'At most':size[0]===2?'Reach':'Reached'],[goal,unitOf(of.key),limit(of.key)?'Limit':'Goal'],[list.length+' of 60','',size[0]===2?'Days':'Days counted']], ...name};
      }},
    {id:'nuth-weekgrid', name:'{Nutrient} by weekday and meal', kind:'heat', asks:{key:0}, words:'breakfast lunch dinner snacks grid pattern strongest 8 weeks',
      get({food,of}) {
        const days = food.finished(56), week = weekDates(food.today,food.weekStart);
        if (known(food,of.key,56).length<10) return few(food);
        const cells = meals.map(()=>week.map(()=>[]));
        days.forEach((day,i)=>{
          const at = (daysBetween(week[0],days[0])%7+7+i)%7;
          for (const [meal,items] of groupBy(food.itemsOn(day),item=>item.meal)) { const n = sum(items,of.key); if (n!=null) cells[meals.indexOf(meal)][at].push(n); }
        });
        // One time is not an average yet.
        const usual = cells.map(row=>row.map(list=>list.length>1?mean(list):null)), top = Math.max(0,...usual.flat());
        if (!top) return few(food);
        const row = usual.findIndex(list=>list.includes(top)), at = usual[row].indexOf(top);
        return {name:fill('{Nutrient} by meal, ',of)+weekday(week[0])+' to '+weekday(week[6])+', 8 weeks', value:top, unit:unitOf(of.key), when:'most: '+weekday(week[at])+' '+meals[row].toLowerCase(),
          rows:usual.map((list,i)=>({label:meals[i],cells:list.map(n=>n==null?null:n/top)}))};
      }},
    {id:'nuth-repeatday', name:'{Nutrient} when you repeat your foods', kind:'table', asks:{key:0}, words:'same as yesterday again variety days average',
      get({food,of}) {
        const lanes = [[],[],[]], names = day=>new Set(food.itemsOn(day).filter(named).map(idOf));
        for (const {day,value} of known(food,of.key,90)) {
          const now = names(day), last = names(shift(day,-1));
          // Without a food name on both days nobody knows what was repeated.
          if (!now.size || !last.size) continue;
          const same = [...now].filter(name=>last.has(name)).length;
          lanes[same*3<now.size?0:same*3<now.size*2?1:2].push(value);
        }
        if (add(lanes,list=>list.length)<10) return few(food);
        return {head:['Repeated','Days','Average day'], when:'from day before, 90 days', rows:['Under 1/3','1/3 to 2/3','2/3 or more'].map((name,i)=>
          [name,lanes[i].length,lanes[i].length>2?amount(mean(lanes[i]),of.key):null])};
      }}
  ]],
  ['Reaching the goal',[
    {id:'nuth-within', name:'{Nutrient} within calories, {days}', kind:'table', asks:{key:some,days:[30,90,365]}, words:'goal reached missed over calorie goal both table',
      get({food,of}) {
        const days = known(food,of.key,of.days).map(({day,value})=>[food.met(of.key,value),food.amount('Calories',day)]).filter(([,kcal])=>kcal!=null);
        if (days.length<5) return few(food);
        const within = kcal=>kcal<=food.goal('Calories'), n = (hit,inside)=>count(days.filter(([met,kcal])=>met===hit && within(kcal)===inside).length,'day');
        const words = limit(of.key)?['In limit','Over limit']:['Goal reached','Goal missed'];
        return {head:[of.key,'Within calories','Over calories'], rows:[true,false].map((hit,i)=>[words[i],n(hit,true),n(hit,false)])};
      }},
    {id:'nuth-mealcount', name:'{Nutrient1} goal by meals logged', kind:'rows', asks:{key:0}, words:'how many meals a day share reached 90 days',
      get({food,of}) {
        const groups = [[],[],[],[]], name = limit(of.key)?{name:'Sodium limit by meals logged'}:{};
        for (const {day,value} of known(food,of.key,90)) groups[new Set(food.itemsOn(day).map(item=>item.meal)).size-1].push(food.met(of.key,value));
        if (!groups.some(list=>list.length>2)) return {...few(food),...name};
        return {full:100, note:limit(of.key)?'days in limit, 90 days':'days on goal, 90 days', ...name, rows:groups.map((list,i)=>{
          const share = list.length>2?list.filter(Boolean).length/list.length*100:null;
          return {name:count(i+1,'meal'),value:share,text:share!=null?percent(share)+' of '+count(list.length,'day'):list.length?'only '+count(list.length,'day'):'no days'};
        })};
      }},
    {id:'nuth-finisher', name:'Meal reaching {nutrient1} goal, {days}', kind:'rows', asks:{key:0,days:[30,90,365]}, words:'finishes when breakfast lunch dinner snacks passes',
      get({food,of}) {
        const days = known(food,of.key,of.days), found = meals.map(()=>0), over = limit(of.key), name = over?{name:'Meal going over sodium limit, '+of.days+' days'}:{};
        if (!days.length) return {...few(food),...name};
        for (const {day,value} of days) {
          if (food.met(of.key,value)===over) continue;
          let total = 0;
          found[meals.findIndex(meal=>{ total += add(food.itemsOn(day),item=>item.meal===meal?item[of.key]:0); return food.met(of.key,tidy(of.key,total))!==over; })]++;
        }
        const all = add(found);
        if (!all) return {none:over?'No day over the limit':'No goal days in '+of.days+' days', ...name};
        return {...name, full:all, note:'of '+count(all,over?'day':'goal day')+(over?' over':''), rows:meals.map((meal,i)=>({name:meal,value:found[i],text:count(found[i],'day')}))};
      }},
    {id:'nuth-makeup', name:'Goal days to undo one {nutrient} miss', kind:'num', asks:{key:floors}, words:'make up surplus shortfall catch up missed 90 days',
      get({food,of}) {
        const list = values(food,of.key,90), goal = food.goal(of.key), over = limit(of.key), says = text=>({none:text.replace('{nutrient} ',''),name:fill(text,of)}), name = over?{name:'Days to undo one over sodium limit'}:{};
        const good = list.filter(n=>food.met(of.key,n)), bad = list.filter(n=>!food.met(of.key,n));
        if (list.length>5 && !bad.length) return says('No {nutrient} misses in 90 days');
        if (list.length>5 && !good.length) return says('No {nutrient} goal days in 90 days');
        if (bad.length<3 || good.length<3) return {...few(food),...name};
        const gap = Math.abs(mean(bad)-goal), spare = Math.abs(mean(good)-goal);
        if (exact(spare)<exact(goal/100)) return says('No spare {nutrient} on goal days');
        const days = +(gap/spare).toFixed(1);
        return {value:days?show(days):'<0.1', unit:days===1?'day':'days', period:'90 days', ...name};
      }},
    {id:'nuth-atthisrate', name:'{Nutrient1} goal at this rate', kind:'text', asks:{key:0}, words:'trend forecast weeks until when projection',
      get({food,of}) {
        const days = food.finished(42).map((day,x)=>[x,food.amount(of.key,day)]).filter(([,y])=>y!=null), name = limit(of.key)?{name:'Sodium limit at this rate'}:{};
        if (days.length<20) return {...few(food),...name};
        const mx = mean(days.map(([x])=>x)), my = mean(days.map(([,y])=>y)), wide = add(days,([x])=>(x-mx)**2), slope = add(days,([x,y])=>(x-mx)*(y-my))/wide;
        const goal = food.goal(of.key), end = exact(Math.max(0,my+slope*(41-mx))), near = ['Calories','Carbs','Fat'].includes(of.key);
        const say = title=>({title,note:'42-day trend',...name});
        if (food.met(of.key,end)) return say(limit(of.key)?'Already in limit':'Already on goal');
        // A slope under twice its own error is chance, not a trend.
        if (slope**2*wide*(days.length-2)<=4*add(days,([x,y])=>(y-my-slope*(x-mx))**2)) return say('No clear trend');
        // Where the goal starts to count as reached: for calories, carbs and fat 10% away from it.
        const edge = !near?goal:end<goal?goal*.9:goal*1.1, weeks = (edge-end)/slope/7;
        return say(!(weeks>0 && weeks<=26)?'Not within 26 weeks':weeks<1?'In under a week':'In about '+count(Math.round(weeks),'week'));
      }}
  ]],
  ['Over time',[
    {id:'nuth-density', name:'{Nutrient} per 1,000 calories, 12 weeks', kind:'line', asks:{key:some}, words:'density quality rich weekly over time',
      get({food,of}) {
        const first = shift(weekDates(food.today,food.weekStart)[0],-77), days = range(food.today,daysBetween(first,food.today)+1), sums = Array.from({length:12},()=>[0,0]);
        days.forEach((day,i)=>{ for (const item of food.itemsOn(day)) if (item[of.key]!=null && item.Calories!=null) { const week = sums[Math.floor(i/7)]; week[0] += item[of.key]; week[1] += item.Calories; } });
        const points = sums.map(([n,kcal])=>({value:kcal>0?n/kcal*1000:null})), start = points.findIndex(p=>p.value!=null), last = points.findLastIndex(p=>p.value!=null);
        if (points.filter(p=>p.value!=null).length<3) return {none:'Not enough weeks yet'};
        return {name:fill('{Nutrient} per 1,000 calories, ',of)+(12-start)+' weeks', value:points[last].value, unit:unitOf(of.key), when:last===11?'this week':last===10?'last week':11-last+' weeks ago', points:points.slice(start)};
      }},
    {id:'nuth-evensout', name:'Does your {nutrient1} intake even out', kind:'rows', asks:{key:0}, words:'low days made up average several days in a row',
      get({food,of}) {
        const list = food.finished(90).map(day=>food.amount(of.key,day));
        if (list.filter(n=>n!=null).length<14) return few(food);
        const rows = [1,2,3,5,7].map(n=>{
          let all = 0, met = 0;
          for (let i=n;i<=list.length;i++) { const part = list.slice(i-n,i); if (part.includes(null)) continue; all++; if (food.met(of.key,mean(part))) met++; }
          return {name:n===1?'Single days':n+'-day average',value:all<5?null:met/all*100,text:all<5?'—':percent(met/all*100)};
        });
        return {full:100, note:limit(of.key)?'in limit, 90 days':'on goal, 90 days', rows};
      }}
  ]],
  ['Where it comes from',[
    {id:'nuth-whymore', name:'More foods or more {nutrient} in each', kind:'facts', asks:{key:0}, words:'why changed fewer less portions 14 days before',
      get({food,of,size}) {
        const part = days=>{ const list = days.map(day=>food.itemsOn(day).filter(item=>item[of.key]!=null)).filter(items=>items.length), n = add(list,items=>items.length), total = add(list,items=>sum(items,of.key)); return {days:list.length,foods:n/list.length,each:total/n,total:total/list.length}; };
        const days = food.finished(28), now = part(days.slice(14)), was = part(days.slice(0,14));
        if (now.days<5 || was.days<5) return few(food);
        if (!was.each) return {none:'None in the 14 days before'};
        const change = key=>(now[key]/was[key]-1)*100, [foods,each,total] = ['foods','each','total'].map(change), whole = n=>Math.round(n)+0, text = n=>(whole(n)>0?'+':'')+show(whole(n))+'%';
        const more = Math.abs(whole(foods))-Math.abs(whole(each)), what = !whole(foods) && !whole(each)?'about the same':!more?(foods*each<0?'evened out':foods>0?'more of both':'less of both'):(more>0?foods>0?'more foods':'fewer foods':each>0?'more per food':'less per food');
        return {name:of.key+': '+what+(size[0]===2?', 14 days':''), note:'vs 14 days before', cells:[[text(foods),'','Foods a day'],[text(each),'','Per food'],[text(total),'','Per day']]};
      }},
    {id:'nuth-fillable', name:'{Nutrient} gaps you can fill, {days}', kind:'list', asks:{key:[...microKeys,'Protein','Carbs','Fat'],days:[30,90,365]}, words:'missing blank unknown amounts same food own log',
      get({food,of,size}) {
        const blank = food.recent(of.days).filter(item=>item[of.key]==null);
        if (!blank.length) return food.recent(of.days).length?{none:'Nothing is missing'}:null;
        // How much of it a calorie of each food brings, from the newest entry that has it, else from My foods.
        const rate = new Map(), take = (item,day)=>{ if (named(item) && item[of.key]!=null && item.Calories>0 && !(rate.get(idOf(item))?.day>day)) rate.set(idOf(item),{day,n:item[of.key]/item.Calories}); };
        for (const item of food.saved) take(item,'');
        for (const item of food.log) if (item.date<=food.today) take(item,item.date);
        const filled = blank.filter(item=>named(item) && item.Calories>0 && rate.has(idOf(item)));
        if (!filled.length) return {none:'None of '+show(blank.length)+' can be filled'};
        const rows = [...groupBy(filled,idOf)].map(([id,items])=>[items.at(-1).name.trim(),add(items,item=>item.Calories)*rate.get(id).n]).sort((a,b)=>b[1]-a[1]), text = n=>(n>0?'+':'')+amount(n,of.key);
        return {when:'from the same foods', total:rows.length+1, rows:[[show(filled.length)+' of '+(size[0]===2?show(blank.length):count(blank.length,'blank food')),text(add(rows,([,n])=>n))],...rows.slice(0,60).map(([name,n])=>[name,text(n)])]};
      }},
    {id:'nuth-bestweek', name:'Foods behind your top {nutrient1} week', kind:'table', asks:{key:0}, words:'best highest seven days what you ate usual',
      get({food,of}) {
        const low = limit(of.key), name = low?{name:'Foods behind your lowest sodium week'}:{}, days = food.finished(365), list = days.map(day=>food.amount(of.key,day));
        let best = null;
        for (let i=6;i<list.length;i++) { const part = list.slice(i-6,i+1); if (part.includes(null)) continue; const total = exact(add(part)); if (!best || (low?total<=best.total:total>=best.total)) best = {i,total}; }
        if (!best) return {none:food.log.length?'No full week logged yet':'No food logged yet', ...name};
        const inside = i=>i>best.i-7 && i<=best.i, others = list.filter((n,i)=>n!=null && !inside(i)).length;
        if (others<14) return {none:'Too few other days yet', ...name};
        const by = new Map();
        days.forEach((day,i)=>{ if (list[i]!=null) for (const item of food.itemsOn(day)) { const id = idOf(item), one = by.get(id) || {week:0,rest:0}; one.name = item.name.trim(); one[inside(i)?'week':'rest'] += item[of.key] || 0; if (inside(i) && item[of.key]==null) one.blank = true; by.set(id,one); } });
        // Eaten that week without its amount, a food is not known to have brought less than usual.
        const rows = [...by.values()].filter(one=>!low || !one.blank).map(({name,week,rest})=>({name,week,usual:rest/others*7})).map(one=>({...one,more:(one.week-one.usual)*(low?-1:1)})).filter(one=>exact(one.more)>0).sort((a,b)=>b.more-a.more);
        if (!rows.length) return {none:'No food stands out', ...name};
        const [from,to] = [days[best.i-6],days[best.i]];
        return {...name, when:amount(best.total/7,of.key)+' a day', head:[dayName(from)+'–'+(from.slice(0,7)===to.slice(0,7)?dayName(to,{day:'numeric'}):dayName(to)),'vs usual week'],
          rows:rows.slice(0,8).map(one=>[cut(one.name || 'No name',16),show(one.week)+' vs '+show(one.usual)])};
      }}
  ]]
]];
