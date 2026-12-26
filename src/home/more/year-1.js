// All the time since the first entry: dates and firsts, all-time totals, and one year next to another.
import {add, count, date, dayName, daysBetween, duration, exact, groupBy, macros, measures, monthOf, percent, shift, show, typed, unitOf} from '../tools.js';

const idOf = item=>item.name.trim().toLowerCase();
const named = item=>item.name && item.name.trim() && item.name!=='Quick add';
const past = food=>food.log.filter(item=>item.date<=food.today);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
// The app calls a workout Push Workout. Under the heading Workout, Push is enough.
const nameOf = w=>w.name.trim().replace(/ ?workout$/i,'');
// In a small tile a day of another year is written as its month, so the text beside it has room.
const brief = (day,today,size)=>size[0]<3 && yearOf(day)<yearOf(today)?dayName(day,{month:'short',year:'numeric'}):date(day,today);
const yearOf = day=>+day.slice(0,4);
const laterMonth = (month,n)=>{ const all = yearOf(month)*12+ +month.slice(5)-1+n; return Math.floor(all/12)+'-'+String(all%12+1).padStart(2,'0'); };
// Of two days the earlier one. Either can be missing.
const startOf = (food,train)=>[food.days()[0],train.first].filter(Boolean).sort()[0];
// Whole years and months first, then the days that are left over. In a month without that day, the last one stands for it.
const apart = (from,to)=>{
  const after = n=>{ const month = laterMonth(monthOf(from),n), day = month+from.slice(7), end = shift(laterMonth(month,1)+'-01',-1); return day<end?day:end; };
  let months = (yearOf(to)-yearOf(from))*12+ +to.slice(5,7)-from.slice(5,7);
  if (after(months)>to) months--;
  return [Math.floor(months/12),months%12,daysBetween(after(months),to)];
};
// In a small tile a weight stands without its reps.
const setText = (set,small)=>set.s?(set.w?typed(set.w)+' kg × ':'')+typed(set.s)+' s':set.w?typed(set.w)+' kg'+(set.r && !small?' × '+typed(set.r):''):set.r?count(set.r,'rep'):set.m?typed(set.m)+' min':set.km?typed(set.km)+' km':null;
const best = sets=>sets.reduce((a,b)=>['w','r','s','m','km'].map(key=>(b[key]||0)-(a[key]||0)).find(Boolean)>0?b:a);

// ---------- totals and milestones ----------
const words = {workouts:'workout', sets:'set', reps:'rep'}, units = {volume:'kg', time:'h', cardio:'h', distance:'km', burned:'kcal'};
const hours = {time:1, cardio:1};
const million = n=>n>=1e6?show(exact(n/1e6))+'M':show(n);
const withUnit = (measure,n)=>words[measure]?million(n)+' '+words[measure]+(n===1?'':'s'):million(n)+' '+units[measure];
const inUnit = (measure,n)=>exact(hours[measure]?n/60:n);
// 10, 25, 50, 100, 250, 500, 1,000 and so on.
const stepAfter = n=>{ for (let ten=10;;ten*=10) for (const step of [ten,ten*2.5,ten*5]) if (step>n) return step; };
// Rounded down, so a milestone is never written as reached before it is.
const down = n=>{ const step = n>=1e6?1e4:n>=100?1:.1; return exact(Math.floor(exact(n/step))*step); };
// In a chart: times in hours and minutes, the rest as a number with its unit beside it.
const amount = (measure,n)=>hours[measure]?{value:duration(n,true)}:{value:million(exact(n)), ...(measure==='workouts'?{}:{unit:units[measure] || measure})};

// 120 dates from 1 January to 31 December, the same ones in every year.
const grid = Array.from({length:120},(_,i)=>shift('2025-01-01',Math.round(i*364/119)).slice(5));
const running = (train,measure,year,end='12-31')=>{
  const list = train.between(year+'-01-01',year+'-'+end), dates = grid.filter(day=>day<=end);
  let i = 0, sum = 0;
  return dates.map((day,k)=>{
    const to = k===dates.length-1?end:day;
    while (i<list.length && list[i].date.slice(5)<=to) sum += list[i++][measure];
    return {value:year+'-'+to<train.first?null:exact(sum)};
  });
};

// ---------- the year ----------
const seasons = ['Dec–Feb','Mar–May','Jun–Aug','Sep–Nov'], seasonOf = day=>Math.floor(+day.slice(5,7)%12/3);
const heavy = {mg:['mg','g','kg'], 'µg':['µg','mg','g','kg'], g:['g','kg']};
const inLargest = (n,unit)=>{ const steps = heavy[unit] || [unit]; let i = 0; while (n>=1000 && i<steps.length-1) { n /= 1000; i++; } return {value:million(n), unit:steps[i]}; };

export default ['Milestones',[
  ['Looking back',[
    {id:'year-date', name:'On this date in earlier years', kind:'table', train:true, words:'memories one year ago today anniversary history',
      get({food,train}) {
        const day = food.today.slice(4), found = [...new Set([...food.days(),...train.log.map(w=>w.date)])].filter(one=>one<food.today && one.slice(4)===day).sort().reverse();
        if (!found.length) return startOf(food,train)?{none:'Nothing on this date yet'}:null;
        return {when:dayName(food.today), head:['Year','Calories','Workout'], rows:found.slice(0,8).map(one=>{
          const kcal = food.amount('Calories',one), done = train.workoutsOn(one);
          return [one.slice(0,4), kcal==null?null:show(kcal), done.length?cut((done.length===1 && nameOf(done[0])) || count(done.length,'workout'),14):null];
        })};
      }},
    {id:'year-since', name:'Time since you started', kind:'text', train:true, words:'how long using anniversary first day joined',
      get({food,train,size}) {
        const first = startOf(food,train);
        if (!first) return {none:'Starts with your first entry'};
        const parts = apart(first,food.today), start = date(first,food.today), long = size[0]>2;
        const title = parts.map((n,i)=>n && (long?count(n,['year','month','day'][i]):n+' '+['y','mo','d'][i])).filter(Boolean).join(' ') || 'Started today';
        return long?{title, note:'since '+start}:{title, name:'Since you started, '+start};
      }},
    {id:'year-first', name:'Your first workout', kind:'list', train:true, words:'oldest beginning start exercises weights then',
      get({train,size}) {
        const fact = train.facts()[0];
        if (!fact) return null;
        const by = groupBy(fact.done,one=>one.x), title = nameOf(fact.w), name = 'Your first workout'+(title?': '+cut(title,20):''), small = size[0]<3, day = date(fact.date,train.today);
        return by.size?{name, when:small?day:'best sets, '+day, rows:[...by.values()].map(list=>[list[0].e.name,setText(best(list.flatMap(one=>one.sets)),small)])}:{name, none:'It has no working sets'};
      }},
    {id:'year-firstfood', name:'First foods you logged', kind:'list', words:'oldest beginning start earliest entries',
      get({food,size}) {
        const first = new Map();
        for (const day of food.days()) {
          for (const item of food.itemsOn(day)) if (named(item) && !first.has(idOf(item))) first.set(idOf(item),[item.name.trim(),brief(day,food.today,size)]);
          if (first.size>7) break;
        }
        return first.size?{rows:[...first.values()].slice(0,size[1]>2?8:4)}:food.log.length?{none:'No named foods yet'}:null;
      }}
  ]],
  ['All time',[
    {id:'year-next', name:'{Total} milestone', kind:'track', asks:{measure:0}, train:true, words:'next all time total round number upcoming goal to go',
      get({train,of:{measure},size}) {
        if (!train.first || train.ever(measure)===null) return null;
        const now = down(inUnit(measure,add(train.facts(),f=>f[measure]))), next = stepAfter(now), unit = units[measure], goal = 'of '+million(next), fits = !unit || (goal+' '+unit).length<=12;
        return {value:million(now), unit:goal+(unit && fits?' '+unit:''), share:now/next, ...(size[0]>2?{note:(unit?withUnit(measure,exact(next-now)):million(next-now))+' to go'}:{}), ...(fits?{}:{name:measures[measure].name+' milestone'+(measure==='burned'?'':', '+unit)})};
      }},
    {id:'year-passed', name:'{Total}: milestones passed', kind:'list', asks:{measure:0}, train:true, words:'all time total round number reached dates history',
      get({train,of:{measure},size}) {
        if (!train.first || train.ever(measure)===null) return null;
        const rows = [], unit = units[measure], narrow = size[0]<3;
        let sum = 0, next = 10;
        for (const fact of train.facts()) {
          sum += fact[measure];
          for (;inUnit(measure,sum)>=next;next=stepAfter(next)) rows.unshift([narrow?million(next):withUnit(measure,next),brief(fact.date,train.today,size)]);
        }
        return rows.length?{rows, ...(narrow && unit?{when:'in '+unit}:{})}:{none:'None yet, the first is '+withUnit(measure,10)};
      }},
    {id:'year-total', name:'{Nutrient}, all time', kind:'num', asks:{key:0}, words:'total sum ever eaten altogether',
      get({food,of:{key}}) {
        const items = past(food), known = items.filter(item=>item[key]!=null);
        if (!known.length) return items.length?{none:'Never entered'}:null;
        return {...inLargest(add(known,item=>item[key]),unitOf(key)), name:key+' in '+(known.length<items.length?show(known.length)+' of '+show(items.length)+' entries':count(new Set(known.map(item=>item.date)).size,'logged day'))};
      }},
    {id:'year-log', name:'Food log, all time', kind:'facts', words:'entries number of foods days logged per day statistics',
      get({food}) {
        const items = past(food), days = food.days().length;
        return days?{cells:[[items.length,undefined,'Entries'],[new Set(items.filter(named).map(idOf)).size,undefined,'Foods'],[days,undefined,'Days'],[show(+(items.length/days).toFixed(1)),undefined,'Per day']]}:null;
      }},
    {id:'year-days', name:'All days since you started', kind:'stack', train:true, words:'food and workout share logged nothing empty',
      get({food,train}) {
        const first = startOf(food,train), ate = new Set(food.days()), trained = new Set(train.log.map(w=>w.date));
        if (!first) return null;
        // Today is not over. It counts once there is something on it.
        const all = daysBetween(first,food.today)+(ate.has(food.today) || trained.has(food.today)?1:0), both = [...trained].filter(day=>ate.has(day)).length;
        const parts = [['Both',both],['Food only',ate.size-both],['Workout only',trained.size-both],['Nothing',all-ate.size-trained.size+both]];
        return {parts:parts.map(([key,value])=>({key,value})), note:count(all,'day')};
      }},
    {id:'year-366', name:'Calendar dates trained', kind:'track', train:true, words:'dates of the year with a workout every day 365 366 collect',
      get({train,size}) {
        const n = new Set(train.log.map(w=>w.date.slice(5))).size;
        return n?{value:n, unit:'of 366', share:n/366, ...(size[0]>2?{note:'in any year'}:{})}:null;
      }}
  ]],
  ['Year by year',[
    {id:'year-race', name:'{Total}, this year and last year', kind:'line', asks:{measure:0}, train:true, words:'running total cumulative compared ahead behind race',
      get({train,of:{measure}}) {
        if (!train.first) return null;
        if (daysBetween(train.first,train.today)<14) return {none:'Needs two weeks of training'};
        const year = yearOf(train.today), day = train.today.slice(5), points = running(train,measure,year,day), before = train.first<year+'-01-01'?running(train,measure,year-1):[];
        const now = points.at(-1).value, last = before.at(-1)?.value || 0;
        if (!now && !last) return train.total(measure,year-1+'-01-01')===null?null:{none:'None this year or last year'};
        const then = add(train.between(year-1+'-01-01',year-1+'-'+day),f=>f[measure]), off = exact(now-then);
        // A year that began later than its first week is no match for this one, so then only its start is told.
        const when = !last?'this year':train.first>year-1+'-01-07'?'started '+date(train.first,train.today):off?amount(measure,Math.abs(off)).value+(off>0?' ahead':' behind'):'same as last year';
        return {...amount(measure,now), when, points, ...(last?{before}:{})};
      }},
    {id:'year-eating', name:'Average calories and macros, by year', kind:'table', words:'how you ate protein carbs fat yearly eating',
      get({food}) {
        const rows = [...groupBy(food.days().filter(day=>day<food.today),day=>day.slice(0,4))].filter(([,days])=>days.length>13).reverse();
        return rows.length?{when:'kcal and grams a day', head:['Year','Calories',...macros], rows:rows.map(([year,days])=>[year,...['Calories',...macros].map(key=>food.average(key,days).value).map(n=>n==null?null:show(n))])}
          :food.log.length?{none:'Needs 14 logged days in a year'}:null;
      }},
    {id:'year-topfoods', name:'Last year’s top foods, then and now', kind:'list', words:'most logged favorites favourites still eating compared',
      get({food,size}) {
        const year = yearOf(food.today), by = new Map();
        for (const item of past(food)) {
          if (!named(item) || yearOf(item.date)<year-1) continue;
          const one = by.get(idOf(item)) || {name:'', last:'', days:[new Set(),new Set()]};
          one.days[yearOf(item.date)-year+1].add(item.date);
          if (item.date>=one.last) { one.last = item.date; one.name = item.name.trim(); }
          by.set(idOf(item),one);
        }
        const rows = [...by.values()].filter(one=>one.days[0].size).sort((a,b)=>b.days[0].size-a.days[0].size || (a.last<b.last?1:-1)).slice(0,size[1]>2?8:4);
        return rows.length?{when:'days, '+(year-1)+' → '+year, rows:rows.map(one=>[one.name,one.days.map(days=>show(days.size)).join(' → ')])}:food.log.length?{none:'No foods logged in '+(year-1)}:null;
      }}
  ]],
  ['This year',[
    {id:'year-seasonfood', name:'Foods of this season', kind:'list', words:'seasonal winter spring summer autumn fall months',
      get({food,size}) {
        const now = seasonOf(food.today), days = food.days(), share = days.filter(day=>seasonOf(day)===now).length/days.length, by = new Map();
        if (!days.length) return null;
        // Before a whole year has passed, a food that is only new looks like one of the season.
        if (daysBetween(days[0],food.today)<365) return {none:'Needs a year since the first food'};
        for (const item of past(food)) if (named(item)) { const one = by.get(idOf(item)) || {name:'', days:new Set()}; one.name = item.name.trim(); one.days.add(item.date); by.set(idOf(item),one); }
        // When most days of the log are in this season, a food has to beat that too.
        const rows = [...by.values()].map(one=>({name:one.name, n:[...one.days].filter(day=>seasonOf(day)===now).length, all:one.days.size})).filter(one=>one.n>3 && one.n/one.all>Math.max(.5,share))
          .sort((a,b)=>b.n/b.all-a.n/a.all || b.n-a.n);
        return rows.length?{when:(size[0]>2?'of its days in ':'days in ')+seasons[now], rows:rows.slice(0,60).map(one=>[one.name,percent(one.n/one.all*100)]), total:rows.length}:{none:'No food stands out so far'};
      }}
  ]]
]];
