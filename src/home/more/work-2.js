// How workouts follow each other: breaks and rest days, time and sets, and the workouts by their names.
import {add, ago, count, date, dayName, daysBetween, exact, groupBy, kilos, mean, median, percent, range, shift, show} from '../tools.js';

const lately = (train,days)=>train.between(shift(train.today,1-days),train.today);
// Before the first workout the widget says that there are none, after it what is missing.
const none = (train,text)=>train.first?{none:text}:null;
const some = (n,word)=>count(+n.toFixed(1),word);
const kg = n=>kilos(n)+' kg';
const change = (now,was)=>{ const p = exact((now/was-1)*100), size = Math.abs(p)<1?+Math.abs(p).toFixed(1):Math.round(Math.abs(p)); return (size && p<0?'−':size?'+':'')+show(size)+'%'; };
// The dates with a workout, oldest first.
const datesOf = facts=>[...new Set(facts.map(f=>f.date))];
const weighted = f=>f.done.flatMap(one=>one.sets.filter(s=>s.w>0 && s.r>0));
const everySet = f=>f.w.ex.flatMap(one=>one.sets);
// The minutes of cardio and whether there was any, warm-ups included.
const cardioSets = (f,train)=>f.w.ex.flatMap(({x,sets})=>{ const e = train.ex(x); return e.rt==='c'?sets:e.gone?sets.filter(s=>s.m || s.km || s.kc):[]; });
const noCardio = (f,train)=>!cardioSets(f,train).length;

// The same name in other capitals is the same workout. It is written as it was last time.
const clean = text=>text.trim().replace(/\s+/g,' ') || 'No name';
const keyOf = f=>clean(f.w.name).toLowerCase();
const spelled = train=>new Map(train.facts().map(f=>[keyOf(f),clean(f.w.name)]));
const byName = (train,facts,names=spelled(train))=>[...groupBy(facts,keyOf)].map(([key,list])=>({list,name:names.get(key)}));
const newest = (a,b)=>{ const [x,y] = [a.list.at(-1),b.list.at(-1)]; return x.date<y.date?1:x.date>y.date?-1:y.w.at-x.w.at; };
const most = (a,b)=>b.list.length-a.list.length || newest(a,b);
// The dots are wider than a letter, so a cut name has one letter less.
const clip = (text,n)=>text.length>n?text.slice(0,n-2).trimEnd()+'…':text;
const agoIn = days=>days>0?'In '+count(days,'day'):ago(-days);
// Two long names can begin alike. Then the end tells them apart.
const labels = (names,n)=>{
  const short = names.map(name=>clip(name,n)), seen = new Set();
  return names.map((name,i)=>{
    const end = name.split(' ').at(-1).slice(-5);
    let text = name.length<=n || short.indexOf(short[i])===short.lastIndexOf(short[i])?short[i]:name.slice(0,n-2-end.length).trimEnd()+'…'+end;
    for (let k=2;seen.has(text);k++) text = clip(name,n-1)+' '+k;
    seen.add(text);
    return text;
  });
};

const averages = (names,lists,size,note)=>({note,rows:names.map((name,i)=>{
  const value = lists[i].length?mean(lists[i]):null;
  return {name,value,text:value==null?'—':kg(value)+(size[0]===4?', '+lists[i].length+'×':'')};
})});

export default ['Training',[
  ['Breaks and days off',[
    {id:'work-comeback', name:'First workout after a break', kind:'facts', train:true, words:'comeback return back days off pause volume 7 days',
      get({train,size}) {
        const facts = train.facts(), at = facts.findLastIndex((f,i)=>i>0 && daysBetween(facts[i-1].date,f.date)>7);
        const before = facts.slice(0,Math.max(0,at)).filter(f=>f.volume>0).slice(-3);
        if (at<0 || before.length<3) return none(train,'No 7-day break to compare');
        const usual = mean(before.map(f=>f.volume)), back = facts.slice(at), until = back.findIndex(f=>f.volume>=usual)+1;
        const first = back[0].volume;
        return {name:'Back on '+date(back[0].date,train.today)+' after a break',note:'vs 3 before',cells:[[daysBetween(facts[at-1].date,back[0].date)-1,'days','Break'],
          [first>0?percent(first/usual*100):null,first>0?'of usual':undefined,'Lifted'],
          [until || null,until?until===1?'workout':'workouts':undefined,size[0]===4?'Until usual':'Usual in']]};
      }},
    {id:'work-afterhard', name:'Average rest days after a workout', kind:'lanes', train:true, words:'recovery big small hard light next',
      get({train}) {
        const dates = datesOf(train.facts()), next = new Map(dates.map((day,i)=>[day,dates[i+1]]));
        const list = lately(train,180).filter(f=>f.volume>0 && next.get(f.date)).sort((a,b)=>b.volume-a.volume);
        if (list.length<9) return none(train,'Too few lifting workouts, 180 days');
        const cut = k=>Math.round(list.length*k/3);
        return {note:'180 days',rows:['High volume','Medium volume','Low volume'].map((name,k)=>{
          const value = mean(list.slice(cut(k),cut(k+1)).map(f=>daysBetween(f.date,next.get(f.date))-1));
          return {name,value,text:some(value,'day')};
        })};
      }},
    {id:'work-inrow', name:'Training days in a row', kind:'facts', train:true, words:'streak consecutive longest record',
      get({train}) {
        const runs = [];
        for (const day of datesOf(train.facts())) { const last = runs.at(-1); if (last && daysBetween(last.end,day)===1) { last.end = day; last.n++; } else runs.push({end:day,n:1}); }
        if (!runs.length) return null;
        const newest = runs.at(-1), now = daysBetween(newest.end,train.today)<2?newest.n:0, best = runs.reduce((a,b)=>b.n>=a.n?b:a);
        const unit = n=>n===1?'day':'days';
        return {cells:[[now,unit(now),'Now'],[best.n,unit(best.n),'Longest'],[now && best===newest?'Now':dayName(best.end,{month:'short',year:'numeric'}),undefined,'When']]};
      }},
    {id:'work-twice', name:'Days with 2+ workouts, {days}', kind:'num', asks:{days:[90,30,180,365]}, train:true, words:'two a day twice double morning evening',
      get({train,of}) {
        if (!train.first) return null;
        const by = groupBy(lately(train,of.days),f=>f.date), days = [...by.keys()].filter(day=>by.get(day).length>1);
        return {value:days.length,note:days.length?'last: '+date(days.at(-1),train.today):undefined};
      }},
    {id:'work-place', name:'Volume through the training week', kind:'lanes', train:true, words:'first second third fourth workout average later lighter tired order',
      get({train,size}) {
        const lists = [[],[],[],[]];
        for (const start of train.weeks(12)) train.between(start,shift(start,6)).forEach((f,i)=>{ if (f.volume>0) lists[Math.min(3,i)].push(f.volume); });
        return lists.flat().length<5?none(train,'Too few lifting workouts, 12 weeks'):averages(['1st workout','2nd workout','3rd workout','4th and later'],lists,size,'average, 12 weeks');
      }}
  ]],
  ['Time and pace',[
    {id:'work-setpace', name:'Minutes per set without cardio, {days}', small:'Minutes per set', kind:'num', asks:{days:[30,7,90,365]}, train:true, words:'pace length duration time density rest speed',
      get({train,of}) {
        const facts = lately(train,of.days).filter(f=>f.time>0 && everySet(f).length && noCardio(f,train));
        return facts.length?{value:(add(facts,f=>f.time)/add(facts,f=>everySet(f).length)).toFixed(1),unit:'min',note:'with rest'}:null;
      }},
    {id:'work-perminute', name:'Weight lifted per minute', kind:'line', train:true, words:'volume pace density speed kg duration workouts',
      get({train}) {
        const points = train.facts().filter(f=>f.volume>0 && f.time>0 && noCardio(f,train)).slice(-15).map(f=>({value:f.volume/f.time}));
        return points.length<2?none(train,'Needs 2 lifting-only workouts'):{points,value:kilos(points.at(-1).value),unit:'kg/min',when:'last of '+points.length+', no cardio'};
      }},
    {id:'work-lensets', name:'Workout length and sets, {days}', kind:'scatter', asks:{days:[90,30,180,365]}, train:true, words:'minutes duration time more compare',
      get({train,of}) {
        const all = lately(train,of.days).filter(f=>f.time>0 && f.sets>0), points = all.slice(-200).map(f=>({x:f.time,y:f.sets}));
        if (points.length<5) return none(train,'Too few workouts in '+of.days+' days');
        points.at(-1).now = true;
        return {points,x:'Minutes',y:'Sets',when:'white: last workout',...(all.length>200 && {name:'Length and sets, last 200 workouts'})};
      }},
    {id:'work-resttime', name:'Where the workout time goes, {days}', kind:'stack', asks:{days:[30,7,90,365]}, train:true, words:'planned rest cardio holds minutes duration share split',
      get({train,of}) {
        const sums = [0,0,0,0];
        for (const f of lately(train,of.days)) {
          if (!f.time) continue;
          const parts = [add(everySet(f).slice(0,-1),s=>s.rest)/60,add(cardioSets(f,train),s=>s.m),add(everySet(f),s=>s.s)/60], known = add(parts), fit = known>f.time?f.time/known:1;
          parts.forEach((n,i)=>{ sums[i] += n*fit; });
          sums[3] += Math.max(0,f.time-known);
        }
        if (!add(sums)) return none(train,'No workouts in '+of.days+' days');
        const parts = ['Planned rest','Cardio','Holds','Other'].map((key,i)=>({key,value:sums[i]})).filter(p=>p.value>0);
        return parts.length<2?none(train,(sums[3]?'No rest planned':'All '+parts[0].key.toLowerCase())+' in '+of.days+' days'):{parts};
      }},
    {id:'work-thirds', name:'Volume by third of a workout, {days}', kind:'stack', asks:{days:[30,7,90,365]}, train:true, words:'early late start end first middle last tired share',
      get({train,of}) {
        const sums = [0,0,0];
        for (const f of lately(train,of.days)) {
          const sets = weighted(f);
          if (sets.length>5) sets.forEach((s,i)=>{ sums[Math.floor(i*3/sets.length)] += s.w*s.r; });
        }
        return add(sums)?{parts:['First third','Middle third','Last third'].map((key,i)=>({key,value:sums[i]}))}:none(train,'No workout with 6 weighted sets');
      }}
  ]],
  ['Workouts by name',[
    {id:'work-names', name:'Workouts by name, {days}', kind:'rows', asks:{days:[90,30,180,365]}, train:true, words:'how often count push pull legs most done',
      get({train,of}) {
        const facts = lately(train,of.days), all = byName(train,facts).sort(most);
        if (!all.length) return none(train,'No workouts in '+of.days+' days');
        const shown = all.length>7?all.slice(0,6):all, rest = facts.length-add(shown,n=>n.list.length), names = labels(all.map(n=>n.name),18);
        return {note:count(facts.length,'workout'),rows:[...shown.map((n,i)=>[names[i],n.list.length]),...(rest?[['All other names',rest]]:[])].map(([name,value])=>({name,value,text:show(value)}))};
      }},
    {id:'work-nametable', name:'Your workouts side by side', kind:'table', train:true, words:'compare names average length minutes sets volume push pull legs',
      get({train}) {
        const all = byName(train,lately(train,90)).sort(most), names = labels(all.map(n=>n.name),8);
        const middle = (list,key)=>mean(list.map(f=>f[key]).filter(n=>n>0));
        return all.length?{when:'averages, 90 days',head:['','Minutes','Sets','Volume kg'],rows:all.slice(0,5).map(({list},i)=>{
          const [time,sets,volume] = ['time','sets','volume'].map(key=>middle(list,key));
          return [names[i],time==null?null:time<.5?'<1':Math.round(time),sets,volume==null?null:kilos(volume)];
        })}:none(train,'No workouts in 90 days');
      }},
    {id:'work-due', name:'When each workout is due again', kind:'table', train:true, words:'overdue next usual gap days between last done repeat',
      get({train}) {
        const {today} = train, often = byName(train,train.facts()).map(({name,list})=>({name,days:datesOf(list)})).filter(n=>n.days.length>2);
        const rows = often.flatMap(({name,days})=>{
          const since = daysBetween(days.at(-1),today);
          if (since>59) return [];
          const gap = Math.round(median(days.slice(1).map((day,i)=>daysBetween(days[i],day))));
          return [{name,since,gap}];
        }).sort((a,b)=>(b.since-b.gap)-(a.since-a.gap));
        const names = labels(rows.map(r=>r.name),10);
        return rows.length?{head:['','Usual gap','Due'],rows:rows.slice(0,8).map(({since,gap},i)=>[names[i],count(gap,'day'),agoIn(gap-since)])}:none(train,often.length?'None done in the last 60 days':'Needs a workout done 3 times');
      }},
    {id:'work-follows', name:'What usually comes next', kind:'list', train:true, words:'workout after following order pattern routine',
      get({train}) {
        const facts = train.facts();
        if (!facts.length) return null;
        const last = keyOf(facts.at(-1)), after = facts.slice(1).filter((f,i)=>keyOf(facts[i])===last);
        if (!after.length) return none(train,'First time for this workout');
        const rows = byName(train,after).sort(most);
        return {name:'Workout after '+clip(clean(facts.at(-1).w.name),24),rows:rows.map(({name,list})=>[name,list.length+' of '+after.length])};
      }},
    {id:'work-nameday', name:'Most common workout by weekday', kind:'rows', train:true, words:'which day monday tuesday names routine schedule',
      get({train}) {
        const facts = lately(train,84), by = groupBy(facts,f=>dayName(f.date,{weekday:'short'})), spell = spelled(train);
        if (!by.size) return none(train,'No workouts in 12 weeks');
        const tops = new Map([...by].map(([day,list])=>[day,byName(train,list,spell).sort(most)[0]]));
        const names = [...new Set(facts.map(f=>spell.get(keyOf(f))))], short = labels(names,13);
        return {note:'12 weeks',full:1,rows:range(shift(train.week,6),7).map(date=>{
          const day = dayName(date,{weekday:'short'}), top = tops.get(day);
          if (!top) return {name:day,value:null,text:'—'};
          const n = top.list.length, all = by.get(day).length;
          return {name:day+': '+short[names.indexOf(top.name)],value:n/all,text:n+' of '+all};
        })};
      }},
    {id:'work-namegrow', name:'Volume up or down by workout', kind:'list', train:true, words:'going growing falling trend change progress names push pull legs',
      get({train}) {
        const rows = byName(train,train.facts().filter(f=>f.volume>0)).filter(n=>n.list.length>5).sort(newest)
          .map(({name,list})=>[name,change(mean(list.slice(-3).map(f=>f.volume)),mean(list.slice(-6,-3).map(f=>f.volume)))]);
        return rows.length?{rows,when:'last 3 vs 3 before'}:none(train,'Needs 6 of one lifting workout');
      }}
  ]]
]];
