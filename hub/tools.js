// Everything an assistant can do in Graphite, as MCP tools. Each one changes the same state the app does, with the same
// checks, and the app shows the change a moment later.
import * as z from 'zod/v4';
import { randomBytes } from 'node:crypto';
import { choices, currentMeal, dateKey, initialGoals, makeBackup, meals, nutrients, portionOf, round, shift, totals, validEntry, weekdays } from '../src/log.js';
import { changedMicroGoals, microGoal, micros, validMicroGoal } from '../src/nutrients.js';
import { EX } from '../src/workout/exercises.js';
import { RETIRED } from '../src/workout/retired.js';
import { EQUIP, GOALS, LEVELS, MUS, runId } from '../src/workout/store.js';

const fail = text => { throw Object.assign(new Error(text), { told: true }); };
const uid = () => randomBytes(16).toString('hex'), wid = () => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').toLowerCase();
const isDay = s => validEntry({ id: 'x', name: 'x', Calories: 0, meal: meals[0], date: s }, true);
const day = d => { if (d == null || d === '' || /^today$/i.test(d)) return dateKey(); if (/^yesterday$/i.test(d)) return shift(dateKey(), -1); if (!isDay(d)) fail(`"${d}" is not a date. Use YYYY-MM-DD.`); return d; };
const clean = x => JSON.parse(JSON.stringify(x));

// ---------- food ----------
const zDate = z.string().optional().describe('Day as YYYY-MM-DD. Leave out for today.');
const zMeal = z.enum(meals).optional().describe('Leave out to use the meal that fits the time of day.');
const microList = micros.map(n => `${n.key} (${n.unit})`).join(', ');
const zMicros = z.record(z.string(), z.number().min(0).max(1e9).nullable()).optional().describe(`Vitamins and minerals for one serving, by name. null removes one. Names and units: ${microList}.`);
const amount = (what, max = 99999) => z.number().min(0).max(max).describe(what);
const foodShape = {
  name: z.string().min(1).max(100).describe('What the food is called.'),
  calories: amount('kcal in one serving.'),
  protein: amount('Grams of protein in one serving.').optional(),
  carbs: amount('Grams of carbohydrate in one serving.').optional(),
  fat: amount('Grams of fat in one serving.').optional(),
  micros: zMicros
};
const optional = shape => Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.optional()]));
const microKey = name => micros.find(n => [n.key, n.name].some(x => x && x.toLowerCase() === String(name).trim().toLowerCase()))?.key || fail(`"${name}" is not a nutrient Graphite tracks. Use one of: ${micros.map(n => n.key).join(', ')}.`);
// One serving of a food, in the app's own field names.
function baseOf({ name, calories, protein, carbs, fat, micros: m }, old = {}) {
  const base = { ...old };
  if (name !== undefined) base.name = name.trim().slice(0, 100);
  for (const [k, v] of [['Calories', calories], ['Protein', protein], ['Carbs', carbs], ['Fat', fat]]) if (v !== undefined) base[k] = v;
  for (const [k, v] of Object.entries(m || {})) { const key = microKey(k); if (v === null) delete base[key]; else base[key] = v; }
  return base;
}
const perServing = item => item.perServing ? { name: item.name, ...item.perServing } : Object.fromEntries(['name', ...nutrients].filter(k => item[k] !== undefined).map(k => [k, item[k]]));
const microsOf = item => { const m = Object.fromEntries(micros.filter(n => item[n.key] != null).map(n => [n.key, item[n.key]])); return Object.keys(m).length ? m : undefined; };
const foodView = e => clean({ id: e.id, name: e.name, date: e.date, meal: e.meal, calories: e.Calories, protein: e.Protein, carbs: e.Carbs, fat: e.Fat, servings: e.servings, micros: microsOf(e) });
const macroView = t => ({ calories: t.Calories, protein: t.Protein, carbs: t.Carbs, fat: t.Fat });
function foodDay(food, d) {
  const items = food.log.filter(e => e.date === d), sums = totals(items), g = food.goals;
  const left = Object.fromEntries(Object.keys(initialGoals).map(k => [k, round(g[k] - sums[k])]));
  const m = Object.fromEntries(micros.filter(n => sums[n.key] > 0).map(n => [n.key, { amount: sums[n.key], unit: n.unit, target: microGoal(food.microGoals, n) }]));
  return clean({ date: d, goals: macroView(g), eaten: macroView(sums), remaining: macroView(left), micronutrients: Object.keys(m).length ? m : undefined,
    meals: Object.fromEntries(meals.map(meal => [meal, items.filter(e => e.meal === meal).map(({ date, meal: _, ...e }) => foodView(e))])) });
}
const findSaved = (food, { id, name }) => {
  if (id) return food.saved.find(f => f.id === id) || fail('No saved food has this id. Use list_saved_foods to find it.');
  const q = String(name || '').trim().toLowerCase(); if (!q) fail('Give the id or the name of the saved food.');
  const exact = food.saved.filter(f => f.name.toLowerCase() === q), l = exact.length ? exact : food.saved.filter(f => f.name.toLowerCase().includes(q));
  if (!l.length) fail(`No saved food is called "${name}". Use list_saved_foods to see them.`);
  if (l.length > 1) fail(`More than one saved food matches "${name}": ${l.slice(0, 8).map(f => `${f.name} (id ${f.id})`).join(', ')}. Use the id.`);
  return l[0];
};
const checked = (entry, logged) => validEntry(entry, logged) ? entry : fail('These amounts are not valid for a food.');

// ---------- workouts ----------
// A retired exercise still resolves by its exact name, but searches only show it to someone who already uses it.
const OLD = new Set(RETIRED), LIB = EX.map(e => ({ id: e[0], name: e[0].replace(' - Medium Grip', ''), eq: e[1], p: e[2], s: e[3], pt: e[4], rt: e[5], how: e[6], old: OLD.has(e[0]) || undefined }));
const used = S => new Set([...S.favs, ...S.log.flatMap(l => l.ex.map(e => e.x)), ...S.plans.flatMap(p => p.days.flatMap(d => d.ex.map(e => e.x))), ...(S.run?.ex || []).map(e => e.x)]);
const hits = (e, w) => e.name.toLowerCase().includes(w) || e.eq.toLowerCase().includes(w) || e.pt === 'Joint Action' && 'joint action'.includes(w);
const KIT = ['Body weight', ...EQUIP.flatMap(e => e[1])];
const RTN = { wr: 'weight_and_reps', r: 'reps', rd: 'reps_and_duration', d: 'duration', c: 'cardio' }, RTK = Object.fromEntries(Object.entries(RTN).map(([k, v]) => [v, k]));
const TYPE = { working: 'N', warmup: 'W', drop: 'D', failure: 'F' }, TYPEN = { N: 'working', W: 'warmup', D: 'drop', F: 'failure' };
const all = S => [...S.custom, ...LIB];
function exOf(S, ref) {
  const q = String(ref ?? '').trim(), low = q.toLowerCase(), l = all(S); if (!q) fail('Name the exercise.');
  const exact = l.find(e => e.id === q) || l.find(e => e.id.toLowerCase() === low || e.name.toLowerCase() === low); if (exact) return exact;
  const words = low.split(/[\s-]+/).filter(Boolean), near = l.filter(e => !e.old && words.every(w => e.name.toLowerCase().includes(w)));
  if (near.length === 1) return near[0];
  if (!near.length) fail(`Graphite has no exercise called "${q}". Use search_exercises to find the right name, or create_custom_exercise.`);
  fail(`"${q}" matches ${near.length} exercises: ${near.slice(0, 10).map(e => e.name).join('; ')}${near.length > 10 ? '; and more' : ''}. Use one exact name.`);
}
const nameOf = (S, x) => all(S).find(e => e.id === x)?.name || 'Deleted exercise';
const exView = e => clean({ name: e.name, id: e.id, equipment: e.eq, main_muscles: e.p.map(m => MUS[m]), other_muscles: e.s.map(m => MUS[m]), movement: e.pt, logged_as: RTN[e.rt], custom: e.id.startsWith('c-') || undefined });
const histOf = (S, x) => S.log.flatMap(l => l.ex.filter(e => e.x === x).map(e => ({ workout_id: l.id, date: l.date, at: l.at || 0, sets: e.sets }))).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
const rm = s => s.w && s.r ? s.r === 1 ? s.w : s.w * (1 + s.r / 30) : 0;
function freshSets(S, e) {
  const h = histOf(S, e.id)[0]; if (h) return h.sets.map(({ t, w, r, s, m, km, kc, rest }) => ({ t, w, r, s, m, km, kc, rest: rest ?? 60 }));
  const b = { t: 'N', rest: 60 }, rt = e.rt;
  return rt === 'c' ? [{ ...b, m: 20, km: 0, kc: 0, rest: 0 }] : rt === 'd' ? [{ ...b, s: 30 }, { ...b, s: 30 }] : rt === 'rd' ? [{ ...b, r: 10, s: 30 }, { ...b, r: 10, s: 30 }] : rt === 'r' ? [10, 10, 10].map(r => ({ ...b, r })) : [10, 10, 10].map(r => ({ ...b, w: 20, r }));
}
const zSet = z.object({
  count: z.number().int().min(1).max(30).optional().describe('How many sets like this one. Default 1.'),
  type: z.enum(Object.keys(TYPE)).optional().describe('Default working.'),
  weight_kg: z.number().min(0).max(99999).optional(), reps: z.number().min(0).max(99999).optional(),
  seconds: z.number().min(0).max(99999).optional().describe('For exercises logged by duration.'),
  minutes: z.number().min(0).max(99999).optional().describe('For cardio.'), km: z.number().min(0).max(99999).optional(), kcal: z.number().min(0).max(99999).optional(),
  rest_seconds: z.number().min(0).max(3600).optional().describe('Rest after the set. Default 60, or 0 for cardio.'),
  interval_seconds: z.number().min(0).max(3600).optional().describe('How long the set itself is given, for timed training.')
});
const zEx = z.object({
  exercise: z.string().describe('Exact exercise name or id, as search_exercises gives it.'),
  sets: z.array(zSet).max(60).optional().describe('Leave out to use the sets from the last time this exercise was done, or 3 x 10.'),
  superset_with_next: z.boolean().optional()
});
// One set as the app stores it. Which numbers it has depends on how the exercise is logged.
function setOf(rt, s) {
  const t = { t: TYPE[s.type || 'working'], rest: s.rest_seconds ?? (rt === 'c' ? 0 : 60) };
  if (rt === 'wr') Object.assign(t, { w: s.weight_kg ?? 0, r: s.reps ?? 0 }); else if (rt === 'r') t.r = s.reps ?? 0; else if (rt === 'rd') Object.assign(t, { r: s.reps ?? 0, s: s.seconds ?? 0 });
  else if (rt === 'd') t.s = s.seconds ?? (s.minutes ? s.minutes * 60 : 0); else Object.assign(t, { m: s.minutes ?? (s.seconds ? s.seconds / 60 : 0), km: s.km ?? 0, kc: s.kcal ?? 0 });
  if (s.interval_seconds) t.iv = s.interval_seconds;
  return t;
}
const setsOf = (S, e, list) => { if (!list?.length) return freshSets(S, e); const out = list.flatMap(s => Array.from({ length: s.count || 1 }, () => setOf(e.rt, s))); if (out.length > 60) fail('An exercise can have 60 sets at most.'); return out; };
const planEx = (S, list = []) => list.map(i => { const e = exOf(S, i.exercise); return { id: wid(), x: e.id, sets: setsOf(S, e, i.sets), ...(i.superset_with_next && { ss: true }) }; });
const setView = s => clean({ type: TYPEN[s.t || 'N'], weight_kg: s.w, reps: s.r, seconds: s.s, minutes: s.m, km: s.km, kcal: s.kc, rest_seconds: s.rest, interval_seconds: s.iv, done: s.done });
const exRows = (S, list) => list.map((e, i) => clean({ position: i + 1, exercise: nameOf(S, e.x), exercise_id: e.x, superset_with_next: e.ss, sets: e.sets.map(setView) }));
const zWeekday = z.enum(weekdays).nullable().optional().describe('The weekday this day is trained on, in a weekly plan. null for any day.');
const zDay = z.object({ name: z.string().min(1).max(80), weekday: zWeekday, rest_day: z.boolean().optional(), exercises: z.array(zEx).max(40).optional() });
const dayOf = (S, d) => ({ id: wid(), name: d.name.trim(), day: d.weekday ? weekdays.indexOf(d.weekday) : null, ex: d.rest_day ? [] : planEx(S, d.exercises), ...(d.rest_day && { rest: true }) });
const dayView = (S, d, full) => clean({ id: d.id, name: d.name, weekday: d.day == null ? undefined : weekdays[d.day], rest_day: d.rest, exercises: full ? exRows(S, d.ex) : d.ex.map(e => nameOf(S, e.x)) });
const planView = (S, p, full) => clean({ id: p.id, name: p.name, current: S.cur === p.id, type: p.type === 'num' ? 'numbered_days' : 'weekly', goal: p.goal, level: p.level, note: p.note || undefined, days: p.days.map(d => dayView(S, d, full)) });
const planOf = (S, id) => S.plans.find(p => p.id === (id || S.cur)) || fail(id ? 'No plan has this id. Use list_plans to find it.' : 'There is no current plan. Give a plan_id, or create a plan first.');
const dayIn = (p, id) => p.days.find(d => d.id === id) || fail('This plan has no day with that id. Use get_plan to find it.');
const logView = (S, l, full) => clean({ id: l.id, date: l.date, name: l.name, minutes: Math.round(l.dur / 60), plan_id: l.plan || undefined, day_id: l.day || undefined,
  ...(full ? { exercises: exRows(S, l.ex) } : { exercises: l.ex.map(e => `${nameOf(S, e.x)} x${e.sets.length}`), volume_kg: round(l.ex.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.t === 'W' ? 0 : (s.w || 0) * (s.r || 0)), 0), 0)) }) });
const loggedEx = (S, list) => list.map(i => { const e = exOf(S, i.exercise); if (!i.sets?.length) fail(`Give the sets that were done for ${e.name}.`); return { x: e.id, sets: setsOf(S, e, i.sets) }; });
const logOf = (S, id) => S.log.find(l => l.id === id) || fail('No workout has this id. Use list_workouts to find it.');
const customOf = (S, id) => S.custom.find(c => c.id === id) || fail('No custom exercise has this id. Use search_exercises with kind "custom" to find it.');
const muscle = name => Object.keys(MUS).find(k => k === name || MUS[k].toLowerCase() === String(name).trim().toLowerCase()) || fail(`"${name}" is not a muscle Graphite knows. Use one of: ${Object.values(MUS).join(', ')}.`);
const link = url => { if (url && !/^https?:\/\/\S+\.\S+/i.test(url)) fail('The link has to start with http:// or https://'); return url || ''; };
const runView = (S, r) => r && clean({ name: r.name, started: new Date(r.start).toISOString(), plan_id: r.plan || undefined, day_id: r.day || undefined, current_exercise: r.i + 1, exercises: exRows(S, r.ex), resting_seconds_left: r.rest ? Math.max(0, Math.round((r.rest.until - Date.now()) / 1000)) : undefined });

// name, kind (read, write or delete), title, what it is for, input, what it does.
const tool = (name, kind, title, description, input, run) => ({ name, kind, title, description, input, run });
export const tools = [
  // ----- food log -----
  tool('get_day', 'read', 'Get a day of the food log', 'Everything eaten on one day: each entry by meal with its id, the totals, the goals and what is left. Use it to find the id of an entry before changing or deleting it.',
    { date: zDate }, ({ food }, a) => foodDay(food(), day(a.date))),
  tool('log_food', 'write', 'Log a food', 'Add a food or a meal to the food log. Amounts are for one serving and are multiplied by servings. To add only calories, give calories and leave the rest out.',
    { ...foodShape, name: z.string().max(100).optional().describe('What the food is called. Left out, it is logged as "Quick add".'), servings: z.number().min(0.01).max(100).optional().describe('Default 1.'), meal: zMeal, date: zDate, also_save: z.boolean().optional().describe('Also keep it in Saved foods, to log again later.') },
    ({ food, setFood }, a) => {
      const f = food(), base = baseOf(a); base.name ||= 'Quick add';
      const entry = checked({ ...(a.servings && a.servings !== 1 ? portionOf(base, a.servings) : base), id: uid(), date: day(a.date), meal: a.meal || currentMeal(f.preferences.meal) }, true);
      const next = { ...f, log: [...f.log, entry] };
      if (a.also_save && !f.saved.some(s => s.name.toLowerCase() === base.name.toLowerCase() && nutrients.every(k => base[k] === s[k]))) next.saved = [{ ...base, id: uid() }, ...f.saved];
      setFood(next); return { logged: foodView(entry), day: foodDay(next, entry.date) };
    }),
  tool('update_food_entry', 'write', 'Change a logged food', 'Change an entry of the food log: its name, amounts (for one serving), servings, meal or day. Only what you give changes.',
    { id: z.string().describe('The entry id, from get_day.'), ...optional(foodShape), servings: z.number().min(0.01).max(100).optional(), meal: zMeal, date: zDate },
    ({ food, setFood }, a) => {
      const f = food(), old = f.log.find(e => e.id === a.id) || fail('No entry has this id. Use get_day to find it.');
      const base = baseOf(a, perServing(old)), servings = a.servings ?? old.servings ?? 1;
      const entry = checked({ ...(old.perServing || servings !== 1 ? portionOf(base, servings) : base), id: old.id, date: a.date ? day(a.date) : old.date, meal: a.meal || old.meal }, true);
      const next = { ...f, log: f.log.map(e => e.id === old.id ? entry : e) }; setFood(next); return { updated: foodView(entry), day: foodDay(next, entry.date) };
    }),
  tool('delete_food_entry', 'delete', 'Delete a logged food', 'Remove one entry from the food log.', { id: z.string().describe('The entry id, from get_day.') },
    ({ food, setFood }, a) => { const f = food(), old = f.log.find(e => e.id === a.id) || fail('No entry has this id. Use get_day to find it.'); const next = { ...f, log: f.log.filter(e => e.id !== a.id) }; setFood(next); return { deleted: foodView(old), day: foodDay(next, old.date) }; }),
  tool('get_food_history', 'read', 'Get food totals by day', 'Calories and macros eaten on each day of a period, for days that have entries. Without dates it covers the last 7 days.',
    { from: zDate.describe('First day, YYYY-MM-DD. Default: 6 days before "to".'), to: zDate.describe('Last day, YYYY-MM-DD. Default: today.') },
    ({ food }, a) => {
      const f = food(), to = day(a.to), from = a.from ? day(a.from) : shift(to, -6); if (from > to) fail('"from" is after "to".');
      const days = [...new Set(f.log.filter(e => e.date >= from && e.date <= to).map(e => e.date))].sort();
      return { from, to, goals: macroView(f.goals), days: days.map(d => { const items = f.log.filter(e => e.date === d); return { date: d, entries: items.length, ...macroView(totals(items)) }; }) };
    }),
  // ----- saved foods -----
  tool('list_saved_foods', 'read', 'List saved foods', 'The foods kept in Saved, with amounts for one serving.', { search: z.string().optional().describe('Only foods whose name contains this.'), limit: z.number().int().min(1).max(500).optional().describe('Default 50.') },
    ({ food }, a) => { const q = (a.search || '').toLowerCase(), l = food().saved.filter(f => f.name.toLowerCase().includes(q)); return { found: l.length, foods: l.slice(0, a.limit || 50).map(foodView) }; }),
  tool('save_food', 'write', 'Save a food', 'Keep a food in Saved so it can be logged again with log_saved_food. Amounts are for one serving. This does not log it.', foodShape,
    ({ food, setFood }, a) => { const f = food(), item = checked({ ...baseOf(a), id: uid() }); setFood({ ...f, saved: [item, ...f.saved] }); return { saved: foodView(item) }; }),
  tool('update_saved_food', 'write', 'Change a saved food', 'Change a saved food. Only what you give changes. Entries already logged from it stay as they are.', { id: z.string().describe('The saved food id, from list_saved_foods.'), ...optional(foodShape) },
    ({ food, setFood }, a) => { const f = food(), old = findSaved(f, { id: a.id }), item = checked({ ...baseOf(a, perServing(old)), id: old.id }); setFood({ ...f, saved: f.saved.map(s => s.id === old.id ? item : s) }); return { updated: foodView(item) }; }),
  tool('delete_saved_food', 'delete', 'Delete a saved food', 'Remove a food from Saved. Entries already logged from it stay in the log.', { id: z.string().describe('The saved food id, from list_saved_foods.') },
    ({ food, setFood }, a) => { const f = food(), old = findSaved(f, { id: a.id }); setFood({ ...f, saved: f.saved.filter(s => s.id !== old.id) }); return { deleted: foodView(old) }; }),
  tool('log_saved_food', 'write', 'Log a saved food', 'Add one of the saved foods to the food log.',
    { id: z.string().optional().describe('The saved food id, from list_saved_foods.'), name: z.string().optional().describe('Its name, instead of the id.'), servings: z.number().min(0.01).max(100).optional().describe('Default 1.'), meal: zMeal, date: zDate },
    ({ food, setFood }, a) => {
      const f = food(), item = findSaved(f, a), entry = checked({ ...portionOf(item, a.servings || 1), id: uid(), date: day(a.date), meal: a.meal || currentMeal(f.preferences.meal) }, true);
      const next = { ...f, log: [...f.log, entry] }; setFood(next); return { logged: foodView(entry), day: foodDay(next, entry.date) };
    }),
  // ----- goals and settings -----
  tool('get_settings', 'read', 'Get goals and settings', 'The daily calorie and macro goals, the micronutrient targets, the app settings and the workout settings.', {},
    ({ food, work }) => {
      const f = food(), S = work(), p = f.preferences;
      return clean({ goals: macroView(f.goals),
        settings: { ring_shows: p.ring, week_starts_on: p.weekStart, default_meal: p.meal, micronutrient_units: p.units, show_recent_foods: p.showRecent, start_page: p.startPage, reduce_motion: p.reduceMotion, use_sliders: p.sliders, slider_calorie_step: p.calorieStep, slider_gram_step: p.gramStep },
        workout_settings: { autoplay_seconds: S.auto, save_workout_changes_to_plan: S.keep, current_plan_id: S.cur || undefined },
        micronutrient_targets: micros.map(n => ({ name: n.key, unit: n.unit, target: microGoal(f.microGoals, n), changed: microGoal(f.microGoals, n) !== n.dv || undefined })) });
    }),
  tool('set_goals', 'write', 'Set daily goals', 'Set the daily goals for calories and macros. Only what you give changes.',
    Object.fromEntries([['calories', 'kcal'], ['protein', 'grams'], ['carbs', 'grams'], ['fat', 'grams']].map(([k, u]) => [k, z.number().int().min(1).max(99999).optional().describe(`Whole number of ${u} a day.`)])),
    ({ food, setFood }, a) => { const f = food(), goals = { ...f.goals }; for (const [k, v] of [['Calories', a.calories], ['Protein', a.protein], ['Carbs', a.carbs], ['Fat', a.fat]]) if (v !== undefined) goals[k] = v; setFood({ ...f, goals }); return { goals: macroView(goals) }; }),
  tool('set_micronutrient_targets', 'write', 'Set micronutrient targets', 'Set the daily target of vitamins and minerals. A target of null goes back to the recommended US Daily Value.',
    { targets: z.record(z.string(), z.number().positive().max(9.9e7).nullable()).describe(`Target by nutrient name, in that nutrient's unit. Names and units: ${microList}.`) },
    ({ food, setFood }, a) => {
      const f = food(), values = { ...f.microGoals };
      for (const [k, v] of Object.entries(a.targets)) { const key = microKey(k); if (v === null) delete values[key]; else if (validMicroGoal(v)) values[key] = v; else fail(`${v} is not a usable target for ${key}.`); }
      const { microGoals, ...rest } = f, changed = changedMicroGoals(values); setFood({ ...rest, ...(Object.keys(changed).length && { microGoals: changed }) });
      return { targets: Object.keys(a.targets).map(k => { const n = micros.find(n => n.key === microKey(k)); return { name: n.key, unit: n.unit, target: microGoal(changed, n) }; }) };
    }),
  tool('update_settings', 'write', 'Change app settings', 'Change settings of the app. Only what you give changes.',
    { ring_shows: z.enum(choices.ring).optional().describe('What the calorie ring counts.'), week_starts_on: z.enum(choices.weekStart).optional(), default_meal: z.enum(choices.meal).optional().describe('The meal new foods go to. Automatic picks by time of day.'),
      micronutrient_units: z.enum(choices.units).optional(), show_recent_foods: z.boolean().optional(), start_page: z.enum(choices.startPage).optional().describe('The tab the app opens on.'), reduce_motion: z.boolean().optional(),
      use_sliders: z.boolean().optional().describe('Calories, protein, carbs and fat are set with sliders instead of typed.'), slider_calorie_step: z.union(choices.calorieStep.map(n => z.literal(n))).optional().describe('kcal per slider step.'), slider_gram_step: z.union(choices.gramStep.map(n => z.literal(n))).optional().describe('Grams per slider step.'),
      autoplay_seconds: z.number().int().min(5).max(3600).optional().describe('Seconds given to each set when a workout runs on autoplay.'), save_workout_changes_to_plan: z.boolean().optional().describe('After a workout, put the weights and reps that were done into the plan.') },
    ({ food, setFood, setWork }, a) => {
      const f = food(), p = { ...f.preferences };
      for (const [k, v] of [['ring', a.ring_shows], ['weekStart', a.week_starts_on], ['meal', a.default_meal], ['units', a.micronutrient_units], ['showRecent', a.show_recent_foods], ['startPage', a.start_page], ['reduceMotion', a.reduce_motion], ['sliders', a.use_sliders], ['calorieStep', a.slider_calorie_step], ['gramStep', a.slider_gram_step]]) if (v !== undefined) p[k] = v;
      setFood({ ...f, preferences: p });
      if (a.autoplay_seconds !== undefined || a.save_workout_changes_to_plan !== undefined) setWork(S => { if (a.autoplay_seconds !== undefined) S.auto = a.autoplay_seconds; if (a.save_workout_changes_to_plan !== undefined) S.keep = a.save_workout_changes_to_plan; });
      return { changed: Object.keys(a) };
    }),
  // ----- exercises -----
  tool('search_exercises', 'read', 'Search exercises', `Find exercises in the library of ${LIB.filter(e => !e.old).length} and among the custom ones. Searching "joint" lists the basic joint actions (elbow flexion, hip abduction and so on), for a movement that has no exercise of its own. Gives the exact names that plans and workouts use.`,
    { search: z.string().optional().describe('Words from the name, e.g. "incline dumbbell press".'), muscle: z.string().optional().describe(`A main muscle: ${Object.values(MUS).join(', ')}.`), equipment: z.enum(KIT).optional(),
      kind: z.enum(['all', 'custom', 'favorites']).optional(), limit: z.number().int().min(1).max(100).optional().describe('Default 20.') },
    ({ work }, a) => {
      const S = work(), words = (a.search || '').toLowerCase().split(/[\s-]+/).filter(Boolean), m = a.muscle && muscle(a.muscle), u = used(S);
      const l = (a.kind === 'custom' ? S.custom : a.kind === 'favorites' ? all(S).filter(e => S.favs.includes(e.id)) : all(S)).filter(e => (!e.old || u.has(e.id)) && words.every(w => hits(e, w)) && (!m || e.p.includes(m)) && (!a.equipment || e.eq === a.equipment));
      return { found: l.length, exercises: l.slice(0, a.limit || 20).map(exView) };
    }),
  tool('get_exercise', 'read', 'Get an exercise', 'One exercise: how to do it, its notes, the 1 rep max goal, the best lift of the last 3 months and the last times it was done.', { exercise: z.string().describe('Exercise name or id.') },
    ({ work }, a) => {
      const S = work(), e = exOf(S, a.exercise), h = histOf(S, e.id), recent = h.filter(x => x.date >= shift(dateKey(), -90));
      return clean({ ...exView(e), favorite: S.favs.includes(e.id), one_rep_max_goal_kg: S.goals[e.id], best_one_rep_max_kg_last_3_months: round(Math.max(0, ...recent.flatMap(x => x.sets.filter(s => s.t !== 'W').map(rm)))) || undefined,
        notes: (S.notes[e.id] || []).map(n => ({ id: n.id, date: n.d, text: n.t, ...(n.pop && { pops_up_next_session: true }) })), times_done: h.length, last_times: h.slice(0, 5).map(x => ({ workout_id: x.workout_id, date: x.date, sets: x.sets.map(setView) })), video: e.url || undefined, steps: e.how });
    }),
  tool('create_custom_exercise', 'write', 'Create a custom exercise', 'Add an exercise of your own to the library.',
    { name: z.string().min(1).max(100), main_muscle: z.string().describe(`One of: ${Object.values(MUS).join(', ')}.`), other_muscles: z.array(z.string()).max(2).optional(), equipment: z.enum(KIT),
      logged_as: z.enum(Object.values(RTN)).describe('What a set of it records.'), video_link: z.string().max(300).optional().describe('Starts with http:// or https://.'), steps: z.array(z.string().max(1500)).max(30).optional().describe('How to do it, one step each.') },
    ({ setWork, work }, a) => {
      const rt = RTK[a.logged_as], c = { id: 'c-' + wid(), name: a.name.trim(), eq: a.equipment, p: [muscle(a.main_muscle)], s: (a.other_muscles || []).map(muscle), pt: rt === 'c' ? 'Locomotion' : 'Isolation', rt, url: link(a.video_link), how: (a.steps || []).map(s => s.trim()).filter(Boolean) };
      setWork(S => { S.custom.unshift(c); }); return { created: exView(customOf(work(), c.id)) };
    }),
  tool('update_custom_exercise', 'write', 'Change a custom exercise', 'Change a custom exercise. Only what you give changes. Library exercises cannot be changed.',
    { id: z.string().describe('The custom exercise id, from search_exercises.'), name: z.string().min(1).max(100).optional(), main_muscle: z.string().optional(), other_muscles: z.array(z.string()).max(2).optional(), equipment: z.enum(KIT).optional(), video_link: z.string().max(300).optional(), steps: z.array(z.string().max(1500)).max(30).optional() },
    ({ setWork, work }, a) => {
      customOf(work(), a.id); const p = a.main_muscle && [muscle(a.main_muscle)], s = a.other_muscles?.map(muscle), url = a.video_link === undefined ? undefined : link(a.video_link);
      setWork(S => { const c = customOf(S, a.id); if (a.name) c.name = a.name.trim(); if (p) c.p = p; if (s) c.s = s; if (a.equipment) c.eq = a.equipment; if (url !== undefined) c.url = url; if (a.steps) c.how = a.steps.map(x => x.trim()).filter(Boolean); });
      return { updated: exView(customOf(work(), a.id)) };
    }),
  tool('delete_custom_exercise', 'delete', 'Delete a custom exercise', 'Remove a custom exercise. It must not be in a plan or in the running workout. Workouts already logged keep their sets.', { id: z.string().describe('The custom exercise id, from search_exercises.') },
    ({ setWork, work }, a) => {
      const S0 = work(), c = customOf(S0, a.id); if (S0.plans.some(p => p.days.some(d => d.ex.some(e => e.x === c.id))) || S0.run?.ex.some(e => e.x === c.id)) fail('A day in the plans uses this exercise. Take it out of the day first.');
      setWork(S => { S.custom = S.custom.filter(x => x.id !== c.id); S.favs = S.favs.filter(x => x !== c.id); }); return { deleted: c.name };
    }),
  tool('add_exercise_note', 'write', 'Add a note to an exercise', 'Write a note on an exercise, such as a seat setting or a cue.', { exercise: z.string().describe('Exercise name or id.'), text: z.string().min(1).max(300), date: zDate, pop_up_next_session: z.boolean().optional().describe('Show the note by itself, once, when the next workout started after now reaches this exercise. Default false.') },
    ({ setWork, work }, a) => { const e = exOf(work(), a.exercise), t = a.text.trim(); if (!t) fail('Write some text for the note.'); const n = { id: wid(), d: day(a.date), t, at: Date.now(), ...(a.pop_up_next_session && { pop: true }) }; setWork(S => { const l = S.notes[e.id] ??= []; l.unshift(n); l.sort((x, y) => y.d.localeCompare(x.d)); }); return { exercise: e.name, note: { id: n.id, date: n.d, text: n.t, ...(n.pop && { pops_up_next_session: true }) } }; }),
  tool('delete_exercise_note', 'delete', 'Delete an exercise note', 'Remove one note from an exercise.', { exercise: z.string().describe('Exercise name or id.'), note_id: z.string().describe('The note id, from get_exercise.') },
    ({ setWork, work }, a) => { const S0 = work(), e = exOf(S0, a.exercise); if (!(S0.notes[e.id] || []).some(n => n.id === a.note_id)) fail('This exercise has no note with that id. Use get_exercise to find it.'); setWork(S => { S.notes[e.id] = S.notes[e.id].filter(n => n.id !== a.note_id); if (!S.notes[e.id].length) delete S.notes[e.id]; }); return { deleted: a.note_id }; }),
  tool('set_exercise_goal', 'write', 'Set a 1 rep max goal', 'Set or clear the 1 rep max goal of an exercise.', { exercise: z.string().describe('Exercise name or id.'), one_rep_max_kg: z.number().positive().max(99999).nullable().describe('null clears the goal.') },
    ({ setWork, work }, a) => { const e = exOf(work(), a.exercise); setWork(S => { if (a.one_rep_max_kg === null) delete S.goals[e.id]; else S.goals[e.id] = a.one_rep_max_kg; }); return { exercise: e.name, one_rep_max_goal_kg: a.one_rep_max_kg }; }),
  tool('set_favorite_exercise', 'write', 'Mark a favorite exercise', 'Add an exercise to the favorites, or take it out.', { exercise: z.string().describe('Exercise name or id.'), favorite: z.boolean() },
    ({ setWork, work }, a) => { const e = exOf(work(), a.exercise); setWork(S => { S.favs = S.favs.filter(x => x !== e.id); if (a.favorite) S.favs.unshift(e.id); }); return { exercise: e.name, favorite: a.favorite }; }),
  tool('set_available_weights', 'write', 'Set the weights you have', 'Say which weights exist for a kind of equipment, so the app offers only those. An empty list goes back to the standard set.', { equipment: z.enum(KIT.filter(k => k !== 'Body weight')), weights_kg: z.array(z.number().positive().max(99999)).max(300) },
    ({ setWork }, a) => { const l = [...new Set(a.weights_kg)].sort((x, y) => x - y); setWork(S => { if (l.length) S.weights[a.equipment] = { all: l, on: l }; else delete S.weights[a.equipment]; }); return { equipment: a.equipment, weights_kg: l.length ? l : 'standard set' }; }),
  // ----- plans -----
  tool('list_plans', 'read', 'List workout plans', 'All workout plans with their days and exercise names. The current plan is the one the Workout tab shows.', {}, ({ work }) => { const S = work(); return { plans: S.plans.map(p => planView(S, p)) }; }),
  tool('get_plan', 'read', 'Get a workout plan', 'One plan with every day, exercise and set.', { plan_id: z.string().optional().describe('Leave out for the current plan.') }, ({ work }, a) => { const S = work(); return planView(S, planOf(S, a.plan_id), true); }),
  tool('create_plan', 'write', 'Create a workout plan', 'Make a new workout plan, with its days and exercises if you give them. It becomes the current plan unless a workout is running.',
    { name: z.string().min(1).max(80), type: z.enum(['weekly', 'numbered_days']).optional().describe('weekly: days belong to weekdays. numbered_days: Day 1, Day 2, in order. Default weekly.'), goal: z.enum(GOALS).optional(), level: z.enum(LEVELS).optional(), note: z.string().max(600).optional(), days: z.array(zDay).max(30).optional() },
    ({ setWork, work }, a) => {
      const S0 = work(), p = { id: wid(), name: a.name.trim(), type: a.type === 'numbered_days' ? 'num' : 'week', goal: a.goal || GOALS[0], level: a.level || LEVELS[0], note: (a.note || '').trim(), days: (a.days || []).map(d => dayOf(S0, d)) };
      setWork(S => { S.plans.push(p); if (!S.run) { S.cur = p.id; S.sel = null; } }); const S = work();
      return { created: planView(S, planOf(S, p.id), true), ...(S.cur !== p.id && { note: 'A workout is running, so the current plan was left as it is.' }) };
    }),
  tool('update_plan', 'write', 'Change a workout plan', 'Change the name, type, goal, level or note of a plan. Days are changed with add_plan_day, update_plan_day and delete_plan_day.',
    { plan_id: z.string().optional().describe('Leave out for the current plan.'), name: z.string().min(1).max(80).optional(), type: z.enum(['weekly', 'numbered_days']).optional(), goal: z.enum(GOALS).optional(), level: z.enum(LEVELS).optional(), note: z.string().max(600).optional() },
    ({ setWork, work }, a) => { const id = planOf(work(), a.plan_id).id; setWork(S => { const p = planOf(S, id); if (a.name) p.name = a.name.trim(); if (a.type) p.type = a.type === 'numbered_days' ? 'num' : 'week'; if (a.goal) p.goal = a.goal; if (a.level) p.level = a.level; if (a.note !== undefined) p.note = a.note.trim(); }); const S = work(); return { updated: planView(S, planOf(S, id)) }; }),
  tool('delete_plan', 'delete', 'Delete a workout plan', 'Delete a plan and its days. Workouts already logged stay in the history.', { plan_id: z.string().describe('The plan id, from list_plans.') },
    ({ setWork, work }, a) => { const S0 = work(), p = planOf(S0, a.plan_id); if (S0.run?.plan === p.id) fail('End the running workout before you delete this plan.'); setWork(S => { S.plans = S.plans.filter(x => x.id !== p.id); if (S.cur === p.id) { S.cur = S.plans[0]?.id || null; S.sel = null; } }); const S = work(); return { deleted: p.name, current_plan: S.plans.find(x => x.id === S.cur)?.name || null }; }),
  tool('set_current_plan', 'write', 'Choose the current plan', 'Make a plan the one the Workout tab shows.', { plan_id: z.string().describe('The plan id, from list_plans.') },
    ({ setWork, work }, a) => { const S0 = work(), p = planOf(S0, a.plan_id); if (S0.run && p.id !== S0.cur) fail('End the running workout before you change plans.'); setWork(S => { if (S.cur !== p.id) { S.cur = p.id; S.sel = null; } }); return { current_plan: p.name }; }),
  tool('add_plan_day', 'write', 'Add a day to a plan', 'Add a training day or a rest day to a plan.', { plan_id: z.string().optional().describe('Leave out for the current plan.'), day: zDay },
    ({ setWork, work }, a) => { const S0 = work(), id = planOf(S0, a.plan_id).id, d = dayOf(S0, a.day); setWork(S => { planOf(S, id).days.push(d); }); const S = work(); return { added: dayView(S, dayIn(planOf(S, id), d.id), true) }; }),
  tool('update_plan_day', 'write', 'Change a day of a plan', 'Change a day of a plan. Only what you give changes. Giving exercises replaces the whole list of that day.',
    { plan_id: z.string().optional().describe('Leave out for the current plan.'), day_id: z.string().describe('The day id, from get_plan.'), name: z.string().min(1).max(80).optional(), weekday: zWeekday, rest_day: z.boolean().optional(), exercises: z.array(zEx).max(40).optional() },
    ({ setWork, work }, a) => {
      const S0 = work(), id = planOf(S0, a.plan_id).id; dayIn(planOf(S0, id), a.day_id); if (S0.run?.day === a.day_id && (a.exercises || a.rest_day)) fail('End the workout first, then change the exercises of this day.');
      const ex = a.exercises && planEx(S0, a.exercises);
      setWork(S => { const d = dayIn(planOf(S, id), a.day_id); if (a.name) d.name = a.name.trim(); if (a.weekday !== undefined) d.day = a.weekday ? weekdays.indexOf(a.weekday) : null; if (ex) d.ex = ex; if (a.rest_day !== undefined) { if (a.rest_day) { d.rest = true; d.ex = []; } else delete d.rest; } });
      const S = work(); return { updated: dayView(S, dayIn(planOf(S, id), a.day_id), true) };
    }),
  tool('delete_plan_day', 'delete', 'Delete a day of a plan', 'Remove a day from a plan. Workouts already logged stay in the history.', { plan_id: z.string().optional().describe('Leave out for the current plan.'), day_id: z.string().describe('The day id, from get_plan.') },
    ({ setWork, work }, a) => { const S0 = work(), id = planOf(S0, a.plan_id).id, d = dayIn(planOf(S0, id), a.day_id); if (S0.run?.day === d.id) fail('End the workout first, then delete this day.'); setWork(S => { const p = planOf(S, id); p.days = p.days.filter(x => x.id !== d.id); if (S.sel === d.id) S.sel = null; }); return { deleted: d.name }; }),
  // ----- logged workouts -----
  tool('list_workouts', 'read', 'List logged workouts', 'The workouts in the history, newest first.', { from: zDate.describe('First day, YYYY-MM-DD.'), to: zDate.describe('Last day, YYYY-MM-DD.'), limit: z.number().int().min(1).max(200).optional().describe('Default 20.') },
    ({ work }, a) => { const S = work(), from = a.from ? day(a.from) : '', to = a.to ? day(a.to) : '9999'; const l = S.log.filter(x => x.date >= from && x.date <= to).sort((x, y) => y.date.localeCompare(x.date) || (y.at || 0) - (x.at || 0)); return { found: l.length, workouts: l.slice(0, a.limit || 20).map(x => logView(S, x)) }; }),
  tool('get_workout', 'read', 'Get a logged workout', 'One workout of the history with every set.', { workout_id: z.string().describe('The workout id, from list_workouts.') }, ({ work }, a) => { const S = work(); return logView(S, logOf(S, a.workout_id), true); }),
  tool('log_workout', 'write', 'Log a workout', 'Put a finished workout into the history, with the sets that were done.',
    { name: z.string().max(80).optional().describe('Default "Workout".'), date: zDate, start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().describe('When it started, as HH:MM in 24 hour time.'), minutes: z.number().min(0).max(1440).optional().describe('How long it took.'), exercises: z.array(zEx).min(1).max(40) },
    ({ setWork, work }, a) => {
      const S0 = work(), d = day(a.date), ex = loggedEx(S0, a.exercises); let at = a.start_time || d !== dateKey() ? new Date(`${d}T${a.start_time || '12:00'}:00`).getTime() : Date.now();
      while (S0.log.some(l => l.id === runId(at)) || S0.run?.start === at) at++;
      const l = { id: runId(at), plan: null, day: null, date: d, at, name: (a.name || '').trim() || 'Workout', dur: Math.round((a.minutes || 0) * 60), ex };
      setWork(S => { S.log.push(l); }); const S = work(); return { logged: logView(S, logOf(S, l.id), true) };
    }),
  tool('update_workout', 'write', 'Change a logged workout', 'Change a workout of the history. Only what you give changes. Giving exercises replaces all of its exercises and sets.',
    { workout_id: z.string().describe('The workout id, from list_workouts.'), name: z.string().min(1).max(80).optional(), date: zDate, minutes: z.number().min(0).max(1440).optional(), exercises: z.array(zEx).min(1).max(40).optional() },
    ({ setWork, work }, a) => { const S0 = work(); logOf(S0, a.workout_id); const ex = a.exercises && loggedEx(S0, a.exercises), d = a.date && day(a.date); setWork(S => { const l = logOf(S, a.workout_id); if (a.name) l.name = a.name.trim(); if (d) l.date = d; if (a.minutes !== undefined) l.dur = Math.round(a.minutes * 60); if (ex) l.ex = ex; }); const S = work(); return { updated: logView(S, logOf(S, a.workout_id), true) }; }),
  tool('delete_workout', 'delete', 'Delete a logged workout', 'Remove a workout from the history.', { workout_id: z.string().describe('The workout id, from list_workouts.') },
    ({ setWork, work }, a) => { const S0 = work(), l = logOf(S0, a.workout_id); setWork(S => { S.log = S.log.filter(x => x.id !== l.id); }); return { deleted: logView(S0, l) }; }),
  // ----- the running workout -----
  tool('get_active_workout', 'read', 'Get the running workout', 'The workout that is running now, with the sets done so far. Empty when none is running.', {}, ({ work }) => { const S = work(); return { running: runView(S, S.run) || null }; }),
  tool('start_workout', 'write', 'Start a workout', 'Start a workout now, from a day of a plan or from a list of exercises. It shows as running in the app. Only one workout can run at a time.',
    { day_id: z.string().optional().describe('A day of a plan, from get_plan.'), plan_id: z.string().optional().describe('The plan of that day. Leave out for the current plan.'), name: z.string().max(80).optional(), exercises: z.array(zEx).min(1).max(40).optional().describe('Instead of a plan day.') },
    ({ setWork, work }, a) => {
      const S0 = work(); if (S0.run) fail(`"${S0.run.name}" is already running. Finish or discard it first.`); let run;
      if (a.day_id) { const p = planOf(S0, a.plan_id), d = dayIn(p, a.day_id); if (!d.ex.length) fail('This day has no exercises.'); run = { day: d.id, plan: p.id, name: a.name?.trim() || `${d.name} Workout`, ex: structuredClone(d.ex) }; }
      else if (a.exercises) run = { day: null, plan: null, name: a.name?.trim() || 'Workout', ex: planEx(S0, a.exercises) };
      else fail('Give a day_id or a list of exercises.');
      setWork(S => { S.run = { ...run, start: Date.now(), i: 0, auto: false }; }); const S = work(); return { started: runView(S, S.run) };
    }),
  tool('log_workout_set', 'write', 'Log a set of the running workout', 'Mark the next set of an exercise of the running workout as done, with the numbers that were lifted. Numbers left out stay as planned.',
    { exercise: z.union([z.number().int().min(1), z.string()]).optional().describe('Position in the workout (1 is the first) or the exercise name. Leave out for the current exercise.'), weight_kg: z.number().min(0).max(99999).optional(), reps: z.number().min(0).max(99999).optional(), seconds: z.number().min(0).max(99999).optional(), minutes: z.number().min(0).max(99999).optional(), km: z.number().min(0).max(99999).optional(), kcal: z.number().min(0).max(99999).optional() },
    ({ setWork, work }, a) => {
      const S0 = work(), r0 = S0.run || fail('No workout is running. Use start_workout, or log_workout for one that is already over.');
      const i = a.exercise === undefined ? r0.i : typeof a.exercise === 'number' ? a.exercise - 1 : r0.ex.findIndex(e => e.x === exOf(S0, a.exercise).id);
      if (!r0.ex[i]) fail('The running workout has no such exercise. Use get_active_workout to see it.'); if (!r0.ex[i].sets.some(s => !s.done)) fail(`Every set of ${nameOf(S0, r0.ex[i].x)} is already done.`);
      setWork(S => {
        const r = S.run, e = r.ex[i], j = e.sets.findIndex(s => !s.done), s = e.sets[j];
        for (const [k, v] of [['w', a.weight_kg], ['r', a.reps], ['s', a.seconds], ['m', a.minutes], ['km', a.km], ['kc', a.kcal]]) if (v !== undefined) s[k] = v;
        s.done = true; r.i = i; r.work = null; r.rest = s.rest > 0 ? { until: Date.now() + s.rest * 1000, total: s.rest, from: e.id, j } : null;
        if (!e.sets.some(q => !q.done)) { const next = [...r.ex.keys()].map(k => (i + 1 + k) % r.ex.length).find(k => r.ex[k].sets.some(q => !q.done)); if (next !== undefined) r.i = next; }
      });
      const S = work(); return { running: runView(S, S.run) };
    }),
  tool('finish_workout', 'write', 'Finish the running workout', 'End the running workout and save the sets that were done to the history.', {},
    ({ setWork, work }) => {
      const S0 = work(), r0 = S0.run || fail('No workout is running.'); if (!r0.ex.some(e => e.sets.some(s => s.done))) fail('No set is done yet. Log a set first, or use discard_workout.'); const id = runId(r0.start);
      setWork(S => {
        const r = S.run, strip = ({ done, ...s }) => s; S.log = S.log.filter(l => l.id !== id);
        S.log.push({ id, plan: r.plan ?? null, day: r.day ?? null, date: dateKey(new Date(r.start)), at: r.start, name: r.name.trim() || 'Workout', dur: Math.round((Date.now() - r.start) / 1000), ex: r.ex.map(e => ({ x: e.x, sets: e.sets.filter(s => s.done).map(strip) })).filter(e => e.sets.length) });
        if (S.keep) S.plans.find(p => p.id === r.plan)?.days.find(q => q.id === r.day)?.ex.forEach(e => { const n = r.ex.find(q => q.id === e.id && q.x === e.x); if (n && n.sets.some(s => s.done)) e.sets = n.sets.map(strip); });
        S.run = null;
      });
      const S = work(); return { saved: logView(S, logOf(S, id), true) };
    }),
  tool('discard_workout', 'delete', 'Discard the running workout', 'Stop the running workout without saving it. The sets logged in it are lost.', {},
    ({ setWork, work }) => { const r = work().run || fail('No workout is running.'); setWork(S => { S.run = null; }); return { discarded: r.name }; }),
  // ----- backup -----
  tool('export_backup', 'read', 'Export a backup file', 'Write everything (food log, saved foods, goals, settings, plans and workouts) to a backup file on this computer. The app can restore it under Settings, Data & privacy.', {},
    ({ food, work, backup }) => { const f = food(), S = work(), file = backup(`Graphite-${dateKey()}.json`, makeBackup(f, S)); return { file, food_entries: f.log.length, saved_foods: f.saved.length, plans: S.plans.length, workouts: S.log.length }; })
];
export const instructions = 'Graphite is the user\'s own calorie and workout tracker. These tools read and change it, and the app on their phone or computer shows each change within a moment. '
  + 'Days are YYYY-MM-DD in the user\'s local time and default to today. Food amounts are kcal and grams for one serving; weights are kg. '
  + 'Before changing or deleting something, find its id with the matching get or list tool. Exercises are named exactly as search_exercises gives them.';
