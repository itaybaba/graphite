// Warm-ups, sets to failure, drop sets, how close sets were to the limit, and what order and rest did to strength.
import {MUS, add, ago, count, daysBetween, mean, oneRepMax, percent, percents, shift, show, typed} from '../tools.js';

const start = (train,days)=>shift(train.today,1-days);
// One decimal. 1.65 is 1.7, though its binary value lies a hair under it.
const round1 = n=>Math.sign(n)*Math.round(Math.abs(n)*10+1e-6)/10 || 0;
const tenth = n=>typed(round1(n));
const signed = n=>(round1(n)>0?'+':'')+tenth(n);
const setText = set=>set.w?typed(set.w)+' kg'+(set.r?' × '+typed(set.r):''):set.r?count(set.r,'rep'):set.s?typed(set.s)+' s':set.m?typed(set.m)+' min':'No amount';
const shorter = name=>name.length>24?name.slice(0,23).trimEnd()+'…':name;
// Every exercise done in the last days: all its sessions, and the place of the first one in those days.
const recent = (train,days)=>{ const from = start(train,days); return train.done().map(one=>({...one,at:one.sessions.findIndex(s=>s.date>=from)})).filter(one=>one.at>=0); };
const eachSession = (train,days,use)=>{ for (const one of recent(train,days)) for (let i=one.at;i<one.sessions.length;i++) use(one.sessions[i],one,i); };
// The best estimated max of the 90 days before a session, 0 if there was none.
const bestBefore = (sessions,i)=>{ const since = shift(sessions[i].date,-90); let best = 0; for (let k=i-1;k>=0 && sessions[k].date>=since;k--) best = Math.max(best,sessions[k].max); return best; };
// How many reps that max allows at the weight of a set. The max itself goes up once.
const expected = (best,set)=>Math.max(best<set.w?0:1,30*(best/set.w-1));
const allSets = (s,id)=>s.w.ex.filter(e=>e.x===id).flatMap(e=>e.sets);
// How strong each exercise was in each session, in percent of its own average in the period. Done once, there is nothing to compare.
const strength = (train,days)=>recent(train,days).map(({id,sessions,at})=>{
  const list = sessions.slice(at).filter(s=>s.max>0), usual = mean(list.map(s=>s.max));
  return {id,marks:list.map(s=>({s,share:s.max/usual*100}))};
}).filter(one=>one.marks.length>1);
const spans = [['1-5',1,5],['6-12',6,12],['13-20',13,20],['21+',21,Infinity]];
const spanOf = set=>spans.findIndex(([,low,high])=>set.r>=low && Math.floor(set.r)<=high);
const counted = one=>one.e.rt!=='c';
// The bars of a swing and the highest of them in words.
const highest = (values,label,when,few)=>{
  const known = values.filter(n=>n!==null);
  if (known.length<2) return few;
  const top = values.indexOf(Math.max(...known));
  return {value:signed(values[top]),unit:'%',when:when(top),points:values.map((value,i)=>({value,now:i===top,label:label[i]}))};
};
const tooFew = (lifts,why)=>({none:lifts.length?why:'Too few weighted lifts'});
const months = [90,180,365], short = [30,7,90];

export default ['Training',[
  ['Rests, warm-ups and supersets',[
    {id:'eff-warmspan', name:'Warm-up weight, {days}', kind:'lanes', asks:{days:[30,90,180]}, train:true, words:'range lightest heaviest percentage light sets',
      get({train,of}) {
        const low = [], middle = [], high = [];
        eachSession(train,of.days,(s,{id})=>{
          const work = s.sets[0].w, warm = work?allSets(s,id).filter(set=>set.t==='W' && set.w>0).map(set=>set.w/work*100):[];
          if (warm.length) { low.push(Math.min(...warm)); middle.push(mean(warm)); high.push(Math.max(...warm)); }
        });
        if (!low.length) return {none:'No warm-up sets with a weight'};
        const row = (name,list)=>({name,value:mean(list),text:percent(mean(list))}), rows = [row('Lightest',low),row('Average',middle),row('Heaviest',high)];
        return {rows:rows[0].text===rows[2].text?[rows[1]]:rows,full:100,note:'of first working set'};
      }},
    {id:'eff-ladder', name:'{Exercise} warm-up steps', kind:'rows', asks:{lift:0}, train:true, words:'ramp build up ladder',
      get({train,of}) {
        const w = train.log.findLast(w=>w.ex.some(e=>e.x===of.lift && e.sets.some(set=>set.t==='W')));
        if (!w) return {none:'No warm-up sets yet'};
        const sets = allSets({w},of.lift), work = sets.find(set=>set.t!=='W');
        const row = (set,name,now)=>({name,value:work?.w && set.w?set.w/work.w*100:null,text:setText(set),now});
        const rows = sets.filter(set=>set.t==='W').map((set,i)=>row(set,'Warm-up '+(i+1),false)).slice(-6);
        return {rows:work?[...rows,row(work,'First working set',true)]:rows,full:100,note:ago(daysBetween(w.date,train.today))};
      }},
    {id:'eff-warmhelp', name:'Strength with or without warm-up, {days}', kind:'swing', asks:{days:months}, train:true, words:'compare estimated max 1rm better',
      get({train,of}) {
        const lifts = strength(train,of.days), both = lifts.map(({id,marks})=>{
          const sides = [[],[]];
          for (const {s,share} of marks) sides[allSets(s,id).some(set=>set.t==='W')?0:1].push(share);
          return sides;
        }).filter(sides=>sides.every(list=>list.length));
        if ([0,1].some(k=>add(both,sides=>sides[k].length)<3)) return tooFew(lifts,'Too few lifts done both ways');
        return highest([0,1].map(k=>mean(both.map(sides=>mean(sides[k])))-100),['With','None'],k=>['with warm-up','no warm-up'][k]+', vs avg');
      }}
  ]],
  ['Sets to failure',[
    {id:'eff-failwhere', name:'Which set goes to failure, {days}', kind:'lanes', asks:{days:short}, train:true, words:'first middle last only place position',
      get({train,of}) {
        const places = [0,0,0,0];
        eachSession(train,of.days,({sets})=>sets.forEach((set,i)=>{ if (set.t==='F') places[sets.length===1?3:i===0?0:i===sets.length-1?2:1]++; }));
        const all = add(places), texts = percents(places);
        return all?{rows:['First set','Middle set','Last set','Only set'].map((name,i)=>({name,value:places[i]/all*100,text:texts[i]})),full:100,note:'of '+count(all,'failure set')}:{none:'No sets to failure'};
      }},
    {id:'eff-failrange', name:'Sets to failure by rep range, {days}', kind:'lanes', asks:{days:short}, train:true, words:'heavy light low high reps share',
      get({train,of}) {
        const all = [0,0,0,0], fails = [0,0,0,0];
        eachSession(train,of.days,(s,one)=>{ if (counted(one)) for (const set of s.sets) if (set.r>0) { const k = Math.max(0,spanOf(set)); all[k]++; if (set.t==='F') fails[k]++; } });
        if (!add(fails)) return {none:'No failure sets with reps'};
        return {rows:spans.map(([name],k)=>({name:name+' reps',value:all[k]?fails[k]/all[k]*100:null,text:all[k]?percent(fails[k]/all[k]*100):'—'})),full:100,note:'of sets in each range'};
      }},
    {id:'eff-faillast', name:'Last set to failure', kind:'text', train:true, words:'latest recent failed',
      get({train,size}) {
        const fails = e=>e.sets.some(set=>set.t==='F'), w = train.log.findLast(w=>w.ex.some(fails));
        if (!w) return {none:'No sets to failure yet'};
        const e = w.ex.findLast(fails), set = e.sets.findLast(set=>set.t==='F'), {name} = train.ex(e.x), when = ago(daysBetween(w.date,train.today));
        return size[0]===4?{title:shorter(name)+', '+setText(set),note:when}:{title:name,name:'Last set to failure, '+when.toLowerCase()};
      }},
    {id:'eff-failexpect', name:'Reps at failure against expected', kind:'swing', train:true, words:'estimated max more fewer beat',
      get({train}) {
        const found = train.done().flatMap(({id,sessions})=>sessions.flatMap((s,i)=>s.sets.map((set,k)=>({id,sessions,s,i,set,k})).filter(({set})=>set.t==='F' && set.w>0 && set.r>0)));
        const place = one=>one.s.w.ex.findIndex(e=>e.x===one.id);
        found.sort((a,b)=>a.s.date<b.s.date?1:a.s.date>b.s.date?-1:b.s.at-a.s.at || place(b)-place(a) || b.k-a.k);
        const reps = [];
        for (const {sessions,i,set} of found) {
          const best = bestBefore(sessions,i);
          if (best) reps.unshift(set.r-Math.round(expected(best,set)));
          if (reps.length===10) break;
        }
        if (reps.length<3) return {none:'Too few failure sets to compare'};
        return {value:signed(mean(reps)),unit:'reps',when:'avg of last '+reps.length+' sets',points:reps.map((value,i)=>({value,now:i===reps.length-1}))};
      }},
    {id:'eff-failnextset', name:'Reps lost on the next set, {days}', kind:'lanes', asks:{days:[90,30,180]}, train:true, words:'after failure drop off fatigue',
      get({train,of}) {
        const lost = [[],[]];
        eachSession(train,of.days,({sets},one)=>{ if (counted(one)) sets.forEach((set,i)=>{
          const next = sets[i+1];
          if (next && set.t!=='D' && set.r>0 && next.r>0 && (set.w||0)===(next.w||0)) lost[set.t==='F'?0:1].push((set.r-next.r)/set.r*100);
        }); });
        if (lost.some(list=>list.length<3)) return {none:lost[0].length<3?'Too few sets after failure':'Too few other sets to compare'};
        return {rows:['After failure','Otherwise'].map((name,k)=>{
          const value = mean(lost[k]);
          return {name,value:Math.max(0,value),text:value<0?percent(-value)+' gained':percent(value)};
        }),full:100,note:'at the same weight'};
      }},
    {id:'eff-failnext', name:'Next time after failure, {days}', kind:'stack', asks:{days:[90,30,180]}, train:true, words:'stronger weaker same recovery following',
      get({train,of}) {
        const went = [0,0,0]; let failed = false;
        eachSession(train,of.days,(s,{sessions},i)=>{
          if (!s.sets.some(set=>set.t==='F')) return;
          failed = true;
          const next = sessions[i+1];
          if (!s.max || !next?.max) return;
          const change = next.max/s.max-1;
          went[change>.01+1e-9?0:change<-.01-1e-9?2:1]++;
        });
        const all = add(went);
        return all?{parts:['Stronger','The same','Weaker'].map((key,i)=>({key,value:went[i]})),note:count(all,'time')}:{none:failed?'No later max to compare':'No sets to failure'};
      }}
  ]],
  ['How hard you train',[
    {id:'eff-pushed', name:'Most failure and drop sets, {days}', kind:'list', asks:{days:short}, train:true, words:'exercises push furthest intensity',
      get({train,of,size}) {
        const by = new Map();
        eachSession(train,of.days,(s,{id,name})=>{
          if (!by.has(id)) by.set(id,{name,hard:0,all:0});
          const one = by.get(id);
          one.all += s.sets.length; one.hard += s.sets.filter(set=>set.t==='F' || set.t==='D').length;
        });
        const rows = [...by.values()].filter(one=>one.hard).sort((a,b)=>b.hard-a.hard || a.all-b.all);
        return rows.length?{rows:rows.slice(0,60).map(one=>[one.name,show(one.hard)+' of '+(size[0]===4?count(one.all,'set'):show(one.all))])}:{none:'No failure or drop sets'};
      }},
    {id:'eff-dropfacts', name:'Drop sets in numbers, {days}', kind:'facts', asks:{days:[30,90,180]}, train:true, words:'weight cut reps volume dropset',
      get({train,of}) {
        const cuts = [], reps = []; let n = 0, volume = 0;
        eachSession(train,of.days,({sets})=>sets.forEach((set,i)=>{
          if (set.t!=='D') return;
          n++; volume += (set.w||0)*(set.r||0);
          if (set.r>0) reps.push(set.r);
          if (set.w>0 && sets[i-1]?.w>0) cuts.push((1-set.w/sets[i-1].w)*100);
        }));
        if (!n) return {none:'No drop sets'};
        const cut = mean(cuts), all = add(train.between(start(train,of.days),train.today),fact=>fact.volume);
        return {cells:[[cut===null?null:(cut<0?'-':'')+percent(Math.abs(cut)),undefined,'Weight cut'],[reps.length?tenth(mean(reps)):null,undefined,'Reps per set'],[all && volume?percent(volume/all*100):null,undefined,'Of volume']],note:count(n,'set')};
      }},
    {id:'eff-overdue', name:'Days since a heavy set', kind:'list', train:true, words:'overdue due lifts longest ago strength',
      get({train}) {
        const from = start(train,180), rows = [];
        for (const {name,sessions,e} of recent(train,30)) {
          const best = Math.max(0,...sessions.map(s=>s.date>=from?s.max:0)), last = best && sessions.findLast(s=>s.sets.some(set=>set.w>=best*.9-1e-9));
          if (best && !e.gone) rows.push([name,last?daysBetween(last.date,train.today):-1]);
        }
        rows.sort((a,b)=>b[1]-a[1]);
        return rows.some(([,days])=>days>=0)?{rows:rows.slice(0,60).map(([name,days])=>[name,days<0?'Never':days?count(days,'day'):'Today']),when:'at least 90% of max'}:{none:rows.length?'No sets at 90% of max':'No weighted lifts in 30 days'};
      }},
    {id:'eff-hardest', name:'Hardest set, {days}', kind:'text', asks:{days:short}, train:true, words:'top effort best estimated max',
      get({train,of,size}) {
        let top = null;
        eachSession(train,of.days,(s,{name,sessions},i)=>{
          const best = bestBefore(sessions,i);
          if (best) for (const set of s.sets) if (set.r>=1 && set.r<=12 && set.w>0) {
            const share = oneRepMax(set)/best*100;
            if (!top || share>top.share) top = {share,name,set};
          }
        });
        if (!top) return {none:'No sets to compare with a max'};
        return size[0]===4?{title:shorter(top.name)+', '+setText(top.set),note:percent(top.share)+' of past max'}:{title:top.name};
      }},
    {id:'eff-room', name:'Average reps left per set, {days}', kind:'list', asks:{days:[30,14,90]}, train:true, words:'reserve rir push more room easy',
      get({train,of,size}) {
        const by = new Map();
        eachSession(train,of.days,(s,{id,name,sessions},i)=>{
          const best = bestBefore(sessions,i);
          if (!best) return;
          // A drop set comes straight after another one, so what is left cannot be told from the weight.
          for (const set of s.sets) if (set.w>0 && set.r>0 && set.t!=='D') {
            if (!by.has(id)) by.set(id,{name,left:[]});
            by.get(id).left.push(set.t==='F'?0:Math.max(0,expected(best,set)-set.r));
          }
        });
        const rows = [...by.values()].filter(one=>one.left.length>2).map(one=>({name:one.name,left:mean(one.left)})).sort((a,b)=>b.left-a.left);
        return rows.length?{rows:rows.slice(0,60).map(({name,left})=>[name,tenth(left)+(size[0]===2?'':tenth(left)==='1'?' rep':' reps')]),when:'estimated'}:{none:'Too few sets to estimate'};
      }},
    {id:'eff-bodyhard', name:'Share of sets near failure, {days}', kind:'body', asks:{days:short}, train:true, words:'muscles trained hardest hard drop close limit',
      get({train,of,size}) {
        const by = new Map();
        eachSession(train,of.days,(s,{e,sessions},i)=>{
          const best = bestBefore(sessions,i);
          if (!best || e.rt==='c' || e.pt==='Stretch / Mobility') return;
          for (const set of s.sets) if (set.w>0 && set.r>0) for (const muscle of e.p) {
            if (!by.has(muscle)) by.set(muscle,[0,0]);
            const n = by.get(muscle);
            n[1]++; if (set.t==='F' || set.t==='D' || expected(best,set)-set.r<=2+1e-9) n[0]++;
          }
        });
        const known = [...by].filter(([,[,all]])=>all>2), list = known.map(([muscle,[hard,all]])=>[muscle,hard/all]).filter(([,share])=>share>0).sort((a,b)=>b[1]-a[1]);
        return list.length?{lit:Object.fromEntries(list.map(([muscle,share])=>[muscle,Math.ceil(share*3-1e-9)])),note:'Most: '+MUS[list[0][0]]+(size[0]===4?', '+percent(list[0][1]*100):'')}:{none:known.length?'No weighted sets near failure':'Too few sets to estimate'};
      }},
    {id:'eff-musclereps', name:'Rep ranges by muscle, {days}', kind:'heat', asks:{days:short}, train:true, words:'low high reps grid sets',
      get({train,of,size}) {
        const by = new Map(), brief = {rotatorcuff:'Rot. Cuff',adductors:'Adductors',...(size[0]===2 && {hamstrings:'Hams',lowerback:'Low Back',abductors:'Abductors'})};
        eachSession(train,of.days,(s,{e})=>{
          if (e.rt==='c' || e.pt==='Stretch / Mobility') return;
          for (const set of s.sets) if (set.r>0) for (const muscle of e.p) { if (!by.has(muscle)) by.set(muscle,[0,0,0,0]); by.get(muscle)[Math.max(0,spanOf(set))]++; }
        });
        const rows = [...by].map(([muscle,cells])=>({muscle,cells,all:add(cells)})).sort((a,b)=>b.all-a.all).slice(0,size[0]===4?7:6);
        return rows.length?{rows:rows.map(({muscle,cells,all})=>({label:brief[muscle]||MUS[muscle],cells:cells.map(n=>n/all)})),when:'1-5, 6-12, 13-20, 21+'}:{none:'No sets with reps'};
      }}
  ]],
  ['Breaks and days off',[
    {id:'eff-order', name:'Strength by exercise order, {days}', kind:'swing', asks:{days:months}, train:true, words:'first last place position workout',
      get({train,of}) {
        const lifts = strength(train,of.days), order = new Map(train.between(start(train,of.days),train.today).map(({w,done})=>[w,[...new Set(done.map(one=>one.x))]])), places = [[],[],[],[],[],[]];
        for (const {id,marks} of lifts) {
          const put = marks.map(({s,share})=>[Math.min(5,order.get(s.w).indexOf(id)),share-100]);
          if (new Set(put.map(([place])=>place)).size>1) for (const [place,change] of put) places[place].push(change);
        }
        const label = ['1','2','3','4','5','6+'], place = ['1st','2nd','3rd','4th','5th','6th+'];
        return highest(places.map(list=>list.length<3?null:mean(list)),label,i=>'as '+place[i]+', vs avg',tooFew(lifts,'Too few changes of order'));
      }},
    {id:'eff-restdays', name:'Strength after days off, {days}', kind:'swing', asks:{days:months}, train:true, words:'rest recovery break gap',
      get({train,of}) {
        const lifts = strength(train,of.days), off = new Map(train.log.map((w,i)=>[w,i?Math.min(3,Math.max(0,daysBetween(train.log[i-1].date,w.date)-1)):null])), groups = [[],[],[],[]].map(list=>({list,days:new Set()}));
        for (const {marks} of lifts) for (const {s,share} of marks) { const n = off.get(s.w); if (n!==null) { groups[n].list.push(share-100); groups[n].days.add(s.w); } }
        return highest(groups.map(({list,days})=>days.size<2?null:mean(list)),['0','1','2','3+'],i=>['no day off','1 day off','2 days off','3+ days off'][i]+', vs avg',tooFew(lifts,'Too few different breaks'));
      }}
  ]]
]];
