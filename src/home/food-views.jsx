// What the food widgets draw.
import {dayName, macros, meals, recentFoods} from '../log.js';
import {minerals, vitamins} from '../nutrients.js';
import {range, unitOf} from './figures.js';
import {show, count, amountOf, weekday, letter, date, percent, percents, typed, beside, clamp, Name, Figure, Num, Facts, Chart, Bars, Line, Lanes, List, Stack, Ring, Month, byDay, noFood} from './pieces.jsx';

const goalOf = (food,key)=>typed(food.goal(key))+' '+unitOf(key);
// The amount of a day, or of a usual one: just under the goal it never reads as the goal.
const daily = (food,key,value)=>value==null?'—':beside(value,food.goal(key));
// The letters under the bars. For a mineral its symbol.
const symbols = {Calcium:'Ca',Chloride:'Cl',Chromium:'Cr',Copper:'Cu',Iodine:'I',Iron:'Fe',Magnesium:'Mg',Manganese:'Mn',Molybdenum:'Mo',Phosphorus:'P',Potassium:'K',Selenium:'Se',Zinc:'Zn'};
// Words for an empty list that has food to look at.
const nothing = (food,words)=>food.log.length?words:noFood;

export const foodViews = {
  left({food,of,size,name}) {
    const left = food.left(of.key), past = left<0, goal = food.goal(of.key);
    return <Num size={size} value={left==null?null:past?show(-left):beside(left,goal)} unit={unitOf(of.key)} name={(past?of.key+' over':name)+' today'} note={(past?'goal ':'of ')+goalOf(food,of.key)}/>;
  },
  level({food,of,size,name}) {
    if (of.look==='ring' && size[1]===2) return foodViews.ring({food,of,name});
    const value = food.amount(of.key,food.today), goal = food.goal(of.key), share = clamp(value/goal)*100+'%';
    return <><i className={size[0]>size[1]?'level across':'level'} style={size[0]>size[1]?{width:share}:{height:share}}/>
      <Num size={size} value={value==null?null:beside(value,goal)} unit={unitOf(of.key)} name={name} note={'of '+goalOf(food,of.key)}/></>;
  },
  // The ring is a look of level, and dots a look of lately: neither is a widget of its own.
  ring({food,of,name}) {
    const value = food.amount(of.key,food.today), goal = food.goal(of.key);
    return <><Ring share={value/goal}><Figure value={value==null?null:percent(value/goal*100)}/><span className="w-note">of {goalOf(food,of.key)}</span></Ring><Name>{name}</Name></>;
  },
  lately({food,of,size,name}) {
    if (of.days>7 && size[0]===2) return foodViews.dots({food,of,name});
    return <Chart value={daily(food,of.key,food.amount(of.key,food.today))} unit={unitOf(of.key)} when="today" name={name}><Bars points={byDay(food,of.key,of.days)} mark={food.goal(of.key)}/></Chart>;
  },
  dots({food,of,name}) {
    const goal = food.goal(of.key), days = byDay(food,of.key,30), known = days.filter(d=>d.value!=null).length;
    return <Chart value={known} unit={known===1?'day':'days'} when="logged" name={name}><span className="dots">
      {days.map(d=><i key={d.day} className={(d.value===0?'zero':'')+(d.now?' now':'')}>{d.value>0 && <b style={{scale:String(Math.max(.22,Math.sqrt(clamp(d.value/goal))))}}/>}</i>)}</span></Chart>;
  },
  average({food,of,size,name}) {
    const {value,days} = food.average(of.key,food.finished(of.days));
    return <Num size={size} value={daily(food,of.key,value)} unit={unitOf(of.key)} name={name} period={of.days+' days'} note={days && days<of.days?days+' logged':undefined}/>;
  },
  streak({food,of,size,name}) {
    const n = food.streak(of.key);
    return <Num size={size} value={n} unit={n===1?'day':'days'} name={name} note="on goal"/>;
  },
  byMeal({food,of,name}) {
    const unit = unitOf(of.key), rows = meals.map(meal=>{ const value = food.mealAmount(of.key,meal); return {name:meal,value,text:value==null?'—':show(value)}; });
    return <><span className="w-plot"><Lanes rows={rows}/></span><span className="w-foot"><Name>{name}</Name><span className="w-note">{unit} today</span></span></>;
  },
  topFoods({food,of,size,name}) {
    // In the narrow list the unit is said once, so the names keep their room.
    const unit = unitOf(of.key), narrow = size[0]===2, known = food.recent(of.days).filter(f=>f[of.key]!=null).length, when = of.days===1?'today':of.days+' days', none = of.days===1?'today':'in '+when;
    return <List size={size} name={name} when={narrow?unit+', '+when:when} empty={nothing(food,known || !food.recent(of.days).length?'None '+none:'No amounts '+none)}
      rows={food.top(of.key,of.days).map(f=>({name:f.name,value:amountOf(f.value,narrow?'':unit)}))}/>;
  },
  trend({food,of,size,name}) {
    const points = food.weekly(of.key,12).map(value=>({value}));
    return <Chart value={daily(food,of.key,points.at(-1).value)} unit={unitOf(of.key)} when={size[0]===4?'a day, last 7 days':'7-day average'} name={name+', 12 weeks'} label={name+', the daily average of each of the last 12 weeks'}><Line points={points} mark={food.goal(of.key)}/></Chart>;
  },
  most({food,of,size,name}) {
    const best = food.most(of.key);
    return <Num size={size} value={best?daily(food,of.key,best.value):null} unit={unitOf(of.key)} name={name} period={best && (best.day.slice(0,4)===food.today.slice(0,4)?date(best.day,food.today):dayName(best.day,{month:'short',year:'numeric'}))}/>;
  },
  hits({food,of,size,name}) {
    const days = food.hits(of.key,30), known = days.filter(d=>d.met!=null).length, hit = days.filter(d=>d.met).length;
    return <><span className="w-top w-line"><Figure value={known?hit:null} unit="of 30 days"/>{!known?<span className="w-note">30 days</span>:size[0]===4 && <span className="w-note">{known} logged</span>}</span>
      <span className="ticks" role="img" aria-label={hit+' of '+count(known,'logged day')+' on goal in 30 days'}>{days.map(d=><i key={d.day} className={d.met==null?'unknown':d.met?'yes':'no'}/>)}</span><Name one>{name}</Name></>;
  },
  byWeekday({food,of,size,name}) {
    const days = food.weekdays(of.key,56), now = weekday(food.today), own = days.find(d=>weekday(d.day)===now);
    return <Chart value={daily(food,of.key,own.value)} unit={unitOf(of.key)} when={size[0]===4?'on a usual '+dayName(food.today,{weekday:'long'}):'usual '+now} name={name+', 8 weeks'} label={name+', the average of the last 8 weeks'}>
      <Bars pins points={days.map(d=>({value:d.value,now:d===own,label:letter(d.day)}))} mark={food.goal(of.key)}/></Chart>;
  },
  versusDay({food,of,size,name}) {
    const text = value=>daily(food,of.key,value)+(value==null?'':' '+unitOf(of.key)), now = food.amount(of.key,food.today), then = food.amount(of.key,range(food.today,2)[0]);
    return <><span className="w-plot"><Lanes rows={[{name:'Today',value:now,text:text(now)},{name:'Yesterday',value:then,text:text(then),now:false}]}/></span>{size[1]>1?<Name>{name}</Name>:<Name one>{of.key}</Name>}</>;
  },
  day({food}) {
    const eaten = food.amount('Calories',food.today)||0, left = food.left('Calories');
    return <span className="glance"><Ring share={eaten/food.goal('Calories')}><Figure value={left==null?null:left<0?show(-left):beside(left,food.goal('Calories'))}/><span className="w-note">{left<0?'kcal over':'kcal left'}</span></Ring>
      <Lanes full={1} rows={macros.map(key=>{ const value = food.amount(key,food.today); return {name:key,value:value==null?null:value/food.goal(key),text:(value==null?'—':beside(value,food.goal(key)))+' / '+goalOf(food,key)}; })}/></span>;
  },
  macros({food,size,name}) {
    // The bars fill with what was eaten, as they do in Day at a glance. The words say what is left.
    const rows = macros.map(key=>{ const left = food.left(key), goal = food.goal(key), eaten = food.amount(key,food.today); return {name:key,value:eaten==null?null:eaten/goal,amount:left==null?null:left<0?show(-left):beside(left,goal),unit:left==null?undefined:left<0?'g over':'g'}; });
    if (size[1]===1) return <><Facts cells={rows.map(r=>[r.amount,r.unit,r.name])}/><Name>{name+' today'}</Name></>;
    return <><span className="w-plot"><Lanes full={1} rows={rows.map(r=>({name:r.name,value:r.value,text:r.amount==null?'—':r.amount+' '+r.unit}))}/></span><Name>{name+' today'}</Name></>;
  },
  macroSplit({food,of,size,name}) {
    const items = food.recent(of.days), known = macros.filter(key=>items.some(item=>item[key]!=null)).length;
    const when = of.days===1?'today':'in '+of.days+' days';
    return <Stack size={size} name={name} parts={food.split(of.days)} empty={nothing(food,known===3?'0 g of macros '+when:known?'Not all macros entered':items.length?'No macros entered':'None '+when)}/>;
  },
  eatenList({food,size,name}) {
    const items = food.itemsOn(food.today);
    return <List size={size} name={name} when={count(items.length,'food')} empty="Nothing logged today" rows={[...items].reverse().map(f=>({name:f.name,value:show(f.Calories)+' kcal'}))}/>;
  },
  recentList:({food,size,name})=><List size={size} name={name} total={food.names()} empty={nothing(food,'No named foods yet')} rows={recentFoods(food.log).map(f=>({name:f.name,value:show(f.Calories)+' kcal'}))}/>,
  savedList:({food,size,name})=><List size={size} name={name} empty="No saved foods yet" rows={food.saved.map(f=>({id:f.id,name:f.name,value:show(f.Calories)+' kcal'}))}/>,
  microBars({food,of,size,name}) {
    // Sodium is a limit, not something to reach.
    const list = of.group==='vitamins'?vitamins:minerals.filter(n=>n.key!=='Sodium'), rows = list.map(n=>({value:food.amount(n.key,food.today),goal:food.goal(n.key),label:symbols[n.key]||n.key.replace('Vitamin ','')}));
    const reached = rows.filter(r=>r.value>=r.goal).length, unknown = food.itemsOn(food.today).length>0 && rows.every(r=>r.value==null);
    return <Chart value={unknown?null:reached} unit={'of '+rows.length} when="reached" name={name}><Bars tubes mark={1} points={rows.map(r=>({value:r.value==null?null:Math.min(1,r.value/r.goal),now:true,label:size[0]===4?r.label:undefined}))}/></Chart>;
  },
  lowest:({food,size,name})=><List size={size} name={name} when="7 days" empty={nothing(food,food.finished(7).some(day=>food.itemsOn(day).length)?'No amounts in 7 days':'None in 7 days')} rows={food.lowest(7).map(m=>({name:m.name,value:percent(m.share)}))}/>,
  foodDays({food,name}) {
    const n = range(food.today,+food.today.slice(8)).filter(day=>food.itemsOn(day).length).length;
    return <Month food={food} name={name} value={n} unit={n===1?'day':'days'} has={day=>day<=food.today && food.itemsOn(day).length>0}/>;
  },
  foodStreak({food,size,name}) { const n = food.logStreak(); return <Num size={size} value={n} unit={n===1?'day':'days'} name={name} small="Food streak"/>; },
  entries({food,size,name}) { const n = food.itemsOn(food.today).length; return <Num size={size} value={n} name={name} small="Foods today"/>; },
  mealShare({food,of,name}) {
    const parts = food.mealSplit(of.days), shares = parts && percents(parts.map(part=>part.value));
    return <><span className="w-plot"><Lanes rows={meals.map((meal,i)=>({name:meal,value:parts?.[i].value,text:shares?shares[i]:'—'}))}/></span><Name>{name}</Name></>;
  },
  mealAmount({food,of,size,name}) {
    const value = food.mealAmount(of.key,of.meal);
    return <Num size={size} value={value==null?null:show(value)} unit={unitOf(of.key)} name={name} small={of.key==='Calories'?of.meal+' today':name} period={value!=null?'today':food.mealItems(of.meal).length?'not entered':'not logged'}/>;
  },
  mealList:({food,of,size,name})=><List size={size} name={name} empty="Nothing logged today" when={amountOf(food.mealAmount('Calories',of.meal),'kcal')} rows={[...food.mealItems(of.meal)].reverse().map(f=>({name:f.name,value:show(f.Calories)+' kcal'}))}/>,
  mealMacros({food,of,size,name}) {
    const rows = macros.map(key=>{ const value = food.mealAmount(key,of.meal); return {name:key,value,text:amountOf(value,'g')}; });
    if (size[1]===1) return <><Facts cells={rows.map(r=>[r.value==null?null:show(r.value),r.value==null?undefined:'g',r.name])}/><Name>{name+' today'}</Name></>;
    return <><span className="w-plot"><Lanes rows={rows}/></span><Name>{name+' today'}</Name></>;
  },
  mealPart({food,of,size,name}) {
    const eaten = meals.map(meal=>food.mealAmount('Calories',meal)), own = eaten[meals.indexOf(of.meal)];
    const text = own==null || !eaten.some(n=>n>0)?null:percents(eaten)[meals.indexOf(of.meal)];
    if (size[1]>1) return <><Ring share={text?own/food.amount('Calories',food.today):0}><Figure value={text}/><span className="w-note">of today</span></Ring><Name>{of.meal+' share'}</Name></>;
    return <Num size={size} value={text} name={of.meal+' share'} period="of today"/>;
  },
  mealUsual({food,of,size,name}) {
    const {value,days} = food.usual(of.meal,30);
    return <Num size={size} value={value==null?null:show(value)} unit="kcal" name={name} period="30 days" note={days?days+' logged':undefined}/>;
  },
  mealWeek({food,of,name}) {
    const points = range(food.today,7).map(day=>({value:food.mealAmount('Calories',of.meal,day),now:day===food.today,label:letter(day)}));
    return <Chart value={amountOf(points.at(-1).value)} unit="kcal" when="today" name={name}><Bars points={points}/></Chart>;
  },
  mealOften:({food,of,size,name})=><List size={size} name={name} when="30 days" empty={nothing(food,food.recent(30).some(f=>f.meal===of.meal)?'No named foods in 30 days':'None in 30 days')} rows={food.often(of.meal,30).map(f=>({name:f.name,value:f.value+'×'}))}/>,
  mealLast({food,of,size,name}) {
    const last = food.lastMeal(of.meal);
    return <List size={size} name={name} when={last && date(last.day,food.today)} empty="None before today" rows={(last?.items||[]).map(f=>({name:f.name,value:show(f.Calories)+' kcal'}))}/>;
  },
  date({food,size}) {
    if (size[1]>1) return <><span className="w-date"><strong>{+food.today.slice(8)}</strong><span>{dayName(food.today,{month:'long'})}</span></span><Name>{dayName(food.today,{weekday:'long'})}</Name></>;
    return <Num size={size} value={size[0]===1?+food.today.slice(8):date(food.today)} name={dayName(food.today,{weekday:size[0]===1?'short':'long'})}/>;
  }
};
