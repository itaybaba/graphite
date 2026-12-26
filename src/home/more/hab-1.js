// The list of saved foods, the days with food logged, what an entry holds, and how the daily goals work out together.
import {add, beside, count, date, dayName, daysBetween, exact, groupBy, macros, meals, median, nutrients, percents, range, shift, show, weekDates} from '../tools.js';

const FOUR = ['Calories',...macros], DAYS = {days:[30,7,90]}, LONG = {days:[30,90,180]};
const idOf = item=>item.name.trim().toLowerCase();
const named = item=>item.name && item.name.trim() && item.name!=='Quick add';
const whole = item=>macros.every(key=>item[key]!=null);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
// The square has room for both names only without a number beside them.
const together = (names,size)=>names.map(name=>cut(name.trim(),size[0]>2?18:10)).join(' / ');
const entries = n=>show(n)+(n===1?' entry':' entries');
const span = (low,high)=>low===high?show(low):show(low)+'–'+show(high);
const noFoodIn = time=>({none:'No food logged in '+time});
const NO_SAVED = {none:'No saved foods'};
// Two saved foods can have one name. The one saved last stands for it. Without a name there is nothing to match.
const savedOf = food=>new Map(food.saved.filter(named).reverse().map(item=>[idOf(item),item]));
const past = food=>food.log.filter(item=>item.date<=food.today);
const tally = items=>{ const by = new Map(); for (const item of items) { const id = idOf(item), one = by.get(id) || {name:'',n:0,days:new Set(),last:''}; one.n++; one.days.add(item.date); if (item.date>=one.last) { one.last = item.date; one.name = item.name.trim(); } by.set(id,one); } return by; };
const logged = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);
// The finished days on which all four goals can be judged: which of them were hit.
const judged = (food,n)=>logged(food,n).map(day=>({day, amounts:FOUR.map(key=>food.amount(key,day))})).filter(d=>!d.amounts.includes(null))
  .map(({day,amounts})=>{ const hits = amounts.map((n,i)=>food.met(FOUR[i],n)); return {day, hits, n:hits.filter(Boolean).length, entries:food.itemsOn(day).length}; });
const noneJudged = (food,n)=>logged(food,n).length?{none:'No days with all macros known'}:noFoodIn(n+' days');
// The stretches without food between two days with food.
const breaksOf = food=>{ const days = food.days(); return days.flatMap((day,i)=>{ const n = i?daysBetween(days[i-1],day)-1:0; return n?[{from:shift(days[i-1],1), to:shift(day,-1), n}]:[]; }); };
const runsOf = food=>{ const runs = []; let last = ''; for (const day of food.days()) { if (last && daysBetween(last,day)===1) { runs.at(-1).n++; runs.at(-1).to = day; } else runs.push({n:1,to:day}); last = day; } return runs; };
const stretch = ({from,to},today)=>from===to?date(from,today):from.slice(0,7)===to.slice(0,7)?dayName(from)+'–'+date(to,today).replace(/^\w+ /,''):dayName(from)+' – '+date(to,today);
const weeksOf = (food,n)=>{ const first = weekDates(food.today,food.weekStart)[0]; return Array.from({length:n},(_,i)=>{ const start = shift(first,7*(i-n+1)); return {start, days:range(shift(start,6),7).filter(day=>day<=food.today)}; }); };
const near = (a,b)=>exact(Math.abs(a-b))<=Math.max(1,exact(Math.max(a,b)*.03));
// "Eggs, boiled" and "Boiled egg" come out the same.
const plain = name=>name.toLowerCase().replace(/['’]/g,'').split(/[^\p{L}\p{M}\p{N}]+/u).map(word=>word.replace(/s$/,'')).filter(Boolean).sort().join(' ');

export default ['Foods',[
  ['Your saved list',[
    {id:'hab-tosave', name:'Often logged, not in My foods', kind:'list', words:'worth saving regulars unsaved bookmark',
      get({food}) {
        const saved = savedOf(food), often = [...tally(food.recent(30).filter(named))].filter(([,f])=>f.days.size>2);
        if (!often.length) return food.log.length?{none:'No regular food in 30 days'}:null;
        const rows = often.filter(([id])=>!saved.has(id)).sort((a,b)=>b[1].days.size-a[1].days.size || b[1].n-a[1].n);
        return rows.length?{rows:rows.map(([,f])=>[f.name,count(f.days.size,'day')]), when:'30 days'}:{none:'All your regulars are saved'};
      }},
    {id:'hab-inuse', name:'When My foods were last logged', kind:'lanes', words:'saved foods in use unused never',
      get({food}) {
        const saved = food.saved.filter(named);
        if (!saved.length) return NO_SAVED;
        const by = tally(past(food)), from = shift(food.today,-29), last = saved.map(item=>by.get(idOf(item))?.last);
        return {full:last.length, rows:[['Last 30 days',last.filter(day=>day>=from).length],['Longer ago',last.filter(day=>day<from).length],['Never',last.filter(day=>!day).length]].map(([name,value])=>({name, value, text:count(value,'food')}))};
      }},
    {id:'hab-twins', name:'Saved foods that look like doubles', kind:'list', words:'duplicates twins same calories macros',
      get({food,size}) {
        if (!food.saved.length) return NO_SAVED;
        const list = food.saved.filter(item=>named(item) && FOUR.every(key=>item[key]!=null)).sort((a,b)=>a.Calories-b.Calories), pairs = [];
        if (list.length<2) return {none:'Too few saved foods with macros'};
        for (let i=0;i<list.length;i++) for (let k=i+1;k<list.length && near(list[i].Calories,list[k].Calories);k++) if (macros.every(key=>near(list[i][key],list[k][key]))) pairs.push([list[i],list[k]]);
        return pairs.length?{rows:pairs.sort((a,b)=>(a[1].Calories-a[0].Calories)-(b[1].Calories-b[0].Calories)).slice(0,60)
          .map(([a,b])=>[together([a.name,b.name],size),size[0]>2?span(Math.round(a.Calories),Math.round(b.Calories)):null]), ...(size[0]>2?{when:'kcal'}:{}), total:pairs.length}:{none:'No doubles'};
      }},
    {id:'hab-other', name:'Other saved foods for {meal}', kind:'list', asks:{meal:0}, words:'something else ideas alternatives change My foods similar calories',
      get({food,of:{meal},size}) {
        if (!food.saved.length) return NO_SAVED;
        const known = food.finished(30).map(day=>food.mealAmount('Calories',meal,day)).filter(n=>n!=null), usual = median(known);
        if (known.length<3) return food.log.length?{none:'Needs 3 days with '+meal.toLowerCase()+' in 30'}:null;
        const had = new Set([...food.finished(30),food.today].flatMap(day=>food.mealItems(meal,day)).map(idOf)), off = item=>exact(Math.abs(item.Calories-usual));
        const rows = [...savedOf(food)].filter(([id,item])=>!had.has(id) && item.Calories!=null && off(item)<=exact(usual*.2)).map(([,item])=>item).sort((a,b)=>off(a)-off(b));
        return rows.length?{rows:rows.map(item=>[item.name.trim(),show(item.Calories)+(size[0]>2?' kcal':'')]), when:(size[0]>2?'near the usual ':'usual ')+show(usual)+' kcal'}:{none:'No other saved food is close'};
      }},
    {id:'hab-savedday', name:'A full day from My foods', kind:'list', words:'saved foods menu combination breakfast lunch dinner snacks calorie goal',
      get({food,size}) {
        if (!food.saved.length) return NO_SAVED;
        const saved = savedOf(food), goal = food.goal('Calories'), recent = food.recent(90).filter(item=>saved.has(idOf(item)));
        if (!(goal>0)) return {none:'No calorie goal'};
        const choices = meals.map(meal=>[...groupBy(recent.filter(item=>item.meal===meal),idOf)].map(([id,list])=>({id, name:saved.get(id).name.trim(), days:new Set(list.map(item=>item.date)).size,
          kcal:median(list.map(item=>item.Calories).filter(n=>n!=null)), protein:median(list.map(item=>item.Protein).filter(n=>n!=null))})).filter(f=>f.kcal!=null).sort((a,b)=>b.days-a.days).slice(0,5));
        let best = null;
        const pick = (chosen,i)=>{
          if (i<4) { for (const one of [...choices[i],null]) if (!one || !chosen.some(f=>f?.id===one.id)) pick([...chosen,one],i+1); return; }
          const have = chosen.filter(Boolean), day = {chosen, n:have.length, off:exact(Math.abs(add(have,f=>f.kcal)-goal)), protein:add(have,f=>f.protein)};
          if (!best || day.n>best.n || day.n===best.n && (day.off<best.off || day.off===best.off && day.protein>best.protein)) best = day;
        };
        pick([],0);
        if (best.n<2) return {none:'Too few saved foods logged'};
        const have = best.chosen.filter(Boolean), total = add(have,f=>f.kcal), grams = have.some(f=>f.protein==null)?null:best.protein;
        // The square has no room for the meal before the name. There the foods stand in the order of the day.
        const rows = best.chosen.map((f,i)=>[f?(size[0]>2?meals[i]+': ':'')+f.name:meals[i],f?show(f.kcal)+(size[0]>2?' kcal':''):'—']);
        return {rows:size[1]>2?[...rows,['Together',show(total)+' kcal'],['Calorie goal',show(goal)+' kcal'],...(grams==null?[]:[['Protein together',show(grams)+' g'],['Protein goal',show(food.goal('Protein'))+' g']])]:rows, when:show(total)+' of '+show(goal)+' kcal'};
      }}
  ]],
  ['Toward your goals',[
    {id:'hab-goalsum', name:'Macro goals minus calorie goal', kind:'num', words:'do your goals add up targets protein carbs fat match versus',
      get({food}) {
        const [kcal,protein,carbs,fat] = FOUR.map(food.goal);
        if ([kcal,protein,carbs,fat].some(n=>!(n>0))) return null;
        const off = exact(protein*4+carbs*4+fat*9-kcal);
        return {value:(off>0?'+':off<0?'−':'')+show(Math.abs(off)), unit:'kcal', ...(off?{}:{note:'they add up'})};
      }},
    {id:'hab-howmany', name:'Goals hit in a day, {days}', kind:'rows', asks:LONG, words:'calories protein carbs fat how many of four targets',
      get({food,of}) {
        const days = judged(food,of.days);
        return days.length>2?{rows:[0,1,2,3,4].map(n=>{ const value = days.filter(d=>d.n===n).length; return {name:count(n,'goal'), value, text:count(value,'day')}; }), note:'calories and macros'}:days.length?{none:'Needs 3 days with macros'}:food.log.length?noneJudged(food,of.days):null;
      }},
    {id:'hab-onemiss', name:'The one goal you missed, {days}', kind:'lanes', asks:LONG, words:'calories protein carbs fat almost three of four targets',
      get({food,of}) {
        const all = judged(food,of.days), days = all.filter(d=>d.n===3);
        if (!all.length) return food.log.length?noneJudged(food,of.days):null;
        return days.length?{rows:FOUR.map((name,i)=>{ const value = days.filter(d=>!d.hits[i]).length; return {name, value, text:count(value,'day')}; }), note:'3 of 4 hit'}:{none:'No day with exactly 3 of 4 hit'};
      }},
    {id:'hab-goalweek', name:'Goals hit by weekday', kind:'heat', words:'when each goal gets hit calories protein carbs fat grid days of the week',
      get({food}) {
        const week = weekDates(food.today,food.weekStart), days = logged(food,84), at = day=>(daysBetween(week[0],day)%7+7)%7;
        if (days.length<14) return food.log.length?{none:'Needs 14 logged days in 12 weeks'}:null;
        const rows = FOUR.map(label=>{ const cells = week.map(()=>[0,0]); for (const day of days) { const n = food.amount(label,day); if (n!=null) { const cell = cells[at(day)]; cell[1]++; if (food.met(label,n)) cell[0]++; } }
          return {label, cells:cells.map(([hit,all])=>all?hit/all:null)}; }).filter(row=>row.cells.some(n=>n!=null));
        return rows.some(row=>row.cells.some(n=>n>0))?{rows, when:[week[0],week[6]].map(day=>dayName(day,{weekday:'short'})).join('–')+', 12 weeks'}:{none:'No goal hit in 12 weeks'};
      }}
  ]],
  ['Days you log',[
    {id:'hab-gaps', name:'Longest breaks from logging', kind:'list', words:'gaps days without food missed',
      get({food}) {
        const last = food.days().at(-1), from = shift(food.today,-365), to = shift(food.today,-1);
        if (!last) return null;
        // The break that is still going on counts up to yesterday.
        const now = last<to?[{from:shift(last,1), to, n:daysBetween(last,to), now:true}]:[];
        const rows = [...breaksOf(food),...now].filter(b=>b.to>=from).sort((a,b)=>b.n-a.n || (a.to<b.to?1:-1));
        return rows.length?{rows:rows.slice(0,60).map(b=>[b.now?'Since '+date(b.from,food.today):stretch(b,food.today),count(b.n,'day')]), when:'365 days', total:rows.length}:food.days().length>1?{none:'No breaks in 365 days'}:null;
      }},
    {id:'hab-weekday', name:'Days with food logged by weekday', kind:'rows', words:'skip which days of the week habit',
      get({food}) {
        const first = food.days()[0], days = food.finished(84).filter(day=>day>=first);
        if (!first || days.length<14) return first?{none:'Needs 2 weeks since first entry'}:null;
        const at = groupBy(days,day=>dayName(day,{weekday:'long'}));
        if (!logged(food,84).length) return noFoodIn('12 weeks');
        return {full:1, note:days.length<84?count(days.length,'day'):'12 weeks', rows:weekDates(food.today,food.weekStart).map(day=>{ const name = dayName(day,{weekday:'long'}), all = at.get(name), n = all.filter(one=>food.itemsOn(one).length).length; return {name, value:n/all.length, text:n+' of '+all.length}; })};
      }},
    {id:'hab-runs', name:'Logging streaks by length, 365 days', kind:'lanes', words:'how long you keep logging runs days in a row median',
      get({food}) {
        const from = shift(food.today,-365), to = shift(food.today,-1), runs = runsOf(food).filter(r=>r.to>=from && r.to<to).map(r=>r.n);
        if (runs.length<3) return food.log.length?{none:'Fewer than 3 finished streaks'}:null;
        return {rows:[['1–2 days',1,2],['3–7 days',3,7],['8–30 days',8,30],['31+ days',31,Infinity]].map(([name,low,high])=>{ const value = runs.filter(n=>n>=low && n<=high).length; return {name, value, text:count(value,'streak')}; }), note:'median '+count(median(runs),'day')};
      }},
    {id:'hab-mealgrid', name:'Meals logged, 14 days', kind:'heat', words:'breakfast lunch dinner snacks grid which meals complete',
      get({food}) {
        const days = range(food.today,14), first = food.days()[0], has = (meal,day)=>food.itemsOn(day).some(item=>item.meal===meal);
        if (!days.some(day=>food.itemsOn(day).length)) return food.log.length?noFoodIn('14 days'):null;
        const full = days.filter(day=>meals.slice(0,3).every(meal=>has(meal,day))).length;
        return {value:full, unit:full===1?'day':'days', when:'with all 3 main meals', rows:meals.map(label=>({label, cells:days.map(day=>has(label,day)?1:day===food.today || day<first?null:0)}))};
      }}
  ]],
  ['What you enter',[
    {id:'hab-how', name:'How you log food, {days}', kind:'lanes', asks:DAYS, words:'entries saved foods macros filled in missing quick add',
      get({food,of}) {
        const saved = savedOf(food), items = food.recent(of.days), own = items.filter(item=>saved.has(idOf(item))).length, full = items.filter(item=>!saved.has(idOf(item)) && whole(item)).length;
        const all = [own,full,items.length-own-full], texts = percents(all);
        return items.length?{full:items.length, rows:['In My foods','Other, with macros','Other, macro gaps'].map((name,i)=>({name, value:all[i], text:texts[i]})), note:entries(items.length)}:food.log.length?noFoodIn(of.days+' days'):null;
      }},
    {id:'hab-richer', name:'Nutrients filled in per food, 12 weeks', kind:'pins', words:'how detailed entries vitamins minerals micronutrients complete',
      get({food}) {
        const points = weeksOf(food,12).map(({days},i)=>{ const items = days.flatMap(food.itemsOn); return {value:items.length?add(items,item=>nutrients.filter(key=>item[key]!=null).length)/items.length:null, now:i===11}; });
        const last = points.findLastIndex(p=>p.value!=null);
        return last<0?food.log.length?noFoodIn('12 weeks'):null:{value:beside(points[last].value,nutrients.length), unit:'of '+nutrients.length, when:last===11?'this week':last===10?'last week':11-last+' weeks ago', least:nutrients.length, points};
      }},
    {id:'hab-names', name:'Logged names that look like one food', kind:'list', words:'mixed spelling duplicates twice under two different',
      get({food,size}) {
        const same = [...groupBy([...tally(food.recent(90).filter(named)).values()],f=>plain(f.name))].filter(([id,list])=>id && list.length>1).map(([,list])=>list.sort((a,b)=>b.n-a.n)).sort((a,b)=>add(b,f=>f.n)-add(a,f=>f.n));
        if (!food.recent(90).length) return food.log.length?noFoodIn('90 days'):null;
        return same.length?{rows:same.map(list=>{ const each = list.map(f=>f.n).join(' + '); return [together(list.map(f=>f.name),size),size[0]<4?null:each.length>16?show(add(list,f=>f.n)):each]; }), when:size[0]<4?'90 days':'entries, 90 days'}:{none:'No names that look alike'};
      }}
  ]]
]];
