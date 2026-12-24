// What the days of the plan ask for: which can be done with your own weights, and which together reach the most muscles.
import {EQUIP, MUS, groupBy, weekdays} from '../tools.js';

const cut = (text,n)=>text.length>n?text.slice(0,n-1).trim()+'…':text;
const training = plan=>plan.days.filter(d=>!d.rest && d.ex.length);
// A weekly plan in the order of the week, days without a weekday last.
const inOrder = train=>{ const start = weekdays.indexOf(train.weekStart), at = d=>train.plan.type==='num'?0:d.day==null?7:(d.day-start+7)%7; return training(train.plan).sort((a,b)=>at(a)-at(b)); };
const called = d=>d.name.trim() || 'Workout';
const tag = (d,plan)=>plan.type==='num' || d.day==null?'Day '+(plan.days.indexOf(d)+1):weekdays[d.day].slice(0,3);
const noPlan = train=>!train.plan?{none:train.S.plans.length?'No plan chosen':'No plan yet'}:training(train.plan).length?null:{none:'No training days in the plan'};
const muscles = Object.keys(MUS);
const bits = n=>{ let all = 0; for (;n;n &= n-1) all++; return all; };

// The best one, two and three days: those with the most muscles, and of these the ones with the most sets.
function best(days,size) {
  let top = null;
  const pick = (from,chosen,mask,sets)=>{
    if (chosen.length===size) { const n = bits(mask); if (!top || n>top.n || (n===top.n && sets>top.sets)) top = {n,sets,days:chosen}; return; }
    for (let i=from;i<days.length;i++) pick(i+1,[...chosen,days[i]],mask|days[i].mask,sets+days[i].sets);
  };
  pick(0,[],0,0);
  return top;
}

export default ['Plan',[
  ['Days kept',[
    {id:'gym-athome', name:'Plan days your saved weights cover', kind:'rows', train:true, words:'home gym own equipment available dumbbells body weight possible',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const {plan,S} = train, own = EQUIP.flatMap(([,list])=>list).filter(eq=>eq!=='Other' && S.weights[eq]?.on.length);
        const can = ([x,list])=>{
          const e = train.ex(x), planned = Math.max(0,...list.flatMap(one=>one.sets).map(set=>set.w||0));
          if (e.gone || e.rt==='c' || (e.eq!=='Body weight' && !own.includes(e.eq))) return false;
          // Body weight with a weight on top of it needs that weight as well.
          return !planned || planned<=Math.max(0,...S.weights[e.eq]?.on || []);
        };
        const days = inOrder(train), names = days.map(called), twice = new Set(names).size<names.length, seen = new Set();
        const rows = days.map((d,i)=>{
          const all = [...groupBy(d.ex,one=>one.x)], n = all.filter(can).length, full = twice?tag(d,plan)+', '+names[i]:names[i];
          let name = cut(full,18);
          for (let k=2;seen.has(name);k++) name = cut(full,16)+' '+k;
          seen.add(name);
          return {name, value:n/all.length, text:n+' of '+all.length};
        });
        const kit = own.map(eq=>eq.toLowerCase()), note = ['body weight',...kit].join(', '), more = rows.length>7?', 7 of '+rows.length:'';
        return {rows:rows.slice(0,7), full:1, note:!own.length?'no weights saved':note.length<27?note:'body weight + '+kit.length+' kinds',
          ...(more || !own.length?{name:(own.length?'Plan days your weights cover':'Plan days body weight covers')+more}:{})};
      }},
    {id:'gym-twodays', name:'Plan days that reach the most muscles', kind:'table', train:true, words:'workouts few week best pair three short on time',
      get({train}) {
        if (noPlan(train)) return noPlan(train);
        const {plan} = train, days = inOrder(train).map(d=>{
          let mask = 0, sets = 0;
          for (const {x,sets:list} of d.ex) {
            const e = train.ex(x), n = list.filter(set=>set.t!=='W').length;
            if (!n || e.rt==='c' || e.pt==='Stretch / Mobility' || !e.p.length) continue;
            for (const muscle of e.p) mask |= 1<<muscles.indexOf(muscle);
            sets += n;
          }
          return {name:called(d), tag:tag(d,plan), mask, sets};
        });
        if (days.length<3) return {none:'Under 3 training days'};
        const all = bits(days.reduce((mask,d)=>mask|d.mask,0)), rows = [];
        if (!all) return {none:'No muscles known in the plan'};
        for (let n=1;n<4 && rows.at(-1)?.n!==all;n++) rows.push(best(days,n));
        // Names, unless they are too long or two different days have the same one.
        const by = groupBy(days,d=>d.name), clear = rows.every(row=>row.days.every(d=>by.get(d.name).every(one=>one.mask===d.mask)));
        const write = (key,mark)=>rows.map(row=>row.days.map(d=>d[key]).join(mark)), fits = list=>list.every(text=>text.length<17);
        const names = (clear?[write('name',' + '),write('name',', ')]:[]).find(fits) || write('tag',' + ').map(text=>text.replace(/(?<=Day .*\+ )Day /g,''));
        return {head:['Days','Muscles'], rows:rows.map((row,i)=>[names[i],row.n+' of '+all])};
      }}
  ]]
]];
