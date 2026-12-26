// Food and training looked at together: what is usual, last week next to this one, and how the goals went.
import {add, beside, count, dateOf, dayName, daysBetween, exact, groupBy, macros, mean, meals, median, MUS, percent, range, shift, show, typed, weekDates, weekday} from '../tools.js';

const FOUR = ['Calories',...macros], DAYS = {days:[30,7,90]};
const unit = key=>key==='Calories'?' kcal':' g', grams = key=>key==='Calories'?'':' g';
// One decimal, unless that would put it on the goal it is not at.
const tenth = (n,goal)=>{ const short = +n.toFixed(1); return short===goal || (short===0 && n>0)?beside(n,goal):show(short); };
const cut = text=>text.length>12?text.slice(0,10).trimEnd()+'…':text;
const signed = n=>(n>0?'+':n<0?'−':'')+show(Math.abs(n));
const thisWeek = food=>weekDates(food.today,food.weekStart)[0];
const daysOf = start=>range(shift(start,6),7);
// The starts of the last n full weeks, the oldest first.
const fullWeeks = (food,n)=>Array.from({length:n},(_,i)=>shift(thisWeek(food),7*(i-n)));
const firstOf = (food,train)=>[food.days()[0],train.first].filter(Boolean).sort()[0];
// From the week of a first day on. Without that day there are none.
const since = (starts,first)=>first?starts.filter(start=>shift(start,6)>=first):[];
const eaten = (food,days)=>days.filter(day=>food.itemsOn(day).length);
const hit = (food,key,day)=>food.met(key,food.amount(key,day));
// Calories near the goal and the protein goal reached. Without a protein amount only missed calories decide it.
const onGoal = (food,day)=>{ if (!food.itemsOn(day).length) return null; if (!hit(food,'Calories',day)) return false; return food.amount('Protein',day)==null?null:hit(food,'Protein',day); };
const judged = (food,days)=>days.map(day=>onGoal(food,day)).filter(good=>good!=null);
const yes = list=>list.filter(Boolean).length;
const sets = (train,from,to)=>add(train.between(from,to),fact=>fact.sets);
const foodName = item=>item.name.trim().toLowerCase();
const named = item=>item.name.trim() && item.name!=='Quick add';
const top = by=>[...by].reduce((best,one)=>!best || one[1]>best[1]?one:best,null);
const tally = (by,key,n=1)=>by.set(key,(by.get(key)||0)+n);
// The training days of a weekly plan. They are only due from the first workout that was done from it.
function weekly(train) {
  if (!train.plan || train.plan.type==='num') return null;
  const days = train.plan.days.filter(d=>!d.rest), ids = new Set(days.map(d=>d.id)), from = train.log.find(w=>ids.has(w.day))?.date;
  return {days, from, due:list=>from?list.filter(day=>day>=from).flatMap(day=>days.filter(d=>d.day===dateOf(day).getDay()).map(d=>({d,day}))):[]};
}
const doneIn = (train,from,to)=>new Set(train.between(from,to).map(fact=>fact.w.day));
const noProtein = (food,days)=>!days.some(day=>food.amount('Protein',day)!=null);
const NO_PROTEIN = {none:'No protein amounts logged'}, NONE = {none:'Nothing logged yet'};

export default ['Overview',[
  ['Your weeks and days',[
    {id:'rev-typday', name:'How this weekday usually goes', kind:'list', train:true, words:'today typical monday tuesday wednesday thursday friday saturday sunday median',
      get({food,train}) {
        const name = dayName(food.today,{weekday:'long'}), title = 'Your usual '+name, first = firstOf(food,train);
        if (!first) return NONE;
        const all = Array.from({length:8},(_,i)=>shift(food.today,-7*(i+1))), days = all.filter(day=>day>=first), gym = all.filter(day=>train.first && day>=train.first), rows = [];
        if (days.length<3) return {none:'Needs 3 earlier '+name+'s', name:title};
        for (const key of ['Calories','Protein']) { const known = days.map(day=>food.amount(key,day)).filter(n=>n!=null); if (known.length>2) rows.push([key,show(Math.round(median(known)))+unit(key)]); }
        if (gym.length>2) {
          const by = new Map(), done = gym.map(day=>train.workoutsOn(day));
          for (const w of done.flat()) if (w.name.trim()) tally(by,w.name.trim());
          const most = top(by);
          rows.push(['Trained',yes(done.map(list=>list.length))+' of '+gym.length]);
          if (most?.[1]>1) rows.push([most[0],count(most[1],'time')]);
        }
        return rows.length?{rows, when:'last '+days.length+' weeks', name:title}:{none:'Too little logged on '+name+'s', name:title};
      }},
    {id:'rev-fourweeks', name:'Four weeks side by side', kind:'table', train:true, words:'compare last month calories protein workouts sets each week',
      get({food,train}) {
        const first = firstOf(food,train), starts = since(fullWeeks(food,4),first).reverse();
        if (!first) return NONE;
        const rows = starts.map(start=>{
          const days = daysOf(start), [kcal,protein] = ['Calories','Protein'].map(key=>food.average(key,days).value), trained = train.first && days[6]>=train.first;
          return [dayName(start), kcal==null?null:show(Math.round(kcal)), protein==null?null:show(Math.round(protein))+' g', trained?train.between(start,days[6]).length+'×':null, trained?sets(train,start,days[6]):null];
        });
        return starts.some(start=>eaten(food,daysOf(start)).length || train.between(start,shift(start,6)).length)?{head:['Week of','kcal','Protein','Trained','Sets'], rows, when:'food is per day'}:{none:starts.length?'Nothing logged in 4 weeks':'Needs one full week'};
      }},
    {id:'rev-bestworst', name:'Best and worst week for your goals', kind:'table', train:true, words:'compare calories protein goal days side by side strongest weakest',
      get({food,train}) {
        const first = food.days()[0];
        if (!first) return {none:'No food logged yet'};
        const full = since(fullWeeks(food,12),first), weeks = full.map(start=>{ const good = judged(food,daysOf(start)); return {start, of:good.length, n:yes(good)}; }).filter(w=>w.of>2);
        if (full.length && noProtein(food,full.flatMap(daysOf))) return NO_PROTEIN;
        if (weeks.length<4) return {none:'Needs 4 weeks with 3 food days'};
        // Of two that are alike the later one is taken.
        const best = weeks.reduce((a,b)=>b.n>=a.n?b:a), worst = weeks.reduce((a,b)=>b.n<=a.n?b:a);
        if (best.n===worst.n) return {none:best.n?'As many goal days every week':'No goal days in '+weeks.length+' weeks'};
        const both = [best,worst].map(w=>({...w,days:daysOf(w.start)})), row = (name,of)=>[name,...both.map(of)], day = w=>dayName(w.start);
        const average = (key,w)=>{ const {value} = food.average(key,w.days); return value==null?null:show(Math.round(value))+unit(key); };
        return {head:['Week of','Best: '+day(best),'Worst: '+day(worst)], when:weeks.length+' weeks, food per day', rows:[
          row('Both goals',w=>w.n+' of '+w.of+' days'), row('Calories',w=>average('Calories',w)), row('Protein',w=>average('Protein',w)),
          row('Workouts',w=>train.first && w.days[6]>=train.first?train.between(w.start,w.days[6]).length:null),
          row('Foods eaten',w=>new Set(w.days.flatMap(food.itemsOn).filter(named).map(foodName)).size)]};
      }},
    {id:'rev-loggaps', name:'Gaps in your log, {days}', kind:'facts', asks:DAYS, train:true, words:'missing incomplete forgotten entries without macros duration empty sets',
      get({food,train,of}) {
        const first = food.days()[0], list = food.finished(of.days), facts = train.between(list[0],list.at(-1));
        if (!first && !train.first) return NONE;
        const days = first?list.filter(day=>day>=first):[], open = days.length>0, gym = train.first<food.today, items = days.flatMap(food.itemsOn);
        const empty = set=>['r','s','m','km','kc'].every(key=>!set[key]);
        const bare = days.length-eaten(food,days).length, cells = [
          [open?bare:null,open?bare===1?'day':'days':'','No food'],
          [open?items.filter(item=>macros.some(key=>item[key]==null)).length:null,open?'foods':'','Macro gap'],
          [gym?facts.filter(fact=>!fact.w.dur).length:null,'','No length'],
          [gym?add(facts,fact=>add(fact.done,one=>one.sets.filter(empty).length)):null,'','Empty sets']];
        return cells.every(([n])=>n==null)?{none:'No full day logged yet'}:cells.some(([n])=>n>0)?{cells}:{none:'Nothing missing'};
      }}
  ]],
  ['Last week and this one',[
    {id:'rev-weakspot', name:'Last week’s weak point, this week', kind:'lanes', train:true, words:'weakest goal lowest improve calories protein carbs fat workouts',
      get({food,train}) {
        const week = thisWeek(food), last = daysOf(shift(week,-7)), so = range(food.today,daysBetween(week,food.today)+1);
        if (eaten(food,last).length<3) return firstOf(food,train)?{none:'Not enough food logged last week'}:NONE;
        const rows = FOUR.map(key=>({key, met:yes(last.map(day=>hit(food,key,day))), of:last.filter(day=>food.amount(key,day)!=null).length})).filter(row=>row.of>2);
        const plan = weekly(train), due = plan?.due(last) || [], done = doneIn(train,last[0],last[6]);
        if (due.length) rows.push({key:'Workouts', met:yes(due.map(({d})=>done.has(d.id))), of:due.length});
        const weak = rows.reduce((a,b)=>b.met/b.of<a.met/a.of?b:a), {key} = weak, word = key==='Workouts'?' due':' days';
        if (weak.met===weak.of) return {none:'No weak point last week'};
        let met, of;
        if (key==='Workouts') {
          const now = doneIn(train,week,food.today), all = plan.due(daysOf(week));
          met = yes(all.map(({d})=>now.has(d.id)));
          of = all.filter(({d,day})=>day<food.today || now.has(d.id)).length;
        } else {
          const days = so.filter(day=>day<food.today?food.amount(key,day)!=null:hit(food,key,day));
          met = yes(days.map(day=>hit(food,key,day)));
          of = days.length;
        }
        return {name:'Weakest last week: '+(word===' due'?'workouts':key.toLowerCase().replace(/s$/,'')+' goal'), full:1, rows:[
          {name:'Last week', value:weak.met/weak.of, text:weak.met+' of '+weak.of+word, now:false},
          {name:'This week', value:of?met/of:null, text:of?met+' of '+of+(of===1 && word!==' due'?' day':word):'none yet'}]};
      }},
    {id:'rev-skipped', name:'Missing from last week’s log', kind:'list', train:true, words:'skipped missed left out planned workouts meals not done',
      get({food,train}) {
        if (!firstOf(food,train)) return NONE;
        const days = daysOf(shift(thisWeek(food),-7)), ate = eaten(food,days), before = eaten(food,range(shift(days[0],-1),28)), due = weekly(train)?.due(days) || [], done = doneIn(train,days[0],days[6]);
        if (!due.length && (!ate.length || before.length<7)) return {none:ate.length?'Too little to compare with':train.between(days[0],days[6]).length?'No food or weekly plan to check':'Nothing logged last week'};
        const missed = groupBy(due.filter(({d})=>!done.has(d.id)),({d})=>d.name.trim() || 'Workout'), has = (day,meal)=>food.itemsOn(day).some(item=>item.meal===meal);
        const usual = before.length>6?meals.filter(meal=>yes(before.map(day=>has(day,meal)))>=before.length/2):[];
        const when = list=>list.length>3?list.length+' days':list.map(weekday).join(', ');
        const rows = [...[...missed].map(([name,list])=>[name,list.map(one=>one.day)]),...usual.map(meal=>[meal,ate.filter(day=>!has(day,meal))])].filter(([,list])=>list.length);
        return rows.length?{rows:rows.map(([name,list])=>[name,when(list)])}:{none:'Nothing is missing'};
      }},
    {id:'rev-highestin', name:'Last week’s highs and lows', kind:'list', train:true, words:'highest lowest most fewest in weeks calories protein workouts sets volume cardio',
      get({food,train,size}) {
        const first = firstOf(food,train);
        if (!first) return NONE;
        const week = thisWeek(food), starts = since(fullWeeks(food,Math.max(1,Math.ceil(daysBetween(first,week)/7))),first).reverse();
        if (starts.length<4) return {none:'Needs 4 full weeks'};
        // An average of one or two days says little about a week.
        const daily = key=>start=>{ const {value,days} = food.average(key,daysOf(start)); return days>2?value:null; };
        const total = measure=>start=>train.first && shift(start,6)>=train.first?train.total(measure,start,shift(start,6)):null;
        const time = start=>train.between(start,shift(start,6)).some(fact=>!fact.w.dur)?null:total('time')(start);
        const rested = train.first && train.first<week && !train.total('workouts',starts[0],shift(week,-1));
        const all = [['Highest kcal','Lowest kcal',daily('Calories')],['Most protein','Least protein',daily('Protein')],['Most workouts','Fewest workouts',total('workouts')],
          ...(rested?[]:[['Most sets','Fewest sets',total('sets')],['Most volume','Least volume',total('volume')],['Most gym time','Least gym time',time],['Most cardio','Least cardio',total('cardio')]])];
        const rows = all.flatMap(([high,low,of])=>{
          const last = of(starts[0]), found = [];
          if (last==null) return [];
          for (const [name,beats] of [[high,n=>n<last],[low,n=>n>last]]) {
            let n = 1, known = 1, seen = 1;
            for (;n<starts.length;n++) { const value = of(starts[n]); if (value==null) continue; if (!beats(value)) break; known++; seen = n+1; }
            // Weeks without data at the far end are not counted.
            const weeks = n<starts.length?n:seen;
            if (known>3) found.push([name,weeks]);
          }
          return found;
        }).sort((a,b)=>b[1]-a[1]);
        return rows.length?{rows:rows.map(([name,n])=>[name,size[0]>2?'in '+n+' weeks':n+' wk']), ...(rows.some(([name])=>/kcal|protein/.test(name))?{when:'food per day'}:{})}:{none:'No 4-week high or low'};
      }},
    {id:'rev-carried', name:'Where most came from, last 7 days', kind:'table', train:true, words:'biggest share top meal food exercise muscle calories protein volume sets',
      get({food,train}) {
        if (!firstOf(food,train)) return NONE;
        const items = food.recent(7), facts = train.between(shift(food.today,-6),food.today), rows = [], strength = facts.flatMap(fact=>fact.done).filter(one=>one.trains);
        const row = (name,by,all,title=id=>id)=>{ const best = top(by); if (best?.[1]>0 && title(best[0])) rows.push([name,cut(title(best[0])),percent(best[1]/all*100)]); };
        const by = (list,key,of)=>{ const sums = new Map(); for (const one of list) tally(sums,key(one),of(one)||0); return sums; };
        const names = new Map(items.map(item=>[foodName(item),item.name.trim()]));
        row('Calories',by(items,item=>item.meal,item=>item.Calories),add(items,item=>item.Calories));
        row('Protein',by(items.filter(named),foodName,item=>item.Protein),add(items,item=>item.Protein),id=>names.get(id));
        row('Volume',by(strength,one=>one.x,one=>one.volume),add(facts,fact=>fact.volume),id=>!train.ex(id).gone && train.ex(id).name);
        const muscles = new Map(), known = strength.filter(one=>one.e.p.length);
        for (const one of known) for (const muscle of one.e.p) tally(muscles,muscle,one.n);
        row('Sets',muscles,add(known,one=>one.n),id=>MUS[id]);
        return rows.length?{head:['Total','Most from','Share'], rows}:{none:items.length || facts.length?'Nothing to add up in 7 days':'Nothing logged in 7 days'};
      }},
    {id:'rev-effect', name:'Averages before and after yesterday', kind:'table', words:'effect change difference moving rolling calories protein carbs fat',
      get({food}) {
        const yesterday = shift(food.today,-1), then = range(shift(yesterday,-1),7), now = food.finished(7);
        if (!food.log.length) return null;
        if (!food.itemsOn(yesterday).length) return {none:'No food logged yesterday'};
        if ([then,now].some(days=>eaten(food,days).length<3)) return {none:'Needs 3 food days in 7'};
        const rows = FOUR.filter(key=>food.amount(key,yesterday)!=null).flatMap(key=>{
          const [a,b] = [then,now].map(days=>food.average(key,days));
          if (a.days<3 || b.days<3) return [];
          const [was,is] = [a,b].map(one=>Math.round(one.value));
          return [[key,show(was)+grams(key),show(is)+grams(key),signed(is-was)]];
        });
        return rows.length?{head:['A day','Before','After','Change'], rows, when:'7-day average'}:null;
      }}
  ]],
  ['Goals over time',[
    {id:'rev-reality', name:'Goals and reality, {days}', kind:'table', asks:DAYS, train:true, words:'target actual plan average calories protein carbs fat workouts sets',
      get({food,train,of,size}) {
        const first = firstOf(food,train);
        if (!first) return NONE;
        const n = Math.min(of.days,daysBetween(first,food.today)), rows = [], plan = weekly(train);
        if (!n) return {none:'No full day logged yet'};
        const days = food.finished(n);
        for (const key of FOUR) { const {value} = food.average(key,days), goal = food.goal(key); if (value!=null) rows.push([key,typed(goal)+unit(key),(key==='Calories'?beside(Math.round(value),goal):beside(value,goal))+unit(key)]); }
        // Per week only makes sense from one week on, counted from the first workout.
        const from = [days[0],train.first].sort().at(-1), long = train.first?daysBetween(from,food.today):0;
        if (plan?.days.length && long>6) {
          const aim = add(plan.days,d=>add(d.ex,e=>e.sets.filter(set=>set.t!=='W').length)), facts = train.between(from,days.at(-1)), rate = total=>total/long*7;
          rows.push(['Workouts',show(plan.days.length),tenth(rate(facts.length),plan.days.length)]);
          if (aim) rows.push(['Sets',show(aim),tenth(rate(add(facts,fact=>fact.sets)),aim)]);
        }
        // The small size has room for four: with a plan that is food and training, not only food.
        const seen = size[1]>2 || rows.length<5?rows:rows.filter(([name])=>name!=='Carbs' && name!=='Fat').slice(0,4), names = seen.map(([name])=>name);
        return rows.length?{head:['Average','Goal','Actual'], rows:seen, when:names.includes('Workouts')?names.includes('Calories')?'per day, training per week':'per week':'per day', ...(n<of.days?{name:'Goals and reality, '+count(n,'day')}:{})}:{none:'No food logged in '+count(n,'day')};
      }},
    {id:'rev-nearly', name:'Goals met, within 20%, missed, {days}', kind:'stack', asks:DAYS, words:'close almost nearly calories protein carbs fat results',
      get({food,of}) {
        const n = {met:0,'within 20%':0,missed:0};
        for (const day of food.finished(of.days)) for (const key of FOUR) {
          const value = food.amount(key,day), goal = food.goal(key);
          if (value==null) continue;
          n[food.met(key,value)?'met':exact(Math.abs(value-goal)-goal*.2)<=0?'within 20%':'missed']++;
        }
        const parts = Object.entries(n).map(([key,value])=>({key:show(value)+' '+key,value})), full = parts.filter(p=>p.value>0);
        if (!full.length) return food.log.length?{none:'No food logged in '+of.days+' days'}:null;
        return {parts:full.length>1?full:parts};
      }},
    {id:'rev-side', name:'What goes better: food up, training down', kind:'swing', train:true, words:'compare goal days planned workouts share balance weeks',
      get({food,train}) {
        const plan = weekly(train);
        if (!plan?.days.length) return {none:'Needs a weekly plan'};
        const first = [food.days()[0],train.first];
        if (first.includes(undefined)) return {none:'Needs food and workouts'};
        const starts = fullWeeks(food,12), values = starts.map(start=>{
          const good = judged(food,daysOf(start)), end = shift(start,6);
          return good.length<3 || end<train.first?null:exact(yes(good)/good.length*100-Math.min(1,train.between(start,end).length/plan.days.length)*100);
        }), known = values.filter(n=>n!=null), last = values.at(-1);
        if (noProtein(food,starts.flatMap(daysOf))) return NO_PROTEIN;
        if (known.length<4) return {none:'Needs 4 weeks with 3 food days'};
        return {value:last==null?'—':last>0?'Food':last<0?'Training':'Even', ...(last?{unit:'ahead'}:{}), when:'last of 12 weeks', points:values.map((value,i)=>({value,now:i===11}))};
      }},
    {id:'rev-firstmiss', name:'Days on goal in a row from week start', kind:'bars', words:'how long hold out calories protein first missed streak',
      get({food}) {
        const first = food.days()[0], starts = fullWeeks(food,8);
        if (!first) return null;
        let unknown = false;
        const points = starts.map(start=>{
          const days = daysOf(start), n = days.findIndex(day=>!onGoal(food,day));
          if (start<first || !eaten(food,days).length) return {value:null};
          if (n<0) return {value:7};
          // Calories near the goal, but no protein amount: it could have been a day on goal.
          if (food.itemsOn(days[n]).length && onGoal(food,days[n])==null) { unknown = true; return {value:null}; }
          return {value:n};
        }), known = points.map(p=>p.value).filter(n=>n!=null);
        if (!starts.some(start=>eaten(food,daysOf(start)).length)) return {none:'No food logged in 8 weeks'};
        if (known.length<3 || !known.some(Boolean)) return {none:unknown?'Too few protein amounts logged':known.length<3?'Needs 3 full weeks with food':'No week began with a day on goal'};
        const average = +mean(known).toFixed(1);
        return {value:show(average), unit:average===1?'day':'days', when:'average, '+known.length+' weeks', points:points.map((p,i)=>({...p,now:i===7})), least:7};
      }},
    {id:'rev-goodspell', name:'Longest run on calories, protein, plan', kind:'facts', train:true, words:'streak best days in a row good spell record goals workouts',
      get({food,train}) {
        const first = food.days()[0], plan = weekly(train), title = plan?.from?{}:{name:'Longest run on calories and protein'};
        if (!first) return {none:'No food logged yet', ...title};
        const done = new Set(train.log.map(w=>w.date+w.day)), all = range(food.today,daysBetween(first,food.today)+1);
        let n = 0, best = null;
        for (const day of all) {
          const good = onGoal(food,day)===true && (plan?.due([day]) || []).every(({d})=>done.has(day+d.id));
          // Today is not over, so it can only add to the run.
          if (good) n++; else if (day<food.today) n = 0;
          if (good && (!best || n>=best.n)) best = {n,to:day};
        }
        if (!best) return {none:all.some(day=>food.amount('Protein',day)!=null)?'No day with all of them met':NO_PROTEIN.none, ...title};
        const from = shift(best.to,1-best.n), year = day=>day.slice(0,4)===food.today.slice(0,4)?'':' '+day.slice(0,4), days = n=>n===1?'day':'days';
        const now = [n,days(n),'Now'], start = [dayName(from),'','From'+year(from)];
        return {...title, cells:n===best.n?[[best.n,days(best.n),'Longest'],now,start]:[[best.n,days(best.n),'Longest'],...(best.n>1?[start,[dayName(best.to),'','To'+year(best.to)]]:[[start[0],'','On'+year(from)]]),now]};
      }},
    {id:'rev-atrisk', name:'Streaks that would end today', kind:'list', train:true, words:'at risk lose keep days in a row food logged calories protein weekly workout',
      get({food,train,size}) {
        if (!firstOf(food,train)) return NONE;
        const {today} = food, run = test=>{ let n = 0; for (let day=shift(today,-1);test(day);day=shift(day,-1)) n++; return n; };
        const rows = [['Food logged',day=>food.itemsOn(day).length>0],['Calories on goal',day=>hit(food,'Calories',day)],['Protein reached',day=>hit(food,'Protein',day)]]
          .filter(([,test])=>!test(today)).map(([name,test])=>[name,run(test),'day']);
        if (daysBetween(train.week,today)===6 && !train.thisWeek('workouts')) rows.push(['Trained',train.weekStreak(),'week']);
        const open = rows.filter(([,n])=>n>1).sort((a,b)=>(b[2]==='week'?7:1)*b[1]-(a[2]==='week'?7:1)*a[1]);
        return open.length?{rows:open.map(([name,n,word])=>[size[0]>2?name:name.split(' ')[0],count(n,word)]), when:'still open today'}:{none:'No streak at risk'};
      }},
    {id:'rev-smallfix', name:'More goals met with one small change', kind:'lanes', train:true, words:'what if 20 g protein 200 kcal less more workout improve count most',
      get({food,train}) {
        const days = food.finished(14), ate = eaten(food,days), plan = weekly(train), protein = food.goal('Protein');
        if (!food.log.length) return {none:'No food logged yet'};
        if (ate.length<5) return {none:'Needs 5 days with food in 14'};
        const known = ate.map(day=>food.amount('Protein',day)).filter(n=>n!=null), kcal = ate.map(day=>food.amount('Calories',day)).filter(n=>n!=null), near = n=>food.met('Calories',exact(n));
        const move = by=>Math.max(0,add(kcal,n=>near(n+by)-near(n)));
        const rows = [...(known.length?[['20 g more protein',yes(known.map(n=>n<protein && exact(protein-n)<=20))]]:[]),['200 kcal less',move(-200)],['200 kcal more',move(200)]];
        if (plan?.from && plan.days.some(d=>d.day!=null)) rows.push(['+1 workout/week',yes([days.slice(0,7),days.slice(7)].map(week=>{ const done = doneIn(train,week[0],week[6]); return plan.due(week).some(({d})=>!done.has(d.id)); }))]);
        const list = rows.map(([name,value])=>({name,value,text:value?'+'+count(value,'goal'):'none'})).sort((a,b)=>b.value-a.value);
        return list[0].value?{rows:list, note:'last 14 days'}:{none:'None would add a goal'};
      }}
  ]]
]];
