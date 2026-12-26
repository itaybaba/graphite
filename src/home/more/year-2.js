// Milestones: firsts, anniversaries and round numbers, and how this year and its months stand next to the ones before.
import {add, count, date, dayName, daysBetween, exact, groupBy, macros, mean, meals, monthOf, percent, shift, show, unitOf} from '../tools.js';

const FOUR = ['Calories',...macros];
const NOTHING = {none:'Nothing logged yet'};
const cut = (text,n)=>text.length>n?text.slice(0,n-1).trimEnd()+'…':text;
const past = food=>food.log.filter(item=>item.date<=food.today);
const named = item=>item.name && item.name.trim() && item.name.trim().toLowerCase()!=='quick add';
const idOf = item=>item.name.trim().toLowerCase();
const yearOf = day=>+day.slice(0,4);
const leap = y=>y%4===0 && (y%100!==0 || y%400===0);
// The same date n years later or earlier. 29 February is the 28th in a year without it.
const inYears = (day,n)=>{ const y = yearOf(day)+n; return y+(day.endsWith('-02-29') && !leap(y)?'-02-28':day.slice(4)); };
const monthName = month=>dayName(month+'-01',{month:'short',year:'numeric'});
const shortMonth = month=>dayName(month+'-01',{month:'short'})+' ’'+month.slice(2,4);
const heaviest = sets=>sets.reduce((top,set)=>Math.max(top,set.w||0),0);
// The first day the heaviest weight was lifted, null for an exercise without weights. With beaten there has to be a lighter weight before it.
const topDay = (sessions,beaten)=>{ let top = 0, day = null; for (const s of sessions) { const w = heaviest(s.sets); if (w>top) { if (top || !beaten) day = s.date; top = w; } } return day; };
const nextRound = n=>n<25?25:n<50?50:(Math.floor(n/50)+1)*50;
// Every month with its days that have the amount, oldest first. Today is not over.
const monthsWith = (food,key)=>[...groupBy(food.days().filter(day=>day<food.today && food.amount(key,day)!=null),monthOf)].map(([month,days])=>({month,days}));
const roundClub = [1000,2500,5000,7500,10000,15000,20000];

export default ['Milestones',[
  ['Firsts and round numbers',[
    {id:'year-firsttimes', name:'When you did it for the first time', kind:'list', train:true, words:'firsts beginning history cardio failure hour',
      get({food,train,size}) {
        if (!train.first && !food.days().length) return NOTHING;
        const day = test=>train.facts().find(test)?.date, weeks = new Map(), whole = date=>meals.every(meal=>food.itemsOn(date).some(item=>item.meal===meal));
        const fourth = day(fact=>{ const week = Math.floor(daysBetween(train.week,fact.date)/7), n = (weeks.get(week)||0)+1; weeks.set(week,n); return n===4; });
        // The square has no room for the longer names or for the day.
        const wide = size[0]>2, firsts = [
          ['Cardio',day(fact=>fact.open.cardio)],
          [wide?'Set to failure':'To failure',day(fact=>fact.done.some(one=>one.sets.some(set=>set.t==='F')))],
          [wide?'60 min workout':'60 minutes',day(fact=>fact.w.dur>=3600)],
          [wide?'4 workouts in a week':'4 in a week',fourth],
          [wide?'All 4 meals logged':'All 4 meals',food.days().find(whole)],
          [wide?'Calories and protein on goal':'2 goals met',food.days().find(day=>day<food.today && ['Calories','Protein'].every(key=>food.met(key,food.amount(key,day))))]
        ];
        return {rows:firsts.sort(([,a],[,b])=>a && b?(a<b?-1:a>b?1:0):a?-1:b?1:0).map(([name,day])=>[name,day?wide?date(day,food.today):shortMonth(monthOf(day)):'Not yet'])};
      }},
    {id:'year-near', name:'Close to a round number of times', kind:'list', train:true, words:'25th 50th 100th milestone next exercise food count',
      get({food,train,size}) {
        if (!train.first && !food.days().length) return NOTHING;
        const from = shift(food.today,-29), foods = new Map();
        for (const item of past(food)) if (named(item)) { const id = idOf(item), one = foods.get(id) || {name:'',last:'',days:new Set()}; one.days.add(item.date); if (item.date>=one.last) { one.last = item.date; one.name = item.name.trim(); } foods.set(id,one); }
        const used = [...train.done().filter(one=>!one.e.gone).map(({name,sessions})=>({name,n:sessions.length,last:sessions.at(-1).date})),...[...foods.values()].map(({name,last,days})=>({name,last,n:days.size}))].filter(one=>one.last>=from);
        if (!used.length) return {none:'Nothing to count in 30 days'};
        const near = used.map(one=>{ const goal = nextRound(one.n); return {...one,goal,left:goal-one.n}; }).filter(one=>one.left<=5).sort((a,b)=>a.left-b.left || b.goal-a.goal);
        return near.length?{rows:near.map(one=>[one.name,size[0]>2?one.left+' more to '+show(one.goal):show(one.n)+'/'+show(one.goal)]), when:'workouts or days'}:{none:'None is 5 or fewer times away'};
      }},
    {id:'year-club', name:'Workouts that reached each volume', kind:'rows', train:true, words:'kg tonnage weight lifted club round 10,000',
      get({train}) {
        if (!train.first) return null;
        const volumes = train.facts().map(fact=>exact(fact.volume)).filter(n=>n>0);
        if (!volumes.length) return {none:'No working sets with weight yet'};
        const reached = roundClub.map(step=>volumes.filter(n=>n>=step).length), shown = reached.filter(n=>n).length+1;
        return {rows:roundClub.slice(0,shown).map((step,i)=>({name:show(step)+' kg or more', value:reached[i], text:count(reached[i],'workout')})), note:'all time'};
      }}
  ]],
  ['Then and now',[
    {id:'year-anniv', name:'Coming anniversaries', kind:'list', train:true, words:'yearly birthday years since first workout record',
      get({food,train,size}) {
        const wide = size[0]>2, events = [[wide?'First workout':'1st workout',train.first],[wide?'First food log':'1st food',food.days()[0]]];
        const lifts = train.done().filter(one=>!one.e.gone).map(one=>({...one,day:topDay(one.sessions),n:add(one.sessions,s=>s.sets.length)})).filter(one=>one.day);
        for (const one of lifts.sort((a,b)=>b.n-a.n).slice(0,5)) events.push([(wide?'Heaviest ':'')+one.name,one.day]);
        const rows = events.filter(([,day])=>day).map(([name,day])=>{
          let n = Math.max(1,yearOf(food.today)-yearOf(day));
          if (inYears(day,n)<food.today) n++;
          return {name, n, left:daysBetween(food.today,inYears(day,n))};
        }).sort((a,b)=>a.left-b.left);
        return rows.length?{rows:rows.map(({name,n,left})=>[wide?count(n,'year')+': '+name:name, !left?'Today':wide?'in '+count(left,'day'):left]), ...(wide?{}:{when:'days to go, top lifts'})}:NOTHING;
      }},
    {id:'year-note', name:'Your note from a year ago', kind:'text', train:true, words:'exercise notes memory last year',
      get({train,size}) {
        const then = inYears(train.today,-1), notes = train.notes().filter(note=>note.day<=train.today && note.text.trim());
        if (!notes.length) return {none:'No notes yet'};
        const near = notes.map(note=>({...note,off:Math.abs(daysBetween(then,note.day))})).filter(note=>note.off<=14).sort((a,b)=>a.off-b.off)[0];
        return near?{title:near.text.trim().replace(/\s+/g,' '), name:'Note: '+cut(near.name,20)+', '+date(near.day,train.today)}:{none:size[0]>2?'No note from this time last year':'No note back then'};
      }},
    {id:'year-nutrient', name:'{Nutrient}, 30 days vs a year ago', kind:'line', asks:{key:0}, words:'compare last year now average month',
      get({food,of}) {
        const days = food.finished(30), now = days.map(day=>food.amount(of.key,day));
        const was = days.map(day=>day.endsWith('-02-29')?null:food.amount(of.key,inYears(day,-1)));
        const known = list=>list.filter(n=>n!=null);
        if (!food.days().length) return null;
        if (known(now).length<5) return {none:'Needs 5 of the last 30 days'};
        const enough = known(was).length>4;
        return {value:mean(known(now)), unit:unitOf(of.key), when:enough?'a day, was '+show(mean(known(was))):known(was).length?'a day, few last year':'a day, none last year',
          points:now.map(value=>({value})), ...(enough?{before:was.map(value=>({value}))}:{})};
      }},
    {id:'year-half', name:'Half of all your {total}', kind:'text', asks:{measure:0}, train:true, words:'halfway second half total ever',
      get({train,of,size}) {
        const counted = train.facts().filter(fact=>fact[of.measure]>0), half = add(counted,fact=>fact[of.measure])/2;
        if (counted.length<10) return train.first?{none:'Needs 10 workouts'+({sets:' with sets',reps:' with reps',volume:' with weight',time:' with a length',cardio:' with cardio',distance:' with distance',burned:' with calories'}[of.measure] || '')}:null;
        let n = 0, i = counted.length;
        while (exact(n)<exact(half)) n += counted[--i][of.measure];
        const day = counted[i].date, last = from=>daysBetween(from,train.today)+1;
        return {title:size[0]>2?'Last '+show(last(day))+' of '+count(last(counted[0].date),'day'):'Since '+date(day,train.today)};
      }},
    {id:'year-names', name:'Workouts you used to do', kind:'list', train:true, words:'old routines names dropped forgotten stopped',
      get({train,size}) {
        if (!train.first) return null;
        const often = [...groupBy(train.log.filter(w=>w.name.trim()),w=>w.name.trim().toLowerCase()).values()].filter(list=>list.length>4), from = shift(train.today,-59);
        if (!often.length) return {none:'No workout name used 5 times yet'};
        const old = often.filter(list=>list.at(-1).date<from).sort((a,b)=>daysBetween(a.at(-1).date,b.at(-1).date));
        if (!old.length) return {none:'All regular ones still in use'};
        const wide = size[0]>2, rows = old.map(list=>{ const [first,last] = [list[0],list.at(-1)].map(w=>shortMonth(monthOf(w.date))), name = list.at(-1).name.trim();
          return wide?[count(list.length,'time')+': '+name,first===last?last:first+'–'+last]:[name,last]; });
        return {rows, when:wide?'not in 60 days':'last time'};
      }}
  ]],
  ['This year',[
    {id:'year-plan', name:'Planned workouts left this year', kind:'num', train:true, words:'remaining december plan schedule',
      get({train}) {
        const {plan,today} = train, left = daysBetween(today,today.slice(0,4)+'-12-31')+1;
        if (!plan) return {value:null, note:'No current plan'};
        const work = plan.days.filter(d=>!d.rest);
        if (!work.length) return {value:null, note:'No workouts in it'};
        if (plan.type!=='num') {
          if (work.every(d=>d.day==null)) return {value:null, note:'No weekdays set'};
          const first = new Date(today+'T12:00:00').getDay();
          let n = 0;
          for (let i=0;i<left;i++) for (const d of work) if (d.day===(first+i)%7 && (i || !train.doneToday(d))) n++;
          return {value:n, note:'until Dec 31'};
        }
        // One day of the plan for each date. The next workout is today's, as on the Workout tab, unless today has one already.
        const next = train.planToday(), done = train.doneToday(next), at = plan.days.findIndex(d=>d.id===next.id)+(done?1:0);
        let n = 0;
        for (let i=0;i<left-(done?1:0);i++) if (!plan.days[(at+i)%plan.days.length].rest) n++;
        return {value:n, note:'if done daily'};
      }},
    {id:'year-weekrows', name:'Weeks by number of workouts', kind:'rows', train:true, words:'how often per week frequency distribution this year',
      get({train}) {
        if (!train.first) return null;
        const year = train.today.slice(0,4), counts = Array(7).fill(0);
        let weeks = 0;
        for (let start=shift(train.week,-7);start.slice(0,4)===year && shift(start,6)>=train.first;start=shift(start,-7)) { counts[Math.min(6,train.between(start,shift(start,6)).length)]++; weeks++; }
        return weeks?{rows:counts.map((n,i)=>({name:i===6?'6 or more':count(i,'workout'), value:n, text:count(n,'week')})), note:'full weeks of '+year}:{none:'No full week this year yet'};
      }},
    {id:'year-foodage', name:'This year’s food, first logged in', kind:'stack', words:'new old foods discovered variety age',
      get({food}) {
        if (!food.days().length) return null;
        const year = yearOf(food.today), first = new Map(), entries = past(food).filter(named), now = entries.filter(item=>yearOf(item.date)===year);
        if (!now.length) return {none:'No food with a name this year'};
        if (yearOf(food.days()[0])===year) return {none:'Needs food from two years'};
        for (const item of entries) { const id = idOf(item), have = first.get(id); if (!have || item.date<have) first.set(id,item.date); }
        const by = groupBy(now,item=>Math.min(3,year-yearOf(first.get(idOf(item)))));
        const names = [String(year),String(year-1),String(year-2),'Before '+(year-2)], parts = names.map((key,i)=>({key,value:by.get(i)?.length||0})).filter(part=>part.value);
        return parts.length>1?{parts, note:count(now.length,'log')}:{none:'All first logged '+(parts[0].key.startsWith('B')?'before '+(year-2):'in '+parts[0].key)};
      }},
    {id:'year-range', name:'{Nutrient} this month vs past months', kind:'range', asks:{key:0}, words:'lowest highest average between range',
      get({food,of,size}) {
        if (!food.days().length) return null;
        const months = monthsWith(food,of.key).map(({month,days})=>({month, n:days.length, value:mean(days.map(day=>food.amount(of.key,day)))}));
        const now = months.find(m=>m.month===monthOf(food.today)), full = months.filter(m=>m!==now && m.n>9).sort((a,b)=>a.value-b.value), low = full[0], high = full.at(-1);
        if (!(now?.n>2)) return {none:'Needs 3 days this month'};
        if (full.length<2) return {none:'Needs 2 earlier months of 10 days'};
        // The square has no room for the months.
        const end = m=>show(m.value)+(size[0]>2?' in '+monthName(m.month):'');
        return {value:now.value, unit:unitOf(of.key), when:now.value<low.value?'a day, below them all':now.value>high.value?'a day, above them all':'a day', at:high.value>low.value?Math.max(0,Math.min(1,(now.value-low.value)/(high.value-low.value))):.5, low:end(low), high:end(high)};
      }}
  ]],
  ['Year by year',[
    {id:'year-openclose', name:'First and last workout of each year', kind:'table', train:true, words:'start end season january december',
      get({train}) {
        if (!train.first) return null;
        const now = train.today.slice(0,4), years = [...groupBy(train.log,w=>w.date.slice(0,4))].reverse();
        return {head:['Year','First','Last'], rows:years.slice(0,5).map(([year,list])=>[year,dayName(list[0].date),dayName(list.at(-1).date)+(year===now?' so far':'')])};
      }},
    {id:'year-goalmonth', name:'Your best month for each goal', kind:'lanes', words:'calories protein carbs fat goals met record',
      get({food,size}) {
        if (!food.days().length) return null;
        const best = FOUR.map(key=>{
          if (!(food.goal(key)>0)) return {name:key, value:null, text:'No goal'};
          let top = null;
          for (const {month,days} of monthsWith(food,key)) if (days.length>9) { const met = days.filter(day=>food.met(key,food.amount(key,day))).length, share = met/days.length; if (!top || share>=top.share) top = {month,met,share,n:days.length}; }
          return !top?{name:key, value:null, text:'Not enough days'}:!top.met?{name:key, value:0, text:'Never met'}:{name:key, value:top.share, text:monthName(top.month)+', '+(size[0]>2?top.met+' of '+top.n:percent(top.share*100))};
        });
        return best.every(row=>row.value==null)?{none:'Needs 10 logged days in a month'}:{rows:best, full:1, note:size[0]>2?'days on your current goal':'days on goal'};
      }}
  ]]
]];
