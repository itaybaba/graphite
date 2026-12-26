import {test} from 'node:test';
import assert from 'node:assert/strict';
import {daysBetween, foodDays, makeFood, makeTraining, oneRepMax, range, sum, unitOf} from '../src/home/figures.js';
import {round, shift, totals} from '../src/log.js';

// 22 December 2026 is a Tuesday. Every expected number below was worked out by hand.
const today = '2026-12-22';
const goals = {Calories:2000, Protein:150, Carbs:213, Fat:60};
const near = (a,b,what)=>assert.ok(Math.abs(a-b)<1e-9,(what||'')+' '+a+' is not '+b);
let ids = 0;
const eat = (date,Calories,more={},meal='Lunch',name='Rice')=>({id:'f'+ids++,name,meal,date,Calories,...more});
const food = (log,day=today,{weekStart='Monday',microGoals,saved=[],...own}={})=>makeFood({log,saved,goals:{...goals,...own},microGoals},day,weekStart);
const inZone = (zone,work)=>{ const was = process.env.TZ; process.env.TZ = zone; try { work(); } finally { if (was===undefined) delete process.env.TZ; else process.env.TZ = was; } };

// ---------- days ----------
test('days are counted by the calendar, over clock changes, leap days and new years',()=>{
  for (const zone of ['Asia/Jerusalem','America/New_York','Europe/London','Australia/Sydney','Pacific/Auckland','UTC']) inZone(zone,()=>{
    // The clock moves in Israel on 27 March and 25 October 2026, and in the other zones within these stretches too.
    assert.equal(daysBetween('2026-03-01','2026-04-30'),60,zone);
    assert.equal(daysBetween('2026-10-01','2026-11-30'),60,zone);
    assert.equal(daysBetween('2026-03-26','2026-03-28'),2,zone);
    assert.equal(daysBetween('2028-02-28','2028-03-01'),2,zone);
    assert.equal(daysBetween('2026-02-28','2026-03-01'),1,zone);
    assert.equal(daysBetween('2026-12-31','2027-01-01'),1,zone);
    assert.equal(daysBetween(today,today),0,zone);
    assert.deepEqual(range('2026-10-26',3),['2026-10-24','2026-10-25','2026-10-26'],zone);
    assert.deepEqual(range('2026-03-28',3),['2026-03-26','2026-03-27','2026-03-28'],zone);
    assert.deepEqual(range('2028-03-01',3),['2028-02-28','2028-02-29','2028-03-01'],zone);
    assert.deepEqual(range('2027-01-01',2),['2026-12-31','2027-01-01'],zone);
    assert.equal(new Set(range(today,400)).size,400,zone);
  });
});

test('units',()=>{
  assert.equal(unitOf('Calories'),'kcal'); assert.equal(unitOf('Protein'),'g');
  assert.equal(unitOf('Vitamin A'),'µg'); assert.equal(unitOf('Iron'),'mg');
});

// ---------- food ----------
test('a sum is null when no food has the amount, and zero when zero was entered',()=>{
  const items = [eat(today,500.25,{Iron:5,'Vitamin C':0}),eat(today,300.5,{Copper:.1}),eat(today,0,{Copper:.2})];
  assert.equal(sum(items,'Calories'),800.75); assert.equal(sum(items,'Iron'),5); assert.equal(sum(items,'Copper'),.3);
  assert.equal(sum(items,'Vitamin C'),0); assert.equal(sum(items,'Zinc'),null); assert.equal(sum([],'Calories'),null);
  assert.equal(foodDays(items),foodDays(items));
});

test('amounts of a day are the ones the Food tab shows',()=>{
  const log = [eat(today,333.33,{Protein:10.05,Iron:1.1}),eat(today,333.33,{Protein:20.1,Iron:2.2},'Dinner'),eat(today,333.35,{},'Dinner'),eat('2026-12-21',100)];
  const f = food(log), tab = totals(log.filter(item=>item.date===today));
  assert.equal(f.amount('Calories',today),1000.01); assert.equal(f.amount('Protein',today),30.15); assert.equal(f.amount('Iron',today),3.3);
  for (const key of ['Calories','Protein','Iron']) assert.equal(f.amount(key,today),tab[key]);
  assert.equal(f.amount('Fat',today),null); assert.equal(f.amount('Calories','2026-12-20'),null);
  assert.equal(f.itemsOn(today).length,3); assert.equal(f.itemsOn('2026-12-20').length,0);
  assert.equal(f.mealAmount('Calories','Dinner'),666.68); assert.equal(f.mealAmount('Protein','Dinner'),20.1); assert.equal(f.mealAmount('Fat','Dinner'),null);
  assert.equal(f.mealAmount('Calories','Breakfast'),null); assert.equal(f.mealAmount('Calories','Lunch','2026-12-21'),100);
  assert.deepEqual(f.mealItems('Dinner'),[log[1],log[2]]); assert.deepEqual(f.mealItems('Lunch','2026-12-21'),[log[3]]);
});

test('what is left, and by how much it is over',()=>{
  const f = food([eat(today,800.75,{Protein:160.5,Copper:.1}),eat(today,0,{Copper:.2})]);
  assert.equal(f.left('Calories'),1199.25); assert.equal(f.left('Calories'),round(goals.Calories-800.75));
  assert.equal(f.left('Protein'),-10.5); assert.equal(f.left('Copper'),.6);
  assert.equal(food([]).left('Calories'),2000); assert.equal(food([],today,{microGoals:{Iron:10}}).left('Iron'),10);
});

test('goals: the Daily Value until one was set',()=>{
  const f = food([],today,{microGoals:{Iron:10}});
  assert.equal(f.goal('Iron'),10); assert.equal(f.goal('Sodium'),2300); assert.equal(f.goal('Fat'),60); assert.equal(food([]).goal('Iron'),18);
});

test('goal met: calories, carbs and fat within 10 percent, sodium at or under, the rest at or over',()=>{
  const f = food([]), yes = (key,...list)=>list.forEach(n=>assert.equal(f.met(key,n),true,key+' '+n)), no = (key,...list)=>list.forEach(n=>assert.equal(f.met(key,n),false,key+' '+n));
  yes('Calories',1800,2000,2200); no('Calories',0,1799.99,2200.01);
  yes('Carbs',191.7,213,234.3); no('Carbs',191.69,234.31);
  yes('Fat',54,66); no('Fat',53.99,66.01);
  yes('Protein',150,400); no('Protein',0,149.99);
  yes('Sodium',0,2300); no('Sodium',2300.01);
  yes('Iron',18,90); no('Iron',17.99,0);
  for (const key of ['Calories','Protein','Carbs','Fat','Sodium','Iron']) no(key,null);
  // Exactly 10 percent away counts for every whole goal, whatever binary makes of it.
  for (let goal=1;goal<=5000;goal++) { const g = food([],today,{Carbs:goal}); assert.ok(g.met('Carbs',round(goal*1.1)) && g.met('Carbs',round(goal*.9)),'goal '+goal); }
});

test('an average is over the days with an amount, and a zero that was entered is one',()=>{
  const f = food([eat(today,2000,{Protein:100}),eat('2026-12-20',1000,{Protein:0}),eat('2026-12-18',600),eat('2026-12-15',9000)]);
  assert.deepEqual(f.average('Calories',range(today,7)),{value:1200,days:3});
  assert.deepEqual(f.average('Protein',range(today,7)),{value:50,days:2});
  assert.deepEqual(f.average('Fat',range(today,7)),{value:null,days:0});
});

test('streaks: today adds, and never breaks one',()=>{
  const past = ['2026-12-19','2026-12-20','2026-12-21'].map(day=>eat(day,2000)), before = eat('2026-12-17',2000);
  assert.equal(food([...past,before]).streak('Calories'),3);
  assert.equal(food([...past,before,eat(today,500)]).streak('Calories'),3);
  assert.equal(food([...past,before,eat(today,1900)]).streak('Calories'),3);
  assert.equal(food([...past,before,eat(today,500)]).logStreak(),4);
  assert.equal(food([...past,before]).logStreak(),3);
  assert.equal(food([eat(today,2000)]).streak('Calories'),0); assert.equal(food([eat(today,2000,{Protein:150})]).streak('Protein'),1); assert.equal(food([]).streak('Calories'),0); assert.equal(food([]).logStreak(),0);
  assert.equal(food([eat('2026-12-20',2000)]).streak('Calories'),0);
  // Food without any sodium entered is not a day under the sodium goal.
  assert.equal(food([eat('2026-12-21',500,{Sodium:100}),eat('2026-12-20',500),eat('2026-12-19',500,{Sodium:100})]).streak('Sodium'),1);
});

test('streaks run over new year, a leap day and a clock change',()=>{
  const run = (from,n)=>Array.from({length:n},(_,i)=>eat(shift(from,i),2000));
  assert.equal(food(run('2026-12-28',8),'2027-01-05').streak('Calories'),8);
  assert.equal(food(run('2028-02-27',5),'2028-03-03').streak('Calories'),5);
  for (const zone of ['Asia/Jerusalem','America/New_York']) inZone(zone,()=>{
    assert.equal(food(run('2026-03-01',40),'2026-04-09').logStreak(),40,zone);
    assert.equal(food(run('2026-10-10',40),'2026-11-18').logStreak(),40,zone);
  });
});

test('the foods with the most of something, one line for each food',()=>{
  const f = food([eat(today,100,{Protein:10.1},'Lunch','Rice'),eat('2026-12-20',100,{Protein:5.2},'Lunch',' rice '),eat('2026-12-16',100,{Protein:20},'Dinner','Beef'),
    eat('2026-12-15',100,{Protein:500},'Dinner','Too old'),eat(today,100,{},'Lunch','Unknown'),eat(today,100,{Protein:0},'Lunch','Zero')]);
  assert.deepEqual(f.top('Protein',7),[{name:'Beef',value:20},{name:'Rice',value:15.3}]);
  assert.deepEqual(f.top('Fat',7),[]);
});

test('the foods logged most often for a meal',()=>{
  const f = food([eat(today,1,{},'Lunch','Egg'),eat('2026-12-01',1,{},'Lunch','Rice'),eat('2026-11-23',1,{},'Lunch','rice'),eat('2026-11-22',1,{},'Lunch','Egg'),eat('2026-11-22',1,{},'Lunch','Egg'),
    eat(today,1,{},'Lunch','Quick add'),eat(today,1,{},'Dinner','Soup')]);
  assert.deepEqual(f.often('Lunch',30),[{name:'Rice',value:2},{name:'Egg',value:1}]);
});

test('the last meal before today',()=>{
  const a = eat('2026-12-19',300), b = eat('2026-12-19',200), f = food([a,eat('2026-12-10',1),eat(today,5),eat('2026-12-21',5,{},'Dinner'),b,eat('2026-12-30',9)]);
  assert.deepEqual(f.lastMeal('Lunch'),{day:'2026-12-19',items:[a,b]}); assert.equal(f.lastMeal('Snacks'),null);
});

test('the most in a day: the latest of equal days, never a day to come, and a real 0 is known',()=>{
  const f = food([eat('2026-12-21',900,{Fat:0}),eat('2026-12-10',400),eat('2026-12-10',500),eat('2026-12-23',5000)]);
  assert.deepEqual(f.most('Calories'),{day:'2026-12-21',value:900}); assert.deepEqual(f.most('Fat'),{day:'2026-12-21',value:0}); assert.equal(f.most('Iron'),null);
});

test('weekly averages: seven days each, the last one ends yesterday',()=>{
  const f = food([eat(today,1000),eat('2026-12-16',2000),eat('2026-12-15',700),eat('2026-12-09',500),eat('2026-12-01',50)]);
  assert.deepEqual(f.weekly('Calories',4),[null,50,500,1350]);
});

test('the same amount every day has exactly that average',()=>{
  for (const [key,n] of [['Vitamin B6',1.7],['Copper',.9],['Manganese',2.3]]) assert.deepEqual(food(Array.from({length:30},(_,i)=>eat(shift(today,-i),1,{[key]:n}))).weekly(key,4),[n,n,n,n],key);
});

test('averages by weekday, from the first day of the week the app uses',()=>{
  // 15 December is a Tuesday too, 20 December a Sunday, 27 October is 56 days back and still in, 26 October is too old. Today is not over and stays out.
  const log = [eat(today,1000),eat('2026-12-15',2000),eat('2026-11-03',3000),eat('2026-10-27',4000),eat('2026-10-26',99999),eat('2026-12-20',700)];
  const monday = food(log).weekdays('Calories',56), sunday = food(log,today,{weekStart:'Sunday'}).weekdays('Calories',56), thursday = food(log,today,{weekStart:'Thursday'}).weekdays('Calories',56);
  assert.deepEqual(monday.map(d=>d.day),['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27']);
  assert.deepEqual(monday.map(d=>d.value),[null,3000,null,null,null,null,700]);
  assert.equal(sunday[0].day,'2026-12-20'); assert.deepEqual(sunday.map(d=>d.value),[700,null,3000,null,null,null,null]);
  assert.equal(thursday[0].day,'2026-12-17'); assert.deepEqual(thursday.map(d=>d.value),[null,null,null,700,null,3000,null]);
});

test('macro split in calories: 4, 4 and 9 in a gram, and not known while one is missing',()=>{
  // 100 g, 200 g and 50 g are 400, 800 and 450 of 1650 kcal.
  const parts = food([eat(today,1,{Protein:60,Carbs:200}),eat(today,1,{Protein:40,Fat:50})]).split(1);
  assert.deepEqual(parts.map(p=>p.key),['Protein','Carbs','Fat']);
  near(parts[0].value,400/16.5); near(parts[1].value,800/16.5); near(parts[2].value,450/16.5);
  assert.equal(food([eat(today,1,{Protein:60,Carbs:200})]).split(1),null);
  assert.equal(food([eat(today,1,{Protein:0,Carbs:0,Fat:0})]).split(1),null);
  assert.equal(food([eat('2026-12-21',1,{Protein:1,Carbs:1,Fat:1})]).split(1),null); assert.equal(food([]).split(7),null);
});

test('calories by meal',()=>{
  const parts = food([eat(today,300),eat('2026-12-16',100,{},'Dinner'),eat('2026-12-15',900,{},'Snacks')]).mealSplit(7);
  assert.deepEqual(parts,[{key:'Breakfast',value:0,share:0},{key:'Lunch',value:300,share:75},{key:'Dinner',value:100,share:25},{key:'Snacks',value:0,share:0}]);
  assert.equal(food([]).mealSplit(7),null);
});

test('the lowest vitamins and minerals: only those with an amount, and never sodium',()=>{
  const low = food([eat('2026-12-21',1,{Iron:9,Zinc:2.2,Sodium:1,Calcium:0}),eat('2026-12-20',1,{Iron:0})],today,{microGoals:{Zinc:22}}).lowest(7);
  assert.deepEqual(low.map(m=>[m.key,m.value,m.goal]),[['Calcium',0,1300],['Zinc',2.2,22],['Iron',4.5,18]]);
  near(low[1].share,10); near(low[2].share,25); assert.deepEqual(food([eat(today,500)]).lowest(7),[]);
});

test('an empty food log knows nothing and says no false number',()=>{
  const f = food([]);
  assert.equal(f.amount('Calories',today),null); assert.deepEqual(f.top('Calories',7),[]); assert.equal(f.lastMeal('Lunch'),null); assert.equal(f.most('Calories'),null);
  assert.deepEqual(f.weekly('Calories',3),[null,null,null]); assert.ok(f.weekdays('Calories',56).every(d=>d.value===null)); assert.deepEqual(f.often('Lunch',30),[]);
});

// ---------- training ----------
const LIB = {
  BENCH:{name:'Bench',p:['chest'],s:['shoulders','triceps'],k:['triceps'],pt:'Horizontal Push',rt:'wr'},
  FLY:{name:'Fly',p:['chest'],s:[],pt:'Isolation',rt:'wr'},
  PULL:{name:'Pull-up',p:['lats'],s:['biceps'],pt:'Vertical Pull',rt:'r'},
  PLANK:{name:'Plank',p:['abs'],s:[],pt:'Isolation',rt:'d'},
  RUN:{name:'Run',p:['quads'],s:['calves'],pt:'Locomotion',rt:'c'},
  STRETCH:{name:'Stretch',p:['hamstrings'],s:[],pt:'Stretch / Mobility',rt:'d'}
};
const exerciseOf = id=>LIB[id]?{id,...LIB[id]}:{id,name:'Deleted exercise',p:[],s:[],pt:'Isolation',rt:'wr',gone:true};
const set = (w,r,t='N')=>({t,w,r}), warm = (w,r)=>set(w,r,'W');
let at = 0;
const done = (date,ex,{dur=3600,...more}={})=>({id:'w'+at,date,at:at++,name:'Workout',day:null,plan:null,dur,ex:ex.map(([x,...sets])=>({x,sets})),...more});
const gym = (log,{day=today,weekStart='Monday',...state}={})=>makeTraining({plans:[],cur:null,log,notes:{},goals:{},run:null,...state},exerciseOf,day,weekStart);
const all = ['workouts','time','sets','reps','volume','cardio','distance','burned'];
const each = work=>Object.fromEntries(all.map(measure=>[measure,work(measure)]));

test('estimated one-rep max',()=>{
  assert.equal(oneRepMax({w:100,r:1}),100); near(oneRepMax({w:100,r:6}),120); near(oneRepMax({w:60,r:10}),80);
  for (const none of [{r:10},{w:50},{w:0,r:5},{w:50,r:0},{s:60}]) assert.equal(oneRepMax(none),0);
});

test('one workout added up: warm-ups never count, seconds become minutes, every kind of exercise',()=>{
  const w = done(today,[['BENCH',warm(40,10),set(80,8),set(82.5,6,'D'),set(82.5,4,'F')],['PULL',set(undefined,12),set(undefined,10)],['PLANK',{t:'N',s:60}],
    ['RUN',{t:'W',m:5,km:1,kc:50},{t:'N',m:22,km:3.4,kc:240}]],{dur:4530});
  // 80 x 8 + 82.5 x 6 + 82.5 x 4 = 1465 kg, 8 + 6 + 4 + 12 + 10 = 40 reps, 3 + 2 + 1 + 1 = 7 sets, 4530 s = 75.5 min.
  const want = {workouts:1,time:75.5,sets:7,reps:40,volume:1465,cardio:22,distance:3.4,burned:240}, t = gym([w]);
  assert.deepEqual(t.summary(t.last()),want);
  assert.deepEqual(each(m=>t.thisWeek(m)),want); assert.deepEqual(each(m=>t.thisMonth(m)),want); assert.deepEqual(each(m=>t.ever(m)),want); assert.deepEqual(each(m=>t.total(m,today)),want);
});

test('the sets of a deleted exercise still count, its cardio too',()=>{
  const t = gym([done(today,[['OLD',set(50,10)],['OLDRUN',{t:'N',m:30,km:5,kc:300}]])]);
  assert.deepEqual(each(m=>t.thisWeek(m)),{workouts:1,time:60,sets:2,reps:10,volume:500,cardio:30,distance:5,burned:300});
  assert.deepEqual(t.weekShares(),{}); assert.deepEqual(t.due(),[]);
  assert.deepEqual(t.strongest(90).map(l=>l.name),['Deleted exercise']); assert.equal(t.lift('OLD').record.w,50);
});

test('this week from Monday or Sunday, this month from the first',()=>{
  const log = ['2026-11-30','2026-12-01','2026-12-13','2026-12-14','2026-12-20','2026-12-21',today,'2026-12-23'].map(day=>done(day,[['BENCH',set(100,1)]]));
  const monday = gym(log), sunday = gym(log,{weekStart:'Sunday'});
  assert.equal(monday.week,'2026-12-21'); assert.equal(sunday.week,'2026-12-20');
  assert.equal(monday.thisWeek('workouts'),2); assert.equal(sunday.thisWeek('workouts'),3);
  assert.equal(monday.thisMonth('workouts'),6); assert.equal(monday.ever('volume'),700);
  assert.equal(gym(log,{day:'2026-12-20',weekStart:'Sunday'}).thisWeek('workouts'),1); assert.equal(gym(log,{day:'2026-12-20'}).thisWeek('workouts'),2);
  assert.deepEqual(monday.perWeek('workouts',4),[{day:'2026-11-30',value:2},{day:'2026-12-07',value:1},{day:'2026-12-14',value:2},{day:'2026-12-21',value:2}]);
  assert.deepEqual(sunday.perWeek('workouts',3),[{day:'2026-12-06',value:0},{day:'2026-12-13',value:2},{day:'2026-12-20',value:3}]);
  assert.deepEqual(monday.days('volume',3),[{day:'2026-12-20',value:100},{day:'2026-12-21',value:100},{day:today,value:100}]);
  assert.equal(monday.workoutsOn('2026-12-21').length,1); assert.equal(monday.workoutsOn('2026-12-19').length,0);
});

test('a week and a year over new year, and the months of this year',()=>{
  const log = ['2025-12-31','2026-01-31','2026-02-28','2026-12-28','2026-12-31','2027-01-01','2027-01-02'].map(day=>done(day,[['BENCH',set(10,10)]]));
  const t = gym(log,{day:'2027-01-02'}); // a Saturday, in the week of Monday 28 December
  assert.equal(t.week,'2026-12-28'); assert.equal(t.thisWeek('workouts'),4); assert.equal(t.thisMonth('workouts'),2);
  assert.deepEqual(t.months('workouts').map(m=>m.value),[2,0,0,0,0,0,0,0,0,0,0,0]); assert.deepEqual(t.months('workouts').map(m=>m.later),[false,...Array(11).fill(true)]);
  const old = gym(log,{day:'2026-12-31'}).months('workouts');
  assert.deepEqual(old.map(m=>m.value),[1,1,0,0,0,0,0,0,0,0,0,2]); assert.ok(old.every(m=>!m.later)); assert.equal(old[1].day,'2026-02-01');
  assert.equal(gym([done('2028-02-29',[['BENCH',set(10,10)]])],{day:'2028-03-01'}).months('workouts')[1].value,1);
});

test('the usual week: full weeks since the first workout, without this one',()=>{
  const log = ['2026-12-02','2026-12-04','2026-12-15',today].map(day=>done(day,[['BENCH',set(100,5),set(100,5)]]));
  // The weeks of 30 November, 7 and 14 December had 2, 0 and 1.
  assert.deepEqual(gym(log).average('workouts'),{value:1,weeks:3}); assert.deepEqual(gym(log).average('volume'),{value:1000,weeks:3});
  assert.deepEqual(gym(log).muscle('chest').average(),{value:2,weeks:3});
  assert.deepEqual(gym([log[3]]).average('workouts'),{value:null,weeks:0});
  assert.deepEqual(gym([done('2026-01-01',[['BENCH',set(1,1)]]),done('2026-12-15',[['BENCH',set(1,1)]])]).average('workouts'),{value:1/8,weeks:8});
});

test('against last week, up to the same weekday',()=>{
  const log = ['2026-12-14','2026-12-15','2026-12-16','2026-12-21'].map(day=>done(day,[['BENCH',set(100,1)]]));
  assert.deepEqual(gym(log).versus('workouts'),{now:1,then:2});
  assert.deepEqual(gym(log,{weekStart:'Sunday'}).versus('workouts'),{now:1,then:2}); // Sunday 13 to Tuesday 15 December
  assert.deepEqual(gym(log,{day:'2026-12-21'}).versus('workouts'),{now:1,then:1});
});

test('the best week, the latest of equal ones',()=>{
  const log = ['2026-11-30','2026-12-06','2026-12-14','2026-12-20','2026-12-21'].map(day=>done(day,[['BENCH',set(100,1)]]));
  assert.deepEqual(gym(log).bestWeek('workouts'),{day:'2026-12-14',value:2});
  // From Sunday, 6 and 14 December stand alone and the 20th and 21st are together.
  assert.deepEqual(gym(log,{weekStart:'Sunday'}).bestWeek('workouts'),{day:'2026-12-20',value:2});
  assert.equal(gym(log).bestWeek('cardio'),null);
  // 0.3 and 0.1 + 0.2 are the same week total.
  const run = (day,km)=>done(day,[['RUN',{t:'N',km}]]);
  assert.deepEqual(gym([run('2026-12-07',.1),run('2026-12-08',.2),run('2026-12-15',.3)]).bestWeek('distance'),{day:'2026-12-14',value:.3});
});

test('weeks in a row: this week adds, and never breaks it',()=>{
  const w = day=>done(day,[['BENCH',set(1,1)]]), past = [w('2026-11-23'),w('2026-12-07'),w('2026-12-20')];
  assert.equal(gym(past).weekStreak(),2); assert.equal(gym([...past,w('2026-12-21')]).weekStreak(),3); assert.equal(gym([]).weekStreak(),0); assert.equal(gym([w('2026-12-13')]).weekStreak(),0);
  inZone('Asia/Jerusalem',()=>assert.equal(gym(Array.from({length:10},(_,i)=>w(shift('2026-03-02',7*i))),{day:'2026-05-04'}).weekStreak(),10));
});

test('the last workout: by day, then by time, and none that is still to come',()=>{
  const a = done('2026-12-19',[['BENCH',set(1,1)]],{at:900}), b = done('2026-12-19',[['BENCH',set(2,1)]],{at:100}), t = gym([a,b,done('2026-12-25',[['BENCH',set(9,1)]])]);
  assert.equal(t.last(),a); assert.equal(t.since(),3); assert.equal(gym([]).since(),null); assert.equal(gym([]).last(),null); assert.equal(gym([done(today,[['BENCH',set(1,1)]])]).since(),0);
});

test('muscle shares are those of the BodyMap',()=>{
  // Bench 2 sets: chest 2, triceps 1.2 as a hard-working helper, shoulders 0.7. Pull-up 1 set: lats 1, biceps 0.35. Together 5.25.
  const log = [done(today,[['BENCH',warm(20,10),set(80,8),set(80,8)],['RUN',{t:'N',m:20}],['STRETCH',{t:'N',s:60}]]),done('2026-12-16',[['PULL',set(undefined,8)]]),done('2026-12-15',[['PLANK',{t:'N',s:60}]])];
  const parts = gym(log).shares(7);
  assert.deepEqual(Object.keys(parts).sort(),['biceps','chest','lats','shoulders','triceps']);
  near(parts.chest,2/5.25*100); near(parts.triceps,1.2/5.25*100); near(parts.shoulders,.7/5.25*100); near(parts.lats,1/5.25*100); near(parts.biceps,.35/5.25*100);
  const week = gym(log).weekShares();
  near(week.chest,2/3.9*100); assert.equal(week.lats,undefined); assert.deepEqual(gym([]).shares(30),{});
});

test('one muscle: main work only, without warm-ups, cardio and stretches',()=>{
  const log = [done('2026-11-23',[['FLY',set(10,10)]]),done('2026-12-16',[['FLY',set(10,10),set(10,10)],['BENCH',set(50,10)]]),done('2026-12-21',[['BENCH',warm(20,10),set(80,5),set(80,5)],['STRETCH',{t:'N',s:30}],['RUN',{t:'N',m:9}]])], t = gym(log), chest = t.muscle('chest');
  assert.equal(chest.sets(),2); assert.equal(chest.volume(),800); assert.equal(chest.since(),1);
  assert.deepEqual(chest.weeks(3).map(w=>w.value),[0,3,2]);
  // 23 November is 30 days back with today counted.
  assert.deepEqual(chest.top(30),[{name:'Fly',value:3},{name:'Bench',value:3}]); assert.deepEqual(chest.top(29),[{name:'Bench',value:3},{name:'Fly',value:2}]);
  for (const muscle of ['triceps','quads','hamstrings']) { assert.equal(t.muscle(muscle).sets(),0); assert.equal(t.muscle(muscle).since(),null); }
  assert.equal(gym([done(today,[['BENCH',warm(20,10)]])]).muscle('chest').since(),null);
});

test('muscles to train next, the longest ago first',()=>{
  assert.deepEqual(gym([done('2026-12-12',[['PULL',set(undefined,5)]]),done('2026-12-10',[['BENCH',set(50,5)]]),done('2026-12-20',[['BENCH',set(50,5)],['RUN',{t:'N',m:5}]])]).due(),[{name:'Lats',days:10},{name:'Chest',days:2}]);
});

test('one lift: record, best of three months, progress, volume and reps',()=>{
  const log = [done('2026-01-10',[['BENCH',set(120,1)]]),done('2026-09-23',[['BENCH',warm(200,1),set(90,10)]]),done('2026-11-22',[['BENCH',set(100,3),set(100,4)]]),done('2026-11-23',[['BENCH',set(80,10)]]),done('2026-12-20',[['BENCH',set(100,4),set(60,10)]])];
  const lift = gym(log,{goals:{BENCH:130}}).lift('BENCH');
  assert.deepEqual(lift.record,{w:120,r:1,date:'2026-01-10'});
  // 23 September is 90 days back: 90 x (1 + 10 / 30) = 120. A day later it no longer counts, and 100 x (1 + 4 / 30) is the best.
  near(lift.max,120); near(gym(log,{day:'2026-12-23'}).lift('BENCH').max,100*34/30);
  assert.equal(lift.goal,130); assert.equal(lift.since,2); assert.equal(lift.reps(30),24); assert.equal(lift.reps(31),31);
  assert.deepEqual(lift.progress(12).map(p=>p.day),['2026-01-10','2026-09-23','2026-11-22','2026-11-23','2026-12-20']);
  near(lift.progress(12).at(-1).value,100*34/30); near(lift.progress(2)[0].value,80*40/30);
  assert.deepEqual(lift.volume(2),[{day:'2026-11-23',value:800},{day:'2026-12-20',value:1000}]);
  const none = gym([]).lift('BENCH'); assert.deepEqual([none.sessions,none.record,none.max,none.goal,none.since,none.reps(30),none.progress(12),none.volume(8)],[[],null,null,null,null,0,[],[]]);
});

test('the heaviest set: more reps win at the same weight, and the first day it was done',()=>{
  assert.deepEqual(gym([done('2026-12-01',[['BENCH',set(100,3)]]),done('2026-12-05',[['BENCH',set(100,5),set(90,12)]]),done('2026-12-09',[['BENCH',set(100,5)]])]).lift('BENCH').record,{w:100,r:5,date:'2026-12-05'});
});

test('a lift done twice in a day is one point of progress and two sessions of volume',()=>{
  const t = gym([done('2026-12-20',[['BENCH',set(100,1)],['FLY',set(10,10)],['BENCH',set(50,10)]]),done('2026-12-20',[['BENCH',set(80,1)]])]), lift = t.lift('BENCH');
  assert.deepEqual(lift.progress(12),[{day:'2026-12-20',value:100}]); assert.deepEqual(lift.volume(8),[{day:'2026-12-20',value:600},{day:'2026-12-20',value:80}]);
  assert.equal(lift.sessions.length,2); assert.deepEqual(lift.sessions[0].sets,[set(100,1),set(50,10)]);
  assert.equal(t.ever('sets'),4);
});

test('a lift without weight has no one-rep max and no volume',()=>{
  const lift = gym([done(today,[['PULL',set(undefined,10),set(0,8)]])]).lift('PULL');
  assert.equal(lift.max,null); assert.equal(lift.record,null); assert.deepEqual(lift.progress(12),[]); assert.deepEqual(lift.volume(8),[]); assert.equal(lift.reps(30),18); assert.equal(lift.since,0);
});

test('new records: a best that was beaten, never the first time',()=>{
  const log = [done('2026-11-22',[['BENCH',set(90,1)]]),done('2026-11-23',[['BENCH',set(100,1)],['FLY',set(20,1),set(30,1)],['FLY',set(40,1)]]),done('2026-12-10',[['BENCH',set(105,1)],['FLY',set(40,1)]]),done('2026-12-15',[['BENCH',set(104,1)]])];
  assert.deepEqual(gym(log).records(30),[{name:'Bench',value:105,day:'2026-12-10'}]); assert.deepEqual(gym(log.slice(0,2)).records(30),[{name:'Bench',value:100,day:'2026-11-23'}]);
  assert.deepEqual(gym(log.slice(0,2)).records(29),[]); assert.deepEqual(gym([]).records(30),[]);
  // The Workout tab wants more than 0.01 kg too.
  assert.deepEqual(gym([done('2026-12-10',[['BENCH',set(100,1)]]),done('2026-12-11',[['BENCH',set(100.01,1)]])]).records(30),[]);
});

test('a record beats the best of the 90 days before it, as in the Workout tab',()=>{
  const bench = (date,w)=>done(date,[['BENCH',set(w,1)]]);
  assert.deepEqual(gym([bench('2026-09-10',120),bench('2026-12-01',100),bench(today,105)]).records(30),[{name:'Bench',value:105,day:today}]);
  assert.deepEqual(gym([bench('2026-09-22',100),bench(today,105)]).records(30),[]); assert.equal(gym([bench('2026-09-23',100),bench(today,105)]).records(30).length,1);
});

test('the strongest lifts, over the same days as the best of a lift',()=>{
  const t = gym([done('2026-09-22',[['BENCH',set(200,1)]]),done('2026-09-23',[['BENCH',set(100,1)]]),done('2026-12-01',[['FLY',set(120,1),warm(300,1)],['PULL',set(undefined,9)]])]);
  assert.deepEqual(t.strongest(90),[{name:'Fly',value:120},{name:'Bench',value:100}]); assert.equal(t.lift('BENCH').max,100);
});

// ---------- plans ----------
const d = (id,day,more={})=>({id,name:id,day,ex:[],...more});
const week = {id:'p',name:'Week',type:'week',days:[d('mon',1),d('tue',2),d('wed',3,{rest:true}),d('fri',5),d('any',null)]};
const numbered = {id:'p',name:'Numbers',type:'num',days:[d('a',null),d('off',null,{rest:true}),d('b',null),d('c',null)]};
const did = (date,day,plan='p')=>done(date,[['BENCH',set(50,5)]],{day,plan});

test('a weekly plan goes by weekday',()=>{
  const on = (day,log=[])=>gym(log,{day,plans:[week],cur:'p'});
  assert.equal(on(today).planToday().id,'tue'); assert.deepEqual(on(today).nextPlanned(),{day:week.days[1],in:0});
  assert.equal(on(today,[did(today,'tue')]).doneToday(week.days[1]),true); assert.deepEqual(on(today,[did(today,'tue')]).nextPlanned(),{day:week.days[3],in:3});
  assert.equal(on('2026-12-23').planToday().rest,true); assert.deepEqual(on('2026-12-23').nextPlanned(),{day:week.days[3],in:2});
  assert.equal(on('2026-12-24').planToday(),null); assert.deepEqual(on('2026-12-26').nextPlanned(),{day:week.days[0],in:2});
  // The only day of a plan comes again in a week.
  const one = {...week,days:[d('tue',2)]}; assert.deepEqual(gym([did(today,'tue')],{plans:[one],cur:'p'}).nextPlanned(),{day:one.days[0],in:7});
  assert.deepEqual(on(today,[did('2026-12-15','tue'),did('2026-12-08','tue')]).planDays().map(x=>[x.id,x.tag,x.last]),[['mon',null,null],['tue',null,7],['wed',null,null],['fri',null,null],['any','Any day',null]]);
});

test('two workouts on one weekday: the one that is not done yet',()=>{
  const plan = {...week,days:[d('rest',2,{rest:true}),d('am',2),d('pm',2)]}, on = log=>gym(log,{plans:[plan],cur:'p'});
  assert.equal(on([]).planToday().id,'am'); assert.equal(on([did(today,'am')]).planToday().id,'pm'); assert.equal(on([did(today,'am')]).nextPlanned().in,0);
  const both = on([did(today,'am'),did(today,'pm')]); assert.equal(both.doneToday(both.planToday()),true); assert.equal(both.doneAs(both.planToday()),both.log[0]); assert.equal(both.doneAs(plan.days[0]),undefined); assert.deepEqual(both.nextPlanned(),{day:plan.days[1],in:7});
});

test('a numbered plan continues after the day done last, over its rest days',()=>{
  const on = log=>gym(log,{plans:[numbered],cur:'p'});
  assert.equal(on([]).planToday().id,'a'); assert.deepEqual(on([]).nextPlanned(),{day:numbered.days[0],in:0});
  assert.equal(on([did('2026-12-20','a')]).planToday().id,'b'); assert.equal(on([did('2026-12-20','c')]).planToday().id,'a');
  // A workout of another plan does not move it.
  assert.equal(on([did('2026-12-19','b'),did('2026-12-20','x','q')]).planToday().id,'c');
  const now = on([did(today,'a')]); assert.equal(now.planToday().id,'a'); assert.deepEqual(now.nextPlanned(),{day:numbered.days[2],in:null});
  assert.deepEqual(now.planDays().map(x=>[x.tag,x.last]),[['Day 1',0],['Day 2',null],['Day 3',null],['Day 4',null]]); assert.equal(now.planned('2026-12-23'),null);
});

test('no plan, an empty plan, or rest days only',()=>{
  for (const state of [{},{plans:[week],cur:'gone'}]) { const t = gym([],state); assert.deepEqual([t.plan,t.planToday(),t.nextPlanned(),t.planDays()],[null,null,null,[]]); }
  for (const type of ['week','num']) for (const days of [[],[d('off',null,{rest:true})]]) { const t = gym([],{plans:[{...week,type,days}],cur:'p'}); assert.deepEqual([t.planToday(),t.nextPlanned()],[null,null],type); }
});

test('notes, the newest first',()=>{
  const notes = {BENCH:[{id:'1',d:'2026-12-01',t:'old'},{id:'2',d:'2026-12-20',t:'early',at:5}],GONE:[{id:'3',d:'2026-12-20',t:'late',at:9}]}, t = gym([],{notes});
  assert.deepEqual(t.notes().map(n=>[n.name,n.text]),[['Deleted exercise','late'],['Bench','early'],['Bench','old']]); assert.deepEqual(gym([]).notes(),[]);
});

test('a running workout counts only once it is saved',()=>{
  const run = {day:'tue',plan:'p',name:'Now',start:1,i:0,ex:[{id:'e',x:'BENCH',sets:[{...set(500,5),done:true}]}]}, t = gym([did('2026-12-15','tue')],{run,plans:[week],cur:'p'});
  assert.equal(t.S.run,run); assert.equal(t.thisWeek('sets'),0); assert.equal(t.last().date,'2026-12-15'); assert.equal(t.lift('BENCH').record.w,50); assert.deepEqual(t.nextPlanned(),{day:week.days[1],in:0});
});

test('an empty workout log',()=>{
  const t = gym([]), zero = Object.fromEntries(all.map(m=>[m,0]));
  assert.deepEqual(each(m=>t.thisWeek(m)),zero); assert.deepEqual(each(m=>t.ever(m)),zero); assert.equal(t.bestWeek('volume'),null); assert.deepEqual(t.average('sets'),{value:null,weeks:0}); assert.deepEqual(t.versus('sets'),{now:0,then:0});
  assert.ok(t.months('sets').every(m=>m.value===0)); assert.deepEqual(t.strongest(90),[]); assert.deepEqual(t.due(),[]);
  const chest = t.muscle('chest'); assert.deepEqual([chest.sets(),chest.volume(),chest.since(),chest.average().value,chest.top(30)],[0,0,null,null,[]]);
});

test('the saved data is only read',()=>{
  const log = [done(today,[['BENCH',set(50,5)]]),done('2026-12-01',[['BENCH',set(50,5)],['BENCH',set(60,5)]])], before = JSON.stringify(log), t = gym(log);
  t.lift('BENCH').progress(12); t.records(30); t.summary(t.last()); assert.equal(JSON.stringify(log),before);
});

test('the weight of an assisted exercise is help, not weight lifted',()=>{
  LIB.HELP = {name:'Assisted Pull-Up',p:['lats'],s:['biceps'],pt:'Pull',rt:'wr',eq:'Machine'};
  const day = '2026-12-21', run = {start:1,i:0,ex:[{id:'e',x:'HELP',sets:[{...set(25,9),done:true}]}]}, t = gym([done(day,[['HELP',set(30,8),set(30,8)],['BENCH',set(50,10)]])],{run});
  assert.equal(each(m=>t.facts()[0][m]).volume,500); assert.equal(t.facts()[0].sets,3); assert.equal(t.facts()[0].reps,26);
  const own = t.sessions('HELP')[0].sets[0]; assert.equal(own.w,undefined); assert.equal(own.help,30); assert.equal(own.r,8);
  assert.equal(t.run.ex[0].sets[0].help,25); assert.equal(t.run.ex[0].sets[0].w,undefined); assert.equal(run.ex[0].sets[0].w,25);
  delete LIB.HELP;
});
