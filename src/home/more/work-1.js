// What a workout usually holds, at what time of day it happens, and the rhythm of training and rest days.
import {add, count, date, dayName, daysBetween, duration, exact, kilos, letter, mean, measures, median, percent, shift, show, weekday} from '../tools.js';

const totals = {measure:['volume','sets','reps','time','cardio','distance','burned']};
const lately = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Before the first workout the widget says that there are none, after it what is missing.
const none = (train,text)=>train.first?{none:text}:null;

// An amount as the other training widgets write it: the text and its unit.
const amount = (key,n)=>{
  if (n==null) return [null];
  if (key==='volume') return [kilos(n),'kg'];
  if (key!=='time' && key!=='cardio') return [show(n),measures[key].unit || undefined];
  return Math.round(n)>=60 || (n>0 && n<.5)?[duration(n)]:[show(Math.round(n)),'min'];
};
const inWords = (key,n)=>amount(key,n).filter(Boolean).join(' ');
// What one workout had of a total. Null is not known: cardio without its distance, a workout without a length.
const has = (key,f)=>f[key]>0?exact(f[key]):f.open[key] || key==='time'?null:0;
// A run has no volume and a lifting day no cardio: averages are over the workouts that have the total, and say so.
const holds = {volume:'with weights',sets:'with sets',reps:'with reps',time:'with a length',cardio:'with cardio',distance:'with a distance',burned:'with calories'};
const per = {volume:'workout with weights',sets:'workout with sets',reps:'workout with reps',cardio:'cardio workout',distance:'cardio workout',burned:'cardio workout'};
const without = {volume:'No weights lifted',sets:'No sets',reps:'No reps',time:'No length known',cardio:'No cardio',distance:'No distance',burned:'No cardio calories'};

// Times of day are minutes from 4:00 on, so half past midnight comes after eleven in the evening.
const DAY = 1440, FOUR = 240;
const minute = at=>{ const time = new Date(at); return (time.getHours()*60+time.getMinutes()-FOUR+DAY)%DAY; };
const startOf = f=>minute(f.w.at);
const clock = n=>{ const m = (Math.round(n)+FOUR)%DAY; return Math.floor(m/60)+':'+String(m%60).padStart(2,'0'); };
const five = n=>Math.round(n/5)*5;
const timed = facts=>facts.filter(f=>f.w.at>0);

// The last n weeks that are over, from the week of the first workout on.
const finished = (train,n)=>train.first?train.weeks(n+1).slice(0,-1).filter(start=>shift(start,6)>=train.first):[];
const trainedOn = (train,from,to)=>[...new Set(train.between(from,to).map(f=>f.date))];
const place = (train,day)=>daysBetween(train.week,day)-7*Math.floor(daysBetween(train.week,day)/7);
const sevenOf = train=>Array.from({length:7},(_,i)=>shift(train.week,i));
const long = day=>dayName(day,{weekday:'long'});
// Mar 2–Apr 6 or Mar 2–now, with the year when it is not this one and there is room for it.
const span = (a,b,today,wide)=>(wide && (!b || a.slice(0,4)!==b.slice(0,4))?date(a,today):dayName(a))+'–'+(!b?'now':wide?date(b,today):dayName(b));
// Mon–Fri, All but Sun, or Mon, Wed, Fri. Four names that do not fit side by side get two letters each.
const together = (days,seven,wide)=>{
  const names = days.map(i=>weekday(seven[i])), off = seven.map((_,i)=>i).filter(i=>!days.includes(i));
  if (!off.length) return 'Every day';
  if (days.length>2 && days.at(-1)-days[0]===days.length-1) return names[0]+'–'+names.at(-1);
  return days.length>4?'All but '+off.map(i=>weekday(seven[i])).join(', '):(wide || days.length<4?names:names.map(name=>name.slice(0,2))).join(', ');
};
// The workouts that beat an exercise's best estimated max of the 90 days before, as the app counts records.
function withRecord(train,from) {
  const found = new Set();
  for (const {sessions} of train.done()) for (let i=sessions.length-1;i>0 && sessions[i].date>=from;i--) {
    const {w,date:day,max} = sessions[i], since = shift(day,-90);
    let best = 0;
    for (let j=i-1;j>=0 && sessions[j].date>=since;j--) best = Math.max(best,sessions[j].max);
    if (best && max>best+.01) found.add(w);
  }
  return found;
}

export default ['Training',[
  ['Per workout',[
    {id:'work-average', name:'Average {total} per workout, {days}', kind:'num', asks:{...totals,days:[30,90,180,365]}, train:true, words:'mean usual typical session',
      get({train,of}) {
        const facts = lately(train,of.days), known = facts.map(f=>has(of.measure,f)).filter(n=>n>0);
        if (!known.length) return none(train,(facts.length?without[of.measure]:'No workouts')+' in '+of.days+' days');
        const [value,unit] = amount(of.measure,mean(known));
        return {value,unit,...(known.length<facts.length && per[of.measure]?{name:measures[of.measure].name+' per '+per[of.measure]+', '+of.days+' days'}:{})};
      }},
    {id:'work-biggest', name:'Top workouts by {total}', kind:'list', asks:totals, train:true, words:'biggest most best longest record session all time',
      get({train,of,size}) {
        const wide = size[0]>2, {unit} = measures[of.measure], hours = ['time','cardio'].includes(of.measure);
        const rows = train.facts().map((f,i)=>({f,i,n:has(of.measure,f)})).filter(r=>r.n>0).sort((a,b)=>b.n-a.n || b.i-a.i).slice(0,size[1]>2?8:4);
        return rows.length?{rows:rows.map(({f,n})=>[date(f.date,train.today)+(wide && f.w.name.trim()?', '+f.w.name.trim():''),wide?inWords(of.measure,n):hours?duration(n,true):amount(of.measure,n)[0]]),when:wide || hours || !unit?'all time':unit+', all time'}:none(train,without[of.measure]+' yet');
      }},
    {id:'work-weekday', name:'{Total} per workout by weekday', kind:'rows', asks:totals, train:true, words:'average monday sunday heavy long day',
      get({train,of}) {
        const facts = lately(train,84), by = Array.from({length:7},()=>[]);
        for (const f of facts) { const n = has(of.measure,f); if (n>0) by[place(train,f.date)].push(n); }
        const known = add(by,list=>list.length);
        if (!known) return none(train,without[of.measure]+' in 12 weeks');
        return {rows:sevenOf(train).map((day,i)=>({name:long(day),value:mean(by[i]),text:by[i].length?inWords(of.measure,mean(by[i])):'—'})),
          note:known<facts.length?holds[of.measure]+', 12 weeks':'average, 12 weeks'};
      }}
  ]],
  ['Time of day',[
    {id:'work-when', name:'When you train, {days}', kind:'heat', asks:{days:[90,30,180,365]}, train:true, words:'hour clock weekday morning evening start most often',
      get({train,of}) {
        const facts = timed(lately(train,of.days)), seven = sevenOf(train), squares = Array.from({length:6},()=>Array(7).fill(0));
        if (!facts.length) return none(train,'No workouts in '+of.days+' days');
        for (const f of facts) squares[Math.floor(new Date(f.w.at).getHours()/4)][place(train,f.date)]++;
        const most = Math.max(...squares.flat()), top = squares.flatMap((row,i)=>row.flatMap((n,k)=>n===most?[[i,k]]:[]));
        const hours = i=>i*4+'–'+(i*4+4);
        // One square that stands out is named. Otherwise the number of workouts stands there.
        const head = top.length===1 && most>1?{value:weekday(seven[top[0][1]])+' '+hours(top[0][0]),when:most+' of '+count(facts.length,'workout')}
          :{value:facts.length,unit:facts.length===1?'workout':'workouts',when:weekday(seven[0])+' to '+weekday(seven[6])};
        return {...head,rows:squares.map((row,i)=>({label:hours(i),cells:row.map(n=>n/most)}))};
      }},
    {id:'work-hours', name:'Usual training hours, 60 days', kind:'text', train:true, words:'start finish end time clock median typical',
      get({train}) {
        const facts = timed(lately(train,60)).filter(f=>f.time>0), starts = facts.map(startOf), start = median(starts);
        if (facts.length<3) return none(train,'Needs 3 workouts');
        // Mornings and evenings in turn have a middle at which nobody trains.
        if (starts.filter(n=>Math.abs(n-start)<=120).length*3<facts.length*2) return {none:'No usual hours'};
        return {title:clock(five(start))+' to '+clock(five(median(facts.map((f,i)=>starts[i]+f.time)))),note:count(facts.length,'workout')};
      }},
    {id:'work-ontime', name:'Starts near your usual time, {days}', kind:'ring', asks:{days:[30,90,180,365]}, train:true, words:'on time steady regular clock hour punctual',
      get({train,of}) {
        const starts = timed(lately(train,of.days)).map(startOf).sort((a,b)=>a-b);
        if (starts.length<5) return none(train,'Needs 5 workouts');
        // The middle one is a real start, never a time between the mornings and the evenings.
        const usual = five(starts[(starts.length-1)>>1]), near = starts.filter(n=>Math.abs(n-usual)<=60).length, share = near/starts.length;
        return {share,value:percent(share*100),note:near+' of '+starts.length,name:'Starts within 1 hour of '+clock(usual)+', '+of.days+' days'};
      }},
    {id:'work-drift', name:'Average start time, 12 weeks', kind:'line', train:true, words:'earlier later clock hour drift trend',
      get({train,size}) {
        const weeks = train.weeks(12), by = new Map(weeks.map(start=>[start,[]]));
        for (const f of timed(train.between(weeks[0],train.today))) by.get(shift(f.date,-place(train,f.date))).push(startOf(f));
        const values = weeks.map(start=>mean(by.get(start))), last = values.findLastIndex(n=>n!=null);
        if (values.filter(n=>n!=null).length<4) return none(train,'Needs 4 weeks with workouts');
        // Counted from midnight, higher is later.
        const when = last===11?'this week, up is later':size[0]>2?dayName(weeks[last])+' week, up is later':'week of '+dayName(weeks[last]);
        return {value:clock(values[last]),when,points:values.map(n=>({value:n==null?null:n+FOUR}))};
      }},
    {id:'work-startlen', name:'Start time and workout length, {days}', kind:'scatter', asks:{days:[90,30,180]}, train:true, words:'late early shorter longer duration minutes clock',
      get({train,of}) {
        const points = timed(lately(train,of.days)).filter(f=>f.time>0).map((f,i,all)=>({x:startOf(f),y:f.time,now:i===all.length-1})), shown = points.slice(-200);
        if (points.length<5) return none(train,'Needs 5 workouts');
        const ends = key=>{ const all = shown.map(p=>p[key]); return [Math.min(...all),Math.max(...all)]; }, [from,to] = ends('x').map(clock), [least,most] = ends('y').map(Math.round);
        return {points:shown,x:'Start '+(from===to?from:from+' to '+to),y:'Length '+(least===most?least:least+' to '+most)+' min',when:(points.length>200?'last ':'')+shown.length+' workouts'};
      }},
    {id:'work-recordtime', name:'Workouts with a record by time of day', kind:'lanes', train:true, words:'new pr best 1rm max strongest morning afternoon evening night',
      get({train}) {
        const from = shift(train.today,-179), facts = timed(lately(train,180)), parts = [0,0,0,0].map(()=>({all:0,best:0}));
        if (facts.length<5) return none(train,'Needs 5 workouts');
        const records = withRecord(train,from);
        for (const f of facts) { const n = startOf(f), part = parts[n<480?0:n<780?1:n<1020?2:3]; part.all++; if (records.has(f.w)) part.best++; }
        return {full:1,rows:['Morning','Afternoon','Evening','Night'].map((name,i)=>{ const {all,best} = parts[i]; return {name,value:all?best/all:null,text:all?best+' of '+all:'—'}; }),note:'180 days'};
      }},
    {id:'work-extremes', name:'Earliest start and latest finish', kind:'table', train:true, words:'clock hour late night early morning record all time end',
      get({train}) {
        const facts = timed(train.facts());
        if (!facts.length) return null;
        let first = null, last = null;
        for (const f of facts) {
          const start = startOf(f), end = minute(f.w.at+f.w.dur*1000);
          if (!first || start<=first.n) first = {n:start,f};
          if (f.time>0 && (!last || end>=last.n)) last = {n:end,f};
        }
        const row = (name,one)=>one?[name,clock(one.n),date(one.f.date,train.today)]:[name,null,null];
        return {head:['All time','Time','Date'],rows:[row('Earliest start',first),row('Latest finish',last)]};
      }}
  ]],
  ['Week by week',[
    {id:'work-bynow', name:'Workouts this week against usual', kind:'swing', train:true, words:'pace ahead behind so far average weekday',
      get({train}) {
        const weeks = finished(train,8), seven = sevenOf(train), today = daysBetween(train.week,train.today);
        if (weeks.length<4) return none(train,'Not enough weeks yet');
        const soFar = (start,i)=>train.total('workouts',start,shift(start,i));
        if (!weeks.some(start=>soFar(start,6)) && !soFar(train.week,today)) return {none:'No workouts in '+weeks.length+' weeks'};
        const points = seven.map((day,i)=>({value:i>today?null:exact(soFar(train.week,i)-mean(weeks.map(start=>soFar(start,i)))),now:i===today,label:letter(day)}));
        const n = points[today].value;
        return {...(n?{value:+Math.abs(n).toFixed(1),unit:n>0?'ahead':'behind'}:{value:'As usual'}),when:'by the end of '+weekday(train.today),points};
      }},
    {id:'work-combos', name:'Most common training weeks', kind:'list', train:true, words:'weekdays days pattern split schedule monday friday',
      get({train,size}) {
        const by = new Map(), seven = sevenOf(train), wide = size[0]>2;
        let all = 0;
        for (const start of finished(train,26)) {
          const days = trainedOn(train,start,shift(start,6)).map(day=>place(train,day)), key = days.join();
          if (!days.length) continue;
          all++;
          by.set(key,{days,n:(by.get(key)?.n || 0)+1,last:start});
        }
        if (all<3) return none(train,'Needs 3 weeks with workouts');
        const rows = [...by.values()].filter(one=>one.n>1).sort((a,b)=>b.n-a.n || (a.last<b.last?1:-1));
        return rows.length?{rows:rows.map(({days,n})=>[together(days,seven,wide),wide?count(n,'week'):n]),when:(wide?'of '+all+' weeks':'weeks out of '+all)}:{none:'No two weeks had the same days'};
      }}
  ]],
  ['Breaks and days off',[
    {id:'work-gaps', name:'Rest days between workouts, {days}', kind:'rows', asks:{days:[90,30,180,365]}, train:true, words:'recovery gap off how many',
      get({train,of}) {
        const days = trainedOn(train,shift(train.today,1-of.days),train.today), gaps = Array(5).fill(0);
        if (days.length<2) return none(train,'Needs 2 training days');
        for (let i=1;i<days.length;i++) gaps[Math.min(4,daysBetween(days[i-1],days[i])-1)]++;
        return {rows:['No rest day','1 rest day','2 rest days','3 rest days','4 or more'].map((name,i)=>({name,value:gaps[i],text:count(gaps[i],'time')})),note:count(days.length,'training day')};
      }},
    {id:'work-rhythm', name:'Next workout by your rhythm', kind:'text', train:true, words:'when due usual gap days rest expected',
      get({train,size}) {
        const days = [], wide = size[0]>2;
        for (let i=train.log.length-1;i>=0 && days.length<10;i--) if (train.log[i].date!==days[0]) days.unshift(train.log[i].date);
        if (days.length<4) return none(train,'Needs 4 training days');
        const gap = median(days.slice(1).map((day,i)=>daysBetween(days[i],day))), day = shift(days.at(-1),Math.round(gap)), left = daysBetween(train.today,day);
        const title = left<0?count(-left,'day')+(wide?' later than usual':' late'):left===0?'Today':left===1?'Tomorrow':(left<7?(wide?long(day):weekday(day)):date(day,wide?train.today:day))+', in '+left+' days';
        return {title,note:count(gap,'day')+' apart'};
      }},
    {id:'work-breaks', name:'Training breaks of a week or more', kind:'list', train:true, words:'longest pause gap off holiday sick without',
      get({train,size}) {
        if (!train.first) return null;
        const wide = size[0]>2, from = shift(train.today,-364), days = trainedOn(train,train.first,train.today), breaks = [];
        days.forEach((day,i)=>{
          const next = days[i+1] || train.today, n = daysBetween(day,next)-1;
          if (n>=7 && shift(next,-1)>=from) breaks.push({n,day,from:shift(day,1),to:days[i+1]?shift(next,-1):null});
        });
        const rows = breaks.sort((a,b)=>b.n-a.n || (a.day<b.day?1:-1));
        return rows.length?{rows:rows.map(({n,from,to})=>[span(from,to,train.today,wide),wide?n+' days':n]),when:wide?'12 months':'days, 12 months'}:{none:train.first>from?'No break of a week yet':'No break of a week in 12 months'};
      }}
  ]]
]];
