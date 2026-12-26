// What a widget can be set to. There is one widget for "left today", and its setting says of what: calories, protein, zinc…
import {macros, meals, nutrients} from '../log.js';
import {micros} from '../nutrients.js';
import {GROUPS, MUS} from '../workout/store.js';

export const measures = {
  workouts:{name:'Workouts', unit:'', words:'sessions gym'},
  sets:{name:'Sets', unit:'', words:''},
  reps:{name:'Reps', unit:'', words:'repetitions'},
  volume:{name:'Volume', unit:'kg', words:'weight lifted tonnage'},
  time:{name:'Training time', unit:'min', words:'minutes duration hours'},
  cardio:{name:'Cardio time', unit:'min', words:'minutes duration'},
  distance:{name:'Distance', unit:'km', words:'cardio running walking jogging kilometers km'},
  burned:{name:'Cardio calories', unit:'kcal', words:'burned energy'}
};
// Offered before any exercise was done: the twenty the exercise list puts first. The key was part of the widget ids of 0.28.
// The first is the id in that list, the second the name the app shows for it, the third what people also call it.
export const lifts = {
  bench:['Barbell Bench Press - Medium Grip','Bench Press'], squat:['Barbell Squat','Back Squat'], deadlift:['Barbell Deadlift','Deadlift'],
  pullup:['Weighted Pull Ups','Weighted Pull-up'], dbbench:['Dumbbell Bench Press','Dumbbell Bench'], press:['Standing Military Press','Overhead Press','ohp'],
  curl:['Barbell Curl','Barbell Curl'], pushdown:['Triceps Pushdown','Triceps Pushdown'], pulldown:['Lat Pulldown','Lat Pulldown'],
  row:['Bent Over Barbell Row','Barbell Row'], lateral:['Side Lateral Raise','Lateral Raise'], incline:['Incline Dumbbell Press','Dumbbell Incline'],
  cablerow:['Seated Cable Rows','Cable Row'], rdl:['Romanian Deadlift','Romanian Deadlift','rdl'], legpress:['Leg Press','Leg Press'],
  legextension:['Leg Extensions','Leg Extension'], legcurl:['Seated Leg Curl','Seated Leg Curl'], thrust:['Barbell Hip Thrust','Hip Thrust'],
  calfraise:['Standing Calf Raises','Calf Raise'], inclinebench:['Barbell Incline Bench Press - Medium Grip','Incline Bench']
};
const short = new Map(Object.values(lifts).map(([id,name])=>[id,name]));
// Exercises that only some widgets offer, and the names of those that are not called like their id. The catalog fills it.
export const offered = new Set();
const names = {'Pullups':'Pull-up', 'Pushups':'Push-up', 'Chin-Up':'Chin-up', 'Dips - Triceps Version':'Dip', 'Dips - Chest Version':'Chest Dip', 'Push-Ups - Close Triceps Position':'Close Grip Push-up', 'Bench Dips':'Bench Dip', 'Crunches':'Crunch', 'Sit-Up':'Sit-up', 'Nordic Hamstring Curl':'Nordic Curl'};

const spans = {week:'this week', month:'this month', year:'this year', ever:'all time', days:'7 days', weeks:'12 weeks'};
const low = text=>text.toLowerCase();
const micro = new Map(micros.map(n=>[n.key,n]));
const nutrientWords = {Calories:'kcal energy calorie', Protein:'macro grams', Carbs:'macro grams carbohydrates carb', Fat:'macro grams'};
// all: every value. word: how it stands in a name, and inside a sentence. words: more ways to find it.
export const options = {
  key:{title:'Nutrient', all:nutrients, word:v=>v, inside:v=>micro.has(v) && v.startsWith('Vitamin')?v:low(v),
    words:v=>micro.has(v)?micro.get(v).search+' '+v.replace('Vitamin ','vit')+(v==='Sodium'?' salt':''):nutrientWords[v]},
  meal:{title:'Meal', all:meals, word:v=>v, inside:low, words:v=>v==='Snacks'?'snack':''},
  muscle:{title:'Muscle', all:Object.keys(MUS), word:v=>MUS[v], inside:v=>low(MUS[v]),
    words:v=>GROUPS.find(([,muscles])=>muscles.includes(v))[0]+(['biceps','triceps','forearms'].includes(v)?' arms':'')},
  measure:{title:'Total', all:Object.keys(measures), word:v=>measures[v].name, inside:v=>low(measures[v].name), words:v=>measures[v].words},
  // Any exercise can be chosen. The name of one that is not among the twenty comes from the exercise list, which starts a moment after the page.
  lift:{title:'Exercise', all:Object.values(lifts).map(([id])=>id), open:true, word:(v,train)=>short.get(v) || train?.ex(v).name || (offered.has(v)?names[v] || v:'Exercise'), inside:(v,train)=>options.lift.word(v,train),
    words:v=>{ const one = Object.values(lifts).find(([id])=>id===v); return one?low(one[0])+' '+(one[2]||''):''; }},
  group:{title:'Kind', all:['vitamins','minerals'], word:v=>v==='vitamins'?'Vitamins':'Minerals', inside:v=>v, words:()=>''},
  span:{title:'Time', all:['week','month','year','ever','days','weeks'], word:v=>spans[v], inside:v=>spans[v], words:()=>''},
  look:{title:'Look', all:['fill','ring'], word:v=>v==='ring'?'Ring':'Fill', inside:low, words:()=>''},
  days:{title:'Days', all:[1,3,7,14,30,60,90,180,365], word:v=>v===1?'today':v+' days', inside:v=>v===1?'today':v+' days', words:()=>''}
};
export const macroKeys = macros;
export const microKeys = micros.map(n=>n.key);

// ---------- names ----------
// {Nutrient} left is Protein left; Average {nutrient} is Average protein; Top {nutrient1} foods is Top carb foods.
const slots = {nutrient:'key', nutrient1:'key', meal:'meal', muscle:'muscle', total:'measure', exercise:'lift', kind:'group', days:'days', span:'span'};
export const fill = (text,of,train)=>text.replace(/\{(\w+)\}/g,(all,slot)=>{
  const kind = slots[slot.toLowerCase()], value = of[kind];
  if (!kind || value===undefined) return all;
  const word = options[kind][slot[0]===slot[0].toUpperCase()?'word':'inside'](value,train);
  return slot.endsWith('1') && (value==='Calories' || value==='Carbs')?word.slice(0,-1):word;
});
export const plainName = text=>text.replace(/\{\w+\}/g,' ').replace(/\s+/g,' ').trim();
