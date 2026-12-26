import {test} from 'node:test';
import assert from 'node:assert/strict';
import {vitamins, minerals, micros, matches, convertDV, enteredCount, formatMicro, isGrouped, readNumber} from '../src/nutrients.js';
import {portionOf, totals, nutrients, weekOf, calculate, isCalculation, mergeEntry} from '../src/log.js';

test('all 13 vitamin and 14 mineral field names are unique and included in the food model',()=>{
  assert.deepEqual(vitamins.map(n=>n.key), 'A B1 B2 B3 B5 B6 B7 B9 B12 C D E K'.split(' ').map(code=>'Vitamin '+code));
  assert.deepEqual(minerals.map(n=>n.key), 'Calcium Chloride Chromium Copper Iodine Iron Magnesium Manganese Molybdenum Phosphorus Potassium Selenium Sodium Zinc'.split(' '));
  assert.equal(new Set(nutrients).size,31);
  for (const n of micros) assert.ok(nutrients.includes(n.key));
});

test('every nutrient is searchable by its label and the B vitamins support alternate names',()=>{
  const find = query => micros.filter(n=>matches(n,query)).map(n=>n.key);
  for(const n of micros) {
    assert.ok(find(n.key).includes(n.key));
    if(n.name) assert.ok(find(n.name).includes(n.key));
  }
  for(const [term,code] of Object.entries({
    'B-1':'B1', 'vit. b 12':'B12', 'VIT C':'C', 'Thiamine':'B1',
    'b9':'B9', 'FOLATE':'B9', 'biotin':'B7', 'niacin':'B3', 'ascorbic acid':'C'
  })) assert.deepEqual(find(term),['Vitamin '+code]);
  assert.equal(find('Vitamin B').length,8);
  assert.equal(find('mineral').length,14);
  assert.equal(find('vitamins').length,13);
});

test('percent conversion uses the unit of the matching US label entry',()=>{
  for (const n of micros) {
    assert.equal(convertDV(0,n),0);
    assert.equal(convertDV(100,n),n.dv);
    assert.ok(n.dv>0);
  }
  for(const [key,percent,value,unit] of [
    ['Vitamin B9',25,100,'µg DFE'],['Vitamin B3',50,8,'mg NE'],['Vitamin A',10,90,'µg RAE'],
    ['Vitamin D',20,4,'µg'],['Vitamin B12',5,.12,'µg'],['Sodium',12,276,'mg'],
    ['Calcium',15,195,'mg'],['Zinc',10,1.1,'mg'],['Iron',150,27,'mg']
  ]) {
    const n = micros.find(n=>n.key===key);
    assert.equal(n.unit,unit);
    assert.equal(convertDV(percent,n),value);
  }
});

test('portions and totals include every field, scale from the original and never mutate it',()=>{
  const base = Object.freeze(Object.fromEntries(nutrients.map((name,i)=>[name,i+1])));
  const half = portionOf(base,.5);
  const twice = portionOf(half,2);
  const sum = totals([half,twice]);
  for (const key of nutrients) {
    assert.equal(half[key],base[key]/2);
    assert.equal(twice[key],base[key]*2);
    assert.equal(sum[key],base[key]*2.5);
  }
});

test('zero is recorded, blank stays missing, and very small amounts do not disappear',()=>{
  const food = {Calories:0, 'Vitamin B12':.00004, 'Vitamin B1':.005, Iron:0};
  const half = portionOf(food,.5);
  assert.equal(enteredCount(half),3);
  assert.equal(half.Iron,0);
  assert.equal(Object.hasOwn(half,'Vitamin D'),false);
  assert.equal(half['Vitamin B12'],.00002);
  assert.equal(half['Vitamin B1'],.0025);
  assert.equal(formatMicro(half['Vitamin B12']),'0.00002');
  assert.equal(formatMicro(.000000001),'<0.000001');
  assert.equal(formatMicro(0),'0');
  assert.equal(enteredCount({Sodium:'',Iron:undefined,Zinc:null}),0);
});

test('weekly totals respect local day and week boundaries',()=>{
  const log = [
    {date:'2026-12-06',Calories:120, Iron:20},
    {date:'2026-12-07',Calories:100, Iron:1.75},
    {date:'2026-12-13',Calories:95, Iron:1.05},
    {date:'2026-12-14',Calories:140, Iron:3}
  ];
  const week=weekOf('2026-12-12',log);
  const sum=totals(week.flatMap(d=>d.items));
  assert.equal(week.length,7);
  assert.equal(sum.Calories,195);
  assert.equal(sum.Iron,2.8);
});

test('a calculation in a number field counts by its result, and an unfinished one never by a guess',()=>{
  for (const [text,value] of Object.entries({
    '10+10':20, '10 + 10 ':20, '100-30':70, '100−30−20':50, '3*12':36, '3×12,5':37.5, '2x40+10':90, '10+2×3':16, '100/3':33.33, '90÷3÷3':10,
    '0.1+0.2':0.3, '.5+,5':1, '10-20':-10, '5-5':0, '20':20
  })) assert.equal(calculate(text),value,text);
  for (const text of ['10+','+10','10++5','10+*5','1.2.3+4','10/0','0/0','abc','10+a','(1+2)*3','']) assert.ok(Number.isNaN(calculate(text)),text);
  for (const text of ['10+10','10+','3x4','1,5−1']) assert.ok(isCalculation(text),text);
  for (const text of ['10','1.5','','-5','1e3',undefined,0.0000001]) assert.ok(!isCalculation(text),String(text));
});

test('a number with a thousands comma is not read as a small one',()=>{
  for (const [text,value] of Object.entries({'1,200':1200,'12,000.5':12000.5,'1,200,000':1200000,'12,5':12.5,'0,125':.125,'1,25':1.25,'1.200':1.2,'1200':1200})) assert.equal(readNumber(text),value,text);
  assert.equal(isGrouped('1,200'),true); assert.equal(isGrouped('0,200'),false); assert.equal(isGrouped('1,20'),false);
  assert.equal(calculate('1,200+300'),1500); assert.equal(calculate('1,200'),1200); assert.equal(calculate('1,5+1'),2.5);
});

test('an entry that changed somewhere else keeps both changes, and says where they clash',()=>{
  const at = {id:'a',date:'2026-12-20',meal:'Lunch'}, was = {...portionOf({name:'Yogurt',Calories:150,Protein:5},1),...at};
  const mine = {...portionOf({name:'Yogurt',Calories:150,Protein:15},1),...at}, theirs = {...portionOf({name:'Yogurt',Calories:350,Protein:5,Zinc:1},2),...at,meal:'Dinner'};
  const {entry,clash} = mergeEntry(was,mine,theirs);
  assert.deepEqual(clash,[]); assert.deepEqual([entry.Calories,entry.Protein,entry.Zinc,entry.meal,entry.servings,entry.id,entry.date],[700,30,2,'Dinner',2,'a','2026-12-20']);
  assert.deepEqual(mergeEntry(was,mine,was).entry,mine);
  const both = mergeEntry(was,mine,{...portionOf({name:'Yogurt',Calories:150},1),...at});
  assert.deepEqual(both.clash,[{key:'Protein',mine:15,now:undefined}]); assert.equal(both.entry.Protein,15);
  // Entries from before servings were kept have their amounts only.
  assert.equal(mergeEntry({id:'b',name:'x',Calories:10,date:'2026-12-20',meal:'Lunch'},{...portionOf({name:'x',Calories:20},1),...at,id:'b'},{id:'b',name:'x',Calories:10,Fat:1,date:'2026-12-20',meal:'Lunch'}).entry.Fat,1);
});
