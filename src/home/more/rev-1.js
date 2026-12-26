// A look back over food and training together: yesterday, the last days and weeks, and what changed or repeats in them.
import {add, count, date, dateOf, dayName, daysBetween, exact, macros, mean, percent, range, shift, show, spread, unitOf, weekday} from '../tools.js';

const FOUR = ['Calories',...macros], DAYS = {days:[7,30,90]};
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
// Beside a count there is only room for the first word: Upper +1
const firstWord = text=>{ const word = text.split(/\s/)[0]; return word.length>5?cut(word,4):word; };
const narrow = size=>size[0]<4;
const signed = n=>{ const size = Math.abs(exact(n)); return (size?n>0?'+':'−':'')+(size && size<1?show(size):show(Math.round(size)))+'%'; };
const change = (now,then)=>(now-then)/then*100;
const known = list=>list.filter(n=>n!=null);
// Calories, protein and workout
const listed = words=>{ const text = words.join(', ').replace(/, (?=[^,]*$)/,' and ').toLowerCase(); return text[0].toUpperCase()+text.slice(1); };
const goalOf = (food,key)=>food.goal(key)>0;
const nothing = (food,train)=>!food.days().length && !train.first;
const idOf = item=>item.name.trim().toLowerCase();
const named = item=>item.name && item.name.trim() && item.name!=='Quick add';
const minutes = facts=>Math.round(add(facts,f=>f.time)) || null;
const startOf = (train,day)=>shift(train.week,Math.floor(daysBetween(train.week,day)/7)*7);
const stretch = (from,to,today)=>from===to?date(from,today):from.slice(0,7)===to.slice(0,7) && to.slice(0,4)===today.slice(0,4)?dayName(from)+'–'+(+to.slice(8)):dayName(from)+' – '+date(to,today);

// The workouts of a weekly plan by weekday. The plan has no date of its own: it counts from the first workout done with it.
const weekly = train=>{
  const plan = train.plan;
  if (!plan || plan.type==='num') return null;
  const days = plan.days.filter(d=>!d.rest && d.ex.length), from = train.log.find(w=>w.plan===plan.id)?.date || train.today;
  return days.some(d=>d.day!=null)?{on:day=>day<from?[]:days.filter(d=>d.day===dateOf(day).getDay())}:null;
};
// Done on another day of the same week, a planned workout is still done.
const doneInWeek = (train,from)=>{ const did = new Set(train.between(startOf(train,from),train.today).map(f=>f.w.day+startOf(train,f.date))); return (d,day)=>did.has(d.id+startOf(train,day)); };

// The figures of a week or of seven days. Food is an average of the days that have it, at least three, training a total.
const nutrient = key=>({name:key+' a day', short:key, unit:unitOf(key), per:'a day', get:({food},from)=>{ const {value,days} = food.average(key,range(shift(from,6),7)); return days>2?value:null; }});
const total = (measure,name,short=name)=>({name, short, unit:'', per:'a week', get:({train},from)=>train.first && from>=train.first?train.total(measure,from,shift(from,6)):null});
const [KCAL,PROTEIN] = FOUR.map(nutrient), WORKOUTS = total('workouts','Workouts'), SETS = total('sets','Sets');
// The start of each of the last n full weeks, last week at the end.
const fullWeeks = (train,n)=>train.weeks(n+1).slice(0,-1);

// Every day with food or a workout, in order.
const activeDays = (food,train)=>[...new Set([...food.days(),...train.log.map(w=>w.date)])].sort();

export default ['Overview',[
  ['Your weeks and days',[
    {id:'rev-offgoal', name:'Yesterday against your goals', kind:'swing', words:'over under calories protein carbs fat percent difference',
      get({food}) {
        const day = shift(food.today,-1);
        if (!food.itemsOn(day).length) return food.days().length?{none:'No food logged yesterday'}:null;
        const off = FOUR.map(key=>{ const n = food.amount(key,day); return n==null || !goalOf(food,key)?null:change(n,food.goal(key)); }), first = off.findIndex(n=>n!=null);
        return first<0?{none:FOUR.some(key=>goalOf(food,key))?'Not known for yesterday':'Set a calorie or macro goal'}:{value:signed(off[first]), unit:FOUR[first].toLowerCase(), when:'yesterday', points:off.map((value,i)=>({value, now:i===first, label:['kcal','Prot.','Carbs','Fat'][i]}))};
      }},
    {id:'rev-stoodout', name:'What stood out yesterday', kind:'text', train:true, words:'unusual out of the ordinary different than normal',
      get({food,train,size}) {
        const day = shift(food.today,-1), before = range(shift(day,-1),30);
        if (nothing(food,train)) return null;
        if (!food.itemsOn(day).length && !train.between(day,day).length) return {none:'Nothing logged yesterday'};
        const by = new Map();
        for (const f of train.between(before[0],day)) by.set(f.date,[...(by.get(f.date)||[]),f]);
        const training = of=>one=>by.has(one)?of(by.get(one)) || null:null;
        const all = [...[...FOUR,'Sodium'].map(key=>[key,unitOf(key),one=>food.amount(key,one)]),['Sets','',training(list=>add(list,f=>f.sets))],['Workout','min',training(minutes)]]
          .map(([name,unit,of])=>({name, unit, now:of(day), then:known(before.map(of))})).filter(one=>one.now!=null && one.then.length>9);
        if (!all.length) return {none:'Needs 10 days to compare with'};
        // The same amount every day has no spread. Then a twentieth of it takes its place.
        const far = all.map(one=>{ const usual = mean(one.then); return {...one, usual, off:Math.abs(one.now-usual)/(spread(one.then) || usual*.05 || 1)}; }).sort((a,b)=>b.off-a.off)[0];
        if (!(far.off>1)) return {title:'An ordinary day', note:'as usual'};
        const unit = far.unit?' '+far.unit:'', usual = 'usually '+show(far.usual);
        return size[0]>2?{title:far.name+': '+show(far.now)+unit, note:usual+unit}:{title:far.name+' '+show(far.now)+(far.name==='Calories'?'':unit), name:'Stood out yesterday, '+usual+unit};
      }}
  ]],
  ['Days and goals',[
    {id:'rev-weeklook', name:'Your days in one look', kind:'table', train:true, words:'week overview diary calories protein workout each day',
      get({food,train,size}) {
        const n = size[1]>2?7:4, days = range(food.today,n).reverse();
        if (nothing(food,train)) return null;
        const rows = days.map(day=>{ const did = train.workoutsOn(day), grams = food.amount('Protein',day), name = did[0]?.name.trim() || 'Workout';
          return [day===food.today?'Today':weekday(day), food.amount('Calories',day), grams==null?null:show(grams)+' g', did.length>1?firstWord(name)+' +'+(did.length-1):did.length?cut(name,16):null]; });
        return rows.some(row=>row.slice(1).some(cell=>cell!=null))?{head:['Day','kcal','Protein','Workout'], rows, when:'last '+n+' days'}:{none:'Nothing logged in '+n+' days'};
      }},
    {id:'rev-card', name:'Report card, {days}', kind:'rows', asks:DAYS, train:true, words:'goals met calories protein carbs fat planned workouts score review',
      get({food,train,of}) {
        const first = food.days()[0], from = shift(food.today,-of.days), late = first>from, days = first?range(shift(food.today,-1),of.days).filter(day=>day>=first):[];
        if (!first) return null;
        if (days.length<3) return {none:'Needs 3 finished days'};
        const row = (name,met,all)=>({name, value:all?met/all:null, text:all?show(met)+' of '+show(all):'—'}), full = days.filter(day=>food.itemsOn(day).length), keys = FOUR.filter(key=>goalOf(food,key)), near = keys.filter(key=>key!=='Protein');
        // A day without food is not met. A day with food that has no amount entered cannot be judged.
        const goals = keys.map(key=>{ const judged = full.filter(day=>food.amount(key,day)!=null); return row(key,judged.filter(day=>food.met(key,food.amount(key,day))).length,(judged.length || !full.length) && judged.length+days.length-full.length); });
        const plan = weekly(train), did = plan && doneInWeek(train,days[0]), planned = plan?days.flatMap(day=>plan.on(day).map(d=>did(d,day))):[];
        return {full:1, rows:[row('Food logged',full.length,days.length),...goals,...(planned.length?[row('Planned workouts',planned.filter(Boolean).length,planned.length)]:[])], ...(near.length?{note:near.join(', ').toLowerCase()+' ±10%'}:{}), ...(late?{name:'Report card since '+date(first,food.today)}:{})};
      }},
    {id:'rev-perfect', name:'Calories, protein and workout met', kind:'month', train:true, words:'perfect days everything went right goals calendar this month',
      get({food,train}) {
        const keys = ['Calories','Protein'].filter(key=>goalOf(food,key)), plan = weekly(train), first = food.today.slice(0,8)+'01';
        if (!food.days().length) return null;
        if (!keys.length) return {none:'Set a calorie or protein goal'};
        const judge = day=>{
          if (!food.itemsOn(day).length) return null;
          const did = new Set(train.workoutsOn(day).map(w=>w.day)), checks = [...keys.map(key=>{ const n = food.amount(key,day); return n==null?null:food.met(key,n); }),...(plan?plan.on(day).map(d=>did.has(d.id)):[])];
          return checks.every(Boolean)?1:day===food.today || !checks.includes(false)?null:0;
        };
        const days = new Map(range(food.today,daysBetween(first,food.today)+1).map(day=>[day,judge(day)])), n = [...days.values()].filter(Boolean).length;
        return {value:n, unit:n===1?'day':'days', day:day=>days.get(day) ?? null, name:listed([...keys,...(plan?['workout']:[])])+' met'};
      }},
    {id:'rev-checksweek', name:'Calorie, protein and workout goals met', kind:'bars', train:true, words:'each week share of daily checks planned calories 12 weeks',
      get({food,train}) {
        const first = food.days()[0], keys = ['Calories','Protein'].filter(key=>goalOf(food,key)), plan = weekly(train), weeks = train.weeks(12);
        if (!first) return null;
        if (!keys.length) return {none:'Set a calorie or protein goal'};
        const did = plan && doneInWeek(train,weeks[0]);
        const shares = weeks.map(start=>{
          const checks = range(shift(start,6),7).filter(day=>day>=first && day<food.today).flatMap(day=>[
            ...keys.map(key=>{ const n = food.amount(key,day); return n!=null?food.met(key,n):food.itemsOn(day).length?null:false; }),...(plan?plan.on(day).map(d=>did(d,day)):[])]).filter(met=>met!==null);
          return checks.length?checks.filter(Boolean).length/checks.length*100:null;
        });
        const last = shares.findLastIndex(n=>n!=null), parts = [...keys.map(key=>key==='Calories'?'calorie':key),...(plan?['workout']:[])], name = listed(parts)+(parts.length>1?' goals met':' goal met');
        if (last<10) return {none:'Needs a finished day', name};
        if (!shares.some(n=>n>0)) return {none:'No goal met in 12 weeks', name};
        return {value:shares[last]?percent(shares[last]):'0%', when:last===11?'this week':'last week', least:100, points:shares.map((value,i)=>({value, now:i===last})), name};
      }},
    {id:'rev-together', name:'Goals you meet together, 30 days', kind:'list', words:'pairs calories protein carbs fat both same day',
      get({food,size}) {
        const keys = FOUR.filter(key=>goalOf(food,key)), days = food.finished(30).filter(day=>food.itemsOn(day).length);
        if (!food.days().length) return null;
        if (keys.length<2) return {none:'Set two goals to compare'};
        if (days.length<10) return {none:'Needs 10 days with food'};
        const met = new Map(keys.map(key=>[key,days.map(day=>{ const n = food.amount(key,day); return n==null?null:food.met(key,n); })])), pairs = [];
        let judged = false;
        keys.forEach((a,i)=>keys.slice(i+1).forEach(b=>{
          const both = days.map((_,k)=>[met.get(a)[k],met.get(b)[k]]).filter(pair=>!pair.includes(null)), one = both.filter(([x,y])=>x || y).length, all = both.filter(([x,y])=>x && y).length;
          if (both.length>9 && one) pairs.push({name:(narrow(size) && a==='Calories'?'kcal':a)+', '+b.toLowerCase(), all, one, share:all/one}); else if (both.length>9) judged = true;
        }));
        if (!pairs.length) return {none:judged?'No goal met in 30 days':'Needs 10 days with macros'};
        return {rows:pairs.sort((a,b)=>b.share-a.share || b.all-a.all).map(p=>[p.name,show(p.all)+(narrow(size)?'/':' of ')+show(p.one)]), when:'of days with either'};
      }}
  ]],
  ['Changes and habits',[
    {id:'rev-changed', name:'What changed most in 7 days', kind:'list', train:true, words:'this week last week difference compare biggest percent',
      get({food,train,size}) {
        const now = shift(food.today,-7), then = shift(food.today,-14), foods = [], training = [];
        if (nothing(food,train)) return null;
        for (const key of FOUR) { const [a,b] = [now,then].map(from=>food.average(key,range(shift(from,6),7))); if (a.days>2 && b.days>2) foods.push([(narrow(size) && key==='Calories'?'kcal':key)+' a day',a.value,b.value]); }
        for (const [measure,name] of [['workouts','Workouts'],['sets','Sets'],['volume','Volume'],['time',narrow(size)?'Workout min':'Workout time'],['cardio','Cardio time']]) training.push([name,...[now,then].map(from=>train.total(measure,from,shift(from,6)))]);
        const both = [...foods,...training].filter(([,a,b])=>a>0 && b>0).map(([name,a,b])=>[name,change(a,b)]);
        if (!both.length) return {none:'Needs two weeks with entries'};
        const rows = both.filter(([,n])=>Math.abs(n)>=1).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
        return rows.length?{rows:rows.map(([name,n])=>[name,signed(n)]), when:'vs 7 days before'}:{none:'Nothing changed by 1% or more'};
      }},
    {id:'rev-turning', name:'Biggest change in 12 weeks', kind:'text', train:true, words:'when things last changed turning point shift calories protein workouts sets',
      get({food,train,size}) {
        const weeks = fullWeeks(train,12), found = [];
        if (nothing(food,train)) return null;
        for (const one of [KCAL,PROTEIN,WORKOUTS,SETS]) {
          const values = weeks.map(from=>one.get({food,train},from));
          for (let i=4;i<9;i++) { const before = values.slice(i-4,i), after = values.slice(i,i+4); if (![...before,...after].includes(null) && mean(before)>0) found.push({one, start:weeks[i], a:mean(before), b:mean(after), by:change(mean(after),mean(before))}); }
        }
        if (!found.length) return {none:'Needs 8 weeks with entries'};
        const top = found.reduce((a,b)=>Math.abs(b.by)>=Math.abs(a.by)?b:a), from = 'from '+dayName(top.start);
        if (Math.abs(top.by)<10) return {title:'No big change', note:'all under 10%'};
        return size[0]>2?{title:top.one.short+': '+show(top.a)+' to '+show(top.b)+(top.one.unit==='g'?' g ':' ')+top.one.per, note:from}:{title:top.one.short+' '+signed(top.by), name:'Biggest change in 12 weeks, '+from};
      }},
    {id:'rev-rising', name:'Rising and falling week by week', kind:'list', train:true, words:'trend direction up down in a row calories protein sets volume cardio',
      get({food,train,size}) {
        const weeks = fullWeeks(train,52).reverse(), rows = [];
        if (nothing(food,train)) return null;
        let compared = false;
        for (const one of [KCAL,PROTEIN,WORKOUTS,SETS,total('volume','Volume'),total('cardio','Cardio time','Cardio')]) {
          const value = i=>i<weeks.length?one.get({food,train},weeks[i]):null;
          const step = i=>{ const now = value(i), before = value(i+1); return now==null || before==null?null:Math.sign(exact(now-before)); }, way = step(0);
          let n = way?1:0;
          while (way && step(n)===way) n++;
          if (way!=null && step(1)!=null) compared = true;
          if (n>1) rows.push([narrow(size)?one.short:one.name,(way>0?'up ':'down ')+n+(narrow(size)?'':' weeks'),n]);
        }
        if (!rows.length) return {none:compared?'No clear direction':'Needs 3 full weeks'};
        return {rows:rows.sort((a,b)=>b[2]-a[2]).map(([name,text])=>[name,text]), when:narrow(size)?'weeks in a row':'up to last week'};
      }},
    {id:'rev-steady', name:'What you keep steadiest', kind:'rows', train:true, words:'consistent typical swing variation average calories protein sets length',
      get({food,train}) {
        const days = food.finished(30), did = train.between(days[0],days.at(-1));
        if (nothing(food,train)) return null;
        const rows = [...FOUR.map(key=>[key+' a day',known(days.map(day=>food.amount(key,day)))]),['Sets a workout',did.map(f=>f.sets).filter(Boolean)],['Workout length',did.map(f=>f.time).filter(Boolean)]]
          .filter(([,list])=>list.length>4 && mean(list)>0).map(([name,list])=>{ const usual = mean(list); return {name, value:mean(list.map(n=>Math.abs(n-usual)))/usual*100}; }).sort((a,b)=>a.value-b.value);
        if (rows.length<2) return {none:rows.length?'Nothing to compare it with yet':'Needs 5 days or workouts'};
        return {rows:rows.map(row=>({...row, text:row.value?(row.value<.5?'':'±')+percent(row.value):'0%'})), note:'typical swing, 30 days'};
      }},
    {id:'rev-likeweek', name:'The past week most like last week', kind:'table', train:true, words:'similar repeat compare weeks calories protein workouts sets',
      get({food,train}) {
        const first = food.days()[0];
        if (nothing(food,train)) return null;
        const weekOf = start=>{ const days = range(shift(start,6),7); return {start, enough:days.filter(day=>food.itemsOn(day).length).length>3 && train.total('workouts',start,shift(start,6))>0, values:[...['Calories','Protein'].map(key=>food.average(key,days).value),...['workouts','sets'].map(key=>train.total(key,start,shift(start,6)))]}; };
        const last = weekOf(shift(train.week,-7)), weeks = [];
        if (!last.enough) return {none:'Too little logged last week'};
        for (let start=shift(train.week,-14);start>=first;start=shift(start,-7)) { const one = weekOf(start); if (one.enough) weeks.push(one); }
        const use = [0,1,2,3].filter(i=>last.values[i]>0), fits = weeks.filter(week=>use.every(i=>week.values[i]!=null));
        if (fits.length<4) return {none:'Needs 4 earlier full weeks'};
        const off = week=>exact(add(use,i=>Math.abs(week.values[i]-last.values[i])/last.values[i])), best = fits.reduce((a,b)=>off(b)<off(a)?b:a), day = date(best.start,food.today);
        const text = (n,i)=>n==null?null:show(n)+(i===1?' g':'');
        return {head:['Week','Last week',day.includes(',')?day:'From '+day], rows:['Calories','Protein','Workouts','Sets'].map((name,i)=>[name,text(last.values[i],i),text(best.values[i],i)]), when:'food per day'};
      }}
  ]],
  ['New, stopped and ahead',[
    {id:'rev-firsts', name:'New for you this week', kind:'list', train:true, words:'first time foods exercises tried',
      get({food,train}) {
        const week = train.week, start = [food.days()[0],train.first].filter(Boolean).sort()[0], by = new Map();
        if (!start) return null;
        if (start>=week) return {none:'Everything is new this week'};
        for (const item of food.log) if (item.date<=food.today && named(item)) { const id = idOf(item), one = by.get(id); if (!one || item.date<one.day) by.set(id,{name:item.name.trim(),day:item.date}); }
        const foods = [...by.values()].filter(one=>one.day>=week), lifts = train.done().filter(one=>!one.e.gone && one.sessions[0].date>=week).map(one=>({name:one.name,day:one.sessions[0].date}));
        const parts = [[foods.length,'food'],[lifts.length,'exercise']].filter(([n])=>n).map(([n,word])=>count(n,word));
        return parts.length?{rows:[...lifts,...foods].sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0).map(one=>[one.name,one.day===food.today?'Today':weekday(one.day)]), when:parts.join(', ')}:{none:'Nothing new this week'};
      }},
    {id:'rev-dropped', name:'Foods and exercises you stopped', kind:'list', train:true, words:'not any more dropped forgotten no longer last time',
      get({food,train}) {
        const recent = shift(food.today,-29), from = shift(food.today,-89), start = [food.days()[0],train.first].filter(Boolean).sort()[0], by = new Map();
        if (!start) return null;
        if (start>shift(food.today,-60)) return {none:'Needs 60 days of entries'};
        for (const item of food.log) if (item.date>=from && item.date<=food.today && named(item)) {
          const id = idOf(item), one = by.get(id) || {name:'',days:new Set(),last:'',least:4};
          if (item.date<recent) one.days.add(item.date);
          if (item.date>=one.last) { one.last = item.date; one.name = item.name.trim(); }
          by.set(id,one);
        }
        for (const {name,e,sessions} of train.done()) if (!e.gone) by.set(e,{name, days:new Set(sessions.map(s=>s.date).filter(day=>day>=from && day<recent)), last:sessions.at(-1).date, least:3});
        const often = [...by.values()].filter(one=>one.days.size>=one.least), rows = often.filter(one=>one.last<recent).sort((a,b)=>b.days.size-a.days.size || (a.last<b.last?1:-1));
        return rows.length?{rows:rows.map(one=>[one.name,dayName(one.last)]), when:'last time'}:{none:often.length?'None stopped in 30 days':'No regular foods or exercises'};
      }},
    {id:'rev-sincebreak', name:'Since your last break', kind:'facts', train:true, words:'pause gap comeback days off return',
      get({food,train}) {
        const {today} = food, days = activeDays(food,train);
        if (!days.length) return null;
        const last = days.at(-1), now = daysBetween(last,today)-1;
        if (now>2) return {name:'Your break right now', cells:[[now,'days','So far'],...[['Last food',food.days().at(-1)],['Last workout',train.log.at(-1)?.date]].map(([label,day])=>[day?dayName(day):null,undefined,label])], note:'since '+date(shift(last,1),today)};
        let i = days.length-1;
        while (i && daysBetween(days[i-1],days[i])<4) i--;
        const back = days[i], long = daysBetween(back,today)+1, since = [[long,undefined,'Days'],[food.days().filter(day=>day>=back).length,undefined,'Food days'],[train.between(back,today).length,undefined,'Workouts']];
        if (!i) return {name:'Since your first entry', cells:since, note:'no break of 3 days'};
        return {cells:[[daysBetween(days[i-1],back)-1,'days','Break'],...since], note:stretch(shift(days[i-1],1),shift(back,-1),today)};
      }},
    {id:'rev-monthnum', name:'Last month in numbers', kind:'facts', train:true, words:'monthly recap calories workouts volume weight lifted records',
      get({food,train}) {
        const to = shift(food.today.slice(0,8)+'01',-1), from = to.slice(0,8)+'01', month = dayName(to,{month:'long'}), done = train.between(from,to);
        if (nothing(food,train)) return null;
        const {value,days} = food.average('Calories',range(to,+to.slice(8)));
        if (!days && !done.length) return {none:'Nothing logged in '+month};
        const heaviest = list=>list.reduce((top,s)=>Math.max(top,...s.sets.map(set=>set.r>0 && set.w || 0)),0), trained = train.first && train.first<=to;
        const records = train.done().filter(({sessions})=>{ const before = heaviest(sessions.filter(s=>s.date<from)); return before>0 && heaviest(sessions.filter(s=>s.date>=from && s.date<=to))>before; }).length;
        return {cells:[[value,undefined,'kcal a day'],[trained?done.length:null,undefined,'workouts'],[trained?train.total('volume',from,to):null,undefined,'kg lifted'],[trained && train.first<from?records:null,undefined,'weight PRs']], note:month};
      }}
  ]]
]];
