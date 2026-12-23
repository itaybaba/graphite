// Every widget there is. Each one is a subject (Protein, Chest, Bench Press…) and one question about it, and the views in
// food-views.jsx and training-views.jsx answer it. The ids are saved with the Home screen, so an id never changes its meaning and is never used again.
import {macros, meals} from '../log.js';
import {minerals, vitamins} from '../nutrients.js';
import {GROUPS, MUS} from '../workout/store.js';

const SMALL = [1,1], SHORT = [2,1], SQUARE = [2,2], STRIP = [4,1], WIDE = [4,2], BIG = [4,3];
const NUMBER = [SHORT,SMALL], CHART = [SQUARE,WIDE], LIST = [WIDE,SQUARE,BIG];
const low = text=>text.toLowerCase();
const list = [];
let part = '', about = '';
// sizes: the first one is what a new widget starts with. words: extra ways to find it.
const put = (id,name,view,sizes,of={},words='')=>list.push({id,name,view,sizes,of,part,about,words});

export const parts = ['Overview','Calories & macros','Vitamins','Minerals','Meals','Training','Muscles','Lifts'];

// ---------- one of a kind ----------
part = 'Overview'; about = 'Food';
put('o.day','Day at a glance','day',[WIDE],{},'calories macros ring summary');
put('o.macros','Macros left','macros',[SQUARE,STRIP],{},'protein carbs fat remaining');
put('o.split','Macro split today','macroSplit',[SQUARE,STRIP],{days:1},'protein carbs fat percentage share');
put('o.split7','Macro split, 7 days','macroSplit',[SQUARE,STRIP],{days:7},'protein carbs fat percentage share weekly');
put('o.eaten','Eaten today','eatenList',LIST,{},'food log list');
put('o.recent','Recent foods','recentList',LIST,{},'food history');
put('o.saved','My foods','savedList',LIST,{},'saved foods bookmarks');
put('o.add','Quick Add','addButton',[SHORT,SMALL,STRIP],{},'log food button');
put('o.vitamins','Vitamins today','microBars',CHART,{group:'vitamins'},'micronutrients');
put('o.minerals','Minerals today','microBars',CHART,{group:'minerals'},'micronutrients');
put('o.lowest','Lowest vitamins & minerals','lowest',LIST,{},'micronutrients missing deficient');
put('o.logged','Days with food logged','foodDays',[SQUARE],{},'calendar month history');
put('o.foodstreak','Food logging streak','foodStreak',NUMBER,{},'days in a row');
put('o.entries','Foods logged today','entries',NUMBER,{},'count number');
put('o.burned','Eaten and burned','burned',[SQUARE,SHORT],{},'calories cardio');
put('o.meals','Calories by meal, 7 days','mealShare',CHART,{},'breakfast lunch dinner snacks');
about = 'Training';
put('o.plan','Today’s workout','planToday',LIST,{},'plan exercises');
put('o.next','Next workout','planNext',[STRIP,SHORT],{},'plan day');
put('o.last','Last workout','lastWorkout',CHART,{},'summary finished');
put('o.map7','Muscles, 7 days','muscleMap',[SQUARE,BIG],{days:7},'body map figure');
put('o.map30','Muscles, 30 days','muscleMap',[SQUARE,BIG],{days:30},'body map figure month');
put('o.due','Muscles to train next','muscleDue',LIST,{},'due rested longest ago');
put('o.groups','Muscle split, 7 days','groupSplit',LIST,{},'share groups percentage weekly');
put('o.trained','Days you trained','workoutDays',[SQUARE],{},'calendar month history');
put('o.weekstreak','Training weeks in a row','weekStreak',NUMBER,{},'streak');
put('o.since','Since last workout','sinceWorkout',NUMBER,{},'rest days ago');
put('o.records','New records, 30 days','records',LIST,{},'pr best personal');
put('o.strongest','Strongest lifts','strongest',LIST,{},'1rm max best');
put('o.days','Plan days','planDays',LIST,{},'program split');
put('o.running','Workout in progress','running',[STRIP,SHORT],{},'timer current now');
put('o.start','Go to Workout','startButton',[SHORT,SMALL,STRIP],{},'start open button');
put('o.notes','Exercise notes','notes',LIST,{},'reminders');
about = 'Calendar';
put('o.date','Date','date',[SHORT,SMALL,SQUARE],{},'today day month');
put('o.week','This week','weekStrip',[STRIP],{},'days food workouts calendar');

// ---------- calories, macros, vitamins and minerals ----------
function nutrient(key,name=key,words='') {
  about = key;
  const of = {key}, n = low(name)===low(key) && !key.startsWith('Vitamin') ? low(key) : key;
  const say = (id,title,view,sizes,extra='',more)=>put('n.'+key+'.'+id,title,view,sizes,{...of,...more},words+' '+extra);
  say('left',key+' left','left',NUMBER,'remaining');
  say('today',key+' today','level',[SQUARE,SHORT,SMALL],'eaten amount');
  say('ring',key+' ring','ring',[SQUARE],'circle goal progress');
  say('week',key+', 7 days','week',CHART,'weekly bars chart graph');
  say('month',key+', 30 days','month',[SQUARE],'month dots');
  say('average','Average '+n,'average',NUMBER.slice(0,1),'mean 7 days weekly usual');
  say('streak',key+' streak','streak',NUMBER,'days in a row goal');
  say('meals',key+' by meal','byMeal',CHART,'breakfast lunch dinner snacks');
  say('foods','Top '+(key==='Calories' || key==='Carbs'?n.slice(0,-1):n)+' foods','topFoods',LIST,'most sources best');
  say('trend',key+' trend','trend',CHART,'12 weeks weekly line average chart graph');
  say('most','Most '+n+' in a day','most',[SHORT],'highest record max');
  say('hits',key+' goal days','hits',[STRIP,SHORT],'30 days reached on target');
  say('weekday',key+' by weekday','byWeekday',CHART,'monday sunday average');
  say('versus',key+' vs yesterday','versusDay',[SHORT,SQUARE],'compare');
}
part = 'Calories & macros';
nutrient('Calories','Calories','kcal energy');
for (const key of macros) nutrient(key,key,'macro grams '+(key==='Carbs'?'carbohydrates':''));
part = 'Vitamins';
for (const n of vitamins) nutrient(n.key,n.name||n.key,n.search+' '+n.key.replace('Vitamin ','vit'));
part = 'Minerals';
for (const n of minerals) nutrient(n.key,n.key,n.search+(n.key==='Sodium'?' salt':''));

// ---------- meals ----------
part = 'Meals';
for (const meal of meals) {
  about = meal;
  const m = low(meal), of = {meal}, say = (id,title,view,sizes,words,more)=>put('m.'+meal+'.'+id,title,view,sizes,{...of,...more},words);
  say('calories',meal+' calories','mealAmount',NUMBER,'kcal today',{key:'Calories'});
  say('protein',meal+' protein','mealAmount',NUMBER,'grams today',{key:'Protein'});
  say('list',meal+' today','mealList',LIST,'foods eaten');
  say('macros',meal+' macros','mealMacros',[STRIP,SQUARE],'protein carbs fat');
  say('share',meal+' share of the day','mealPart',[SHORT,SQUARE],'percentage calories');
  say('usual','Usual '+m,'mealUsual',[SHORT],'average calories 30 days');
  say('week',meal+', 7 days','mealWeek',CHART,'calories bars weekly chart graph');
  say('often','Most logged for '+m,'mealOften',LIST,'favorites common foods 30 days');
  say('last','Last '+m,'mealLast',LIST,'previous foods before');
  say('add','Add to '+m,'addButton',[SHORT,SMALL,STRIP],'log food button quick add');
}

// ---------- training totals ----------
part = 'Training';
export const measures = {
  workouts:{name:'Workouts', one:'workout', unit:'', words:'sessions gym'},
  sets:{name:'Sets', one:'set', unit:'', words:''},
  reps:{name:'Reps', one:'rep', unit:'', words:'repetitions'},
  volume:{name:'Volume', unit:'kg', words:'weight lifted tonnage'},
  time:{name:'Training time', unit:'min', words:'minutes duration hours'},
  cardio:{name:'Cardio time', unit:'min', words:'minutes duration'},
  distance:{name:'Distance', unit:'km', words:'cardio running walking jogging kilometers km'},
  burned:{name:'Cardio calories', unit:'kcal', words:'burned energy'}
};
for (const [key,{name,words}] of Object.entries(measures)) {
  about = name;
  const say = (id,title,view,sizes,more)=>put('t.'+key+'.'+id,title,view,sizes,{measure:key},words+' '+more);
  say('week',name+' this week','totalWeek',NUMBER,'number weekly');
  say('days',name+', 7 days','totalDays',CHART,'bars weekly chart graph');
  say('month',name+' this month','totalMonth',NUMBER,'number');
  say('weeks',name+', 12 weeks','totalWeeks',CHART,'bars weekly chart graph history');
  say('average',name+' per week','totalAverage',[SHORT],'average mean usual weekly');
  say('versus',name+' vs last week','totalVersus',[SHORT,SQUARE],'compare');
  say('best','Best week: '+low(name),'totalBest',[SHORT],'most record highest');
  say('ever',name+', all time','totalEver',[SHORT],'total lifetime');
  say('year',name+' this year','totalYear',CHART,'months chart graph');
}

// ---------- muscles ----------
part = 'Muscles';
for (const [key,name] of Object.entries(MUS)) {
  about = name;
  const group = GROUPS.find(([,muscles])=>muscles.includes(key))[0];
  const arms = ['biceps','triceps','forearms'].includes(key)?' arms':'';
  const m = low(name), say = (id,title,view,sizes,words)=>put('u.'+key+'.'+id,title,view,sizes,{muscle:key},words+' '+group+arms);
  say('sets',name+' sets this week','muscleSets',NUMBER,'number weekly');
  say('since',name+' last trained','muscleSince',NUMBER,'days ago rest');
  say('weeks',name+', 8 weeks','muscleWeeks',CHART,'sets bars weekly chart graph history');
  say('share',name+' share of the week','musclePart',[SHORT,SQUARE],'percentage work weekly');
  say('map',name+' on the body','muscleSpot',[SQUARE],'map figure picture');
  say('volume',name+' volume this week','muscleVolume',NUMBER,'kg weight weekly');
  say('top','Top '+m+' exercises','muscleTop',LIST,'most 30 days');
  say('average','Average '+m+' sets','muscleAverage',[SHORT],'per week weekly mean usual');
}

// ---------- lifts ----------
// The twenty the exercise list puts first. The first is the id in that list, the second the name the app shows for it, the third what people also call it.
part = 'Lifts';
export const lifts = {
  bench:['Barbell Bench Press - Medium Grip','Bench Press'], squat:['Barbell Squat','Back Squat'], deadlift:['Barbell Deadlift','Deadlift'],
  pullup:['Weighted Pull Ups','Weighted Pull-up'], dbbench:['Dumbbell Bench Press','Dumbbell Bench'], press:['Standing Military Press','Overhead Press','ohp'],
  curl:['Barbell Curl','Barbell Curl'], pushdown:['Triceps Pushdown','Triceps Pushdown'], pulldown:['Lat Pulldown','Lat Pulldown'],
  row:['Bent Over Barbell Row','Barbell Row'], lateral:['Side Lateral Raise','Lateral Raise'], incline:['Incline Dumbbell Press','Dumbbell Incline'],
  cablerow:['Seated Cable Rows','Cable Row'], rdl:['Romanian Deadlift','Romanian Deadlift','rdl'], legpress:['Leg Press','Leg Press'],
  legextension:['Leg Extensions','Leg Extension'], legcurl:['Seated Leg Curl','Seated Leg Curl'], thrust:['Barbell Hip Thrust','Hip Thrust'],
  calfraise:['Standing Calf Raises','Calf Raise'], inclinebench:['Barbell Incline Bench Press - Medium Grip','Incline Bench']
};
for (const [key,[id,name,also='']] of Object.entries(lifts)) {
  about = name;
  const say = (k,title,view,sizes,words)=>put('l.'+key+'.'+k,title,view,sizes,{lift:id},low(id)+' '+also+' '+words);
  say('max',name+' max','liftMax',NUMBER,'1rm best estimated strength');
  say('progress',name+' progress','liftProgress',CHART,'1rm line chart graph history');
  say('last','Last '+name,'liftLast',CHART,'session sets weight reps');
  say('record',name+' record','liftRecord',[SHORT],'heaviest pr personal best');
  say('goal',name+' goal','liftGoal',[SHORT,STRIP],'target 1rm');
  say('volume',name+' volume','liftVolume',CHART,'kg bars sessions chart graph');
  say('since',name+' last done','liftSince',NUMBER,'days ago');
  say('reps',name+' reps, 30 days','liftReps',NUMBER,'number total month');
}

export const catalog = list;
export const byId = new Map(list.map(widget=>[widget.id,widget]));

// ---------- finding one ----------
// "b 12", "b-12" and "work out" are one word.
const plain = text=>low(text).normalize('NFKD').replace(/[^a-z0-9& ]+/g,' ').replace(/\bb +(\d+)\b/g,'b$1').replace(/\bwork +out/g,'workout');
// Left out of a search that finds nothing with them: calories for breakfast.
const joining = new Set(['and','&','for','in','of','the','my']);
const wordsOf = text=>plain(text).split(' ').filter(Boolean);
// Two words next to each other also count as one, for someone who types pullup or benchpress.
const joined = words=>words.slice(1).map((word,i)=>words[i]+word);
const index = list.map(widget=>{ const name = wordsOf(widget.name), rest = wordsOf([widget.about,widget.part,widget.words].join(' ')); return {widget,name,rest,pairs:[...joined(name),...joined(rest)]}; });
const every = [...new Set(index.flatMap(one=>[...one.name,...one.rest]))];
// One letter too many, too few or wrong, or two neighbours swapped. The first letter has to be right.
function near(word,term) {
  if (word[0]!==term[0]) return false;
  let i = 0;
  while (i<term.length && word[i]===term[i]) i++;
  const goes = (from,to)=>word.startsWith(term.slice(from),to);
  return goes(i+1,i+1) || goes(i+1,i) || goes(i,i+1) || (term[i]===word[i+1] && term[i+1]===word[i] && goes(i+2,i+2));
}
const single = term=>term.length>3 && term.endsWith('s')?[term,term.slice(0,-1),...(term.length>5 && term.endsWith('es')?[term.slice(0,-2)]:[])]:[term];
// Every word has to be the start of a word of the widget. Matches in the name come first, whole words before the start of one:
// the d of vitamin d is not the d of days. A single letter is whole for b1 and b12 too.
function search(terms,pairs) {
  const found = [], has = (words,forms)=>words.some(word=>forms.some(form=>word.startsWith(form)));
  const whole = (words,forms)=>words.some(word=>forms.some(form=>word===form || (form.length===1 && word[0]===form && word.slice(1)>0)));
  for (const one of index) {
    let score = 0;
    if (terms.every(forms=>whole(one.name,forms) ? score += 2 : has(one.name,forms) ? ++score : has(one.rest,forms) || (pairs && has(one.pairs,forms)))) found.push([score,one.widget]);
  }
  return found.sort((a,b)=>b[0]-a[0]).map(([,widget])=>widget);
}
// Exactly what was typed. Only if nothing has that: without the joining words, without the plural s, then as one word, then with one wrong letter.
// A word of four letters is only taken for another of about that length: zink is zinc, but milk is not military.
export function find(text) {
  let terms = wordsOf(text);
  if (!terms.length) return [];
  let found = search(terms.map(term=>[term]));
  const telling = terms.filter(term=>!joining.has(term));
  if (!found.length && telling.length && telling.length<terms.length) { terms = telling; found = search(terms.map(term=>[term])); }
  const forms = terms.map(single);
  if (!found.length) found = search(forms);
  if (!found.length) found = search(forms,true);
  if (!found.length) found = search(terms.map((term,i)=>term.length<4 || every.some(word=>forms[i].some(form=>word.startsWith(form)))?forms[i]:every.filter(word=>forms[i].some(form=>form.length>3 && near(word,form) && (form.length>4 || Math.abs(word.length-4)<2)))),true);
  return found;
}
