// What is eaten on training days, on rest days and around workouts.
import {add, beside, date, groupBy, macros, meals, mean, measures, MUS, percent, range, shift, show, unitOf, weekdays} from '../tools.js';

const amount = (key,n)=>n==null?'—':show(n)+' '+unitOf(key);
// Finished days since the first workout: before it nobody knows if a day was a rest day.
const known = (food,train,n)=>train.first?food.finished(n).filter(day=>day>=train.first):[];
const trainedDays = (train,from,to=train.today)=>new Set(train.between(from,to).map(fact=>fact.date));
const isRun = one=>one.e.rt==='c' || (one.e.gone && one.sets.some(set=>set.m || set.km || set.kc));
// An average of one or two days says nothing: such a bar stays empty.
const bar = (food,key,name,days)=>{ const all = food.average(key,days), value = all.days<3?null:all.value; return {name,value,text:amount(key,value)}; };
const bars = (rows,note)=>rows.some(row=>row.value!=null)?{rows,note}:{none:'Needs 3 logged days of one kind'};
// A meal without food is 0, one without this amount entered is not known.
const mealMean = (food,key,meal,days)=>mean(days.map(day=>food.mealItems(meal,day).length?food.mealAmount(key,meal,day):0).filter(n=>n!=null));
// The finished days with food, those with a workout first and the others second.
const sides = (food,train,n)=>{
  const days = known(food,train,n).filter(day=>food.itemsOn(day).length), trained = trainedDays(train,shift(food.today,-n));
  return [days.filter(day=>trained.has(day)),days.filter(day=>!trained.has(day))];
};
// Finished days with their calories and the cardio calories burned on them. Cardio without calories entered is not known.
const burnedDays = (food,train,n)=>{
  const by = groupBy(train.between(shift(food.today,-n),shift(food.today,-1)),fact=>fact.date);
  return food.finished(n).map(day=>{
    const facts = by.get(day) || [], open = facts.some(fact=>fact.open.burned && !fact.burned);
    return {day, eaten:food.amount('Calories',day), burned:!train.first || day<train.first || open?null:add(facts,fact=>fact.burned)};
  });
};
const parts = [['Morning',0,12],['Afternoon',12,17],['Evening',17,24]];
const named = item=>item.name && item.name.trim() && item.name!=='Quick add';
const idOf = item=>item.name.trim().toLowerCase();

export default ['Food & training',[
  ['Training days and rest days',[
    {id:'fuel-daytype', name:'{Nutrient}: training and rest, {days}', kind:'lanes', asks:{key:0,days:[30,90]}, train:true, words:'workout off day average compare',
      get({food,train,of}) {
        if (!train.first) return null;
        const [on,off] = sides(food,train,of.days);
        return bars([bar(food,of.key,'Training days',on),bar(food,of.key,'Rest days',off)],'average a day');
      }},
    {id:'fuel-goals', name:'Goals met: training and rest, {days}', kind:'table', asks:{days:[30,90]}, train:true, words:'calories protein carbs fat macros target workout off day',
      get({food,train,of}) {
        if (!train.first) return null;
        const both = sides(food,train,of.days);
        const rows = ['Calories',...macros].map(key=>[key,...both.map(days=>{
          const amounts = days.map(day=>food.amount(key,day)).filter(n=>n!=null);
          return amounts.length<3?null:percent(amounts.filter(n=>food.met(key,n)).length/amounts.length*100);
        })]);
        return rows.some(row=>row[1] || row[2])?{head:['Goal','Training','Rest'],rows,when:'share of days'}:{none:'Needs 3 logged days of one kind'};
      }},
    {id:'fuel-mealshift', name:'{Nutrient} by meal, training and rest', kind:'table', asks:{key:0}, train:true, words:'breakfast lunch dinner snacks workout off day change difference',
      get({food,train,of:{key}}) {
        if (!train.first) return null;
        const both = sides(food,train,60).map(days=>days.filter(day=>food.amount(key,day)!=null));
        if (both.some(days=>days.length<3)) return {none:'Needs 3 logged days of each kind'};
        // The change is that of the two numbers as they are written.
        const seen = n=>{ const written = +show(n).replaceAll(',',''); return Number.isFinite(written)?written:n; };
        const rows = meals.map(meal=>{
          const [on,off] = both.map(days=>mealMean(food,key,meal,days)), change = on==null || off==null?null:+(seen(on)-seen(off)).toFixed(3);
          return [meal,on,off,change>0?'+'+show(change):change];
        });
        return {head:['Meal','Training','Rest','Change'],rows,when:unitOf(key)+' a day, 60 days'};
      }},
    {id:'fuel-inarow', name:'{Nutrient} on days in a row', kind:'rows', asks:{key:0}, train:true, words:'training rest consecutive second third back to back',
      get({food,train,of}) {
        if (!train.first) return null;
        const all = known(food,train,92), trained = trainedDays(train,shift(food.today,-92)), from = shift(food.today,-90), groups = [[],[],[],[],[],[]];
        if (all.filter(day=>food.amount(of.key,day)!=null).length<14) return {none:'Needs 14 days with it logged'};
        let was = null, n = 0;
        // Two days more than the 90, to know which day in a row the first one is.
        for (const day of all) {
          const on = trained.has(day);
          n = on===was?n+1:1;
          was = on;
          if (day>=from) groups[(on?0:3)+Math.min(n,3)-1].push(day);
        }
        const names = ['training','rest'].flatMap(type=>['1st','2nd','3rd+'].map(nth=>nth+' '+type+' day'));
        return bars(groups.map((days,i)=>bar(food,of.key,names[i],days)),'average, 90 days');
      }},
    {id:'fuel-foods', name:'Foods of training and rest days, {days}', kind:'list', asks:{days:[30,90]}, train:true, words:'workout off day more often lean',
      get({food,train,of}) {
        if (!train.first) return null;
        const both = sides(food,train,of.days);
        if (both.some(days=>days.length<3)) return {none:'Needs 3 logged days of each kind'};
        const by = new Map();
        both.forEach((days,side)=>{ for (const day of days) for (const item of food.itemsOn(day)) if (named(item)) {
          const id = idOf(item), one = by.get(id) || {name:'',last:'',days:[new Set(),new Set()]};
          if (day>=one.last) { one.name = item.name.trim(); one.last = day; }
          one.days[side].add(day);
          by.set(id,one);
        } });
        const all = [...by.values()].filter(one=>one.days[0].size+one.days[1].size>=3)
          .map(one=>{ const [on,off] = one.days.map((set,side)=>set.size/both[side].length*100); return {name:one.name,on,off,lean:on-off}; });
        const most = sign=>all.filter(one=>one.lean*sign>1e-9).sort((a,b)=>(b.lean-a.lean)*sign).slice(0,3);
        const [on,off] = [most(1),most(-1)], rows = [0,1,2].flatMap(i=>[on[i],off[i]]).filter(Boolean);
        return rows.length?{rows:rows.map(one=>[one.name,percent(one.on)+' / '+percent(one.off)]),when:'training / rest days'}:{none:'No named food leans to either'};
      }},
    {id:'fuel-today', name:'{Nutrient} today vs a day like this', kind:'num', asks:{key:0}, train:true, words:'against so far usual average training rest workout',
      get({food,train,of:{key}}) {
        const plan = train.planToday(), on = train.log.at(-1)?.date===food.today || !!train.S.run || !!(plan && !plan.rest);
        const {value:usual,days} = food.average(key,sides(food,train,60)[on?0:1]), now = food.amount(key,food.today);
        // Food today without this amount entered: not known.
        if (days<3 || !usual || (now==null && food.itemsOn(food.today).length)) return null;
        const goal = 'of '+show(usual), unit = goal+' '+unitOf(key);
        return {value:beside(now||0,usual), unit:unit.length>11?goal:unit, name:key+' today vs usual '+(on?'training':'rest')+' day'};
      }}
  ]],
  ['Around your workouts',[
    {id:'fuel-around', name:'{Nutrient} around a workout', kind:'lanes', asks:{key:0}, train:true, words:'day before after training average',
      get({food,train,of}) {
        if (!train.first) return null;
        const dates = [...trainedDays(train,shift(food.today,-59))];
        if (dates.length<3) return {none:'Needs 3 workout days in 60 days'};
        const near = by=>dates.map(day=>shift(day,by)).filter(day=>day<food.today);
        return bars([bar(food,of.key,'Day before',near(-1)),bar(food,of.key,'Workout day',near(0)),bar(food,of.key,'Day after',near(1))],'average, 60 days');
      }},
    {id:'fuel-clock', name:'Meal calories by workout time', kind:'table', train:true, words:'morning afternoon evening breakfast lunch dinner snacks time of day kcal',
      get({food,train}) {
        if (!train.first) return null;
        const first = new Map();
        for (const {date:day,w} of train.between(shift(food.today,-90),shift(food.today,-1))) if (w.at && !first.has(day) && food.amount('Calories',day)!=null) first.set(day,new Date(w.at).getHours());
        const days = parts.map(([,from,to])=>[...first].filter(([,hour])=>hour>=from && hour<to).map(([day])=>day));
        if (days.every(list=>list.length<3)) return {none:'Needs 3 logged days, same daytime'};
        const rows = meals.map(meal=>[meal,...days.map(list=>list.length<3?null:mealMean(food,'Calories',meal,list))]);
        return {head:['Meal',...parts.map(([name])=>name)],rows,when:'kcal a day, 90 days'};
      }},
    {id:'fuel-planfoods', name:'Usual foods on the next plan day', kind:'list', train:true, words:'workout today planned often logged',
      get({food,train}) {
        if (!train.plan) return {none:'No plan yet'};
        const next = train.nextPlanned()?.day;
        if (!next) return {none:'No workout planned'};
        const twins = train.plan.days.filter(day=>!day.rest && day.name===next.name).length>1 && next.day!=null;
        const title = 'Usual foods on '+(twins?weekdays[next.day].slice(0,3)+' ':'')+next.name.trim(), name = next.name.trim() && title.length<=40?{name:title}:{};
        const dates = [...new Set(train.log.filter(w=>w.day===next.id && w.date<food.today).map(w=>w.date))];
        if (!dates.length) return {none:'Not trained before today',...name};
        const days = dates.filter(day=>food.itemsOn(day).length).slice(-10);
        if (days.length<3) return {none:'Needs 3 of its days with food',...name};
        const by = new Map();
        for (const day of days) for (const item of food.itemsOn(day)) if (named(item)) {
          const one = by.get(idOf(item)) || {days:new Set()};
          one.name = item.name.trim();
          one.days.add(day);
          by.set(idOf(item),one);
        }
        const rows = [...by.values()].filter(one=>one.days.size>1).sort((a,b)=>b.days.size-a.days.size).slice(0,60).map(one=>[one.name,one.days.size+' of '+days.length]);
        return rows.length?{rows,when:'last '+days.length+' logged',...name}:{none:'No named food more than once',...name};
      }},
    {id:'fuel-match', name:'{Nutrient} and {total} by week', kind:'scatter', asks:{key:0,measure:0}, train:true, words:'weekly together compare relation against',
      get({food,train,of:{key,measure}}) {
        if (!train.first) return null;
        const points = train.weeks(13).slice(0,-1).filter(start=>shift(start,6)>=train.first).map(start=>{
          const eaten = food.average(key,range(shift(start,6),7));
          return {x:eaten.days<3?null:eaten.value, y:train.total(measure,start,shift(start,6))};
        }).filter(point=>point.x!=null && point.y!=null);
        if (points.length<4) return {none:'Needs 4 weeks with both'};
        if (!points.some(point=>point.y>0)) return {none:'No '+measures[measure].name.toLowerCase()+' in logged weeks'};
        return {points, x:key+' a day', y:measures[measure].name, when:'12 weeks'};
      }}
  ]],
  ['By kind of workout',[
    {id:'fuel-size', name:'{Nutrient} by workout volume', kind:'lanes', asks:{key:0}, train:true, words:'light big heavy hard session weight lifted',
      get({food,train,of}) {
        if (!train.first) return null;
        const by = groupBy(train.between(shift(food.today,-90),shift(food.today,-1)),fact=>fact.date);
        const days = [...by].map(([day,facts])=>({day,volume:add(facts,fact=>fact.volume)})).filter(one=>one.volume>0 && food.amount(of.key,one.day)!=null).sort((a,b)=>a.volume-b.volume);
        if (days.length<9) return {none:'Needs 9 lift days with it logged'};
        const third = n=>days.filter((_,i)=>Math.floor(i*3/days.length)===n).map(one=>one.day);
        return bars(['Lowest third','Middle third','Highest third'].map((name,i)=>bar(food,of.key,name,third(i))),'average, 90 days');
      }},
    {id:'fuel-muscleday', name:'{Nutrient} by most trained muscle', kind:'rows', asks:{key:0}, train:true, words:'chest back legs day split average',
      get({food,train,of}) {
        if (!train.first) return null;
        const by = [...groupBy(train.between(shift(food.today,-90),shift(food.today,-1)),fact=>fact.date)].filter(([day])=>food.amount(of.key,day)!=null), days = {};
        for (const [day,facts] of by) {
          const sets = {};
          for (const fact of facts) for (const one of fact.done) if (one.trains) for (const muscle of one.e.p) sets[muscle] = (sets[muscle] || 0)+one.n;
          const most = Math.max(0,...Object.values(sets));
          for (const muscle in sets) if (sets[muscle]===most) (days[muscle] ||= []).push(day);
        }
        const rows = Object.entries(days).filter(([,list])=>list.length>2).sort((a,b)=>b[1].length-a[1].length).slice(0,7).map(([muscle,list])=>bar(food,of.key,MUS[muscle],list)).sort((a,b)=>b.value-a.value);
        return rows.length?{rows,note:'average, 90 days'}:{none:'Needs 3 logged days of one muscle'};
      }},
    {id:'fuel-sessiontype', name:'{Nutrient}: strength, cardio or both', kind:'table', asks:{key:0}, train:true, words:'weights lifting running workout type average',
      get({food,train,of}) {
        const by = groupBy(train.between(shift(food.today,-90),shift(food.today,-1)),fact=>fact.date), days = [[],[],[]];
        for (const [day,facts] of by) {
          if (food.amount(of.key,day)==null) continue;
          const done = facts.flatMap(fact=>fact.done), cardio = done.some(isRun), strength = done.some(one=>one.trains && !isRun(one));
          if (cardio || strength) days[cardio && strength?2:cardio?1:0].push(day);
        }
        return days.some(list=>list.length)?{head:['Workout','Days','Average'],rows:['Strength','Cardio','Both'].map((name,i)=>[name,days[i].length,amount(of.key,food.average(of.key,days[i]).value)]),when:'90 days'}:null;
      }}
  ]],
  ['Cardio and calories',[
    {id:'fuel-cardiofood', name:'Last cardio in your foods', kind:'list', train:true, words:'burned calories kcal equal banana worth',
      get({food,train}) {
        if (!train.first) return null;
        const last = train.facts().findLast(fact=>fact.burned>0);
        if (!last) return {none:'No cardio calories logged yet'};
        const by = new Map();
        for (const item of food.recent(90)) if (named(item)) {
          const one = by.get(idOf(item)) || {n:0,known:[]};
          one.name = item.name.trim();
          one.n++;
          if (item.Calories!=null) one.known.push(item.Calories);
          by.set(idOf(item),one);
        }
        const rows = [...by.values()].filter(one=>add(one.known)>0).sort((a,b)=>b.n-a.n).slice(0,60).map(one=>[one.name,show(last.burned/mean(one.known))+' ×']);
        return rows.length?{rows,when:show(last.burned)+' kcal, '+date(last.date,food.today)}:{none:'No named foods with calories'};
      }},
    {id:'fuel-eatback', name:'Average extra on cardio days, {days}', kind:'facts', asks:{days:[30,90]}, train:true, words:'burned eaten back more kcal calories',
      get({food,train,of}) {
        if (!train.first) return null;
        const days = burnedDays(food,train,of.days).filter(one=>one.eaten!=null && one.burned!=null), ran = days.filter(one=>one.burned>0), other = days.filter(one=>!one.burned);
        if (ran.length<3) return {none:'Needs 3 days of food + cardio kcal'};
        if (other.length<3) return {none:'Needs 3 food days without cardio'};
        const burned = mean(ran.map(one=>one.burned)), extra = mean(ran.map(one=>one.eaten))-mean(other.map(one=>one.eaten));
        return {cells:[[burned,'kcal','Burned'],[extra,'kcal','Ate extra'],[percent(Math.max(0,extra/burned*100)),undefined,'Eaten back']]};
      }},
    {id:'fuel-net', name:'Calories eaten minus cardio, {days}', kind:'line', asks:{days:[30,90]}, train:true, words:'net after burned goal kcal',
      get({food,train,of}) {
        if (!train.first) return null;
        const days = burnedDays(food,train,of.days);
        if (!days.some(one=>one.burned>0)) return {none:'No cardio calories in '+of.days+' days'};
        const points = days.map(one=>({value:one.eaten==null || one.burned==null?null:one.eaten-one.burned})), value = mean(points.map(point=>point.value).filter(n=>n!=null));
        return value==null?null:{value, unit:'kcal', when:'average, line is goal', points, mark:food.goal('Calories')};
      }},
    {id:'fuel-turned', name:'Days over goal undone by cardio, {days}', kind:'num', asks:{days:[30,90]}, train:true, words:'calories burned above net brought back',
      get({food,train,of}) {
        const goal = food.goal('Calories'), days = burnedDays(food,train,of.days).filter(one=>one.eaten!=null && one.burned!=null);
        if (!days.length) return null;
        const above = days.filter(one=>one.eaten>goal), back = above.filter(one=>one.eaten-one.burned<=goal).length;
        return {value:back, unit:above.length?'of '+above.length:'days', period:of.days+' days', name:'Days over calorie goal undone by cardio'};
      }}
  ]]
]];
