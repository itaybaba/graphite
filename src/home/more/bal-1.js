// How the training is spread over the body: what gets a lot, what gets little, and what is left out.
import {GROUPS, MUS, add, count, daysBetween, groupBy, percent, shift, show} from '../tools.js';
import {TT} from '../../workout/tinytrain.js';

const spans = {days:[30,7,90]};
const muscles = Object.keys(MUS), groups = GROUPS.map(([name])=>name);
const groupsOf = list=>GROUPS.filter(([,own])=>list.some(muscle=>own.includes(muscle))).map(([name])=>name);
const strength = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
// The exercises of the last days that train a muscle, each with its number of working sets.
const setsOf = facts=>facts.flatMap(fact=>fact.done.filter(one=>one.trains));
const latest = (train,days)=>setsOf(train.between(shift(train.today,1-days),train.today));
const total = list=>add(list,one=>one.n);
const those = (list,...patterns)=>total(list.filter(one=>patterns.includes(one.e.pt)));
// Dips are saved as vertical pushes and upright rows as vertical pulls, but neither goes overhead. A handstand push-up does.
const push = pt=>pt==='Horizontal Push' || pt==='Vertical Push', pull = pt=>pt==='Horizontal Pull' || pt==='Vertical Pull';
const overhead = e=>push(e.pt) && e.p.includes('shoulders') && (e.pt==='Vertical Push' || !e.p.includes('chest')), above = e=>e.pt==='Vertical Pull' && (e.p.includes('lats') || e.p.includes('chest'));
const where = (list,is)=>total(list.filter(one=>is(one.e)));
// How many sets each muscle or group got. of says which ones an exercise counts for.
const tally = (list,of=e=>e.p)=>{ const by = new Map(); for (const {e,n} of list) for (const key of of(e)) by.set(key,(by.get(key)||0)+n); return by; };
const most = by=>[...by].sort((a,b)=>b[1]-a[1]);
// In the square tile a value with its word next to it leaves too little room for a long muscle name, so there the word goes below.
const narrow = size=>size[0]===2;
// Before the first workout the tile has its own words for it.
const none = (train,text)=>train.first?{none:text}:null;
// other is said when there were strength sets, but none that this widget is about.
const noSets = (train,time,list=[],other='')=>none(train,list.length?other:'No strength sets in '+time);
const spanOf = of=>of.days+' days';
// Parts with nothing in them are left out, but one part alone is no comparison.
const parts = pairs=>{ const all = pairs.map(([key,value])=>({key,value})), empty = all.find(p=>!p.value); return all.filter(p=>p.value || (p===empty && all.filter(p=>p.value).length<2)); };

const compound = ['Squat / Lunge Pattern','Hinge Pattern','Horizontal Push','Vertical Push','Horizontal Pull','Vertical Pull','Olympic Lift'];
const moves = [['Squat or lunge',e=>e.pt==='Squat / Lunge Pattern'],['Hinge',e=>e.pt==='Hinge Pattern'],['Push',e=>push(e.pt) && !overhead(e)],['Push overhead',overhead],['Pull',e=>pull(e.pt) && !above(e)],['Pull from above',above]];
const lower = ['glutes','abductors','quads','hamstrings','adductors','calves','shins'], middle = ['abs','obliques','lowerback'];
const front = ['chest','abs','obliques','shoulders','biceps','quads','shins'], back = ['lats','traps','rotatorcuff','lowerback','reardelts','triceps','glutes','hamstrings','calves'];
const pairs = [['chest','lats'],['shoulders','reardelts'],['biceps','triceps'],['quads','hamstrings'],['adductors','abductors']];
const kits = [['Weights',['Barbell','Dumbbell','Kettlebell','EZ bar']],['Machines',['Machine','Cable']],['Body weight',['Body weight']]];
const kitOf = eq=>kits.find(([,own])=>own.includes(eq))?.[0] || 'Small kit';

export default ['Muscles',[
  ['Balance',[
    {id:'bal-pushpull', name:'Push and pull, {days}', kind:'stack', asks:spans, train:true, words:'balance ratio press row horizontal vertical sets',
      get({train,of}) {
        const list = latest(train,of.days), out = where(list,e=>push(e.pt)), back = where(list,e=>pull(e.pt));
        return out+back?{parts:[{key:'Push',value:out},{key:'Pull',value:back}], note:count(out+back,'set')}:none(train,'No push or pull sets in '+of.days+' days');
      }},
    {id:'bal-angle', name:'Overhead pushes and pulls, {days}', kind:'lanes', asks:spans, train:true, words:'vertical horizontal level press pulldown pull-up row angle share',
      get({train,of}) {
        const list = latest(train,of.days);
        const rows = [['Pushes',push,overhead,'overhead'],['Pulls',pull,above,'from above']].map(([name,way,high,from])=>{
          const all = where(list,e=>way(e.pt)), share = where(list,high)/all*100;
          return {name, value:all?share:null, text:all?percent(share)+' '+from:'none'};
        });
        return rows.some(row=>row.value!==null)?{rows, full:100}:none(train,'No push or pull sets in '+of.days+' days');
      }},
    {id:'bal-upperlow', name:'Upper and lower days, {days}', kind:'stack', asks:spans, train:true, words:'mixed full body split legs training balance',
      get({train,of}) {
        const by = groupBy(train.between(shift(train.today,1-of.days),train.today),fact=>fact.date), days = {Upper:0, Lower:0, Mixed:0};
        for (const facts of by.values()) {
          const sides = setsOf(facts).flatMap(one=>one.e.p).filter(muscle=>!middle.includes(muscle)).map(muscle=>lower.includes(muscle));
          if (sides.length) days[sides.every(low=>low)?'Lower':sides.some(low=>low)?'Mixed':'Upper']++;
        }
        const all = add(Object.values(days));
        return all?{parts:parts(Object.entries(days)), note:count(all,'day')}:none(train,'No upper or lower days in '+of.days+' days');
      }},
    {id:'bal-front', name:'Front against back of the body, 8 weeks', kind:'swing', train:true, words:'balance anterior posterior chain sets muscles',
      get({train}) {
        const points = train.weeks(8).map(start=>{
          const list = setsOf(train.between(start,shift(start,6))), side = own=>where(list,e=>e.p.some(muscle=>own.includes(muscle))), a = side(front), b = side(back);
          return {value:a+b?a-b:null, now:start===train.week};
        });
        if (points.every(p=>p.value===null)) return none(train,'No front or back sets in 8 weeks');
        const {value} = points.at(-1);
        return {value:value===null?null:Math.abs(value), unit:Math.abs(value)===1?'set':'sets', when:(value>0?'more front ':value<0?'more back ':value===0?'apart ':'')+'this week', points};
      }},
    {id:'bal-pairs', name:'Opposing muscles, {days}', kind:'table', asks:spans, train:true, words:'balance antagonist chest lats biceps triceps quads hamstrings delts thighs hips sets',
      get({train,of,size}) {
        const list = latest(train,of.days), by = tally(list), n = muscle=>by.get(muscle)||0;
        const rows = pairs.filter(pair=>pair.some(n)).map(([a,b])=>[MUS[a],show(n(a))+' / '+show(n(b)),MUS[b]]), hidden = rows.length-(size[1]>2?8:4);
        return rows.length?{head:['Muscle','Sets','Opposite'], rows, ...(hidden>0?{when:'+'+hidden+' more'}:{})}:noSets(train,spanOf(of),list,'No opposing muscles in '+spanOf(of));
      }}
  ]],
  ['Movements and equipment',[
    {id:'bal-moves', name:'Basic movements, 7 days', kind:'checks', train:true, words:'patterns squat lunge hinge push pull overhead covered',
      get({train}) {
        if (!train.first) return null;
        const list = latest(train,7), items = moves.map(([name,is])=>[name,where(list,is)>0]);
        return {value:items.filter(([,on])=>on).length, unit:'of 6', items};
      }},
    {id:'bal-compound', name:'Compound against isolation, {days}', kind:'ring', asks:spans, train:true, words:'big lifts multi joint single share sets',
      get({train,of}) {
        // The app saves every own exercise as isolation without asking, so there that says nothing.
        const own = new Set(train.S.custom.map(e=>e.id)), list = latest(train,of.days), big = those(list,...compound);
        const small = those(list.filter(one=>!one.e.gone && !own.has(one.x)),'Isolation','Joint Action'), share = big/(big+small);
        return big+small?{share, value:percent(share*100), note:'compound'}:noSets(train,spanOf(of),list,'No compound or isolation sets');
      }},
    {id:'bal-kit', name:'Equipment split, {days}', kind:'stack', asks:spans, train:true, words:'free weights barbell dumbbell machines cable body weight small kit bands sets',
      get({train,of}) {
        const all = latest(train,of.days), list = all.filter(one=>!one.e.gone), by = tally(list,e=>[kitOf(e.eq)]);
        return list.length?{parts:parts(['Weights','Machines','Body weight','Small kit'].map(key=>[key,by.get(key)||0])), note:count(total(list),'set')}:noSets(train,spanOf(of),all,'Only deleted exercises');
      }}
  ]],
  ['Breaks and gaps',[
    {id:'bal-never', name:'Muscles never trained directly', kind:'list', train:true, words:'missing untouched neglected main exercises',
      get({train,size}) {
        if (!train.first) return null;
        const had = new Set(train.done().filter(one=>strength(one.e)).flatMap(one=>one.e.p)), never = muscles.filter(muscle=>!had.has(muscle));
        if (!never.length) return {none:'All 20 muscles trained'};
        const offers = tally([...TT.map(([,,,p,,pt,rt])=>({p,pt,rt})),...train.S.custom].filter(strength).map(e=>({e,n:1})));
        return {when:narrow(size)?'exercises in app':'in the app', rows:never.map(muscle=>[muscle,offers.get(muscle)||0]).sort((a,b)=>b[1]-a[1]).map(([muscle,n])=>[MUS[muscle],narrow(size)?n:count(n,'exercise')])};
      }},
    {id:'bal-rounds', name:'Rounds of all 10 muscle groups, 90 days', kind:'facts', train:true, words:'full body cycle complete whole',
      get({train}) {
        const by = groupBy(train.between(shift(train.today,-89),train.today),fact=>fact.date);
        let rounds = 0, took = null, start = null, open = new Set();
        for (const [day,facts] of by) {
          const had = setsOf(facts).flatMap(one=>groupsOf(one.e.p));
          if (!had.length) continue;
          start ??= day;
          had.forEach(group=>open.add(group));
          if (open.size===groups.length) { rounds++; took = daysBetween(start,day)+1; start = null; open = new Set(); }
        }
        return rounds || open.size?{cells:[[rounds,undefined,'Rounds done'],[took,took===1?'day':'days','Latest took'],[open.size,'of 10','This round']]}:none(train,'No muscle trained in 90 days');
      }},
    {id:'bal-skipped', name:'Weeks without training a muscle', kind:'list', train:true, words:'skipped missed neglected 12 weeks consistency',
      get({train,size}) {
        const weeks = train.first?train.weeks(13).slice(0,-1).filter(start=>shift(start,6)>=train.first):[];
        if (weeks.length<2) return none(train,'Needs 2 full weeks');
        const had = new Map();
        for (const start of weeks) for (const muscle of tally(setsOf(train.between(start,shift(start,6)))).keys()) had.set(muscle,(had.get(muscle)||0)+1);
        if (!had.size) return {none:'No muscle trained in '+weeks.length+' weeks'};
        // A muscle trained at some other time, but in none of these weeks, was skipped the most. One never trained is left out.
        const ever = tally(train.done().filter(one=>strength(one.e)).map(({e})=>({e,n:1})));
        const skipped = most(new Map([...ever.keys()].map(muscle=>[muscle,weeks.length-(had.get(muscle)||0)])));
        return {when:narrow(size)?'of '+weeks.length+' weeks':'full weeks', rows:skipped.map(([muscle,n])=>[MUS[muscle],narrow(size)?n:n+' of '+weeks.length])};
      }}
  ]],
  ['Variety and change',[
    {id:'bal-tried', name:'Exercises tried by muscle group', kind:'rows', train:true, words:'variety different number all time',
      get({train}) {
        const all = most(tally(train.done().filter(one=>strength(one.e)).map(({e})=>({e,n:1})),e=>groupsOf(e.p)));
        return all.length?{rows:all.slice(0,7).map(([name,value])=>({name,value,text:show(value)})), ...(all.length>7?{note:'top 7 of '+all.length}:{})}:null;
      }},
    {id:'bal-rely', name:'Sets from top exercise, by muscle', kind:'list', train:true, words:'rely one most used share variety dependent',
      get({train}) {
        const by = new Map();
        for (const {x,e,n} of latest(train,60)) for (const muscle of e.p) { if (!by.has(muscle)) by.set(muscle,new Map()); by.get(muscle).set(x,(by.get(muscle).get(x)||0)+n); }
        const rows = [...by].map(([muscle,uses])=>({muscle, sets:add([...uses.values()]), top:Math.max(...uses.values())})).filter(one=>one.sets>=6).sort((a,b)=>b.top/b.sets-a.top/a.sets || b.sets-a.sets);
        return rows.length?{when:'60 days', rows:rows.map(({muscle,sets,top})=>[MUS[muscle],percent(top/sets*100)])}:none(train,'No muscle with 6 sets in 60 days');
      }},
    {id:'bal-backback', name:'Muscle groups trained 2 days in a row', kind:'list', train:true, words:'two consecutive back to back rest recovery',
      get({train}) {
        const by = groupBy(train.between(shift(train.today,-30),train.today),fact=>fact.date), times = new Map();
        const on = new Map([...by].map(([day,facts])=>[day,new Set(setsOf(facts).flatMap(one=>groupsOf(one.e.p)))]));
        for (const [day,had] of on) for (const group of had) if (on.get(shift(day,-1))?.has(group)) times.set(group,(times.get(group)||0)+1);
        return times.size?{when:'30 days', rows:most(times).map(([group,n])=>[group,count(n,'time')])}:none(train,'Never in 30 days');
      }},
    {id:'bal-moved', name:'Biggest changes in sets per muscle', kind:'table', train:true, words:'more less work up down rise drop month before',
      get({train,size}) {
        const {today,first} = train;
        if (!first || first>shift(today,-55)) return none(train,'Needs 8 weeks of workouts');
        const now = tally(latest(train,28)), was = tally(setsOf(train.between(shift(today,-55),shift(today,-28))));
        if (!was.size) return {none:'No muscles in the 28 days before'};
        const all = muscles.map(muscle=>{ const a = was.get(muscle)||0, b = now.get(muscle)||0; return {name:MUS[muscle], sets:show(a)+' to '+show(b), change:b-a}; }).filter(one=>one.change);
        if (!all.length) return {none:'No muscle changed in 28 days'};
        const rows = all.sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)).slice(0,size[1]>2?8:4);
        return {when:'28 days vs 28 before', head:['Muscle','Sets','Change'], rows:rows.map(({name,sets,change})=>[name,sets,(change>0?'+':'−')+show(Math.abs(change))])};
      }}
  ]]
]];
