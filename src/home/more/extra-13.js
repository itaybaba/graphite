// Tomorrow, how things stood before a break, what stayed since the first month, and how often each thing happens.
import {MUS, add, count, date, dateOf, dayName, daysBetween, median, range, shift, show} from '../tools.js';

const working = sets=>sets.filter(set=>set.t!=='W');
// Cardio and stretches train no muscle here, the same as in the figures.
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const ran = one=>one.e.rt==='c' || (one.e.gone && one.sets.some(set=>set.m || set.km || set.kc));
// Less weight is harder on a machine that helps, so its heaviest weight says nothing.
const heaviest = one=>/assist/i.test(one.e.name)?0:one.sets.reduce((best,set)=>Math.max(best,set.w||0),0);
const named = item=>item.name?.trim() && item.name!=='Quick add';
const earliest = (...days)=>days.filter(Boolean).sort()[0];
const met = (food,key,day)=>food.met(key,food.amount(key,day));

// The months a stretch of days is in: Oct, Oct–Nov, or with the year Oct–Nov ’25, Dec ’25–Jan ’26.
const months = (from,to,years)=>{
  const month = day=>dayName(day,{month:'short'}), year = day=>years?' ’'+day.slice(2,4):'';
  if (from.slice(0,7)===to.slice(0,7)) return month(to)+year(to);
  return month(from)+(from.slice(0,4)===to.slice(0,4)?'':year(from))+'–'+month(to)+year(to);
};
const stretch = (from,to,today)=>{
  if (daysBetween(from,to)>300) return [from,to].map(day=>dayName(day,{month:'short',year:'numeric'})).join('–');
  const year = to.slice(0,4)===today.slice(0,4)?'':', '+to.slice(0,4);
  return dayName(from)+'–'+(from.slice(0,7)===to.slice(0,7)?+to.slice(8):dayName(to))+year;
};
// The square has no room for the long texts. Its name says what the number is.
const every = (n,all,wide)=>{
  if (n<2) return (n?'once':wide?'not':'none')+(wide?' in '+all+' days':'');
  const gap = all/n, text = show(gap<10?+gap.toFixed(1):Math.round(gap));
  return !wide?text:n===all?'every day':text==='1'?'nearly every day':'every '+text+' days';
};

export default ['Overview',[
  ['New, stopped and ahead',[
    {id:'look-tomorrow', name:'Tomorrow at a glance', kind:'list', train:true, words:'next day plan workout muscles calories planned ahead',
      get({food,train,size}) {
        const plan = train.plan?.days.length?train.plan:null, day = shift(food.today,1), at = dateOf(day).getDay(), wide = size[0]>2, rows = [];
        if (plan) {
          const numbered = plan.type==='num', next = numbered && train.nextPlanned()?.day, own = numbered?next?[next]:[]:plan.days.filter(d=>d.day===at && !d.rest);
          if (own.length) {
            const ex = own.flatMap(d=>d.ex).map(one=>({e:train.ex(one.x),n:working(one.sets).length})), by = new Map();
            for (const {e,n} of ex) if (n && trains(e)) for (const muscle of e.p) by.set(muscle,(by.get(muscle)||0)+n);
            rows.push([(numbered?wide?'Next in plan: ':'Next: ':wide?'Workout: ':'')+(own.map(d=>d.name.trim()).filter(Boolean).join(' + ') || 'No name'),count(add(ex,one=>one.n),'set')]);
            const most = [...by].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([muscle])=>MUS[muscle]).join(', ');
            if (most) rows.push([most,wide?'most sets':null]);
          } else rows.push(['Workout',!plan.days.some(d=>d.day===at) && plan.days.some(d=>d.day==null && !d.rest)?'No day set':'Rest day']);
        }
        if (food.log.length) {
          const items = food.itemsOn(day), entered = food.amount('Calories',day), known = food.days().filter(one=>one<food.today && dateOf(one).getDay()===at).map(one=>food.amount('Calories',one)).filter(n=>n!=null).slice(-8);
          rows.push([wide?'Already logged':'Logged',entered!=null?show(entered)+' kcal':items.length?count(items.length,'food'):'Nothing yet']);
          rows.push(['Usual'+(wide?' '+dayName(day,{weekday:'long'}):''),known.length<3?'—':show(median(known))+' kcal']);
        }
        return rows.length?{when:dayName(day,{weekday:'short',month:'short',day:'numeric'}), rows}:{none:'No plan and no food logged'};
      }},
    {id:'look-leftoff', name:'Where you left off before your break', kind:'list', train:true, words:'pause holiday vacation stopped last workout return comeback',
      get({food,train,size}) {
        const {today} = food, days = [...new Set([...food.days(),...train.log.map(w=>w.date)])].sort();
        if (!days.length) return {none:'Nothing logged yet'};
        // Today is not over, so a break that goes on is counted up to yesterday.
        const on = daysBetween(days.at(-1),today)>5;
        let i = days.length-1;
        if (!on) do i--; while (i>=0 && daysBetween(days[i],days[i+1])<6);
        if (i<0) return {none:'No break of 5 days yet'};
        const last = days[i], from = shift(last,1), wide = size[0]>2, rows = [], w = train.log.findLast(w=>w.date<=last), two = range(last,14);
        if (w) {
          const name = w.name.trim(), n = train.between(shift(last,-27),last).length;
          rows.push([wide?'Last workout'+(name && ': '+name):name || 'Workout',date(w.date,today)],wide?['Workouts, 28 days',n]:['Workouts/week',n/4]);
        }
        for (const [key,unit] of [['Calories',''],['Protein',' g']]) {
          const {value} = food.average(key,two);
          if (value!=null) rows.push(wide?[key+', 14 days',show(value)+unit+' a day']:['Avg '+(unit?'protein':'kcal'),show(value)+unit]);
        }
        rows.push(['Last day logged',date(last,today)]);
        return {when:'Break '+(on?'since '+date(from,today):stretch(from,shift(days[i+1],-1),today)), rows};
      }}
  ]],
  ['Goals over time',[
    {id:'look-goalsthen', name:'Goals met: first 30 food days and now', kind:'table', words:'progress start beginning compare calories protein carbs fat then',
      get({food}) {
        const days = food.days().filter(day=>day<food.today);
        if (!food.log.length) return null;
        if (days.length<60) return {none:'Needs 60 days with food'};
        const sides = [days.slice(0,30),days.slice(-30)], years = sides[0][0].slice(0,4)!==sides[1][29].slice(0,4);
        const rows = ['Calories','Protein','Carbs','Fat'].map(key=>[key,...sides.map(side=>{
          const known = side.filter(day=>food.amount(key,day)!=null);
          return known.length?known.filter(day=>met(food,key,day)).length+' of '+known.length:null;
        })]);
        return {head:['Goal',...sides.map(side=>months(side[0],side[29],years))], rows, when:'with today’s goals'};
      }}
  ]],
  ['Changes and habits',[
    {id:'look-every', name:'How often you do each thing, 90 days', kind:'list', train:true, words:'frequency every how many days habits rate average gap',
      get({food,train,size}) {
        const {today} = food, wide = size[0]>2, first = earliest(food.days()[0],train.first);
        if (!first) return {none:'Nothing logged yet'};
        const all = Math.min(90,daysBetween(first,today));
        if (all<14) return {none:'Shows after 14 days'};
        const days = food.finished(all), from = days[0], eaten = days.filter(day=>food.itemsOn(day).length), rows = [];
        const say = (name,on)=>rows.push([name,new Set(on).size]);
        const known = key=>eaten.some(day=>food.amount(key,day)!=null);
        say('Food logged',eaten);
        // Days with food but without the amount: whether the goal was met is not known.
        for (const [name,key] of [[wide?'Calorie goal met':'Calorie goal','Calories'],[wide?'Protein goal reached':'Protein goal','Protein']]) if (!eaten.length || known(key)) say(name,eaten.filter(day=>met(food,key,day)));
        const foods = new Map(), seen = new Map(), on = {strength:[],cardio:[],first:[],heavy:[]};
        for (const item of food.log) if (named(item)) { const id = item.name.trim().toLowerCase(), had = foods.get(id); if (!had || item.date<had) foods.set(id,item.date); }
        for (const {date:day,done} of train.facts()) {
          const now = day>=from && day<today;
          if (now && done.some(one=>one.trains && !ran(one))) on.strength.push(day);
          if (now && done.some(ran)) on.cardio.push(day);
          const before = new Map(done.map(({x})=>[x,seen.get(x)]));
          for (const one of done) {
            const best = heaviest(one), had = before.get(one.x);
            if (now && had===undefined) on.first.push(day);
            if (now && had>0 && best>had) on.heavy.push(day);
            seen.set(one.x,Math.max(seen.get(one.x)||0,best));
          }
        }
        const inside = list=>list.filter(day=>day>=from && day<today);
        say(wide?'Strength workout':'Strength',on.strength);
        say('Cardio',on.cardio);
        say('First-ever food',inside([...foods.values()]));
        say('First-ever exercise',on.first);
        say('New heaviest weight',on.heavy);
        say('Exercise note written',inside(Object.values(train.S.notes).flat().map(note=>note.d)));
        return {rows:rows.sort((a,b)=>b[1]-a[1]).map(([name,n])=>[name,every(n,all,wide)]), ...(!wide?{name:'Every how many days, last '+all}:all<90?{name:'How often you do each thing, '+all+' days'}:{})};
      }},
    {id:'look-floor', name:'At least this much in each of 12 weeks', kind:'facts', train:true, words:'lowest week minimum every floor consistency workouts sets food protein',
      get({food,train,size}) {
        const first = earliest(food.days()[0],train.first);
        if (!first) return {none:'Nothing logged yet'};
        const starts = train.weeks(13).slice(0,-1).filter(start=>shift(start,6)>=first);
        if (starts.length<6) return {none:'Shows after 6 weeks'};
        const weeks = starts.map(start=>range(shift(start,6),7)), least = list=>Math.min(...list), eaten = weeks.map(days=>days.filter(day=>food.itemsOn(day).length));
        const facts = starts.map(start=>train.between(start,shift(start,6))), known = eaten.flat().some(day=>food.amount('Protein',day)!=null);
        const cells = [
          [train.first?least(facts.map(list=>list.length)):null,'Workouts'],
          [train.first?least(facts.map(list=>add(list,fact=>fact.sets))):null,'Sets'],
          [food.days().length?least(eaten.map(days=>days.length)):null,'With food','day'],
          [known?least(eaten.map(days=>days.filter(day=>met(food,'Protein',day)).length)):null,size[0]>2?'Protein goal':'On protein','day']
        ];
        if (!cells.some(([n])=>n)) return {none:'Nothing that you did every week'};
        return {cells:cells.map(([n,label,unit])=>[n,unit && n!=null?n===1?unit:unit+'s':undefined,label]), ...(starts.length<12?{name:'At least this much in each of '+starts.length+' weeks'}:{})};
      }}
  ]]
]];
