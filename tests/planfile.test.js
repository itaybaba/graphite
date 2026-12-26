import test from 'node:test';
import assert from 'node:assert/strict';
import * as z from 'zod/v4';
import {library} from '../src/workout/library.js';
import {readPlan, writePlan} from '../src/workout/planfile.js';
import {blankWorkout, validWorkout} from '../src/workout/store.js';
import {workoutParts} from '../src/records.js';
import {tools} from '../hub/tools.js';

const lib = library();
let n = 0;
const read = (file, own = []) => readPlan(typeof file==='string' ? file : JSON.stringify(file), {own, lib, uid: () => 'u'+(++n), fresh: () => [{t:'N',w:20,r:10,rest:60}]});
const by = own => id => [...lib, ...own].find(e => e.id===id);
const bare = p => ({...p, id: 0, days: p.days.map(d => ({...d, id: 0, ex: d.ex.map(e => ({...e, id: 0}))}))});
const mine = {id: 'c-1', name: 'Garage row', eq: 'Barbell', p: ['lats'], s: ['biceps'], pt: 'Horizontal Pull', rt: 'wr', url: 'https://example.com/a', how: ['Pull', 'Lower']};
const plan = {id: 'p1', name: 'Push & pull', type: 'week', goal: 'Bulking', level: 'Advanced', note: 'Two notes', days: [
  {id: 'd1', name: 'A', day: 1, ex: [
    {id: 'e1', x: lib[0].id, ss: true, sets: [{t:'W',w:20,r:12,rest:30},{t:'N',w:62.5,r:8,rest:120},{t:'N',w:62.5,r:8,rest:120},{t:'F',w:40,r:15,rest:0}]},
    {id: 'e2', x: 'c-1', sets: [{t:'N',w:50,r:10,rest:60}]}]},
  {id: 'd2', name: 'Off', day: 3, ex: [], rest: true},
  {id: 'd3', name: 'Any', day: null, ex: lib.filter(e => e.rt!=='wr').slice(0,3).concat(lib.find(e => e.rt==='c')).map((e,i) => ({id: 'x'+i, x: e.id, sets: [e.rt==='c' ? {t:'N',m:20,km:3.5,kc:200,rest:0} : e.rt==='d' ? {t:'N',s:45,rest:30} : e.rt==='rd' ? {t:'N',r:5,s:30,rest:30} : {t:'N',r:12,rest:30}]}))}
]};
const saved = validWorkout({...blankWorkout(), plans: [plan], custom: [mine]});

test('a plan file brings the same plan back', () => {
  const text = writePlan(saved.plans[0], by(saved.custom)), again = read(text, saved.custom);
  assert.deepEqual(bare(again.plan), bare(saved.plans[0]));
  assert.notEqual(again.plan.id, 'p1');
  assert.deepEqual([again.custom, again.unknown], [[], []]);
  // On a device that does not have the custom exercise it comes along.
  const other = read(text);
  assert.deepEqual(other.unknown, []);
  assert.deepEqual({...other.custom[0], id: 'c-1'}, saved.custom[0]);
  assert.equal(other.plan.days[0].ex[1].x, other.custom[0].id);
  assert.equal(JSON.parse(text).days[0].exercises[0].sets[1].count, 2);
});

test('every exercise of the library is found again by its name', () => {
  for (const e of lib) {
    const got = read({days: [{name: 'A', exercises: [{exercise: e.name}]}]});
    assert.equal(got.plan.days[0].ex[0].x, e.id, e.name);
  }
});

test('an exercise that is not recognised is kept without muscles', () => {
  const got = read({format: 'graphite-workout-plan', version: 1, name: 'From a friend', days: [
    {name: 'A', weekday: 'monday', exercises: [{exercise: 'Zorb Wobble', sets: [{count: 3, weight_kg: 30, reps: 8, rest_seconds: 90}]}, {exercise: 'Moon walk', sets: [{minutes: 12}]}]},
    {name: 'B', exercises: [{exercise: 'zorb wobble', sets: [{reps: 5}]}]}]});
  assert.deepEqual(got.unknown, ['Zorb Wobble', 'Moon walk']);
  assert.deepEqual(got.custom.map(c => [c.name, c.p, c.s, c.rt]), [['Zorb Wobble', [], [], 'wr'], ['Moon walk', [], [], 'c']]);
  const [a, b] = got.plan.days;
  assert.equal(a.day, 1);
  assert.deepEqual(a.ex[0].sets, Array(3).fill({t:'N',w:30,r:8,rest:90}));
  assert.equal(a.ex[1].sets[0].m, 12);
  assert.equal(b.ex[0].x, a.ex[0].x);
  // It survives a restart, syncs, and the next import finds it instead of making another one.
  const S = validWorkout(JSON.parse(JSON.stringify({...blankWorkout(), plans: [got.plan], custom: got.custom})));
  assert.deepEqual(S.custom[0].p, []);
  assert.ok([...workoutParts.flatten(S)].every(([k,v]) => workoutParts.valid(k,v)));
  const twice = read(writePlan(S.plans[0], by(S.custom)), S.custom);
  assert.deepEqual([twice.custom, twice.unknown], [[], []]);
});

test('small differences in a name do not matter, and a doubtful name is not guessed', () => {
  const id = name => { const g = read({days: [{name: 'A', exercises: [{exercise: name}]}]}); return g.unknown.length ? null : g.plan.days[0].ex[0].x; };
  const e = lib.find(e => /^Barbell .*Press$/.test(e.name)), w = e.name.split(' ');
  assert.equal(id(e.name.toUpperCase()), e.id);
  assert.equal(id(w.slice(1).join('-')+' (Barbell)'), e.id);
  assert.equal(id('Press'), null);
});

test('a file that is not a plan is refused with a clear message', () => {
  for (const bad of ['', 'hello', '[]', '{}', '{"app":"Graphite","log":[]}', '{"format":"other","days":[]}', 'null']) assert.throws(() => read(bad), e => e.told && /not a workout plan/.test(e.message));
  assert.throws(() => read({format: 'graphite-workout-plan', version: 2, days: []}), /newer Graphite/);
  assert.throws(() => read({days: [null]}), /Day 1/);
  assert.throws(() => read({days: [{name: 'A', exercises: [{sets: []}]}]}), /has no name/);
  assert.throws(() => read({days: [{name: 'A', exercises: [{exercise: 'Dip', sets: 3}]}]}), /sets of Dip/);
  // Odd values inside a real plan fall back.
  const odd = read({name: 5, goal: 'x', days: [{weekday: 9, exercises: [{exercise: lib[0].name, sets: [{reps: -4, weight_kg: '60 kg', count: 1e9, type: 'constructor'}]}]}]});
  assert.deepEqual([odd.plan.name, odd.plan.goal, odd.plan.days[0].name, odd.plan.days[0].day, odd.plan.days[0].ex[0].sets.length], ['Imported plan', 'Maintaining', 'Day 1', null, 60]);
  assert.deepEqual(odd.plan.days[0].ex[0].sets[0], {t:'N',w:60,r:0,rest:60});
});

test('a plan file fits the assistant tools', () => {
  const file = JSON.parse(writePlan(saved.plans[0], by(saved.custom)));
  const got = z.object(tools.find(t => t.name==='create_plan').input).parse(file);
  assert.deepEqual(got.days, file.days);
  const view = tools.find(t => t.name==='get_plan').run({work: () => ({...saved, cur: 'p1'})}, {});
  assert.deepEqual(bare(read(view, saved.custom).plan), bare(saved.plans[0]));
});

test('a rest day keeps its exercises, and what an exercise cannot log is named', () => {
  const read = f => readPlan(JSON.stringify(f), {own:[], lib, uid: () => 'u'+(++n), fresh:() => [{t:'N',w:20,r:10,rest:60}]});
  const got = read({format:'graphite-workout-plan', version:1, name:'x', days:[{name:'Rest', rest_day:true, exercises:[{exercise:'Split Squat', sets:[{count:3,reps:10,weight_kg:20}]}, {exercise:'Weighted Plank', sets:[{seconds:40,weight_kg:20,reps:0}]}, {exercise:'Push-up', sets:[{reps:10,weight_kg:5}]}]}]});
  const [day] = got.plan.days; assert.equal(day.rest, true); assert.equal(day.ex.length, 3);
  assert.deepEqual(day.ex[0].sets, Array(3).fill({t:'N',w:20,r:10,rest:60})); assert.deepEqual(day.ex[1].sets, [{t:'N',w:20,s:40,rest:60}]);
  assert.deepEqual(got.left, [{name:'Push-up', what:['weight']}]);
});
