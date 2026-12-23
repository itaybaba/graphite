import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFood} from '../src/home/food-figures.js';
import {shift} from '../src/log.js';

// The rules for a day that is not over, and for amounts that were never entered. 22 December 2026 is a Tuesday.
const today = '2026-12-22';
let ids = 0;
const eat = (back,Calories,more={},meal='Lunch',name='Rice')=>({id:'f'+ids++,name,meal,date:shift(today,-back),Calories,...more});
const food = log=>makeFood({log,saved:[],goals:{Calories:2000,Protein:150,Carbs:215,Fat:60}},today,'Monday');

test('left: the whole goal without food today, not known when today’s food has no amount',()=>{
  assert.equal(food([]).left('Iron'),18); assert.equal(food([eat(1,500,{Iron:4})]).left('Iron'),18);
  const f = food([eat(0,700,{Protein:60})]);
  assert.equal(f.left('Calories'),1300); assert.equal(f.left('Protein'),90);
  for (const key of ['Carbs','Fat','Iron','Sodium','Vitamin K']) assert.equal(f.left(key),null,key);
  assert.equal(food([eat(0,700,{Iron:0}),eat(0,100)]).left('Iron'),18);
  assert.equal(food([eat(0,700,{'Vitamin B12':2.397})]).left('Vitamin B12'),.003);
});

test('averages use the days that are over',()=>{
  const f = food([...[1,2,3,4,5,6,7].map(n=>eat(n,2000,{Protein:150})),eat(8,9000),eat(0,40)]);
  assert.deepEqual(f.finished(3),['2026-12-19','2026-12-20','2026-12-21']);
  assert.deepEqual(f.average('Calories',f.finished(7)),{value:2000,days:7}); assert.deepEqual(f.average('Protein',f.finished(7)),{value:150,days:7});
  assert.deepEqual(f.weekly('Calories',2),[9000,2000]); assert.deepEqual(food([eat(0,40)]).weekly('Calories',1),[null]);
});

test('by weekday: eight finished weeks, so today is not in it and the same day 56 days ago is',()=>{
  const days = food([eat(0,40),eat(7,2000),eat(56,1000),eat(63,99999),eat(1,700),eat(57,99999)]).weekdays('Calories',56);
  assert.deepEqual(days.map(d=>d.value),[700,1500,null,null,null,null,null]);
});

test('today joins a streak only once nothing eaten later can change its result',()=>{
  const run = (key,past,now)=>food([...[1,2,3].map(n=>eat(n,2000,{[key]:past})),...(now==null?[]:[eat(0,key==='Calories'?now:10,{[key]:now})])]).streak(key);
  assert.equal(run('Protein',150,149.99),3); assert.equal(run('Protein',150,150),4); assert.equal(run('Iron',18,18),4); assert.equal(run('Iron',18),3);
  for (const [key,good] of [['Calories',2000],['Carbs',215],['Fat',60],['Sodium',300]]) { assert.equal(run(key,good,good),3,key); assert.equal(run(key,good,9999),3,key); }
  assert.equal(run('Sodium',3000,300),0);
  assert.equal(food([eat(1,5),eat(0,5)]).logStreak(),2); assert.equal(food([eat(1,5)]).logStreak(),1);
});

test('goal days: 30 of them, and an unfinished day is not a miss',()=>{
  const said = list=>list.map(d=>d.met===null?'-':d.met?'y':'n').join('');
  const open = food([eat(0,40,{Sodium:5000}),eat(1,2000,{Sodium:0}),eat(2,900,{Sodium:3000}),eat(4,2000),eat(30,2000)]);
  assert.equal(said(open.hits('Calories',30)),'y'+'-'.repeat(25)+'y-ny'); assert.equal(open.hits('Calories',30).at(-1).day,'2026-12-21');
  assert.equal(said(open.hits('Sodium',3)),'-ny');
  const reached = food([eat(0,40,{Iron:20}),eat(1,40,{Iron:1}),eat(30,40,{Iron:20})]).hits('Iron',30);
  assert.equal(said(reached),'-'.repeat(28)+'ny'); assert.equal(reached.at(-1).day,today);
});

test('a usual meal is the average of finished days on which it was logged',()=>{
  const f = food([eat(0,5),eat(1,400),eat(1,200),eat(2,0),eat(3,900,{},'Dinner'),eat(30,300),eat(31,9999)]);
  assert.deepEqual(f.usual('Lunch',30),{value:300,days:3}); assert.deepEqual(f.usual('Snacks',30),{value:null,days:0});
});

test('the lowest vitamins and minerals leave today out',()=>{
  const low = food([eat(0,1,{Iron:0,Zinc:0}),eat(1,1,{Iron:9,Sodium:1}),eat(7,1,{Iron:18}),eat(8,1,{Copper:0})]).lowest(7);
  assert.deepEqual(low.map(m=>[m.key,m.value,m.share]),[['Iron',13.5,75]]);
});
