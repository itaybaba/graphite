// How calories go from day to day and from week to week: goal days, runs, weekdays, high and low days.
import {add, count, date, dayName, daysBetween, exact, groupBy, mean, median, percent, shift, show, sum, weekDates} from '../tools.js';

const kcal = food=>day=>food.amount('Calories',day);
const goalOf = food=>food.goal('Calories');
const onGoal = (food,value)=>food.met('Calories',value);
const high = (food,value)=>value!=null && value>goalOf(food) && !onGoal(food,value);
const low = (food,value)=>value!=null && value<goalOf(food) && !onGoal(food,value);
const known = list=>list.filter(value=>value!=null);
const past = (food,n)=>food.finished(n).map(kcal(food));
const signed = n=>(n>0?'+':'')+show(n);
const lane = (name,value,text)=>({name,value,text:value==null?'—':text(value)});
const energy = value=>show(value)+' kcal';
const few = 'Too few days to compare';
// Without calories in the finished days it looks at: a log that starts today has nothing to show, an older one has a gap.
const empty = (food,n)=>food.days()[0]<food.today?{none:'No calories logged in '+n+' days'}:null;
const fewWeeks = food=>food.days().length?{none:'Too few weeks to compare'}:null;
// For a day in the last 12 months: the year goes without saying.
const on = day=>date(day,day);
// The last n weeks that are over, the oldest first, each with its seven dates.
const weeks = (food,n)=>{
  const days = food.finished(daysBetween(weekDates(food.today,food.weekStart)[0],food.today)+7*n);
  return Array.from({length:n},(_,i)=>days.slice(7*i,7*i+7));
};
const amounts = (food,n)=>weeks(food,n).map(week=>week.map(kcal(food)));
const names = food=>weekDates(food.today,food.weekStart).map(day=>({long:dayName(day,{weekday:'long'}),letter:dayName(day,{weekday:'narrow'})}));
const nameOf = item=>(item.name || '').trim();

export default ['Calories',[
  ['Goal days',[
    {id:'calh-carry', name:'How often a calorie goal day follows', kind:'lanes', words:'next day after a miss streak tomorrow on goal in a row',
      get({food}) {
        const list = past(food,90), after = {hit:[],miss:[]};
        list.forEach((value,i)=>{ if (i && value!=null && list[i-1]!=null) after[onGoal(food,list[i-1])?'hit':'miss'].push(onGoal(food,value)); });
        const share = side=>side.length<5?null:side.filter(Boolean).length/side.length*100;
        const [hit,miss] = [share(after.hit),share(after.miss)];
        if (hit==null && miss==null) return known(list).length?{none:few}:empty(food,90);
        return {rows:[lane('After a goal day',hit,percent),lane('After a miss',miss,percent)], full:100, note:'90 days'};
      }},
    {id:'calh-goodwk', name:'Calorie goal days in your weeks', kind:'lanes', words:'how many per week on goal count spread of weeks',
      get({food}) {
        const list = amounts(food,26).filter(week=>known(week).length).map(week=>week.filter(value=>onGoal(food,value)).length);
        if (!list.length) return fewWeeks(food);
        return {rows:[[0,1],[2,3],[4,5],[6,7]].map(([from,to])=>lane(from+' to '+to+' days',list.filter(n=>n>=from && n<=to).length,n=>count(n,'week'))), note:list.length===26?'last 26 weeks':list.length+' of 26 weeks'};
      }},
    {id:'calh-goodweeks', name:'Calories by weekday in goal weeks', kind:'bars', words:'average compare on goal others days that make the difference',
      get({food}) {
        const list = amounts(food,26).filter(week=>known(week).length>=5);
        if (!list.length) return fewWeeks(food);
        const good = list.filter(week=>onGoal(food,mean(known(week)))), rest = list.filter(week=>!good.includes(week));
        if (good.length<2) return {none:'Fewer than 2 weeks on goal'};
        if (rest.length<2) return {none:'Fewer than 2 weeks off goal'};
        const day = (side,i)=>mean(known(side.map(week=>week[i])));
        return {value:good.length, unit:'of '+list.length+' weeks', when:'others in grey', points:names(food).map(({letter},i)=>({value:day(good,i),was:day(rest,i),label:letter}))};
      }},
    {id:'calh-best30', name:'Goal days, 30 days vs best', kind:'track', words:'against your record most month stretch days',
      get({food,size}) {
        const start = food.days()[0], n = start?daysBetween(start,food.today):0;
        if (n<30) return null;
        const days = food.finished(n), hit = days.map(day=>onGoal(food,food.amount('Calories',day)));
        let now = 0, best = 0, from = 0;
        hit.forEach((yes,i)=>{ now += yes-(i>=30?hit[i-30]:0); if (i>=29 && now>=best) { best = now; from = i-29; } });
        if (!known(past(food,30)).length) return null;
        if (!best) return {none:'No goal days yet', name:'No goal day in your log yet'};
        return {value:now, unit:'vs '+best, ...(size?.[0]===4?{note:'best from '+date(days[from],food.today)}:{}), share:now/best};
      }},
    {id:'calh-fitgoal', name:'The goal your days fit best, 60 days', kind:'facts', words:'which goal suits realistic calorie target',
      get({food}) {
        const list = known(past(food,60)), goal = goalOf(food);
        if (!list.length) return empty(food,60);
        if (list.length<14) return {none:count(14-list.length,'more day')+' needed'};
        const fits = one=>list.filter(value=>exact(Math.abs(value-one))<=exact(one*.1)).length;
        // The goal that is set takes part too: it can lie between two steps.
        const tries = [...Array.from({length:81},(_,i)=>1000+50*i),goal].map(one=>({one,days:fits(one),off:Math.abs(one-goal)}));
        const best = tries.reduce((a,b)=>b.days>a.days || (b.days===a.days && b.off<a.off)?b:a);
        if (!best.days) return {none:'No goal from 1,000 to 5,000 fits'};
        const own = fits(goal);
        return {cells:[[best.one,'kcal','Best fit'],[best.days,best.days===1?'day':'days','This goal'],[own,own===1?'day':'days','Your goal']]};
      }},
    {id:'calh-catchup', name:'Goal days for a 30-day average near goal', kind:'num', words:'catch up fix recover return bring back how long',
      get({food}) {
        const list = past(food,30), goal = goalOf(food);
        if (known(list).length<15) return null;
        const away = n=>{ const left = known(list.slice(n)); return exact(Math.abs((add(left)+n*goal)/(left.length+n)-goal)); };
        let n = 0;
        while (away(n)>50) n++;
        return {value:n, unit:n===1?'day':'days'};
      }}
  ]],
  ['Week by week',[
    {id:'calh-patchy', name:'Average in full and patchy weeks', kind:'lanes', words:'missing days unlogged incomplete logging gaps compare',
      get({food}) {
        const list = amounts(food,26).map(known), full = list.filter(week=>week.length===7), part = list.filter(week=>week.length && week.length<7);
        if (!full.length && !part.length) return fewWeeks(food);
        return {rows:[lane(full.length+' fully logged',mean(full.flat()),show),lane(part.length+' partly logged',mean(part.flat()),show)], note:'kcal a day, 26 weeks'};
      }},
    {id:'calh-runsout', name:'When a week’s calories run out, 12 weeks', kind:'rows', words:'weekly budget used up weekday passed seven times goal',
      get({food}) {
        const list = amounts(food,12).filter(week=>known(week).length>=6), limit = 7*goalOf(food), days = Array(7).fill(0);
        if (list.length<4) return fewWeeks(food);
        for (const week of list) { let total = 0; const at = week.findIndex(value=>exact(total += value || 0)>limit); if (at>=0) days[at]++; }
        const never = list.length-add(days);
        if (never===list.length) return {none:'Never in '+count(never,'logged week')};
        return {rows:names(food).map(({long},i)=>lane(long,days[i],n=>count(n,'week'))), note:'never in '+never+' of '+list.length};
      }},
    {id:'calh-madeup', name:'Weeks that made up a high day, 26 weeks', kind:'ring', words:'balanced compensated evened out over goal weekly average offset same week',
      get({food}) {
        const all = amounts(food,26).filter(week=>known(week).length>=5), list = all.filter(week=>week.some(value=>high(food,value)));
        if (!all.length) return null;
        if (!list.length) return {none:'No high day', name:'No high day in a week with 5 days logged'};
        const made = list.filter(week=>mean(known(week))<=goalOf(food)).length;
        return {share:made/list.length, value:percent(made/list.length*100), note:made+' of '+count(list.length,'week')};
      }},
    {id:'calh-dayshift', name:'Weekday change, 4 weeks vs 12 before', kind:'swing', words:'weekdays that changed average now earlier difference',
      get({food}) {
        const list = past(food,112), week = weekDates(food.today,food.weekStart), first = food.finished(112)[0];
        const points = week.map((day,k)=>{
          const at = ((daysBetween(first,day)%7)+7)%7, own = list.filter((_,i)=>i%7===at), now = known(own.slice(12)), before = known(own.slice(0,12));
          return {k, value:now.length>=2 && before.length>=4?exact(mean(now)-mean(before)):null};
        });
        const sure = points.filter(p=>p.value!=null);
        if (sure.length<3) return food.days().length?{none:few}:null;
        const most = sure.reduce((a,b)=>Math.abs(b.value)>Math.abs(a.value)?b:a), called = names(food);
        if (!most.value) return {none:'No weekday changed'};
        return {value:signed(most.value), unit:'kcal', when:called[most.k].long, points:points.map(({k,value})=>({value,now:k===most.k,label:called[k].letter}))};
      }}
  ]],
  ['Your average',[
    {id:'calh-hold', name:'Today, to keep your 7-day average', kind:'num', words:'hold steady same amount eat maintain',
      get({food}) {
        const list = past(food,7);
        return list[0]==null || known(list).length<5?null:{value:list[0], unit:'kcal', name:'Today, to keep 7-day average of '+show(mean(known(list)))};
      }},
    {id:'calh-halfday', name:'Average without very low days, {days}', kind:'facts', asks:{days:[30,90,180]}, words:'half-logged incomplete partly missing days left out',
      get({food,of,size}) {
        const list = known(past(food,of.days));
        if (!list.length) return empty(food,of.days);
        if (list.length<7) return {none:few};
        const half = median(list)/2, kept = list.filter(value=>value>=half), out = list.length-kept.length;
        return out?{cells:[[mean(list),'kcal','All days'],[mean(kept),'kcal','Without'],[out,out===1?'day':'days',size?.[1]===2?'Left out':'Under '+show(half)]]}:{none:'No day under half of usual'};
      }},
    {id:'calh-gaps', name:'Calories around unlogged days, 180 days', kind:'facts', words:'before and after a break missing not logged gap',
      get({food}) {
        const list = past(food,180), at = list.flatMap((value,i)=>value==null?[]:[i]), before = new Set(), after = new Set();
        if (!at.length) return empty(food,180);
        at.forEach((i,k)=>{ if (k && i-at[k-1]>1) { before.add(at[k-1]); after.add(i); } });
        if (before.size<3) return {none:'Fewer than 3 breaks in 180 days'};
        const of = days=>mean(days.map(i=>list[i]));
        return {cells:[[of([...before]),'kcal','Before'],[of([...after]),'kcal','After'],[of(at.filter(i=>!before.has(i) && !after.has(i))),'kcal','Others']]};
      }},
    {id:'calh-newfood', name:'Average on days with a new food', kind:'lanes', words:'first time never logged before variety trying',
      get({food}) {
        const start = food.days()[0], first = new Map(), id = item=>nameOf(item).toLowerCase(), named = item=>id(item) && id(item)!=='quick add';
        if (!start) return null;
        for (const item of food.log) if (named(item) && !(first.get(id(item))<=item.date)) first.set(id(item),item.date);
        // In the first 30 days of a log every food is new.
        const from = shift(start,30), days = food.finished(90), late = from>days[0], fresh = [], old = [];
        for (const day of days) {
          const value = food.amount('Calories',day), items = food.itemsOn(day).filter(named);
          if (day>=from && value!=null && items.length) (items.some(item=>first.get(id(item))===day)?fresh:old).push(value);
        }
        if (fresh.length+old.length<6) return {none:few};
        if (fresh.length<3) return {none:fresh.length?'Only '+count(fresh.length,'day')+' with a new food':'No new food '+(late?'since '+on(from):'in 90 days')};
        if (old.length<3) return {none:'A new food on almost every day'};
        return {rows:[lane('With a new food',mean(fresh),show),lane('Known foods only',mean(old),show)], note:'kcal, '+(late?'since '+on(from):'90 days')};
      }}
  ]],
  ['High and low days',[
    {id:'calh-fewdays', name:'Over goal: share of top 3 days, {days}', kind:'ring', asks:{days:[30,90,180]}, words:'extra calories highest few big days share excess surplus',
      get({food,of}) {
        const list = known(past(food,of.days)), over = list.map(value=>exact(value-goalOf(food))).filter(value=>value>0).sort((a,b)=>b-a);
        if (!list.length) return null;
        if (over.length<4) return {none:'Too few days over goal', name:(over.length?'Only '+count(over.length,'day'):'No day')+' over goal in '+of.days+' days'};
        const share = add(over.slice(0,3))/add(over);
        return {share, value:percent(share*100), note:'of '+energy(add(over))};
      }},
    {id:'calh-unusual', name:'Days that stood out, {days}', kind:'list', asks:{days:[30,90,365]}, words:'unusual outlier far from usual middle median',
      get({food,of}) {
        const list = food.finished(of.days).map(day=>({day,value:food.amount('Calories',day)})).filter(one=>one.value!=null), middle = median(list.map(one=>one.value));
        if (!list.length) return empty(food,of.days);
        if (list.length<10) return {none:few};
        const far = list.map(({day,value})=>({day,off:exact(value-middle)})).filter(({off})=>Math.abs(off)>exact(middle*.3)).sort((a,b)=>Math.abs(b.off)-Math.abs(a.off) || (a.day<b.day?1:-1));
        return far.length?{rows:far.slice(0,60).map(({day,off})=>[on(day),signed(off)+' kcal']), total:far.length, when:'middle day '+show(middle)}:{none:'No day stood out'};
      }},
    {id:'calh-bigday', name:'Foods of your highest day, {days}', kind:'list', asks:{days:[30,90,365]}, words:'what you ate most calories biggest record',
      get({food,of}) {
        let best = null;
        for (const day of food.finished(of.days)) { const value = food.amount('Calories',day); if (value!=null && (!best || value>=best.value)) best = {day,value}; }
        if (!best) return empty(food,of.days);
        const foods = [...groupBy(food.itemsOn(best.day),item=>nameOf(item).toLowerCase()).values()].map(items=>({name:nameOf(items.at(-1)) || 'No name',value:sum(items,'Calories')})).sort((a,b)=>(b.value ?? -1)-(a.value ?? -1));
        return {rows:foods.slice(0,60).map(({name,value})=>[name,value==null?'—':energy(value)]), total:foods.length, when:on(best.day)+': '+energy(best.value)};
      }},
    {id:'calh-thirds', name:'Your light, middle and high days', kind:'table', words:'thirds then and now before change last 30 days',
      get({food}) {
        const all = past(food,60), [before,now] = [all.slice(0,30),all.slice(30)].map(list=>known(list).sort((a,b)=>a-b));
        if (!before.length && !now.length) return empty(food,60);
        if (now.length<9) return {none:'Last 30 days: '+now.length+' of 9 logged'};
        if (before.length<9) return {none:'30 days before: '+before.length+' of 9 logged'};
        const thirds = list=>{ const n = Math.floor(list.length/3); return [list.slice(0,n),list.slice(n,-n),list.slice(-n)].map(part=>Math.round(mean(part))); };
        const [was,is] = [thirds(before),thirds(now)];
        return {head:['Days','30 before','Last 30','Change'], rows:['Light','Middle','High'].map((name,i)=>[name,was[i],is[i],signed(is[i]-was[i])]), when:'kcal a day'};
      }},
    {id:'calh-lowend', name:'After 2+ days under 90% of calorie goal', kind:'lanes', words:'how runs of low days end rebound next day',
      get({food}) {
        const list = past(food,180), ends = {high:0,goal:0,none:0};
        let run = 0;
        for (const value of list) {
          if (low(food,value)) { run++; continue; }
          if (run>1) ends[value==null?'none':high(food,value)?'high':'goal']++;
          run = 0;
        }
        const all = ends.high+ends.goal+ends.none;
        if (!all) return known(list).length?{none:run>1?'The low run is still going':'No run of low days in 180 days'}:empty(food,180);
        const times = n=>count(n,'time');
        return {rows:[lane('Over 110%',ends.high,times),lane('On goal',ends.goal,times),lane('Not logged',ends.none,times)], note:'180 days'};
      }}
  ]]
]];
