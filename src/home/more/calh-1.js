// What the calories of past days, weeks and months have in common. Today is left out, except in the total of this week.
import {add, count, date, dayName, daysBetween, mean, meals, percent, shift, show, weekDates, weekdays, weekday} from '../tools.js';

const cached = make=>{ const have = new WeakMap(); return food=>{ if (!have.has(food)) have.set(food,make(food)); return have.get(food); }; };
// Every finished day from the first week with calories on, null for a day without: values[i] is the day shift(start,i), i%7 its place in the week.
const history = cached(food=>{
  const days = food.days().filter(day=>day<food.today && food.amount('Calories',day)!=null);
  if (!days.length) return {start:food.today, values:[]};
  const start = weekDates(days[0],food.weekStart)[0], values = Array(daysBetween(start,food.today)).fill(null);
  for (const day of days) values[daysBetween(start,day)] = food.amount('Calories',day);
  return {start, values};
});
const known = list=>list.filter(n=>n!=null);
// The known ones of the last n finished days, with their place in history.
const lately = (food,n)=>{ const {values} = history(food), from = Math.max(0,values.length-n); return values.slice(from).flatMap((value,k)=>value==null?[]:[{value,i:from+k}]); };
const dayAt = (food,i)=>shift(history(food).start,i);
const weeks = cached(food=>{ const {values} = history(food); return Array.from({length:Math.floor(values.length/7)},(_,k)=>({i:k*7, values:values.slice(k*7,k*7+7)})); });
// Finished months: {month, values} with the known days only, in order. The month that is going on comes last when it has some.
const months = cached(food=>{
  const by = new Map();
  for (const day of food.days()) { const value = day<food.today?food.amount('Calories',day):null, month = day.slice(0,7); if (value!=null) by.set(month,[...(by.get(month)||[]),value]); }
  return by;
});
const monthBefore = (month,n)=>{ const all = +month.slice(0,4)*12+ +month.slice(5)-1-n; return Math.floor(all/12)+'-'+String(all%12+1).padStart(2,'0'); };
// A past day, or only its month. Up to eleven months back it needs no year.
const longAgo = (day,today)=>day.slice(0,7)<monthBefore(today.slice(0,7),11);
const past = (day,today,options)=>dayName(day,options)+(longAgo(day,today)?' ’'+day.slice(2,4):'');

const whole = n=>Math.round(n) || 0;
const signed = n=>(whole(n)>0?'+':'')+show(whole(n));
const kcal = n=>show(whole(n))+' kcal';
// 1 is over 110% of the goal, -1 is under 90%, 0 is on goal, as everywhere in the app.
const side = (food,value)=>food.met('Calories',value)?0:value>food.goal('Calories')?1:-1;
const high = food=>value=>value!=null && side(food,value)>0;
// The longest run of places where test holds, the later one on a tie: {n, end}.
const longest = (length,test)=>{ let best = {n:0}, n = 0; for (let i=0;i<length;i++) { n = test(i)?n+1:0; if (n && n>=best.n) best = {n, end:i}; } return best; };
// The weekend is the last two days of the week. When the week does not start on Monday they are called by their names.
const usualWeek = food=>food.weekStart==='Monday';
const nameOf = (food,k,short)=>{ const name = weekdays[(weekdays.indexOf(food.weekStart)+k)%7]; return short?name.slice(0,3):name; };
const weekOf = (food,week)=>week===weeks(food).at(-1)?'last week':'week of '+date(dayAt(food,week.i),dayAt(food,week.i));
const lastWeeks = (food,n,of)=>{ const list = weeks(food).slice(-n).map(week=>({week, value:of(week.values)})); return [...Array(n-list.length).fill({value:null}),...list]; };

const bands = food=>list=>{
  const goal = food.goal('Calories'), low = Math.min(goal,...list), top = Math.max(goal,...list);
  for (let wide=250;;wide*=2) {
    const from = Math.floor(low/wide), n = Math.floor(top/wide)-from+1;
    if (n>10) continue;
    // Every bar has its lower end under it, or every second or fourth one when that is what can be read.
    const labels = step=>Array.from({length:n},(_,k)=>{ const at = (from+k)*wide; return (from+k)%step?'':at<1000?String(at):at/1000+'k'; });
    const texts = [1,2,4].map(labels).find(list=>n*Math.max(...list.map(t=>t.length))<=25);
    if (!texts) continue;
    const points = texts.map((label,k)=>({value:0, label, now:from+k===Math.floor(goal/wide)}));
    for (const value of list) points[Math.floor(value/wide)-from].value++;
    const at = Math.floor(goal/wide)*wide;
    return {points, range:show(at)+'–'+show(at+wide)};
  }
};
const phaseNames = {1:'Above', 0:'Near', '-1':'Below'};

export default ['Calories',[
  ['Day by day',[
    {id:'calh-bands', name:'Days at each calorie level, {days}', kind:'bars', asks:{days:[30,90,365]}, words:'spread distribution histogram bands kcal range',
      get({food,of,size}) {
        const list = lately(food,of.days).map(d=>d.value);
        if (list.length<5) return {none:'Needs 5 finished days with food'};
        const {points,range} = bands(food)(list), now = points.find(p=>p.now).value;
        return {value:now, unit:now===1?'day':'days', when:size[0]>2?'at goal level, '+range:'at '+range, points};
      }},
    {id:'calh-jump', name:'Average day-to-day change, {days}', kind:'num', asks:{days:[30,90,365]}, words:'calorie difference jump steady swing kcal',
      get({food,of}) {
        const list = lately(food,of.days), steps = list.flatMap((d,k)=>k && list[k-1].i===d.i-1?[Math.abs(d.value-list[k-1].value)]:[]);
        return steps.length<3?null:{value:'±'+show(whole(mean(steps))), unit:'kcal'};
      }},
    {id:'calh-nextday', name:'A day and the day after, 90 days', kind:'scatter', words:'next following high pairs kcal calories',
      get({food,size}) {
        const list = lately(food,90), over = high(food);
        const pairs = list.flatMap((d,k)=>k && list[k-1].i===d.i-1?[{x:list[k-1].value, y:d.value, now:over(list[k-1].value)}]:[]), after = pairs.filter(p=>p.now);
        if (pairs.length<5) return {none:'Needs 5 pairs of days with food'};
        const axes = {x:'A day, lit: over 110%', y:'The day after'};
        if (after.length<3) return {points:pairs, ...axes, when:after.length?'Few days over 110% of goal':'No day over 110% of goal'};
        return {points:pairs, ...axes, value:whole(mean(after.map(p=>p.y))), unit:'kcal', when:size[0]>2?'after high, usual '+show(whole(mean(list.map(d=>d.value)))):'after high days'};
      }},
    {id:'calh-place', name:'Yesterday among your last 90 days', kind:'range', words:'rank lowest highest calories kcal percentile compare',
      get({food}) {
        const list = lately(food,90), last = list.at(-1);
        if (list.length<10) return {none:'Needs 10 finished days with food'};
        const all = list.map(d=>d.value), low = Math.min(...all), top = Math.max(...all), less = all.filter(n=>n<last.value).length;
        const day = dayAt(food,last.i), when = low===top?undefined:last.value===top?'the highest':last.value===low?'the lowest':'above '+percent(less/(all.length-1)*100)+' of days';
        return {value:whole(last.value), unit:'kcal', ...(when?{when}:{}), at:top>low?(last.value-low)/(top-low):.5, low:show(whole(low)), high:show(whole(top)),
          ...(day===shift(food.today,-1)?{}:{name:date(day,day)+' among your last 90 days'})};
      }},
    {id:'calh-steadyrun', name:'Days in a row at most 200 kcal apart', kind:'facts', words:'longest steady run streak within even calories same',
      get({food}) {
        const {values} = history(food), near = i=>i>0 && values[i]!=null && values[i-1]!=null && Math.abs(values[i]-values[i-1])<=200;
        const best = longest(values.length,near);
        if (!best.n) return values.length?{none:'No two such days in a row yet'}:null;
        let now = 0;
        while (near(values.length-1-now)) now++;
        // Three steps of at most 200 kcal are four days.
        const days = n=>n?n+1:0, end = dayAt(food,best.end);
        return {cells:[[days(best.n),'days','Longest'],[best.end===values.length-1?'Not yet':past(end,food.today,longAgo(end,food.today)?{month:'short'}:undefined),undefined,'Ended'],[days(now),'days','Current']]};
      }}
  ]],
  ['Week by week',[
    {id:'calh-race', name:'Calories this week vs last week', kind:'line', words:'total running sum race compare kcal',
      get({food}) {
        const running = list=>{ let all = 0; return list.map(day=>({value:all += food.amount('Calories',day) || 0})); };
        const week = weekDates(food.today,food.weekStart), so = week.filter(day=>day<=food.today), was = week.map(day=>shift(day,-7));
        const logged = list=>list.filter(day=>food.amount('Calories',day)!=null).length;
        if (!logged(so)) return food.log.length?{none:'No calories logged this week'}:null;
        const points = running(so), total = points.at(-1).value;
        const now = logged(so), then = logged(was.slice(0,so.length));
        if (!then) return {value:whole(total), unit:'kcal', when:'so far', points, ...(logged(was)?{before:running(was)}:{name:'Calories this week'})};
        const before = running(was);
        return {value:signed(whole(total)-whole(before[so.length-1].value)), unit:'kcal', when:now===then?'by '+weekday(food.today)+', so far':count(now,'day')+' logged vs '+then, points, before};
      }},
    {id:'calh-wkndgap', name:'Weekend minus weekdays, 12 weeks', kind:'swing', words:'saturday sunday difference calories kcal more gap',
      get({food}) {
        const list = lastWeeks(food,12,values=>{ const a = mean(known(values.slice(5))), b = mean(known(values.slice(0,5))); return a==null || b==null?null:a-b; });
        const has = list.filter(w=>w.value!=null), last = has.at(-1);
        if (has.length<2) return {none:'Needs 2 finished weeks with food'};
        return {value:signed(last.value), unit:'kcal', when:'a day, '+weekOf(food,last.week), points:list.map(w=>({value:w.value, now:w===last})),
          ...(usualWeek(food)?{}:{name:nameOf(food,5,true)+' and '+nameOf(food,6,true)+' minus other days, 12 weeks'})};
      }},
    {id:'calh-spread', name:'Highest minus lowest day, 12 weeks', kind:'pins', words:'range even uneven calories kcal weekly gap distance',
      get({food}) {
        const list = lastWeeks(food,12,values=>{ const all = known(values); return all.length<4?null:Math.max(...all)-Math.min(...all); });
        const has = list.filter(w=>w.value!=null), last = has.at(-1);
        if (has.length<2) return {none:'Needs 2 weeks with 4 days of food'};
        if (!has.some(w=>w.value>0)) return {none:'The same calories every day'};
        return {value:whole(last.value), unit:'kcal', when:weekOf(food,last.week), points:list.map(w=>({value:w.value, now:w===last}))};
      }},
    {id:'calh-weekrun', name:'Weeks in a row on calorie goal', kind:'num', words:'streak average within 10% longest best',
      get({food}) {
        const all = weeks(food), hit = i=>{ const list = known(all[i].values); return list.length>=4 && food.met('Calories',mean(list)); };
        if (!all.some(w=>known(w.values).length>=4)) return null;
        let n = 0;
        while (n<all.length && hit(all.length-1-n)) n++;
        return {value:n, unit:n===1?'week':'weeks', note:'longest '+longest(all.length,hit).n};
      }},
    {id:'calh-banked', name:'Calories vs goal, average week', kind:'facts', words:'saved spent weekend weekdays banked left over under kcal',
      get({food,size}) {
        const full = weeks(food).slice(-8).filter(w=>!w.values.includes(null)), goal = food.goal('Calories');
        if (!full.length) return food.log.length?{none:'No full week logged in 8 weeks'}:null;
        const part = (from,to)=>whole(mean(full.map(w=>add(w.values.slice(from,to),n=>n-goal)))), week = part(0,5), end = part(5,7);
        const names = usualWeek(food)?['Weekdays','Weekend']:[nameOf(food,0,true)+' to '+nameOf(food,4,true),nameOf(food,5,true)+' + '+nameOf(food,6,true)];
        // The unit would push the names out of the square, and long numbers have no room for it.
        const sums = [week,end,week+end], long = size[1]>1 || sums.some(n=>Math.abs(n)>=1e5);
        return {cells:sums.map((n,k)=>[signed(n),long?undefined:'kcal',names[k] || 'Total']), note:long?'in kcal':count(full.length,'full week')};
      }},
    {id:'calh-loose', name:'How much each weekday’s calories vary', kind:'rows', words:'steady unsteady predictable swing deviation monday friday',
      get({food}) {
        const by = Array.from({length:7},()=>[]);
        for (const d of lately(food,84)) by[d.i%7].push(d.value);
        const off = by.map(list=>{ const m = mean(list); return list.length<3?null:whole(mean(list.map(n=>Math.abs(n-m)))); });
        if (known(off).length<2) return {none:'Too few days in the last 12 weeks'};
        return {note:'12 weeks', rows:off.map((value,k)=>({name:nameOf(food,k), value, text:value==null?'—':'±'+kcal(value)}))};
      }}
  ]],
  ['Months and years',[
    {id:'calh-thennow', name:'Calories, first and last 30 logged days', kind:'facts', words:'start beginning then now change average difference a day',
      get({food,size}) {
        const all = known(history(food).values), missing = 60-all.length;
        if (missing>0) return food.log.length?{none:count(missing,'more day')+' of food needed'}:null;
        const [a,b] = [whole(mean(all.slice(0,30))),whole(mean(all.slice(-30)))];
        // In the square the unit would cut the names off.
        const unit = size[0]>2?'kcal':undefined;
        return {cells:[[a,unit,'Avg first 30'],[b,unit,'Avg last 30'],[signed(b-a),unit,'Change']]};
      }},
    {id:'calh-monthpart', name:'Calories by part of the month', kind:'lanes', words:'start middle end beginning dates average kcal',
      get({food}) {
        const now = food.today.slice(0,7), first = monthBefore(now,6), parts = [[],[],[]], used = new Set();
        for (const day of food.days()) {
          const month = day.slice(0,7), value = month>=first && month<now?food.amount('Calories',day):null;
          if (value!=null) { parts[Math.min(2,Math.floor((+day.slice(8)-1)/10))].push(value); used.add(month); }
        }
        if (parts.filter(p=>p.length>=5).length<2) return {none:'Too few days in the last 6 months'};
        return {note:'a day, '+count(used.size,'month'), rows:['1st to 10th','11th to 20th','21st to end'].map((name,k)=>{ const value = parts[k].length<5?null:whole(mean(parts[k])); return {name, value, text:value==null?'—':kcal(value)}; })};
      }},
    {id:'calh-months', name:'Calories by month against average', kind:'swing', words:'january december season year more less above below',
      get({food}) {
        const by = Array.from({length:12},()=>[]);
        for (const [month,values] of months(food)) by[+month.slice(5)-1].push(...values);
        const all = mean(by.flat()), off = by.map(list=>list.length<10?null:mean(list)-all), has = known(off);
        if (has.length<3) return {none:'Needs 3 months with 10 days each'};
        const top = off.indexOf(Math.max(...has));
        return {value:signed(off[top]), unit:'kcal', when:'a day in '+dayName('2026-'+String(top+1).padStart(2,'0')+'-01',{month:'short'}), points:off.map((value,k)=>({value, now:k===top, label:'JFMAMJJASOND'[k]}))};
      }},
    {id:'calh-stretches', name:'Highest and lowest calorie stretches', kind:'table', words:'best period average record 3 7 30 90 days in a row',
      get({food}) {
        const {start,values} = history(food), first = values.findIndex(n=>n!=null), sums = [0], counts = [0];
        values.forEach((n,i)=>{ sums.push(sums[i]+(n||0)); counts.push(counts[i]+(n==null?0:1)); });
        const rows = [3,7,30,90].map(n=>{
          let top = null, low = null;
          for (let i=first+n;i<=values.length;i++) {
            const have = counts[i]-counts[i-n];
            if (have<n*.8) continue;
            const value = whole((sums[i]-sums[i-n])/have);
            if (!top || value>=top.value) top = {value, i};
            if (!low || value<=low.value) low = {value, i};
          }
          const ended = one=>one?past(shift(start,one.i-1),food.today,{month:'short'}).replace(' ',''):null;
          return [String(n),top && show(top.value),ended(top),low && show(low.value),ended(low)];
        });
        return rows[0][1]?{head:['Days','Highest','Ended','Lowest','Ended'], rows, when:'kcal a day'}:{none:'Needs 3 days in a row with food'};
      }},
    {id:'calh-closest', name:'Closest to your calorie goal', kind:'table', words:'best day week month nearest on target exact',
      get({food}) {
        const goal = food.goal('Calories'), now = food.today.slice(0,7);
        const nearest = list=>list.reduce((best,one)=>!best || Math.abs(one.value-goal)<=Math.abs(best.value-goal)?one:best,null);
        const day = nearest(lately(food,Infinity));
        const week = nearest(weeks(food).flatMap(w=>known(w.values).length<5?[]:[{value:mean(known(w.values)), i:w.i}]));
        const month = nearest([...months(food)].flatMap(([key,values])=>key===now || values.length<20?[]:[{value:mean(values), name:past(key+'-01',food.today,{month:'short'})}]));
        if (!day) return null;
        const row = (name,one)=>[name,one && one.name,one && signed(whole(one.value)-goal)];
        return {head:['','When','vs goal'], rows:[row('Day',{...day, name:past(dayAt(food,day.i),food.today)}),row('Week of',week && {...week, name:past(dayAt(food,week.i),food.today)}),row('Month',month)], when:'kcal a day, goal '+show(goal)};
      }}
  ]],
  ['High and low days',[
    {id:'calh-highday', name:'Since your last high-calorie day', kind:'track', words:'over goal 110% gap usual kcal days ago',
      get({food,size}) {
        const {values} = history(food), over = high(food), limit = show(whole(food.goal('Calories')*1.1)), all = values.flatMap((value,i)=>over(value)?[i]:[]);
        if (!values.length) return null;
        if (!all.length) return {none:'No high day', name:'No day over '+limit+' kcal'};
        const days = values.length-all.at(-1), late = all.filter(i=>i>=values.length-180), usual = late.length<3?null:(late.at(-1)-late[0])/(late.length-1);
        return {value:days, unit:days===1?'day':'days', name:'Since '+(size[0]>2?'your last ':'')+'day over '+limit+' kcal', ...(usual?{note:(size[0]>2?'usual gap ':'usual ')+show(+usual.toFixed(1))+(size[0]>2?' days':''), share:Math.min(1,days/usual)}:{})};
      }},
    {id:'calh-longest', name:'Most days in a row off calorie goal', kind:'lanes', words:'over under above below streak longest run',
      get({food}) {
        const {values} = history(food);
        if (!values.length) return null;
        const row = (name,way)=>{ const {n,end} = longest(values.length,i=>values[i]!=null && side(food,values[i])===way); return {name, value:n, text:count(n,'day')+(n?', '+past(dayAt(food,end),food.today,{month:'short'}):'')}; };
        return {rows:[row('Over',1),row('Under',-1)], note:'by over 10%'};
      }},
    {id:'calh-overunder', name:'Days off the calorie goal, {days}', kind:'facts', asks:{days:[30,90,365]}, words:'miss missed over under above below excess shortfall',
      get({food,of,size}) {
        const list = lately(food,of.days).map(d=>d.value), goal = food.goal('Calories'), wide = size[0]>2;
        if (list.length<3) return {none:'Needs 3 finished days with food'};
        const [over,under] = [1,-1].map(way=>list.filter(n=>side(food,n)===way)), by = (part,label)=>{ const n = part.length?whole(Math.abs(mean(part)-goal)):null; return [n,n<10000?'kcal':undefined,label]; };
        return {cells:[[over.length,over.length===1?'day':'days',wide?'Over 110%':'Over'],by(over,'Avg over'),[under.length,under.length===1?'day':'days',wide?'Under 90%':'Under'],by(under,'Avg under')], ...(wide?{}:{note:'by over 10%'})};
      }},
    {id:'calh-highmeal', name:'Meals on high-calorie days', kind:'table', words:'which meal breakfast lunch dinner snacks makes over goal 90 days',
      get({food}) {
        const over = high(food), groups = [[],[]];
        for (const d of lately(food,90)) groups[over(d.value)?0:1].push(dayAt(food,d.i));
        if (groups[0].length<3) return {none:'Needs 3 days over 110% in 90 days'};
        if (groups[1].length<3) return {none:'Needs 3 other days in 90 days'};
        const [a,b] = groups.map(days=>meals.map(meal=>whole(add(days,day=>food.mealAmount('Calories',meal,day))/days.length)));
        const more = a.map((n,k)=>n-b[k]);
        return {head:['90 days','High days','Others','More'], rows:meals.map((meal,k)=>[meal,show(a[k]),show(b[k]),signed(more[k])]), when:'kcal, over 110% of goal'};
      }},
    {id:'calh-moreorbig', name:'High days: more foods or bigger ones', kind:'table', words:'number size portions calories per food entries quarter',
      get({food}) {
        const list = lately(food,90).sort((a,b)=>b.value-a.value || b.i-a.i), cut = Math.round(list.length/4);
        if (list.length<12) return {none:'Needs 12 days of food in 90 days'};
        const row = (name,days)=>{
          const n = add(days,d=>food.itemsOn(dayAt(food,d.i)).filter(item=>item.Calories!=null).length);
          return [name,show(+(n/days.length).toFixed(1)),show(whole(add(days,d=>d.value)/n))];
        };
        return {head:['90 days','Foods a day','kcal a food'], rows:[row('Top 25%',list.slice(0,cut)),row('Other days',list.slice(cut))], when:'days by calories'};
      }},
    {id:'calh-phase', name:'Calorie phases above and below goal', kind:'list', words:'stretch period bulk cut near trend history',
      get({food,size}) {
        const {values} = history(food), goal = food.goal('Calories'), runs = [];
        let all = 0, have = 0;
        values.forEach((n,i)=>{
          const out = values[i-7];
          if (n!=null) { all += n; have++; }
          if (out!=null) { all -= out; have--; }
          if (have<4) return;
          const share = +(all/have/goal).toFixed(6), way = share>1.05?1:share<.95?-1:0, last = runs.at(-1);
          if (last?.end===i-1 && last.way===way) { last.end = i; last.n++; } else runs.push({way, end:i, n:1});
        });
        // A short one belongs to the one before it, unless it is still going on or stands alone.
        const joined = [];
        for (const run of runs) {
          const last = joined.at(-1), next = last?.end===run.end-run.n;
          if (next && (last.way===run.way || (run.n<5 && run.end<values.length-1))) { last.end = run.end; last.n += run.n; } else joined.push({...run});
        }
        const list = joined.filter(run=>run.n>=5 || run.end===values.length-1).reverse();
        if (!list.length || !list.some(run=>run.n>=5)) return {none:'Needs more days with food'};
        return {when:'7-day average', rows:list.slice(0,60).map(run=>[phaseNames[run.way]+(size[0]>2?' goal':'')+(run.end===values.length-1?' now':size[0]>2?' until '+date(dayAt(food,run.end),food.today):''),count(run.n,'day')])};
      }}
  ]]
]];
