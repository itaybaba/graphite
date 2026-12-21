// Saved data, dates and the training maths. Markup is in ui.js, taps and typing in app.js.
import css from './workout.css';
import { EX } from './exercises.js';
import { RETIRED } from './retired.js';
import { readWorkout, GOALS, LEVELS, MUS, EQUIP, PATTERNS, RT } from './store.js';
export { GOALS, LEVELS, MUS, EQUIP, PATTERNS, RT };

// ---------- the page ----------
// One lasting element with its own shadow root. Styles, ids and listeners stay inside it, and wrap takes the place of <body>.
export const host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
host.className = 'workout-host'; root.innerHTML = `<style></style><div id="wrap"><svg id="defs" aria-hidden="true" width="0" height="0"></svg><div id="main"></div><div id="bar"></div>
<dialog id="dlg" aria-labelledby="dt"><div id="dh"></div><div id="body"></div><div id="df"></div></dialog><dialog id="sht"></dialog><div id="toast" role="status" hidden></div></div>`;
root.firstChild.textContent = css;
export const wrap = root.getElementById('wrap');
export const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const uid = () => Math.random().toString(36).slice(2, 10), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), clone = x => structuredClone(x);
const nf = new Intl.NumberFormat('en-US'), dfs = [0, 1].map(y => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(y && { year: 'numeric' }) })); // made once: toLocaleString builds one per call
export const num = (x, d = 1) => nf.format(+(+x || 0).toFixed(d)), val = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return x > 0 ? Math.min(x, 99999) : 0; };
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- dates ----------
export const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => keyOf(new Date()), dateOf = k => new Date(k + 'T12:00'), shift = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const gap = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5), md = (k, y = 1) => dfs[y ? 1 : 0].format(dateOf(k));
export const ago = k => { const n = gap(k, today()); return n <= 0 ? 'Today' : n < 14 ? `${n}d ago` : n < 60 ? `${Math.floor(n / 7)}w ago` : `${Math.floor(n / 30)}mo ago`; };
export const clock = (s, h) => { s = Math.max(0, Math.round(s)); const p = x => String(x).padStart(2, '0'), H = Math.floor(s / 3600); return (h || H ? p(H) + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---------- exercises and muscles ----------
// The steps of all the library's exercises are two thirds of the app's size. The build keeps them outside the code, as text that is read
// the first time a guide is opened.
let steps = null; const stepsOf = i => (steps ??= JSON.parse(document.getElementById('graphite-steps')?.textContent || '[]'))[i] || [];
// A retired exercise (old) keeps its entry, so whatever names it still shows it in full. The picker only lists it to someone who uses it.
const OLD = new Set(RETIRED);
export const LIB = EX.map((e, i) => ({ id: e[0], name: e[0].replace(' - Medium Grip', ''), eq: e[1], p: e[2], s: e[3], pt: e[4], rt: e[5], old: OLD.has(e[0]) || undefined, get how() { return e[6] || stepsOf(i); } })), BYID = new Map(LIB.map(e => [e.id, e]));
export const inUse = () => new Set([...S.favs, ...S.log.flatMap(l => l.ex.map(e => e.x)), ...S.plans.flatMap(p => p.days.flatMap(d => d.ex.map(e => e.x))), ...(S.run?.ex || []).map(e => e.x)]);
// A search word matches the name or the equipment. "Joint" or "action" also finds the joint actions.
export const hits = (e, w) => e.name.toLowerCase().includes(w) || e.eq.toLowerCase().includes(w) || e.pt === 'Joint Action' && 'joint action'.includes(w);
export const ex = id => BYID.get(id) || S.custom.find(c => c.id === id) || { id, name: 'Deleted exercise', eq: 'Other', p: [], s: [], pt: 'Isolation', rt: 'wr', how: [], gone: true };
export const GROUPS = [['Back', ['lats', 'midback', 'traps', 'lowerback', 'neck']], ['Chest', ['chest']], ['Shoulders', ['shoulders']], ['Triceps', ['triceps']], ['Biceps', ['biceps']], ['Abs', ['abs', 'obliques']], ['Forearms', ['forearms']], ['Glutes', ['glutes', 'abductors']], ['Upper Leg', ['quads', 'hamstrings', 'adductors']], ['Lower Leg', ['calves', 'shins']]];
export const groupOf = m => GROUPS.find(g => g[1].includes(m))?.[0] || '';
export const COLS = { wr: [['w', 'Kg', 'kg'], ['r', 'Reps', 'reps']], r: [['r', 'Reps', 'reps']], rd: [['r', 'Reps', 'reps'], ['s', 'Sec', 'sec']], d: [['s', 'Sec', 'sec']], c: [['m', 'Min', 'min'], ['km', 'Km', 'km'], ['kc', 'Kcal', 'kcal']] };
export const TYPES = { N: 'Working', W: 'Warm-up', D: 'Drop', F: 'Failure' };
export const cols = x => COLS[ex(x).rt] || COLS.wr;
export const label = (x, t) => cols(x).filter(([k], i) => !i || t[k]).map(([k, , u]) => `${num(t[k], 2)} ${u}`).join(' x ');
// Share of the work each muscle gets: a main muscle counts 1 per set and a helper 0.35. Warm-ups, cardio and stretches are left out.
export function share(list) {
  const t = {}; let sum = 0; const add = (m, n) => { t[m] = (t[m] || 0) + n; sum += n; };
  for (const { x, n } of list) { const e = ex(x); if (!n || e.rt === 'c' || e.pt === 'Stretch / Mobility') continue; e.p.forEach(m => add(m, n)); e.s.forEach(m => add(m, n * .35)); }
  for (const m in t) t[m] = t[m] / sum * 100; return t;
}
export const count = l => l.map(e => ({ x: e.x, n: e.sets.filter(s => s.t !== 'W').length }));
export const groupShare = t => GROUPS.map(([n, ms]) => ({ n, ms: ms.filter(m => t[m]), v: ms.reduce((a, m) => a + (t[m] || 0), 0) })).filter(g => g.v > 0).sort((a, b) => b.v - a.v);
export const levels = t => { const top = Math.max(0, ...Object.values(t)); return Object.fromEntries(Object.entries(t).map(([m, v]) => [m, v >= top * .55 ? 3 : v >= top * .25 ? 2 : 1])); };
export const exLevels = e => Object.fromEntries([...e.s.map(m => [m, 1]), ...e.p.map(m => [m, 3])]);

// ---------- strength maths (Epley) ----------
export const rm = s => s.w && s.r ? s.r === 1 ? s.w : s.w * (1 + s.r / 30) : 0;
export const histOf = x => S.log.flatMap(l => l.ex.filter(e => e.x === x).map(e => ({ log: l.id, date: l.date, at: l.at || 0, sets: e.sets }))).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
export const best = (x, days = 90) => Math.max(0, ...histOf(x).filter(h => gap(h.date, today()) <= days).flatMap(h => h.sets.filter(s => s.t !== 'W').map(rm)));
export const volume = sets => sets.reduce((a, s) => a + (s.t === 'W' ? 0 : (s.w || 0) * (s.r || 0)), 0);
export const setTime = (x, s) => { const e = ex(x); return s.iv || (e.rt === 'c' ? (s.m || 0) * 60 : e.rt === 'd' || e.rt === 'rd' ? s.s || 30 : 40); };
export const estimate = d => { const m = Math.round(d.ex.reduce((a, e) => a + e.sets.reduce((b, s) => b + setTime(e.x, s) + (+s.rest || 0), 0), 0) / 60); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? m % 60 + 'm' : ''}` : `${m}m`; };
export const lastDone = id => S.log.filter(l => l.day === id).reduce((a, l) => l.date > a ? l.date : a, '');
export function freshSets(x) {
  const h = histOf(x)[0]; if (h) return h.sets.map(({ t, w, r, s, m, km, kc, rest }) => ({ t, w, r, s, m, km, kc, rest: rest ?? 60 }));
  const b = { t: 'N', rest: 60 }, rt = ex(x).rt;
  return rt === 'c' ? [{ ...b, m: 20, km: 0, kc: 0, rest: 0 }] : rt === 'd' ? [{ ...b, s: 30 }, { ...b, s: 30 }] : rt === 'rd' ? [{ ...b, r: 10, s: 30 }, { ...b, r: 10, s: 30 }] : rt === 'r' ? [10, 10, 10].map(r => ({ ...b, r })) : [10, 10, 10].map(r => ({ ...b, w: 20, r }));
}
export const newEx = x => ({ id: uid(), x, sets: freshSets(x) });


// ---------- the saved state ----------
export let S = readWorkout();
export const setS = x => { S = x; };
export const plan = () => S.plans.find(p => p.id === S.cur) || null;
export const day = (id = S.sel) => plan()?.days.find(d => d.id === id) || null;
export const fixSel = () => { if (!plan()) S.cur = S.plans[0]?.id || null; const p = plan(); if (!day()) S.sel = p?.days.find(d => !d.rest)?.id || p?.days[0]?.id || null; };
export const tag = (d, p = plan()) => p?.type === 'num' ? `DAY ${p.days.indexOf(d) + 1}` : d.day == null ? 'ANY' : DAYS[d.day].slice(0, 3).toUpperCase();

// ---------- superset links: e.ss ties an exercise to the next one ----------
export function ring(list, i) { let a = i, b = i; while (a > 0 && list[a - 1].ss) a--; while (b < list.length - 1 && list[b].ss) b++; return [a, b]; }
export const linked = (list, i) => { const [a, b] = ring(list, i); return b > a; };
