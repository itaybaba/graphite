// Macros by food, by meal and by day: what gives them, what goes together and what changed.
import {add, count, date, groupBy, macros, percent, percents, shift, show, sum} from '../tools.js';

const PER = [4,4,9], ORDER = ['Breakfast','Lunch','Snacks','Dinner'];
const whole = item=>macros.every(key=>item[key]!=null);
const full = item=>whole(item) && item.Calories!=null;
const past = (food,n)=>food.finished(n).flatMap(food.itemsOn);
const gramsOf = list=>macros.map(key=>sum(list,key) || 0);
const energyOf = grams=>grams.map((g,i)=>g*PER[i]);
const largest = list=>{ const top = Math.max(...list); return top>0?list.indexOf(top):-1; };
const mean = (list,of)=>list.length?add(list,of)/list.length:0;
const idOf = item=>item.name.trim().toLowerCase();
const named = item=>item.name && item.name.trim() && item.name!=='Quick add';
// The same name is one food, written as it was last.
const foodsOf = items=>[...groupBy(items.filter(named),idOf)].map(([id,list])=>({id, name:list.at(-1).name.trim(), list, grams:gramsOf(list)}));
const mealsOf = items=>[...groupBy(items,item=>item.date+item.meal).values()];
// The logged ones of the last n finished days that have all three macros.
const daysOf = (food,list)=>list.map(day=>({day, kcal:food.amount('Calories',day), grams:macros.map(key=>food.amount(key,day))}))
  .filter(d=>!d.grams.includes(null)).map(d=>({...d, energy:energyOf(d.grams)})).filter(d=>add(d.energy)>0);
const known = (food,n)=>daysOf(food,food.finished(n));
const shares = energy=>energy.map(n=>n/add(energy)*100);
const hitAll = food=>d=>macros.every((key,i)=>+Math.abs(d.grams[i]/food.goal(key)-1).toFixed(6)<=.1);
// Days on all three goals next to the others, when there are five of both.
const twoSorts = (food,make)=>{
  const all = known(food,90), hit = all.filter(hitAll(food)), rest = all.filter(d=>!hit.includes(d));
  return !all.length?null:hit.length<5?{none:'Under 5 of 90 days hit all macros'}:rest.length<5?{none:'Under 5 of 90 days off the goals'}:make(hit,rest);
};
const signed = n=>{ const r = Math.round(n); return (r>0?'+':r<0?'−':'')+show(Math.abs(r)); };
const gram = n=>show(n)+' g';
// A value at a share of the way through the sorted list.
const at = (sorted,part)=>{ const i = (sorted.length-1)*part, low = Math.floor(i); return sorted[low]+((sorted[low+1] ?? sorted[low])-sorted[low])*(i-low); };
// A food is of the kind that gives half of its energy or more, otherwise it is mixed.
const kindOf = food=>{ const energy = energyOf(food.grams), i = energy.findIndex(n=>n>=add(energy)/2); return i<0?3:i; };
const DAYS = {days:[30,7,90]};

export default ['Macros',[
  ['Foods',[
    {id:'mac-kinds', name:'Calories by kind of food, {days}', kind:'stack', asks:DAYS, words:'protein carb fat mixed foods macro share',
      get({food,of,size}) {
        const parts = [0,0,0,0];
        for (const f of foodsOf(past(food,of.days).filter(full))) if (add(f.grams)) parts[kindOf(f)] += sum(f.list,'Calories');
        return add(parts)?{note:size[1]===1?undefined:'half+ of its energy', parts:['Protein','Carb','Fat','Mixed'].map((key,i)=>({key:size[1]===1?key:key+' foods', value:parts[i]}))}:null;
      }},
    {id:'mac-uses', name:'Portions over a third of a macro goal', kind:'list', words:'foods use up big protein carbs fat daily',
      get({food}) {
        const items = past(food,60), rows = foodsOf(items).map(f=>{
          const parts = macros.map(key=>{ const have = f.list.filter(item=>item[key]!=null); return mean(have,item=>item[key])/food.goal(key); }), i = largest(parts);
          return {name:f.name, macro:macros[i], part:parts[i] || 0};
        }).filter(f=>f.part>1/3).sort((a,b)=>b.part-a.part);
        return rows.length?{rows:rows.map(f=>[f.name,f.macro+' '+percent(f.part*100)]), when:'average, 60 days'}:items.some(item=>macros.some(key=>item[key]!=null))?{none:'No portion that big in 60 days'}:null;
      }},
    {id:'mac-with', name:'What goes with your main protein', kind:'list', words:'pair together partner side food same meal often',
      get({food}) {
        const items = past(food,60).filter(named), list = foodsOf(items), main = [...list].sort((a,b)=>b.grams[0]-a.grams[0])[0];
        if (!main?.grams[0]) return null;
        const times = new Map();
        for (const meal of mealsOf(items)) {
          const ids = new Set(meal.map(idOf));
          if (ids.has(main.id)) for (const id of ids) times.set(id,(times.get(id) || 0)+1);
        }
        const rows = list.filter(f=>f!==main && times.get(f.id)>1).sort((a,b)=>times.get(b.id)-times.get(a.id)).map(f=>[f.name,count(times.get(f.id),'time')]);
        return rows.length?{rows:[[main.name,'Main protein'],...rows], when:'same meal, 60 days'}:{none:'Nothing with it more than once'};
      }},
    {id:'mac-brings', name:'Carbs and fat with 30 g of protein', kind:'list', words:'comes along what brings sources lean',
      get({food}) {
        const rows = foodsOf(past(food,30).filter(item=>full(item) && item.Protein>0)).sort((a,b)=>b.grams[0]-a.grams[0]);
        const per = (f,i)=>{ const n = f.grams[i]/f.grams[0]*30; return n>999?'>999':n>0 && n<.5?'<1':String(Math.round(n)); };
        return rows.length?{rows:rows.map(f=>[f.name,'C '+per(f,1)+' · F '+per(f,2)]), when:'grams, 30 days'}:null;
      }},
    {id:'mac-regulars', name:'Macros of regular and occasional foods', kind:'rows', words:'protein carbs fat often rare share goal',
      get({food}) {
        const groups = [[0,0,0],[0,0,0]];
        for (const f of foodsOf(past(food,30))) {
          const group = groups[new Set(f.list.map(item=>item.date)).size>=5?0:1];
          energyOf(gramsOf(f.list.filter(whole))).forEach((n,i)=>{ group[i] += n; });
        }
        if (!groups.some(g=>add(g))) return null;
        if (!add(groups[0])) return {none:'No food on 5 days in 30 days'};
        if (!add(groups[1])) return {none:'All foods on 5+ of 30 days'};
        const texts = groups.map(percents), goal = percents(energyOf(macros.map(food.goal)));
        return {full:100, note:'regular: on 5+ of 30 days', rows:macros.flatMap((key,i)=>['Regular','Occasional'].map((sort,k)=>({name:sort+' '+key.toLowerCase(), value:shares(groups[k])[i], text:texts[k][i]+', goal '+goal[i], now:k===0})))};
      }},
    {id:'mac-addup', name:'Macros that do not add up, 30 days', kind:'list', words:'foods wrong mistake error calories check label alcohol fiber',
      get({food}) {
        const list = foodsOf(past(food,30).filter(full)).map(f=>({name:f.name, kcal:mean(f.list,item=>item.Calories), sum:add(energyOf(f.grams))/f.list.length}));
        const rows = list.map(f=>({...f, gap:f.kcal-f.sum})).filter(f=>Math.abs(f.gap)>30 && Math.abs(f.gap)>f.sum*.2).sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap));
        return rows.length?{rows:rows.map(f=>[f.name,signed(f.gap)+' kcal']), when:'portion vs macros'}:list.length?{none:'All foods add up'}:null;
      }}
  ]],
  ['Meals',[
    {id:'mac-first', name:'First macro to reach its goal, {days}', kind:'lanes', asks:DAYS, words:'protein carbs fat full earliest none',
      get({food,of}) {
        const won = [0,0,0,0];
        for (const day of food.finished(of.days)) {
          const items = food.itemsOn(day);
          if (!items.some(item=>macros.some(key=>item[key]!=null))) continue;
          const eaten = [0,0,0];
          let first = 3;
          for (const meal of ORDER) {
            for (const item of items) if (item.meal===meal) macros.forEach((key,i)=>{ eaten[i] += item[key] || 0; });
            const parts = eaten.map((n,i)=>+(n/food.goal(macros[i])).toFixed(6)), top = largest(parts);
            if (parts[top]>=1) { first = top; break; }
          }
          won[first]++;
        }
        const all = add(won);
        return !all?null:all<5?{none:'Under 5 days with macros'}:{note:'snacks before dinner', rows:[...macros,'None reached'].map((name,i)=>({name, value:won[i], text:count(won[i],'day'), now:i<3}))};
      }},
    {id:'mac-mealsize', name:'Macro split of small and big meals', kind:'table', words:'protein carbs fat middle size share energy',
      get({food}) {
        const list = mealsOf(past(food,30)).filter(meal=>meal.every(full)).map(meal=>({kcal:sum(meal,'Calories'), grams:gramsOf(meal)})).filter(meal=>add(meal.grams)).sort((a,b)=>a.kcal-b.kcal);
        if (!list.length) return null;
        if (list.length<9) return {none:'Under 9 meals in 30 days'};
        const one = Math.ceil(list.length/3), two = one+Math.ceil((list.length-one)/2);
        return {head:['Meals','kcal',...macros], when:'average kcal, 30 days', rows:[['Small',0,one],['Middle',one,two],['Big',two]].map(([name,from,to])=>{
          const group = list.slice(from,to), energy = energyOf(macros.map((_,i)=>add(group,meal=>meal.grams[i])));
          return [name,Math.round(mean(group,meal=>meal.kcal)),...percents(energy)];
        })};
      }}
  ]],
  ['Days',[
    {id:'mac-record', name:'Highest share of each macro in a day', kind:'table', words:'protein carbs fat record percent energy most best ever',
      get({food}) {
        const list = daysOf(food,food.days().filter(day=>day<food.today && food.itemsOn(day).every(whole) && new Set(food.itemsOn(day).map(item=>item.meal)).size>=3));
        if (list.length<7) return food.days().length?{none:'Under 7 full days with macros'}:null;
        return {head:['Macro','Of energy','Day'], when:'3 meals or more, all time', rows:macros.map((key,i)=>{
          let best = null;
          for (const d of list) { const share = shares(d.energy)[i]; if (!best || share>=best.share) best = {share, day:d.day}; }
          return [key,percent(best.share),date(best.day,food.today)];
        })};
      }},
    {id:'mac-same', name:'Same calories, different macros', kind:'table', words:'two days compare protein carbs fat',
      get({food}) {
        const list = known(food,60).filter(d=>food.itemsOn(d.day).every(full)).map(d=>({...d, share:shares(d.energy)}));
        let best = null;
        list.forEach((b,k)=>{ for (const a of list.slice(0,k)) if (Math.abs(a.kcal-b.kcal)<=50) { const gap = add(a.share,(n,i)=>Math.abs(n-b.share[i])); if (!best || gap>best.gap) best = {gap,a,b}; } });
        if (!list.length) return null;
        if (!best) return {none:'No two days within 50 kcal'};
        if (best.gap<10) return {none:'Such days had the same split'};
        const {a,b} = best;
        return {head:['Day',date(a.day,food.today),date(b.day,food.today)], rows:[['Calories',a.kcal,b.kcal],...macros.map((key,i)=>[key,gram(a.grams[i]),gram(b.grams[i])])], when:'most different, 60 days'};
      }},
    {id:'mac-usual', name:'Today’s macro split next to your usual', kind:'table', words:'normal typical range share higher lower protein carbs fat',
      get({food}) {
        const list = known(food,60), [now] = daysOf(food,[food.today]);
        if (!food.days().length) return null;
        if (!now) return {none:'No macros logged today'};
        if (list.length<10) return {none:'Under 10 days to compare with'};
        const texts = percents(now.energy);
        return {head:['Macro','Usual','Today','That is'], when:'share of energy, 60 days', rows:macros.map((key,i)=>{
          const all = list.map(d=>shares(d.energy)[i]).sort((a,b)=>a-b), low = Math.round(at(all,.1)), high = Math.round(at(all,.9)), n = +texts[i].replace(/\D/g,'');
          return [key,(low===high?low:low+'–'+high)+'%',texts[i],n<low?'lower':n>high?'higher':'usual'];
        })};
      }},
    {id:'mac-carbdays', name:'High carb and low carb days', kind:'table', words:'protein fat calories compare third average cycling',
      get({food}) {
        const list = known(food,60).filter(d=>d.kcal!=null).sort((a,b)=>b.grams[1]-a.grams[1]), n = Math.floor(list.length/3);
        if (!list.length) return null;
        if (list.length<12) return {none:'Under 12 days in 60 days'};
        const ends = [list.slice(0,n),list.slice(-n)], row = (name,of,write)=>[name,...ends.map(end=>write(mean(end,of)))];
        return {head:['Average','High carb','Low carb'], rows:[row('Carbs',d=>d.grams[1],gram),row('Protein',d=>d.grams[0],gram),row('Fat',d=>d.grams[2],gram),row('Calories',d=>d.kcal,n=>show(n))], when:count(n,'day')+' each, of 60'};
      }},
    {id:'mac-lead', name:'Biggest energy source each day', kind:'heat', words:'protein carbs fat main macro leads',
      get({food}) {
        const days = food.finished(14).map(day=>{ const [d] = daysOf(food,[day]); return d?largest(d.energy):null; }), wins = macros.map((_,i)=>days.filter(d=>d===i).length), top = largest(wins), all = add(wins);
        return all?{value:macros[top], unit:wins[top]+' of '+all, when:'last 14 days', rows:macros.map((label,i)=>({label:label+' '+wins[i], cells:days.map(d=>d==null?null:+(d===i))}))}:null;
      }}
  ]],
  ['Goals and changes',[
    {id:'mac-goalfood', name:'Foods on macro goal days vs others', kind:'list', words:'hit all protein carbs fat good more often',
      get({food}) {
        return twoSorts(food,(hit,rest)=>{
          const good = new Set(hit.map(d=>d.day)), rows = foodsOf([...hit,...rest].sort((a,b)=>a.day<b.day?-1:1).flatMap(d=>food.itemsOn(d.day))).map(f=>{
            const days = [...new Set(f.list.map(item=>item.date))], on = days.filter(day=>good.has(day)).length;
            return {name:f.name, n:days.length, on:on/hit.length*100, off:(days.length-on)/rest.length*100};
          }).filter(f=>f.n>=3 && f.on>f.off).sort((a,b)=>b.on-b.off-(a.on-a.off));
          return rows.length?{rows:rows.map(f=>[f.name,percent(f.on)+' vs '+percent(f.off)]), when:'within 10%, 90 days'}:{none:'No food stands out in 90 days'};
        });
      }},
    {id:'mac-common', name:'Days that hit all macros vs others', kind:'table', words:'goal common meals foods snacks compare',
      get({food}) {
        return twoSorts(food,(...sorts)=>{
          const cells = sorts.map(list=>{
            const days = list.map(d=>food.itemsOn(d.day)), kcal = items=>sum(items,'Calories') || 0;
            return [list.length, mean(days,items=>new Set(items.map(item=>item.meal)).size), mean(days,items=>new Set(items.filter(named).map(idOf)).size),
              percent(add(days,items=>kcal(items.filter(item=>item.meal==='Snacks')))/add(days,kcal)*100)];
          });
          return {head:['90 days','Hit all','Others'], rows:['Days','Meals','Foods','Snack kcal'].map((name,i)=>[name,cells[0][i],cells[1][i]]), when:'averages, within 10%'};
        });
      }},
    {id:'mac-change', name:'Food change nearest to macro goals', kind:'text', words:'one closer add remove more without better protein carbs fat what if',
      get({food}) {
        const days = known(food,14);
        if (!days.length) return null;
        if (days.length<7) return {none:'Under 7 days in 14 days'};
        const now = macros.map((_,i)=>mean(days,d=>d.grams[i])), off = grams=>mean(grams.map((n,i)=>Math.abs(n/food.goal(macros[i])-1)),n=>n)*100, start = off(now);
        let best = null;
        for (const f of foodsOf(days.flatMap(d=>food.itemsOn(d.day)))) {
          if (!f.list.every(whole) || new Set(f.list.map(item=>item.date)).size<4) continue;
          for (const [title,by] of [['1 more '+f.name+' a day',1/f.list.length],['Without '+f.name,-1/days.length]]) { const gap = off(now.map((n,i)=>n+f.grams[i]*by)); if (!best || gap<best.gap) best = {gap,title}; }
        }
        if (!best) return {none:'No food on 4 of 14 days'};
        return Math.round(best.gap)<Math.round(start)?{title:best.title, name:'Closer to macro goals, 14 days', note:show(Math.round(start))+' → '+percent(best.gap)+' off'}:{none:'No single food gets closer'};
      }},
    {id:'mac-extra', name:'Extra kcal when over goal, 60 days', kind:'stack', words:'calories energy days above more surplus protein carbs fat',
      get({food,size}) {
        const list = known(food,60).filter(d=>d.kcal!=null), over = list.filter(d=>d.kcal>food.goal('Calories')), rest = list.filter(d=>d.kcal<=food.goal('Calories'));
        if (!list.length) return null;
        if (over.length<3) return {none:'Under 3 days over goal'};
        if (rest.length<3) return {none:'Under 3 days within goal'};
        const by = macros.map((_,i)=>mean(over,d=>d.energy[i])-mean(rest,d=>d.energy[i])), more = by.map(n=>Math.max(0,n));
        return add(more)>=1?{parts:macros.map((key,i)=>({key,value:more[i]})), note:size[1]===1 || Math.min(...by)<0?undefined:'+'+show(Math.round(add(more)))+' a day'}:{none:'No macro is higher on those days'};
      }},
    {id:'mac-why', name:'Change in calories from macros', kind:'swing', words:'why protein carbs fat difference month before',
      get({food}) {
        const list = known(food,56), start = shift(food.today,-28), [last,before] = [list.filter(d=>d.day>=start),list.filter(d=>d.day<start)];
        if (!list.length) return null;
        if (last.length<7 || before.length<7) return {none:'Under 7 days to compare'};
        const by = macros.map((_,i)=>mean(last,d=>d.energy[i])-mean(before,d=>d.energy[i]));
        return {value:signed(add(by)), unit:'kcal a day', when:'28 days vs before', points:by.map((value,i)=>({value, now:true, label:['Prot.','Carbs','Fat'][i]}))};
      }}
  ]]
]];
