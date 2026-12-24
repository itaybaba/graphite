// Which exercise to take next, how near the lifts are to more, and where the plan was not finished.
import {add, count, date, dayName, daysBetween, groupBy, oneRepMax, shift, typed} from '../tools.js';
import {dateKey} from '../../log.js';
import {options} from '../options.js';

const spans = {days:[30,90,180,365]};
const working = set=>set.t!=='W';
const lifted = set=>set.w>0 && set.r>0;
const strength = e=>!e.gone && e.rt!=='c' && e.pt!=='Stretch / Mobility';
// On an assisted machine more weight makes it easier, so its weights are no records and no next step.
const loaded = ({e})=>!e.gone && !/assist/i.test(e.name);
// Of a lift with the body only the added weight is known, so a percent of it would say too much.
const bodied = ({e})=>e.eq==='Body weight';
// The app saves every own exercise as isolation without asking, so how those move is not known.
const unsure = train=>{ const own = new Set(train.S.custom.map(e=>e.id)); return e=>e.pt==='Isolation' && own.has(e.id); };
const nameOf = (train,id)=>options.lift.word(id,train);
const none = (train,text)=>train.first?{none:text}:null;
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
const heaviest = sets=>sets.reduce((best,set)=>!best || (set.w||0)>(best.w||0) || ((set.w||0)===(best.w||0) && (set.r||0)>(best.r||0))?set:best,null);
// The estimated max is only worked out from sets of 1 to 12 reps. With more it says little.
const maxOf = set=>lifted(set) && set.r<=12?oneRepMax(set):0;
const topMax = sets=>sets.reduce((best,set)=>Math.max(best,maxOf(set)),0);
// 0.01 kg more is no record, the same as in the Workout tab.
const beats = (max,best)=>max>best+.01;
const setText = (set,wide)=>set.w>0?typed(set.w)+(wide?' kg':'')+(set.r>0?' × '+typed(set.r):''):set.r>0?count(set.r,'rep'):set.s>0?typed(set.s)+' sec':null;
// Rows of [name, more about it, value]. A long name gives way to the rest of its line. In a narrow tile each takes two lines, so there is room for two of them.
function lines(size,list,when,join=', ') {
  if (size[0]>2) return {when,total:list.length,rows:list.slice(0,60).map(([name,more,value])=>[name?cut(name,Math.max(12,39-(join+more+value).length))+join+more:more,value])};
  const rows = [];
  let n = 0;
  for (const [name,more,value] of list) { if (rows.length+(name?2:1)>4) break; if (name) rows.push([name,null]); rows.push([more,value]); n++; }
  return {when,rows,total:list.length-n+rows.length};
}
// The next weight ticked for this equipment in the Workout tab, null when there is none. With none ticked, the steps of the app, also above the end of its list.
function heavier(train,eq,w) {
  const ticked = train.S.weights[eq]?.on;
  if (ticked?.length) return ticked.reduce((next,v)=>v>w+.001 && (next===null || v<next)?v:next,null);
  const step = eq==='Dumbbell'?w<10?1:2:eq==='Kettlebell'?4:2.5;
  return Math.max({Barbell:20,'EZ bar':10,Kettlebell:4}[eq] || step,(Math.floor((w+.001)/step)+1)*step);
}
// This month and the n before it, as 2026-12, the latest first.
const monthsBack = (today,n)=>Array.from({length:n+1},(_,i)=>{ const at = +today.slice(0,4)*12+ +today.slice(5,7)-1-i; return Math.floor(at/12)+'-'+String(at%12+1).padStart(2,'0'); });
// Exercise → its sets. One that stands there twice is one exercise.
const setsBy = list=>{ const by = new Map(); for (const {x,sets} of list) by.set(x,(by.get(x) || 0)+sets.filter(working).length); return by; };
const rise = n=>n<.05?'<0.1%':'+'+typed(+n.toFixed(1))+'%';

export default ['Exercises',[
  ['What you train',[
    {id:'move-standin', name:'If {exercise} is taken', kind:'list', asks:{lift:0}, train:true, words:'alternative substitute swap instead replacement machine busy same muscle',
      get({train,of,size}) {
        const mine = train.ex(of.lift), vague = unsure(train), wide = size[0]>2;
        if (!train.first) return null;
        if (mine.gone) return {none:'This exercise was deleted'};
        if (!strength(mine)) return {none:'Not for cardio or stretches'};
        if (vague(mine)) return {none:'Not for your own exercises'};
        const list = train.done().filter(({id,e})=>id!==of.lift && strength(e) && !vague(e) && e.pt===mine.pt && e.p.some(m=>mine.p.includes(m)) && (e.pt==='Isolation' || e.eq!==mine.eq))
          .map(({id,sessions})=>({id,last:sessions.at(-1)})).sort((a,b)=>a.last.date<b.last.date?1:a.last.date>b.last.date?-1:b.last.at-a.last.at);
        return list.length?{when:wide?'heaviest set last time':'last, kg × reps', rows:list.map(({id,last})=>[nameOf(train,id),setText(heaviest(last.sets),wide)])}:{none:'No stand-in done yet'};
      }},
    {id:'move-rested', name:'Exercises for rested muscles', kind:'list', train:true, words:'recovered fresh ready today what to train regular days since',
      get({train}) {
        const {today,S} = train, from = shift(today,-89), near = shift(today,-2), used = new Set();
        const use = e=>{ if (strength(e)) for (const m of [...e.p,...e.s]) used.add(m); };
        for (const {done} of train.between(near,today)) for (const {e} of done) use(e);
        // The finished sets of a workout that is going on have used their muscles too.
        if (S.run && dateKey(new Date(S.run.start))>=near) for (const {x,sets} of S.run.ex) if (sets.some(set=>set.done && working(set))) use(train.ex(x));
        const regular = train.done().filter(({e,sessions})=>strength(e) && e.p.length+e.s.length>0 && sessions.filter(s=>s.date>=from).length>2);
        if (!regular.length) return none(train,'No regular exercises yet');
        const rows = regular.filter(({e})=>![...e.p,...e.s].some(m=>used.has(m))).map(({id,sessions})=>[nameOf(train,id),daysBetween(sessions.at(-1).date,today)]).sort((a,b)=>b[1]-a[1]);
        return rows.length?{when:'since last done', rows:rows.map(([name,n])=>[name,count(n,'day')])}:{none:'None fully rested'};
      }},
    {id:'move-overlap', name:'Exercises that do the same job, {days}', kind:'list', asks:spans, train:true, words:'duplicate overlap redundant similar same muscles movement pattern',
      get({train,of,size}) {
        const sets = new Map(), vague = unsure(train), facts = train.between(shift(train.today,1-of.days),train.today);
        if (!facts.length) return none(train,'No workouts in '+of.days+' days');
        for (const {done} of facts) for (const {x,e,n} of done) if (strength(e) && !vague(e) && e.p.length) sets.set(x,(sets.get(x) || 0)+n);
        const groups = [...groupBy([...sets].sort((a,b)=>b[1]-a[1]),([x])=>{ const e = train.ex(x); return e.pt+'|'+[...e.p].sort(); }).values()].filter(group=>group.length>1)
          .map(group=>({names:group.map(([x])=>nameOf(train,x)),n:add(group,([,n])=>n)})).sort((a,b)=>b.n-a.n);
        if (!groups.length) return {none:'No overlap in this time'};
        // Two of them by name, each with the room the other one leaves, and how many more there are.
        const wide = size[0]>2;
        return lines(size,groups.map(({names:[a,b,...others],n})=>{
          const more = others.length?' +'+others.length:'', room = (wide?30:13)-more.length, half = room>>1;
          return [wide?cut(a,Math.max(half,room-b.length)):a,'+ '+cut(b,wide?Math.max(half,room-a.length):room)+more,n];
        }),'sets together',' ');
      }}
  ]],
  ['Weights to use',[
    {id:'move-nextstep', name:'Size of the next weight step', kind:'list', train:true, words:'increase jump percent kg heavier plates dumbbells progress',
      get({train,size}) {
        const from = shift(train.today,-29), found = [], kg = size[0]>2?' kg':'';
        for (const one of train.done()) {
          const last = loaded(one) && one.sessions.findLast(s=>s.date>=from && s.sets.some(lifted));
          if (!last) continue;
          const {w} = heaviest(last.sets.filter(lifted)), next = heavier(train,one.e.eq,w);
          const body = bodied(one), jump = next===null?-2:body?-1:(next/w-1)*100;
          found.push({jump, row:[nameOf(train,one.id),next===null?typed(w)+kg:typed(w)+' → '+typed(next)+kg,next===null?'None heavier':body?'+'+typed(+(next-w).toFixed(2))+' kg':rise(jump)]});
        }
        return found.length?lines(size,found.sort((a,b)=>b.jump-a.jump).map(one=>one.row),kg?undefined:'kg'):none(train,'No weighted sets in 30 days');
      }},
    {id:'move-monthlift', name:'Most improved lift of each month', kind:'list', train:true, words:'progress best 1rm max gain percent year strongest rise',
      get({train,size}) {
        const all = monthsBack(train.today,12), place = new Map(all.map((month,i)=>[month,i])), top = all.map(()=>null);
        let compared = false;
        for (const one of train.done()) {
          if (!loaded(one) || bodied(one)) continue;
          const best = all.map(()=>0);
          for (const {date,sets} of one.sessions) { const i = place.get(date.slice(0,7)); if (i!==undefined) best[i] = Math.max(best[i],topMax(sets)); }
          for (let i=0;i<12;i++) if (best[i] && best[i+1]) {
            compared = true;
            if (beats(best[i],best[i+1]) && !(top[i]?.up>=best[i]/best[i+1]-1)) top[i] = {id:one.id,up:best[i]/best[i+1]-1};
          }
        }
        if (!compared) return none(train,'Needs a lift 2 months in a row');
        if (!top.some(Boolean)) return {none:'No lift rose in 12 months'};
        const wide = size[0]>2, rows = all.slice(0,12).map((month,i)=>{
          const label = dayName(month+'-01',{month:'short'}), name = top[i] && nameOf(train,top[i].id);
          return !name?[null,label,'—']:wide?[label,name,rise(top[i].up*100)]:[name,label,rise(top[i].up*100)];
        });
        return lines(size,rows,wide?'max vs month before':'vs month before');
      }},
    {id:'move-onerep', name:'Records missed by one rep, {days}', kind:'list', asks:spans, train:true, words:'almost close pr max nearly one more rep',
      get({train,of,size}) {
        const from = shift(train.today,1-of.days), found = [];
        let any = false;
        for (const one of train.done()) {
          if (!loaded(one)) continue;
          const beaten = new Set(), near = [];
          let best = 0;
          for (const s of one.sessions) {
            const max = topMax(s.sets);
            if (max && s.date>=from) {
              any = true;
              if (best && beats(max,best)) beaten.add(s.date);
              else if (best) {
                const more = set=>maxOf({...set,r:set.r+1}), set = s.sets.filter(set=>lifted(set) && beats(more(set),best)).reduce((a,b)=>!a || more(b)>more(a)?b:a,null);
                if (set) near.push({s,set});
              }
            }
            best = Math.max(best,max);
          }
          for (const {s,set} of near) if (!beaten.has(s.date)) found.push({at:s.at, day:s.date, row:[nameOf(train,one.id),date(s.date,train.today),setText(set,size[0]>2)]});
        }
        if (!found.length) return none(train,any?'None that close':'No weighted sets of 1–12 reps');
        return lines(size,found.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:b.at-a.at).map(one=>one.row),size[0]>2?undefined:'kg × reps');
      }},
    {id:'move-timestop', name:'Times you lifted your heaviest weight', kind:'list', train:true, words:'top weight max kg how often workouts record once',
      get({train,size}) {
        const from = shift(train.today,-89), found = [];
        for (const one of train.done()) {
          if (!loaded(one) || !one.sessions.some(s=>s.date>=from && s.sets.some(lifted))) continue;
          const tops = one.sessions.map(s=>heaviest(s.sets.filter(lifted))?.w || 0), w = Math.max(...tops), n = tops.filter(top=>top===w).length;
          found.push({w,n,row:[nameOf(train,one.id),typed(w)+' kg',count(n,'workout')]});
        }
        return found.length?lines(size,found.sort((a,b)=>a.n-b.n || b.w-a.w).map(one=>one.row),'all time'):none(train,'No weighted sets in 90 days');
      }}
  ]],
  ['Plans and notes',[
    {id:'move-cutshort', name:'Exercises cut short, {days}', kind:'list', asks:spans, train:true, words:'unfinished missing sets skipped stopped early incomplete',
      get({train,of,size}) {
        if (!train.plan) return {none:'No plan'};
        const days = new Map(train.plan.days.filter(d=>!d.rest).map(d=>[d.id,setsBy(d.ex)])), by = new Map();
        let begun = false;
        for (const {w} of train.between(shift(train.today,1-of.days),train.today)) {
          const plan = days.get(w.day);
          if (plan) for (const [x,n] of setsBy(w.ex)) {
            const wanted = plan.get(x);
            if (!wanted || train.ex(x).gone) continue;
            begun = true;
            if (!by.has(x)) by.set(x,{x,all:0,short:0,sets:0});
            const one = by.get(x);
            one.all++;
            if (n<wanted) { one.short++; one.sets += wanted-n; }
          }
        }
        if (!begun) return none(train,'Nothing from the plan in '+of.days+' days');
        const list = [...by.values()].filter(one=>one.short).sort((a,b)=>b.sets-a.sets || b.short/b.all-a.short/a.all);
        return list.length?lines(size,list.map(({x,all,short,sets})=>[nameOf(train,x),short+' of '+count(all,'time'),sets]),'sets missing'):{none:'All begun exercises were finished'};
      }}
  ]]
]];
