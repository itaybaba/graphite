// Cardio: how fast, how far, how long, how often and what kind.
import {add, count, date, daysBetween, duration, exact, percent, percents, shift, show} from '../tools.js';

// The cardio of the exercise list that covers a distance.
const far = {lift:['Bicycling, Stationary','Running, Treadmill','Running, Outdoor','Walking, Treadmill','Walking, Outdoor','Bicycling','Rowing, Stationary','Elliptical Trainer','Stairmaster','Ski Erg','Fan Bike','Recumbent Bike',
  'Swimming, Freestyle','Swimming, Breaststroke','Swimming, Backstroke','Swimming, Butterfly']};
// The rest of it only has minutes and kcal.
const any = {lift:[...far.lift,'Rope Jumping','Jumping Jacks','Burpees','Shadow Boxing']};
const days = {days:[30,7,90,365]};
const sports = 'running cycling biking rowing walking swimming';

const brief = {'Bicycling, Stationary':'Indoor cycling', 'Running, Treadmill':'Treadmill run', 'Running, Outdoor':'Outdoor run', 'Walking, Treadmill':'Treadmill walk', 'Walking, Outdoor':'Outdoor walk',
  'Rowing, Stationary':'Rowing machine', 'Elliptical Trainer':'Elliptical', 'Swimming, Freestyle':'Freestyle swim', 'Swimming, Breaststroke':'Breaststroke',
  'Swimming, Backstroke':'Backstroke', 'Swimming, Butterfly':'Butterfly swim', 'Kickboard Swimming':'Kickboard swim'};
// A list cuts a long name itself, where it has to.
const whole = e=>e.gone?'Deleted':brief[e.id] || e.name;
const nameOf = e=>{ const name = whole(e); return name.length>14?name.slice(0,13).trim()+'…':name; };

const lately = (train,n)=>train.between(shift(train.today,1-n),train.today);
// The sets of a deleted exercise stay in the log. Only cardio has minutes, km and kcal.
const isCardio = one=>one.e.rt==='c' || (one.e.gone && one.sets.some(set=>set.m || set.km || set.kc));
const hasCardio = fact=>fact.done.some(isCardio);
const kinds = train=>train.done().map(one=>({...one,sessions:one.sessions.filter(s=>isCardio({e:one.e,sets:s.sets}))})).filter(one=>one.sessions.length);
// Minutes, km and kcal start at 0 in the app, so a 0 was never entered.
const both = (sets,a,b)=>{ const list = sets.filter(set=>set[a]>0 && set[b]>0); return list.length?{[a]:add(list,set=>set[a]), [b]:add(list,set=>set[b])}:null; };
const speedOf = sets=>{ const one = both(sets,'m','km'); return one && one.km/one.m*60; };
const clock = minutes=>{
  const s = Math.round(minutes*60), h = Math.floor(s/3600), two = n=>String(n).padStart(2,'0');
  return (h?h+':'+two(Math.floor(s/60)%60):Math.floor(s/60))+':'+two(s%60);
};
// The workouts with an exercise that have minutes and km, oldest first.
const paced = (train,id)=>train.sessions(id).flatMap(s=>{ const one = both(s.sets,'m','km'); return one?[{...s,...one,pace:one.m/one.km}]:[]; });
const never = (train,id,none)=>({none:train.sessions(id).length?none:'Not logged yet'});
const noneIn = (train,text)=>({none:train.facts().some(hasCardio)?text:'No cardio logged yet'});
const signed = n=>(n>0?'+':n<0?'−':'')+show(Math.abs(n));

// Bars and not a stack: a stack gives a part of 0% a visible size.
const shares = (names,parts,note)=>{ const texts = percents(parts); return {full:add(parts), note, rows:names.map((name,i)=>({name,value:parts[i],text:texts[i]}))}; };

function effort({train,of}) {
  const from = shift(train.today,1-of.days), parts = [0,0,0];
  let few = false;
  for (const {sessions} of kinds(train)) {
    const sets = sessions.flatMap(s=>s.sets.filter(set=>set.m>0 && set.kc>0).map(set=>({m:set.m,kc:set.kc,date:s.date})));
    if (sets.length<3) { few ||= sets.some(set=>set.date>=from); continue; }
    const usual = add(sets,set=>set.kc)/add(sets,set=>set.m);
    for (const {m,kc,date} of sets) if (date>=from) { const share = exact(kc/m/usual); parts[share<.9?0:share>1.1?2:1] += m; }
  }
  if (!add(parts)) return noneIn(train,few?'Needs 3 sets of one kind with kcal':'Needs kcal and minutes in '+of.days+' days');
  return shares(['Over 10% lower','Within 10%','Over 10% higher'],parts,'share of minutes');
}
function order({train,of}) {
  const parts = [0,0,0];
  let mixed = false;
  for (const {done} of lately(train,of.days)) {
    const first = done.findIndex(one=>one.trains && !isCardio(one)), last = done.findLastIndex(one=>one.trains && !isCardio(one));
    if (first<0) continue;
    done.forEach((one,i)=>{ if (isCardio(one)) { mixed = true; parts[i<first?0:i>last?2:1] += add(one.sets,set=>set.m); } });
  }
  if (!add(parts)) return noneIn(train,mixed?'No cardio minutes in '+of.days+' days':'No cardio with weights in '+of.days+' days');
  return shares(['Before','Between','After'],parts,duration(add(parts)));
}
function bests({train,size}) {
  const found = [], from = shift(train.today,-89);
  let last = '';
  for (const {e,sessions} of kinds(train)) {
    const best = {};
    for (const {sets,date:day,at} of sessions) [['min',add(sets,set=>set.m),'Time'],['km',add(sets,set=>set.km),'Distance'],['km/h',speedOf(sets),'Speed']].forEach(([unit,value,what])=>{
      if (!value) return;
      const gain = exact(value-best[unit]);
      // Under 0.01 more is none, as with the records of the lifts.
      if (gain>=.01) { if (day>last) last = day; if (day>=from) found.push({e,day,at,unit,gain,what}); }
      best[unit] = Math.max(best[unit]||0,value);
    });
  }
  if (!last) return noneIn(train,'No new best yet');
  if (!found.length) return {none:'Last new best '+date(last,train.today)};
  return {when:'90 days', rows:found.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.at-a.at).slice(0,60).map(({e,day,unit,gain,what})=>size[0]>2?[nameOf(e)+', '+date(day,day),'+'+show(gain)+' '+unit]:[nameOf(e),what])};
}
function versusBest({train,of}) {
  const list = train.sessions(of.lift);
  if (list.length<2) return never(train,of.lift,'Needs 2 workouts, has 1');
  const rows = [['Time','min',s=>add(s.sets,set=>set.m)],['Distance','km',s=>add(s.sets,set=>set.km)],['Speed','km/h',s=>speedOf(s.sets)],['Burned','kcal',s=>add(s.sets,set=>set.kc)]].flatMap(([name,unit,get])=>{
    const now = get(list.at(-1)), best = Math.max(...list.map(s=>get(s)||0)), share = now/best*100;
    return now?[{name,value:share,text:percent(share)+' of '+show(best)+' '+unit}]:[];
  });
  return rows.length?{rows,full:100,note:date(list.at(-1).date,train.today)}:{none:'Nothing entered last time'};
}
function longestWeeks({train,of}) {
  const all = train.sessions(of.lift), field = all.some(s=>s.sets.some(set=>set.km>0))?'km':'m', starts = train.weeks(12), top = starts.map(()=>0);
  for (const {date,sets} of all) {
    const i = Math.floor(daysBetween(starts[0],date)/7);
    if (i>=0) top[i] = Math.max(top[i]||0,add(sets,set=>set[field])) || null;
  }
  if (!top.some(Boolean)) return never(train,of.lift,(field==='km'?'No km':'No minutes')+' in 12 weeks');
  return {value:top[11] && exact(top[11]), unit:field==='km'?'km':'min', when:'this week, 12 shown', points:top.map((value,i)=>({value,now:i===11}))};
}

export default ['Cardio',[
  ['Pace and speed',[
    {id:'card-pace', name:'{Exercise} pace over time', kind:'line', asks:far, train:true, words:sports+' min per km faster progress chart',
      get({train,of}) {
        const list = paced(train,of.lift).slice(-20), all = list.map(s=>s.pace);
        if (list.length<2) return never(train,of.lift,'Needs 2 with km and min, has '+list.length);
        // Turned over, so that fewer minutes stand higher.
        const ends = Math.max(...all)+Math.min(...all);
        return {value:clock(all.at(-1)), unit:'min/km', when:'last '+list.length+', up is faster', points:all.map(value=>({value:ends-value}))};
      }},
    {id:'card-bands', name:'Fastest {exercise} by distance', kind:'table', asks:far, train:true, words:sports+' best pace record min per km 5k 10k',
      get({train,of}) {
        const best = [null,null,null,null];
        for (const {date,sets} of train.sessions(of.lift)) for (const {m,km} of sets) if (m>0 && km>0) {
          const i = km<2?0:km<5?1:km<10?2:3;
          if (!best[i] || m/km<best[i].pace) best[i] = {pace:m/km,date};
        }
        if (!best.some(Boolean)) return never(train,of.lift,'No set with km and minutes yet');
        return {head:['One set of','min per km','Date'], when:'all time', rows:['Under 2 km','2 to 5 km','5 to 10 km','10+ km'].map((name,i)=>[name,best[i] && clock(best[i].pace),best[i] && date(best[i].date,train.today)])};
      }},
    {id:'card-speed', name:'Average km/h by cardio kind, {days}', kind:'list', asks:days, train:true, words:sports+' speed fastest',
      get({train,of}) {
        const from = shift(train.today,1-of.days), list = kinds(train).map(one=>[whole(one.e),speedOf(one.sessions.flatMap(s=>s.date>=from?s.sets:[]))]).filter(([,speed])=>speed);
        return list.length?{rows:list.sort((a,b)=>b[1]-a[1])}:noneIn(train,'Needs km and minutes in '+of.days+' days');
      }},
    {id:'card-samedist', name:'{Exercise}: same distance again', kind:'facts', asks:far, train:true, words:sports+' pace compare earlier similar last time',
      get({train,of}) {
        const list = paced(train,of.lift), now = list.at(-1);
        if (!now) return never(train,of.lift,'No set with km and minutes yet');
        const then = list.slice(0,-1).findLast(s=>exact(Math.abs(s.km-now.km))<=exact(now.km*.1));
        if (!then) return {none:'No earlier one of that distance'};
        const [a,b] = [now,then].map(s=>Math.round(s.pace*60));
        return {cells:[[clock(now.pace),'/km','Latest'],[clock(then.pace),'/km',date(then.date,train.today)],[clock(Math.abs(a-b)/60),'/km',a<b?'Faster':a>b?'Slower':'Difference'],[now.km,'km','±10%']]};
      }},
    {id:'card-times', name:'{Exercise} times at your pace', kind:'table', asks:far, train:true, words:sports+' 5k 10k half marathon finish',
      get({train,of}) {
        const list = paced(train,of.lift).slice(-5);
        if (!list.length) return never(train,of.lift,'No set with km and minutes yet');
        // The pace as it is written, so the times are exactly that pace times the distance.
        const pace = Math.round(add(list,s=>s.m)/add(list,s=>s.km)*60)/60;
        return {head:['Distance','At '+clock(pace)+' /km'], when:list.length>1?'pace of last '+list.length+' workouts':'pace of last workout', rows:[1,5,10,21.1].map(km=>[km+' km',clock(pace*km)])};
      }},
    {id:'card-far', name:'{Exercise}: distance and pace', kind:'scatter', asks:far, train:true, words:sports+' longer slower km min per km',
      get({train,of}) {
        const from = shift(train.today,-179), list = paced(train,of.lift).filter(s=>s.date>=from).slice(-200);
        if (list.length<5) return never(train,of.lift,'180 days: '+list.length+' of 5 with km and min');
        return {when:list.length+' times, 180 days', x:'km', y:'min per km', points:list.map((s,i)=>({x:s.km,y:s.pace,now:i===list.length-1}))};
      }},
    {id:'card-rounds', name:'{Exercise}: speed, last vs first round', kind:'swing', asks:far, train:true, words:sports+' intervals sets faster slower finish',
      get({train,of}) {
        const list = train.sessions(of.lift).flatMap(({date,sets})=>{ const own = sets.filter(set=>set.m>0 && set.km>0); return own.length>1?[{date,value:exact(speedOf([own.at(-1)])-speedOf([own[0]]))}]:[]; }).slice(-10);
        if (!list.length) return never(train,of.lift,'Needs 2 rounds with km and min');
        return {value:signed(list.at(-1).value), unit:'km/h', when:date(list.at(-1).date,train.today), points:list.map(({value},i)=>({value,now:i===list.length-1}))};
      }}
  ]],
  ['Longest and best',[
    {id:'card-longest', name:'Longest and farthest cardio', kind:'table', train:true, words:sports+' record most minutes km',
      get({train,size}) {
        const all = kinds(train).map(({e,sessions})=>[nameOf(e),...['m','km'].map(field=>Math.max(...sessions.map(s=>add(s.sets,set=>set[field])))),sessions.length]).filter(([,m,km])=>m || km).sort((a,b)=>b[3]-a[3]);
        if (!all.length) return noneIn(train,'No minutes or km logged yet');
        const rows = all.slice(0,size[1]>2?6:4);
        return {head:['In one workout','Top min, top km'], when:rows.length<all.length?rows.length+' of '+all.length+' kinds':'all time', rows:rows.map(([name,m,km])=>[name,(m?duration(m,true):'—')+', '+(km?show(km)+' km':'—')])};
      }},
    {id:'card-bests', name:'New cardio bests', kind:'list', train:true, words:sports+' records pr longest farthest fastest speed', get:bests},
    {id:'card-vsbest', name:'Last {exercise} against your best', kind:'lanes', asks:any, train:true, words:sports+' record compare minutes km speed kcal', get:versusBest},
    {id:'card-longweek', name:'Longest {exercise} each week', kind:'bars', asks:any, train:true, words:sports+' km farthest weekly chart', get:longestWeeks}
  ]],
  ['Minutes and effort',[
    {id:'card-lengths', name:'How long your cardio lasts, {days}', kind:'rows', asks:days, train:true, words:'minutes duration length workouts',
      get({train,of}) {
        const n = [0,0,0,0,0];
        for (const {cardio} of lately(train,of.days)) if (cardio>0) n[cardio<10?0:cardio<20?1:cardio<30?2:cardio<45?3:4]++;
        if (!add(n)) return noneIn(train,'No cardio minutes in '+of.days+' days');
        return {note:count(add(n),'workout'), rows:['Under 10 min','10–19 min','20–29 min','30–44 min','45 min or more'].map((name,i)=>({name,value:n[i],text:show(n[i])}))};
      }},
    {id:'card-burn', name:'Cardio kcal per minute, {days}', kind:'list', asks:days, train:true, words:sports+' calories burned rate kinds highest',
      get({train,of}) {
        const from = shift(train.today,1-of.days), list = kinds(train).flatMap(one=>{ const sum = both(one.sessions.flatMap(s=>s.date>=from?s.sets:[]),'m','kc'); return sum?[[whole(one.e),sum.kc/sum.m]]:[]; });
        return list.length?{rows:list.sort((a,b)=>b[1]-a[1])}:noneIn(train,'Needs kcal and minutes in '+of.days+' days');
      }},
    {id:'card-spdburn', name:'{Exercise}: speed and burn', kind:'scatter', asks:far, train:true, words:sports+' km/h kcal calories faster',
      get({train,of}) {
        const from = shift(train.today,-179), last = train.sessions(of.lift).at(-1);
        const list = train.sessions(of.lift).flatMap(s=>s.date<from?[]:s.sets.filter(set=>set.m>0 && set.km>0 && set.kc>0).map(set=>({x:set.km/set.m*60,y:set.kc/set.m,now:s===last}))).slice(-200);
        if (list.length<5) return never(train,of.lift,'180 days: '+list.length+' of 5 with km and kcal');
        return {when:list.length+' sets, 180 days', x:'km/h', y:'kcal per minute', points:list};
      }},
    {id:'card-effort', name:'Cardio kcal per minute vs usual, {days}', kind:'lanes', asks:days, train:true, words:'effort easy hard intensity calories average burned', get:effort}
  ]],
  ['When and how often',[
    {id:'card-days', name:'Cardio days this week', kind:'track', train:true, words:'average usual weekly count',
      get({train,size}) {
        if (!train.facts().some(hasCardio)) return {none:'No cardio logged yet'};
        const on = (from,to)=>new Set(train.between(from,to).filter(hasCardio).map(fact=>fact.date)).size;
        const full = train.weeks(9).slice(0,-1).filter(start=>shift(start,6)>=train.first), value = on(train.week,train.today);
        // One or two weeks are not an average yet.
        const usual = full.length<4?0:add(full,start=>on(start,shift(start,6)))/full.length;
        return {value, unit:value===1?'day':'days', ...(usual?{note:'avg '+show(usual)+(size[0]>2?', last '+full.length+' weeks':''),share:value/usual}:{})};
      }},
    {id:'card-order', name:'Cardio before or after weights, {days}', kind:'lanes', asks:days, train:true, words:'between around order minutes lifting', get:order},
    {id:'card-only', name:'Lifting, cardio or both, {days}', kind:'lanes', asks:days, train:true, words:'workouts sessions only strength mixed',
      get({train,of}) {
        const n = [0,0,0];
        for (const fact of lately(train,of.days)) { const cardio = hasCardio(fact), lifts = fact.done.some(one=>one.trains && !isCardio(one)); if (cardio || lifts) n[!cardio?0:lifts?1:2]++; }
        const all = add(n);
        if (!all) return {none:train.first?'No lifting or cardio in '+of.days+' days':'No workouts logged yet'};
        return {full:all, note:count(all,'workout'), rows:['Only lifting','Both','Only cardio'].map((name,i)=>({name,value:n[i],text:show(n[i])}))};
      }}
  ]]
]];
