// The first widgets: [part, [[heading, widgets]]]. The views are in food-views.jsx and training-views.jsx.
const SMALL = [1,1], SHORT = [2,1], SQUARE = [2,2], STRIP = [4,1], WIDE = [4,2], BIG = [4,3];
const NUMBER = [SHORT,SMALL], CHART = [SQUARE,WIDE], LIST = [WIDE,SQUARE,BIG];
const put = (id,name,view,sizes,asks,words='')=>({id,name,view,sizes,asks,words});
const days = {days:[7,1,3,14,30,60,90]};

export const base = [
  ['Overview',[
    ['Food',[
      put('o-day','Day at a glance','day',[WIDE],{},'calories macros ring summary'),
      put('o-macros','Macros left','macros',[SQUARE,STRIP],{},'protein carbs fat remaining'),
      put('o-split','Macro split, {days}','macroSplit',[SQUARE,STRIP],{days:[1,3,7,14,30,60,90]},'protein carbs fat percentage share weekly'),
      put('o-eaten','Eaten today','eatenList',LIST,{},'food log list'),
      put('o-recent','Recent foods','recentList',LIST,{},'food history'),
      put('o-saved','My foods','savedList',LIST,{},'saved foods bookmarks'),
      put('o-add','Quick Add','addButton',[SHORT,SMALL,STRIP],{},'log food button'),
      put('o-micros','{Kind} today','microBars',CHART,{group:0},'micronutrients'),
      put('o-lowest','Lowest vitamins & minerals','lowest',LIST,{},'micronutrients missing deficient'),
      put('o-logged','Days with food logged','foodDays',[SQUARE],{},'calendar month history'),
      put('o-foodstreak','Food logging streak','foodStreak',NUMBER,{},'days in a row'),
      put('o-entries','Foods logged today','entries',NUMBER,{},'count number'),
      put('o-burned','Eaten and burned','burned',[SQUARE,SHORT],{},'calories cardio'),
      put('o-meals','Calories by meal, {days}','mealShare',CHART,days,'breakfast lunch dinner snacks')
    ]],
    ['Training',[
      put('o-plan','Today’s workout','planToday',LIST,{},'plan exercises'),
      put('o-next','Next workout','planNext',[STRIP,SHORT],{},'plan day'),
      put('o-last','Last workout','lastWorkout',CHART,{},'summary finished'),
      put('o-map','Muscles, {days}','muscleMap',[SQUARE,BIG],{days:[7,3,14,30,60,90]},'body map figure month'),
      put('o-due','Muscles to train next','muscleDue',LIST,{},'due rested longest ago'),
      put('o-groups','Muscle split, {days}','groupSplit',LIST,{days:[7,14,30,60,90]},'share groups percentage weekly'),
      put('o-trained','Days you trained','workoutDays',[SQUARE],{},'calendar month history'),
      put('o-weekstreak','Training weeks in a row','weekStreak',NUMBER,{},'streak'),
      put('o-since','Since last workout','sinceWorkout',NUMBER,{},'rest days ago'),
      put('o-records','New records, 30 days','records',LIST,{},'pr best personal'),
      put('o-strongest','Strongest lifts','strongest',LIST,{},'1rm max best'),
      put('o-days','Plan days','planDays',LIST,{},'program split'),
      put('o-running','Workout in progress','running',[STRIP,SHORT],{},'timer current now'),
      put('o-start','Go to Workout','startButton',[SHORT,SMALL,STRIP],{},'start open button'),
      put('o-notes','Exercise notes','notes',LIST,{},'reminders')
    ]],
    ['Your weeks and days',[
      put('o-date','Date','date',[SHORT,SMALL,SQUARE],{},'today day month'),
      put('o-week','This week','weekStrip',[STRIP],{},'days food workouts calendar')
    ]]
  ]],
  ['Nutrients',[['One nutrient',[
    put('n-left','{Nutrient} left','left',NUMBER,{key:0},'remaining'),
    put('n-today','{Nutrient} today','level',[SQUARE,SHORT,SMALL],{key:0,look:0},'eaten amount ring circle goal progress'),
    put('n-days','{Nutrient}, {days}','lately',CHART,{key:0,days:[7,30]},'weekly week month bars dots chart graph'),
    put('n-average','Average {nutrient}','average',NUMBER.slice(0,1),{key:0,days:[7,14,30,60,90]},'mean weekly usual'),
    put('n-streak','{Nutrient} streak','streak',NUMBER,{key:0},'days in a row goal'),
    put('n-meals','{Nutrient} by meal','byMeal',CHART,{key:0},'breakfast lunch dinner snacks'),
    put('n-foods','Top {nutrient1} foods','topFoods',LIST,{key:0,days:[7,1,3,14,30,60,90]},'most sources best'),
    put('n-trend','{Nutrient} trend','trend',CHART,{key:0},'12 weeks weekly line average chart graph'),
    put('n-most','Most {nutrient} in a day','most',[SHORT],{key:0},'highest record max'),
    put('n-hits','{Nutrient} goal days','hits',[STRIP,SHORT],{key:0},'30 days reached on target'),
    put('n-weekday','{Nutrient} by weekday','byWeekday',CHART,{key:0},'monday sunday average'),
    put('n-versus','{Nutrient} vs yesterday','versusDay',[SHORT,SQUARE],{key:0},'compare')
  ]]]],
  ['Meals',[['One meal',[
    put('m-amount','{Meal} {nutrient}','mealAmount',NUMBER,{meal:0,key:0},'kcal grams today'),
    put('m-list','{Meal} today','mealList',LIST,{meal:0},'foods eaten'),
    put('m-macros','{Meal} macros','mealMacros',[STRIP,SQUARE],{meal:0},'protein carbs fat'),
    put('m-share','{Meal} share of the day','mealPart',[SHORT,SQUARE],{meal:0},'percentage calories'),
    put('m-usual','Usual {meal}','mealUsual',[SHORT],{meal:0},'average calories 30 days'),
    put('m-week','{Meal}, 7 days','mealWeek',CHART,{meal:0},'calories bars weekly chart graph'),
    put('m-often','Most logged for {meal}','mealOften',LIST,{meal:0},'favorites common foods 30 days'),
    put('m-last','Last {meal}','mealLast',LIST,{meal:0},'previous foods before'),
    put('m-add','Add to {meal}','addButton',[SHORT,SMALL,STRIP],{meal:0},'log food button quick add')
  ]]]],
  ['Training',[['One total',[
    put('t-total','{Total} {span}','total',NUMBER,{measure:0,span:['week','month','year','ever']},'number weekly lifetime total'),
    put('t-chart','{Total} chart, {span}','totalChart',CHART,{measure:0,span:['days','weeks','year']},'bars weekly months chart graph history'),
    put('t-average','{Total} per week','totalAverage',[SHORT],{measure:0},'average mean usual weekly'),
    put('t-versus','{Total} vs last week','totalVersus',[SHORT,SQUARE],{measure:0},'compare'),
    put('t-best','Best week: {total}','totalBest',[SHORT],{measure:0},'most record highest')
  ]]]],
  ['Muscles',[['One muscle',[
    put('u-week','{Muscle} {total} this week','muscleWeek',[SHORT,SMALL,SQUARE],{muscle:0,measure:['sets','volume']},'number weekly kg weight body map figure picture'),
    put('u-since','{Muscle} last trained','muscleSince',NUMBER,{muscle:0},'days ago rest'),
    put('u-weeks','{Muscle}, 8 weeks','muscleWeeks',CHART,{muscle:0},'sets bars weekly chart graph history'),
    put('u-share','{Muscle} share of the week','musclePart',[SHORT,SQUARE],{muscle:0},'percentage work weekly'),
    put('u-top','Top {muscle} exercises','muscleTop',LIST,{muscle:0},'most 30 days'),
    put('u-average','Average {muscle} sets','muscleAverage',[SHORT],{muscle:0},'per week weekly mean usual')
  ]]]],
  ['Exercises',[['One exercise',[
    put('l-max','{Exercise} max','liftMax',NUMBER,{lift:0},'1rm best estimated strength'),
    put('l-progress','{Exercise} progress','liftProgress',CHART,{lift:0},'1rm line chart graph history'),
    put('l-last','Last {exercise}','liftLast',CHART,{lift:0},'session sets weight reps'),
    put('l-record','{Exercise} record','liftRecord',[SHORT],{lift:0},'heaviest pr personal best'),
    put('l-goal','{Exercise} goal','liftGoal',[SHORT,STRIP],{lift:0},'target 1rm'),
    put('l-volume','{Exercise} volume by session','liftVolume',CHART,{lift:0},'kg bars sessions chart graph'),
    put('l-since','{Exercise} last done','liftSince',NUMBER,{lift:0},'days ago'),
    put('l-reps','{Exercise} reps, 30 days','liftReps',NUMBER,{lift:0},'number total month')
  ]]]]
];
