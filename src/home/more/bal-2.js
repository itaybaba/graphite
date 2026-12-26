// Which muscles, movements and equipment the training was made of, and what was left out.
import {TT} from '../../workout/tinytrain.js';
import {EQUIP, GROUPS, MUS, add, count, date, daysBetween, dayName, mean, median, monthOf, oneRepMax, percent, shift, show} from '../tools.js';

const groupOf = Object.fromEntries(GROUPS.flatMap(([name,muscles])=>muscles.map(m=>[m,name])));
const groupsOf = e=>[...new Set(e.p.map(m=>groupOf[m]))];
const names = GROUPS.map(([name])=>name);
const lower = new Set(['glutes','abductors','quads','hamstrings','adductors','calves','shins']), core = new Set(['abs','obliques','lowerback']);
const big = new Set(['Squat / Lunge Pattern','Hinge Pattern','Horizontal Push','Vertical Push','Horizontal Pull','Vertical Pull','Olympic Lift']), small = new Set(['Isolation','Joint Action']);
const muscles = Object.keys(MUS);
const lately = (train,n)=>train.between(shift(train.today,1-n),train.today);
// Cardio and stretches train no muscle here, the same as in the figures.
const trains = e=>e.rt!=='c' && e.pt!=='Stretch / Mobility';
// The exercises of a workout that train a muscle. What a deleted one trained is not known.
const strength = fact=>fact.done.filter(one=>one.trains && one.e.p.length);
const tally = (by,key,n)=>by.set(key,(by.get(key)||0)+n);
// How many sets each exercise had, the one with the most first.
const setsOf = facts=>{ const by = new Map(); for (const fact of facts) for (const one of strength(fact)) tally(by,one.x,one.n); return [...by].sort((a,b)=>b[1]-a[1]); };
const topOf = by=>Math.max(...by.values());
// Two names if they are short, else one, and how many more there are.
const some = (list,most=16)=>{ const cut = n=>list.slice(0,n).join(', ')+(list.length>n?' +'+(list.length-n):''); return cut(2).length>most?cut(1):cut(2); };
// Parts with nothing in them are left out, unless only one would stay. Then that one comes first.
const parts = list=>{ const full = list.filter(p=>p.value>0); return full.length>1?full:[...list].sort((a,b)=>b.value-a.value); };

// Why there is nothing, or null before the first workout.
const none = (train,text)=>train.first?{none:text}:null;
// The app saves every own exercise as isolation without asking, so how those and deleted ones move is not known.
const unsure = train=>{ const own = new Set(train.S.custom.map(e=>e.id)); return e=>e.pt==='Isolation' && (e.gone || own.has(e.id)); };

// Not every exercise of the list has the pattern of what the middle of the body does in it.
const coreKind = (e,vague)=>/Side Bend/i.test(e.name)?'Bending':e.pt==='Rotate / Twist' || /Trunk Rotation|Twist|Chop|Cable Lift/i.test(e.name)?'Twisting'
  :e.pt==='Anti-Rotate' || e.rt==='d' || e.rt==='wd' || /Anti-|Plank|Dead Bug|Body Saw|Stir the Pot|Fallout/i.test(e.name)?'Bracing':vague?'Other':'Bending';

export default ['Muscles',[
  ['What you trained last',[
    {id:'bal-recent', name:'What your last workouts trained', kind:'list', words:'recent sessions muscle groups history', train:true,
      get({train,size}) {
        const rows = [], facts = train.facts(), most = size[0]===2?1:2;
        for (let i=facts.length-1;i>=0 && rows.length<5;i--) {
          const by = new Map();
          for (const one of strength(facts[i])) for (const g of groupsOf(one.e)) tally(by,g,one.n);
          if (by.size) rows.push([[...by].sort((a,b)=>b[1]-a[1]).slice(0,most).map(([g])=>g).join(', '),date(facts[i].date,train.today)]);
        }
        return rows.length?{rows,when:'most sets'}:none(train,'No strength sets yet');
      }},
    {id:'bal-yet', name:'Trained last week, not yet this week', kind:'body', words:'muscles left remaining missing to do', train:true,
      get({train}) {
        const by = new Map(), done = new Set();
        for (const fact of train.between(shift(train.week,-7),shift(train.week,-1))) for (const one of strength(fact)) for (const m of one.e.p) tally(by,m,one.n);
        if (!by.size) return none(train,'No strength sets last week');
        const top = topOf(by);
        for (const fact of train.between(train.week,train.today)) for (const one of strength(fact)) for (const m of one.e.p) done.add(m);
        const left = [...by].filter(([m])=>!done.has(m));
        return left.length?{lit:Object.fromEntries(left.map(([m,n])=>[m,n>=top*.55?3:n>=top*.25?2:1])),note:count(left.length,'muscle')}:{none:'All trained again this week'};
      }},
    {id:'bal-reach', name:'Muscles trained each week', kind:'line', words:'variety coverage how many 12 weeks', train:true,
      get({train}) {
        if (!train.first) return null;
        const weeks = train.weeks(12), hit = weeks.map(()=>new Set());
        for (const fact of train.between(weeks[0],train.today)) for (const one of strength(fact)) for (const m of one.e.p) hit[Math.floor(daysBetween(weeks[0],fact.date)/7)].add(m);
        if (!hit.some(set=>set.size)) return {none:'No strength sets in 12 weeks'};
        return {value:hit.at(-1).size, unit:'of 20', when:'this week', points:hit.filter((_,i)=>shift(weeks[i],6)>=train.first).map(set=>({value:set.size}))};
      }},
    {id:'bal-monthly', name:'Main focus of each month', kind:'list', words:'most trained muscle group sets history', train:true,
      get({train}) {
        const months = [monthOf(train.today)];
        while (months.length<6) months.push(monthOf(shift(months.at(-1)+'-01',-1)));
        const by = new Map(months.map(m=>[m,new Map()]));
        train.between(months.at(-1)+'-01',train.today).forEach((fact,i)=>{ const groups = by.get(monthOf(fact.date));
          for (const one of strength(fact)) for (const g of groupsOf(one.e)) groups.set(g,{n:(groups.get(g)?.n||0)+one.n,last:i}); });
        if (![...by.values()].some(groups=>groups.size)) return none(train,'No strength sets in 6 months');
        return {when:'most sets', rows:months.filter(m=>m>=monthOf(train.first)).map(m=>{
          const best = [...by.get(m)].sort((a,b)=>b[1].n-a[1].n || b[1].last-a[1].last)[0], month = dayName(m+'-01',{month:'short'});
          return best?[month+': '+best[0],best[1].n]:[month,'—'];
        })};
      }}
  ]],
  ['How you train',[
    {id:'bal-bigfirst', name:'Compound before isolation, 60 days', kind:'ring', words:'workouts start big moves first exercise order', train:true,
      get({train}) {
        const vague = unsure(train);
        let all = 0, first = 0;
        for (const fact of lately(train,60)) {
          // Only workouts with both kinds have an order, and only if it is known what came first.
          const done = fact.done.filter(({e,trains})=>trains && (big.has(e.pt) || small.has(e.pt))).map(({e})=>vague(e)?'unsure':big.has(e.pt)?'big':'small');
          if (!done.includes('big') || !done.includes('small') || done[0]==='unsure') continue;
          all++; if (done[0]==='big') first++;
        }
        return all?{share:first/all,value:percent(first/all*100),note:show(first)+' of '+show(all)}:none(train,'No workouts with both in 60 days');
      }},
    {id:'bal-switch', name:'Muscle of the next exercise, {days}', kind:'stack', asks:{days:[30,90,365]}, words:'same other order superset switch alternate', train:true,
      get({train,of,size}) {
        const n = {'Same muscle':0,'Helper muscle':0,'Other muscle':0};
        for (const fact of lately(train,of.days)) fact.done.filter(one=>one.trains).forEach((one,i,list)=>{
          const a = list[i-1]?.e, b = one.e, meet = (p,s)=>p.some(m=>s.includes(m));
          if (a?.p.length && b.p.length && a!==b) n[meet(a.p,b.p)?'Same muscle':meet(a.p,b.s) || meet(b.p,a.s)?'Helper muscle':'Other muscle']++;
        });
        const all = add(Object.values(n));
        const flat = size[1]===1, list = parts(Object.entries(n).map(([key,value])=>({key:flat?key.split(' ')[0]:key,value})));
        return all?{parts:list,...(flat?{}:{note:show(all)+(all===1?' switch':' switches')})}:none(train,'No two exercises in a row');
      }},
    {id:'bal-warm', name:'Muscles you warm up', kind:'list', words:'warm-up sets warmup muscle groups', train:true,
      get({train}) {
        const by = new Map();
        let any = false;
        for (const fact of lately(train,60)) {
          const warm = new Set(fact.w.ex.filter(one=>one.sets.some(set=>set.t==='W')).map(one=>train.ex(one.x)).filter(trains).flatMap(groupsOf));
          for (const g of new Set(strength(fact).flatMap(one=>groupsOf(one.e)))) { const had = by.get(g) || [0,0]; by.set(g,[had[0]+warm.has(g),had[1]+1]); any ||= warm.has(g); }
        }
        const rows = [...by].filter(([,[,all]])=>all>2).sort(([,a],[,b])=>b[0]/b[1]-a[0]/a[1] || b[1]-a[1]);
        if (!rows.length) return none(train,'Too few strength workouts');
        return any?{rows:rows.map(([g,[n,all]])=>[g,show(n)+' of '+show(all)]),when:'workouts, 60 days'}:{none:'No warm-up sets in 60 days'};
      }},
    {id:'bal-core', name:'Kinds of core work, {days}', kind:'stack', asks:{days:[30,90,365]}, words:'abs obliques lower back twist brace plank crunch', train:true,
      get({train,of}) {
        const n = {Twisting:0,Bracing:0,Bending:0}, vague = unsure(train);
        for (const fact of lately(train,of.days)) for (const one of strength(fact)) if (one.e.p.some(m=>core.has(m))) { const kind = coreKind(one.e,vague(one.e)); n[kind] = (n[kind]||0)+one.n; }
        const all = add(Object.values(n));
        return all?{parts:parts(Object.entries(n).map(([key,value])=>({key,value}))),note:count(all,'set')}:none(train,'No core sets in '+of.days+' days');
      }},
    {id:'bal-after', name:'Days off after leg and upper-body days', kind:'lanes', words:'rest recovery between workouts lower body', train:true,
      get({train}) {
        const days = new Map();
        for (const fact of lately(train,90)) {
          const day = days.get(fact.date) || {low:0,high:0};
          for (const one of strength(fact)) { if (one.e.p.some(m=>lower.has(m))) day.low += one.n; if (one.e.p.some(m=>!lower.has(m) && !core.has(m))) day.high += one.n; }
          days.set(fact.date,day);
        }
        const legs = [], upper = [], list = [...days];
        list.slice(0,-1).forEach(([day,{low,high}],i)=>{ if (low+high) (low>=high?legs:upper).push(daysBetween(day,list[i+1][0])-1); });
        if (legs.length<2 || upper.length<2) return none(train,'Too few leg or upper-body days');
        return {note:'average, 90 days', rows:[['Legs',legs],['Upper body',upper]].map(([name,off])=>{ const value = +mean(off).toFixed(1); return {name,value,text:count(value,'day')}; })};
      }},
    {id:'bal-quiet', name:'Share of usual sets kept in quiet weeks', kind:'rows', words:'dropped skipped less busy week muscle groups', train:true,
      get({train}) {
        const weeks = train.weeks(27).slice(0,-1).map(()=>({days:new Set(),sets:new Map()})), from = train.weeks(27)[0];
        for (const fact of train.between(from,shift(train.week,-1))) {
          const week = weeks[Math.floor(daysBetween(from,fact.date)/7)];
          week.days.add(fact.date);
          for (const one of strength(fact)) for (const g of groupsOf(one.e)) tally(week.sets,g,one.n);
        }
        const trained = weeks.filter(week=>week.days.size), middle = median(trained.map(week=>week.days.size));
        const quiet = trained.filter(week=>week.days.size<middle), usual = trained.filter(week=>week.days.size>=middle);
        if (trained.length<6) return none(train,'Too few weeks with workouts');
        if (quiet.length<3) return {none:'Too few quiet weeks'};
        const average = (list,g)=>add(list,week=>week.sets.get(g))/list.length;
        const rows = names.map(name=>({name,most:average(usual,name),value:average(quiet,name)})).filter(row=>row.most>=2)
          .map(({name,most,value})=>({name,value:value/most*100,text:percent(value/most*100)})).sort((a,b)=>a.value-b.value).slice(0,7);
        return rows.length?{rows,full:Math.max(100,...rows.map(row=>row.value)),note:'26 weeks'}:{none:'Too few sets to compare'};
      }}
  ]],
  ['Exercises and strength',[
    {id:'bal-wide', name:'Exercises that reach the most muscles', kind:'list', words:'compound main helper many', train:true,
      get({train}) {
        const rows = setsOf(lately(train,90)).map(([x])=>train.ex(x)).map(e=>[e.name,new Set([...e.p,...e.s]).size]).sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:'90 days', total:rows.length, rows:rows.slice(0,60).map(([name,n])=>[name,count(n,'muscle')])}:none(train,'No strength sets in 90 days');
      }},
    {id:'bal-fewest', name:'Fewest exercises for the whole body', kind:'list', words:'minimal short full-body workout all muscle groups', train:true,
      get({train,size}) {
        const bits = x=>groupsOf(train.ex(x)).reduce((all,g)=>all|1<<names.indexOf(g),0), by = new Map();
        for (const [x,n] of setsOf(lately(train,90))) { const mask = bits(x); if (!by.has(mask)) by.set(mask,{x,n,mask}); }
        if (!by.size) return none(train,'No strength sets in 90 days');
        // The shortest list for every mix of groups, the one with more sets on a tie. An exercise never takes a group away, so once through is enough.
        const best = Array(1<<names.length);
        best[0] = {size:0,sets:0,list:[]};
        for (let mask=0;mask<best.length;mask++) if (best[mask]) for (const one of by.values()) {
          const to = mask|one.mask, had = best[to], {size,sets,list} = best[mask];
          if (to!==mask && (!had || size+1<had.size || (size+1===had.size && sets+one.n>had.sets))) best[to] = {size:size+1,sets:sets+one.n,list:[...list,one]};
        }
        const reach = best.findLast(Boolean), left = [...reach.list], rows = [], most = size[0]===2?10:16;
        const groups = mask=>names.filter((_,i)=>mask>>i&1), missing = groups(~[...by.keys()].reduce((a,b)=>a|b,0));
        for (let open=(1<<names.length)-1;left.length;) {
          left.sort((a,b)=>groups(b.mask&open).length-groups(a.mask&open).length || b.n-a.n);
          const one = left.shift(), own = groups(one.mask&open);
          rows.push([train.ex(one.x).name,some(own,most)]);
          open &= ~one.mask;
        }
        return {rows, when:missing.length && size[0]>2?'90 days, no '+some(missing,14):'90 days', name:'Fewest for '+(missing.length?names.length-missing.length+' of 10 groups':'the whole body')+': '+count(reach.list.length,'exercise')};
      }},
    {id:'bal-fill', name:'Hits muscles missed in 7 days', kind:'text', words:'exercise lift gaps fill untrained', train:true,
      get({train}) {
        const missed = new Set(muscles);
        for (const fact of lately(train,7)) for (const {e} of strength(fact)) for (const m of [...e.p,...e.s]) missed.delete(m);
        if (!train.first) return null;
        if (!missed.size) return {title:'None',note:'all 20 reached',name:'Muscles missed in 7 days'};
        // On a tie the one that has more of them as a main muscle, then the one done most often.
        const best = train.done().filter(({e})=>trains(e)).map(({e,name,sessions})=>({name,times:sessions.length,main:e.p.filter(m=>missed.has(m)),help:e.s.filter(m=>missed.has(m))}))
          .sort((a,b)=>b.main.length+b.help.length-a.main.length-a.help.length || b.main.length-a.main.length || b.times-a.times)[0], reach = best?[...best.main,...best.help]:[];
        const note = some(reach.map(m=>MUS[m]),13);
        return reach.length?{title:best.name,note:note.length>13?count(reach.length,'muscle'):note}:{none:'None of yours reaches them'};
      }}
  ]],
  ['Movements and equipment',[
    {id:'bal-nokit', name:'Trained without weights', kind:'checks', words:'bodyweight body weight bands home travel no gym muscle groups', train:true,
      get({train}) {
        if (!train.first) return null;
        const did = new Set(train.done().filter(({e,sessions})=>trains(e) && (e.eq==='Bands' || (e.eq==='Body weight' && sessions.some(s=>s.sets.some(set=>!set.w))))).flatMap(({e})=>groupsOf(e)));
        return {value:did.size, unit:'of 10', when:'ever', items:names.map(name=>[name,did.has(name)])};
      }},
    {id:'bal-kitrec', name:'New records per 100 sets, by equipment', kind:'lanes', words:'pr personal best barbell dumbbell machine cable', train:true,
      get({train}) {
        const from = shift(train.today,-179), by = new Map();
        for (const {e,sessions} of train.done()) {
          if (e.gone) continue;
          let best = 0;
          for (const s of sessions) {
            const sets = s.sets.filter(set=>set.w>0 && set.r>=1 && set.r<=12), max = Math.max(0,...sets.map(oneRepMax));
            if (best && max && s.date>=from) { const had = by.get(e.eq) || {sets:0,records:0}; by.set(e.eq,{sets:had.sets+sets.length,records:had.records+(max>best+.01)}); }
            best = Math.max(best,max);
          }
        }
        const rows = [...by].filter(([,{sets}])=>sets>=20).sort((a,b)=>b[1].sets-a[1].sets).slice(0,4).map(([name,{sets,records}])=>({name,value:records/sets*100,text:show(records/sets*100)})).sort((a,b)=>b.value-a.value);
        return rows.length?{rows,note:'180 days'}:none(train,'Too few sets to compare');
      }},
    {id:'bal-owned', name:'Muscles your saved weights can train', kind:'body', words:'exercises possible home gym plates equipment own', train:true,
      get({train,size}) {
        const kit = EQUIP.flatMap(([,list])=>list).filter(eq=>train.S.weights[eq]?.on.length);
        if (!kit.length && !train.first) return null;
        const have = new Set(['Body weight',...kit]), n = Object.fromEntries(muscles.map(m=>[m,0]));
        const offered = TT.map(([,,eq,p,,pt,rt])=>({eq,p,pt,rt}));
        for (const {eq,p,pt,rt} of [...offered,...train.S.custom]) if (have.has(eq) && trains({pt,rt})) for (const m of p) n[m]++;
        const can = muscles.filter(m=>n[m]);
        return {lit:Object.fromEntries(can.map(m=>[m,n[m]>14?3:n[m]>4?2:1])), note:can.length+' of 20'+(kit.length && size[0]>2?', with body weight':''), ...(kit.length?{}:{name:'Muscles body weight can train'})};
      }}
  ]]
]];
