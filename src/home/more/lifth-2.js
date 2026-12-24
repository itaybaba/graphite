// One exercise among the others: what rest, order and frequency do to it, what it is done with, its plan days and its notes.
import {MUS, add, count, date, dayName, daysBetween, groupBy, mean, median, oneRep, oneRepMax, percent, shift, show, typed, weekday} from '../tools.js';
import {fill} from '../options.js';

const never = {none:'Not done yet'}, few = {none:'Not enough sessions yet'}, cardioOnly = {none:'Not for cardio'};
const top = (list,of)=>list.reduce((best,one)=>Math.max(best,of(one)||0),0);
const tenth = n=>n==null?null:typed(+n.toFixed(1));
const from = (train,days)=>shift(train.today,1-days);
const lately = (list,day)=>list.filter(s=>s.date>=day);
const times = n=>n===1?'done once':'last '+n+' times';
// The exercises of a workout in their order. One with only warm-ups was not done.
const order = w=>w.ex.filter(one=>one.sets.some(set=>set.t!=='W')).map(one=>one.x);
const place = (w,id)=>[...new Set(order(w))].indexOf(id);
// The most often first, and of two the one done last.
const ranked = by=>[...by].sort((a,b)=>b[1].n-a[1].n || b[1].at-a[1].at);
const tally = (by,key,at)=>{ const one = by.get(key) || {n:0}; by.set(key,{n:one.n+1,at}); };

// What a session of this exercise is judged by: the estimated 1RM of its best set, without weights the most reps, for holds the longest one.
const small = set=>set.r>=1 && set.r<=12;
const judges = {
  max:{label:'1RM', of:(s,low)=>top(s.sets,set=>!low || small(set)?oneRepMax(set):0), write:n=>oneRep(n)+' kg'},
  reps:{label:'Reps', of:s=>top(s.sets,set=>set.w?0:set.r), write:n=>tenth(n)+(n===1?' rep':' reps')},
  hold:{label:'Hold', of:s=>top(s.sets,set=>set.r?0:set.s), write:n=>tenth(n)+' s'}
};
// low: only weighted sets of 1 to 12 reps. The way of judging is the one that fits most sessions since that day.
function judged(train,id,since='',low=false) {
  const all = train.sessions(id), some = lately(all,since), e = train.ex(id);
  if (!train.first) return {stop:null};
  if (!all.length) return {stop:never};
  if (e.rt==='c') return {stop:cardioOnly};
  if (/assist/i.test(e.name)) return {stop:{none:'Not for assisted weights'}};
  const fits = key=>some.filter(s=>judges[key].of(s)>0).length, key = Object.keys(judges).reduce((a,b)=>fits(b)>fits(a)?b:a);
  return {judge:judges[key], list:all.map(s=>({...s,score:judges[key].of(s,low)})).filter(s=>s.score>0)};
}
const average = judge=>judge===judges.max?'Avg. 1RM':'Avg. best';
const averages = (groups,judge)=>groups.map(([name,list])=>{ const value = mean(list); return {name,value,text:judge.write(value)}; });

const setText = set=>{
  const load = set.w>0?typed(set.w)+' kg':'', reps = set.r>0?typed(set.r):'', hold = set.s>0?typed(set.s)+' s':'';
  const ran = [set.km>0 && typed(set.km)+' km',set.m>0 && typed(set.m)+' min'].filter(Boolean).join(', ');
  return ran || (load?[load,reps || hold].filter(Boolean).join(' × '):[reps && reps+(set.r===1?' rep':' reps'),hold].filter(Boolean).join(', ')) || null;
};
const better = (a,b)=>{ for (const key of ['w','r','s','km','m']) if ((a[key]||0)!==(b[key]||0)) return (a[key]||0)>(b[key]||0); return false; };
const topSet = sets=>sets.reduce((best,set)=>!best || better(set,best)?set:best,null);

// ---------- plans ----------
const SUNDAY = '2026-12-20';
const dayTitle = (plan,d)=>d.name.trim() || 'Day '+(plan.days.indexOf(d)+1);
// Wed Push. A day that is named after its weekday does not say it twice.
const onDay = (plan,d)=>{
  const title = dayTitle(plan,d), on = d.day==null?'':weekday(shift(SUNDAY,d.day));
  return title.toLowerCase().startsWith(on.toLowerCase())?title:on+' '+title;
};
const between = (sets,key)=>{
  if (!sets.every(set=>set[key]>0)) return '';
  const all = sets.map(set=>set[key]), low = Math.min(...all), high = Math.max(...all);
  return low===high?typed(low):typed(low)+'–'+typed(high);
};
function target(sets,room) {
  const work = sets.filter(set=>set.t!=='W'), n = work.length;
  if (!n) return 'Warm-up only';
  const [r,s,km,m,w] = ['r','s','km','m','w'].map(key=>between(work,key)), ran = n===1 && km && m?m+' min, '+km+' km':'';
  const of = r || (s?s+' s':ran && ran.length<17?ran:km?km+' km':m?m+' min':'');
  const text = !of?count(n,'set'):!r && !s && n===1?of:n+'×'+of, whole = text+(w?', '+w+' kg':'');
  return whole.length>room?text:whole;
}
// A set tied to the next exercise is a superset, as in the Workout tab.
const partners = (list,i)=>{
  let a = i, b = i;
  while (a>0 && list[a-1].ss) a--;
  while (b<list.length-1 && list[b].ss) b++;
  return list.slice(a,b+1).filter((_,k)=>a+k!==i).map(one=>one.x);
};

// ---------- notes ----------
const notesOf = (train,id)=>(train.S.notes[id]||[]).filter(note=>note.d<=train.today && note.t.trim())
  .map(note=>({day:note.d,at:note.at||0,text:note.t.replace(/\s+/g,' ').trim()})).sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.at-a.at);
const filler = new Set(('the and with for was were but not are this that then than from have has had did does done very just too also you your they them its it\'s i\'m my me our '
  +'all any can will would could should about into onto over out off one two three more most much some when what where how why who which while been being got get use used using '
  +'next last today set sets rep reps don\'t didn\'t can\'t won\'t still again only there here because after before until make keep day days week weeks time times').split(' '));
const wordsIn = text=>new Set(text.toLowerCase().replaceAll('’','\'').split(/[^\p{L}\p{M}\p{N}']+/u).map(word=>word.replace(/^'+|'+$/g,'')));

const lift = {lift:0};
export default ['Exercises',[
  ['Rest and results',[
    {id:'lifth-tired', name:'{Exercise} by days of muscle rest', kind:'lanes', asks:lift, train:true, words:'tired sore fresh rested recovery max',
      get({train,of}) {
        const start = from(train,180), {stop,judge,list} = judged(train,of.lift,start), {p} = train.ex(of.lift);
        if (!judge) return stop;
        if (!p.length) return {none:'No muscles set'};
        const rest = new Map(), soon = [], later = [];
        let last = '';
        for (const fact of train.facts()) {
          if (last) rest.set(fact.w,daysBetween(last,fact.date));
          if (fact.done.some(one=>one.trains && one.e.p.some(muscle=>p.includes(muscle)))) last = fact.date;
        }
        for (const s of lately(list,start)) if (rest.has(s.w)) (rest.get(s.w)<3?soon:later).push(s.score);
        return soon.length>2 && later.length>2?{note:average(judge)+', 180 days', rows:averages([['Under 3 days',soon],['3 days or more',later]],judge)}:{none:'Not enough to compare'};
      }},
    {id:'lifth-broke', name:'{Exercise} plateaus and breakthroughs', kind:'table', asks:lift, train:true, words:'stuck ended broke record stall',
      get({train,of}) {
        const {stop,judge,list} = judged(train,of.lift,'',true);
        if (!judge) return stop;
        const all = train.sessions(of.lift), before = new Map(all.map((s,i)=>[s.w,i?daysBetween(all[i-1].date,s.date):null])), hold = judge===judges.hold;
        const facts = some=>[some.map(s=>s.sets.length),some.flatMap(s=>{ const known = s.sets.map(set=>hold?set.s:set.r).filter(n=>n>0); return known.length?[mean(known)]:[]; }),
          some.map(s=>before.get(s.w)).filter(n=>n!=null),some.map(s=>place(s.w,of.lift)+1)].map(mean);
        const ended = [];
        let best = 0, stuck = [];
        for (const s of list) {
          if (s.score<=best+.01) { stuck.push(s); continue; }
          if (stuck.length>4) ended.push([facts(stuck),facts([s])]);
          best = s.score; stuck = [];
        }
        if (!ended.length) return {none:'No plateau broken yet'};
        const cell = (side,row)=>tenth(mean(ended.map(one=>one[side][row]).filter(n=>n!=null)));
        return {when:count(ended.length,'plateau')+' of 5+ sessions', head:['Average','Stuck','Breakthrough'],
          rows:['Work sets',hold?'Hold time, s':'Reps a set','Gap in days','Place in order'].map((name,row)=>[name,cell(0,row),cell(1,row)])};
      }},
    {id:'lifth-rebound', name:'After a bad {exercise} day', kind:'stack', asks:lift, train:true, words:'rebound recover worse drop comeback next session',
      get({train,of,size}) {
        const start = from(train,365), {stop,judge,list} = judged(train,of.lift,start,true);
        if (!judge) return stop;
        let back = 0, partly = 0, worse = 0;
        list.forEach((bad,i)=>{
          const was = list[i-1], next = list[i+1];
          if (!was || !next || bad.date<start || bad.score>=was.score*.98-1e-9) return;
          if (next.score>=was.score-1e-9) back++; else if (next.score>bad.score+1e-9) partly++; else worse++;
        });
        const n = back+partly+worse;
        if (n<3) return list.length<4?few:{none:'Fewer than 3 bad days in a year'};
        if (size[1]===1) return {name:fill('After '+n+' bad {exercise} days, 1 year',of,train), parts:[{key:'Fully back',value:back},{key:'Partly back',value:partly},{key:'Not better',value:worse}]};
        return {note:'drops >2%, 1 year', parts:[{key:back+' fully back',value:back},{key:partly+' partly back',value:partly},{key:worse+' not better',value:worse}]};
      }}
  ]],
  ['Session by session',[
    {id:'lifth-place', name:'{Exercise} place in the workout', kind:'rows', asks:lift, train:true, words:'order first second third position',
      get({train,of}) {
        const last = train.sessions(of.lift).slice(-30);
        if (!last.length) return train.first?never:null;
        const names = ['1st','2nd','3rd','4th','5th','6th','7th or later'], n = names.map(()=>0);
        for (const s of last) n[Math.min(6,place(s.w,of.lift))]++;
        const most = names.filter((_,i)=>n[i]===Math.max(...n));
        // As many places as the longest of these workouts had.
        const long = Math.min(7,top(last,s=>new Set(order(s.w)).size));
        return {note:last.length===1?'done once':most.length>1?times(last.length):'Most often '+most[0].replace(' or later','+')+', last '+last.length, rows:n.slice(0,long).map((value,i)=>({name:names[i],value,text:count(value,'time')}))};
      }},
    {id:'lifth-with', name:'Done together with {exercise}', kind:'list', asks:lift, train:true, words:'same workout together other exercises pairs',
      get({train,of}) {
        const own = train.sessions(of.lift), last = lately(own,from(train,180)), by = new Map();
        if (!own.length) return train.first?never:null;
        if (!last.length) return {none:'Not done in 180 days'};
        last.forEach((s,i)=>{ for (const x of new Set(order(s.w))) if (x!==of.lift) tally(by,x,i); });
        return by.size?{when:'180 days', rows:ranked(by).slice(0,60).map(([x,{n}])=>[train.ex(x).name,n+' of '+last.length])}:{none:'Always done alone'};
      }},
    {id:'lifth-nextto', name:'Before and after {exercise}', kind:'list', asks:lift, train:true, words:'order previous next exercise usually',
      get({train,of,size}) {
        const last = train.sessions(of.lift).slice(-30), before = new Map(), after = new Map();
        if (!last.length) return train.first?never:null;
        last.forEach((s,i)=>{ const all = order(s.w); tally(before,all[all.indexOf(of.lift)-1],i); tally(after,all[all.lastIndexOf(of.lift)+1],i); });
        const rows = (by,word,end)=>ranked(by).slice(0,size[1]>2?4:2).map(([x,{n}])=>[word+': '+(x!==undefined?train.ex(x).name:size[0]>2?end:'nothing'),n+'×']);
        return {when:times(last.length), rows:[...rows(before,'Before','start of workout'),...rows(after,'After','end of workout')]};
      }},
    {id:'lifth-share', name:'{Exercise} share of sets, last 10 times', kind:'ring', asks:lift, train:true, words:'part of the workout percent',
      get({train,of}) {
        const last = train.sessions(of.lift).slice(-10);
        if (!last.length) return train.first?never:null;
        const own = add(last,s=>s.sets.length), all = add(last,s=>add(s.w.ex,one=>one.sets.filter(set=>set.t!=='W').length));
        return {share:own/all, value:percent(own/all*100), note:own+' of '+count(all,'set'), ...(last.length<10?{name:fill('{Exercise} share of sets, '+times(last.length),of,train)}:{})};
      }}
  ]],
  ['Sets and reps',[
    {id:'lifth-sameset', name:'Most repeated {exercise} sets, {days}', kind:'list', asks:{lift:0,days:[90,30,180,365]}, train:true, words:'same weight reps common favorite',
      get({train,of}) {
        const own = train.sessions(of.lift), last = lately(own,from(train,of.days)), by = new Map();
        if (!own.length) return train.first?never:null;
        if (!last.length) return {none:'Not done in this time'};
        last.forEach((s,i)=>{ for (const set of s.sets) { const text = setText(set); if (text) tally(by,text,i); } });
        const rows = ranked(by).filter(([,{n}])=>n>1).map(([text,{n}])=>[text,n+' sets']);
        return rows.length?{rows:rows.slice(0,60), total:rows.length}:{none:'No set repeated'};
      }},
    {id:'lifth-trains', name:'What {exercise} trains', kind:'body', asks:lift, train:true, words:'muscles worked main helper body',
      get({train,of,size}) {
        const {p,s,pt} = train.ex(of.lift), names = list=>list.map(muscle=>MUS[muscle]).join(', ');
        if (!p.length && !s.length) return {none:'No muscles set'};
        const both = (main,help)=>[main,help].filter(Boolean).join(' + '), help = s.length?count(s.length,'helper'):'';
        return {lit:Object.fromEntries([...s.map(muscle=>[muscle,1]),...p.map(muscle=>[muscle,3])]),
          note:[both(names(p),names(s).toLowerCase()),both(names(p),help),both(p.length?p.length+' main':'',help)].find((text,i)=>i>1 || (p.length && text.length<=(size[0]>2?26:22))),
          ...(pt==='Stretch / Mobility'?{name:fill('{Exercise} muscles',of,train)}:{})};
      }}
  ]],
  ['Plans and notes',[
    {id:'lifth-plans', name:'{Exercise} in your plans', kind:'list', asks:lift, train:true, words:'target sets reps superset day routine',
      get({train,of,size}) {
        const {plans,cur} = train.S, found = [];
        if (!plans.length) return {none:'No plans yet'};
        for (const plan of [...plans].sort((a,b)=>(b.id===cur)-(a.id===cur))) for (const d of plan.days) if (!d.rest) d.ex.forEach((one,i)=>{
          if (one.x!==of.lift) return;
          const beside = partners(d.ex,i).map(x=>train.ex(x).name);
          found.push([[onDay(plan,d)+(size[0]>2 && plan.name.trim()?', '+plan.name.trim():''),target(one.sets,size[0]>2?16:12)],...(beside.length?[['Superset with '+beside.join(', '),null]]:[])]);
        });
        if (!found.length) return {none:'Not in your plans'};
        // A superset takes a second row, so the rows that are not shown are counted here.
        const fits = size[1]>2?8:4, rows = found.flat(), hidden = found.filter((_,i)=>found.slice(0,i).flat().length>=fits).length;
        return {rows, total:Math.min(fits,rows.length)+hidden};
      }},
    {id:'lifth-byday', name:'{Exercise} by plan day', kind:'list', asks:lift, train:true, words:'heavy light days weight reps median top set',
      get({train,of,size}) {
        const own = train.sessions(of.lift), last = lately(own,from(train,90));
        if (!own.length) return train.first?never:null;
        if (!last.length) return {none:'Not done in 90 days'};
        const days = new Map(train.S.plans.flatMap(plan=>plan.days.map(d=>[d.id,{plan,d}])));
        const groups = [...groupBy(last,s=>s.w.day)].reverse().sort((a,b)=>b[1].at(-1).at-a[1].at(-1).at).map(([id,list])=>{
          const known = days.get(id);
          return {list, name:!id?'No plan':known?dayTitle(known.plan,known.d):list.at(-1).w.name.trim() || 'Removed day', long:known && onDay(known.plan,known.d)};
        });
        const wide = size[0]>2, sets = last.flatMap(s=>s.sets), any = key=>sets.some(set=>set[key]>0), most = key=>s=>top(s.sets,set=>set[key]), all = key=>s=>add(s.sets,set=>set[key]);
        const middle = (list,value,unit)=>{ const n = median(list.map(value).filter(n=>n>0)); return n==null?'':(n<1000?typed(+n.toFixed(2)):show(n))+unit; };
        const minutes = list=>middle(list,all('m'),' min'), far = list=>middle(list,all('km'),' km');
        const [what,value] = any('m') || any('km')?['',list=>(wide?[minutes(list),far(list)]:[minutes(list) || far(list)]).filter(Boolean).join(', ')]
          :any('w')?['top set',list=>[middle(list,most('w'),wide?' kg':''),middle(list,s=>top(s.sets,set=>set.w>0 && set.w===most('w')(s)?set.r:0),'')].filter(Boolean).join(' × ')]
          :any('r')?['top reps',list=>middle(list,most('r'),' reps')]:['hold',list=>middle(list,most('s'),' s')];
        return {when:!['w','r','s','m','km'].some(any)?'90 days':wide && what?'median '+what+', 90 days':what==='top set'?'90-day median, kg':'median, 90 days',
          rows:groups.map(g=>[(g.long && groups.some(other=>other!==g && other.name===g.name)?g.long:g.name)+(wide?', '+count(g.list.length,'time'):''),value(g.list) || null])};
      }},
    {id:'lifth-notes', name:'{Exercise} notes and lifts', kind:'list', asks:lift, train:true, words:'text comments top set date',
      get({train,of,size}) {
        const notes = notesOf(train,of.lift), on = groupBy(train.sessions(of.lift),s=>s.date);
        if (!notes.length) return {none:'No notes on this exercise'};
        const known = notes.slice(0,60).map(({day,text})=>({day:date(day,train.today),text,set:on.has(day)?setText(topSet(on.get(day).flatMap(s=>s.sets))):null}));
        if (size[0]>2) return {total:notes.length, rows:known.map(({day,text,set})=>[day+': '+text,set])};
        // The narrow tile has two rows for each note: its text, and its day with the lift.
        return {total:notes.length+Math.min(2,notes.length), rows:known.flatMap(({day,text,set})=>[[text,null],[set?day+': '+set:day,null]])};
      }},
    {id:'lifth-notewords', name:'Words in your {exercise} notes', kind:'rows', asks:lift, train:true, words:'text comments often repeated',
      get({train,of}) {
        const notes = notesOf(train,of.lift), by = new Map(), own = wordsIn(train.ex(of.lift).name+' '+fill('{Exercise}',of,train));
        if (!notes.length) return {none:'No notes on this exercise'};
        // Newest first, so the first note with a word is its latest.
        for (const {day,text} of notes) for (const word of wordsIn(text)) {
          if (word.length<3 || word.length>18 || /\p{N}/u.test(word) || filler.has(word) || own.has(word)) continue;
          if (by.has(word)) by.get(word).n++; else by.set(word,{n:1,day});
        }
        const often = [...by].filter(([,{n}])=>n>1).sort((a,b)=>b[1].n-a[1].n || (a[1].day<b[1].day?1:-1)).slice(0,7);
        const when = day=>day.slice(0,4)===train.today.slice(0,4)?dayName(day):dayName(day,{month:'short',year:'numeric'});
        return often.length?{note:notes.length+' notes, date of latest', rows:often.map(([word,{n,day}])=>({name:word,value:n,text:n+' notes, '+when(day)}))}:{none:'No word used twice yet'};
      }}
  ]]
]];
