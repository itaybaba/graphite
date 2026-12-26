// Small sums that the food and the training figures share. No page access in here.
import {dateOf, round, shift} from '../log.js';
import {microRound, micros, microSet} from '../nutrients.js';

export const microOf = new Map(micros.map(n=>[n.key,n]));
export const tidy = (key,value)=>microSet.has(key)?microRound(value):round(value);
// 234.3 - 213 comes out a hair over 21.3 in binary. This drops that error and keeps everything a person could type.
export const exact = n=>+n.toFixed(6);
// Seven times 1.7 comes out a hair under 1.7 on average. Twelve digits drop that, so the same amount every day is a flat line.
export const mean = list=>list.length?+(list.reduce((sum,n)=>sum+n,0)/list.length).toPrecision(12):null;
// Worked out the first time it is asked for, then kept.
export const once = make=>{ let value; return ()=>value??=make(); };
export const kept = make=>{ const have = new Map(); return key=>{ if (!have.has(key)) have.set(key,make(key)); return have.get(key); }; };
export const range = (today,n)=>Array.from({length:n},(_,i)=>shift(today,i-n+1));
export const daysBetween = (a,b)=>Math.round((dateOf(b)-dateOf(a))/864e5);
export const unitOf = key=>key==='Calories'?'kcal':microOf.has(key)?microOf.get(key).unit.split(' ')[0]:'g';
