// One muscle: its rest, the muscles that are trained with it, its exercises, and how its work changed over time.
import {MUS, add, count, date, dayName, daysBetween, exact, groupBy, kilos, mean, median, oneRepMax, percent, range, shift, show, typed} from '../tools.js';

const long = {muscle:0,days:[90,30,180,365]}, brief = {muscle:0,days:[30,7,90,365]};
const low = muscle=>MUS[muscle].toLowerCase();
const lately = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Before the first workout the widget says that there are none, after it what is missing.
const none = (train,text)=>train.first?{none:text}:null;
const inDays = (train,{muscle,days})=>none(train,'No '+low(muscle)+' in '+days+' days');
const never = (train,muscle)=>none(train,'No '+low(muscle)+' sets yet');

const onMain = (fact,muscle)=>fact.done.filter(one=>one.trains && one.e.p.includes(muscle));
const setsIn = ones=>add(ones,one=>one.n);
const helped = (fact,muscle)=>add(fact.done,one=>one.trains && one.e.s.includes(muscle) && one.n);
// The dates with a set for the muscle, oldest first, and what was done for it on each.
const daysOf = (facts,muscle)=>{
  const by = new Map();
  for (const fact of facts) { const ones = onMain(fact,muscle); if (ones.length) by.set(fact.date,[...(by.get(fact.date) || []),...ones]); }
  return [...by].map(([day,ones])=>({day,ones,n:setsIn(ones)}));
};
// 0 is this week, -1 the one before it.
const weekOf = (train,day)=>Math.floor(daysBetween(train.week,day)/7);
const fullWeeks = (train,n)=>train.between(shift(train.week,-7*n),shift(train.week,-1));
const setsOf = ones=>ones.flatMap(one=>one.sets);
const withReps = sets=>sets.filter(s=>s.r>0);
const perSet = sets=>{ const some = withReps(sets); return some.length?show(add(some,s=>s.r)/some.length):null; };
const perRep = sets=>{ const some = withReps(sets).filter(s=>s.w>0); return some.length?kilos(add(some,s=>s.w*s.r)/add(some,s=>s.r)):null; };
const signed = n=>(n>0?'+':n<0?'−':'')+show(Math.abs(n));

// The highest estimated max, without a weight the most reps, without reps the longest time.
const bestSet = sets=>{
  const top = of=>sets.reduce((a,b)=>of(b)>of(a)?b:a), max = top(oneRepMax), reps = top(s=>s.r || 0), time = top(s=>s.s || 0);
  return oneRepMax(max)?typed(max.w)+'×'+max.r:reps.r?count(reps.r,'rep'):time.s?show(time.s)+' s':null;
};
const between = (a,b,today)=>date(a,a.slice(0,4)===b.slice(0,4)?a:today)+' – '+date(b,today);
// Four numbers side by side leave no room for a unit, so it goes with the label.
const volumeCell = n=>n>=1e6?[kilos(n/1000),undefined,'Volume, t']:[n>0?kilos(n):null,undefined,'Volume, kg'];
// A day of another year as its month, which is short enough for a small tile.
const shortDate = (day,today)=>day.slice(0,4)===today.slice(0,4)?date(day,today):dayName(day,{month:'short',year:'numeric'});

export default ['Muscles',[
  ['Breaks and gaps',[
    {id:'mus-fresh', name:'Rested before {muscle}', kind:'ticks', asks:{muscle:0}, train:true, words:'two days off recovery fresh ready helper',
      get({train,of,size}) {
        const facts = train.facts(), days = daysOf(facts,of.muscle).slice(-10).map(d=>d.day), worked = new Set(facts.filter(f=>onMain(f,of.muscle).length || helped(f,of.muscle)).map(f=>f.date));
        // Nobody knows what was done before the first workout.
        const marks = days.map(day=>worked.has(shift(day,-1)) || worked.has(shift(day,-2))?false:shift(day,-2)<train.first?null:true), known = marks.filter(m=>m!=null).length;
        if (!days.length) return none(train,'No sets yet');
        return known<3?{none:'Not enough yet'}:{value:marks.filter(Boolean).length,unit:'of '+known+' days',note:size[0]===4?'2 days off, even as helper':undefined,marks};
      }},
    {id:'mus-sincehelp', name:'Helper sets since last {muscle} day', kind:'num', asks:{muscle:0}, train:true, words:'work secondary rest recovery indirect',
      get({train,of}) {
        const facts = train.facts(), last = facts.findLast(f=>onMain(f,of.muscle).length)?.date;
        if (!last) return null;
        if (last===train.today) return {value:0,unit:'sets',note:'today'};
        const n = add(train.between(shift(last,1),train.today),f=>helped(f,of.muscle));
        return {value:n,unit:n===1?'set':'sets',note:shortDate(last,train.today)};
      }},
    {id:'mus-break', name:'Longest break from {muscle}', kind:'text', asks:{muscle:0}, train:true, words:'gap pause days without off ever',
      get({train,of,size}) {
        const days = daysOf(train.facts(),of.muscle).map(d=>d.day);
        if (!days.length) return never(train,of.muscle);
        let best = null;
        days.forEach((day,i)=>{ const n = i?daysBetween(days[i-1],day):0; if (n && (!best || n>best.n)) best = {n,from:days[i-1],to:day}; });
        const now = daysBetween(days.at(-1),train.today);
        const told = (title,when)=>({title:size[0]===4?title+', '+when:title});
        if (now && (!best || now>=best.n)) return told(count(now,'day')+' so far','since '+date(days.at(-1),train.today));
        return best?told(count(best.n,'day'),between(best.from,best.to,train.today)):{none:'Only one '+low(of.muscle)+' day so far'};
      }}
  ]],
  ['With other muscles',[
    {id:'mus-paired', name:'Trained the same day as {muscle}, {days}', kind:'list', asks:long, train:true, words:'paired together combined with split muscles',
      get({train,of}) {
        const by = new Map(), days = new Set();
        for (const f of lately(train,of.days)) {
          if (!by.has(f.date)) by.set(f.date,new Set());
          for (const {e,trains} of f.done) if (trains) { if (e.p.includes(of.muscle)) days.add(f.date); else e.p.forEach(m=>by.get(f.date).add(m)); }
        }
        if (!days.size) return inDays(train,of);
        const n = {};
        for (const day of days) for (const m of by.get(day)) n[m] = (n[m] || 0)+1;
        const rows = Object.entries(n).sort((a,b)=>b[1]-a[1]);
        return rows.length?{rows:rows.map(([m,k])=>[MUS[m],percent(k/days.size*100)]),when:'of '+count(days.size,'day')}:{none:'No other muscle on those days'};
      }},
    {id:'mus-also', name:'Also used in {muscle} exercises, {days}', kind:'body', asks:long, train:true, words:'helper muscles work secondary map figure what',
      get({train,of,size}) {
        const n = {}, ones = lately(train,of.days).flatMap(f=>onMain(f,of.muscle));
        for (const one of ones) for (const m of [...one.e.p,...one.e.s]) if (m!==of.muscle) n[m] = (n[m] || 0)+one.n;
        const list = Object.entries(n).sort((a,b)=>b[1]-a[1]);
        if (!ones.length) return inDays(train,of);
        if (!list.length) return {none:'No other muscle used'};
        // As many of the muscles as there is room for. All of them can be seen on the figure.
        const top = list[0][1], names = [3,2].filter(k=>list.length>=k).map(k=>list.slice(0,k).map(([m,sets])=>MUS[m]+' '+show(sets)).join(', ')+' sets');
        const note = [...names,MUS[list[0][0]]+', '+count(top,'set'),'Up to '+count(top,'set')].find(text=>text.length<=(size[1]>2?26:19));
        return {lit:Object.fromEntries(list.map(([m,sets])=>[m,sets>=list[0][1]*.55?3:sets>=list[0][1]*.25?2:1])),note};
      }},
    {id:'mus-focus', name:'Mainly for {muscle}', kind:'ticks', asks:{muscle:0}, train:true, words:'workouts main focus built around most sets priority',
      get({train,of,size}) {
        const marks = train.facts().filter(f=>onMain(f,of.muscle).length).slice(-10).map(f=>{
          const n = {};
          for (const one of f.done) if (one.trains) for (const m of one.e.p) n[m] = (n[m] || 0)+one.n;
          return n[of.muscle]===Math.max(...Object.values(n));
        });
        if (!marks.length) return none(train,'No sets yet');
        return marks.length<2?{none:'Not enough yet'}:{value:marks.filter(Boolean).length,unit:'of '+marks.length+' times',note:size[0]===4?'no muscle had more sets':undefined,marks,...(size[0]===4 && {name:'Workouts mainly for '+low(of.muscle)})};
      }},
    {id:'mus-givesway', name:'What gets less when {muscle} gets more', kind:'list', asks:{muscle:0}, train:true, words:'loses fewer sets other muscles weeks trade',
      get({train,of}) {
        const weeks = [...groupBy(fullWeeks(train,26),f=>weekOf(train,f.date)).values()].map(facts=>{
          const n = {};
          for (const f of facts) for (const one of f.done) if (one.trains) for (const m of one.e.p) n[m] = (n[m] || 0)+one.n;
          return n;
        });
        const own = n=>n[of.muscle] || 0, usual = mean(weeks.map(own)), more = weeks.filter(n=>own(n)>usual), rest = weeks.filter(n=>own(n)<=usual);
        if (more.length<4 || rest.length<4) return none(train,usual?'Too few weeks to compare':'No '+low(of.muscle)+' in 26 full weeks');
        const rows = Object.keys(MUS).filter(m=>m!==of.muscle).map(m=>[m,exact(mean(more.map(n=>n[m] || 0))-mean(rest.map(n=>n[m] || 0)))]).filter(([,n])=>n<=-.5).sort((a,b)=>a[1]-b[1]);
        return rows.length?{rows:rows.map(([m,n])=>[MUS[m],signed(n)+' sets']),when:'a week, '+weeks.length+' weeks'}:{none:'Nothing gets less'};
      }}
  ]],
  ['Exercises and strength',[
    {id:'mus-lastday', name:'Last {muscle} day: sets and best set', kind:'list', asks:{muscle:0}, train:true, words:'workout detail latest previous exercises weight reps',
      get({train,of,size}) {
        const last = train.facts().findLast(f=>onMain(f,of.muscle).length)?.date;
        if (!last) return never(train,of.muscle);
        const by = groupBy(train.between(last,last).flatMap(f=>onMain(f,of.muscle)),one=>one.x);
        // The small one has room for the best set only.
        const all = [...by.values()], narrow = size[0]===2;
        return {...(narrow && {name:'Last '+low(of.muscle)+' day: best sets'}),when:date(last,train.today)+(all.some(ones=>setsOf(ones).some(oneRepMax))?', kg × reps':''),rows:all.map(ones=>{
          const best = bestSet(setsOf(ones)), n = setsIn(ones);
          const text = narrow && best?best:[count(n,'set'),best].filter(Boolean).join(', ');
          return [ones[0].e.name,[text,text.replace(',','')].find(t=>t.length<=16) || best];
        })};
      }},
    {id:'mus-fav', name:'Favorite {muscle} exercises, {days}', kind:'list', asks:brief, train:true, words:'favourite starred done not used',
      get({train,of}) {
        const n = new Map([...new Set(train.S.favs)].filter(x=>{ const e = train.ex(x); return e.rt!=='c' && e.pt!=='Stretch / Mobility' && e.p.includes(of.muscle); }).map(x=>[x,0]));
        if (!n.size) return none(train,'No favorite '+low(of.muscle)+' exercises');
        if (!train.first) return null;
        for (const f of lately(train,of.days)) for (const one of f.done) if (n.has(one.x)) n.set(one.x,n.get(one.x)+one.n);
        const rows = [...n].map(([x,sets])=>[train.ex(x).name,sets]).sort((a,b)=>b[1]-a[1] || (a[0]<b[0]?-1:1));
        return {rows:rows.map(([name,sets])=>[name,sets?count(sets,'set'):'Not done']),when:rows.filter(r=>r[1]).length+' of '+rows.length+' done'};
      }},
    {id:'mus-heaviest', name:'Heaviest {muscle} set', kind:'text', asks:{muscle:0}, train:true, words:'most weight record kg reps ever',
      get({train,of,size}) {
        let best = null;
        for (const f of train.facts()) for (const {e,sets} of onMain(f,of.muscle)) for (const {w,r=0} of sets)
          if (w>0 && (!best || w>best.w || (w===best.w && r>best.r))) best = {w,r,name:e.name,day:f.date};
        if (!best) return none(train,'No '+low(of.muscle)+' set with weight');
        const set = typed(best.w)+' kg'+(best.r?' × '+best.r:'');
        return {title:size[0]===4?set+', '+best.name:set,note:date(best.day,train.today)};
      }},
    {id:'mus-usualday', name:'{Muscle} in a usual workout, {days}', kind:'facts', asks:long, train:true, words:'typical median work per exercises sets reps volume',
      get({train,of}) {
        const days = lately(train,of.days).map(f=>onMain(f,of.muscle)).filter(ones=>ones.length);
        if (!days.length) return inDays(train,of);
        if (days.length<3) return {none:'Under 3 workouts in '+of.days+' days'};
        const known = list=>median(list.filter(n=>n>0)), volume = known(days.map(ones=>add(ones,one=>one.volume)));
        return {cells:[[median(days.map(ones=>new Set(ones.map(one=>one.x)).size)),undefined,'Exercises'],[median(days.map(setsIn)),undefined,'Sets'],
          [known(days.map(ones=>add(setsOf(ones),s=>s.r))),undefined,'Reps'],volumeCell(volume)]};
      }}
  ]],
  ['Over time',[
    {id:'mus-streak', name:'Weeks in a row with {muscle}', kind:'num', asks:{muscle:0}, train:true, words:'streak consistent best longest run',
      get({train,of}) {
        if (!train.first) return null;
        const weeks = [...new Set(daysOf(train.facts(),of.muscle).map(d=>weekOf(train,d.day)))];
        let run = 0, best = 0;
        weeks.forEach((week,i)=>{ run = i && weeks[i-1]===week-1?run+1:1; best = Math.max(best,run); });
        const last = weeks.at(-1), now = last>=-1?run:0;
        return {value:now,unit:now===1?'week':'weeks',note:best?'best '+best:undefined,...(now && last===-1 && {name:MUS[of.muscle]+' weeks in a row to last week'})};
      }},
    {id:'mus-pace', name:'{Muscle} sets this month and last', kind:'line', asks:{muscle:0}, train:true, words:'pace running total ahead behind compare',
      get({train,of}) {
        const {today} = train, start = today.slice(0,8)+'01', end = shift(start,-1), from = end.slice(0,8)+'01', sets = new Map(daysOf(train.between(from,today),of.muscle).map(d=>[d.day,d.n]));
        if (!sets.size) return none(train,'No '+low(of.muscle)+' this month or last');
        const running = (last,n)=>{ let all = 0; return range(last,n).map(day=>({value:all += sets.get(day) || 0})); };
        const points = running(today,+today.slice(8)), now = points.at(-1).value;
        if (train.first>end) return {value:now,unit:now===1?'set':'sets',when:'so far',points};
        const before = running(end,+end.slice(8)), ahead = now-before[Math.min(points.length,before.length)-1].value, month = dayName(end,{month:'short'});
        return {value:now,unit:now===1?'set':'sets',when:ahead?show(Math.abs(ahead))+(ahead>0?' ahead of ':' behind ')+month:'level with '+month,points,before};
      }},
    {id:'mus-spread', name:'{Muscle} sets by days per week', kind:'lanes', asks:{muscle:0}, train:true, words:'more often frequency average weekly 26 weeks',
      get({train,of,size}) {
        const weeks = [...groupBy(daysOf(fullWeeks(train,26),of.muscle),d=>weekOf(train,d.day)).values()], by = groupBy(weeks,days=>Math.min(4,days.length));
        if (by.size<2) return none(train,by.has(4)?'Only weeks with 4 or more days':by.size?'Only weeks with '+count(weeks[0].length,'day'):'No '+low(of.muscle)+' in 26 full weeks');
        return {rows:[1,2,3,4].filter(n=>by.has(n)).map(n=>{ const list = by.get(n), value = mean(list.map(days=>add(days,d=>d.n))); return {name:n===4?'4 days or more':count(n,'day'),value,text:show(value)+(size[0]===4?' ('+count(list.length,'week')+')':'')}; }),note:'26 weeks, average'};
      }},
    {id:'mus-secondday', name:'{Muscle} days of a week compared', kind:'table', asks:{muscle:0}, train:true, words:'first second third later less sets reps volume 12 weeks',
      get({train,of}) {
        const weeks = [...groupBy(daysOf(fullWeeks(train,12),of.muscle),d=>weekOf(train,d.day)).values()].filter(days=>days.length>1);
        if (!weeks.length) return none(train,'Never 2 days in 12 full weeks');
        const rows = ['1st day','2nd day','3rd day'].flatMap((name,i)=>{
          const days = weeks.flatMap(week=>week[i] || []), volumes = days.map(d=>add(d.ones,one=>one.volume)).filter(n=>n>0);
          return days.length?[[name,show(mean(days.map(d=>d.n))),perSet(days.flatMap(d=>setsOf(d.ones))),volumes.length?kilos(mean(volumes)):null]]:[];
        });
        return {head:['','Sets','Reps/set','Kg lifted'],rows,when:'average, '+weeks.length+' of 12 weeks'};
      }},
    {id:'mus-thennow', name:'{Muscle}: first month and now', kind:'table', asks:{muscle:0}, train:true, words:'then before progress compare beginning start',
      get({train,of}) {
        const first = train.facts().find(f=>onMain(f,of.muscle).length)?.date;
        if (!first) return never(train,of.muscle);
        if (daysBetween(first,train.today)<60) return {none:'Needs 60 days of history'};
        const [then,now] = [train.between(first,shift(first,29)),lately(train,30)].map(facts=>{
          const days = daysOf(facts,of.muscle), sets = days.flatMap(d=>setsOf(d.ones));
          return [days.length,sets.length,perSet(sets),perRep(sets)];
        });
        return {head:['','First 30 days','Last 30 days'],rows:['Days','Sets','Reps per set','Kg per rep'].map((name,i)=>[name,then[i],now[i]])};
      }},
    {id:'mus-ever', name:'{Muscle}, all time', kind:'facts', asks:{muscle:0}, train:true, words:'total ever days sets volume first since',
      get({train,of}) {
        const days = daysOf(train.facts(),of.muscle);
        if (!days.length) return never(train,of.muscle);
        const volume = add(days,d=>add(d.ones,one=>one.volume)), first = days[0].day;
        return {cells:[[days.length,undefined,days.length===1?'Day':'Days'],[add(days,d=>d.n),undefined,'Sets'],volumeCell(volume),
          [shortDate(first,train.today),undefined,'First day']]};
      }}
  ]]
]];
