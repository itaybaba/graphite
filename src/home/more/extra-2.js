// What usually goes together, foods by their calories, and how high and low days fit a week on goal.
import {ems} from '../words.js';
import {add, date, exact, mean, meals, median, show, typed} from '../tools.js';

const named = item=>!!item.name?.trim() && item.name.trim()!=='Quick add';
const nameOf = item=>item.name.trim().replace(/\s+/g,' ');
const idOf = item=>nameOf(item).toLowerCase();
const cut = (text,n)=>text.length>n?text.slice(0,n-1).replace(/[\s,]+$/,'')+'…':text;
// A third of a table on the smallest phone. The app does not break a long name in a table.
const narrow = text=>{ let n = text.length; while (n>1 && ems(cut(text,n))>6) n--; return cut(text,n); };
const none = (food,text)=>food.log.length?{none:text}:null;
const goalOf = food=>food.goal('Calories');
// Whole calories, so the rows add up to the total beside them.
const whole = n=>n<1?n:Math.round(n);

function forgotten({food,size}) {
  const now = food.itemsOn(food.today).filter(named), eaten = new Set(now.map(idOf)), found = new Map();
  if (!now.length) return none(food,food.itemsOn(food.today).length?'No named food today':'No food logged today');
  let known = false;
  for (const meal of meals) {
    const here = new Map(now.filter(item=>item.meal===meal).map(item=>[idOf(item),{name:nameOf(item),times:0,by:new Map()}])), others = new Map();
    if (!here.size) continue;
    for (const day of food.finished(90)) {
      const then = new Set();
      for (const item of food.itemsOn(day)) if (item.meal===meal && named(item)) {
        const id = idOf(item);
        then.add(id);
        if (eaten.has(id)) continue;
        if (!others.has(id)) others.set(id,{kcal:[]});
        const one = others.get(id);
        one.name = nameOf(item);
        one.kcal.push(item.Calories);
      }
      for (const [id,one] of here) if (then.has(id)) {
        one.times++;
        for (const other of then) if (!eaten.has(other)) one.by.set(other,(one.by.get(other)||0)+1);
      }
    }
    for (const {name,times,by} of here.values()) {
      if (times<4) continue;
      known = true;
      for (const [id,n] of by) {
        const share = n/times, best = found.get(id);
        if (n*10<times*6 || (best && (best.share>share || (best.share===share && best.n>=n)))) continue;
        found.set(id,{share, n, name:others.get(id).name, to:name, kcal:whole(median(others.get(id).kcal))});
      }
    }
  }
  if (!found.size) return {none:known?'Nothing else usually goes with it':'Too few such meals in 90 days'};
  const rows = [...found.values()].sort((a,b)=>b.share-a.share || b.n-a.n);
  return {when:show(add(rows,one=>one.kcal))+' kcal in all', rows:rows.map(({name,to,kcal})=>[size[0]>2?cut(name,18)+', with '+cut(to,18):name,show(kcal)+' kcal'])};
}
function around({food}) {
  const by = new Map();
  for (const item of food.recent(60)) if (named(item)) {
    const id = idOf(item);
    if (!by.has(id)) by.set(id,{days:new Set(),kcal:[]});
    const one = by.get(id);
    one.name = nameOf(item);
    one.days.add(item.date);
    one.kcal.push(item.Calories);
  }
  const regular = [...by.values()].filter(one=>one.days.size>2).map(one=>({name:one.name,days:one.days.size,kcal:whole(median(one.kcal))}));
  if (regular.length<5) return none(food,'Too few regular foods yet');
  const sizes = [100,200,300], picked = sizes.map(()=>[]), used = new Set();
  const near = regular.flatMap(one=>sizes.map((size,i)=>({one,i,off:exact(Math.abs(one.kcal-size)),most:size*.2}))).filter(({off,most})=>off<=most);
  for (const {one,i} of near.sort((a,b)=>a.off-b.off || b.one.days-a.one.days)) if (!used.has(one) && picked[i].length<2) { used.add(one); picked[i].push(one); }
  if (!used.size) return {none:'None within 20% of these'};
  // Each amount is a column, so that a name has the whole width and its calories stand under it.
  const rows = [0,1].flatMap(k=>[picked.map(list=>list[k]?narrow(list[k].name):null),picked.map(list=>list[k]?show(list[k].kcal)+' kcal':'')]);
  return {head:sizes.map(size=>'About '+size), when:'60 days', rows};
}
function simplest({food}) {
  let best = null;
  for (const day of food.finished(90)) {
    const items = food.itemsOn(day);
    if (!items.length || !items.every(named) || !['Breakfast','Lunch','Dinner'].every(meal=>items.some(item=>item.meal===meal))) continue;
    if (!['Calories','Protein'].every(key=>food.met(key,food.amount(key,day)))) continue;
    const n = new Set(items.map(idOf)).size;
    if (!best || n<=best.n) best = {day,items,n};
  }
  if (!best) return none(food,'No such day in 90 days');
  const by = new Map();
  for (const meal of meals) for (const item of best.items) if (item.meal===meal) {
    const id = idOf(item);
    if (!by.has(id)) by.set(id,{name:nameOf(item),kcal:0});
    by.get(id).kcal += item.Calories;
  }
  return {name:'Goal day with the fewest foods, '+date(best.day,best.day), when:best.n+(best.n===1?' food, ':' foods, ')+show(food.amount('Calories',best.day))+' kcal', rows:[...by.values()].map(({name,kcal})=>[name,show(kcal)+' kcal'])};
}
function highFit({food}) {
  const goal = goalOf(food), line = exact(goal*1.1), known = food.finished(60).map(day=>food.amount('Calories',day)).filter(n=>n!=null);
  const high = known.filter(n=>n>line), other = known.filter(n=>n<=line);
  if (known.length<13) return none(food,'Not enough days yet');
  if (high.length<3) return {none:'Under 3 high days in 60 days'};
  if (other.length<10) return {none:'Under 10 other days in 60 days'};
  const H = mean(high), N = mean(other);
  const real = typed(+(high.length/known.length*7).toFixed(1));
  let fit = 0;
  while (fit<7 && exact((fit+1)*H+(6-fit)*N)<=exact(7*goal)) fit++;
  return {name:N>goal?'No high day fits, others are over too':'High days a week (over 110%), 60 days',
    cells:[[fit,fit===1?'day':'days','Would fit'],[real,real==='1'?'day':'days','You have'],[Math.round(H),'kcal','Average']]};
}

export default ['Calories',[
  ['Today so far',[
    {id:'look-forgot', name:'Often in the same meal, not logged today', kind:'list', words:'forgotten forgot missing usually together with', get:forgotten}
  ]],
  ['Portions and sources',[
    {id:'look-looklike', name:'100, 200 and 300 kcal in your foods', kind:'table', words:'what looks like calories portion size compare', get:around},
    {id:'look-simple', name:'Goal day with the fewest foods, 90 days', kind:'list', words:'simple easy day protein calories met example menu', get:simplest}
  ]],
  ['High and low days',[
    {id:'look-highfit', name:'High days that fit in a week on goal', kind:'facts', words:'calories over cheat days weekly how many average', get:highFit}
  ]]
]];
