import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeTraining} from '../src/home/training-figures.js';

const today = '2026-12-22'; // a Tuesday
const LIB = {
  BENCH:{name:'Bench',p:['chest'],s:['triceps'],k:['triceps'],pt:'Horizontal Push',rt:'wr'},
  PULL:{name:'Pull-up',p:['lats'],s:['biceps'],pt:'Vertical Pull',rt:'r'},
  RUN:{name:'Run',p:['quads'],s:['calves'],pt:'Locomotion',rt:'c'}
};
const exerciseOf = id=>LIB[id]?{id,...LIB[id]}:{id,name:'Deleted exercise',p:[],s:[],pt:'Isolation',rt:'wr',gone:true};
let at = 0;
const done = (date,...ex)=>({id:'w'+at,date,at:at++,name:'Workout',day:null,plan:null,dur:1800,ex:ex.map(([x,...sets])=>({x,sets}))});
const gym = (...log)=>makeTraining({plans:[],cur:null,log,notes:{},goals:{},run:null},exerciseOf,today,'Monday');
const run = (m,km,kc)=>['RUN',{t:'N',m,km,kc}], bench = ['BENCH',{t:'N',w:100,r:5}], pull = ['PULL',{t:'N',r:8}];

test('a run without its distance or calories: not known, and not zero',()=>{
  for (const none of [0,undefined]) {
    const t = gym(done('2026-12-15',run(30)),done('2026-12-21',run(30,none,none)));
    for (const measure of ['distance','burned']) {
      assert.equal(t.thisWeek(measure),null); assert.equal(t.thisMonth(measure),null); assert.equal(t.ever(measure),null); assert.equal(t.bestWeek(measure),null);
      assert.deepEqual(t.average(measure),{value:null,weeks:0}); assert.deepEqual(t.versus(measure),{now:null,then:null}); assert.equal(t.summary(t.last())[measure],null);
      assert.equal(t.months(measure)[11].value,null); assert.deepEqual(t.perWeek(measure,2).map(w=>w.value),[null,null]);
      assert.deepEqual(t.days(measure,2).map(d=>d.value),[null,0]); // the run yesterday, and nothing today
    }
    assert.equal(t.thisWeek('cardio'),30);
  }
});

test('no cardio at all is a true zero, and one known distance is enough for a sum',()=>{
  const t = gym(done('2026-12-21',bench)); assert.equal(t.thisWeek('distance'),0); assert.equal(t.thisWeek('burned'),0); assert.equal(t.thisWeek('cardio'),0);
  assert.equal(gym(done('2026-12-21',run(30,5)),done(today,run(20))).thisWeek('distance'),5);
});

test('a week whose distance is not known is left out of the average',()=>{
  assert.deepEqual(gym(done('2026-12-08',run(30,4)),done('2026-12-15',run(30))).average('distance'),{value:4,weeks:1});
});

test('sets without a weight have no volume, for the whole and for the muscle',()=>{
  const t = gym(done(today,pull));
  assert.equal(t.thisWeek('volume'),null); assert.equal(t.muscle('lats').volume(),null); assert.equal(t.muscle('lats').sets(),1);
  assert.equal(t.muscle('chest').volume(),0); assert.equal(gym(done(today,pull,bench)).thisWeek('volume'),500); assert.equal(gym(done(today,run(30))).thisWeek('volume'),0);
});

test('the cardio of a deleted exercise: not known without an amount, and no volume',()=>{
  const t = gym(done(today,['OLD',{t:'N',m:30,km:0,kc:0}]));
  assert.equal(t.thisWeek('cardio'),30); assert.equal(t.thisWeek('distance'),null); assert.equal(t.thisWeek('volume'),0);
});

test('a muscle that only helped is told apart from one that did nothing',()=>{
  const t = gym(done('2026-12-10',bench),done(today,run(10))), triceps = t.muscle('triceps');
  assert.equal(triceps.since(),null); assert.equal(triceps.sets(),0); assert.equal(triceps.helpedSince(),12);
  assert.equal(triceps.helped('2026-12-10'),true); assert.equal(triceps.helped('2026-12-11'),false);
  assert.equal(t.muscle('calves').helpedSince(),null); assert.equal(gym().muscle('chest').helpedSince(),null); // cardio trains no muscle here
});

test('the day of the first workout is known, for the days before it',()=>{
  assert.equal(gym(done('2026-12-15',bench),done('2026-12-10',bench)).first,'2026-12-10'); assert.equal(gym().first,undefined);
});
