import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EX} from '../src/workout/exercises.js';
import {TT} from '../src/workout/tinytrain.js';
import {library} from '../src/workout/library.js';
import {search} from '../src/workout/search.js';
import {MUS, EQUIP, PATTERNS, RT, validWorkout, blankWorkout} from '../src/workout/store.js';

test('every library exercise has a unique name and valid data', () => {
  const kit = ['Body weight', ...EQUIP.flatMap(e => e[1])];
  assert.equal(new Set(EX.map(e => e[0])).size, EX.length);
  for (const [name, eq, p, s, pt, rt, how] of EX) {
    assert.ok(kit.includes(eq), name); assert.ok(p.length && [...p, ...s].every(m => Object.hasOwn(MUS, m)), name);
    assert.ok(PATTERNS.includes(pt), name); assert.ok(RT.some(r => r[0] === rt), name); assert.ok(Array.isArray(how), name);
  }
});

test('the offered list is TinyTrain and the cardio, and nothing already logged is lost', () => {
  const LIB = library(), shown = LIB.filter(e => !e.old), kit = ['Body weight', ...EQUIP.flatMap(e => e[1])], old = new Map(EX.map(e => [e[0], e]));
  assert.equal(shown.length, 762); assert.equal(TT.length, 762);
  assert.equal(new Set(LIB.map(e => e.id)).size, LIB.length); assert.equal(new Set(shown.map(e => e.name.toLowerCase())).size, shown.length);
  for (const e of shown) assert.ok(kit.includes(e.eq) && e.p.length && [...e.p, ...e.s].every(m => Object.hasOwn(MUS, m)) && PATTERNS.includes(e.pt) && RT.some(r => r[0] === e.rt), e.name);
  // Every exercise the app has ever had still resolves, and what was logged under it keeps its meaning.
  const byId = new Map(LIB.map(e => [e.id, e]));
  // Split Squat was a timed stretch up to 0.33. A set logged then still shows its seconds (label in core.js).
  for (const [id, e] of old) assert.equal(byId.get(id)?.rt, id === 'Split Squats' ? 'wr' : e[5], id);
});

test('search forgives spelling and knows other names and muscles', () => {
  const LIB = library(), shown = LIB.filter(e => !e.old), top = (q, n = 5) => search(shown, q, LIB).slice(0, n).map(e => e.name);
  for (const q of ['inner thighs', 'iner thges', 'groin']) assert.ok(top(q)[0].includes('Adductor') && search(shown, q, LIB).every(e => e.p.includes('adductors')), q);
  assert.ok(top('abdactors').includes('Abductor Machine') && top('abdactors').includes('Adductor Machine'));
  assert.ok(search(shown, 'outer hips', LIB).every(e => e.p.includes('abductors')));
  assert.equal(top('kelso shrags')[0], 'Kelso Shrug'); assert.equal(top('rdl')[0], 'Romanian Deadlift'); assert.equal(top('benchpres')[0], 'Barbell Bench Press');
  assert.equal(top('skul crusher')[0], 'Skull Crusher'); assert.equal(top('shuolder press')[0], 'Dumbbell Shoulder Press'); assert.equal(top('chest')[0], 'Barbell Bench Press');
  assert.equal(top('leg raise')[0], 'Hanging Leg Raise'); assert.equal(top('bulgarion')[0], 'Bulgarian Split Squat');
  assert.deepEqual(top('xyzzy'), []); assert.equal(search(shown, '  ', LIB), shown);
});

test('rows are for the lats, with the rear delts as a helper', () => {
  const by = new Map(library().map(e => [e.name, e]));
  for (const e of by.values()) if (/(close|high|low|lat bias).*\brow$/i.test(e.name)) assert.ok(e.p.join() === 'lats' && e.s.includes('reardelts'), e.name);
  for (const n of ['Pull-up', 'Chin-up', 'Lat Pulldown', 'Seated Cable Row', 'High Row', 'Low Row', 'Bilateral Horizontal Pull']) assert.ok(by.get(n).s.includes('rotatorcuff') && !by.get(n).k?.includes('rotatorcuff'), n);
  assert.ok(by.get('Low Row').k.includes('reardelts') && !by.get('High Row').k?.includes('reardelts'));
  for (const e of by.values()) for (const m of e.k || []) assert.ok(e.s.includes(m), e.name);
  const w = validWorkout({...blankWorkout(), custom: [{id: 'c-1', name: 'My row', eq: 'Other', p: ['midback'], s: ['traps', 'lats'], pt: 'Isolation', rt: 'wr'}]});
  assert.deepEqual([w.custom[0].p, w.custom[0].s], [['traps'], ['lats']]);
});

test('main muscles follow the approved leverage review', () => {
  const by = new Map(library().filter(e => !e.old).map(e => [e.name, e])), main = (n, p) => assert.deepEqual([...by.get(n).p].sort(), [...p].sort(), n);
  main('Romanian Deadlift', ['glutes', 'hamstrings']); main('Stiff Leg Deadlift', ['hamstrings']); main('Conventional Deadlift', ['glutes']); main('45 Degree Back Extension', ['glutes', 'hamstrings']);
  main('Split Squat', ['quads', 'glutes']); main('Dip', ['chest', 'triceps']); main('Pallof Press', ['obliques']); main('Single Arm Cable Kickback', ['triceps']);
  for (const n of ['Back Squat', 'Leg Press', 'Walking Lunge']) assert.ok(!by.get(n).s.includes('hamstrings') && by.get(n).s.includes('adductors'), n);
  assert.ok(by.get('Rowing, Stationary').s.includes('rotatorcuff'));
  for (const e of by.values()) assert.equal(new Set([...e.p, ...e.s]).size, e.p.length + e.s.length, e.name);
});

test('a custom exercise may use the Joint Action pattern', () => {
  const w = validWorkout({...blankWorkout(), custom: [{id: 'c-1', name: 'Thumb Flexion', eq: 'Other', p: ['forearms'], s: [], pt: 'Joint Action', rt: 'wr'}]});
  assert.equal(w.custom[0].pt, 'Joint Action');
});
