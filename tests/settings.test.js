import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {choices, currentMeal, defaultPreferences, initialGoals, makeBackup, meals,
  portionOf, preferencesFor, readBackup, readData, weekDates, weekOf, weekdays} from '../src/log.js';
import {microGoal, micros} from '../src/nutrients.js';
import {blankWorkout, validWorkout} from '../src/workout/store.js';
import {changesSince, news} from '../src/news.js';
import {version} from '../version.mjs';

test('the week start changes which entries count, including across a year boundary',()=>{
  const key='2026-01-01';
  const log=[{date:'2025-12-28',Calories:120},{date:'2026-01-04',Calories:240}];
  assert.equal(weekDates(key)[0],'2025-12-29');
  assert.equal(weekOf(key,log,'Sunday')[0].sums.Calories,120);
  assert.equal(weekOf(key,log,'Monday')[6].sums.Calories,240);
  for (const day of weekdays) {
    const dates=weekDates(key,day);
    assert.equal(dates.length,7);
    assert.ok(dates.includes(key));
    assert.equal(weekdays[new Date(dates[0]+'T12:00:00').getDay()],day);
  }
});

test('Quick Add respects a fixed meal and automatic always returns a meal',()=>{
  for (const meal of meals) assert.equal(currentMeal(meal),meal);
  assert.ok(meals.includes(currentMeal('Automatic')));
});

const saved = {name:'Test',Calories:60,Iron:0,'Vitamin C':1.5,id:'saved'};
const data = {
  log:[{...portionOf(saved,.5),id:'entry',meal:'Dinner',date:'2026-03-25'}],
  saved:[saved],goals:{...initialGoals,Protein:112},
  preferences:{...defaultPreferences,weekStart:'Sunday',reduceMotion:true}
};

test('backup round trip preserves values, servings and preferences',()=>{
  assert.deepEqual(readBackup(makeBackup({...data,temporary:true})),data);
});

test('a backup carries workouts, and an older one without them has none to restore',()=>{
  const workout={...blankWorkout(),auto:30};
  const {workout:restored,...food}=readBackup(makeBackup(data,workout));
  assert.deepEqual(restored,validWorkout(workout));
  assert.deepEqual(food,data);
  assert.equal('workout' in readBackup(makeBackup(data)),false);
});

test('a saved start page of Weekly opens Workout, in storage and in a backup',()=>{
  const old={...data,preferences:{...data.preferences,startPage:'Weekly'}};
  const moved={...data.preferences,startPage:'Workout'};
  assert.deepEqual(readBackup(makeBackup(old)).preferences,moved);
  globalThis.localStorage={getItem:()=>JSON.stringify(old)};
  try { assert.deepEqual(readData(),{...data,preferences:moved}); }
  finally { delete globalThis.localStorage; }
});

test('a saved start page of Saved falls back to the default and keeps everything else, in storage and in a backup',()=>{
  const old={...data,preferences:{...data.preferences,startPage:'Saved'}};
  assert.deepEqual(readBackup(makeBackup(old)),data);
  assert.deepEqual(preferencesFor(old.preferences),data.preferences);
  globalThis.localStorage={getItem:()=>JSON.stringify(old)};
  try { assert.deepEqual(readData(),data); }
  finally { delete globalThis.localStorage; }
});

test('micronutrient targets keep only valid changes, in storage and in a backup',()=>{
  const mine={...data,microGoals:{Iron:8,'Vitamin C':200}};
  assert.deepEqual(readBackup(makeBackup(mine)),mine);
  assert.equal(microGoal(mine.microGoals,micros.find(n=>n.key==='Iron')),8);
  for (const n of micros) assert.equal(microGoal(undefined,n),n.dv);
  globalThis.localStorage={getItem:()=>JSON.stringify({...data,microGoals:{Iron:8,Zinc:0,Copper:'x',Calcium:1300,Other:4}})};
  try { assert.deepEqual(readData(),{...data,microGoals:{Iron:8}}); }
  finally { delete globalThis.localStorage; }
});

test('malformed backups cannot be restored',()=>{
  for (const patch of [
    {format:'wrong'},{goals:{}},{log:[...data.log,...data.log]},
    {log:[{...data.log[0],date:'2026-02-31'}]},
    {log:[{...data.log[0],perServing:{Calories:'one'}}]},
    {preferences:{...data.preferences,startPage:'Unknown'}},
    {microGoals:{Iron:0}},{microGoals:{Other:4}},{microGoals:null},
    {workout:null},{workout:'none'},{workout:{...blankWorkout(),plans:'none'}}
  ]) {
    assert.throws(()=>readBackup(JSON.stringify({...JSON.parse(makeBackup(data)),...patch})));
  }
});

test('slider settings are off by default, keep valid steps, and an older backup without them gets the defaults',()=>{
  assert.equal(defaultPreferences.sliders,false);
  assert.equal(defaultPreferences.calorieStep,10);
  assert.equal(defaultPreferences.gramStep,1);
  assert.equal(defaultPreferences.wheelSound,true);
  const on={...data,preferences:{...data.preferences,sliders:true,calorieStep:25,gramStep:5,wheelSound:false}};
  assert.deepEqual(readBackup(makeBackup(on)),on);
  assert.deepEqual(preferencesFor({sliders:'yes',calorieStep:7,gramStep:'5',wheelSound:'off'}),defaultPreferences);
  assert.deepEqual(preferencesFor({sliders:true,calorieStep:50,gramStep:10}),{...defaultPreferences,sliders:true,calorieStep:50,gramStep:10});
  const {sliders,calorieStep,gramStep,wheelSound,...older}=data.preferences;
  assert.deepEqual(readBackup(JSON.stringify({...JSON.parse(makeBackup(data)),preferences:older})),data);
  for (const patch of [{sliders:1},{calorieStep:7},{calorieStep:'10'},{gramStep:2},{gramStep:null},{wheelSound:0},{wheelSound:null}]) {
    assert.throws(()=>readBackup(JSON.stringify({...JSON.parse(makeBackup(data)),preferences:{...data.preferences,...patch}})));
  }
  globalThis.localStorage={getItem:()=>JSON.stringify({...on,preferences:{...on.preferences,gramStep:3}})};
  try { assert.deepEqual(readData().preferences,{...on.preferences,gramStep:1}); }
  finally { delete globalThis.localStorage; }
});

test('the Autoplay button is hidden and the theme is Graphite unless changed, and older data gets both',()=>{
  assert.equal(defaultPreferences.autoplay,false);
  assert.equal(defaultPreferences.theme,'Graphite');
  const on={...data,preferences:{...data.preferences,autoplay:true}};
  assert.deepEqual(readBackup(makeBackup(on)),on);
  assert.deepEqual(preferencesFor({autoplay:'yes',theme:'Other'}),defaultPreferences);
  assert.equal(defaultPreferences.autoUpdate,true);
  assert.equal(preferencesFor({autoUpdate:false}).autoUpdate,false);
  const {autoplay,theme,autoUpdate,...older}=data.preferences;
  assert.deepEqual(readBackup(JSON.stringify({...JSON.parse(makeBackup(data)),preferences:older})),data);
});

test('a chosen theme is saved, goes along in a backup and is put on the page',async ()=>{
  const on={...data,preferences:{...data.preferences,theme:'Highlighter'}};
  assert.deepEqual(readBackup(makeBackup(on)),on);
  assert.equal(preferencesFor({theme:'Highlighter'}).theme,'Highlighter');
  // Every theme besides Graphite has a style sheet for the page and one for the Workout tab.
  for (const name of choices.theme.slice(1).map(n=>n.toLowerCase())) {
    for (const file of [`../src/${name}.css`,`../src/workout/${name}.css`]) assert.ok(existsSync(new URL(file,import.meta.url)),file);
  }
  const kept={}, bar={}, root={dataset:{}};
  globalThis.localStorage={getItem:k=>kept[k]??null,setItem:(k,v)=>{kept[k]=v;},removeItem:k=>{delete kept[k];}};
  globalThis.document={documentElement:root,querySelector:()=>({setAttribute:(k,v)=>{bar[k]=v;}})};
  try {
    const {showTheme}=await import('../src/theme.js');
    showTheme('Highlighter');
    assert.deepEqual([root.dataset.theme,kept['graphite.theme'],bar.content],['highlighter','highlighter','#ffffff']);
    showTheme('Graphite');
    assert.deepEqual([root.dataset.theme,kept['graphite.theme'],bar.content],['graphite','graphite','#09090b']);
    // A full or blocked storage never stops the theme from showing.
    globalThis.localStorage.setItem=()=>{throw new Error('full');};
    showTheme('Highlighter');
    assert.equal(root.dataset.theme,'highlighter');
  } finally { delete globalThis.localStorage; delete globalThis.document; }
});

test('the message after an update tells what changed since the version this device had',()=>{
  const list=[['0.4',['c','d']],['0.33',['b']],['0.32',['a']]];
  assert.deepEqual(changesSince('0.32',list),['c','d','b']);
  assert.deepEqual(changesSince('0.33',list),['c','d']);
  for (const unknown of ['','0.2']) assert.deepEqual(changesSince(unknown,list),['c','d']);
  assert.equal(news[0][0].replace(/[b-z]$/,''),version,'src/news.js has no entry for this version');
  assert.ok(news.every(([,notes])=>notes.length && notes.every(Boolean)));
});
