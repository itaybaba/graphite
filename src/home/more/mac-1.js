// Protein, carbs and fat together: what is left of them today, days on goal, and the split of the calories between them.
import {add, count, date, dayName, exact, groupBy, macros, meals, percent, percents, range, shift, show, sum, weekDates, weekday} from '../tools.js';

const noun = {Protein:'protein',Carbs:'carbs',Fat:'fat'};
const energy = grams=>grams.map((n,i)=>n*(macros[i]==='Fat'?9:4));
const shares = grams=>{ const parts = energy(grams), all = add(parts); return all?parts.map(n=>n/all*100):null; };
const splitTexts = grams=>grams && add(grams)?percents(energy(grams)):macros.map(()=>null);
const gramsOf = items=>{ const grams = macros.map(key=>sum(items,key)); return grams.includes(null)?null:grams; };
const gramsOn = (food,day)=>{ const grams = macros.map(key=>food.amount(key,day)); return grams.includes(null)?null:grams; };
const total = list=>macros.map((_,i)=>add(list,grams=>grams[i]));
const goals = food=>macros.map(food.goal);
const near = (food,key,value)=>value!=null && exact(Math.abs(value-food.goal(key)))<=exact(food.goal(key)*.1);
const hits = (food,grams)=>macros.filter((key,i)=>near(food,key,grams[i])).length;
const allNear = (food,day)=>{ const grams = gramsOn(food,day); return grams && hits(food,grams)===3; };
// The finished days of the last n with all three amounts.
const known = (food,n)=>food.finished(n).map(day=>({day,grams:gramsOn(food,day)})).filter(one=>one.grams);
// The last n full weeks, the oldest first, each with its known days.
const weeks = (food,n)=>{
  const days = range(shift(weekDates(food.today,food.weekStart)[0],-1),7*n);
  return Array.from({length:n},(_,i)=>({first:days[7*i],list:days.slice(7*i,7*i+7).map(day=>gramsOn(food,day)).filter(Boolean)}));
};
const none = (food,text)=>food.log.length?{none:text}:null;
const signed = n=>n===0?'0':Math.abs(n)<.5?'<1':(n>0?'+':'−')+show(Math.round(Math.abs(n)));
// Food today without one of the amounts leaves what is left of it unknown.
const leftNow = food=>macros.map(food.left);
const unknown = left=>{ const lost = macros.filter((_,i)=>left[i]==null); return lost.length?{none:'No '+(lost.length===3?'macros':noun[lost[0]])+' entered today'}:null; };
// Each food of the last 60 days as it is logged on average, the most logged first.
const portions = food=>[...groupBy(food.recent(60).filter(item=>item.name.trim() && item.name!=='Quick add' && macros.every(key=>item[key]!=null)),item=>item.name.trim().toLowerCase()).values()]
  .map(list=>({name:list.at(-1).name.trim(), times:list.length, grams:macros.map(key=>add(list,item=>item[key])/list.length)})).sort((a,b)=>b.times-a.times);
// How many half portions of three foods come closest to the grams that are left. The third follows from the other two.
const closest = ([a,b,c],left)=>{
  const size = add(c,n=>n*n), top = 40;
  let best = null;
  for (let i=0;i<=top;i++) for (let k=0;k<=top;k++) {
    const rest = left.map((n,m)=>n-(a[m]*i+b[m]*k)/2), j = Math.max(0,Math.min(top,Math.round(2*add(rest,(n,m)=>n*c[m])/size)));
    const off = add(rest,(n,m)=>(n-c[m]*j/2)**2);
    if (!best || off<best.off-1e-9) best = {off,halves:[i,k,j]};
  }
  return best.halves;
};

export default ['Macros',[
  ['Today',[
    {id:'mac-pace', name:'Macros ahead or behind calories today', kind:'swing', words:'protein carbs fat pace goal points',
      get({food}) {
        const eaten = food.amount('Calories',food.today);
        if (!food.itemsOn(food.today).length) return none(food,'No food logged today');
        const share = key=>{ const value = food.amount(key,food.today); return value==null?null:value/food.goal(key)*100; };
        const points = macros.map(key=>({key,value:share(key)==null?null:exact(share(key)-eaten/food.goal('Calories')*100)})), there = points.filter(p=>p.value!=null);
        if (!there.length) return {none:'No macros entered today'};
        const far = there.reduce((a,b)=>Math.abs(b.value)>Math.abs(a.value)?b:a);
        return {value:signed(far.value), unit:Math.abs(far.value)>=.5 && Math.round(Math.abs(far.value))===1?'point':'points', when:noun[far.key]+', % of goal', points:points.map(({key,value})=>({value, now:key===far.key, label:key==='Protein'?'Prot.':key}))};
      }},
    {id:'mac-fit', name:'Do the macros left still fit', kind:'lanes', words:'protein carbs fat calories remaining enough room',
      get({food}) {
        if (!food.log.length) return null;
        const left = leftNow(food), free = food.left('Calories');
        if (unknown(left)) return unknown(left);
        const need = add(energy(left.map(n=>Math.max(0,n)))), spare = Math.round(free)-Math.round(need);
        return {rows:[{name:'Macros left',value:need,text:show(Math.round(need))+' kcal'},{name:'Calories left',value:Math.max(0,free),text:(free<0?'−':'')+show(Math.abs(Math.round(free)))+' kcal'}],
          note:spare<0?show(-spare)+' kcal too many':spare?show(spare)+' kcal spare':'Fits exactly'};
      }},
    {id:'mac-free', name:'Calories free after protein', small:'Free after protein', kind:'num', words:'left remaining flexible',
      get({food}) {
        if (!food.log.length) return null;
        const grams = food.left('Protein');
        if (grams==null) return null;
        const free = Math.round(food.left('Calories')-4*Math.max(0,grams));
        return {value:Math.max(0,free), unit:'kcal', ...(free<0?{note:show(-free)+(grams>0?' short':' over')}:{})};
      }},
    {id:'mac-plate', name:'Food mix closest to the macros left', kind:'list', words:'protein carbs fat foods three portions combine remaining meal idea',
      get({food}) {
        const list = portions(food), left = leftNow(food);
        if (!list.length) return none(food,'No food with all macros in 60 days');
        if (unknown(left)) return unknown(left);
        const open = left.map(n=>Math.max(0,n));
        if (!add(open)) return {none:'No macros left today'};
        // The macro that gives most of the energy. Less than 5 g of it is no food to fill up with.
        const three = macros.map((_,i)=>list.find(({grams})=>{ const parts = energy(grams); return grams[i]>=5 && parts.indexOf(Math.max(...parts))===i; }));
        const lacks = three.findIndex(one=>!one);
        if (lacks>=0) return {none:'No mainly '+noun[macros[lacks]]+' food in 60 days'};
        const halves = closest(three.map(one=>one.grams),open);
        return add(halves)?{when:'usual portions', rows:three.map((one,i)=>[one.name,'×'+show(halves[i]/2)])}:{none:'Less than half a portion left'};
      }},
    {id:'mac-onefood', name:'Foods that fit the macros left', kind:'list', words:'protein carbs fat portion remaining one more snack idea',
      get({food}) {
        const list = portions(food), left = leftNow(food);
        if (!list.length) return none(food,'No food with all macros in 60 days');
        if (unknown(left)) return unknown(left);
        const over = left.findIndex(n=>n<0);
        if (over>=0) return {none:macros[over]+(macros[over]==='Carbs'?' are':' is')+' already over the goal'};
        const all = add(energy(left)), fits = list.map(one=>({...one,share:all?add(energy(one.grams))/all*100:0})).filter(one=>one.share>0 && one.grams.every((n,i)=>exact(n)<=exact(left[i])));
        return fits.length?{when:'share filled', rows:fits.sort((a,b)=>b.share-a.share).slice(0,60).map(one=>[one.name,percent(one.share)])}:{none:'No usual portion fits'};
      }},
    {id:'mac-moved', name:'Moved today’s split most', kind:'text', words:'macro food protein carbs fat changed tipped',
      get({food}) {
        const items = food.itemsOn(food.today), all = gramsOf(items);
        if (!items.length) return none(food,'No food today');
        if (!all) return {none:'Macros missing'};
        const by = [...groupBy(items.filter(item=>macros.some(key=>item[key]>0)),item=>item.name.trim().toLowerCase()).values()], now = shares(all);
        if (by.length<2) return {none:'Needs two foods'};
        const moves = by.map(list=>{ const without = shares(all.map((n,i)=>exact(Math.max(0,n-(sum(list,macros[i])||0))))); return {name:list.at(-1).name.trim(), change:now.map((n,i)=>without?n-without[i]:0)}; });
        const size = one=>add(one.change,Math.abs), top = moves.reduce((a,b)=>size(b)>size(a)?b:a);
        const at = top.change.reduce((best,n,i)=>Math.abs(n)>Math.abs(top.change[best])?i:best,0), points = Math.round(Math.abs(top.change[at]));
        return points?{title:top.name || 'No name', note:noun[macros[at]]+(top.change[at]>0?' +':' −')+count(points,'point')}:{none:'No food did'};
      }}
  ]],
  ['On goal',[
    {id:'mac-all', name:'Days all macros within 10% of goal', kind:'month', words:'protein carbs fat met reached calendar',
      get({food}) {
        const days = range(food.today,+food.today.slice(8)), on = new Map(days.map(day=>[day,gramsOn(food,day)?allNear(food,day):null]));
        // Today is still open, so it is never a miss.
        if (!on.get(food.today)) on.set(food.today,null);
        if (!days.some(day=>gramsOn(food,day))) return none(food,'No day with all macros this month');
        const n = days.filter(day=>on.get(day)).length;
        return {value:n, unit:n===1?'day':'days', day:day=>on.get(day)==null?null:+on.get(day)};
      }},
    {id:'mac-run', name:'Streak: all macros within 10% of goal', kind:'facts', words:'protein carbs fat met row longest run',
      get({food}) {
        const {today} = food, days = food.days().filter(day=>gramsOn(food,day));
        if (!days.length) return none(food,'No day with all macros yet');
        let run = 0, longest = 0, last = '';
        for (const day of days) if (allNear(food,day)) { run = last && shift(last,1)===day?run+1:1; longest = Math.max(longest,run); last = day; }
        if (!last) return {none:'No day like that yet'};
        const now = last>=shift(today,-1)?run:0, unit = n=>n===1?'day':'days';
        return {cells:[[now,unit(now),'Now'],[longest,unit(longest),'Longest'],[last===today?'Today':last.slice(0,4)===today.slice(0,4)?date(last,today):dayName(last,{month:'short',year:'numeric'}),undefined,'Last time']]};
      }},
    {id:'mac-pattern', name:'How macros usually end, {days}', kind:'table', asks:{days:[30,7,90]}, words:'protein carbs fat under over goal pattern common days combination',
      get({food,of}) {
        const list = known(food,of.days);
        if (list.length<5) return none(food,'Needs 5 days with all macros');
        const by = groupBy(list.reverse(),({grams})=>grams.map((n,i)=>near(food,macros[i],n)?'On goal':n<food.goal(macros[i])?'Under':'Over').join());
        return {head:[...macros,'Days'], when:'on goal is within 10%', rows:[...by].sort((a,b)=>b[1].length-a[1].length).map(([key,days])=>[...key.split(','),days.length])};
      }},
    {id:'mac-kcalbest', name:'Macros on goal by calories eaten', kind:'rows', words:'protein carbs fat range best amount days',
      get({food}) {
        const list = known(food,90).map(one=>({...one,kcal:food.amount('Calories',one.day)})).filter(one=>one.kcal!=null).sort((a,b)=>a.kcal-b.kcal), n = list.length;
        if (n<25) return none(food,'Needs 25 days with all macros');
        const rows = [0,1,2,3,4].map(i=>{
          const part = list.slice(Math.round(i*n/5),Math.round((i+1)*n/5)), value = add(part,one=>hits(food,one.grams))/part.length;
          return {name:show(Math.round(part[0].kcal))+'–'+show(Math.round(part.at(-1).kcal))+' kcal',value,text:show(value)+' of 3'};
        });
        return new Set(rows.map(row=>row.name)).size<5?{none:'Too many days with equal calories'}:{full:3, note:'within 10%, 90 days', rows};
      }},
    {id:'mac-evens', name:'Weeks your macros averaged on goal', kind:'checks', words:'protein carbs fat weekly mean',
      get({food}) {
        const items = weeks(food,8).map(({first,list})=>[date(first,food.today),list.length<4?null:hits(food,total(list).map(n=>n/list.length))===3]), counted = items.filter(([,on])=>on!=null).length;
        if (!counted) return none(food,'No past week has all macros 4 days');
        return {value:items.filter(([,on])=>on).length, unit:'of '+count(counted,'week'), when:'within 10%', items};
      }},
    {id:'mac-side', name:'Logged days in a row over or under goal', kind:'lanes', words:'protein carbs fat macros streak above below same side',
      get({food}) {
        const list = food.days().filter(day=>day<food.today && gramsOn(food,day)).reverse();
        if (!list.length) return none(food,'No finished day with all macros');
        const rows = macros.map(key=>{
          const side = day=>Math.sign(exact(food.amount(key,day)-food.goal(key))), first = side(list[0]);
          let n = 0;
          while (first && n<list.length && side(list[n])===first) n++;
          return {name:key,value:n,text:first?(first>0?'over ':'under ')+count(n,'day'):'on goal'};
        });
        return {rows, note:'up to '+(list[0]===shift(food.today,-1)?'yesterday':date(list[0],food.today))};
      }}
  ]],
  ['Split of the calories',[
    {id:'mac-weeks', name:'Macro split week by week', kind:'table', words:'protein carbs fat percent weekly shift history',
      get({food}) {
        const rows = weeks(food,8).reverse().map(({first,list})=>[date(first,food.today),...splitTexts(list.length<3?null:total(list))]);
        return rows.filter(row=>row[1]!=null).length<2?none(food,'Needs 2 full weeks with all macros'):{head:['Week of',...macros], when:'% of calories', rows};
      }},
    {id:'mac-days', name:'Macro split ±5 points of goal, 30 days', kind:'dots', words:'protein carbs fat percent share within matched',
      get({food}) {
        const aim = shares(goals(food)), split = food.finished(30).map(day=>{ const grams = gramsOn(food,day); return grams && shares(grams); }), there = split.filter(Boolean);
        if (!there.length) return none(food,'No day with all macros in 30 days');
        const dots = split.map(one=>one && +one.every((n,i)=>exact(Math.abs(n-aim[i]))<=5)), n = add(dots);
        return {value:n, unit:'of '+count(there.length,'day'), dots};
      }},
    {id:'mac-wdsplit', name:'Macro split by weekday', kind:'table', words:'protein carbs fat percent monday sunday weekend highest lowest',
      get({food,size}) {
        const list = known(food,84);
        if (list.length<14) return none(food,'Needs 14 days with all macros');
        const by = groupBy(list,({day})=>weekday(day)), rows = weekDates(food.today,food.weekStart).map(day=>{ const grams = by.has(weekday(day))?total(by.get(weekday(day)).map(one=>one.grams)):null; return {name:weekday(day),part:grams && shares(grams),texts:splitTexts(grams)}; });
        if (size[1]>2) return {head:['Day',...macros], when:'12 weeks', rows:rows.map(row=>[row.name,...row.texts])};
        // Seven days do not fit in the flat tile: there each macro has its two ends.
        const there = rows.filter(row=>row.part);
        const end = (i,sign)=>{ const row = there.reduce((a,b)=>sign*(b.part[i]-a.part[i])>0?b:a); return row.name+' '+row.texts[i]; };
        return there.length<2?{none:'Needs two different weekdays'}:{head:['Share','Highest','Lowest'], when:'12 weeks', rows:macros.map((key,i)=>[key,end(i,1),end(i,-1)])};
      }},
    {id:'mac-without', name:'Macro split without {meal}', kind:'table', asks:{meal:0}, words:'protein carbs fat percent difference leave out',
      get({food,of}) {
        const items = food.finished(30).flatMap(food.itemsOn), meal = items.filter(item=>item.meal===of.meal), all = gramsOf(items);
        if (!all || !add(all)) return none(food,'Not all macros logged in 30 days');
        if (!meal.length) return {none:'No '+of.meal.toLowerCase()+' in 30 days'};
        const rest = gramsOf(items.filter(item=>item.meal!==of.meal));
        if (!rest || !add(rest)) return {none:'Not all macros in the other meals'};
        // The change is that of the numbers above it.
        const [withIt,without] = [all,rest].map(splitTexts), whole = text=>parseInt(text) || 0;
        return {head:['30 days',...macros], when:'% of calories', rows:[['All food',...withIt],['Without it',...without],['Change',...without.map((text,i)=>signed(whole(text)-whole(withIt[i])))]]};
      }}
  ]],
  ['Meals',[
    {id:'mac-meals', name:'Macro split of each meal, {days}', kind:'table', asks:{days:[30,7,90]}, words:'protein carbs fat percent breakfast lunch dinner snacks',
      get({food,of}) {
        const by = groupBy(food.finished(of.days).flatMap(food.itemsOn),item=>item.meal), rows = meals.map(meal=>[meal,...splitTexts(gramsOf(by.get(meal) || []))]);
        return rows.every(row=>row[1]==null)?none(food,'No meal with all macros in '+of.days+' days'):{head:['Meal',...macros], when:'% of calories', rows};
      }},
    {id:'mac-balmeal', name:'Meals that match your goal split', kind:'lanes', words:'macro protein carbs fat balanced breakfast lunch dinner snacks',
      get({food}) {
        const aim = shares(goals(food)), days = food.finished(30);
        const rows = meals.map(name=>{
          const list = days.map(day=>gramsOf(food.mealItems(name,day))).map(grams=>grams && shares(grams)).filter(Boolean), n = list.filter(one=>one.every((v,i)=>exact(Math.abs(v-aim[i]))<=10)).length;
          return {name,value:list.length?n/list.length:null,text:list.length?n+' of '+list.length:'—'};
        });
        return rows.every(row=>row.value==null)?none(food,'No meal with all macros in 30 days'):{full:1, note:'±10 points, 30 days', rows};
      }},
    {id:'mac-catch', name:'Dinner took macros from under 60% to 90%', kind:'lanes', words:'protein carbs fat caught up behind evening goal',
      get({food}) {
        // A day with nothing but dinner says nothing about how far the other meals got.
        const days = food.finished(60).map(day=>{ const items = food.itemsOn(day); return [items.filter(item=>item.meal==='Dinner'),items.filter(item=>item.meal!=='Dinner')]; }).filter(([dinner,other])=>gramsOf(dinner) && gramsOf(other));
        if (!days.length) return none(food,'Needs dinner and more with macros');
        const rows = macros.map(key=>{
          const goal = food.goal(key), behind = days.map(([dinner,other])=>[sum(dinner,key),sum(other,key)]).filter(([,b])=>exact(b)<exact(goal*.6)), n = behind.filter(([a,b])=>exact(a+b)>=exact(goal*.9)).length;
          return {name:key,value:behind.length?n/behind.length:null,text:behind.length?n+' of '+count(behind.length,'day'):'—'};
        });
        return rows.every(row=>row.value==null)?{none:'Never under 60% without dinner'}:{full:1, note:'of goal, 60 days', rows};
      }},
    {id:'mac-half', name:'Meal by which half the macros are eaten', kind:'lanes', words:'protein carbs fat halfway day breakfast lunch dinner snacks',
      get({food}) {
        const list = known(food,30);
        if (list.length<5) return none(food,'Needs 5 days with all macros');
        const by = groupBy(list.flatMap(({day})=>food.itemsOn(day)),item=>item.meal), rows = macros.map(key=>{
          const amounts = ['Breakfast','Lunch','Snacks','Dinner'].map(meal=>[meal,sum(by.get(meal) || [],key) || 0]), all = add(amounts,([,n])=>n);
          let had = 0;
          for (const [meal,n] of amounts) { had += n; if (all && exact(had/all)>=.5) return {name:key,value:had/all,text:meal+', '+percent(had/all*100)}; }
          return {name:key,value:null,text:'—'};
        });
        return {full:1, note:'30 days, dinner last', rows};
      }}
  ]]
]];
