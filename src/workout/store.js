import { store } from '../native.js';
// Where the workout tab saves, and the check every saved or restored copy goes through. No page access in here.
export const workoutKey = 'graphite.workout.v1';
export const GOALS = ['Maintaining', 'Bulking', 'Cutting', 'Build Strength'], LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const MUS = { chest: 'Chest', abs: 'Abs', obliques: 'Obliques', lats: 'Lats', traps: 'Traps', rotatorcuff: 'Rotator Cuff', lowerback: 'Lower Back', neck: 'Neck', shoulders: 'Shoulders', reardelts: 'Rear Delts', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', glutes: 'Glutes', abductors: 'Outer Hips', quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Inner Thighs', calves: 'Calves', shins: 'Shins' };
export const GROUPS = [['Back', ['lats', 'traps', 'rotatorcuff', 'lowerback', 'neck']], ['Chest', ['chest']], ['Shoulders', ['shoulders', 'reardelts']], ['Triceps', ['triceps']], ['Biceps', ['biceps']], ['Abs', ['abs', 'obliques']], ['Forearms', ['forearms']], ['Glutes', ['glutes', 'abductors']], ['Upper Leg', ['quads', 'hamstrings', 'adductors']], ['Lower Leg', ['calves', 'shins']]];
export const EQUIP = [['Free weights', ['Barbell', 'Dumbbell', 'Kettlebell', 'EZ bar']], ['Machines', ['Machine', 'Cable']], ['Small kit', ['Bands', 'Medicine ball', 'Exercise ball', 'Foam roller', 'Other']]];
export const PATTERNS = ['Squat / Lunge Pattern', 'Hinge Pattern', 'Horizontal Push', 'Vertical Push', 'Horizontal Pull', 'Vertical Pull', 'Rotate / Twist', 'Anti-Rotate', 'Locomotion', 'Jump / Land', 'Olympic Lift', 'Isolation', 'Joint Action', 'Stretch / Mobility'];
export const RT = [['wr', 'Weight and Reps'], ['r', 'Reps'], ['rd', 'Reps and Duration'], ['wd', 'Weight and Duration'], ['d', 'Duration'], ['c', 'Duration-based Cardio', 'with distance and kcal']];
// A saved workout takes its id from when it started, so ending the same one twice can never log it twice.
export const runId = start => 'w' + start;
// The time of the last logged set. Workouts started before 0.35 did not keep it, so there it is worked out from the sets.
const lastSet = r => r.last ?? r.start + r.ex.flatMap(e => e.sets).filter(s => s.done).reduce((a, s) => a + ((s.m || 0) * 60 + (s.s || 40) + (s.rest || 0)) * 1000, 0);
// A workout nobody logged a set in for four hours is over. It ended with its last set, not when somebody noticed.
export const over = (r, now = Date.now()) => !!r && now - lastSet(r) >= 4 * 36e5;
export const endOf = (r, now = Date.now()) => over(r, now) ? lastSet(r) : now;
export const blankWorkout = () => ({ v: 1, plans: [], cur: null, sel: null, log: [], notes: {}, goals: {}, favs: [], custom: [], weights: {}, run: null, auto: 45, keep: true });

// ---------- checking ----------
// A broken shape throws. A small odd value (a goal name, a number) falls back, so one bad field never costs the whole log.
const need = ok => { if (!ok) throw new Error('This is not valid workout data.'); };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x, fn) => { need(Array.isArray(x)); return x.map(fn); }, map = (x, fn) => { need(isObj(x)); return Object.fromEntries(Object.entries(x).map(([k, v]) => [str(k, 120), fn(v, k)])); };
const str = (x, max) => { need(typeof x === 'string'); return x.slice(0, max); }, id = x => { need(typeof x === 'string' && /^[\w-]{1,60}$/.test(x)); return x; }, link = x => x == null ? null : id(x);
const num = (x, max = 99999) => typeof x === 'number' && x >= 0 ? Math.min(x, max) : undefined, one = (x, l) => l.includes(x) ? x : l[0];
const whole = (x, max) => Math.round(num(x, max) ?? 0), opt = o => Object.fromEntries(Object.entries(o).filter(e => e[1] !== undefined));
const date = x => { need(typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !isNaN(new Date(x + 'T12:00'))); return x; };
const set = s => { need(isObj(s)); return opt({ t: ['N', 'W', 'D', 'F'].includes(s.t) ? s.t : undefined, w: num(s.w), r: num(s.r), s: num(s.s), m: num(s.m), km: num(s.km), kc: num(s.kc), rest: num(s.rest), iv: num(s.iv), done: s.done === true || undefined }); };
const sets = x => { const l = list(x, set); need(l.length); return l; };
const exercise = e => { need(isObj(e)); return opt({ id: id(e.id), x: str(e.x, 120), sets: sets(e.sets), ss: e.ss === true || undefined, add: e.add === true || undefined }); };
const day = d => { need(isObj(d)); return opt({ id: id(d.id), name: str(d.name, 80), day: Number.isInteger(d.day) && d.day >= 0 && d.day < 7 ? d.day : null, ex: list(d.ex, exercise), rest: d.rest === true || undefined }); };
const plan = p => { need(isObj(p)); return { id: id(p.id), name: str(p.name, 80), type: one(p.type, ['week', 'num']), goal: one(p.goal, GOALS), level: one(p.level, LEVELS), note: str(p.note ?? '', 600), days: list(p.days, day) }; };
const logged = l => { need(isObj(l)); return { id: id(l.id), plan: link(l.plan), day: link(l.day), date: date(l.date), at: num(l.at, 1e14) ?? 0, name: str(l.name, 80), dur: whole(l.dur, 1e9), ex: list(l.ex, e => { need(isObj(e)); return { x: str(e.x, 120), sets: sets(e.sets) }; }) }; };
const kit = ['Body weight', ...EQUIP.flatMap(e => e[1])];
// Middle Back was a muscle until the back was split into its own muscles.
const muscles = l => [...new Set(list(l, m => m === 'midback' ? 'traps' : m))].filter(m => Object.hasOwn(MUS, m));
// An exercise from a plan file that the app did not recognise has no muscles.
const own = c => { need(isObj(c)); const p = muscles(c.p); return { id: id(c.id), name: str(c.name, 100), eq: kit.includes(c.eq) ? c.eq : 'Other', p, s: muscles(c.s ?? []).filter(m => !p.includes(m)), pt: PATTERNS.includes(c.pt) ? c.pt : 'Isolation', rt: one(c.rt, RT.map(r => r[0])), url: typeof c.url === 'string' && /^https?:\/\/\S+\.\S+/i.test(c.url) ? c.url.slice(0, 300) : '', how: list(c.how ?? [], x => str(x, 1500)) }; };
const until = q => isObj(q) && num(q.until, 1e14) && num(q.total) ? { until: q.until, total: num(q.total) } : null;
function running(r) {
  if (r == null) return null; need(isObj(r)); const ex = list(r.ex, exercise); if (!ex.length) return null; const rest = until(r.rest);
  return opt({ day: link(r.day), plan: link(r.plan), name: str(r.name, 80), start: num(r.start, 1e14) ?? Date.now(), last: num(r.last, 1e14), i: Math.min(whole(r.i, 999), ex.length - 1), ex, auto: r.auto === true, work: until(r.work), rest: rest && opt({ ...rest, from: link(r.rest.from), j: whole(r.rest.j, 999) }), norest: r.norest === true || undefined });
}
// What a finished workout changes in its plan: the sets that were done, and the exercises that were added on the way (add).
export function intoPlan(S, r) {
  const l = S.plans.find(p => p.id === r.plan)?.days.find(d => d.id === r.day)?.ex, plain = e => e.sets.map(({ done, ...s }) => s); if (!l) return;
  for (const e of l) { const n = r.ex.find(q => q.id === e.id && q.x === e.x); if (n?.sets.some(s => s.done)) e.sets = plain(n); }
  const at = id => l.findIndex(e => e.id === id);
  r.ex.forEach((e, i) => {
    if (!e.add || at(e.id) >= 0) return;
    // It goes behind the exercise it followed. A superset of the plan is only opened for one that was linked to it.
    const before = r.ex.slice(0, i).findLast(q => at(q.id) >= 0), linked = r.ex[i - 1]?.ss && r.ex[i - 1] === before; let to = before ? at(before.id) + 1 : 0;
    if (!linked) while (l[to - 1]?.ss) to++;
    const next = r.ex[i + 1], ss = linked && l[to - 1].ss || e.ss && (next?.add || next?.id === l[to]?.id); if (linked) l[to - 1].ss = true;
    l.splice(to, 0, { id: e.id, x: e.x, sets: plain(e), ...(ss && { ss }) });
  });
  if (l.length) delete l.at(-1).ss;
}
// at: when the note was written. pop: it pops up in every workout started after that. seen: the start of the last workout it was closed in.
// Older notes have none of the three.
const note = n => { need(isObj(n)); const at = num(n.at, 1e14) || undefined; const pop = n.pop === true && at ? true : undefined; return opt({ id: id(n.id), d: date(n.d), t: str(n.t, 300), at, pop, seen: pop && num(n.seen, 1e14) || undefined }); };
export const waiting = (S, x, r = S.run) => r ? (S.notes[x] || []).filter(n => n.pop && n.at < r.start && n.seen !== r.start) : [];
export function validWorkout(x) {
  need(isObj(x) && x.v === 1); const b = blankWorkout(), w = { ...b, ...x }, weights = l => list(l, v => num(v)).filter(v => v > 0);
  return {
    v: 1, plans: list(w.plans, plan), cur: link(w.cur), sel: link(w.sel), log: list(w.log, logged),
    notes: map(w.notes, l => list(l, note)), goals: opt(map(w.goals, g => num(g) || undefined)), favs: list(w.favs, f => str(f, 120)), custom: list(w.custom, own),
    weights: Object.fromEntries(Object.entries(map(w.weights, g => { need(isObj(g)); return { all: weights(g.all), on: weights(g.on) }; })).filter(([k, g]) => kit.includes(k) && g.on.length)),
    run: running(w.run), auto: Math.min(3600, Math.max(5, whole(w.auto, 3600) || b.auto)), keep: true // it was a setting up to 0.28, and those versions still read it
  };
}
// One part that fails the check must not cost the rest: what still passes on its own, and the parts that do not.
function sort(x) {
  const src = isObj(x) ? x : {}, good = blankWorkout(), bad = {}, ok = part => { try { return !!validWorkout({ ...blankWorkout(), ...part }); } catch { return false; } };
  const split = (l, fits, put) => { const no = l.filter(v => !fits(v)); if (no.length) put(bad, no); if (no.length < l.length || !l.length) put(good, l.filter(v => !no.includes(v))); };
  for (const [k, v] of Object.entries(src)) {
    if (['plans', 'log', 'favs', 'custom'].includes(k) && Array.isArray(v)) split(v, i => ok({ [k]: [i] }), (to, l) => { to[k] = l; });
    else if (k === 'notes' && isObj(v)) for (const [name, l] of Object.entries(v)) split(Array.isArray(l) ? l : [l], n => ok({ notes: { [name]: [n] } }), (to, some) => { (to.notes ??= {})[name] = some; });
    else if (['goals', 'weights'].includes(k) && isObj(v)) for (const [name, g] of Object.entries(v)) (ok({ [k]: { [name]: g } }) ? good : bad[k] ? bad : Object.assign(bad, { [k]: {} }))[k][name] = g;
    else if (k !== 'v' && k in good && ok({ [k]: v })) good[k] = v; else bad[k] = v;
  }
  return [validWorkout(good), bad];
}
export function workoutFrom(raw) { if (!raw) return blankWorkout(); let x = null; try { x = JSON.parse(raw); return validWorkout(x); } catch { return sort(x)[0]; } }
// Data that fails the check is copied to its own key first, because the next save replaces it.
export let damaged = '';
export function readWorkout() {
  damaged = ''; let raw; try { raw = store.getItem(workoutKey); } catch { return blankWorkout(); }
  let x = null; try { return raw ? validWorkout(x = JSON.parse(raw)) : blankWorkout(); } catch { /* see below */ }
  const [good, bad] = sort(x), aside = text => { try { store.setItem(workoutKey + '.damaged', text); return true; } catch { return false; } }, some = JSON.stringify(good) !== JSON.stringify(blankWorkout());
  // The notes of the second copy still name what is left out here. They must not make it look deleted.
  try { store.removeItem(workoutKey + '.sync'); } catch { /* storage is gone */ }
  let kept = aside(raw);
  // No room for a second copy of everything: only the parts that could not be read. With nothing readable the original itself moves aside.
  if (!kept && some) kept = aside(JSON.stringify(bad));
  else if (!kept) try { store.removeItem(workoutKey); kept = aside(raw); if (!kept) store.setItem(workoutKey, raw); } catch { /* storage is gone */ }
  if (kept && some) try { store.setItem(workoutKey, JSON.stringify(good)); } catch { /* the next save does it */ }
  damaged = kept ? 'kept' : 'lost'; return good;
}
