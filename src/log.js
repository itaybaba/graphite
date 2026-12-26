import {changedMicroGoals, isGrouped, readNumber, microKeys, microRound, microSet, validMicroGoal} from './nutrients.js';
import {validWorkout} from './workout/store.js';
import {validHome} from './home/layout.js';
import {store} from './native.js';

export const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
export const macros = ['Protein', 'Carbs', 'Fat'];
export const nutrients = ['Calories', ...macros, ...microKeys];
export const initialGoals = { Calories: 2000, Protein: 150, Carbs: 215, Fat: 60 };
export const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const choices = {
  ring: ['Remaining','Eaten'],
  weekStart: weekdays,
  meal: ['Automatic',...meals],
  units: ['Amount','US %DV'],
  startPage: ['Home','Food','Workout'],
  theme: ['Graphite','Highlighter'],
  // Slider steps, in kcal and in grams.
  calorieStep: [5,10,25,50],
  gramStep: [1,5,10]
};
export const defaultPreferences = {
  ring:'Remaining', weekStart:'Monday', meal:'Automatic', units:'Amount',
  showRecent:true, startPage:'Food', reduceMotion:false,
  sliders:false, calorieStep:10, gramStep:1, wheelSound:true, autoplay:false, theme:'Graphite', autoUpdate:true
};
// Settings added after the first backups were made. A backup without them has the defaults.
const later = new Set(['sliders','calorieStep','gramStep','wheelSound','autoplay','theme','autoUpdate']);
// Weekly was a start page until the Workout tab took its place. Saved was one until its tab was removed.
const oldPages = {Weekly:'Workout', Saved:defaultPreferences.startPage};
const renamed = prefs=>oldPages[prefs?.startPage]?{...prefs,startPage:oldPages[prefs.startPage]}:prefs;
export function preferencesFor(saved) {
  const input = renamed(saved);
  const prefs = {...defaultPreferences};
  for (const key of Object.keys(prefs)) {
    const value = input?.[key];
    if (choices[key] ? choices[key].includes(value) : typeof value==='boolean') prefs[key]=value;
  }
  return prefs;
}
export const storageKey = 'graphite.food.v1';
// One formatter, made once. toLocaleString builds a new one on every call, which is slow in long lists.
const plainNumber = new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
export const number = n => plainNumber.format(n);
// 2170.14 × 4.75 comes out a hair under its true value in binary. Drop that error before rounding.
export const round = n => Math.round(+(n*100).toPrecision(14))/100;
// What a number field holds: a number, or a calculation like 10+10 or 3×12,5. × and ÷ go before + and −.
// Anything unfinished or unclear is NaN, never a guess.
const term = text => isGrouped(text) || /^(\d+([.,]\d*)?|[.,]\d+)$/.test(text);
export const isCalculation = text => isGrouped(text) || /[\d.,\s][-+−*×x/÷]/i.test(String(text));
export function calculate(text) {
  const parts = String(text).replace(/\s+/g,'').split(/([-+−*×x/÷])/i);
  if (!parts.every((part,i)=>i%2 || term(part))) return NaN;
  const value = i=>readNumber(parts[i]);
  let sum = 0, product = value(0);
  for (let i=1; i<parts.length; i+=2) {
    const next = value(i+1), sign = parts[i];
    if (/[*×x]/i.test(sign)) product *= next;
    else if (/[/÷]/.test(sign)) product /= next;
    else { sum += product; product = sign==='+'?next:-next; }
  }
  const total = sum+product;
  return Number.isFinite(total)?round(total)+0:NaN;
}
const roundedAmount = (key,value)=>microSet.has(key)?microRound(value):round(value);
export function portionOf(food,servings) {
  const base = food.perServing || food;
  const present = nutrients.filter(k => Number.isFinite(base[k]));
  const perServing = Object.fromEntries(present.map(k => [k,base[k]]));
  const amounts = Object.fromEntries(present.map(k => [k,roundedAmount(k,base[k]*servings)]));
  return {name:food.name, ...amounts, servings, perServing};
}
// An entry that was open in an editor while it changed somewhere else. What only one side changed is kept from that side.
// was: how it was when the editor opened, mine: what the editor made of it, now: how it is saved. clash: both changed it.
const factsOf = f=>({name:f.name, meal:f.meal, date:f.date, servings:f.servings||1, ...Object.fromEntries(nutrients.map(k=>[k,(f.perServing||f)[k] ?? undefined]))});
export function mergeEntry(was,mine,now) {
  const [a,b,c] = [was,mine,now].map(factsOf), one = {}, clash = [];
  for (const key of Object.keys(a)) {
    if (b[key]!==a[key] && c[key]!==a[key] && b[key]!==c[key]) clash.push({key,mine:b[key],now:c[key]});
    one[key] = b[key]===a[key]?c[key]:b[key];
  }
  const {meal,date,servings,...food} = one;
  return {entry:{...portionOf(food,servings),id:now.id,date,meal}, clash};
}
export function recentFoods(log) {
  const seen = new Set();
  const recent = [];
  for (let i=log.length-1;i>=0 && recent.length<20;i--) {
    const food = log[i];
    if (!food.name || food.name==='Quick add') continue;
    const key = food.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(food);
  }
  return recent;
}
export const servingLabel = n => number(n)+' '+(n===1?'serving':'servings');
export function totals(items) {
  return Object.fromEntries(nutrients.map(k=>[k, roundedAmount(k,items.reduce((sum,item) => sum+(item[k] || 0),0))]));
}
// A calendar day that exists, without building a Date for every entry of the log.
function realDay(s) {
  if (typeof s!=='string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(s)) return false;
  const y = +s.slice(0,4), m = +s.slice(5,7), d = +s.slice(8);
  return m>=1 && m<=12 && d>=1 && d<=(m===2 ? (y%4===0 && (y%100!==0 || y%400===0) ? 29 : 28) : m===4||m===6||m===9||m===11 ? 30 : 31);
}
const validAmounts = item => item && Number.isFinite(item.Calories) &&
  nutrients.every(k=>item[k]==null || (Number.isFinite(item[k]) && item[k]>=0 && item[k]<1e15));
export function validEntry(item,logged=false) {
  return !!item && typeof item.id==='string' && !!item.id && typeof item.name==='string' && !!item.name.trim() && validAmounts(item)
    && (item.servings==null || (Number.isFinite(item.servings) && item.servings>0 && item.servings<=100))
    && (item.perServing==null || validAmounts(item.perServing))
    && (!logged || (meals.includes(item.meal) && realDay(item.date)));
}
export const validGoals = goals => Object.keys(initialGoals).every(k=>Number.isFinite(goals?.[k]) && goals[k]>0);
// The Home screen is only there once it was designed. An empty list is one that was emptied again.
const homePart = home=>{ const list = validHome(home); return list.length || (Array.isArray(home) && !home.length)?{home:list}:{}; };
function validateData(data) {
  const validFood = item=>item && typeof item.name==='string' && typeof item.id==='string'
    && Number.isFinite(item.Calories) && item.Calories>=0
    && nutrients.every(k=>item[k]==null||Number.isFinite(item[k]));
  if (!Array.isArray(data.log) || !Array.isArray(data.saved)
    || !Object.keys(initialGoals).every(k=>Number.isFinite(data.goals?.[k]) && data.goals[k]>0)
    || !data.log.every(item=>validFood(item)&&meals.includes(item.meal)&&typeof item.date==='string')
    || !data.saved.every(validFood)) throw Error('Invalid food log');
  const {microGoals,home,...rest} = data;
  const changed = changedMicroGoals(microGoals);
  return {...rest, ...(Object.keys(changed).length?{microGoals:changed}:{}), ...homePart(home), preferences:preferencesFor(data.preferences)};
}
export function readData() {
  const blank = {log: [], saved: [], goals: initialGoals, preferences:defaultPreferences};
  let raw;
  try { raw = store.getItem(storageKey); } catch { return {...blank, temporary: true}; }
  if (!raw) return blank;
  try { return validateData(JSON.parse(raw)); } catch {
    // One unreadable part must not cost the whole log. Keep a copy of the original and everything that is still good.
    const aside = text=>{ try { store.setItem(storageKey+'.damaged',text); return true; } catch { return false; } };
    let kept = aside(raw), old = null;
    try { old = JSON.parse(raw); } catch { /* nothing readable in it */ }
    const good = (list,logged)=>Array.isArray(list)?list.filter(item=>validEntry(item,logged)):[];
    const micro = changedMicroGoals(old?.microGoals), log = good(old?.log,true), saved = good(old?.saved);
    if (!kept && (log.length || saved.length)) {
      // No room for a second copy of everything: only the entries that could not be read.
      const bad = (list,ok)=>Array.isArray(list)?list.filter(item=>!ok.includes(item)):list;
      kept = aside(JSON.stringify({...old,log:bad(old.log,log),saved:bad(old.saved,saved)}));
    } else if (!kept) {
      // Nothing in it can be read: the original itself moves aside.
      try { store.removeItem(storageKey); kept = aside(raw); if (!kept) store.setItem(storageKey,raw); } catch { /* storage is gone */ }
    }
    return {log, saved, goals:validGoals(old?.goals)?old.goals:initialGoals,
      ...(Object.keys(micro).length?{microGoals:micro}:{}), ...homePart(old?.home), preferences:preferencesFor(old?.preferences), ...(kept?{repaired:true}:{temporary:true})};
  }
}
// Undo takes back one change, and leaves alone anything that arrived since from another device.
export function undoChange(now,before,after) {
  const back = key=>{
    const was = new Map(before[key].map(x=>[x.id,x])), then = new Map(after[key].map(x=>[x.id,x]));
    const list = now[key].filter(x=>was.has(x.id) || !then.has(x.id)).map(x=>was.has(x.id) && was.get(x.id)!==then.get(x.id)?was.get(x.id):x);
    const have = new Set(list.map(x=>x.id));
    before[key].forEach((x,i)=>{ if (!then.has(x.id) && !have.has(x.id)) list.splice(Math.min(i,list.length),0,x); });
    return list;
  };
  return {...now, log:back('log'), saved:back('saved')};
}

export function makeBackup({log,saved,goals,microGoals,home,preferences},workout) {
  return JSON.stringify({format:storageKey,log,saved,goals,microGoals,home,preferences,workout},null,2);
}
export function readBackup(text) {
  const {format,log,saved,goals,microGoals,home,preferences,workout} = JSON.parse(text);
  if (format!==storageKey) throw Error('Unknown backup format');
  const data = validateData({log,saved,goals,microGoals,home,preferences});
  // One without widgets says nothing about Home.
  if (!data.home?.length) delete data.home;
  const unique = items=>new Set(items.map(item=>item.id)).size===items.length;
  // Backups made before micronutrient targets have none, which means the Daily Values.
  const validTargets = microGoals===undefined || (microGoals && typeof microGoals==='object' && !Array.isArray(microGoals)
    && Object.entries(microGoals).every(([k,v])=>microSet.has(k) && validMicroGoal(v)));
  if (!validTargets || !unique(log) || !unique(saved) || !saved.every(item=>validEntry(item))
    || !log.every(item=>validEntry(item,true))
    || !Object.keys(initialGoals).every(k=>Number.isInteger(goals[k]) && goals[k]<=99999)
    || !Object.keys(defaultPreferences).every(k=>renamed(preferences)?.[k]===data.preferences[k]
      || (later.has(k) && renamed(preferences)?.[k]===undefined))) {
    throw Error('Invalid backup');
  }
  // Backups made before the Workout tab have no workouts.
  return workout===undefined ? data : {...data,workout:validWorkout(workout)};
}
export function dateKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export const dateOf = key => new Date(key + 'T12:00:00');
export function shift(key, days) {
  const d = dateOf(key);
  d.setDate(d.getDate()+days);
  return dateKey(d);
}
const dateFormats = new Map();
export function dayName(key, options = {month:'short',day:'numeric'}) {
  const id = JSON.stringify(options);
  let format = dateFormats.get(id);
  if (!format) dateFormats.set(id,format = new Intl.DateTimeFormat('en-US',options));
  return format.format(dateOf(key));
}
export function relative(key) {
  const today = dateKey();
  if (key === today) return 'Today';
  if (key === shift(today,-1)) return 'Yesterday';
  if (key === shift(today,1)) return 'Tomorrow';
  return dayName(key, {month:'short',day:'numeric',year: key.slice(0,4) === today.slice(0,4) ? undefined : 'numeric'});
}
export function weekOf(key,log,weekStart) {
  return weekDates(key,weekStart).map(date => {
    const items = log.filter(item=>item.date===date);
    return {date, items, sums: totals(items)};
  });
}
export function weekDates(key,weekStart=defaultPreferences.weekStart) {
  const start = shift(key,-((dateOf(key).getDay()+7-weekdays.indexOf(weekStart))%7));
  return Array.from({length:7},(_,i) => shift(start,i));
}
export function currentMeal(preferred) {
  if (meals.includes(preferred)) return preferred;
  const h = new Date().getHours();
  return h < 5 ? 'Snacks' : h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 22 ? 'Dinner' : 'Snacks';
}
