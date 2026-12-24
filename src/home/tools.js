// What the widgets in more/ are written with. No page access in here.
export {dateOf, dayName, macros, meals, nutrients, round, shift, weekdays, weekDates} from '../log.js';
export {microKeys, micros, minerals, vitamins} from '../nutrients.js';
export {EQUIP, GROUPS, LEVELS, MUS, PATTERNS} from '../workout/store.js';
export {daysBetween, exact, mean, range, tidy, unitOf} from './sums.js';
export {oneRepMax} from './training-figures.js';
export {sum} from './food-figures.js';
export {ago, beside, clamp, count, date, duration, letter, percent, percents, show, typed, weekday} from './words.js';
export {measures} from './options.js';
import {show, typed} from './words.js';

export const add = (list,of=n=>n)=>list.reduce((all,one,i)=>all+(of(one,i)||0),0);
export const median = list=>{ if (!list.length) return null; const s = [...list].sort((a,b)=>a-b), m = s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };
// How far the values usually are from their average.
export const spread = list=>{ if (list.length<2) return null; const m = add(list)/list.length; return Math.sqrt(add(list,n=>(n-m)**2)/list.length); };
export const groupBy = (list,key)=>{ const by = new Map(); for (const one of list) { const k = key(one); if (!by.has(k)) by.set(k,[]); by.get(k).push(one); } return by; };
export const monthOf = day=>day.slice(0,7);
// Kilos, up to a ton with one decimal, as in the Workout tab. An estimated one-rep max has one decimal too.
export const kilos = n=>n>=.05 && n<1000?typed(+n.toFixed(1)):show(n);
export const oneRep = n=>show(n).includes('<')?show(n):typed(+n.toFixed(1));
