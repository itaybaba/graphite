// Taps, typing, dragging, timers and the page stack. Markup is in ui.js, state and maths in core.js.
import { onBack } from '../back.js';
import { workoutKey, validWorkout, readWorkout, damaged, intoPlan, runId, waiting, over, endOf } from './store.js';
import { joinWorkouts } from '../records.js';
import { saveData } from '../sync.js';
import { native, store } from '../native.js';
import { saveText } from '../savefile.js';
import { readPlan, writePlan } from './planfile.js';
import { host, root, wrap, $, $$, esc, uid, clamp, clone, search, num, val, plural, keyOf, today, md, clock, LIB, ex, GROUPS, TYPES, cols, label, share, count, levels, rm, best, volume, draftOf, keepDraft, dropDraft, freshSets, newEx, S, setS, plan, day, fixSel, tag, ring, GOALS, LEVELS, MUS, EQUIP, RT, inUse } from './core.js';
import { historyMore, ic, ib, txt, go1, sHead, home0, setLine, bar, allPlans, addPlan, planForm, dayForm, pickDay, LIM, KINDS, exList, pickPage, filterSheet, customForm, detail, goalPage, notesPage, noteForm, popSheet, workout, endPage, bodySheet, superSheet, swapSheet, restSheet, weightSheet, ask, unknownSheet, view, setView } from './ui.js';
const stack = [], dlg = $('#dlg'), sht = $('#sht'), toastEl = $('#toast'); let sh = null, toastT;
const top1 = () => stack.at(-1), cur = () => top1()?.F, pageF = fn => stack.findLast(s => s.fn === fn)?.F;
const hostEl = () => sht.open ? sht : dlg.open ? dlg : wrap;
function toast(msg, undo) { clearTimeout(toastT); hostEl().append(toastEl); toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}`; toastEl.hidden = false; toastT = setTimeout(() => { toastEl.hidden = true; }, undo || msg.length > 60 ? 6000 : 3500); }
let undoTo = null, putBack = null, full = false, written = null, saved = () => {}, taken = () => {}, hurt = damaged, dragging = false, guest = false; // guest: this workout is being done on another device
try { written = store.getItem(workoutKey); } catch { /* blocked */ }
// The warning waits for the tap to finish, so it lands on the page that opens and not under its own success message.
// written: what S was when it was last saved or read. Another window may have saved since. Then only what changed here goes on top of that,
// and the whole of it is taken in once no page is open.
function save(undo) {
  const text = JSON.stringify(S); let put = text;
  try { const now = store.getItem(workoutKey); if (now !== written && now !== null) { put = joinWorkouts(written, text, now); } } catch { /* blocked */ }
  saved(); try { saveData(store, workoutKey, put); written = text; full = false; if (put !== text) { stale = true; setTimeout(fresh); } }
  catch { if (!full) { full = true; setTimeout(toast, 0, 'This browser is not saving data, so changes are lost when you close the page.', undo); } }
}
function commit(msg, fn) { putBack = null; undoTo = JSON.stringify(S); fn(); fixSel(); full = false; save(true); render(); if (stack.length) draw(true); if (msg) toast(msg, true); }
let shown, opener = null;
function render() {
  const a = root.activeElement, key = a && !a.closest('dialog,.pop,#toast') && keyFor(a.dataset); shown = today();
  $('#main').innerHTML = home0(); $('#bar').innerHTML = bar(); host.classList.toggle('has-bar', !!$('#bar').firstElementChild); host.classList.toggle('in-day', !!$('#main .dd')); if (key) focusTab(key); onScroll();
}
// Back to the button that was used, or to the first one on the page when that button is gone.
const focusTab = key => ($(`#main ${key},#bar ${key}`) || $('#main [data-a=view],#main [data-a=plans]'))?.focus({ preventScroll: true });
const keyFor = d => d && (d.k ? `[data-k="${d.k}"]` : d.s ? `[data-s="${d.s}"]` : d.r ? `[data-r="${d.r}"]` : d.pick ? `[data-pick="${CSS.escape(d.pick)}"]` : d.a ? `[data-a="${d.a}"]${d.v != null ? `[data-v="${CSS.escape(d.v)}"]` : ''}` : null);
function draw(keep) {
  still(); closePop(); const s = top1(); if (!s) { const open = dlg.open; if (open) { wrap.append(toastEl); dlg.close(); } fresh(); render(); if (open && opener) focusTab(opener); return; }
  const b = $('#body'), y = keep ? b.scrollTop : s.y || 0, key = keep && dlg.contains(root.activeElement) && keyFor(root.activeElement.dataset), r = s.fn(s.F);
  dlg.className = r.c || ''; $('#dh').innerHTML = r.head; b.innerHTML = r.h; $('#df').innerHTML = r.foot || ''; if (!dlg.open) dlg.showModal(); b.scrollTop = y; tint(); tickUI();
  const f = key && $(key, dlg) || (!keep || key) && $('#dt'); if (f) f.focus({ preventScroll: true }); fillHistory(); popNotes();
}
// Pop-up notes show over the running workout when it is on their exercise, once in each workout. A sheet that is open goes first.
// Until the popup is closed it counts as unseen, so a reload shows it again. The popup is a sheet: the workout and its timers carry on under it.
function popNotes() {
  const r = S.run; if (!r || sht.open || top1()?.fn !== workout) return; const x = r.ex[r.i]?.x, l = x ? waiting(S, x) : []; if (!l.length) return;
  const ids = l.map(n => n.id), at = r.start; sheet(popSheet, { x, l, after: () => { (S.notes[x] || []).forEach(n => { if (ids.includes(n.id)) n.seen = at; }); save(); } }, 'mid'); $('#pnt', sht)?.focus({ preventScroll: true });
}
function fillHistory() {
  const m = $('.more-hist', dlg), F = m && cur(); if (!m) return;
  setTimeout(() => { if (!m.isConnected) return; const from = +m.dataset.from, html = historyMore(F, from, 40); F.shown = from + 40; m.insertAdjacentHTML('beforebegin', html); m.dataset.from = F.shown; if (historyMore(F, F.shown, 1)) fillHistory(); else m.remove(); }, 40);
}
function go(fn, F = {}) { if (stack.length) top1().y = $('#body').scrollTop; shut(); closePop(); if (!stack.length) opener = keyFor(root.activeElement?.dataset); stack.push({ fn, F }); draw(); }
function back(n = 1) { const pre = !!top1()?.F.pre; stack.splice(-n, n); draw(); if (pre) render(); }
function home() { stack.length = 0; shut(); draw(); toTop(); }
function sheet(fn, F = {}, c = '') { closePop(); sh = { fn, F }; sht.className = c; drawSheet(); sht.focus(); }
function drawSheet() { if (sht.contains(toastEl)) wrap.append(toastEl); const y = $('.sc', sht)?.scrollTop || 0, key = sht.contains(root.activeElement) && keyFor(root.activeElement.dataset); sht.innerHTML = sh.fn(sh.F); if (!sht.open) sht.showModal(); const c = $('.sc', sht); if (c) c.scrollTop = y; if (key) $(key, sht)?.focus({ preventScroll: true }); }
function shut() { if (!sht.open) { sh = null; return; } const s = sh; sh = null; wrap.append(toastEl); sht.close(); fresh(); s?.F.after?.(); setTimeout(popNotes); }
// Another window saved. Take its copy once no page or sheet is open here.
let stale = false;
function fresh() { if (!stale || stack.length || sht.open) return; stale = false; setS(readWorkout()); hurt ||= damaged; try { written = store.getItem(workoutKey); } catch { /* blocked */ } undoTo = putBack = null; toastEl.hidden = true; fixSel(); render(); taken(); }
const confirm1 = (t, p, yes, cb, no) => sheet(ask, { t, p, yes, cb, no }, 'mid');
const choose = (title, list, v, cb) => sheet(F => `${sHead(title)}<div class="sc op">${list.map(([k, t]) => `<button data-a="opt" data-v="${esc(k)}" aria-pressed="${F.many ? v.includes(k) : k === v}">${esc(t)}</button>`).join('')}</div>${F.many ? go1('Done', 'shut') : ''}`, { cb, many: Array.isArray(v) });
// Small menu next to the button that opened it.
let popEl = null;
function closePop() { const p = popEl; if (!p) return; popEl = null; const had = p.contains(root.activeElement); p.remove(); if (had) p.from.focus({ preventScroll: true }); }
function pop(el, html) {
  closePop(); popEl = document.createElement('div'); popEl.className = 'pop'; popEl.from = el; popEl.innerHTML = html; hostEl().append(popEl); const b = el.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight;
  popEl.style.left = clamp(b.right - w, 8, Math.max(8, innerWidth - w - 8)) + 'px'; if (b.left < innerWidth * .4) popEl.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px';
  popEl.style.top = (b.bottom + h + 12 > innerHeight ? Math.max(8, b.top - h - 4) : b.bottom + 4) + 'px';
  // It opens out of its button.
  popEl.style.transformOrigin = `${b.left + b.width / 2 - parseFloat(popEl.style.left)}px ${b.top - parseFloat(popEl.style.top)}px`; $('button', popEl)?.focus({ preventScroll: true });
}
const menu = (el, rows) => pop(el, rows.map(([t, a, v = '', i = '', c = '']) => `<button data-a="${a}" data-v="${esc(v)}" class="${c}">${t}${i ? ic(i) : ''}</button>`).join(''));

// ---------- workout run ----------
const W = () => S.run || pageF(workout)?.pre, now1 = () => { const r = W(); return r.ex[r.i]; };
function unlink(l, i) { if (i > 0 && l[i - 1].ss && !l[i].ss) delete l[i - 1].ss; delete l[i].ss; }
const tidy = l => { if (l.length) delete l.at(-1).ss; };
let audio; const wake = () => { try { audio ??= new AudioContext(); audio.resume(); } catch { /* no sound here */ } };
function beep(n = 2) { try { for (let i = 0; i < n; i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .22; o.frequency.value = 880; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .2); } } catch { /* no sound here */ } try { navigator.vibrate?.(200); } catch { /* not allowed */ } }
// Undo for the last change ends here. After Finish it would take the saved workout away again.
function begin(exs, i, auto) { if (S.run) return; undoTo = putBack = null; toastEl.hidden = true; requestAnimationFrame(() => setTimeout(wake)); // sound takes a moment to set up, so the screen goes first
  const d = day(); S.run = { day: d.id, plan: S.cur, name: `${d.name} Workout`, start: Date.now(), i, ex: clone(exs), auto: !!auto }; dropDraft(); if (auto) work(); save(); render(); }
function work() { const r = S.run, s = r.ex[r.i].sets.find(q => !q.done); r.work = null; if (!s) return; const n = auto1(r) ? S.auto : 0; if (n) r.work = { until: Date.now() + n * 1000, total: n }; }
const auto1 = r => r.auto;
// Takes an exercise out of the running workout only; the plan keeps it. Undo puts it back without losing sets logged since.
function removeRun(v) {
  const r = S.run, i = r.ex.findIndex(e => e.id === v); if (i < 0 || r.ex.length < 2) return;
  const e = clone(r.ex[i]), prev = r.ex[i - 1], linkedTo = prev?.ss, at = r.ex[r.i].id, left = q => q?.sets.some(s => !s.done);
  unlink(r.ex, i); r.ex.splice(i, 1);
  if (at !== v) r.i = r.ex.findIndex(q => q.id === at); else { const n = [...r.ex.slice(i), ...r.ex.slice(0, i)].find(left); r.i = n ? r.ex.indexOf(n) : Math.min(i, r.ex.length - 1); r.work = null; if (r.auto && !r.rest && n) work(); }
  if (!r.ex.some(left)) r.rest = null; save(); render();
  putBack = () => { const q = S.run; if (q?.start !== r.start) return; const now = q.ex[q.i].id, p = prev && q.ex.findIndex(o => o.id === prev.id); if (p >= 0 && linkedTo) q.ex[p].ss = true; q.ex.splice(p >= 0 ? p + 1 : Math.min(i, q.ex.length), 0, e); tidy(q.ex); q.i = q.ex.findIndex(o => o.id === now); save(); render(); if (stack.length) draw(true); };
  toast(`${ex(e.x).name} deleted`, true);
}
function askDelete(id) {
  const l = S.run.ex, e = l.find(q => q.id === id), n = e.sets.filter(s => s.done).length; 
  const lost = n ? `Your ${n > 1 ? `${n} logged sets` : 'logged set'} will be deleted too. ` : '', name = ex(e.x).name;
  if (l.length < 2) return confirm1(`Delete ${esc(name)}?`, `${lost}It is the only exercise left, so this ends the workout.`, 'Delete', () => commit(`${name} deleted`, () => { S.run = null; }));
  confirm1(`Delete ${esc(name)}?`, `${lost}This only changes today’s workout.`, 'Delete', () => removeRun(id));
}
// New order for the running workout only. The current exercise stays current, and Undo keeps sets logged since.
function runOrder(mv) {
  const r = S.run, now = r.ex[r.i].id, was = r.ex.map(e => [e.id, e.ss]), at = (q, id) => { q.i = q.ex.findIndex(e => e.id === id); save(); render(); };
  mv(r.ex); at(r, now);
  putBack = () => { const q = S.run; if (q?.start !== r.start) return; const id = q.ex[q.i].id, pos = e => { const i = was.findIndex(w => w[0] === e.id); return i < 0 ? was.length : i; }; q.ex.sort((a, b) => pos(a) - pos(b)); q.ex.forEach(e => { const w = was.find(o => o[0] === e.id); if (w) w[1] ? e.ss = true : delete e.ss; }); tidy(q.ex); at(q, id); if (stack.length) draw(true); };
  toast('Order changed', true);
}
function logSet(j) {
  const r = S.run, e = r.ex[r.i], s = e.sets[j], old = Math.max(best(e.x), ...e.sets.filter(q => q.done && q.t !== 'W').map(rm)); s.done = true; r.last = Date.now(); r.work = r.rest = null;
  if (s.t !== 'W' && best(e.x) && rm(s) > old + .01) toast(`New 3 month best: ${num(rm(s), 1)} kg 1RM`);
  const left = q => r.ex[q].sets.some(x => !x.done), all = r.ex.map((_, q) => q), [a, b] = ring(r.ex, r.i); let nx = r.i, rest = s.rest;
  if (b > a) { const o = [...all.slice(r.i + 1, b + 1), ...all.slice(a, r.i + 1)].filter(left); if (o.length) { nx = o[0]; if (nx > r.i) rest = 0; } }
  if (!left(nx)) nx = [...all.slice(r.i + 1), ...all.slice(0, r.i)].find(left) ?? r.i;
  if (nx !== r.i) { const F = pageF(workout); if (F) F.key = null; } const done = !left(nx);
  const from = e.id; if (nx !== r.i && top1()?.fn === workout) $('#body').scrollTop = 0; r.i = nx; if (rest > 0 && !done && !r.norest) r.rest = { until: Date.now() + rest * 1000, total: +rest, from, j }; else if (r.auto && !done) work();
  save(); refresh();
}
// The workout goes to another exercise. Drawing it is up to the caller.
function turn(i) { const r = S.run; W().i = i; if (r) { r.work = null; if (r.auto && !r.rest) work(); save(); } if (top1().fn === workout) { cur().key = null; top1().y = 0; } }
const showAct = () => $('.act')?.scrollIntoView({ block: 'nearest' });
function refresh() { render(); if (top1()?.fn === workout) { draw(true); showAct(); } }
function tickUI() {
  const r = S.run; if (!r || over(r)) return; const t = Date.now(), c = clock((t - r.start) / 1000, 1); $$('[data-clock]').forEach(e => { if (e.textContent !== c) e.textContent = c; });
  // Autoplay waits on the page that ends the workout: what is saved is what that page shows. Back in the workout it counts again.
  const ending = top1()?.fn === endPage; if (ending && r.work) { r.work = null; save(); }
  if (!ending && r.auto && !r.work && !r.rest && !guest && !dragging) { work(); if (r.work) { save(); refresh(); } }
  const q = r.work || r.rest; if (!q) return; const l = (q.until - t) / 1000;
  if (l <= 0) { const w = !!r.work; if (w && guest) return; r.work = null; beep(w ? 1 : 2); if (w) { const j = r.ex[r.i].sets.findIndex(s => !s.done); if (j >= 0) return logSet(j); } else { r.rest = null; if (r.auto && !ending) work(); } save(); return refresh(); }
  $$('[data-left]').forEach(e => { e.textContent = clock(Math.ceil(l)); }); $$('[data-fill]').forEach(e => { e.style.transform = `scaleX(${clamp(l / q.total, 0, 1)})`; });
}
setInterval(() => { tickUI(); if (shown !== today()) render(); }, 200); // "2d ago" moves on at midnight
const STEP = { w: 2.5, r: 1, s: 5, m: 1, km: .5, kc: 10 }, seq = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => a + i * s);
const gear = eq => S.weights[eq] || (l => ({ all: l, on: l }))(eq === 'Dumbbell' ? [...seq(1, 10, 1), ...seq(12, 50, 2)] : eq === 'Kettlebell' ? seq(4, 48, 4) : eq === 'Barbell' ? seq(20, 200, 2.5) : eq === 'EZ bar' ? seq(10, 80, 2.5) : seq(2.5, 200, 2.5));
function setCell(v) { const F = pageF(workout), [j, k] = F.key.split('.'); now1().sets[j][k] = v; const i = $(`[data-r="${F.key}"]`); if (i) i.value = num(v, 2).replace(/,/g, ''); if (S.run) save(); }

// ---------- sharing ----------
const shareText = (t, text) => sheet(() => `${sHead(t, '', '', ib('x', 'shut', 'Close'))}<textarea class="bigt sht" readonly aria-label="Text to share">${esc(text)}</textarea>${go1('Copy text', 'copytext')}`);
const planText = p => `${p.name}\n${p.level}, ${p.goal}\n${p.note ? p.note + '\n' : ''}` + p.days.map(d => `\n${tag(d, p)} ${d.name}\n${d.ex.map(e => `- ${ex(e.x).name}: ${setLine(e)}`).join('\n')}`).join('\n');
const planF = p => ({ id: p?.id, name: p?.name || '', type: p?.type || 'week', goal: p?.goal || GOALS[0], level: p?.level || LEVELS[0], note: p?.note || '', lv: p ? levels(share(p.days.flatMap(d => count(d.ex)))) : {} });
const copyDay = d => ({ ...clone(d), id: uid(), ex: d.ex.map(e => ({ ...clone(e), id: uid() })) });
// Opens a plan file. It is always added as a new plan, so nothing that is there can be lost, and the current plan stays the current one.
const planPick = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true }); wrap.append(planPick);
planPick.addEventListener('change', async () => {
  const file = planPick.files[0]; if (!file) return; let got;
  try { if (file.size > 2e6) throw Error(); const raw = await file.text(); got = readPlan(raw, { own: S.custom, lib: LIB, uid, fresh: e => freshSets(e.id, e.rt) }); } catch (e) { return toast(e.told ? e.message : 'This file is not a workout plan.'); } finally { planPick.value = ''; }
  commit(`${got.plan.name} imported`, () => { S.plans.push(got.plan); S.custom.unshift(...got.custom); }); if (got.unknown.length || got.left.length) sheet(unknownSheet, { l: got.unknown, left: got.left }, 'mid');
});
const editDay = (d, isNew) => go(dayForm, { d: clone(d), p: plan(), isNew, orig: JSON.stringify(d) });
const picker = (cb, more = {}) => go(pickPage, { kind: 'all', mus: [], eq: [], pt: '', sel: [], lim: LIM, cb, ...more });
const alike = x => { const e = ex(x); if (!e.p.length) return search(LIB.filter(o => !o.old), e.name, LIB).slice(0, 12); return LIB.filter(o => o.id !== x && !o.old && o.p[0] === e.p[0] && (o.pt === 'Stretch / Mobility') === (e.pt === 'Stretch / Mobility')).map((o, i) => [o, (o.pt === e.pt ? 0 : 40) + (o.eq === e.eq ? 0 : 2) + (o.rt === e.rt ? 0 : 30) + i / 6]).sort((a, b) => a[1] - b[1]).slice(0, 12).map(o => o[0]); };
const openSwap = (x, cb) => sheet(swapSheet, { x, l: alike(x), cb });
const openDetail = (x, tab = 'g') => go(detail, { x, tab, range: 91, kind: 'rm' });
const relist = () => { const F = cur(); $('#xl').innerHTML = exList(F); tint(); const f = $('#df .go'); if (f && !F.one) { f.textContent = `Add ${plural(F.sel.length, 'exercise')}`; f.disabled = !F.sel.length; } };

const drop = () => { home(); commit('Workout discarded', () => { S.run = null; }); };
const A = {
  shut, undo() { if (putBack) { const f = putBack; putBack = null; toastEl.hidden = true; return f(); } if (!undoTo) return; const r = S.run; setS(JSON.parse(undoTo)); if (r) S.run = r; undoTo = null; save(); toastEl.hidden = true; for (const { F } of stack) if (Array.isArray(F.sel)) F.sel = F.sel.filter(x => !ex(x).gone); render(); if (stack.length) draw(true); }, yes() { const cb = sh.F.cb; shut(); cb(); }, opt(v) { const { cb, many } = sh.F; if (many) { cb(v); return drawSheet(); } shut(); cb(v); },
  back() { const s = top1(); if (!s) return; if ((s.fn === dayForm && JSON.stringify(s.F.d) !== s.F.orig) || (s.fn === planForm && s.F.orig !== JSON.stringify([s.F.name, s.F.type, s.F.goal, s.F.level, s.F.note]))) return confirm1('Leave without saving?', 'Your changes on this page are lost.', 'Discard', () => back()); back(); },

  // plan page
  view(v) { const d = S.sel; if (v === 'day') overY = scroller?.scrollTop || 0; setView(v); render(); scroller?.scrollTo(0, v === 'day' ? 0 : overY); focusTab(v === 'day' ? '[data-a=view]' : `[data-a=openday][data-v="${CSS.escape(d)}"]`); }, openday(v) { S.sel = v; save(); A.view('day'); },
  addday() { const p = plan(); editDay({ id: uid(), name: `Day ${p.days.length + 1}`, day: null, ex: [] }, true); },
  daymenu(v, el) { menu(el, [['Edit', 'editday', v], ['Copy to…', 'copyto', v], ['Delete', 'delday', v, '', 'red']]); }, daymenu2(v, el) { menu(el, [['Edit exercises', 'editday', v], ['Copy this day', 'copyday', v], ['Delete this day', 'delday', v, '', 'red']]); },
  editday(v) { if (S.run?.day === v) return toast('End the workout first, then edit this day.'); editDay(day(v)); }, copyday(v) { const d = day(v); commit(`${d.name} copied`, () => { const c = copyDay(d), l = plan().days; c.name = `${d.name} copy`; l.splice(l.indexOf(d) + 1, 0, c); }); },
  copyto(v) { const d = day(v); choose('Copy to', S.plans.map(p => [p.id, p.id === S.cur ? `${p.name} (this plan)` : p.name]), '', id => id === S.cur ? A.copyday(v) : commit(`${d.name} copied`, () => S.plans.find(p => p.id === id).days.push(copyDay(d)))); },
  delday(v) { const d = day(v) || cur()?.d; if (S.run?.day === v) return toast('End the workout first, then delete this day.'); confirm1(`Delete ${esc(d.name)}?`, 'Workouts you logged stay in your history.', 'Delete', () => { if (stack.length) home(); commit(`${d.name} deleted`, () => { setView('over'); const p = plan(); p.days = p.days.filter(x => x.id !== v); }); }); },
  bodymap(v) { const d = day(v); sheet(bodySheet, { t: 'Your workout focus', list: count(d.ex) }, 'tall'); }, mapinfo() { sh.F.info = !sh.F.info; drawSheet(); }, popen(v, el) { const F = sht.contains(el) ? sh.F : cur(); F.open = F.open === v ? '' : v; sht.contains(el) ? drawSheet() : draw(true); },
  train(v) { if (S.run && S.run.day !== S.sel) return toast('You have another workout running. End that one first.'); const l = S.run ? S.run.ex : day().ex, i = l.findIndex(e => e.id === v); if (S.run) { if (S.run.i !== i) turn(i); go(workout); showAct(); } else go(workout, { pre: { ex: keepDraft(day()), i } }); },
  addtoday() { picker(ids => { back(); commit(`${plural(ids.length, 'exercise')} added`, () => day().ex.push(...ids.map(newEx))); }); },
  start() { begin(draftOf(day()), 0); go(workout); }, resume() { S.sel = S.run.day; go(workout); showAct(); }, endpage() { go(endPage); },
  auto() { sheet(F => `${sHead('Autoplay', '', '', ib('x', 'shut', 'Close'))}<p class="dim pad">Each set gets a countdown. When it ends the set is logged, the rest timer runs and the next set starts.</p><label class="iv"><b></b><input inputmode="numeric" data-k="n" value="${F.n}" aria-label="Seconds for each set"><span>sec a set</span></label>${go1('Start on Autoplay', 'autogo')}`, { n: S.auto }); },
  autogo() { const n = clamp(Math.round(val(sh.F.n)), 0, 3600); if (n < 5) return toast('Use at least 5 seconds.'); shut(); S.auto = n; begin(draftOf(day()), 0, true); go(workout); showAct(); }, autooff() { S.run.auto = false; S.run.work = null; save(); draw(true); toast('Autoplay is off'); },

  // plans
  plans() { go(allPlans); }, addplan() { sheet(addPlan, {}, 'mid'); }, newplan() { const F = planF(); F.orig = JSON.stringify([F.name, F.type, F.goal, F.level, F.note]); go(planForm, F); }, editplan(v) { shut(); const F = planF(S.plans.find(p => p.id === v)); F.orig = JSON.stringify([F.name, F.type, F.goal, F.level, F.note]); go(planForm, F); },
  pcmenu(v, el) { menu(el, [['Edit', 'editplan', v], ['Share', 'shareplan', v], ['Save to file', 'fileplan', v], ['Copy', 'copyplan', v], ['Delete', 'delplan', v, '', 'red']]); }, useplan(v) { if (S.run && v !== S.cur) return toast('End the running workout before you change plans.'); S.cur = v; S.sel = null; fixSel(); setView('over'); save(); home(); },
  saveplan() { const F = cur(), name = F.name.trim(); if (!name) return toast('Give the plan a name.'); const isNew = !F.id; if (isNew && S.run) return toast('End the running workout before you start a new plan.'); stack.length = isNew ? 0 : stack.length - 1; draw(); commit(isNew ? `${name} created` : 'Plan saved', () => { const d = { name, type: F.type, goal: F.goal, level: F.level, note: F.note.trim() }; if (isNew) { const p = { id: uid(), days: [], ...d }; S.plans.push(p); S.cur = p.id; S.sel = null; setView('over'); } else Object.assign(S.plans.find(p => p.id === F.id), d); }); },
  copyplan(v) { shut(); const p = S.plans.find(x => x.id === v); commit(`${p.name} copied`, () => { S.plans.push({ ...clone(p), x: undefined, id: uid(), name: `${p.name} copy`, days: p.days.map(copyDay) }); }); }, shareplan(v) { shut(); const p = S.plans.find(x => x.id === v); shareText('Share plan', planText(p)); },
  fileplan(v) { shut(); closePop(); const p = S.plans.find(x => x.id === v), name = p.name.replace(/[^\p{L}\p{N} _-]+/gu, ' ').trim().slice(0, 60) || 'plan'; saveText(`Graphite plan ${name}.json`, writePlan(p, ex)).then(ok => { if (ok && native) toast(`${p.name} saved`); }, () => toast('The file was not saved. Try again.')); }, importplan() { shut(); planPick.click(); },
  delplan(v) { shut(); const p = S.plans.find(x => x.id === v); if (S.run?.plan === v) return toast('End the running workout before you delete this plan.'); confirm1(`Delete ${esc(p.name)}?`, 'The plan and its days go. Workouts you logged stay in your history.', 'Delete', () => commit(`${p.name} deleted`, () => { S.plans = S.plans.filter(x => x.id !== v); })); },
  choose(v) { const F = cur(), L = { type: ['Day Type', [['week', 'Day of Week'], ['num', 'Numerical']]], goal: ['Training Goal', GOALS.map(g => [g, g])], level: ['Difficulty', LEVELS.map(g => [g, g])] }[v]; choose(...L, F[v], x => { F[v] = x; draw(true); }); },
  clr(v) { const F = cur(); if (v === 'd.name') F.d.name = ''; else F[v] = ''; draw(true); $(`[data-k="${v}"]`).focus(); },
  async copytext() { const t = $('textarea', sht); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch { t.select(); try { ok = document.execCommand('copy'); } catch { /* blocked */ } } toast(ok ? 'Copied' : 'Copying is blocked here. The text is selected, so copy it by hand.'); },

  // day editor
  saveday() { const F = cur(), d = F.d; d.name = d.name.trim() || 'Workout'; tidy(d.ex); d.ex.forEach(e => e.sets.forEach(s => { s.rest = +s.rest || 0; })); back(); if (F.isNew) setView('over'); commit(F.isNew ? `${d.name} added` : 'Day saved', () => { const p = plan(), i = p.days.findIndex(x => x.id === d.id); if (i < 0) { p.days.push(d); S.sel = d.id; } else p.days[i] = d; }); },
  helpday() { sheet(() => `${sHead('Editing a day', '', '', ib('x', 'shut', 'Close'))}<div class="sc tips"><p><b>Day and name</b>Tap the day tag to move it to another weekday. Type in the name to change it.</p><p><b>Exercises</b>Tap a picture for details. Drag the dots to change the order. The round arrows swap it for a similar one.</p><p><b>Sets</b>Tap the set number to mark it as a warm-up, drop or failure set. Plus and minus add and remove sets.</p></div>`); },
  pickday() { const F = cur(); go(pickDay, { v: F.d.rest ? 'rest' : F.d.day ?? 'any', type: F.p.type }); }, pickd(v) { cur().v = v; draw(true); }, pickdone() { const v = cur().v; stack.pop(); const d = cur().d; d.rest = v === 'rest'; d.day = v === 'rest' || v === 'any' ? null : +v; if (!d.rest) delete d.rest; draw(); },
  info(v) { openDetail(v); }, rmex(v) { const l = cur().d.ex; unlink(l, +v); l.splice(v, 1); draw(true); },
  swap(v) { const e = cur().d.ex[v]; openSwap(e.x, x => { e.x = x; e.sets = freshSets(x); draw(true); }); }, swapto(v) { const cb = sh.F.cb; shut(); cb(v); }, swapmore() { const { cb, x } = sh.F; shut(); picker(v => { back(); cb(v); }, { one: true, mus: [...ex(x).p] }); }, pickone(v) { cur().cb(v); },
  restset() { sheet(restSheet, { e: now1(), after: () => { if (S.run) save(); draw(true); } }); }, norest() { S.run.norest = !S.run.norest; if (S.run.norest) S.run.rest = null; save(); drawSheet(); },
  settype(v, el) { const [i, j] = v.split('.'); A.types(cur().d.ex[i], +j, el); }, runtype(v, el) { A.types(now1(), +v, el); }, types(e, j, el) { const s = e.sets[j]; pop(el, `<h2>Set type<button class="ib" data-a="typeinfo" aria-label="What the set types mean">${ic('info')}</button></h2>${Object.entries(TYPES).map(([k, t]) => `<button data-a="type" data-v="${k}" class="ty"><b class="t${k}">${k === 'N' ? '1' : k}</b>${t}${(s.t || 'N') === k ? ic('check') : ''}</button>`).join('')}`); popEl.set = s; }, type(v, el, p) { p.set.t = v; if (S.run) save(); draw(true); },
  typeinfo() { sheet(() => `${sHead('Set types', '', '', ib('x', 'shut', 'Close'))}<div class="sc tips"><p><b>Working</b>A normal set. It counts towards volume and records.</p><p><b>Warm-up</b>Light weight to get ready. It is left out of volume and records.</p><p><b>Drop</b>Cut the weight straight after a hard set and keep going. It counts towards volume.</p><p><b>Failure</b>You go on until another clean rep is not possible. It counts towards volume.</p></div>`); },
  superset() { const l = cur().d.ex; if (l.length < 2) return toast('Add another exercise first.'); sheet(superSheet, { l: clone(l), to: l }); }, runsuper() { const l = W().ex; if (l.length < 2) return toast('This day has one exercise.'); sheet(superSheet, { l: clone(l), to: l }); }, sslink(v) { const e = sh.F.l[v]; e.ss ? delete e.ss : e.ss = true; drawSheet(); }, ssdone() { const { l, to } = sh.F; shut(); l.forEach((e, i) => { e.ss ? to[i].ss = true : delete to[i].ss; }); if (S.run) save(); draw(true); },
  moreset(v) { const s = cur().d.ex[v].sets; s.push({ ...s.at(-1) }); draw(true); }, lessset(v) { const s = cur().d.ex[v].sets; if (s.length > 1) s.pop(); draw(true); }, addex() { const F = cur(); picker(ids => { F.d.ex.push(...ids.map(newEx)); back(); $('#body').scrollTop = 1e6; }); },
  apply(v) { const F = cur(), [i, j, k] = F.at.split('.'), x = F.d.ex[i].sets[j][k]; (v === 'all' ? F.d.ex : [F.d.ex[i]]).forEach(e => { if (k === 'rest' || cols(e.x).some(c => c[0] === k)) e.sets.forEach(s => { s[k] = x; }); }); F.at = ''; root.activeElement.blur(); draw(true); toast(v === 'all' ? 'Applied to every exercise' : 'Applied to every set'); },

  // exercise list
  kinds(v, el) { pop(el, `<h2>Types</h2>${KINDS.map(([k, t, i]) => `<button data-a="kindpick" data-v="${k}" class="ty">${cur().kind === k ? ic('check') : '<i class="ico"></i>'}${t}${ic(i, 'bl')}</button>`).join('')}`); }, kindpick(v) { Object.assign(cur(), { kind: v, lim: LIM }); relist(); }, sortby() { const F = cur(); F.az = !F.az; F.lim = LIM; relist(); }, morelist() { cur().lim += LIM * 2; relist(); },
  filters(v) { const P = cur(); P.lim = LIM; sheet(filterSheet, { P, tab: v, open: '', after: () => draw(true) }, 'tall'); }, nofilter() { Object.assign(cur(), { mus: [], eq: [], pt: '', lim: LIM }); draw(true); }, ftab(v) { sh.F.tab = v; $('.sc', sht).scrollTop = 0; drawSheet(); }, fopen(v) { const g = GROUPS.find(x => `m:${x[1]}` === v)[0]; sh.F.open = sh.F.open === g ? '' : g; drawSheet(); }, fpt(v) { sh.F.P.pt = v; drawSheet(); },
  fpick(v) { const P = sh.F.P, k = v[0] === 'm' ? 'mus' : 'eq', l = v.slice(2) === 'all' ? null : v.slice(2).split(','); P[k] = !l ? [] : l.every(x => P[k].includes(x)) ? P[k].filter(x => !l.includes(x)) : [...new Set([...P[k], ...l])]; drawSheet(); }, fall(v) { const P = sh.F.P, l = v.split(','); P.eq = l.every(x => P.eq.includes(x)) ? P.eq.filter(x => !l.includes(x)) : [...new Set([...P.eq, ...l])]; drawSheet(); },
  addsel() { const F = cur(), l = F.sel.filter(x => !ex(x).gone); if (l.length) F.cb(l); },
  custom() { go(customForm, { name: '', m: '', s: [], eq: '', rt: '', uni: false, url: '', how: '' }); }, cpick(v) { const F = cur(), m = Object.entries(MUS), re = () => draw(true); if (v === 'm') choose('Primary muscle', m, F.m, x => { F.m = x; F.s = F.s.filter(q => q !== x); re(); }); if (v === 's') choose('Other muscles', m.filter(x => x[0] !== F.m), F.s, x => { const i = F.s.indexOf(x); if (i >= 0) F.s.splice(i, 1); else if (F.s.length < 2) F.s.push(x); else toast('Two at most. Take one off first.'); re(); }); if (v === 'eq') choose('Equipment', ['Body weight', ...EQUIP.flatMap(e => e[1])].map(e => [e, e]), F.eq, x => { F.eq = x; re(); }); if (v === 'rt') choose('Record Type', RT.map(([k, t, s]) => [k, s ? `${t}, ${s}` : t]), F.rt, x => { F.rt = x; re(); }); },
  savecustom() { const F = cur(), name = F.name.trim(), miss = !name ? 'a title' : !F.m ? 'a primary muscle' : !F.eq ? 'the equipment' : !F.rt ? 'a record type' : ''; if (miss) return toast(`Choose ${miss} first.`.replace('Choose a title', 'Write a title')); const url = F.url.trim(); if (url && !/^https?:\/\/\S+\.\S+/i.test(url)) return toast('The link has to start with http:// or https://'); const c = { id: 'c-' + uid(), name: F.uni ? `${name} (one side)` : name, eq: F.eq, p: [F.m], s: F.s, pt: F.rt === 'c' ? 'Locomotion' : 'Isolation', rt: F.rt, url, how: F.how.split('\n').map(x => x.trim()).filter(Boolean) }; stack.pop(); const P = cur(); if (!P.one) P.sel.push(c.id); P.kind = 'all'; commit(`${c.name} created`, () => S.custom.unshift(c)); draw(); },
  delcustom(v) { const n = ex(v).name; if (S.plans.some(p => p.days.some(d => d.ex.some(e => e.x === v))) || S.run?.ex.some(e => e.x === v)) return toast('A day in your plans uses this exercise. Take it out there first.'); confirm1(`Delete ${esc(n)}?`, 'Its logged sets stay, without a name.', 'Delete', () => { back(); const P = cur(); if (P?.sel) P.sel = P.sel.filter(x => x !== v); commit(`${n} deleted`, () => { S.custom = S.custom.filter(c => c.id !== v); S.favs = S.favs.filter(x => x !== v); }); }); },

  // exercise details
  dtab(v) { const b = $('#body'), y = b.scrollTop; cur().tab = v; cur().shown = 0; draw(true); b.scrollTop = Math.min(y, $('.tb3').offsetTop - 8); }, range(v) { Object.assign(cur(), { range: +v, pt: undefined }); draw(true); }, kind(v) { Object.assign(cur(), { kind: v, pt: undefined }); draw(true); }, fav() { const x = cur().x, on = S.favs.includes(x); commit(on ? 'Removed from favorites' : 'Added to favorites', () => { S.favs = on ? S.favs.filter(f => f !== x) : [x, ...S.favs]; }); },
  histmenu(v, el) { menu(el, [['Delete these sets', 'delhist', v, '', 'red']]); }, delhist(v) { const x = cur().x, [id, n] = v.split(':'), l = S.log.find(q => q.id === id); if (l?.ex[n]?.x !== x) return; commit('Sets deleted', () => { l.ex = l.ex.filter((e, i) => i !== +n); if (!l.ex.length) S.log = S.log.filter(q => q !== l); }); },
  goal() { const x = cur().x, b = best(x); sheet(F => `<div class="ask"><h1>Your 1 Rep Max goal</h1><p>${b ? `Best in the last 3 months: ${num(b)} kg` : 'Nothing logged in the last 3 months.'}</p><label class="iv"><input inputmode="decimal" data-k="g" value="${esc(F.g)}" aria-label="Goal in kg"><span>kg</span>${ib('calc', 'goalhelp', 'Help me choose')}</label><div>${S.goals[x] ? txt('Remove', 'goaldel', '', 'red') : ''}${txt('Cancel', 'shut', '', 'dim')}${txt('Confirm', 'goalok')}</div></div>`, { x, g: S.goals[x] || '' }, 'mid'); }, goalok() { const { g, x } = sh.F, v = val(g); if (!v) return toast('Type a weight first.'); shut(); commit('Goal set', () => { S.goals[x] = v; }); }, goaldel() { const { x } = sh.F; shut(); commit('Goal removed', () => { delete S.goals[x]; }); }, goalhelp() { const { x } = sh.F; go(goalPage, { x }); }, gsel(v) { const [k, n] = v.split(':'); Object.assign(cur(), { sel: k, n: +n }); draw(true); if (k === 'o') $('[data-k=w]').focus(); }, gapply() { const F = cur(), v = F.sel === 'o' ? Math.round(rm({ w: val(F.w), r: val(F.r) }) * 10) / 10 : F.n; if (!v) return toast('Enter a weight and reps.'); back(); commit('Goal set', () => { S.goals[F.x] = v; }); },
  notes(v) { go(notesPage, { x: v }); }, addnote() { go(noteForm, { x: cur().x, d: today(), t: '', pop: false }); $('[data-k=t]').focus(); }, savenote() { const F = cur(); back(); commit('Note saved', () => { const l = S.notes[F.x] ??= []; l.unshift({ id: uid(), d: F.d || today(), t: F.t.trim(), at: Date.now(), ...(F.pop && { pop: true }) }); l.sort((a, b) => b.d.localeCompare(a.d)); }); }, delnote(v) { const x = cur().x; commit('Note deleted', () => { S.notes[x] = S.notes[x].filter(n => n.id !== v); }); },

  // workout
  jump(v) { const r = W(); if (r.i === +v && top1().fn === workout) return; turn(+v); if (top1().fn === workout) arrive(); else { back(); if (top1()?.fn !== workout) go(workout); } }, stats(v) { openDetail(v, 'h'); }, swaprun() { const e = now1(); if (e.sets.some(s => s.done)) return toast('This one already has logged sets. Untick them to swap it.'); openSwap(e.x, x => { e.x = x; e.sets = freshSets(x); cur().key = null; if (S.run) save(); draw(true); }); },
  runmenu(v, el) { const e = ex(now1().x); menu(el, [['Add a Superset', 'runsuper', '', 'link'], ...(['wr', 'wd'].includes(e.rt) ? [['Edit available weights', 'gear', e.eq, 'bell']] : []), [e.how.length ? 'Instructions' : 'Guide', 'info', e.id, 'info']]); },
  gear(v) { const g = gear(v); sheet(weightSheet, { eq: v, all: [...g.all], on: [...g.on] }, 'tall'); }, addw() { sh.F.add = true; drawSheet(); $('[data-k=nw]', sht).focus(); }, addwok() { const F = sh.F, w = val(F.nw); if (!w) return toast('Type a weight first.'); if (!F.all.includes(w)) F.all = [...F.all, w].sort((a, b) => a - b); if (!F.on.includes(w)) F.on.push(w); F.add = false; F.nw = ''; drawSheet(); }, allw() { const F = sh.F; F.on = F.on.length ? [] : [...F.all]; drawSheet(); }, savew() { const { eq, all, on } = sh.F; if (!on.length) return toast('Tick at least one weight.'); shut(); commit('Weights saved', () => { S.weights[eq] = { all, on: on.sort((a, b) => a - b) }; }); },
  startrun() { const F = cur(); begin(F.pre.ex, F.pre.i); F.pre = null; draw(true); }, logset() { const j = now1().sets.findIndex(s => !s.done); if (j >= 0) logSet(j); }, tick(v) { if (!S.run) return toast('Press Start workout first.'); const s = now1().sets[v]; if (!s.done) return logSet(+v); s.done = false; save(); refresh(); }, nextex() { const r = S.run, n = r.ex.length, o = Array.from({ length: n }, (_, q) => (r.i + 1 + q) % n).find(q => r.ex[q].sets.some(s => !s.done)); if (o === undefined) return go(endPage); A.jump(o); },
  runadd() { const s = now1().sets, { done, ...c } = s.at(-1); s.push(c); if (S.run) save(); draw(true); }, runless(sure) { const s = now1().sets; if (s.length < 2) return; if (s.at(-1).done && sure !== true) return confirm1('Delete a logged set?', 'The last set is already ticked off.', 'Delete', () => A.runless(true)); s.pop(); cur().key = null; if (S.run) save(); draw(true); },
  restby(v) { const q = S.run.rest; q.until += +v * 1000; q.total = Math.max(5, q.total + +v); if (q.until <= Date.now()) q.until = Date.now() + 300; save(); draw(true); showAct(); }, skip() { S.run.rest = null; if (S.run.auto) work(); save(); refresh(); }, workdone() { A.logset(); },
  nokeys() { const F = cur(); F.key = null; root.activeElement.blur(); draw(true); },
  key(v) { const F = cur(); if (!F.key) return; const [j, k] = F.key.split('.'), e = now1(), v0 = e.sets[j][k] || 0, i = $(`[data-r="${F.key}"]`);
    if (v === 'nx') { const c = cols(e.x).map(q => q[0]), n = c[c.indexOf(k) + 1]; const t = n ? `${j}.${n}` : e.sets[+j + 1] ? `${+j + 1}.${c[0]}` : `0.${c[0]}`; return $(`[data-r="${t}"]`).focus(); }
    if (v === 'up' || v === 'dn') { F.fresh = true; const l = k === 'w' ? gear(ex(e.x).eq).on : null, u = v === 'up'; return setCell(l ? (u ? l.find(w => w > v0 + .001) ?? v0 : l.findLast(w => w < v0 - .001) ?? v0) : Math.max(0, +(v0 + (u ? 1 : -1) * STEP[k]).toFixed(2))); }
    let s = F.fresh ? '' : i.value; F.fresh = false; if (v === 'x') s = s.slice(0, -1); else if (v === '.') { if (!s.includes('.') && k !== 'r') s = (s || '0') + '.'; } else if (s.replace('.', '').length < 5) s = (s === '0' ? '' : s) + v; i.value = s; e.sets[j][k] = val(s); if (S.run) save(); },
  runaddex() { picker(ids => { S.run.ex.push(...ids.map(x => ({ ...newEx(x), add: true }))); save(); back(); }); }, bodyrun() { sheet(bodySheet, { t: 'This workout', list: S.run.ex.map(e => ({ x: e.x, n: e.sets.filter(s => s.done && s.t !== 'W').length })) }, 'tall'); }, sharerun() { const r = S.run; shareText('Share workout', `${r.name}, ${md(today())}\n${clock((Date.now() - r.start) / 1000, 1)}\n\n${r.ex.filter(e => e.sets.some(s => s.done)).map(e => `${ex(e.x).name}\n${e.sets.filter(s => s.done).map(s => `- ${label(e.x, s)}`).join('\n')}`).join('\n\n')}`); },
  discard() { confirm1('Discard this workout?', 'The sets you logged in it are not saved.', 'Discard', drop); },
  finish() { const r = S.run; if (!r || !r.ex.some(e => e.sets.some(s => s.done))) return; const id = runId(r.start); home(); commit('Workout saved', () => { const strip = ({ done, ...s }) => s; S.log = S.log.filter(l => l.id !== id); S.log.push({ id, plan: r.plan, day: r.day, date: keyOf(new Date(r.start)), at: r.start, name: r.name.trim() || 'Workout', dur: Math.round((endOf(r) - r.start) / 1000), ex: r.ex.map(e => ({ x: e.x, sets: e.sets.filter(s => s.done).map(strip) })).filter(e => e.sets.length) }); intoPlan(S, r); S.run = null; }); }
};

// ---------- typing ----------
function onField(e) {
  const t = e.target, d = t.dataset, box = t.type === 'checkbox'; if ((box || t.type === 'date' || t.type === 'radio' ? 'change' : 'input') !== e.type) return;
  if (d.s) { const [i, j, k] = d.s.split('.'); cur().d.ex[i].sets[j][k] = val(t.value); return; }
  if (d.r) { const [j, k] = d.r.split('.'); now1().sets[j][k] = val(t.value); cur().fresh = false; if (S.run) save(); return; }
  if (d.rs !== undefined) { sh.F.e.sets[d.rs].rest = Math.round(val(t.value)); return; }
  if (d.w) { const F = sh.F, w = +d.w; F.on = t.checked ? [...F.on, w] : F.on.filter(x => x !== w); return; }
  if (d.pick) { const F = cur(); F.sel = t.checked ? [...F.sel, d.pick] : F.sel.filter(x => x !== d.pick); const f = $('#df .go'); f.textContent = `Add ${plural(F.sel.length, 'exercise')}`; f.disabled = !F.sel.length; return; }
  if (d.run) { S.run.name = t.value; save(); return; } if (!d.k) return;
  const F = sht.contains(t) ? sh.F : cur(); if (d.k === 'd.name') { F.d.name = t.value; return; } F[d.k] = box ? t.checked : t.value;
  if (d.k === 'q') { F.lim = LIM; relist(); } if (d.k === 't' && top1().fn === noteForm) { $('#ct').textContent = `${t.value.length}/300`; $('#df .go').disabled = !t.value.trim(); } if (top1()?.fn === goalPage) $('#o1').textContent = `${num(rm({ w: val(F.w), r: val(F.r) }))} kg 1RM`;
}
// A fast second tap on the same spot is a slip. The button under the finger has often changed by then: Log Set turns into Skip Rest and back.
const ONCE = new Set(['logset', 'tick', 'workdone', 'skip', 'nextex', 'finish', 'undo']); let tapped = { t: -1e9, x: 0, y: 0 };
function twice(e, a) { const p = tapped, t = performance.now(); if (ONCE.has(a) && t - p.t < 350 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 40) return true; tapped = { t, x: e.clientX, y: e.clientY }; return false; }
$('#body').addEventListener('scroll', tint, { passive: true }); root.addEventListener('input', onField); root.addEventListener('change', onField);
root.addEventListener('click', e => {
  catchUp();
  const el = e.target.closest('[data-a]'), p = popEl, inside = p?.contains(e.target); if (p && !(inside && !el)) closePop();
  if (!el) { if (e.target === sht) shut(); return; } if (el.disabled || twice(e, el.dataset.a)) return; if (over(S.run) && el.dataset.a !== 'undo') return; guest = false; // the question about it is about to show
  A[el.dataset.a]?.(el.dataset.v, el, p);
});
root.addEventListener('focusin', e => {
  const d = e.target.dataset || {}, F = cur(); if (d.s) { F.at = d.s; e.target.select(); if (!$('#df .ap')) $('#df').innerHTML = `<div class="ap"><span>Apply to</span>${go1('All exercises', 'apply', 'all')}${go1('Current exercise', 'apply', 'one')}</div>`; }
  if (d.r) { const had = F.key; if (had !== d.r) { F.key = d.r; F.fresh = true; } e.target.select(); if (!had) draw(true); $(`[data-r="${d.r}"]`)?.closest('[role=row]').scrollIntoView({ block: 'nearest' }); }
});
root.addEventListener('focusout', e => { if (e.target.dataset?.s) setTimeout(() => { if (top1()?.fn === dayForm && !root.activeElement?.dataset.s) { cur().at = ''; $('#df').innerHTML = ''; } }, 120); });
root.addEventListener('pointerdown', e => { const inBody = $('#body').contains(e.target) || (glide && e.target === dlg && e.clientY > $('#dh').getBoundingClientRect().bottom && e.clientY < $('#df').getBoundingClientRect().top); catchUp(); if (e.target.closest('.kp,.ap')) e.preventDefault(); const g = e.target.closest('[data-grip]'); if (g && e.button === 0) drag(g, e); const c = e.target.closest('.ch'); if (c) scrub(c, e); if (e.isPrimary && e.button === 0 && top1()?.fn === workout && !popEl && inBody) swipe(e); });
root.addEventListener('mousedown', e => { if (e.target.closest('.kp,.ap')) e.preventDefault(); });
root.addEventListener('pointermove', e => { const c = e.target.closest?.('.ch'); if (c) scrub(c, e); });
function scrub(c, e) { const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 366, p = c.dataset.pts.split(',').map(Number), i = p.reduce((m, q, j) => Math.abs(q - x) < Math.abs(p[m] - x) ? j : m, 0), F = cur(); if (F.pt !== i) { F.pt = i; draw(true); } }
dlg.addEventListener('cancel', e => { if (!e.cancelable) return; e.preventDefault(); if (popEl) closePop(); else A.back(); }); sht.addEventListener('cancel', e => { if (!e.cancelable) return; e.preventDefault(); if (popEl) closePop(); else shut(); });
// The browser closes a dialog by itself on a second Escape or Back, without asking. Count that as one step back, and show again what is still in the stack.
function closed() {
  if (sh && !sht.open) { const s = sh; sh = null; wrap.append(toastEl); s.F.after?.(); if (stack.length && !dlg.open) draw(true); else setTimeout(popNotes); return; }
  if (stack.length && !dlg.open) { const p = popEl; draw(true); if (!p) A.back(); }
}
dlg.addEventListener('close', closed); sht.addEventListener('close', closed);
// A tap on the rest of the app closes a small menu too.
document.addEventListener('click', e => { if (popEl && !e.composedPath().includes(host)) closePop(); }, true);

// ---------- dragging rows ----------
function moved(ul, id, to) {
  const k = ul.dataset.sort, mv = l => { const i = l.findIndex(x => x.id === id); if (k !== 'days') unlink(l, i); l.splice(to, 0, l.splice(i, 1)[0]); if (k !== 'days') tidy(l); };
  if (k === 'draft') { mv(cur().d.ex); draw(true); } else if (k === 'run') runOrder(mv); else commit('Order changed', () => mv(k === 'days' ? plan().days : day().ex));
}
function drag(g, e) {
  const li = g.closest('li'), ul = li.parentNode, inner = ul.closest('#body'), box = inner || scroller, edge = inner ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect(), from = [...ul.children].indexOf(li); if (!ul.dataset.sort) return; e.preventDefault(); dragging = true;
  // While a row of the running workout is held, Add Exercise is the place to drop it for deleting.
  const bin = ul.dataset.sort === 'run' && ul.parentNode.querySelector('.addx'), add = bin && bin.innerHTML; let over = false, armed = false; // armed once the finger has been outside it, so holding a row that lies under it is no delete
  if (bin) { bin.classList.add('bin'); bin.style.bottom = `${12 - parseFloat(getComputedStyle(scroller).paddingBottom)}px`; bin.innerHTML = `<span>${ic('bin')}</span><span><b>Delete Exercise</b><small>Drop here</small></span>`; }
  // On a long list it sits where the running bar is, so the bar steps aside instead of rows being covered.
  const clear = () => wrap.classList.toggle('binning', !!bin && bin.getBoundingClientRect().bottom > $('#bar').firstElementChild?.getBoundingClientRect().top);
  const aim = v => { if (!bin) return; const b = bin.getBoundingClientRect(), inside = v.clientY >= b.top && v.clientY <= b.bottom && v.clientX >= b.left - 40 && v.clientX <= b.right + 40; armed ||= !inside; over = armed && inside; if (over !== bin.classList.contains('over')) { $('b', bin).textContent = over ? `Delete ${ex(S.run.ex.find(q => q.id === li.dataset.id).x).name}` : 'Delete Exercise'; $('small', bin).textContent = over ? 'Let go to delete' : 'Drop here'; } bin.classList.toggle('over', over); li.classList.toggle('going', over); clear(); }; aim(e);
  try { g.setPointerCapture(e.pointerId); } catch { /* a scripted pointer */ }
  let y0 = e.clientY, s0 = box.scrollTop, py = y0, off = 0; li.classList.add('lift');
  // The row follows the finger but stays inside its list and the part of the screen the list shows in.
  const head = inner ? $('#dh') : $('#ban'), put = () => {
    const d = py - y0 + box.scrollTop - s0 + off, set = n => { li.style.transform = `translateY(${n}px)`; }; set(d);
    const q = li.getBoundingClientRect(), u = ul.getBoundingClientRect(), lo = Math.max(u.top, head ? head.getBoundingClientRect().bottom : edge.top), hi = Math.min(Math.max(u.bottom, bin ? bin.getBoundingClientRect().bottom : 0), edge.bottom);
    if (q.top < lo) set(d + lo - q.top); else if (q.bottom > hi) set(d - Math.min(q.bottom - hi, q.top - lo));
  };
  const place = () => { put(); if (over) return; const r = li.getBoundingClientRect(), p = li.previousElementSibling, n = li.nextElementSibling, pr = p?.getBoundingClientRect(), nr = n?.getBoundingClientRect(), t0 = li.offsetTop; if (pr && r.top < pr.top + Math.min(pr.height, r.height) / 2) ul.insertBefore(p, li.nextSibling); else if (nr && r.bottom > nr.bottom - Math.min(nr.height, r.height) / 2) ul.insertBefore(n, li); else return; off += t0 - li.offsetTop; put(); };
  const move = v => { py = v.clientY; aim(v); place(); }, t = setInterval(() => { if (over) return; if (py < edge.top + 110) box.scrollTop -= 9; else if (py > edge.bottom - 110) box.scrollTop += 9; else return; place(); clear(); }, 16);
  const still = v => { if (v.cancelable) v.preventDefault(); }; g.addEventListener('touchmove', still, { passive: false }); // or Chrome takes the next tap for the end of a fling and drops its click
  const end = v => { dragging = false; clearInterval(t); g.removeEventListener('touchmove', still); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); li.classList.remove('lift', 'going'); li.style.transform = ''; if (bin) { bin.classList.remove('bin', 'over'); bin.style.bottom = ''; wrap.classList.remove('binning'); bin.innerHTML = add; if (over) { render(); if (v.type === 'pointerup') askDelete(li.dataset.id); return; } } const to = [...ul.children].indexOf(li); if (to !== from) moved(ul, li.dataset.id, to); };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
root.addEventListener('keydown', e => { const g = e.target.closest?.('[data-grip]'); if (g && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const li = g.closest('li'), ul = li.parentNode, i = [...ul.children].indexOf(li), to = i + (e.key === 'ArrowUp' ? -1 : 1), id = li.dataset.id; if (to >= 0 && to < ul.children.length) { moved(ul, id, to); $(`li[data-id="${id}"] [data-grip]`)?.focus(); } } if (e.key === 'Escape' && popEl && !dlg.open && !sht.open) closePop(); if (e.key === 'Enter' && e.target.dataset?.r) { e.preventDefault(); A.key('nx'); } });

// ---------- swiping between exercises ----------
// While the finger moves, the exercise on that side is drawn next to this one and comes along. Nothing changes until the finger lets go.
// Then both pages glide on at the speed of the finger and slow down into place. The workout has already moved on by then, but #body is
// only drawn again once they have arrived, or on the next touch: drawing takes time, and the glide would start with a hitch.
let glide = null; // { x, v: place and speed after t ms, pages: [[element, place next to the one that arrives]], runs, side, w, late: #body still has the exercise before }
const shift = (el, x) => { el.style.transform = `translateX(${x}px)`; };
const since = () => +glide.runs[0].currentTime || 0;
// A spring without a bounce. A faster finger gets a stiffer one, so its speed is kept and the page still does not run past its place.
function spring(x, v) { const k = clamp(x ? -v / x : 0, .021, .05), c = v + k * x; return { x: t => (x + c * t) * Math.exp(-k * t), v: t => (c - k * (x + c * t)) * Math.exp(-k * t) }; }
function fly(g, t = 0) {
  const at = []; for (let i = 0; i < 60; i++) { const x = g.x(i * 1000 / 60); at.push(x); if (i && Math.abs(x) < .2) break; } at.push(0);
  g.runs = g.pages.map(([el, off]) => { el.style.transform = ''; const a = el.animate(at.map(x => ({ transform: `translateX(${x + off}px)` })), { duration: (at.length - 1) * 1000 / 60, fill: 'forwards' }); a.currentTime = t; return a; });
  glide = g; g.runs[0].onfinish = () => { if (glide === g) { if (g.late) arrive(); else still(); } };
}
function still() { const g = glide, b = $('#body'); if (!g) return; glide = null; b.inert = false; g.runs.forEach(a => a.cancel()); g.pages.forEach(([el]) => el !== b && el.remove()); }
function arrive() { draw(); if (S.run) showAct(); }
// A touch while the pages still move: #body gets its exercise now, so the touch lands on the right one, and the glide goes on.
function catchUp() {
  const g = glide, b = $('#body'); if (!g?.late) return; const t = since(), y = b.scrollTop, pg = g.pages.find(p => p[0] !== b)[0];
  glide = null; g.runs.forEach(a => a.cancel()); b.inert = false; pg.replaceChildren(...b.childNodes); pg.scrollTop = y; arrive(); if (top1()?.fn !== workout) return pg.remove();
  fly({ x: g.x, v: g.v, w: g.w, pages: [[b, 0], [pg, -g.side * g.w]] }, t);
}
function swipe(e) {
  const r = W(), b = $('#body'), at = r.i, id = e.pointerId, y0 = e.clientY; let x0 = e.clientX, on = false, dx = 0, w = 0, side = 0, pg = null, old = [], rest = null, raf = 0, last = [[e.timeStamp, x0]]; if (r.ex.length < 2) return;
  // What was left of the glide before this swipe runs out under the finger, so a second swipe starts without a jump.
  const left = () => rest ? rest.x(performance.now() - rest.t0) : 0;
  const show = () => { cancelAnimationFrame(raf); const l = left(), x = dx + l; shift(b, x); for (const [el, off] of old) shift(el, x + off); if (pg) shift(pg, x + side * w); if (Math.abs(l) > .2) raf = requestAnimationFrame(show); else rest = null; };
  const aim = s => {
    if (s === side) return; pg?.remove(); pg = null; side = s; if (!r.ex[at + s]) return; pg = document.createElement('div'); pg.className = 'pg'; pg.inert = true; const now = r.i; try { r.i = at + s; pg.innerHTML = workout(cur()).h; } finally { r.i = now; }
    const d = dlg.getBoundingClientRect(), h = b.offsetHeight; pg.style.cssText = `top:${$('#dh').getBoundingClientRect().bottom - d.top}px;left:${b.offsetLeft}px;width:${w}px;height:${b.getBoundingClientRect().height || h}px`; b.after(pg);
    // At the same height as showAct will leave it.
    const act = S.run && $('.act', pg); if (act) pg.scrollTop = Math.max(0, act.getBoundingClientRect().bottom - pg.getBoundingClientRect().bottom);
  };
  const move = v => {
    if (v.pointerId !== id) return; const mx = v.clientX - x0, my = v.clientY - y0;
    if (!on) {
      if (Math.hypot(mx, my) < 10) return; if (Math.abs(mx) <= Math.abs(my)) return end(v); on = true; x0 = v.clientX; w = b.offsetWidth; try { b.setPointerCapture(id); } catch { /* a scripted pointer */ }
      if (glide) { const g = glide, t = since(); rest = { ...g, t0: performance.now() - t }; old = g.pages.filter(p => p[0] !== b); glide = null; g.runs.forEach(a => a.cancel()); }
    }
    dx = v.clientX - x0; if (dx) aim(dx < 0 ? 1 : -1); if (!pg) dx *= .2; show(); last = [...last.filter(q => v.timeStamp - q[0] < 110), [v.timeStamp, v.clientX]];
  };
  const hold = v => { if (on && v.cancelable) v.preventDefault(); };
  function end(v) {
    if (v.pointerId !== id) return; removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); dlg.removeEventListener('touchmove', hold); if (!on) return;
    cancelAnimationFrame(raf); const q = last[0], z = last.at(-1), speed = z[0] > q[0] && v.timeStamp - z[0] < 80 ? (z[1] - q[1]) / (z[0] - q[0]) : 0, far = -side * dx, fast = -side * speed, x = dx + left(), go = (pg ? speed : speed * .2) + (rest ? rest.v(performance.now() - rest.t0) : 0);
    b.style.transform = ''; old.forEach(([el]) => el.remove());
    // A timer may have moved the workout on, or a page opened, while the finger was down. Then this swipe does nothing.
    const mine = top1()?.fn === workout && !sht.open && W() === r && r.i === at, ok = v.type === 'pointerup' && pg && mine && fast > -.2 && (far > w * .3 || (far > 20 && fast > .3));
    if (ok) { guest = false; turn(at + side); }
    if (!mine || wrap.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches) { pg?.remove(); if (ok) arrive(); return; }
    b.inert = !!ok; fly({ ...spring(ok ? x + side * w : x, go), side, w, late: !!ok, pages: [[b, ok ? -side * w : 0], ...(pg ? [[pg, ok ? 0 : side * w]] : [])] });
  }
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); dlg.addEventListener('touchmove', hold, { passive: false });
}

// ---------- inside the app ----------
// The phone's Back button on the page of a day goes back to the plan. True when there was something to go back from.
onBack(() => { if (view !== 'day' || !plan() || !host.getClientRects().length) return false; A.view('over'); return true; });
// --at and --ax are where the page starts, seen from a sticky strip, and --aw is its width, so the glow painted on the strip lines up with the one behind it.
// The page scrolls in the app's <main>, so the banner is measured from there: --y keeps its title in view while it folds up. --foot is the height of the dock, --pad the app's own top padding, which sticky offsets count from.
let scroller = null, pad = 0, told = false, overY = 0; const toTop = () => scroller?.scrollTo(0, 0);
function tint() { const page = dlg.open ? dlg : scroller?.parentNode; if (page) for (const e of dlg.open ? $$('.lh,.tb3', dlg) : $$('#ban')) { const p = page.getBoundingClientRect(), b = e.getBoundingClientRect(); e.style.setProperty('--at', p.top - b.top + 'px'); e.style.setProperty('--ax', p.left - b.left + 'px'); e.style.setProperty('--aw', p.width + 'px'); } }
function onScroll() { tint(); const b = $('#ban'); if (b && scroller) b.style.setProperty('--y', clamp(scroller.getBoundingClientRect().top + pad + parseFloat(getComputedStyle(b).top) + 74 - b.getBoundingClientRect().top, 0, 74) + 'px'); }
function fit() { const r = scroller.getBoundingClientRect(); if (!r.height) return; pad = parseFloat(getComputedStyle(scroller).paddingTop); wrap.style.setProperty('--pad', pad + 'px'); wrap.style.setProperty('--foot', Math.max(0, innerHeight - r.bottom) + 'px'); for (const [k, c] of [['calm', 'reduce-motion'], ['autoplay', 'autoplay']]) wrap.classList.toggle(k, document.documentElement.classList.contains(c)); onScroll(); }
export function attachWorkout(slot, main) {
  const el = scroller = main, ro = new ResizeObserver(fit); slot.append(host); for (const d of [dlg, sht]) if (d.open) { d.close(); d.showModal(); }
  el.addEventListener('scroll', onScroll, { passive: true }); ro.observe(host); ro.observe(el); fit();
  if (hurt && !told) { told = true; setTimeout(toast, 0, `${S.log.length || S.plans.length ? 'Some of your saved workout data could not be read.' : 'Your saved workouts could not be read, so this tab starts empty.'}${hurt === 'kept' ? (native ? ' A copy of the old data stays on this phone.' : ' A copy of the old data stays in this browser.') : ''}`); }
  return () => { closePop(); ro.disconnect(); el.removeEventListener('scroll', onScroll); if (host.parentNode === slot) host.remove(); };
}
// For vault.js, which keeps the second copy.
export { ex as exerciseOf } from './core.js';
export const findExercises = q => { const used = inUse(), all = [...S.custom, ...LIB]; return search(all.filter(e => !e.old || used.has(e.id)), q, all); };
// A running workout that ended by itself, for the question in ended.jsx, and the answer to it.
export const endedWorkout = () => { const r = S.run; return over(r) ? { start: r.start, name: r.name.trim() || 'Workout', sets: r.ex.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0), dur: (endOf(r) - r.start) / 1000 } : null; };
export const endWorkout = keep => { if (over(S.run)) keep ? A.finish() : drop(); };
export const liveWorkout = () => S, onWorkoutSaved = f => { saved = f; }, onWorkoutTaken = f => { taken = f; }, workoutDamaged = () => !!damaged;
// True while storage holds exactly what this window last saved or read.
export const workoutStored = () => { try { return store.getItem(workoutKey) === written; } catch { return false; } };
export const workoutIdle = () => !stack.length && !dlg.open && !sht.open && !popEl && !dragging && !stale && (toastEl.hidden || !$('button', toastEl));
export function adoptWorkout(next) { guest = !!next.run && JSON.stringify(next.run) !== JSON.stringify(S.run); setS(next); undoTo = putBack = null; fixSel(); const text = JSON.stringify(S); saved(); try { saveData(store, workoutKey, text); written = text; } catch { /* the warning comes with the next save */ } render(); }
// The running workout with what the other side changed in it. An open page stays open and shows it.
export const workoutHeld = () => dragging;
export function takeRun(run) {
  guest ||= workoutIdle();
  Object.assign(S.run, { rest: undefined, work: undefined }, JSON.parse(JSON.stringify(run))); undoTo = putBack = null; if ($('button', toastEl)) toastEl.hidden = true;
  save(); render(); if (stack.length && !sht.open) draw(true);
}
// Another window saved. Its copy is taken once no page or sheet is open here, and onWorkoutTaken's function is told.
export function reloadWorkout(sure) { if (!sure) { let now = written; try { now = store.getItem(workoutKey); } catch { /* blocked */ } if (now === written || now === null) return; } stale = true; fresh(); }
// For the backup in Settings.
export const currentWorkout = () => JSON.parse(JSON.stringify(S));
export function replaceWorkout(next) {
  const s = validWorkout(next), text = JSON.stringify(s); saved(); try { saveData(store, workoutKey, text); written = text; } catch { return false; }
  setS(s); undoTo = putBack = null; full = false; toastEl.hidden = true; setView('over'); fixSel(); save(); home(); return true;
}
fixSel(); render();
