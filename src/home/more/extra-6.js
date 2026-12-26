// Breakfast and the strength of the workout after it, and what brought the days under the calorie goal.
import {add, groupBy, mean, shift, show} from '../tools.js';

export default ['Food & training',[
  ['Cardio and calories',[
    {id:'mile-breakfast', name:'Daytime lifts with and without breakfast', kind:'lanes', train:true, words:'strength fasted morning meal estimated max stronger midday',
      get({food,train,size}) {
        if (!train.first || !food.log.length) return null;
        const from = shift(food.today,-180), lifts = new Map();
        // Today can still get its breakfast written down.
        for (const {sessions} of train.done()) {
          const own = sessions.filter(s=>s.date>=from && s.date<food.today && s.max>0), usual = mean(own.map(s=>s.max));
          if (own.length>3) for (const s of own) { if (!lifts.has(s.w)) lifts.set(s.w,[]); lifts.get(s.w).push(s.max/usual*100); }
        }
        const sides = [[],[]];
        for (const [w,shares] of lifts) {
          const hour = w.at?new Date(w.at).getHours():0, ate = meal=>food.mealItems(meal,w.date).length>0;
          if (hour>=10 && hour<17 && (ate('Lunch') || ate('Dinner'))) sides[ate('Breakfast')?0:1].push(shares);
        }
        if (sides.some(list=>list.length<4)) return {none:'Needs 4 daytime workouts of each'};
        const wide = size[0]>2;
        return {note:wide?'of usual max, 180 days':'of usual, 180 days', rows:sides.map((list,i)=>{ const value = mean(list.flat()); return {name:i?'Without':'With breakfast',value,text:Math.round(value)+'%, '+list.length+(wide?' workouts':'×')}; })};
      }},
    {id:'mile-undergoal', name:'Under goal: less food or cardio, {days}', kind:'stack', asks:{days:[30,90]}, train:true, words:'deficit eating burned calories kcal share split',
      get({food,train,of:{days},size}) {
        if (!train.first || !food.log.length) return null;
        const by = groupBy(train.between(shift(food.today,-days),shift(food.today,-1)),fact=>fact.date);
        // Before the first workout nobody knows about cardio, and cardio without its calories is not known either.
        const known = food.finished(days).filter(day=>day>=train.first && food.amount('Calories',day)!=null && (by.get(day) || []).every(fact=>!fact.open.burned || fact.burned>0));
        if (known.length<7) return {none:'Needs 7 days of known calories'};
        const burned = add(known,day=>add(by.get(day) || [],fact=>fact.burned));
        if (!burned) return {none:'No cardio calories on food days'};
        const eating = food.goal('Calories')*known.length-add(known,day=>food.amount('Calories',day)), under = eating+burned;
        if (under<=0) return {none:'Not under goal in '+days+' days'};
        return {...(size[1]===1?{name:'Under goal, '+days+' days'}:{}), parts:[{key:'Eating less',value:Math.max(0,eating)},{key:'Cardio',value:Math.min(burned,under)}], note:show(Math.max(1,Math.round(under/known.length)))+' kcal under a day'};
      }}
  ]]
]];
