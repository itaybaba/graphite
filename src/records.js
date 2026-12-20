// How the food log and the workouts are split into records, and put back together. See sync.js.
import {defaultPreferences, initialGoals, preferencesFor, validEntry, validGoals} from './log.js';
import {changedMicroGoals} from './nutrients.js';
import {blankWorkout, runId, validWorkout} from './workout/store.js';
import {canon} from './sync.js';

const live = (R,kind) => [...R].filter(([k,r])=>r.v!==null && k.startsWith(kind+'/')).sort((a,b)=>a[1].n-b[1].n || (a[0]<b[0]?-1:1));
const tries = fn => { try { return fn(); } catch { return false; } };

export const foodParts = {
  *flatten({log,saved,goals,microGoals,preferences}) {
    for (const item of log) yield ['e/'+item.date+'/'+item.id,item];
    // Saved foods and custom exercises show the newest first.
    for (const item of [...saved].reverse()) yield ['s/'+item.id,item];
    yield ['set/goals',goals];
    yield ['set/micro',microGoals||{}];
    yield ['set/preferences',preferences];
  },
  isDefault: (key,v) => ({'set/goals':initialGoals,'set/micro':{},'set/preferences':defaultPreferences})[key]!==undefined
    && canon(v)===canon({'set/goals':initialGoals,'set/micro':{},'set/preferences':defaultPreferences}[key]),
  valid(key,v) {
    if (key.startsWith('e/')) return v===undefined || (validEntry(v,true) && key==='e/'+v.date+'/'+v.id);
    if (key.startsWith('s/')) return v===undefined || (validEntry(v) && key==='s/'+v.id);
    if (key.startsWith('y/food')) return /^y\/food\d{4}$/.test(key);
    if (key==='set/goals') return v===undefined || validGoals(v);
    return key==='set/micro' || key==='set/preferences' ? v===undefined || (!!v && typeof v==='object') : false;
  },
  project(R,state) {
    const micro = changedMicroGoals(R.get('set/micro')?.v || {});
    return {log:live(R,'e').map(([,r])=>r.v), saved:live(R,'s').map(([,r])=>r.v).reverse(),
      goals:R.get('set/goals')?.v || state.goals, ...(Object.keys(micro).length?{microGoals:micro}:{}),
      preferences:R.has('set/preferences')?preferencesFor(R.get('set/preferences').v):state.preferences};
  }
};

const one = {p:v=>({plans:[v]}), l:v=>({log:[v]}), c:v=>({custom:[v]}), r:v=>({run:v})};
export const workoutParts = {
  *flatten(S) {
    for (const p of S.plans) yield ['p/'+p.id,p];
    for (const l of S.log) yield ['l/'+l.date+'/'+l.id,l];
    for (const c of [...S.custom].reverse()) yield ['c/'+c.id,c];
    for (const [x,l] of Object.entries(S.notes)) for (const n of [...l].reverse()) yield ['n/'+n.id,{...n,x}];
    for (const [x,g] of Object.entries(S.goals)) yield ['g/'+x,g];
    for (const [eq,w] of Object.entries(S.weights)) yield ['w/'+eq,w];
    yield ['set/favorites',S.favs];
    yield ['set/workout',{cur:S.cur,auto:S.auto,keep:S.keep}];
    if (S.run) yield ['r/'+S.run.start,S.run];
  },
  // A rest timer that runs out on an idle device is not a change. Otherwise it could cover up a set logged on the other one.
  mark: (v,key) => key.startsWith('r/') ? {...v,rest:undefined,work:undefined} : v,
  isDefault: (key,v) => key==='set/favorites' ? !v.length : key==='set/workout' && !v.cur && v.auto===45 && v.keep===true,
  valid(key,v) {
    const kind = key.slice(0,key.indexOf('/')), id = key.slice(key.indexOf('/')+1), none = v===undefined;
    if (kind==='y') return /^y\/workouts\d{4}$/.test(key);
    if (one[kind]) return none || tries(()=>{
      const w = validWorkout({...blankWorkout(),...one[kind](v)});
      return kind==='r' ? !!w.run && String(v.start)===id : kind==='l' ? id===v.date+'/'+v.id : v.id===id;
    });
    if (kind==='n') return none || tries(()=>{validWorkout({...blankWorkout(),notes:{[v.x]:[v]}});return typeof v.x==='string' && v.id===id;});
    if (kind==='g') return none || (Number.isFinite(v) && v>0);
    if (kind==='w') return none || tries(()=>!!validWorkout({...blankWorkout(),weights:{[id]:v}}).weights[id]);
    if (key==='set/favorites') return none || (Array.isArray(v) && v.every(x=>typeof x==='string'));
    return key==='set/workout' && (none || (!!v && typeof v==='object' && (v.cur==null || /^[\w-]{1,60}$/.test(v.cur))));
  },
  project(R,S) {
    // Copies, because the workout code edits its state in place and data from the database is frozen.
    const values = kind=>live(R,kind).map(([k,r])=>[k.slice(2),JSON.parse(JSON.stringify(r.v))]);
    const log = values('l').map(([,v])=>v);
    // A workout that has been saved can't also be running.
    const ended = new Set(log.map(l=>l.id));
    const run = values('r').map(([,v])=>v).filter(r=>!ended.has(runId(r.start))).sort((a,b)=>b.start-a.start)[0] || null;
    const notes = {};
    for (const [,{x,...n}] of values('n').reverse()) (notes[x] ??= []).push(n);
    for (const l of Object.values(notes)) l.sort((a,b)=>b.d.localeCompare(a.d));
    const own = R.get('set/workout')?.v || S;
    return validWorkout({v:1, plans:values('p').map(([,v])=>v), log, custom:values('c').map(([,v])=>v).reverse(), notes,
      goals:Object.fromEntries(values('g')), weights:Object.fromEntries(values('w')), favs:[...(R.get('set/favorites')?.v || S.favs)],
      cur:own.cur ?? null, auto:own.auto, keep:own.keep, sel:S.sel, run});
  }
};
