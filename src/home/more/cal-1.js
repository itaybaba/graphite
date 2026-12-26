// Calories today: where the day is heading, what still fits, how similar days went, and which foods make up the total.
import {add, beside, date, groupBy, mean, meals, percent, round, show} from '../tools.js';

const few = 'Not enough days yet', all = 'All four meals are logged';
const kcal = n=>show(n)+' kcal';
const called = item=>item.name.trim() || 'No name';
const same = item=>item.name.trim().toLowerCase();
const names = items=>[...new Map(items.map(item=>[same(item),called(item)])).values()].join(', ');
const inside = meal=>meal.toLowerCase();
const eaten = food=>food.amount('Calories',food.today);
const itemsNow = food=>food.itemsOn(food.today);
const goalOf = food=>food.goal('Calories');
const leftOf = food=>food.left('Calories');
// The calories of each meal of a day. A meal without food is null.
const perMeal = (food,day)=>meals.map(meal=>food.mealAmount('Calories',meal,day));
const past = (food,n)=>food.finished(n).filter(day=>food.itemsOn(day).length);
// A usual day of the last 28: each meal over all days with food, so a meal that is often skipped counts for less.
const usualDay = food=>{
  const days = past(food,28).map(day=>perMeal(food,day));
  return days.length<5?null:meals.map((_,i)=>add(days,day=>day[i])/days.length);
};
const openNow = food=>{ const now = perMeal(food,food.today); return meals.map((_,i)=>i).filter(i=>now[i]==null); };
const nothing = (food,none='No calories logged today')=>food.log.length?{none}:null;
const known = food=>food.saved.filter(item=>item.Calories>0);
const quarter = (sorted,q)=>{ const at = (sorted.length-1)*q, i = Math.floor(at); return sorted[i]+((sorted[i+1] ?? sorted[i])-sorted[i])*(at-i); };
const signed = n=>(n>0?'+':'')+show(n);

export default ['Calories',[
  ['Rest of today',[
    {id:'cal-finish', name:'Likely calories today', kind:'track', words:'where heading projected total forecast end of day usual',
      get({food,size}) {
        const usual = usualDay(food), goal = goalOf(food), open = openNow(food);
        if (!usual) return nothing(food,few);
        const total = Math.round((eaten(food) || 0)+add(open,i=>usual[i]));
        return {value:beside(total,goal), unit:'of '+show(goal), share:total/goal, ...(size[0]===4?{note:open.length?'if the rest is as usual':'all meals logged'}:{})};
      }},
    {id:'cal-running', name:'Today against a usual day', kind:'line', words:'running total average pace calories compare',
      get({food,size}) {
        const now = perMeal(food,food.today), usual = usualDay(food);
        // Snacks come last, so they only count once there is dinner: before it they stand for no time of the day.
        const early = now[2]==null && now[3]!=null, last = (early?now.slice(0,3):now).findLastIndex(n=>n!=null);
        if (last<0) return nothing(food,early?'Only snacks logged today':undefined);
        const running = list=>{ let total = 0; return list.map(n=>({value:round(total += n || 0)})); };
        const points = running(now.slice(0,last+1)), when = 'after '+inside(meals[last])+(early && size[0]===4?', no snacks':'');
        if (usual) { const before = running(usual); return {value:signed(Math.round(points[last].value)-Math.round(before[last].value)), unit:'kcal', when, points, before}; }
        return points.length<2?{none:few}:{name:'Calories meal by meal today', value:points[last].value, unit:'kcal', when, points};
      }},
    {id:'cal-room', name:'Room for each meal left', kind:'lanes', words:'calories budget split divide remaining meals',
      get({food}) {
        if (!food.log.length) return null;
        const free = openNow(food), room = Math.round(leftOf(food)), usual = usualDay(food);
        if (!free.length) return {none:all};
        if (room<=0) return {none:'Nothing left today'};
        // A meal without food in all of the 28 days gets no lane, unless no other is open.
        const often = usual?free.filter(i=>usual[i]>0):[], open = often.length?often:free;
        const weights = open.map(i=>often.length?usual[i]:1), whole = add(weights);
        // Rounded on the running sum, so the parts add up to what is left.
        const until = k=>Math.round(room*add(weights.slice(0,k))/whole);
        return {note:kcal(room)+' left', rows:open.map((i,k)=>{ const value = until(k+1)-until(k); return {name:meals[i], value, text:kcal(value)}; })};
      }}
  ]],
  ['Rest of today',[
    {id:'cal-fits', name:'My foods that still fit', kind:'list', words:'saved foods calories left suggestions',
      get({food}) {
        const saved = known(food), left = leftOf(food);
        if (!saved.length) return {none:food.saved.length?'No saved foods with calories':'No saved foods yet'};
        if (left<=0) return {none:'Nothing left today'};
        const fit = saved.filter(item=>item.Calories<=left).sort((a,b)=>b.Calories-a.Calories || (called(a)<called(b)?-1:1));
        return fit.length?{when:fit.length+' of '+saved.length+' fit', total:fit.length, rows:fit.slice(0,60).map(item=>[called(item),kcal(item.Calories)])}:{none:'No saved food fits'};
      }},
    {id:'cal-pair', name:'Two foods that come closest to the goal', kind:'list', words:'saved pair combination fill rest calories left',
      get({food}) {
        const saved = known(food).sort((a,b)=>b.Calories-a.Calories), left = leftOf(food), often = groupBy(food.recent(30),same);
        if (new Set(saved.map(same)).size<2) return {none:'Needs 2 saved foods with calories'};
        if (left<=0) return {none:'Nothing left today'};
        const times = (a,b)=>(often.get(same(a))?.length || 0)+(often.get(same(b))?.length || 0);
        let best = null, most = 0;
        for (let i=0;i<saved.length;i++) for (let j=i+1;j<saved.length;j++) {
          const a = saved[i], b = saved[j], both = round(a.Calories+b.Calories);
          if (both>left || both<most || same(a)===same(b)) continue;
          if (both>most || times(a,b)>times(...best)) { best = [a,b]; most = both; }
        }
        return best?{when:kcal(left)+' left', rows:[...best.map(item=>[called(item),kcal(item.Calories)]),['Left over',kcal(round(left-most))]]}:{none:'No two saved foods fit'};
      }},
    {id:'cal-pastmeal', name:'Still fits for {meal}', kind:'list', asks:{meal:0}, words:'earlier meals repeat again calories left',
      get({food,of,size}) {
        const left = leftOf(food), meal = inside(of.meal);
        const found = [...food.finished(60)].reverse().map(day=>({day,items:food.mealItems(of.meal,day),total:food.mealAmount('Calories',of.meal,day)})).filter(one=>one.total>0);
        if (!found.length) return nothing(food,'No '+meal+' in 60 days');
        const row = one=>[(size[0]>2?date(one.day,food.today)+': ':'')+names(one.items),kcal(one.total)];
        // The same foods show once, on the last day they still fit.
        const fit = [...groupBy(found.filter(one=>one.total<=left),one=>[...new Set(one.items.map(same))].sort().join('\n')).values()].map(list=>list[0]);
        if (fit.length) return {when:kcal(left)+' left', total:fit.length, rows:fit.slice(0,60).map(row)};
        const least = found.reduce((a,b)=>b.total<a.total?b:a);
        return {name:'Smallest '+meal+' of 60 days', rows:[row(least),['Over goal'+(size[0]>2?' with it':''),kcal(round(least.total-left))]]};
      }}
  ]],
  ['Today so far',[
    {id:'cal-rest', name:'How a similar day went on', kind:'list', words:'same start what I ate next calories',
      get({food,size}) {
        const open = openNow(food), done = [0,1,2,3].filter(i=>!open.includes(i));
        if (!done.length) return nothing(food,'No food logged today');
        if (!open.length) return {none:all};
        const now = eaten(food), near = Math.max(50,now*.15);
        let best = null;
        for (const day of food.finished(90)) {
          const each = perMeal(food,day), away = Math.abs(add(done,i=>each[i])-now);
          if (done.some(i=>each[i]!=null) && open.some(i=>each[i]!=null) && away<=near && (!best || away<=best.away)) best = {day,each,away};
        }
        if (!best) return {none:'No similar day in 90 days'};
        const rows = open.filter(i=>best.each[i]!=null).map(i=>[(size[0]>2?meals[i]+': ':'')+names(food.mealItems(meals[i],best.day)),kcal(best.each[i])]);
        return {when:date(best.day,food.today), rows:[...rows,['All day',kcal(food.amount('Calories',best.day))]]};
      }},
    {id:'cal-mealsize', name:'If {meal} is small, usual or big', kind:'table', asks:{meal:0}, words:'what if total size calories goal',
      get({food,of}) {
        const sizes = food.finished(60).map(day=>food.mealAmount('Calories',of.meal,day)).filter(n=>n!=null).sort((a,b)=>a-b);
        if (sizes.length<8) return nothing(food,few);
        const others = (eaten(food) || 0)-(food.mealAmount('Calories',of.meal) || 0), goal = goalOf(food);
        return {when:'kcal', head:['Size',of.meal,'Today','Goal'], rows:[['Small',.25],['Usual',.5],['Big',.75]].map(([name,q])=>{
          const value = Math.round(quarter(sizes,q)), day = Math.round(others+value), left = goal-day;
          return [name,value,day,show(Math.abs(left))+(left<0?' over':' left')];
        })};
      }},
    {id:'cal-odds', name:'Days like today not over the goal', kind:'ring', words:'similar start chance share ended under calories',
      get({food}) {
        const open = openNow(food), done = [0,1,2,3].filter(i=>!open.includes(i)), now = eaten(food), goal = goalOf(food);
        if (!now) return nothing(food);
        const like = past(food,180).filter(day=>{ const each = perMeal(food,day); return Math.abs(add(done,i=>each[i])-now)<=now*.15; });
        if (like.length<5) return {none:'Too few similar days'};
        const good = like.filter(day=>food.amount('Calories',day)<=goal).length;
        return {share:good/like.length, value:percent(good/like.length*100), note:good+' of '+like.length+' days'};
      }}
  ]],
  ['Today so far',[
    {id:'cal-drop', name:'The food that puts today over', kind:'text', words:'too much calories goal without',
      get({food}) {
        const over = round((eaten(food) || 0)-goalOf(food)), items = itemsNow(food).filter(item=>item.Calories>0).sort((a,b)=>b.Calories-a.Calories);
        if (!items.length) return nothing(food,'No calories yet');
        if (over<=0) return {title:'Not over the goal', note:over<0?show(-over)+' left':'exactly on it'};
        const one = items.findLast(item=>item.Calories>=over);
        if (one) return {name:'Not over the goal without it', title:called(one), note:kcal(one.Calories)};
        let n = 0, sofar = 0;
        while (sofar<over-1e-6) sofar += items[n++].Calories;
        return {name:'Not over the goal without these '+n, title:items.slice(0,n).map(called).join(', '), note:kcal(sofar)};
      }},
    {id:'cal-swap', name:'A lighter swap', kind:'list', words:'instead replace fewer calories alternative',
      get({food,size}) {
        const wide = size[0]>2, real = item=>item.name.trim() && item.name!=='Quick add';
        const items = itemsNow(food).filter(item=>real(item) && item.Calories>0).sort((a,b)=>b.Calories-a.Calories);
        if (!items.length) return nothing(food,itemsNow(food).length?'No lighter food found':undefined);
        const before = food.finished(90).flatMap(food.itemsOn).filter(real), by = new Map();
        for (const item of items) {
          if (!by.has(item.meal)) by.set(item.meal,[...groupBy(before.filter(one=>one.meal===item.meal),same).values()].map(list=>({name:called(list.at(-1)),id:same(list[0]),times:list.length,value:Math.round(mean(list.map(one=>one.Calories)))})).sort((a,b)=>b.times-a.times));
          // A coffee is no swap for a plate of pasta: it has to have at least a third of the calories.
          const swap = by.get(item.meal).find(one=>one.times>1 && one.id!==same(item) && item.Calories-one.value>=100 && one.value*3>=item.Calories);
          if (swap) return {when:inside(item.meal)+' today', rows:[[(wide?'Today: ':'')+called(item),kcal(item.Calories)],[(wide?'Lighter: ':'')+swap.name,'avg '+(wide?kcal:show)(swap.value)],['Difference',kcal(round(item.Calories-swap.value))]]};
        }
        return {none:'No lighter food found'};
      }},
    {id:'cal-extra', name:'Calories from extra servings', kind:'list', words:'second serving more than one portion today',
      get({food}) {
        const items = itemsNow(food).filter(item=>item.servings>0);
        if (!items.length) return nothing(food,'No servings logged today');
        const beyond = item=>item.servings>1?item.Calories/item.servings*(item.servings-1):0;
        const rows = [...groupBy(items,same).values()].map(list=>[called(list[0]),Math.round(add(list,beyond))]).filter(row=>row[1]>0).sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:kcal(add(rows,row=>row[1]))+' today', rows:rows.map(([name,value])=>[name,kcal(value)])}:{none:'None today'};
      }}
  ]]
]];
