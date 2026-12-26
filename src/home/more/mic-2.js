// How the 27 vitamins and minerals change over time, what today still needs, and which foods bring them.
import {add, count, date, dayName, exact, groupBy, mean, median, meals, microKeys, minerals, monthOf, percent, shift, show, sum, unitOf, vitamins} from '../tools.js';

// Sodium is a limit and not a target, so it is left out of everything that counts targets.
const targets = microKeys.filter(key=>key!=='Sodium');
const groups = {vitamins:vitamins.map(n=>n.key), minerals:minerals.map(n=>n.key).filter(key=>key!=='Sodium')};
const single = {vitamins:'Vitamin', minerals:'Mineral'};
const families = [['Vitamins A D E K',['Vitamin A','Vitamin D','Vitamin E','Vitamin K']],['B vitamins and C',groups.vitamins.filter(key=>/ (B|C)/.test(key))],
  ['Major minerals',['Calcium','Chloride','Magnesium','Phosphorus','Potassium']],['Trace minerals',['Chromium','Copper','Iodine','Iron','Manganese','Molybdenum','Selenium','Zinc']]];
const brief = key=>key.replace('Vitamin ','');
const inside = key=>key.startsWith('Vitamin')?'vitamin '+brief(key):key.toLowerCase();
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
// Two foods in one row. The shorter one stays whole when there is room for it.
const joined = (a,b,room)=>{ const half = Math.floor(room/2), most = n=>Math.max(half,room-n); return cut(a,most(b.length))+' + '+cut(b,most(a.length)); };
// Rows of [name, second name, value, both in one line]. In the square the second name gets a line of its own.
const twoNames = (list,size)=>{
  if (size[0]>3) return {rows:list.map(([,,value,line])=>[line,value])};
  const rows = list.slice(0,2).flatMap(([name,second,value])=>[[name,value],[second,null]]);
  return {rows, total:rows.length+Math.max(0,list.length-2)};
};
const none = (food,text)=>food.log.length?{none:text}:null;
const amountText = (key,value)=>show(value)+' '+unitOf(key);
const kcalText = n=>n===null?null:show(Math.round(n))+' kcal';

const eaten = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);
const reached = (food,key,value)=>value!=null && exact(value)>=exact(food.goal(key));
const ratio = (food,key,value)=>value/food.goal(key);
const covered = (food,key,value)=>Math.min(1,ratio(food,key,value||0));
const known = (items,key)=>items.filter(item=>item[key]!=null).map(item=>item[key]);

const idOf = item=>(item.name||'').trim().toLowerCase();
const isNamed = item=>idOf(item)!=='' && idOf(item)!=='quick add';
// The different foods in these entries, under the name each had last.
const foodsIn = items=>[...groupBy(items.filter(isNamed),idOf).values()].map(items=>({name:items.at(-1).name.trim(), items}));
// An average entry of a food, as a part of the daily target. An entry without the amount says nothing about it.
const part = (food,items,key)=>{ const all = known(items,key); return all.length?mean(all)/food.goal(key):null; };
const partsOf = (food,items)=>targets.map(key=>part(food,items,key)).filter(n=>n!==null);
// How alike two foods are: each one's parts as shares of their total, and how much of those shares is the same. 0 with fewer than 15 nutrients known in both.
const likeness = (a,b)=>{
  const both = targets.map((_,k)=>k).filter(k=>a[k]!==null && b[k]!==null);
  let x = 0, y = 0, same = 0;
  for (const k of both) { x += a[k]; y += b[k]; }
  if (both.length<15 || !x || !y) return 0;
  for (const k of both) same += Math.min(a[k]/x,b[k]/y);
  return same*100;
};

const tableRows = size=>size[1]>2?8:4;
const more = (rows,size,text)=>rows.length>tableRows(size)?'+'+(rows.length-tableRows(size))+' more, '+text:text;
// The largest rises and the largest drops, as many of each as there is room for.
const ends = (list,room)=>{
  const up = list.filter(one=>one.by>0).sort((a,b)=>b.by-a.by), down = list.filter(one=>one.by<0).sort((a,b)=>a.by-b.by);
  const ups = Math.min(up.length,Math.max(room/2,room-down.length));
  return [...up.slice(0,ups),...down.slice(0,room-ups)];
};
const signed = (n,text)=>(n>0?'+':'−')+text;
// The number that percent() writes: two that read the same are no change.
const whole = n=>n<100?Math.min(99,Math.round(n)):n>100?Math.max(101,Math.round(n)):100;

export default ['Vitamins & minerals',[
  ['Today and yesterday',[
    {id:'mic-pace', name:'{Kind} so far against your usual', kind:'range', asks:{group:0}, words:'today same meals pace compare lowest highest average',
      get({food,of,size}) {
        const today = food.itemsOn(food.today);
        if (!today.length) return none(food,'Nothing logged today');
        const had = new Set(today.map(item=>item.meal)), keys = groups[of.group].filter(key=>food.amount(key,food.today)!=null);
        if (keys.length*2<groups[of.group].length) return {none:'Too few '+of.group+' entered today'};
        // Only what the same meals gave, and only the nutrients that are known today.
        const cover = items=>{ const all = keys.map(key=>[key,sum(items,key)]).filter(([,n])=>n!=null); return all.length?add(all,([key,n])=>covered(food,key,n))/all.length*100:null; };
        const before = food.finished(30).map(day=>food.itemsOn(day).filter(item=>had.has(item.meal))).filter(items=>new Set(items.map(item=>item.meal)).size===had.size).map(cover).filter(n=>n!==null);
        if (before.length<5) return {none:'Needs 5 days with the same meals'};
        const value = cover(today), low = Math.min(value,...before), high = Math.max(value,...before), at = n=>high>low?(n-low)/(high-low):.5;
        return {value:percent(value), when:'of targets today', at:at(value), mark:at(mean(before)), low:(size[0]<4?'':'Lowest ')+percent(low), high:(size[0]<4?'':'Highest ')+percent(high)};
      }},
    {id:'mic-forecast', name:'Nutrients likely short tonight', kind:'list', words:'forecast expected end of day missing low vitamins minerals prediction',
      get({food}) {
        if (!food.log.length) return null;
        const days = eaten(food,30), today = food.itemsOn(food.today);
        if (days.length<7) return {none:'Needs 7 days with food'};
        const open = meals.filter(meal=>!food.mealItems(meal).length).map(meal=>days.map(day=>food.mealItems(meal,day)));
        const all = targets.flatMap(key=>{
          const now = today.length?food.amount(key,food.today):0;
          if (now===null) return [];
          // A day without the meal gave nothing, a meal without the amount is not known.
          const later = open.map(list=>mean(list.map(items=>items.length?sum(items,key):0).filter(n=>n!==null)));
          return later.includes(null) || !days.some(day=>food.amount(key,day)!=null)?[]:[{key,value:now+add(later)}];
        });
        if (!all.length) return {none:today.length && targets.every(key=>food.amount(key,food.today)===null)?'No amounts entered today':'Too few amounts in 30 days'};
        const rows = all.filter(({key,value})=>!reached(food,key,value)).map(one=>({...one,share:ratio(food,one.key,one.value)*100})).sort((a,b)=>a.share-b.share);
        return rows.length?{rows:rows.map(({key,share})=>[key,percent(share)]), when:'of target, expected'}:{none:all.length===targets.length?'All targets likely reached':'None short, '+all.length+' of '+targets.length+' known'};
      }},
    {id:'mic-makeup', name:'Yesterday’s missed {kind} today', kind:'checks', asks:{group:0}, words:'misses made up catch up reached short',
      get({food,of}) {
        const day = shift(food.today,-1);
        if (!food.itemsOn(day).length) return none(food,'No food logged yesterday');
        const had = groups[of.group].filter(key=>food.amount(key,day)!=null), missed = had.filter(key=>!reached(food,key,food.amount(key,day)));
        if (!had.length) return {none:'No '+of.group+' entered yesterday'};
        if (!missed.length) return {none:'No '+of.group+' missed yesterday'};
        const started = food.itemsOn(food.today).length>0, items = missed.map(key=>{ const now = food.amount(key,food.today); return [brief(key),now===null && started?null:reached(food,key,now)]; });
        if (items.length===1) return {none:'Only '+inside(missed[0])+', '+(items[0][1]===null?'not known today':items[0][1]?'reached today':'not yet reached')};
        return {value:items.filter(([,on])=>on).length, unit:'of '+items.length, when:'reached today', items};
      }},
    {id:'mic-room', name:'Calories left for open nutrient targets', kind:'facts', words:'room vitamins minerals possible reach still today',
      get({food}) {
        if (!food.log.length) return null;
        const days = eaten(food,30), before = days.flatMap(food.itemsOn), left = food.left('Calories'), started = food.itemsOn(food.today).length>0;
        const now = targets.map(key=>[key,food.amount(key,food.today)]).filter(([,n])=>n!==null || !started);
        // What a calorie of the usual food brings, from the entries that have both.
        const rate = new Map(targets.flatMap(key=>{ const items = before.filter(item=>item[key]!=null && item.Calories!=null), kcal = add(items,item=>item.Calories); return kcal>0?[[key,add(items,item=>item[key])/kcal]]:[]; }));
        if (!now.length) return {none:'No amounts entered today'};
        if (!rate.size && !started) return {none:'No amounts in 30 days'};
        const open = now.filter(([key,n])=>!reached(food,key,n)), able = open.filter(([key,n])=>rate.has(key) && reached(food,key,(n||0)+left*rate.get(key)));
        return {cells:[[left===null?null:Math.abs(left),'kcal',left<0?'Over goal':'Left'],[open.length,'of '+now.length,'Still open'],[left===null?null:left<=0?0:days.length<7 || !rate.size?null:able.length,undefined,'Within reach']]};
      }},
    {id:'mic-unusual', name:'Out of the ordinary yesterday', kind:'list', words:'unusual vitamins minerals above below average more less than normal sodium',
      get({food,size}) {
        const day = shift(food.today,-1);
        if (!food.itemsOn(day).length) return none(food,'No food logged yesterday');
        const before = food.finished(31).slice(0,-1), all = microKeys.flatMap(key=>{
          const value = food.amount(key,day), usual = food.average(key,before);
          return value!==null && usual.days>=10 && usual.value>0?[{key,by:(value/usual.value-1)*100}]:[];
        });
        if (!all.length) return {none:microKeys.some(key=>food.amount(key,day)!=null)?'Needs 10 days before yesterday':'No amounts entered yesterday'};
        const rows = ends(all.filter(one=>Math.abs(one.by)>=10),size[1]>2?8:4);
        return rows.length?{rows:rows.map(({key,by})=>[key,signed(by,by>0?show(Math.round(by))+'%':percent(-by))]), when:'vs 30-day average'}:{none:'All within 10% of your average'};
      }}
  ]],
  ['Over time',[
    {id:'mic-changes', name:'{Kind} up and down, {days}', kind:'list', asks:{group:0,days:[30,7,14,90]}, words:'change rise drop more less trend before',
      get({food,of,size}) {
        const {group,days} = of, all = food.finished(days*2), least = Math.max(3,Math.round(days/6));
        const list = groups[group].flatMap(key=>{
          const [was,now] = [all.slice(0,days),all.slice(days)].map(part=>food.average(key,part));
          if (was.days<least || now.days<least) return [];
          const [a,b] = [was,now].map(one=>ratio(food,key,one.value)*100);
          return [{key,a,b,by:whole(b)-whole(a)}];
        });
        if (!list.length) return none(food,'Too few days with amounts');
        const rows = ends(list,size[1]>2?8:4);
        return rows.length?{rows:rows.map(({key,a,b,by})=>size[0]<4?[brief(key),signed(by,show(Math.abs(by))+'%')]:[key,percent(a)+' to '+percent(b)]), when:size[0]<4?'of target, vs before':'of target, before to now'}:{none:'No change in '+days+' days'};
      }},
    {id:'mic-spread', name:'{Kind} that swing the most', kind:'table', asks:{group:0}, words:'vary uneven steady range low high day',
      get({food,of}) {
        const days = food.finished(30), rows = groups[of.group].flatMap(key=>{
          const all = days.map(day=>food.amount(key,day)).filter(n=>n!==null).sort((a,b)=>a-b), out = Math.floor(all.length/10);
          if (all.length<10) return [];
          // One day in ten is lower than the low one, and one in ten higher than the high one.
          const [low,high] = [all[out],all.at(-1-out)].map(n=>ratio(food,key,n)*100);
          return [{key,low,high}];
        }).sort((a,b)=>(b.high-b.low)-(a.high-a.low));
        return rows.length?{head:[single[of.group],'Low day','High day'], rows:rows.map(({key,low,high})=>[brief(key),percent(low),percent(high)]), when:'of target, 30 days'}:none(food,'Needs 10 of 30 days with amounts');
      }},
    {id:'mic-families', name:'Vitamin and mineral families, {days}', kind:'lanes', asks:{days:[30,7,14,90]}, words:'groups fat soluble b vitamins trace major covered',
      get({food,of}) {
        const days = food.finished(of.days);
        const rows = families.map(([name,keys])=>{
          const all = keys.flatMap(key=>{ const got = days.map(day=>food.amount(key,day)).filter(n=>n!==null); return got.length>2?[add(got,n=>covered(food,key,n))/got.length]:[]; });
          return {name, value:all.length?exact(mean(all)*100):null};
        });
        return rows.some(row=>row.value!==null)?{rows:rows.map(row=>({...row,text:row.value===null?'—':percent(row.value)})), full:100, note:'of daily targets'}:none(food,'Needs 3 days with amounts');
      }},
    {id:'mic-highs', name:'New highs in vitamins and minerals', kind:'table', words:'record most in a day best highest ever',
      get({food,size}) {
        if (!food.log.length) return null;
        const from = shift(food.today,-29), tops = targets.map(key=>({key,n:0,top:null}));
        for (const day of food.days()) {
          const items = food.itemsOn(day);
          for (const one of tops) {
            let value = 0, had = false;
            for (const item of items) if (item[one.key]!=null) { value += item[one.key]; had = true; }
            if (!had) continue;
            if (!one.top || (value>one.top.value && exact(value)>exact(one.top.value))) one.top = {key:one.key,day,value,before:one.n};
            one.n++;
          }
        }
        if (!tops.some(one=>one.n>14)) return {none:'Needs 15 days with amounts'};
        const rows = tops.map(one=>one.top).filter(top=>top?.value>0 && top.before>=14 && top.day>=from).sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);
        return rows.length?{head:['Nutrient','Day','Amount'], rows:rows.map(({key,day,value})=>[key,dayName(day),amountText(key,value)]), when:more(rows,size,'30 days')}:{none:'No new high in 30 days'};
      }},
    {id:'mic-first', name:'Targets reached for the first time', kind:'list', words:'vitamins minerals ever latest date milestone new',
      get({food,size}) {
        if (!food.log.length) return null;
        const days = food.days(), rows = targets.map(key=>({key,day:days.find(day=>reached(food,key,food.amount(key,day)))})).filter(one=>one.day).sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);
        return rows.length?{rows:rows.map(({key,day})=>size[0]<4?[brief(key),day.slice(0,4)===food.today.slice(0,4)?dayName(day):dayName(day,{month:'short'})+' ’'+day.slice(2,4)]:[key,date(day,food.today)]), when:rows.length+' of '+targets.length}:{none:'No target reached yet'};
      }},
    {id:'mic-sodium', name:'13+ nutrient targets, sodium in limit', kind:'month', words:'vitamins minerals half covered under salt days met reached',
      get({food}) {
        // Today is still open: more food can bring more sodium.
        const mark = day=>{
          const salt = food.amount('Sodium',day), all = targets.map(key=>[key,food.amount(key,day)]).filter(([,n])=>n!==null);
          return day>=food.today || salt===null || all.length<13?null:+(salt<=food.goal('Sodium') && all.filter(([key,n])=>reached(food,key,n)).length>=13);
        };
        const marks = food.finished(31).filter(day=>monthOf(day)===monthOf(food.today)).map(mark).filter(n=>n!==null);
        return marks.length?{value:add(marks), unit:'of '+count(marks.length,'day'), day:mark}:none(food,food.today.endsWith('-01')?'No finished day this month yet':'Too few amounts this month');
      }},
    {id:'mic-monthlow', name:'Weakest {kind} by month', kind:'table', asks:{group:0}, words:'lowest gap each monthly always same short',
      get({food,of}) {
        const by = groupBy(food.days().filter(day=>day<food.today),monthOf), [first] = by.keys(), rows = [];
        for (let month=monthOf(food.today), n=0;first && month>=first && n<6;month=monthOf(shift(month+'-01',-1)),n++) {
          const days = by.get(month) || [], all = groups[of.group].map(key=>({key,...food.average(key,days)})).filter(one=>one.days>=5)
            .map(one=>({...one,share:ratio(food,one.key,one.value)*100,hits:()=>days.filter(day=>reached(food,one.key,food.amount(one.key,day))).length}));
          const low = all.sort((a,b)=>a.share-b.share || a.hits()-b.hits())[0];
          rows.push([dayName(month+'-01',{month:'short'}),low?low.key:null,low?percent(low.share):null]);
        }
        return rows.some(row=>row[1])?{head:['Month','Weakest','Average'], rows, when:'of target'}:none(food,'Needs 5 days with amounts');
      }},
    {id:'mic-bigdays', name:'Short even when you eat a lot, 60 days', kind:'list', words:'high calorie days missed targets vitamins minerals still low',
      get({food}) {
        const kcal = day=>food.amount('Calories',day), days = food.finished(60).filter(day=>kcal(day)!==null);
        if (days.length<12) return none(food,'Needs 12 days with calories');
        // The quarter of the days with the most calories.
        const top = days.sort((a,b)=>kcal(b)-kcal(a)).slice(0,Math.round(days.length/4));
        const all = targets.map(key=>{ const got = top.map(day=>food.amount(key,day)).filter(n=>n!==null); return {key,n:got.length,missed:got.filter(n=>!reached(food,key,n)).length}; }).filter(one=>one.n*2>top.length);
        if (!all.length) return {none:'Too few amounts on big days'};
        const rows = all.filter(one=>one.missed*2>one.n).sort((a,b)=>b.missed/b.n-a.missed/a.n || b.missed-a.missed);
        return rows.length?{rows:rows.map(one=>[one.key,one.missed+' of '+one.n]), when:'top '+top.length+' of '+days.length+' days'}:{none:'None short on most big days'};
      }}
  ]],
  ['Foods and meals',[
    {id:'mic-trio', name:'Three foods that cover the most, 60 days', kind:'list', words:'best combination together vitamins minerals targets trio',
      get({food,size}) {
        if (!food.log.length) return null;
        const foods = foodsIn(food.recent(60)).map(({name,items})=>({name, kcal:median(known(items,'Calories')), parts:targets.map(key=>{ const n = median(known(items,key)); return n===null?null:ratio(food,key,n); })})).filter(one=>one.parts.some(n=>n!==null));
        if (foods.length<3) return {none:'Needs 3 foods with amounts'};
        const cover = (...some)=>{ let all = 0; for (let i=0;i<targets.length;i++) { let n = 0; for (const one of some) n += one.parts[i]; all += Math.min(1,n); } return all/targets.length; };
        // Together they never cover more than one by one, so most combinations need no look.
        const list = foods.map(one=>({...one,own:cover(one)})).sort((a,b)=>b.own-a.own);
        let best = {cover:-1};
        for (let a=0;a<list.length-2 && list[a].own+list[a+1].own+list[a+2].own>best.cover;a++) for (let b=a+1;b<list.length-1 && list[a].own+list[b].own+list[b+1].own>best.cover;b++) {
          const two = cover(list[a],list[b]);
          for (let c=b+1;c<list.length && two+list[c].own>best.cover;c++) { const all = cover(list[a],list[b],list[c]); if (all>best.cover) best = {cover:all,foods:[list[a],list[b],list[c]]}; }
        }
        if (!best.cover) return {none:'No amounts above 0 in 60 days'};
        return {rows:[...best.foods.map(one=>[one.name,size[0]<4 && one.kcal!==null?show(Math.round(one.kcal)):kcalText(one.kcal)]),[size[0]<4?'Of 26 targets':'Average of 26 targets',percent(best.cover*100)]], ...(best.foods.some(one=>one.kcal===null)?{}:{when:kcalText(add(best.foods,one=>Math.round(one.kcal)))+' together'})};
      }},
    {id:'mic-finish', name:'Richest food for your 14-day gaps', kind:'list', words:'best source biggest lowest vitamins minerals what to eat missing portion',
      get({food,size}) {
        if (!food.log.length) return null;
        if (eaten(food,14).length<3) return {none:'Needs 3 days in the last 14'};
        const lowest = food.lowest(14), gaps = lowest.filter(one=>!reached(food,one.key,one.value));
        if (!gaps.length) return {none:lowest.length?'No gaps in the last 14 days':'No amounts in 14 days'};
        const foods = foodsIn(food.days().flatMap(food.itemsOn));
        return {when:'of target, a portion', ...twoNames(gaps.map(({key})=>{
          let best = null;
          for (const {name,items} of foods) { const n = median(known(items,key)); if (n>0 && (!best || n>best.n)) best = {name,n}; }
          const name = best?best.name:'no food yet';
          return [key,name,best?percent(ratio(food,key,best.n)*100):null,key+': '+name];
        }),size)};
      }},
    {id:'mic-salty', name:'Salty foods with little else, {days}', kind:'list', asks:{days:[30,7,90]}, words:'sodium salt poor vitamins minerals',
      get({food,of,size}) {
        const foods = foodsIn(food.recent(of.days).filter(item=>item.Sodium!=null)).flatMap(({name,items})=>{
          const others = partsOf(food,items);
          return others.length>=10?[{name,salt:part(food,items,'Sodium')*100,rest:mean(others)*100}]:[];
        });
        if (!foods.length) return none(food,'Too few amounts in '+of.days+' days');
        // Little else: the sodium is at least twice as much of a day as the rest is on average.
        const rows = foods.filter(one=>one.salt>=one.rest*2 && one.salt-one.rest>=5).sort((a,b)=>(b.salt-b.rest)-(a.salt-a.rest));
        return rows.length?{rows:rows.map(one=>[one.name,size[0]<4?percent(one.salt):percent(one.salt)+' / '+percent(one.rest)]), when:size[0]<4?'of sodium limit':'sodium / rest, per entry'}:{none:'No salty food with little else'};
      }},
    {id:'mic-weight', name:'Nutrient-rich calories, {days}', kind:'stack', asks:{days:[30,7,90]}, words:'dense empty share vitamins minerals targets poor foods',
      get({food,of,size}) {
        const parts = {Rich:0, Poor:0, 'Not known':0}, items = food.recent(of.days);
        // Rich: an entry brings at least as much of the vitamin and mineral targets as of the calorie goal.
        for (const {items:own} of foodsIn(items)) { const got = partsOf(food,own), kcal = part(food,own,'Calories'); if (kcal!==null) parts[got.length<13?'Not known':exact(mean(got))>=exact(kcal)?'Rich':'Poor'] += add(own,item=>item.Calories); }
        parts['Not known'] += add(items.filter(item=>!isNamed(item)),item=>item.Calories);
        if (!(parts.Rich+parts.Poor>0)) return none(food,'Too few amounts in '+of.days+' days');
        return {parts:Object.entries(parts).filter(([key,n])=>n || key!=='Not known').map(([key,value])=>({key,value})), ...(size[1]>1?{note:'targets vs calories'}:{})};
      }},
    {id:'mic-bestmeal', name:'Best {meal} for {kind}, 90 days', kind:'list', asks:{meal:0,group:0}, words:'most covered top foods',
      get({food,of,size}) {
        const keys = groups[of.group], meal = of.meal.toLowerCase(), all = groupBy(food.recent(90).filter(item=>item.meal===of.meal),item=>item.date);
        if (!all.size) return none(food,'No '+meal+' in 90 days');
        let best = null;
        for (const [day,items] of all) {
          const cover = exact(add(keys,key=>covered(food,key,sum(items,key)))/keys.length*100), kcal = add(items,item=>item.Calories);
          if (!best || cover>best.cover || (cover===best.cover && kcal<=best.kcal)) best = {day,items,cover,kcal};
        }
        if (!best.cover) return {none:'No '+of.group+' entered for '+meal};
        const foods = [...groupBy(best.items,idOf).values()].map(items=>({name:items.at(-1).name?.trim() || 'Unnamed food', kcal:sum(items,'Calories')})).sort((a,b)=>b.kcal-a.kcal);
        return {rows:foods.map(one=>[one.name,kcalText(one.kcal)]), when:dayName(best.day)+', '+(size[0]<4?'covers '+percent(best.cover):percent(best.cover)+' of targets')};
      }},
    {id:'mic-eatless', name:'Nutrient targets met if you eat less', kind:'lanes', words:'cut diet deficit vitamins minerals lose fewer calories same foods',
      get({food,size}) {
        const days = eaten(food,30);
        if (days.length<7) return none(food,'Log 7 days to see this');
        const all = targets.map(key=>({key,...food.average(key,days)})).filter(one=>one.value!==null).map(one=>({key:one.key,share:exact(ratio(food,one.key,one.value))})), kcal = food.average('Calories',days).value;
        if (!all.length || kcal===null) return {none:'No '+(kcal===null?'calories':'amounts')+' in 30 days'};
        const left = by=>all.filter(one=>exact(one.share*by)>=1).length;
        const rows = [1,.9,.8,.7].map(by=>({name:by===1?'Now, '+show(kcal)+' kcal':Math.round(100-by*100)+'% less, '+show(kcal*by), value:left(by), text:left(by)+' of '+all.length}));
        const [first] = all.filter(one=>one.share>=1 && exact(one.share*.7)<1).sort((a,b)=>a.share-b.share);
        return {rows, full:all.length, ...(first?{note:(size[0]<4?'First: ':'First to go: ')+first.key}:{})};
      }},
    {id:'mic-alike', name:'Foods alike in vitamins and minerals', kind:'list', words:'similar same swap replace substitute instead pairs',
      get({food,size}) {
        if (!food.log.length) return null;
        const foods = foodsIn(food.recent(90)).filter(({items})=>new Set(items.map(item=>item.date)).size>2).map(({name,items})=>({name,parts:targets.map(key=>items.at(-1)[key]==null?null:ratio(food,key,items.at(-1)[key]))}))
          .filter(({parts})=>parts.filter(n=>n!==null).length>=15);
        const pairs = foods.flatMap((a,i)=>foods.slice(i+1).map(b=>({a,b,same:likeness(a.parts,b.parts)}))).filter(one=>one.same>=60).sort((a,b)=>b.same-a.same), used = new Set(), rows = [];
        for (const {a,b,same} of pairs) if (!used.has(a) && !used.has(b)) { used.add(a).add(b); rows.push([a.name,'+ '+b.name,percent(same),joined(a.name,b.name,30)]); }
        return rows.length?{...twoNames(rows,size), when:'how alike, 90 days'}:{none:'No similar foods yet'};
      }}
  ]],
  ['Missing details',[
    {id:'mic-check', name:'Amounts worth checking', kind:'list', words:'wrong unit typing mistake too high error vitamins minerals sodium 90 days',
      get({food,size}) {
        if (!food.log.length) return null;
        const by = new Map();
        for (const item of food.recent(90)) for (const key of microKeys) {
          const times = item[key]==null?0:ratio(food,key,item[key]);
          if (times>(key==='Sodium'?3:10)) by.set([idOf(item),key,item[key]].join('\n'),{item,key,times});
        }
        const rows = [...by.values()].sort((a,b)=>b.times-a.times);
        return rows.length?{...twoNames(rows.map(({item,key})=>{ const name = (item.name||'').trim(); return [name || 'Unnamed food',key,amountText(key,item[key]),key+' in '+(name || 'a food without a name')]; }),size), when:'90 days'}:{none:'Nothing stands out in 90 days'};
      }},
    {id:'mic-uneven', name:'Foods with uneven details, 90 days', kind:'list', words:'logged missing incomplete vitamins minerals filled in amounts same name',
      get({food}) {
        if (!food.log.length) return null;
        const foods = foodsIn(food.recent(90)).filter(({items})=>items.length>1);
        if (!foods.length) return {none:'No food logged twice in 90 days'};
        const rows = foods.map(({name,items})=>{ const all = items.map(item=>microKeys.filter(key=>item[key]!=null).length); return {name,n:items.length,low:Math.min(...all),high:Math.max(...all)}; })
          .filter(one=>one.high>one.low).sort((a,b)=>(b.high-b.low)-(a.high-a.low) || b.n-a.n);
        return rows.length?{rows:rows.map(one=>[one.name,one.low+' to '+one.high]), when:'of 27 filled in'}:{none:'Every food has the same details'};
      }}
  ]]
]];
