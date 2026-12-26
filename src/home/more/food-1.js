// Which foods come up, how often they come back and what they bring.
import {count, dayName, daysBetween, macros, mean, meals, nutrients, percent, shift, show, unitOf, weekDates, weekday, letter} from '../tools.js';

// Every named food up to today. Days are counted back from today: 0 is today, 1 yesterday.
const known = new WeakMap();
function foodsOf(food) {
  if (known.has(food)) return known.get(food);
  const back = new Map(food.days().map(day=>[day,daysBetween(day,food.today)])), by = new Map();
  for (const item of food.log) {
    const n = back.get(item.date), name = item.name?.trim();
    if (n===undefined || !name || name==='Quick add') continue;
    const id = name.toLowerCase();
    if (!by.has(id)) by.set(id,{entries:[]});
    const one = by.get(id);
    one.name = name;
    one.entries.push({n,item});
  }
  for (const one of by.values()) one.days = [...new Set(one.entries.map(e=>e.n))].sort((a,b)=>a-b);
  const logged = [...back.values()].sort((a,b)=>a-b);
  const got = {by, foods:[...by.values()], logged, first:logged.at(-1) ?? -1};
  known.set(food,got);
  return got;
}
const between = (days,from,to)=>days.filter(n=>n>=from && n<=to);
const none = (food,text)=>food.log.length?{none:text}:null;
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;
const days30 = {days:[30,14,60,90]};

// How many different foods there were up to each day of a stretch, the oldest day first.
function running({foods,first},from,n) {
  const fresh = Array(n).fill(0);
  for (const {days} of foods) { const own = between(days,from,from+n-1); if (own.length) fresh[from+n-1-own.at(-1)]++; }
  let all = 0;
  return fresh.map((more,i)=>({value:from+n-1-i>first?null:all+=more}));
}
// The 28 days in which a food was eaten on the most days. The latest one if there are several.
function fullest(days) {
  let best = {eaten:0};
  for (let i=0,j=0;i<days.length;i++) {
    while (j<days.length && days[j]<days[i]+28) j++;
    if (j-i>best.eaten) best = {eaten:j-i, last:days[i], first:days[j-1]};
  }
  return best;
}
const monthName = (food,n)=>dayName(shift(food.today,-n),{month:'short'});

export default ['Foods',[
  ['Variety and repeats',[
    {id:'food-variety', name:'Different foods, {days}', kind:'line', asks:days30, words:'variety unique new',
      get({food,of:{days},size}) {
        const all = foodsOf(food), points = running(all,0,days), value = points.at(-1).value;
        if (!value) return none(food,'No named foods in '+days+' days');
        const before = all.first>=days*2-1?running(all,days,days):[], was = before.at(-1)?.value;
        return {value, unit:value===1?'food':'foods', points, ...(was?{before, when:size[0]>2?was+' in the '+days+' days before':'before: '+was}:{})};
      }},
    {id:'food-repeats', name:'Same foods as the day before', kind:'bars', words:'repeat again share variety',
      get({food,size}) {
        const wide = size[0]>2, on = Array.from({length:15},()=>new Set());
        for (const one of foodsOf(food).foods) for (const n of between(one.days,0,14)) on[n].add(one);
        const points = Array.from({length:14},(_,i)=>{
          const n = 13-i, [now,was] = [on[n],on[n+1]];
          return {value:now.size && was.size?[...now].filter(one=>was.has(one)).length/now.size:null, now:n===0, ...(wide?{label:letter(shift(food.today,-n))}:{})};
        });
        const over = points.slice(0,-1).map(p=>p.value).filter(v=>v!=null);
        if (over.length<3) return none(food,'Too few days in a row logged');
        if (!points.some(p=>p.value>0)) return {none:'No food two days in a row'};
        return {value:percent(mean(over)*100), when:wide?'average, past 13 days':'average, 13 days', points, least:1};
      }},
    {id:'food-stuck', name:'New foods eaten on 3+ days in a month', kind:'ring', words:'stuck kept tried again share',
      get({food}) {
        // In the first 30 days of the log every food is new, so those do not count.
        const {foods,first} = foodsOf(food), from = Math.min(120,first-30), fresh = foods.filter(one=>one.days.at(-1)>=31 && one.days.at(-1)<=from);
        if (from<60 || fresh.length<3) return null;
        const again = fresh.filter(({days})=>between(days,days.at(-1)-30,days.at(-1)-1).length>=2).length;
        return {share:again/fresh.length, value:again+' of '+fresh.length, note:'new '+monthName(food,from)+'–'+monthName(food,31)};
      }}
  ]],
  ['Habits',[
    {id:'food-weekly', name:'Foods you eat most weeks', kind:'list', words:'weekly every staples regulars habit',
      get({food}) {
        const {foods,logged,first} = foodsOf(food), now = daysBetween(weekDates(food.today,food.weekStart)[0],food.today);
        const weeks = days=>new Set(between(days,now+1,now+56).map(n=>Math.floor((n-now-1)/7))).size;
        const total = weeks(logged), span = Math.min(8,Math.ceil((first-now)/7));
        if (total<3) return none(food,'Needs 3 of the last 8 weeks logged');
        const rows = foods.map(one=>({...one,n:weeks(one.days)})).filter(one=>one.n>total/2).sort((a,b)=>b.n-a.n || b.days.length-a.days.length);
        return rows.length?{rows:rows.map(one=>[one.name,one.n+' of '+total]), when:total===span?'last '+span+' full weeks':'logged '+total+' of '+span+' weeks'}:{none:'No food in most weeks'};
      }},
    {id:'food-due', name:'Foods you usually have by now', kind:'list', words:'overdue due missing gap habit',
      get({food,size}) {
        const {foods,logged} = foodsOf(food);
        if (logged[0]>2) return {none:'No food logged in 3 days'};
        const often = foods.map(one=>({name:one.name,days:between(one.days,0,89)})).filter(one=>one.days.length>=5);
        if (!often.length) return none(food,'No food on 5 days in 90 days');
        // Of an even number of gaps the longer of the two in the middle, so it is always a whole number of days.
        const late = often.map(({name,days})=>{ const gaps = days.slice(1).map((n,i)=>n-days[i]).sort((a,b)=>a-b); return {name, since:days[0], usual:gaps[gaps.length>>1]}; })
          .filter(one=>one.since>one.usual && one.since<=30).sort((a,b)=>b.since/b.usual-a.since/a.usual);
        return late.length?{rows:late.map(one=>[one.name,size[0]>2?one.since+' d, usual '+one.usual+' d':count(one.since,'day')]), when:'since last time'}:{none:'Nothing is overdue'};
      }},
    {id:'food-weekday', name:'Food that stands out by weekday', kind:'list', words:'typical monday friday sunday habit',
      get({food,size}) {
        const {foods,logged,first} = foodsOf(food), all = between(logged,1,84), on = (days,k)=>days.filter(n=>n%7===k).length;
        const recent = foods.map(one=>({name:one.name,days:between(one.days,1,84)})).filter(one=>one.days.length>=3);
        // Four rows start with today, the tall size has the whole week.
        const week = size[1]>2?weekDates(food.today,food.weekStart):Array.from({length:7},(_,i)=>shift(food.today,i));
        const best = week.map(day=>{
          const k = (daysBetween(day,food.today)+7)%7, here = on(all,k), rest = all.length-here;
          let top = null;
          if (rest) for (const {name,days} of recent) {
            const n = on(days,k), more = n/here-(days.length-n)/rest;
            // Less than 10 points above the other days is no difference to speak of.
            if (n>=3 && more>=.1 && (!top || more>top.more)) top = {name,n,more};
          }
          return [weekday(day)+': '+(top?top.name:'—'),top && top.n+(size[0]>2?' of ':'/')+here];
        });
        return best.some(([,value])=>value)?{rows:best, when:Math.min(12,Math.ceil(first/7))+' weeks'}:none(food,'No food stands out by weekday');
      }}
  ]],
  ['Changes over time',[
    {id:'food-updown', name:'Foods you eat more or less', kind:'list', words:'change rising falling trend often',
      get({food,size}) {
        const {foods,logged,first} = foodsOf(food), was = between(logged,31,60).length, now = between(logged,1,30).length;
        if (first<60) return none(food,'Needs 60 days of history');
        // With fewer days logged on one side every food would seem to change.
        if (Math.min(was,now)<10 || Math.min(was,now)<Math.max(was,now)*.75) return {none:'Too few days logged to compare'};
        const all = foods.map(one=>({name:one.name,now:between(one.days,1,30).length,was:between(one.days,31,60).length}))
          .filter(one=>one.now && one.was && one.now!==one.was).map(one=>({...one,more:one.now-one.was})).sort((a,b)=>b.more-a.more);
        if (!all.length) return {none:'No food in both periods changed'};
        const room = size[1]>2?8:4, up = all.filter(one=>one.more>0), down = all.filter(one=>one.more<0);
        const ups = Math.min(up.length,Math.max(room/2,room-down.length)), downs = Math.min(down.length,room-ups);
        return {rows:[...up.slice(0,ups),...down.slice(down.length-downs)].map(one=>[one.name,(one.more>0?'+':'−')+(size[0]>2?count(Math.abs(one.more),'day'):Math.abs(one.more)+' d')]), total:all.length, when:size[0]>2?'30 days vs 30 before':'vs 30 days before'};
      }},
    {id:'food-back', name:'Foods back after a long break', kind:'list', words:'came return again rediscovered',
      get({food,size}) {
        const {foods,logged,first} = foodsOf(food), rows = [];
        if (first<60) return none(food,'Needs 60 days of history');
        for (const {name,days} of foods) for (let i=0;days[i]<14 && i<days.length-1;i++) {
          const gap = days[i+1]-days[i];
          // Food has to be logged in the break, or it was a break from logging.
          if (gap>=60 && between(logged,days[i]+1,days[i+1]-1).length>=30) rows.push([name,gap]);
        }
        return rows.length?{rows:rows.sort((a,b)=>b[1]-a[1]).map(([name,gap])=>[name,(size[0]>2?'after ':'')+gap+' days']), when:'last 14 days'}:{none:'None came back in 14 days'};
      }},
    {id:'food-phases', name:'Foods eaten mostly in one short phase', kind:'list', words:'phases time obsession stopped streak',
      get({food,size}) {
        const {foods,logged,first} = foodsOf(food);
        if (first<89) return none(food,'Needs 90 days of history');
        // Four weeks more than the year, or the end of an old habit would look like a phase. A food of the last four weeks may still go on.
        const year = between(logged,0,392);
        const rows = foods.map(({name,days})=>{ const own = between(days,0,392); return {name, all:own.length, ...fullest(own)}; })
          .filter(one=>one.all>=8 && one.eaten>=one.all*.8 && one.last>=28 && one.first<365 && year.length-between(year,one.last,one.first).length>=60).sort((a,b)=>a.last-b.last);
        return rows.length?{rows:rows.map(one=>{ const [from,to] = [monthName(food,one.first),monthName(food,one.last)]; return [one.name,(size[0]>2?one.eaten+' days, ':'')+(from===to?to:from+'–'+to)]; }), when:'last 365 days'}:{none:'No short phases in a year'};
      }},
    {id:'food-month', name:'Most eaten food each month', kind:'list', words:'food of the month favorite top monthly',
      get({food,size}) {
        const {foods,first} = foodsOf(food), months = [food.today.slice(0,7)], start = shift(food.today,-Math.max(0,first)).slice(0,7);
        while (months.length<6 && months.at(-1)>start) months.push(shift(months.at(-1)+'-01',-1).slice(0,7));
        const best = new Map();
        for (const {name,entries} of foods) {
          const own = new Map();
          for (const {n,item} of entries) { const month = item.date.slice(0,7); if (!own.has(month)) own.set(month,{name,days:new Set(),all:0,last:n}); const one = own.get(month); one.days.add(n); one.all++; one.last = Math.min(one.last,n); }
          for (const [month,one] of own) { const top = best.get(month); if (!top || (one.days.size-top.days.size || one.all-top.all || top.last-one.last)>0) best.set(month,one); }
        }
        if (!months.some(month=>best.has(month))) return none(food,'No named foods in 6 months');
        return {rows:months.map(month=>{ const one = best.get(month); return [dayName(month+'-01',{month:'short'})+': '+(one?one.name:'—'),one && (size[0]>2?count(one.days.size,'day'):one.days.size+' d')]; })};
      }}
  ]],
  ['Portions and combinations',[
    {id:'food-alone', name:'Foods eaten on their own', kind:'list', words:'alone single only meal',
      get({food}) {
        const {by} = foodsOf(food), together = new Map(), seen = new Map();
        for (const item of food.recent(90)) { const meal = item.date+item.meal; if (!together.has(meal)) together.set(meal,new Set()); together.get(meal).add((item.name || '').trim().toLowerCase()); }
        for (const ids of together.values()) for (const id of ids) if (by.has(id)) { const one = seen.get(id) || {id,all:0,alone:0}; one.all++; if (ids.size===1) one.alone++; seen.set(id,one); }
        const often = [...seen.values()].filter(one=>one.all>=4), rows = often.filter(one=>one.alone).sort((a,b)=>b.alone/b.all-a.alone/a.all || b.all-a.all);
        if (!often.length) return none(food,'No food in 4 meals in 90 days');
        return rows.length?{rows:rows.map(one=>[by.get(one.id).name,one.alone+' of '+one.all]), when:'meals, 90 days'}:{none:'None on its own in 90 days'};
      }},
    {id:'food-mealgrid', name:'Usual meal of each food', kind:'list', words:'breakfast lunch dinner snacks share which when',
      get({food,size}) {
        const rows = foodsOf(food).foods.map(one=>({name:one.name,own:one.entries.filter(e=>e.n<90)})).filter(one=>one.own.length>=3).sort((a,b)=>b.own.length-a.own.length).map(({name,own})=>{
          const [meal,n] = meals.map(meal=>[meal,own.filter(e=>e.item.meal===meal).length]).reduce((a,b)=>b[1]>a[1]?b:a);
          return [name,meal+(size[0]>2?' '+percent(n/own.length*100):'')];
        });
        return rows.length?{rows, when:'90 days'}:none(food,'No food logged 3 times in 90 days');
      }},
    {id:'food-dense', name:'Most {nutrient} per 100 calories', kind:'list', asks:{key:nutrients.slice(1)}, words:'dense density richest kcal',
      get({food,of:{key}}) {
        const rows = [];
        for (const {name,entries} of foodsOf(food).foods) {
          let amount = 0, energy = 0, n = 0;
          for (const e of entries) if (e.n<90 && e.item[key]!=null && e.item.Calories!=null) { amount += e.item[key]; energy += e.item.Calories; n++; }
          if (amount>0 && energy>=20*n) rows.push([name,amount/energy*100]);
        }
        return rows.length?{rows:rows.sort((a,b)=>b[1]-a[1]).map(([name,value])=>[name,show(value)+' '+unitOf(key)]), when:'90 days'}:none(food,'Nothing to compare in 90 days');
      }},
    {id:'food-brings', name:'Your top food’s share of the day', kind:'lanes', words:'most eaten calories protein carbs fat',
      get({food}) {
        const last = one=>between(one.days,1,30).length;
        const top = foodsOf(food).foods.map(one=>({...one,n:last(one),own:one.entries.filter(e=>e.n>=1 && e.n<=30)})).filter(one=>one.n>=3).sort((a,b)=>b.n-a.n || b.own.length-a.own.length)[0];
        if (!top) return none(food,'No food on 3 of the last 30 days');
        const rows = ['Calories',...macros].map(key=>{
          const by = new Map();
          for (const {item} of top.own) if (item[key]!=null) by.set(item.date,(by.get(item.date) || 0)+item[key]);
          const share = mean([...by].filter(([day])=>food.amount(key,day)>0).map(([day,own])=>own/food.amount(key,day)));
          return {name:key, value:share, text:share==null?'—':percent(share*100)};
        });
        return {name:'Share of the day: '+cut(top.name,20), rows, full:1, note:top.n+' of 30 days'};
      }}
  ]]
]];
