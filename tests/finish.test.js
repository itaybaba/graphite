import test from 'node:test';
import assert from 'node:assert/strict';
import {blankWorkout,endOf,intoPlan,over,validWorkout} from '../src/workout/store.js';

const set = (w,done)=>({t:'N',w,r:8,rest:90,...(done && {done:true})});
const ex = (id,w,more={})=>({id,x:'Exercise '+id,sets:[set(w)],...more});
// A plan day, and a running workout of it: run changes the copy, the way a person does during the workout.
function after(plan,run) {
  const S = validWorkout({...blankWorkout(),cur:'p',plans:[{id:'p',name:'Plan',type:'week',goal:'Bulking',level:'Beginner',days:[{id:'d',name:'Push',day:1,ex:plan},{id:'other',name:'Pull',day:2,ex:[ex('z',5)]}]}],
    run:{day:'d',plan:'p',name:'Push',start:5,i:0,ex:run(structuredClone(plan))}});
  intoPlan(S,S.run); assert.deepEqual(S.plans[0].days[1].ex,[ex('z',5)]); assert.deepEqual(validWorkout(S).plans,S.plans);
  return S.plans[0].days[0].ex;
}
const order = l=>l.map(e=>e.id+(e.ss?'+':'')).join(' ');
const added = (id,more)=>ex(id,20,{add:true,...more});

test('an exercise added during a workout is in the plan day afterwards, with its sets',()=>{
  const l = after([ex('a',50),ex('b',60)],r=>[...r,{...added('n'),sets:[set(22.5,true),set(25,true),set(25)]}]);
  assert.deepEqual(l,[ex('a',50),ex('b',60),{id:'n',x:'Exercise n',sets:[set(22.5),set(25),set(25)]}]);
});
test('it is kept without a set done too, and more than one keep their order',()=>{
  assert.equal(order(after([ex('a',50)],r=>[...r,added('n'),added('m')])),'a n m');
});
test('it stands where it was put in the workout',()=>{
  const plan = [ex('a',50),ex('b',60),ex('c',70)];
  assert.equal(order(after(plan,([a,b,c])=>[a,added('n'),b,c])),'a n b c');
  assert.equal(order(after(plan,([a,b,c])=>[added('n'),a,b,c])),'n a b c');
  // b was deleted in this workout only: it stays in the plan.
  assert.equal(order(after(plan,([a,,c])=>[a,c,added('n')])),'a b c n');
});
test('supersets of the plan stay together, and new links are kept',()=>{
  const pair = [ex('a',50,{ss:true}),ex('b',60),ex('c',70)];
  assert.equal(order(after(pair,([a,b,c])=>[{...a,ss:undefined},added('n'),b,c])),'a+ b n c');
  assert.equal(order(after(pair,([a,b,c])=>[a,b,{...c,ss:true},added('n')])),'a+ b c+ n');
  assert.equal(order(after(pair,([a,b,c])=>[a,added('n',{ss:true}),b,c])),'a+ n+ b c');
  assert.equal(order(after([ex('a',50)],([a])=>[a,added('n',{ss:true}),added('m')])),'a n+ m');
});
test('done weights go into the plan, whatever an older version had set',()=>{
  const l = after([ex('a',50),ex('b',60)],([a,b])=>[{...a,sets:[set(55,true)]},b]);
  assert.deepEqual(l,[ex('a',55),ex('b',60)]); assert.equal(validWorkout({...blankWorkout(),keep:false}).keep,true);
});
test('what is not an added exercise never gets into the plan twice',()=>{
  // The plan day was written again meanwhile, so its exercises have new ids.
  const S = validWorkout({...blankWorkout(),plans:[{id:'p',name:'Plan',type:'week',goal:'Bulking',level:'Beginner',days:[{id:'d',name:'Push',day:1,ex:[ex('new',50)]}]}],run:{day:'d',plan:'p',name:'Push',start:5,i:0,ex:[ex('a',50)]}});
  intoPlan(S,S.run); assert.equal(order(S.plans[0].days[0].ex),'new');
  intoPlan(S,{...S.run,day:'gone'}); intoPlan(S,{...S.run,plan:null,day:null}); // a deleted day, a workout without a plan
});
test('a workout is over four hours after its last logged set, and ended with that set',()=>{
  const h = 36e5, start = 1e12, run = {name:'Push',start,i:0,ex:[ex('a',50)]};
  assert.equal(over(null),false); assert.equal(over(run,start+4*h-1),false); assert.equal(over(run,start+4*h),true);
  const last = start+3*h, long = validWorkout({...blankWorkout(),run:{...run,last}}).run; assert.equal(long.last,last);
  assert.equal(over(long,start+5*h),false); assert.equal(endOf(long,start+5*h),start+5*h);
  assert.equal(over(long,last+4*h),true); assert.equal(endOf(long,last+30*h),last);
  // From a version that did not keep the time of the last set: 40 seconds and the rest for each one that is done.
  const old = {...run,ex:[{...ex('a',50),sets:[set(50,true),set(50,true),set(50)]}]};
  assert.equal(endOf(old,start+20*h),start+2*(40+90)*1000);
});
