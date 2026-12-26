// What an earlier meal would do for the amount that is still missing today.
import {exact, microKeys, show, unitOf} from '../tools.js';
import {options} from '../options.js';

const plural = {Breakfast:'breakfasts', Lunch:'lunches', Dinner:'dinners', Snacks:'snack days'};

export default ['Nutrients',[
  ['Reaching the goal',[
    {id:'mix-finish', name:'Earlier {meal} with enough {nutrient}', kind:'ring', asks:{key:['Protein',...microKeys.filter(key=>key!=='Sodium')],meal:0}, words:'reach goal left missing rest of today close gap how often target',
      get({food,of:{key,meal}}) {
        const left = food.left(key), inside = options.key.inside(key);
        if (left===null) return {none:'No '+inside+' known for today'};
        if (left<=0) return {none:key+' goal reached'};
        if (food.mealItems(meal).length) return {none:meal+' already logged today'};
        const known = food.finished(60).map(day=>food.mealAmount(key,meal,day)).filter(n=>n!==null);
        if (known.length<8) return food.days().length?{none:'Needs 8 '+plural[meal]+' with an amount'}:null;
        const enough = known.filter(n=>exact(n)>=exact(left)).length;
        return {share:enough/known.length, value:enough, unit:'of '+known.length, note:show(left)+' '+unitOf(key)+' left'};
      }}
  ]]
]];
