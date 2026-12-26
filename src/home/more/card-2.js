// Cardio next to lifting, holds and exercises done without weight.
import {add, count, daysBetween, dayName, duration, EQUIP, GROUPS, groupBy, oneRepMax, percent, shift, show, typed} from '../tools.js';

const SPAN = 180;
// The cardio that people log a distance for. The first one is what a new widget starts with.
const DISTANCE = ['Bicycling, Stationary','Running, Treadmill','Running, Outdoor','Walking, Treadmill','Walking, Outdoor','Rowing, Stationary','Elliptical Trainer','Bicycling','Recumbent Bike','Fan Bike','Ski Erg',
  'Swimming, Freestyle','Swimming, Breaststroke','Swimming, Backstroke','Swimming, Butterfly'];
// Counted in seconds, or in reps without a weight.
const MOVES = ['Plank','Pullups','Pushups','Chin-Up','Dips - Triceps Version','Dips - Chest Version','Side Plank','Hanging Leg Raise','Hanging Knee Raise','Wide Grip Pull-up','Neutral Grip Pull-up','Ring Pull-up','Ring Row','Ring Push-up','Deficit Push-up',
  'Push-Ups - Close Triceps Position','Bench Dips','Crunches','Sit-Up','Reverse Crunch','V-Up','Nordic Hamstring Curl',
  'Copenhagen Plank','Single Arm Plank','Single Leg Plank'];
const LOADED = new Set([...EQUIP[0][1],...EQUIP[1][1]]);
// Exercises with a weight field that are done without one. In any other, a set without kilos is one where they were not entered.
const BARE = new Set(['Inverted Row','Suspended Row','Ring Dips','Knee/Hip Raise On Parallel Bars','Ab Roller','Hyperextensions (Back Extensions)','Tibialis Raise','Single Leg Tibialis Raise','Donkey Calf Raises','Single Leg Donkey Calf Raise',
  'Inverted Row with Straps','Bodyweight Mid Row','Parallel Bar Dip','Muscle Up','Kipping Muscle Up','Mixed Grip Chin','Side To Side Chins','Suspended Push-Up','Exercise Ball Crunch']);
const group = name=>GROUPS.find(([title])=>title===name)[1];
const LEGS = [...group('Upper Leg'),...group('Lower Leg'),...group('Glutes')];
const AREAS = [['Chest',group('Chest')],['Back',group('Back')],['Shoulders',group('Shoulders')],['Arms',[...group('Biceps'),...group('Triceps'),...group('Forearms')]],['Legs',LEGS],['Core',group('Abs')]];

// The sets of a deleted exercise stay in the log. Only cardio has minutes, km or kcal.
const isCardio = ({e,sets})=>e.rt==='c' || (!!e.gone && sets.some(s=>s.m || s.km || s.kc));
const isStrength = one=>one.trains && !isCardio(one);
// A stretch, a foam roller or a carry is timed too, but it is no hold.
const isHold = (e,s)=>s.s>0 && !(s.r>0) && e.rt!=='c' && e.pt!=='Stretch / Mobility' && e.pt!=='Locomotion';
const bare = e=>!e.gone && (BARE.has(e.id) || (e.eq==='Body weight' && !e.name.startsWith('Weighted')));
const free = (e,s)=>s.r>0 && !(s.w>0) && e.rt!=='c' && (e.rt==='wr'?bare(e):!LOADED.has(e.eq));
const onMain = (one,muscles)=>one.e.p.some(m=>muscles.includes(m));
const from = (train,n)=>shift(train.today,1-n);
const lately = (train,n)=>train.between(from(train,n),train.today);
const recent = (train,id,n=SPAN)=>{ const start = from(train,n); return train.sessions(id).filter(s=>s.date>=start); };
// Only sets with both minutes and km have a speed.
const way = sets=>{ const both = sets.filter(s=>s.km>0 && s.m>0); return {km:add(both,s=>s.km),m:add(both,s=>s.m)}; };
const speed = list=>{ const km = add(list,w=>w.km), m = add(list,w=>w.m); return m?km/(m/60):null; };
const clock = sec=>{ const n = Math.round(sec); return Math.floor(n/60)+':'+String(n%60).padStart(2,'0'); };
const mean = list=>list.length?add(list)/list.length:null;
const most = list=>list.reduce((a,b)=>Math.max(a,b),0);
const minutes = m=>m==null?[null,undefined]:m<60?[show(m),'min']:[duration(m,true),undefined];
// The day, or the month and year when it is long ago.
const when = (day,today)=>dayName(day,daysBetween(day,today)<300?undefined:{month:'short',year:'numeric'});
const times = (name,n)=>name+(n<100?', ':' ')+n+'×';

// One entry for each workout with the exercise: its sets in seconds for a hold, otherwise in reps without weight.
const efforts = (train,id)=>{
  const e = train.ex(id), hold = e.rt==='d' || e.rt==='wd';
  return {hold,list:train.sessions(id).map(s=>({date:s.date,sets:s.sets.filter(set=>hold?isHold(e,set):free(e,set)).map(set=>hold?set.s:set.r)})).filter(s=>s.sets.length)};
};
const pair = (one,two)=>({note:'km/h, 180 days',rows:[one,two].map(([name,list])=>({name:times(name,list.length),value:speed(list),text:show(speed(list))}))});

export default ['Cardio',[
  ['Pace and speed',[
    {id:'card-usual', name:'{Exercise}: usual distance', kind:'facts', asks:{lift:DISTANCE}, words:'your typical km most often time', train:true,
      get({train,of}) {
        // With a set without its km, the distance of that workout is not known.
        const runs = recent(train,of.lift).filter(({sets})=>sets.every(s=>s.km>0)).map(({sets})=>{ const km = add(sets,s=>s.km); return {km,near:Math.round(km),m:sets.every(s=>s.m>0)?add(sets,s=>s.m):null}; }).filter(r=>r.km>=.5);
        if (runs.length<3) return {none:'Needs 3 distances in 180 days'};
        let best = [];
        // The group of the latest workout comes first, so it wins when two are as big.
        for (const list of groupBy([...runs].reverse(),r=>r.near).values()) if (list.length>best.length) best = list;
        if (best.length<2) return {none:'No distance done twice'};
        const known = best.map(r=>r.m).filter(m=>m!=null);
        return {cells:[['~'+show(best[0].near),'km','Distance'],[best.length,'×','180 days'],[...minutes(mean(known)),'Average'],[...minutes(known.length?Math.min(...known):null),'Shortest']]};
      }},
    {id:'card-buildup', name:'{Exercise}: more km, more speed?', kind:'scatter', asks:{lift:DISTANCE}, words:'faster volume kilometers before', train:true,
      get({train,of}) {
        const all = train.sessions(of.lift), start = from(train,SPAN), points = [];
        if (!all.length) return null;
        const km = all.map(s=>s.sets.every(set=>set.km>0)?add(s.sets,set=>set.km):null), first = shift(all[0].date,28);
        let low = 0;
        all.forEach((s,i)=>{
          if (s.date<start || s.date<first) return;
          const since = shift(s.date,-28), own = way(s.sets);
          while (all[low].date<since) low++;
          let sum = 0;
          // A workout without its km would make the sum too small, so then it is not known.
          for (let k=low;k<i && sum!=null;k++) if (all[k].date<s.date) sum = km[k]==null?null:sum+km[k];
          if (own.m && sum!=null) points.push({x:sum,y:speed([own])});
        });
        if (points.length<5) return {none:'Too few with km and minutes yet'};
        points.at(-1).now = true;
        return {points,x:'Km, 28 days before',y:'Km/h',when:'180 days, white: last'};
      }},
    {id:'card-recent', name:'Recent cardio sessions', kind:'list', words:'latest last history run bike km minutes', train:true,
      get({train,size}) {
        const rows = [], days = [], room = size[1]>2?8:4, small = size[0]<4, facts = train.facts();
        for (let i=facts.length-1;i>=0 && rows.length<room;i--) {
          const by = groupBy(facts[i].done.filter(isCardio),one=>one.x);
          for (const list of [...by.values()].reverse()) {
            const sets = list.flatMap(one=>one.sets), [m,km,kc] = ['m','km','kc'].map(key=>add(sets,s=>s[key]));
            const texts = [m && duration(m,true),km?show(km)+' km':kc && show(kc)+' kcal'].filter(Boolean), text = texts.join(', '), {name} = list[0].e, day = when(facts[i].date,train.today);
            days.push(day);
            rows.push([small?name.split(',')[0]:day+' '+name,(small || text.length>16?texts[0]:text) || null]);
          }
        }
        if (!rows.length) return train.first?{none:'No cardio logged yet'}:null;
        const [to,since] = [days[0],days[Math.min(room,days.length)-1]];
        return {...(small?{when:since===to?to:since+' to '+to}:{}),rows:rows.slice(0,room)};
      }},
    {id:'card-kept', name:'Planned cardio done', kind:'ticks', words:'latest skipped left out missed', train:true,
      get({train}) {
        if (!train.plan) return {none:'No plan chosen'};
        const days = new Set(train.plan.days.filter(d=>!d.rest && d.ex.some(e=>train.ex(e.x).rt==='c')).map(d=>d.id));
        if (!days.size) return {none:'No cardio in plan'};
        const seen = new Set(), all = [];
        // Cardio may have been added to a day later, so a day counts from the first time its cardio was done.
        for (const {w,done} of train.facts()) if (w.plan===train.plan.id && days.has(w.day)) { const ran = done.some(isCardio); if (ran) seen.add(w.day); if (seen.has(w.day)) all.push(ran); }
        const marks = all.slice(-10);
        if (marks.length<2) return {none:marks.length?'Done only once':'Not done yet'};
        return {value:marks.filter(Boolean).length,unit:'of last '+marks.length,marks};
      }}
  ]],
  ['Next to lifting',[
    {id:'card-fresh', name:'{Exercise}: fresh or after weights', kind:'lanes', asks:{lift:DISTANCE}, words:'speed before strength order km/h', train:true,
      get({train,of}) {
        const fresh = [], after = [];
        let day = null, lifted = 0;
        for (const {date:on,done} of lately(train,SPAN)) {
          const here = [[],[]];
          if (on!==day) { day = on; lifted = 0; }
          for (const one of done) { if (one.x===of.lift) here[lifted].push(...one.sets); else if (isStrength(one)) lifted = 1; }
          here.forEach((sets,i)=>{ const own = way(sets); if (own.m) (i?after:fresh).push(own); });
        }
        if (fresh.length+after.length<4) return {none:'Needs 4 times with km and minutes'};
        if (fresh.length<2) return {none:'Fewer than 2 speeds when fresh'};
        if (after.length<2) return {none:'Fewer than 2 speeds after weights'};
        return pair(['Fresh',fresh],['After weights',after]);
      }},
    {id:'card-afterleg', name:'{Exercise} speed after leg day', kind:'lanes', asks:{lift:DISTANCE}, words:'legs tired km/h', train:true,
      get({train,of}) {
        const legs = new Map(), after = [], other = [];
        for (const {date:day,done} of train.between(shift(from(train,SPAN),-2),train.today)) legs.set(day,(legs.get(day)||0)+add(done,one=>isStrength(one) && onMain(one,LEGS)?one.n:0));
        for (const s of recent(train,of.lift)) { const own = way(s.sets); if (own.m) ([1,2].some(n=>legs.get(shift(s.date,-n))>=3)?after:other).push(own); }
        if (after.length+other.length<4) return {none:'Needs 4 times with km and minutes'};
        if (after.length<2) return {none:'Fewer than 2 after a leg day'};
        if (other.length<2) return {none:'Fewer than 2 on other days'};
        return pair(['Day 1–2 after',after],['Other days',other]);
      }},
    {id:'card-legsafter', name:'Leg strength after cardio', kind:'lanes', words:'squat interference 1rm lifts', train:true,
      get({train}) {
        const start = from(train,SPAN), groups = [[],[],[]], by = new Map(), before = new Set();
        let day = null, ran = false, any = false;
        for (const {w,date:on,done} of train.between(shift(start,-1),train.today)) {
          if (on!==day) { day = on; ran = false; }
          for (const one of done) {
            if (isCardio(one)) { ran = any = true; before.add(on); }
            else if (one.trains && onMain(one,LEGS) && on>=start) {
              const max = most(one.sets.filter(s=>s.r>=1 && s.r<=12).map(oneRepMax));
              if (!max) continue;
              if (!by.has(one.x)) by.set(one.x,[]);
              const list = by.get(one.x), last = list.at(-1);
              if (last?.w===w) last.max = Math.max(last.max,max);
              else list.push({w,max,at:ran?0:before.has(shift(on,-1))?1:2});
            }
          }
        }
        if (!any) return {none:'No cardio in 180 days'};
        for (const list of by.values()) if (list.length>=3) { const usual = mean(list.map(l=>l.max)); for (const l of list) groups[l.at].push(l.max/usual*100); }
        if (!groups.some(g=>g.length)) return {none:'Not enough leg lifts in 180 days'};
        if (groups[0].length<3 && groups[1].length<3) return {none:'Too few leg lifts after cardio'};
        return {note:'of 180-day average',rows:['Earlier that day','The day before','No cardio before'].map((name,i)=>{ const value = groups[i].length<3?null:mean(groups[i]); return {name,value,text:value==null?'—':typed(+value.toFixed(1))+'%'}; })};
      }},
    {id:'card-trade', name:'Cardio against lifting, 12 weeks', kind:'scatter', words:'strength sets minutes balance weekly', train:true,
      get({train}) {
        if (!train.first) return null;
        const starts = train.weeks(13), rows = Array.from({length:12},()=>({n:0,x:0,y:0,open:false}));
        let any = false;
        for (const {date:on,done} of train.between(starts[0],shift(starts[12],-1))) {
          const row = rows[Math.floor(daysBetween(starts[0],on)/7)];
          row.n++;
          for (const one of done) {
            if (isCardio(one)) { any = true; row.y += add(one.sets,s=>s.m); if (one.sets.some(s=>!(s.m>0))) row.open = true; }
            else if (isStrength(one)) row.x += one.n;
          }
        }
        const points = rows.filter(r=>r.n && !r.open).map(({x,y})=>({x,y}));
        if (!any && rows.some(r=>r.n)) return {none:'No cardio in 12 full weeks'};
        if (any && !rows.some(r=>r.x)) return {none:'No strength sets in 12 full weeks'};
        if (points.length<4) return {none:'Needs 4 full weeks'};
        points.at(-1).now = true;
        return {points,x:'Strength sets',y:'Cardio minutes',when:'white: latest week'};
      }},
    {id:'card-with', name:'Muscles trained on cardio days, {days}', kind:'rows', asks:{days:[90,30,180,365]}, words:'what same day chest back legs arms', train:true,
      get({train,of}) {
        const days = new Map();
        for (const {date:on,done} of lately(train,of.days)) {
          if (!days.has(on)) days.set(on,{ran:false,on:new Set()});
          const day = days.get(on);
          for (const one of done) { if (isCardio(one)) day.ran = true; else if (isStrength(one)) one.e.p.forEach(m=>day.on.add(m)); }
        }
        const both = [...days.values()].filter(d=>d.ran && d.on.size);
        if (!both.length) return {none:'No cardio on lifting days'};
        if (both.length<3) return {none:'Only '+count(both.length,'day')+' with both'};
        const rows = AREAS.map(([name,muscles])=>{ const share = both.filter(d=>muscles.some(m=>d.on.has(m))).length/both.length*100; return {name,value:share,text:percent(share)}; });
        return {full:100,note:'of '+both.length+' cardio + lift days',rows:rows.sort((a,b)=>b.value-a.value)};
      }}
  ]],
  ['Holds and bodyweight',[
    {id:'card-holds', name:'Longest holds', kind:'list', words:'plank seconds timed record hang', train:true,
      get({train}) {
        const rows = train.done().map(({e,name,sessions})=>[name,most(sessions.flatMap(s=>s.sets.filter(set=>isHold(e,set)).map(set=>set.s)))]).filter(([,s])=>s>0).sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:'min:sec, all time',rows:rows.slice(0,60).map(([name,s])=>[name,clock(s)])}:train.first?{none:'No holds yet'}:null;
      }},
    {id:'card-holdweek', name:'Time spent in holds, 8 weeks', kind:'bars', words:'plank seconds minutes timed weekly', train:true,
      get({train}) {
        if (!train.first) return null;
        const starts = train.weeks(8), sums = starts.map(start=>shift(start,6)<train.first?null:0);
        for (const {date:on,done} of train.between(starts[0],train.today)) sums[Math.floor(daysBetween(starts[0],on)/7)] += add(done,({e,sets})=>add(sets,s=>isHold(e,s)?s.s:0));
        if (!sums.some(n=>n>0)) return {none:'No holds in 8 weeks'};
        return {value:clock(sums[7]),unit:'min',when:'this week',points:sums.map((n,i)=>({value:n==null?null:n/60,now:i===7}))};
      }},
    {id:'card-maxreps', name:'Most reps without weight', kind:'list', words:'bodyweight pull-ups push-ups record best set', train:true,
      get({train,size}) {
        const rows = [];
        for (const {e,name,sessions} of train.done()) {
          let best = null;
          for (const s of sessions) for (const set of s.sets) if (free(e,set) && !(best?.r>=set.r)) best = {name,r:set.r,date:s.date};
          if (best) rows.push(best);
        }
        if (!rows.length) return train.first?{none:'No reps without weight yet'}:null;
        return {when:'in one set, all time',rows:rows.sort((a,b)=>b.r-a.r).slice(0,60).map(r=>[r.name,size[0]<4?r.r:show(r.r)+' · '+when(r.date,train.today)])};
      }},
    {id:'card-added', name:'Bodyweight exercises with added weight', kind:'list', words:'weighted pull-up dip belt vest kg', train:true,
      get({train,size}) {
        const rows = [];
        for (const {e,name,sessions} of train.done()) {
          if (e.eq!=='Body weight' || e.rt==='c') continue;
          let best = null;
          for (const s of sessions) for (const set of s.sets) if (set.w>0 && (!best || set.w>best.w || (set.w===best.w && (set.r||0)>(best.r||0)))) best = set;
          if (best) rows.push({...best,name});
        }
        if (!rows.length) return train.first?{none:'No added weight yet'}:null;
        return {when:'heaviest set',rows:rows.sort((a,b)=>b.w-a.w).slice(0,60).map(r=>[r.name.replace(/^Weighted /,''),typed(r.w)+' kg'+(r.r && size[0]>2?' × '+typed(r.r):'')])};
      }},
    {id:'card-moves', name:'Bodyweight reps by movement, {days}', kind:'rows', asks:{days:[30,90,180,365]}, words:'push pull squat pattern without weight', train:true,
      get({train,of}) {
        const by = new Map();
        for (const {done} of lately(train,of.days)) for (const {e,sets} of done) { const n = add(sets,s=>free(e,s)?s.r:0); if (n) by.set(e.pt,(by.get(e.pt)||0)+n); }
        if (!by.size) return train.first?{none:'No reps without weight in '+of.days+' days'}:null;
        const all = [...by].sort((a,b)=>b[1]-a[1]), rest = add(all.slice(7),([,n])=>n);
        const plain = pt=>{ const text = pt.replace(' Pattern','').replace('Stretch / Mobility','Mobility').toLowerCase(); return text[0].toUpperCase()+text.slice(1); };
        return {note:rest?show(rest)+' in other moves':show(add(all,([,n])=>n))+' reps',rows:all.slice(0,7).map(([pt,n])=>({name:plain(pt),value:n,text:show(n)}))};
      }},
    {id:'card-noweight', name:'No-weight strength workouts, {days}', kind:'num', asks:{days:[30,90,180,365]}, words:'bodyweight only without weights calisthenics', train:true,
      get({train,of}) {
        if (!train.first) return null;
        const list = lately(train,of.days);
        const n = list.filter(({w,done})=>{
          const own = done.filter(isStrength);
          return own.length && own.every(({e,sets})=>sets.every(s=>free(e,s) || (bare(e) && isHold(e,s)))) && !w.ex.some(({sets})=>sets.some(s=>s.w>0));
        }).length;
        return {value:n,note:list.length?'of '+count(list.length,'workout'):'no workouts'};
      }}
  ]],
  ['Holds and bodyweight',[
    {id:'card-bestset', name:'{Exercise}: best set over time', kind:'line', asks:{lift:MOVES}, words:'progress reps seconds longest most', train:true,
      get({train,of}) {
        const {hold,list} = efforts(train,of.lift), best = list.slice(-20).map(s=>most(s.sets));
        if (best.length<2) return train.first?{none:'Needs 2 workouts with it'}:null;
        return {value:show(best.at(-1)),unit:hold?'sec':'reps',when:'last of '+best.length+' workouts',points:best.map(value=>({value}))};
      }},
    {id:'card-onework', name:'{Exercise}: total in one workout', kind:'lanes', asks:{lift:MOVES}, words:'most reps seconds record last best', train:true,
      get({train,of}) {
        const {hold,list} = efforts(train,of.lift), sums = list.map(s=>({date:s.date,n:add(s.sets)}));
        if (!sums.length) return train.first?{none:'Not done yet'}:null;
        const best = sums.reduce((a,b)=>b.n>a.n?b:a), row = (word,s)=>({name:word+', '+when(s.date,train.today),value:s.n,text:hold?clock(s.n)+' min':count(s.n,'rep')});
        return {note:'all time',rows:[row('Last',sums.at(-1)),row('Best',best)]};
      }}
  ]]
]];
