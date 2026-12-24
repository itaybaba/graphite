// What you have reached with your lifts, and when: goals, plates, and earlier levels.
import {add, date, dayName, exact, kilos, oneRepMax, shift, typed} from '../tools.js';
import {options} from '../options.js';
import {ems} from '../words.js';

const top = list=>list.reduce((best,n)=>Math.max(best,n),0);
const none = (train,text)=>train.first?{none:text}:null;
const month = day=>dayName(day,{month:'short',year:'numeric'});
// Mar ’26, for where there is little room.
const brief = day=>month(day).replace(' 20',' ’');
const nameOf = (id,train)=>options.lift.word(id,train);
// On a machine that helps, more weight is easier.
const fair = e=>!e.gone && !/assist/i.test(e.name);
const lifted = set=>set.w>0 && set.r>0;
// More than 12 reps say little about the max.
const maxOf = sets=>top(sets.map(set=>set.r<=12?oneRepMax(set):0));
const heavy = sets=>top(sets.filter(lifted).map(set=>set.w));
// These hold the weight on one end of the bar, or have no 20 kg bar.
const twoSided = e=>!e.gone && e.eq==='Barbell' && !/landmine|t-bar|long bar|jammer|meadows|smith/i.test(e.name);
const plates = [60,100,140,180];
// Names for the head of a table: Bench Press is Bench, and no two are the same.
const heads = names=>{
  const used = new Set();
  return names.map(name=>{
    let text = name.replace(/\bBarbell /,'').replace(/^Back Squat$/,'Squat').trim();
    if (ems(text)>5) text = text.replace(/ Press$/,'');
    const words = text.split(' ');
    while (words.length>1 && ems(words.join(' '))>5) { words.pop(); text = words.join(' '); }
    if (ems(text)>5) { while (ems(text+'…')>5) text = text.slice(0,-1); text += '…'; }
    const plain = text;
    for (let i=2;used.has(text);i++) text = plain.slice(0,6).trim()+' '+i;
    used.add(text);
    return text;
  });
};

export default ['Milestones',[
  ['Firsts and round numbers',[
    {id:'mile-goalsmet', name:'1RM goals reached and still open', kind:'list', train:true, words:'max target done missing kg date achieved',
      get({train,size}) {
        const goals = Object.entries(train.S.goals).filter(([id,goal])=>goal>0 && !train.ex(id).gone).map(([id,goal])=>{
          const list = train.sessions(id);
          return {name:nameOf(id,train), day:list.find(s=>exact(s.max)>=goal)?.date, best:top(list.map(s=>s.max)), goal};
        });
        if (!goals.length) return {none:'No 1RM goals set'};
        const met = goals.filter(one=>one.day).sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0), open = goals.filter(one=>!one.day).map(one=>({...one,left:exact(one.goal-one.best)})).sort((a,b)=>!a.best-!b.best || a.left-b.left);
        return {when:met.length+' of '+goals.length+' reached', total:goals.length,
          rows:[...met.map(one=>[one.name,date(one.day,train.today)]),...open.map(one=>[one.name,one.best?size[0]>2?kilos(one.left)+' kg to go':'−'+kilos(one.left)+' kg':'No max yet'])].slice(0,60)};
      }},
    {id:'mile-plates', name:'20 kg plates a side, by lift', kind:'table', train:true, words:'barbell 60 100 140 180 kg first month one two three four plate club',
      get({train}) {
        const rows = train.done().filter(({e})=>twoSided(e)).map(({id,sessions})=>({
          id, sets:add(sessions,s=>s.sets.length), first:plates.map(kg=>sessions.find(s=>heavy(s.sets)>=kg)?.date)
        })).filter(lift=>lift.first[0]).sort((a,b)=>b.sets-a.sets);
        if (!rows.length) return none(train,'No barbell set of 60 kg yet');
        // The lifts stand side by side: three of them fit, and all four weights show in every size.
        const three = rows.slice(0,3);
        return {when:'20 kg bar'+(rows.length>3?', 3 of '+rows.length+' lifts':''), head:['Plates',...heads(three.map(({id})=>nameOf(id,train)))], rows:plates.map((kg,i)=>[(i+1)+': '+kg+' kg',...three.map(({first})=>first[i]?brief(first[i]):null)])};
      }}
  ]],
  ['Then and now',[
    {id:'mile-samelevel', name:'When you were first this strong', kind:'list', train:true, words:'estimated max 1rm level comeback earlier date lost strength before',
      get({train,size}) {
        const from = shift(train.today,-29), since = shift(train.today,-89), lifts = [];
        for (const {id,e,sessions} of train.done()) {
          if (!fair(e) || sessions.at(-1).date<from) continue;
          const days = sessions.map(s=>({day:s.date,max:maxOf(s.sets)})), now = top(days.filter(one=>one.day>=from).map(one=>one.max));
          if (now) lifts.push({id, below:top(days.map(one=>one.max))>now+.01, first:days.find(one=>one.max>=now-1e-6).day, sets:add(sessions,s=>s.date>=since?s.sets.length:0)});
        }
        if (!lifts.length) return none(train,'No weights at 1–12 reps, 30 days');
        const rows = lifts.filter(lift=>lift.below).sort((a,b)=>b.sets-a.sets);
        return rows.length?{when:'max of last 30 days', total:rows.length, rows:rows.slice(0,60).map(lift=>[nameOf(lift.id,train),(size[0]>2?month:brief)(lift.first)])}:{none:'All recent lifts are at their best'};
      }},
    {id:'mile-warmupnow', name:'Old bests you now warm up with', kind:'list', train:true, words:'warm-up weight kg heaviest former record progress',
      get({train,size}) {
        const warm = new Map();
        for (const {w} of train.between(shift(train.today,-59),train.today)) for (const {x,sets} of w.ex)
          for (const set of sets) if (set.t==='W' && set.w>0) warm.set(x,Math.max(warm.get(x) || 0,set.w));
        if (!warm.size) return none(train,'No warm-up sets in 60 days');
        const rows = [];
        for (const [x,kg] of warm) {
          if (!fair(train.ex(x))) continue;
          // The best up to the first day with more than the warm-up weight. That day ended it.
          let best = 0, end = null;
          for (const s of train.sessions(x)) { const now = heavy(s.sets); if (now>kg) { end = s.date; break; } best = Math.max(best,now); }
          if (best && end) rows.push({name:nameOf(x,train),kg:typed(best)+' kg',end});
        }
        rows.sort((a,b)=>a.end<b.end?-1:a.end>b.end?1:0);
        if (!rows.length) return {none:'No warm-up reaches an old best'};
        // A square has room for the weight only.
        const wide = size[0]>2;
        return {when:wide?'best until':'longest ago first', total:rows.length, rows:rows.slice(0,60).map(one=>wide?[one.kg+' '+one.name,month(one.end)]:[one.name,one.kg])};
      }}
  ]]
]];
