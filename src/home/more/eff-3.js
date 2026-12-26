// How hard and heavy the work is, what makes it move up, and the supersets and rests of the plan.
import {options} from '../options.js';
import {add, count, date, daysBetween, groupBy, mean, median, oneRepMax, percent, shift, show, weekdays} from '../tools.js';

const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
const from = (train,n)=>shift(train.today,1-n);
const working = sets=>sets.filter(set=>set.t!=='W');
const loaded = set=>set.w>0 && set.r>0;
// More than 12 reps say little about a max.
const maxOf = sets=>top(sets.map(set=>set.r<=12?oneRepMax(set):0));
// On a machine that helps, more weight is easier. Without the body weight, shares of the added weight say nothing.
const helped = e=>/assist/i.test(e.name);
const whole = e=>e.eq!=='Body weight' && !helped(e);
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const tenth = n=>n && Math.abs(n)<.05?'<0.1':show(+n.toFixed(1));
const change = part=>{ const n = Math.abs(part)*100; return n<.05?'0%':(part>0?'+':'−')+(n<.95?n.toFixed(1):show(Math.round(n)))+'%'; };
const clock = seconds=>{ const s = Math.round(seconds); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const when = (train,w)=>w===train.last()?'last workout':date(w.date,train.today);
const word = (x,train)=>options.lift.word(x,train).trim();
// The square tile has room for the short name only.
const named = ({id,name},train,size)=>size[0]===2?word(id,train):name;

// Every exercise in every workout since a day, with the bests of the 90 days before that workout.
function rated(train,since,best,tell) {
  for (const {e,sessions} of train.done()) {
    const bests = new Map(), of = i=>{ if (!bests.has(i)) bests.set(i,best(sessions[i])); return bests.get(i); };
    for (let i=sessions.length-1;i>=0 && sessions[i].date>=since;i--) {
      const start = shift(sessions[i].date,-90), before = [];
      for (let k=i-1;k>=0 && sessions[k].date>=start;k--) if (of(k)) before.push(of(k));
      tell(sessions[i],before,e,of(i));
    }
  }
}
// Every time the heaviest weight of an exercise went above that of the workout before.
function added(train,n) {
  const since = from(train,n), found = [];
  for (const {e,sessions} of train.done()) {
    if (helped(e)) continue;
    const tops = sessions.map(s=>({date:s.date,sets:s.sets.filter(loaded)})).filter(s=>s.sets.length)
      .map(s=>{ const w = top(s.sets.map(set=>set.w)); return {...s,w,r:top(s.sets.map(set=>set.w===w?set.r:0))}; });
    tops.forEach((now,i)=>{
      const old = tops[i-1];
      if (!old || now.date<since || now.w<=old.w) return;
      let stayed = 1;
      while (tops[i-1-stayed]?.w===old.w) stayed++;
      const back = tops.slice(i).findIndex(s=>s.sets.some(set=>set.w>=now.w && set.r>=old.r));
      found.push({kg:now.w-old.w,reps:old.r,lost:old.r-now.r,stayed,back:back<0?null:back});
    });
  }
  return found;
}

// An exercise with ss is tied to the next one.
function groupsOf(day) {
  const groups = [];
  day.ex.forEach((e,i)=>{ if (i && day.ex[i-1].ss) groups.at(-1).push(e); else groups.push([e]); });
  return groups;
}
const supersets = train=>train.plan?train.plan.days.filter(day=>!day.rest).flatMap(day=>groupsOf(day).filter(g=>g.length>1).map(ex=>({day,ex,rounds:top(ex.map(e=>working(e.sets).length))}))):[];
// The same day can be in a plan twice. Its supersets are told once.
const distinct = train=>[...groupBy(supersets(train),({day,ex,rounds})=>JSON.stringify([day.name,rounds,ex.map(e=>e.x)])).values()].map(same=>same[0]);
const noSupersets = {none:'No supersets in your plan'};

const big = new Set(['Squat / Lunge Pattern','Hinge Pattern','Horizontal Push','Vertical Push','Horizontal Pull','Vertical Pull','Olympic Lift']);

export default ['Training',[
  ['Light and heavy',[
    {id:'eff-planday', name:'Heaviest plan days, {days}', kind:'rows', asks:{days:[30,90,180]}, train:true, words:'hardest intensity percent max routine split',
      get({train,of}) {
        if (!train.first) return null;
        const shares = new Map(), names = new Map(), days = new Map(train.S.plans.flatMap(plan=>plan.days.map((day,i)=>[day.id,{day,tag:plan.type==='num'?'day '+(i+1):day.day==null?'any day':weekdays[day.day].slice(0,3)}])));
        rated(train,from(train,of.days),s=>maxOf(s.sets),({w,sets},before,e)=>{
          if (!w.day || !before.length || !whole(e)) return;
          const best = top(before);
          for (const set of sets) if (loaded(set)) { if (!shares.has(w.day)) { shares.set(w.day,[]); names.set(w.day,days.get(w.day)?.day.name.trim() || w.name.trim() || 'Workout'); } shares.get(w.day).push(set.w/best*100); }
        });
        if (!shares.size) return {none:'No plan workouts to compare'};
        // Two days that would read the same get their weekday or number, or else the end of their name.
        const alike = groupBy([...names.values()],name=>cut(name,18));
        const label = id=>{ const name = names.get(id), tag = days.get(id)?.tag, short = cut(name,18); return alike.get(short).length<2?short:tag?cut(name,17-tag.length)+' '+tag:name.length>18?name.slice(0,8).trim()+'…'+name.slice(-9).trim():name; };
        const rows = [...groupBy([...shares.keys()],label)].map(([name,ids])=>({name,value:mean(ids.flatMap(id=>shares.get(id)))})).sort((a,b)=>b.value-a.value).slice(0,7);
        return {full:Math.max(100,rows[0].value), note:'weight, % of best max', rows:rows.map(r=>({...r,text:percent(r.value)}))};
      }},
    {id:'eff-bothways', name:'Workouts per lift by reps, {days}', kind:'list', asks:{days:[90,30,180,365]}, train:true, words:'heavy light medium rep range variety exercises',
      get({train,of,size}) {
        if (!train.first) return null;
        const since = from(train,of.days), rows = [];
        for (const {id,e,sessions} of train.done()) {
          if (e.gone) continue;
          const times = [0,0,0];
          for (const s of sessions) {
            const sets = s.date>=since?s.sets.filter(loaded):[];
            if (!sets.length) continue;
            const w = top(sets.map(set=>set.w)), reps = top(sets.map(set=>set.w===w?set.r:0));
            times[reps<=5?0:reps<=12?1:2]++;
          }
          if (add(times)) rows.push([word(id,train),times]);
        }
        rows.sort((a,b)=>add(b[1])-add(a[1]));
        return rows.length?{when:'1-5 / 6-12 / 13+ reps', rows:rows.slice(0,60).map(([name,times])=>[name,times.join(size[0]===2?'/':' / ')])}:{none:'No sets with weight in '+of.days+' days'};
      }},
    {id:'eff-since', name:'Since heavy, medium and light work', kind:'facts', train:true, words:'days ago last low high rep range strength endurance',
      get({train}) {
        if (!train.first) return null;
        const last = [null,null,null], facts = train.facts();
        for (let i=facts.length-1;i>=0 && last.includes(null);i--) {
          const sets = facts[i].done.filter(one=>one.trains).flatMap(one=>one.sets), n = [0,0,0];
          for (const {r} of sets) if (r>0) n[r<=5?0:r<=12?1:2]++;
          n.forEach((sets,k)=>{ if (sets>=3) last[k] ??= daysBetween(facts[i].date,train.today); });
        }
        if (last.every(n=>n===null)) return {none:'No workout with 3 such sets yet'};
        return {note:'3+ sets', cells:last.map((n,k)=>[n,n===null?undefined:n===1?'day':'days',['1-5 reps','6-12 reps','13+ reps'][k]])};
      }},
    {id:'eff-heavyside', name:'Better at heavy or at light, 90 days', kind:'list', train:true, words:'estimated 1rm max low high reps strength endurance compare',
      get({train,size}) {
        if (!train.first) return null;
        const since = from(train,90), rows = [];
        for (const one of train.done()) {
          const {e,sessions} = one;
          if (e.gone || !whole(e)) continue;
          const sets = sessions.flatMap(s=>s.date>=since?s.sets:[]);
          const [heavy,light] = [[1,5],[8,12]].map(([a,b])=>top(sets.map(set=>set.r>=a && set.r<=b?oneRepMax(set):0)));
          if (heavy && light) rows.push([named(one,train,size),heavy>light?'Heavy':'Light',(Math.max(heavy,light)/Math.min(heavy,light)-1)*100]);
        }
        rows.sort((a,b)=>b[2]-a[2]);
        return rows.length?{when:'1-5 and 8-12 reps', rows:rows.slice(0,60).map(([name,side,gap])=>[name,gap<.05?'The same':side+' +'+percent(gap)])}:{none:'No lift done heavy and light'};
      }},
    {id:'eff-bigsmall', name:'Big moves and isolation, {days}', kind:'table', asks:{days:[30,90,180]}, train:true, words:'compound reps rest sets failure squat hinge push pull',
      get({train,of}) {
        if (!train.first) return null;
        const since = from(train,of.days), sides = [0,1].map(()=>({sets:0,reps:0,failed:0,times:0,rests:[]}));
        for (const {e,sessions} of train.done()) {
          if (e.gone || e.rt==='c' || !(big.has(e.pt) || e.pt==='Isolation')) continue;
          const side = sides[big.has(e.pt)?0:1];
          for (const s of sessions) {
            const sets = s.date>=since?s.sets.filter(set=>set.r>0):[];
            if (!sets.length) continue;
            side.times++; side.sets += sets.length;
            for (const set of sets) { side.reps += set.r; if (set.t==='F') side.failed++; if (set.rest!=null) side.rests.push(set.rest); }
          }
        }
        if (!sides.some(s=>s.sets)) return {none:'No sets in '+of.days+' days'};
        const row = (name,value)=>[name,...sides.map(s=>s.sets?value(s):null)];
        return {head:['Average','Big moves','Isolation'], rows:[
          row('Reps per set',s=>tenth(s.reps/s.sets)), row('Planned rest',s=>s.rests.length?clock(mean(s.rests)):null),
          row('Sets per lift',s=>tenth(s.sets/s.times)), row('To failure',s=>percent(s.failed/s.sets*100))]};
      }},
    {id:'eff-lengthhard', name:'More sets or harder sets', kind:'scatter', train:true, words:'effort failure intensity length volume share workouts',
      get({train}) {
        if (!train.first) return null;
        const lately = train.facts().filter(fact=>fact.done.some(one=>one.sets.some(loaded))).slice(-30);
        if (!lately.length) return null;
        const by = new Map(lately.map(({w})=>[w,{w,sets:0,known:0,hard:0}]));
        rated(train,lately[0].date,s=>s.max,({w,sets},before,e)=>{
          const all = by.get(w), best = whole(e)?top(before):0;
          if (all && e.rt!=='c' && e.pt!=='Stretch / Mobility') for (const set of sets) {
            all.sets++;
            if (!best || !loaded(set)) continue;
            all.known++;
            // The reps that are left: what the best max allows at this weight, less the reps done.
            if (set.t==='F' || set.t==='D' || 30*(best/set.w-1)-set.r<=2+1e-9) all.hard++;
          }
        });
        // A workout says something when at least half of its sets could be judged.
        const points = [...by.values()].filter(all=>all.known>0 && all.known*2>=all.sets);
        if (points.length<5) return {none:'Needs a few more workouts'};
        const last = points.at(-1), hard = all=>all.hard/all.known*100;
        return {name:'More sets or harder sets, '+points.length+' workouts', value:percent(hard(last)), unit:'hard', when:count(last.sets,'set')+', '+(last.w===train.last()?'last time':date(last.w.date,train.today)),
          x:'Sets', y:'Sets near failure, %', points:points.map(all=>({x:all.sets,y:hard(all),now:all===last}))};
      }}
  ]],
  ['Better and worse',[
    {id:'eff-beforeadd', name:'Before you add weight, {days}', kind:'facts', asks:{days:[90,30,180,365]}, train:true, words:'progress overload increase heavier how long reps',
      get({train,of}) {
        if (!train.first) return null;
        const all = added(train,of.days);
        return all.length?{cells:[[tenth(mean(all.map(a=>a.stayed))),undefined,'Workouts'],[tenth(mean(all.map(a=>a.reps))),undefined,'Best reps'],[all.length,undefined,all.length===1?'Time added':'Times added']]}
          :{none:'No weight added in '+of.days+' days'};
      }},
    {id:'eff-addcost', name:'What added weight costs, {days}', kind:'facts', asks:{days:[90,30,180,365]}, train:true, words:'progress overload increase heavier regain',
      get({train,of,size}) {
        if (!train.first) return null;
        const all = added(train,of.days);
        if (!all.length) return {none:'No weight added in '+of.days+' days'};
        const lost = mean(all.map(a=>a.lost)), less = all.filter(a=>a.lost>0), back = less.filter(a=>a.back!==null).map(a=>a.back);
        // When most of the reps are not back yet, the few that are would make it look quick.
        const n = back.length && back.length*2>=less.length?tenth(mean(back)):null;
        return {cells:[['+'+tenth(mean(all.map(a=>a.kg))),'kg','Added'],[tenth(Math.abs(lost)),undefined,lost<0?'Reps gained':'Reps lost'],
          [n,n===null?undefined:n==='1'?'workout':'workouts',size[0]===2?'Back':'Reps back']]};
      }},
    {id:'eff-recordreps', name:'Rep ranges that bring records, {days}', kind:'lanes', asks:{days:[90,30,180,365]}, train:true, words:'pr best estimated 1rm max sets heavy light',
      get({train,of}) {
        if (!train.first) return null;
        const since = from(train,of.days), n = [0,0,0,0];
        for (const {e,sessions} of train.done()) {
          if (helped(e)) continue;
          let best = 0;
          for (const s of sessions) {
            const first = !best;
            for (const set of s.sets) {
              const max = oneRepMax(set);
              if (max<=best+.01) continue;
              if (!first && s.date>=since) n[set.r<=3?0:set.r<=6?1:set.r<=9?2:3]++;
              best = max;
            }
          }
        }
        return add(n)?{note:'of estimated max', rows:['1-3 reps','4-6 reps','7-9 reps','10+ reps'].map((name,i)=>({name,value:n[i],text:count(n[i],'record')}))}:{none:'No new best max in '+of.days+' days'};
      }},
    {id:'eff-gainset', name:'Which set gets better, {days}', kind:'swing', asks:{days:[90,30,180]}, train:true, words:'first last reps progress same weight change',
      get({train,of}) {
        if (!train.first) return null;
        const since = from(train,of.days), all = [[],[],[],[],[]], counted = s=>s.sets.filter(set=>set.t!=='D');
        for (const {e,sessions} of train.done()) {
          if (e.rt==='c') continue;
          for (let i=sessions.length-1;i>0 && sessions[i].date>=since;i--) {
            const now = counted(sessions[i]), then = counted(sessions[i-1]);
            all.forEach((list,k)=>{ const a = now[k], b = then[k]; if (a && b && loaded(a) && loaded(b) && a.w===b.w) list.push(a.r-b.r); });
          }
        }
        const gains = all.map(list=>list.length<3?null:mean(list)), known = gains.filter(n=>n!==null);
        if (!known.length) return {none:'Repeat a weight to see this'};
        const most = gains.indexOf(Math.max(...known)), gain = gains[most];
        return {...(gain>0?{value:tenth(gain), unit:tenth(gain)==='1'?'rep':'reps', when:'more in set '+(most+1)}:{value:'None', when:'no set gained reps'}), points:gains.slice(0,gains.findLastIndex(n=>n!==null)+1).map((value,i)=>({value,now:gain>0 && i===most,label:'Set '+(i+1)}))};
      }},
    {id:'eff-setsgain', name:'Sets and strength gained, 12 weeks', kind:'scatter', train:true, words:'volume progress 1rm max per week exercises more',
      get({train}) {
        if (!train.first) return null;
        const start = train.weeks(12)[0], middle = train.weeks(6)[0], weeks = (daysBetween(start,train.today)+1)/7, points = [];
        for (const {id,e,sessions} of train.done()) {
          const list = whole(e)?sessions.filter(s=>s.date>=start):[];
          if (list.length<4) continue;
          const [then,now] = [list.filter(s=>s.date<middle),list.filter(s=>s.date>=middle)].map(half=>top(half.map(s=>maxOf(s.sets))));
          if (then && now) points.push({name:word(id,train),x:add(list,s=>s.sets.length)/weeks,y:(now/then-1)*100});
        }
        if (points.length<4) return {none:'Needs 4 lifts done for 12 weeks'};
        const best = points.reduce((a,b)=>b.y>a.y?b:a);
        return {value:change(best.y/100), when:cut(best.name,22), x:'Sets per week', y:'Max gained, %', points:points.map(p=>({x:p.x,y:p.y,now:p===best}))};
      }},
    {id:'eff-form', name:'Strong and weak days', kind:'swing', train:true, words:'form performance usual average 1rm max last workouts',
      get({train}) {
        if (!train.first) return null;
        // The last 12 that can be rated are nearly always among the last 40.
        const rate = since=>{
          const by = new Map();
          rated(train,since,s=>maxOf(s.sets.filter(set=>set.t!=='D')),({w},before,e,best)=>{
            if (!best || before.length<3 || !whole(e)) return;
            if (!by.has(w)) by.set(w,[]);
            by.get(w).push(best/mean(before)-1);
          });
          return train.log.filter(w=>by.has(w)).slice(-12).map(w=>({w,value:mean(by.get(w))}));
        };
        let bars = rate(train.log.at(-40)?.date || train.first);
        if (bars.length<12 && train.log.length>40) bars = rate(train.first);
        if (bars.length<3) return {none:'Needs a few more workouts'};
        const last = bars.at(-1);
        return {name:'Strong and weak days, '+bars.length+' workouts', value:change(last.value), when:when(train,last.w)+' vs usual', points:bars.map(b=>({value:b.value*100,now:b===last}))};
      }}
  ]],
  ['Rests, warm-ups and supersets',[
    {id:'eff-sslist', name:'Supersets in your plan', kind:'list', train:true, words:'paired exercises together rounds circuit',
      get({train,size}) {
        const all = distinct(train);
        return all.length?{rows:all.slice(0,60).map(({day,ex,rounds})=>[(size[0]===4 && day.name.trim()?cut(day.name.trim(),11)+': ':'')+ex.map(e=>word(e.x,train)).join(' + '),size[0]===2?rounds+'×':count(rounds,'round')])}:noSupersets;
      }},
    {id:'eff-sstime', name:'Time supersets save', kind:'num', train:true, words:'rest minutes shorter plan faster',
      get({train}) {
        const all = supersets(train);
        if (!all.length) return noSupersets;
        // In a round only the last exercise is followed by its rest.
        const skipped = all.flatMap(({ex})=>ex.flatMap((e,i)=>e.sets.filter((set,k)=>ex.slice(i+1).some(next=>next.sets[k]))));
        const minutes = add(skipped,set=>set.rest)/60;
        if (!minutes) return {none:'No rest times in your supersets'};
        return {value:minutes<1?'<1':Math.round(minutes), unit:'min', period:train.plan.type==='num'?'a cycle':'a week'};
      }},
    {id:'eff-ssmuscles', name:'Supersets: same or other muscles', kind:'lanes', train:true, words:'antagonist opposite pairs plan main helper',
      get({train}) {
        const all = distinct(train), n = [0,0,0];
        if (!all.length) return noSupersets;
        for (const {ex} of all) {
          const known = ex.map(e=>train.ex(e.x)).filter(e=>e.rt!=='c' && e.pt!=='Stretch / Mobility' && e.p.length), pairs = known.flatMap((a,i)=>known.slice(i+1).map(b=>[a,b]));
          const share = (one,two)=>pairs.some(([a,b])=>one(a).some(muscle=>two(b).includes(muscle))), main = e=>e.p, every = e=>[...e.p,...e.s];
          if (pairs.length) n[share(main,main)?0:share(every,every)?1:2]++;
        }
        return add(n)?{note:'in your plan', rows:['Same main muscle','Partly shared','Nothing shared'].map((name,i)=>({name,value:n[i],text:show(n[i])}))}:{none:'No muscles known for these'};
      }},
    {id:'eff-sseffect', name:'Reps in supersets and alone, {days}', kind:'lanes', asks:{days:[30,90,180]}, train:true, words:'planned target percent single',
      get({train,of}) {
        if (!train.first) return null;
        const days = new Map(train.S.plans.flatMap(plan=>plan.days.map(day=>[day.id,day]))), planned = new Map(), shares = [[],[]];
        const listOf = day=>{ if (!planned.has(day)) planned.set(day,groupsOf(day).flatMap(group=>group.map(e=>({x:e.x,side:group.length>1?0:1,sets:working(e.sets)})))); return planned.get(day); };
        for (const {w,done} of train.between(from(train,of.days),train.today)) {
          if (!days.has(w.day)) continue;
          const open = [...listOf(days.get(w.day))];
          for (const one of done) {
            const at = open.findIndex(e=>e.x===one.x);
            if (at<0) continue;
            const [plan] = open.splice(at,1);
            one.sets.forEach((set,i)=>{ const goal = plan.sets[i]?.r; if (goal>0 && set.r!=null) shares[plan.side].push(set.r/goal*100); });
          }
        }
        const got = shares.map(list=>list.length<3?null:mean(list));
        if (got.every(n=>n===null)) return {none:'Too few plan workouts in '+of.days+' days'};
        return {full:Math.max(100,...got), note:'% of planned reps', rows:['In a superset','Alone'].map((name,i)=>({name,value:got[i],text:got[i]===null?'—':percent(got[i])}))};
      }},
    {id:'eff-ssdone', name:'Supersets finished', kind:'ticks', train:true, words:'complete all sets done plan short missed',
      get({train,size}) {
        const days = groupBy(supersets(train),one=>one.day.id), marks = [], missed = new Map(), facts = train.facts();
        if (!days.size) return noSupersets;
        for (let i=facts.length-1;i>=0 && marks.length<10;i--) {
          const {w,done} = facts[i], own = days.get(w.day);
          if (!own) continue;
          const sets = (list,x)=>add(list,e=>e.x===x?working(e.sets).length:0);
          for (const {day,ex} of [...own].reverse()) {
            if (marks.length===10) break;
            const less = [...new Set(ex.map(e=>e.x))].filter(x=>sets(done,x)<sets(day.ex,x));
            for (const x of less) missed.set(x,(missed.get(x)||0)+1);
            marks.unshift(!less.length);
          }
        }
        if (!marks.length) return {none:'Not trained yet'};
        if (marks.length<2) return {none:'Only one superset so far'};
        const [worst] = [...missed].sort((a,b)=>b[1]-a[1]), others = missed.size>1?' +'+(missed.size-1):'';
        return {value:marks.filter(Boolean).length, unit:'of last '+marks.length, marks, note:worst && size[0]===4?'Sets missed: '+cut(word(worst[0],train),16-others.length)+others:undefined};
      }},
    {id:'eff-restnew', name:'Rest times you changed', kind:'list', train:true, words:'pause longer shorter seconds between sets',
      get({train,size}) {
        if (!train.first) return null;
        const since = from(train,180), rows = []; let known = false, twice = false;
        for (const one of train.done()) {
          const {e,sessions} = one;
          if (e.gone || e.rt==='c') continue;
          const rests = sessions.filter(s=>s.date>=since).map(s=>({date:s.date,rest:median(s.sets.filter(set=>set.rest!=null).map(set=>set.rest))})).filter(s=>s.rest!==null);
          known ||= rests.length>0; twice ||= rests.length>1;
          const i = rests.findLastIndex((s,k)=>k && Math.abs(s.rest-rests[k-1].rest)>=15);
          if (i>0) rows.push({name:named(one,train,size),day:rests[i].date,text:clock(rests[i-1].rest)+(size[0]===2?'→':' to ')+clock(rests[i].rest)});
        }
        if (!rows.length) return {none:twice?'No rest changed in 180 days':known?'Nothing to compare yet':'No rest times yet'};
        rows.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);
        return {when:'180 days', rows:rows.slice(0,60).map(r=>[size[0]===4?date(r.day,train.today)+', '+r.name:r.name,r.text])};
      }}
  ]]
]];
