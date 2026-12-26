// A workout plan as a file that people and assistants can read and write. The fields have the names the MCP tools use, so what get_plan
// gives can be saved as a file, and what is in a file can go to create_plan. README.md shows an example.
import { weekdays } from '../log.js';
import { blankWorkout, EQUIP, GOALS, LEVELS, MUS, PATTERNS, validWorkout } from './store.js';

export const FORMAT = 'graphite-workout-plan', VERSION = 1;
const flip = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])), clean = x => JSON.parse(JSON.stringify(x));
export const RTN = { wr: 'weight_and_reps', wd: 'weight_and_duration', r: 'reps', rd: 'reps_and_duration', d: 'duration', c: 'cardio' }, RTK = flip(RTN);
export const TYPE = { working: 'N', warmup: 'W', drop: 'D', failure: 'F' }, TYPEN = flip(TYPE);

// One set as the app stores it. Which numbers it has depends on how the exercise is logged.
export function setOf(rt, s) {
  const t = { t: TYPE[s.type || 'working'], rest: s.rest_seconds ?? (rt === 'c' ? 0 : 60) };
  if (rt === 'wr') Object.assign(t, { w: s.weight_kg ?? 0, r: s.reps ?? 0 }); else if (rt === 'wd') Object.assign(t, { w: s.weight_kg ?? 0, s: s.seconds ?? (s.minutes ? s.minutes * 60 : 0) }); else if (rt === 'r') t.r = s.reps ?? 0; else if (rt === 'rd') Object.assign(t, { r: s.reps ?? 0, s: s.seconds ?? 0 });
  else if (rt === 'd') t.s = s.seconds ?? (s.minutes ? s.minutes * 60 : 0); else Object.assign(t, { m: s.minutes ?? (s.seconds ? s.seconds / 60 : 0), km: s.km ?? 0, kc: s.kcal ?? 0 });
  return t;
}
export const setView = s => clean({ type: TYPEN[s.t || 'N'], weight_kg: s.w, reps: s.r, seconds: s.s, minutes: s.m, km: s.km, kcal: s.kc, rest_seconds: s.rest, done: s.done });

// ---------- writing ----------
// Sets that are the same are written once, with a count.
function setRows(sets) {
  const rows = [];
  for (const s of sets) { const { done, ...v } = setView(s), last = rows.at(-1); if (last && JSON.stringify({ ...last, count: 1 }) === JSON.stringify({ count: 1, ...v })) last.count++; else rows.push({ count: 1, ...v }); }
  return rows;
}
// find: the exercise with an id.
export function writePlan(p, find) {
  const own = [...new Set(p.days.flatMap(d => d.ex.map(e => e.x)))].map(find).filter(e => e.id.startsWith('c-') && !e.gone);
  return JSON.stringify(clean({
    format: FORMAT, version: VERSION, name: p.name, type: p.type === 'num' ? 'numbered_days' : 'weekly', goal: p.goal, level: p.level, note: p.note || undefined,
    days: p.days.map(d => ({ name: d.name, weekday: d.day == null ? undefined : weekdays[d.day], rest_day: d.rest, exercises: d.ex.map(e => ({ exercise: find(e.x).name, superset_with_next: e.ss, sets: setRows(e.sets) })) })),
    custom_exercises: own.length ? own.map(e => ({ name: e.name, equipment: e.eq, main_muscles: e.p.map(m => MUS[m]), other_muscles: e.s.map(m => MUS[m]), movement: e.pt, logged_as: RTN[e.rt], video_link: e.url || undefined, steps: e.how.length ? e.how : undefined })) : undefined
  }), null, 2) + '\n';
}

// ---------- reading ----------
const fail = text => { throw Object.assign(new Error(text), { told: true }); };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), text = (x, max) => (typeof x === 'string' ? x : '').trim().slice(0, max);
const number = x => { const n = parseFloat(x); return n >= 0 ? Math.min(n, 99999) : undefined; };
const same = (x, list) => list.find(v => v.toLowerCase() === text(x, 100).toLowerCase());
// The same name in other capitals or with other marks. Then also with the words joined, in another order, in the plural or cut short, which only
// counts when a single exercise fits: a wrong guess is worse than an exercise that is not recognised.
const exact = s => s.toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || s.toLowerCase();
const words = s => exact(s).split(' ').map(w => ({ db: 'dumbbell', bb: 'barbell', kb: 'kettlebell' })[w] || w.replace(/([^s]{2})s$/, '$1'));
const loose = [s => words(s).join(''), s => words(s).sort().join(' ')];
function match(name, list) {
  const k = exact(name), hit = list.find(e => exact(e.name) === k) || list.find(e => e.id === name); if (hit) return hit;
  for (const l of [list.filter(e => !e.old), list]) for (const f of loose) { const q = f(name), got = l.filter(e => f(e.name) === q); if (got.length) return got.length === 1 ? got[0] : undefined; }
}
const muscles = l => [l].flat().map(m => Object.keys(MUS).find(k => k === m || MUS[k].toLowerCase() === text(m, 100).toLowerCase())).filter(Boolean);
const setIn = s => { if (!isObj(s)) return {}; const n = k => number(s[k]); return clean({ count: Math.max(1, Math.min(60, Math.round(n('count') || 1))), type: Object.hasOwn(TYPE, s.type) ? s.type : undefined, weight_kg: n('weight_kg'), reps: n('reps'), seconds: n('seconds'), minutes: n('minutes'), km: n('km'), kcal: n('kcal'), rest_seconds: n('rest_seconds') }); };
// How a set of an exercise nobody knows is logged, by what its sets in the file hold.
const rtOf = sets => { const has = (...k) => sets.some(s => k.some(q => s[q])); return has('weight_kg') ? 'wr' : has('minutes', 'km', 'kcal') ? 'c' : has('seconds') ? has('reps') ? 'rd' : 'd' : 'wr'; };

// The numbers of a set that an exercise logged this way has no place for. A zero says nothing, so it is not missed.
const KEEPS = { wr: ['weight_kg', 'reps'], wd: ['weight_kg', 'seconds', 'minutes'], r: ['reps'], rd: ['reps', 'seconds'], d: ['seconds', 'minutes'], c: ['minutes', 'seconds', 'km', 'kcal'] };
const NOUN = { weight_kg: 'weight', reps: 'reps', seconds: 'time', minutes: 'time', km: 'distance', kcal: 'calories' };
const lostIn = (rt, sets) => [...new Set(Object.keys(NOUN).filter(k => !KEEPS[rt].includes(k) && sets.some(s => s[k])).map(k => NOUN[k]))];

// Reads a file into a new plan. An exercise that is not recognised becomes an exercise of the person's own without any muscles: its name and its
// sets stay, and it lights nothing up. left: what an exercise was given and does not log. own: the custom exercises there are, lib: the library, fresh: the sets for an exercise that has none.
export function readPlan(raw, { own, lib, uid, fresh }) {
  let f; try { f = JSON.parse(String(raw).replace(/^\uFEFF/, '')); } catch { fail('This file is not a workout plan.'); }
  if (!isObj(f) || !Array.isArray(f.days) || f.format !== undefined && f.format !== FORMAT) fail('This file is not a workout plan.');
  if (f.version > VERSION) fail('This plan comes from a newer Graphite. Update the app first.');
  if (f.days.length > 100) fail('This plan has more than 100 days.');
  const days = f.days.map((d, i) => {
    if (!isObj(d) || d.exercises !== undefined && !Array.isArray(d.exercises)) fail(`Day ${i + 1} of this plan could not be read.`);
    const name = text(d.name, 80) || `Day ${i + 1}`, rest = d.rest_day === true;
    return { d, name, rest, ex: (d.exercises || []).map(e => {
      const x = text(e?.exercise, 100); if (!x) fail(`An exercise in ${name} has no name.`);
      if (e.sets !== undefined && !Array.isArray(e.sets)) fail(`The sets of ${x} in ${name} could not be read.`);
      return { x, ss: e.superset_with_next === true, sets: (e.sets || []).map(setIn) };
    }) };
  });
  const defs = (Array.isArray(f.custom_exercises) ? f.custom_exercises : []).filter(c => isObj(c) && text(c.name, 100)), kit = ['Body weight', ...EQUIP.flatMap(e => e[1])];
  const custom = [], unknown = [], left = new Map(), seen = new Map();
  const add = c => { custom.push(c); return c; };
  const find = x => {
    const k = exact(x); if (seen.has(k)) return seen.get(k);
    const c = defs.find(c => exact(text(c.name, 100)) === k); let e = own.find(o => exact(o.name) === k);
    if (!e && c) {
      const p = muscles(c.main_muscles ?? c.main_muscle ?? []), rt = Object.hasOwn(RTK, c.logged_as) ? RTK[c.logged_as] : rtOf(days.flatMap(d => d.ex.filter(e => exact(e.x) === k).flatMap(e => e.sets)));
      e = add({ id: 'c-' + uid(), name: text(c.name, 100), eq: same(c.equipment, kit) || 'Other', p, s: muscles(c.other_muscles ?? []).filter(m => !p.includes(m)), pt: same(c.movement, PATTERNS) || (rt === 'c' ? 'Locomotion' : 'Isolation'), rt, url: text(c.video_link, 300), how: (Array.isArray(c.steps) ? c.steps : []).map(s => text(s, 1500)).filter(Boolean) });
    }
    e ||= match(x, [...own, ...lib]);
    if (!e) { const rt = rtOf(days.flatMap(d => d.ex.filter(e => exact(e.x) === k).flatMap(e => e.sets))); e = add({ id: 'c-' + uid(), name: x, eq: 'Other', p: [], s: [], pt: rt === 'c' ? 'Locomotion' : 'Isolation', rt, url: '', how: [] }); unknown.push(x); }
    seen.set(k, e); return e;
  };
  const plan = {
    id: uid(), name: text(f.name, 80) || 'Imported plan', type: f.type === 'numbered_days' ? 'num' : 'week', goal: same(f.goal, GOALS) || GOALS[0], level: same(f.level, LEVELS) || LEVELS[0], note: text(f.note, 600),
    days: days.map(({ d, name, rest, ex }) => {
      const w = weekdays.findIndex(w => w.toLowerCase() === text(d.weekday, 20).toLowerCase());
      return { id: uid(), name, day: w < 0 ? null : w, ...(rest && { rest: true }), ex: ex.map((i, n) => {
        const e = find(i.x); for (const n of lostIn(e.rt, i.sets)) left.set(e.name, (left.get(e.name) || new Set()).add(n)); const sets = i.sets.flatMap(({ count = 1, ...s }) => Array.from({ length: count }, () => setOf(e.rt, s))).slice(0, 60);
        return { id: uid(), x: e.id, sets: sets.length ? sets : fresh(e), ...(i.ss && n < ex.length - 1 && { ss: true }) };
      }) };
    })
  };
  const w = validWorkout({ ...blankWorkout(), plans: [plan], custom });
  return { plan: w.plans[0], custom: w.custom, unknown, left: [...left].map(([name, l]) => ({ name, what: [...l] })) };
}
