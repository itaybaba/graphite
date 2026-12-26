// How the sets are done: their types and reps, how heavy they are, the rests between them and the warm-ups before them.
import {add, count, date, exact, groupBy, mean, oneRepMax, percent, percents, shift, show, typed} from '../tools.js';

const month = {days:[30,7,14,60,90,180]}, season = {days:[90,30,60,180,365]};
const from = (train,days)=>shift(train.today,1-days);
// Without any workout the tile says so by itself.
const nothing = (train,none)=>train.first?{none}:null;
const noSets = (train,days)=>nothing(train,'No sets in '+days+' days');
const noReps = (train,days)=>nothing(train,'No sets with reps in '+days+' days');
const noMax = 'No earlier max to compare with';
const few = (train,days,none)=>sessions(train,from(train,days)).length?{none}:noSets(train,days);
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
const plain = set=>set.t!=='D';
const byReps = [['1-5 reps',1,5],['6-12 reps',6,12],['13+ reps',13,Infinity]];

// Every exercise of every workout since a day, without its warm-ups.
const sessions = (train,start)=>train.done().filter(one=>trains(one.e)).flatMap(one=>one.sessions.filter(s=>s.date>=start).map(s=>({...s,x:one.id,name:one.name})));
// The same, each with the best estimated max of that exercise in the 90 days before the workout. Those without one are left out.
const rated = (train,start,most=Infinity)=>train.done().filter(one=>trains(one.e)).flatMap(({id,name,sessions})=>{
  const found = [];
  let tops;
  sessions.forEach((s,i)=>{
    if (s.date<start) return;
    tops ??= sessions.map(({sets})=>Math.max(0,...sets.filter(set=>set.r<=most).map(oneRepMax)));
    const since = shift(s.date,-90);
    let best = 0;
    for (let k=i-1;k>=0 && sessions[k].date>=since;k--) best = Math.max(best,tops[k]);
    if (best) found.push({...s,x:id,name,best});
  });
  return found;
});
const shareOf = (set,best)=>exact(set.w/best*100);
const left = (set,best)=>set.t==='F'?0:Math.max(0,Math.round(exact(30*(best/set.w-1)-set.r)));
// null: it cannot be known how hard the set was.
const hard = (set,best)=>set.t==='F' || set.t==='D'?true:best && set.w && set.r?left(set,best)<=2:null;

const clock = seconds=>{ const s = Math.round(seconds); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const rests = sets=>sets.filter(set=>set.rest>0).map(set=>set.rest);
const lanes = (parts,text)=>parts.map(({name,value})=>({name,value:value==null?null:Math.max(0,value),text:value==null?'—':text(value)}));
const order = ['1st exercise','2nd exercise','3rd exercise','4th exercise','5th and later'];

export default ['Training',[
  ['Sets and weights',[
    {id:'eff-types', name:'Set types, {days}', kind:'stack', train:true, asks:month, words:'working normal warm-up drop failure share',
      get({train,of}) {
        const n = {N:0,W:0,D:0,F:0};
        for (const {w} of train.between(from(train,of.days),train.today)) for (const {x,sets} of w.ex) {
          const e = train.ex(x);
          if (trains(e)) for (const set of sets) if (!e.gone || set.r!=null || set.s!=null) n[set.t || 'N']++;
        }
        const all = n.N+n.W+n.D+n.F;
        return all?{parts:[['Working',n.N],['Warm-up',n.W],['Drop',n.D],['Failure',n.F]].map(([key,value])=>({key,value})),note:count(all,'set')}:noSets(train,of.days);
      }},
    {id:'eff-reps', name:'Rep ranges, {days}', kind:'lanes', train:true, asks:month, words:'repetitions strength endurance low high',
      get({train,of}) {
        const reps = sessions(train,from(train,of.days)).flatMap(s=>s.sets).map(set=>set.r).filter(r=>r>0);
        if (!reps.length) return noReps(train,of.days);
        const n = [[1,5],[6,12],[13,20],[21,Infinity]].map(([a,b])=>reps.filter(r=>r>=a && r<b+1).length), shares = percents(n);
        return {rows:['1-5 reps','6-12 reps','13-20 reps','21+ reps'].map((name,i)=>({name,value:n[i],text:show(n[i])+' · '+shares[i]})),note:count(reps.length,'set')};
      }},
    {id:'eff-schemes', name:'Most used set schemes, {days}', kind:'list', train:true, asks:month, words:'sets reps 3x10 5x5 favorite',
      get({train,of}) {
        const schemes = sessions(train,from(train,of.days)).map(s=>s.sets.filter(set=>set.r>0)).filter(sets=>sets.length).map(sets=>{
          const [reps] = [...groupBy(sets,set=>set.r)].sort((a,b)=>b[1].length-a[1].length || a[0]-b[0])[0];
          return typed(sets.length)+' × '+typed(reps);
        });
        const rows = [...groupBy(schemes,name=>name)].map(([name,list])=>[name,list.length]).sort((a,b)=>b[1]-a[1]);
        return rows.length?{rows:rows.slice(0,60).map(([name,n])=>[name,count(n,'time')]),total:rows.length,when:'sets × usual reps'}:noReps(train,of.days);
      }}
  ]],
  ['How hard you train',[
    {id:'eff-zones', name:'How heavy your sets are, {days}', kind:'rows', train:true, asks:month, words:'intensity percentage of 1rm zones',
      get({train,of}) {
        const all = rated(train,from(train,of.days),12).flatMap(({sets,best})=>sets.filter(set=>set.w>0).map(set=>shareOf(set,best)));
        if (!all.length) return few(train,of.days,noMax);
        const n = [[0,60],[60,70],[70,80],[80,90],[90,Infinity]].map(([a,b])=>all.filter(p=>p>=a && p<b).length);
        return {rows:['Under 60%','60-69%','70-79%','80-89%','90% or more'].map((name,i)=>({name,value:n[i],text:count(n[i],'set')})),note:'of your estimated max'};
      }},
    {id:'eff-heavytrend', name:'Average set weight, 12 weeks', kind:'line', train:true, words:'heavier lighter intensity percentage of 1rm trend',
      get({train}) {
        const weeks = train.weeks(12), all = rated(train,weeks[0]).flatMap(({sets,best,date})=>sets.filter(set=>set.w>0).map(set=>({date,share:shareOf(set,best)})));
        const by = groupBy(all,one=>weeks.findLast(start=>start<=one.date)), points = weeks.map(start=>({value:by.has(start)?mean(by.get(start).map(one=>one.share)):null}));
        const last = points.findLastIndex(p=>p.value!=null);
        if (by.size<2) return nothing(train,'Not enough weeks yet');
        return {value:percent(points[last].value),unit:'of est. max',when:last===11?'this week':last===10?'last week':'week of '+date(weeks[last],train.today),points};
      }},
    {id:'eff-left', name:'Reps left in the tank, {days}', kind:'stack', train:true, asks:month, words:'rir rpe reserve effort intensity',
      get({train,of}) {
        // A drop set follows a harder one right away, so its reps left cannot be told from the max.
        const all = rated(train,from(train,of.days)).flatMap(({sets,best})=>sets.filter(set=>plain(set) && set.w>0 && set.r>0).map(set=>left(set,best)));
        if (!all.length) return few(train,of.days,noMax);
        return {parts:[['0-1 left',0,1],['2-3 left',2,3],['4-5 left',4,5],['6+ left',6,Infinity]].map(([key,a,b])=>({key,value:all.filter(n=>n>=a && n<=b).length})),note:'estimated'};
      }},
    {id:'eff-hardweeks', name:'Sets near failure by week', kind:'bars', train:true, words:'hard effort intensity rir drop 8 weeks',
      get({train}) {
        const weeks = train.weeks(8), start = weeks[0], best = new Map(rated(train,start).map(s=>[s.x+' '+s.w.id,s.best]));
        const all = sessions(train,start).flatMap(s=>s.sets.map(set=>({date:s.date,hard:hard(set,best.get(s.x+' '+s.w.id))})));
        const by = groupBy(all,set=>weeks.findLast(day=>day<=set.date));
        const points = weeks.map((day,i)=>{
          const sets = by.get(day) || [], known = sets.some(set=>set.hard!==null);
          return {value:train.first>shift(day,6) || (sets.length && !known)?null:add(sets,set=>set.hard?1:0),now:i===7};
        });
        if (!points.some(p=>p.value)) return nothing(train,all.some(set=>set.hard===null)?'None known in 8 weeks':'None in 8 weeks');
        return {value:points[7].value,unit:points[7].value===1?'set':'sets',when:'this week, est.',points};
      }}
  ]],
  ['Sets and weights',[
    {id:'eff-shape', name:'Weight from set to set, {days}', kind:'stack', train:true, asks:month, words:'pyramid straight ascending descending ramp',
      get({train,of}) {
        const n = [0,0,0,0];
        for (const {sets} of sessions(train,from(train,of.days))) {
          const w = sets.filter(set=>plain(set) && set.w>0).map(set=>set.w), up = w.some((kg,i)=>i && kg>w[i-1]), down = w.some((kg,i)=>i && kg<w[i-1]);
          if (w.length>1) n[up?down?3:1:down?2:0]++;
        }
        return add(n)?{parts:['Same','Up','Down','Up and down'].map((key,i)=>({key,value:n[i]})),note:count(add(n),'time')}:few(train,of.days,'No exercise with 2 weighted sets');
      }},
    {id:'eff-bestset', name:'Which set is your best, {days}', kind:'rows', train:true, asks:season, words:'strongest first second third top',
      get({train,of}) {
        const all = sessions(train,from(train,of.days)).filter(s=>s.sets.length>2 && s.max>0), n = [0,0,0,0,0];
        if (!all.length) return few(train,of.days,'No exercise with 3 weighted sets');
        for (const {sets,max} of all) n[Math.min(4,sets.findIndex(set=>oneRepMax(set)===max))]++;
        const shares = percents(n), most = Math.min(5,Math.max(...all.map(s=>s.sets.length)));
        return {rows:n.slice(0,most).map((value,i)=>({name:i===4?'Set 5 and later':'Set '+(i+1),value,text:show(value)+' · '+shares[i]})),note:'by est. max, first on ties'};
      }},
    {id:'eff-setkeep', name:'Reps kept from set to set, {days}', kind:'lanes', train:true, asks:season, words:'fatigue drop off endurance percentage',
      get({train,of}) {
        const kept = [[],[],[],[]];
        for (const s of sessions(train,from(train,of.days))) {
          const [first,...rest] = s.sets.filter(plain);
          if (first?.r>0) rest.slice(0,4).forEach((set,i)=>{ if ((set.w||0)===(first.w||0) && set.r!=null) kept[i].push(set.r/first.r*100); });
        }
        const done = kept.slice(0,kept.findLastIndex(list=>list.length)+1).map((list,i)=>({name:'Set '+(i+2),value:list.length>2?mean(list):null}));
        return done.some(set=>set.value!=null)?{rows:lanes(done,percent),full:Math.max(100,...done.map(set=>set.value||0)),note:'of set 1, same weight'}:few(train,of.days,'Not enough sets yet');
      }}
  ]],
  ['Rests, warm-ups and supersets',[
    {id:'eff-restex', name:'Longest and shortest rests, {days}', kind:'list', train:true, asks:month, words:'planned timer break pause exercises',
      get({train,of,size}) {
        const by = groupBy(sessions(train,from(train,of.days)),s=>s.x);
        const all = [...by.values()].map(list=>[list[0].name,rests(list.flatMap(s=>s.sets))]).filter(([,list])=>list.length).map(([name,list])=>[name,mean(list)]).sort((a,b)=>b[1]-a[1]);
        if (!all.length) return few(train,of.days,'No rest times in '+of.days+' days');
        const texts = all.map(([name,n])=>[name,clock(n)]), side = size[1]>2?4:2;
        if (all.length>1 && texts.every(([,text])=>text===texts[0][1])) return {none:'All rests are '+texts[0][1]+' min'};
        return {rows:all.length>side*2?[...texts.slice(0,side),...texts.slice(-side)]:texts,total:all.length,when:'planned, min:sec'};
      }},
    {id:'eff-restreps', name:'Rest for heavy and light sets, {days}', kind:'lanes', train:true, asks:month, words:'planned timer break pause rep ranges',
      get({train,of}) {
        const sets = sessions(train,from(train,of.days)).flatMap(s=>s.sets).filter(set=>set.r>0);
        const parts = byReps.map(([name,a,b])=>({name,value:mean(rests(sets.filter(set=>set.r>=a && set.r<b+1)))}));
        return parts.some(p=>p.value!=null)?{rows:lanes(parts,n=>clock(n)+' min'),note:'planned'}:few(train,of.days,'No rest times in '+of.days+' days');
      }},
    {id:'eff-warmorder', name:'Warm-up sets by exercise order, {days}', kind:'rows', train:true, asks:month, words:'first second third later position',
      get({train,of}) {
        const places = [[],[],[],[],[]];
        for (const {w} of train.between(from(train,of.days),train.today)) {
          const by = groupBy(w.ex.filter(({x,sets})=>{ const e = train.ex(x); return trains(e) && e.rt!=='d' && e.rt!=='wd' && (!e.gone || sets.some(set=>set.r!=null)); }),one=>one.x);
          [...by.values()].forEach((list,i)=>places[Math.min(4,i)].push(add(list,one=>one.sets.filter(set=>set.t==='W').length)));
        }
        if (!places.some(list=>add(list))) return nothing(train,'No warm-up sets in '+of.days+' days');
        return {rows:places.filter(list=>list.length).map((list,i)=>({name:order[i],value:mean(list),text:show(mean(list))})),note:'average'};
      }},
    {id:'eff-nowarm', name:'Heavy lifts without warm-up sets, {days}', kind:'list', train:true, asks:month, words:'cold skipped missing exercises',
      get({train,of}) {
        const all = rated(train,from(train,of.days)), heavy = all.filter(({sets,best})=>sets.some(set=>shareOf(set,best)>=80));
        if (!heavy.length) return few(train,of.days,all.length?'No heavy sets in '+of.days+' days':noMax);
        const rows = [...groupBy(heavy,s=>s.x).values()].map(list=>[list[0].name,list.filter(({w,x})=>!w.ex.some(one=>one.x===x && one.sets.some(set=>set.t==='W'))).length,list.length])
          .filter(([,n])=>n).sort((a,b)=>b[1]-a[1] || a[2]-b[2]);
        return rows.length?{rows:rows.slice(0,60).map(([name,n,times])=>[name,show(n)+' of '+show(times)]),total:rows.length,when:'times at 80%+ max'}:{none:'All had warm-up sets'};
      }}
  ]]
]];
