import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EX} from '../src/workout/exercises.js';
import {RETIRED} from '../src/workout/retired.js';
import {MUS, EQUIP, PATTERNS, RT, validWorkout, blankWorkout} from '../src/workout/store.js';

test('every library exercise has a unique name and valid data', () => {
  const kit = ['Body weight', ...EQUIP.flatMap(e => e[1])];
  assert.equal(new Set(EX.map(e => e[0])).size, EX.length);
  for (const [name, eq, p, s, pt, rt, how] of EX) {
    assert.ok(kit.includes(eq), name); assert.ok(p.length && [...p, ...s].every(m => Object.hasOwn(MUS, m)), name);
    assert.ok(PATTERNS.includes(pt), name); assert.ok(RT.some(r => r[0] === rt), name); assert.ok(Array.isArray(how), name);
  }
});

test('retired exercises stay in the library and the joint actions are there', () => {
  const names = new Set(EX.map(e => e[0]));
  assert.equal(new Set(RETIRED).size, RETIRED.length);
  for (const n of RETIRED) assert.ok(names.has(n), n);
  const joints = EX.filter(e => e[4] === 'Joint Action');
  assert.equal(joints.length, 34); assert.ok(joints.every(e => e[5] === 'wr' && e[6].length && !RETIRED.includes(e[0])));
  assert.equal(EX.length - RETIRED.length, 579);
});

test('a custom exercise may use the Joint Action pattern', () => {
  const w = validWorkout({...blankWorkout(), custom: [{id: 'c-1', name: 'Thumb Flexion', eq: 'Other', p: ['forearms'], s: [], pt: 'Joint Action', rt: 'wr'}]});
  assert.equal(w.custom[0].pt, 'Joint Action');
});
