// The numbers behind the food widgets, worked out from the food log. No page access in here.
// null always means "not known", never zero: a day without food, or food without that nutrient entered.
import {macros, meals, nutrients, shift, weekDates} from '../log.js';
import {microGoal, micros} from '../nutrients.js';
import {microOf, tidy, exact, mean, once, kept, range, daysBetween} from './sums.js';

// One pass over the log for each version of it. Entries are never changed in place, so the log itself is the key.
const foods = new WeakMap();
export function foodDays(log) {
  let days = foods.get(log);
  if (days) return days;
  days = new Map();
  for (const item of log) {
    if (!days.has(item.date)) days.set(item.date,[]);
    days.get(item.date).push(item);
  }
  foods.set(log,days);
  return days;
}
export function sum(items,key) {
  let total = 0, known = false;
  for (const item of items) if (item[key]!=null) { total += item[key]; known = true; }
  return known?tidy(key,total):null;
}
export function makeFood({log,saved,goals,microGoals},today,weekStart) {
  const days = foodDays(log);
  const sums = new Map();
  const itemsOn = day=>days.get(day) || [];
  const amount = (key,day)=>{
    const id = key+day;
    if (!sums.has(id)) sums.set(id,sum(itemsOn(day),key));
    return sums.get(id);
  };
  const goal = key=>microOf.has(key)?microGoal(microGoals,microOf.get(key)):goals[key];
  // Calories, carbs and fat are met close to the goal, sodium by staying under it, the rest by reaching it.
  const met = (key,value)=>value!=null && (['Calories','Carbs','Fat'].includes(key) ? exact(Math.abs(value-goal(key)))<=exact(goal(key)*.1)
    : key==='Sodium' ? value<=goal(key) : value>=goal(key));
  const average = (key,list)=>{ const known = list.map(day=>amount(key,day)).filter(n=>n!=null); return {value:mean(known), days:known.length}; };
  // Today is not over. It counts for a goal once nothing eaten later can change that: a minimum that is reached.
  // Sodium has a limit, and calories, carbs and fat have a range, so there today is still open.
  const settled = key=>!['Calories','Carbs','Fat','Sodium'].includes(key) && met(key,amount(key,today));
  const run = (test,first)=>{
    let n = first?1:0;
    for (let day=shift(today,-1);test(day);day=shift(day,-1)) n++;
    return n;
  };
  const lately = kept(n=>range(today,n));
  // The last n days that are over. Averages use these.
  const finished = kept(n=>range(shift(today,-1),n));
  const recent = n=>lately(n).flatMap(itemsOn);
  // The same food logged more than once is one line, under the name it had last.
  const grouped = (items,add)=>{
    const by = new Map();
    for (const item of items) {
      const name = item.name.trim(), id = name.toLowerCase();
      if (!by.has(id)) by.set(id,{name,value:0});
      by.get(id).name = name;
      by.get(id).value += add(item);
    }
    return [...by.values()].filter(food=>food.value>0).sort((a,b)=>b.value-a.value);
  };
  return {
    // Every day up to today with food, in order.
    days:once(()=>[...days.keys()].filter(day=>day<=today).sort()),
    today, weekStart, log, saved, goals, itemsOn, amount, goal, met, average, finished, recent,
    // Not known when there is food today and none of it has the amount. Without food today all of it is left.
    left(key) {
      const eaten = amount(key,today);
      return eaten==null && itemsOn(today).length?null:tidy(key,goal(key)-(eaten||0));
    },
    streak:key=>run(day=>met(key,amount(key,day)),settled(key)),
    logStreak:()=>run(day=>itemsOn(day).length>0,itemsOn(today).length>0),
    // Each of the last n days: met, missed, or null without an amount.
    hits:(key,n)=>(settled(key)?lately(n):finished(n)).map(day=>{ const value = amount(key,day); return {day,met:value==null?null:met(key,value)}; }),
    mealAmount:(key,meal,day=today)=>sum(itemsOn(day).filter(item=>item.meal===meal),key),
    mealItems:(meal,day=today)=>itemsOn(day).filter(item=>item.meal===meal),
    top:(key,n)=>grouped(recent(n),item=>item[key]||0).map(food=>({...food,value:tidy(key,food.value)})),
    often:(meal,n)=>grouped(recent(n).filter(item=>item.meal===meal && item.name!=='Quick add'),()=>1),
    // How many different foods have a name of their own.
    names:once(()=>grouped(log.filter(item=>item.name && item.name!=='Quick add'),()=>1).length),
    usual(meal,n) {
      const known = finished(n).map(day=>sum(itemsOn(day).filter(item=>item.meal===meal),'Calories')).filter(value=>value!=null);
      return {value:mean(known), days:known.length};
    },
    lastMeal(meal) {
      let day = '';
      for (const [one,items] of days) if (one<today && one>day && items.some(item=>item.meal===meal)) day = one;
      return day?{day,items:itemsOn(day).filter(item=>item.meal===meal)}:null;
    },
    most(key) {
      let best = null;
      for (const day of days.keys()) { const value = amount(key,day); if (day<=today && value!=null && (!best || value>best.value || (value===best.value && day>best.day))) best = {day,value}; }
      return best;
    },
    // The mean of the days with an amount in each of the last n times seven days. The last seven end yesterday.
    weekly:(key,n)=>Array.from({length:n},(_,i)=>average(key,finished(7*n).slice(7*i,7*i+7)).value),
    weekdays:(key,n)=>weekDates(today,weekStart).map(first=>{
      const list = finished(n).filter((_,i)=>(n-i)%7===(daysBetween(first,today)+7)%7);
      return {day:first, value:average(key,list).value};
    }),
    // Share of the calories that protein, carbs and fat bring: 4, 4 and 9 kcal in a gram. Not known while one of the three was never entered.
    split(n) {
      const items = recent(n), grams = macros.map(key=>sum(items,key));
      if (grams.includes(null)) return null;
      const energy = grams.map((n,i)=>n*(macros[i]==='Fat'?9:4)), all = energy.reduce((a,b)=>a+b,0);
      return all?macros.map((key,i)=>({key,value:energy[i]/all*100})):null;
    },
    mealSplit(n) {
      const items = recent(n), parts = meals.map(meal=>({key:meal,value:sum(items.filter(item=>item.meal===meal),'Calories')||0}));
      const all = parts.reduce((total,part)=>total+part.value,0);
      return all?parts.map(part=>({...part,share:part.value/all*100})):null;
    },
    // Only those with an amount entered in the last n finished days. One that was never entered is not known to be low.
    lowest:n=>micros.filter(m=>m.key!=='Sodium').map(m=>({key:m.key,name:m.key,value:average(m.key,finished(n)).value,goal:goal(m.key)}))
      .filter(m=>m.value!=null).map(m=>({...m,share:m.value/m.goal*100})).sort((a,b)=>a.share-b.share)
  };
}
export const nutrientKeys = nutrients;
