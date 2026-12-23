// What the widgets are made of. One rule for all of them: white is now, grey is before, an outline is what is not there yet.
import {dateKey, dayName, weekdays} from '../log.js';
import {BODY} from '../workout/body.js';
import {range} from './figures.js';

// ---------- words and numbers ----------
const formats = [0,1,2,3,4,5,6].map(digits=>new Intl.NumberFormat('en-US',{maximumFractionDigits:digits}));
const digitsOf = size=>size>=100?0:size>=10?1:2;
// Rounded to what can be read at a glance. More than nothing is never written as 0.
export const show = n=>{ const size = Math.abs(n); return size>0 && size<.005?(size<.0005?'<0.001':formats[3].format(n)):formats[digitsOf(size)].format(n); };
// What a person typed (the weight of a set, a goal) keeps every digit.
export const typed = n=>formats[4].format(n);
// An amount next to its goal. It gets one digit more for as long as rounding would put it on the goal or on the other side of it.
export const beside = (n,goal)=>{
  const size = Math.abs(n);
  if (n===goal) return typed(n);
  if (size<.005) return show(n);
  // Judged by the text itself: 17.95 is written 18, though its binary value lies a hair under it.
  let digits = digitsOf(size), text;
  do text = formats[digits++].format(n); while (digits<7 && Math.sign(+text.replaceAll(',','')-goal)!==Math.sign(n-goal));
  return text;
};
export const count = (n,word)=>show(n)+' '+word+(n===1?'':'s');
export const amountOf = (n,unit)=>n==null?'—':show(n)+(unit?' '+unit:'');
export const ago = days=>days===0?'Today':days===1?'Yesterday':days+' days ago';
export const weekday = day=>dayName(day,{weekday:'short'});
export const letter = day=>dayName(day,{weekday:'narrow'});
export const date = (day,today=dateKey())=>dayName(day,day.slice(0,4)===today.slice(0,4)?undefined:{month:'short',day:'numeric',year:'numeric'});
// short is for the smallest tile: 15h 51m
export const duration = (minutes,short)=>{
  const m = Math.round(minutes), h = show(Math.floor(m/60)), [hours,mins] = short?['h','m']:[' h',' min'];
  return minutes>0 && !m?'<1 min':m<60?m+' min':h+hours+(m%60?' '+m%60+mins:'');
};
// 100% is only written for exactly 100: just under it is 99%, just over it 101%.
export const percent = n=>{ const p = +n.toFixed(6); return n>0 && p<.5?'<1%':(p<100?Math.min(99,Math.round(p)):p>100?show(Math.max(101,Math.round(p))):100)+'%'; };
// The shares of one whole, in any unit, as texts that add up to 100. A part under 1 takes one point, so nothing else reads 100%.
export function percents(values) {
  const all = values.reduce((sum,n)=>sum+(n||0),0);
  if (!all) return values.map(()=>'0%');
  const parts = values.map((n,i)=>({i,part:(n||0)/all*100})), small = parts.filter(p=>p.part>0 && p.part<1), rest = parts.filter(p=>p.part>=1);
  const free = 100-small.length, big = rest.reduce((sum,p)=>sum+p.part,0), text = values.map(()=>'0%');
  for (const p of small) text[p.i] = percent(p.part);
  for (const p of rest) { p.exact = p.part/big*free; p.n = Math.floor(p.exact+1e-9); }
  let over = free-rest.reduce((sum,p)=>sum+p.n,0);
  for (const p of [...rest].sort((a,b)=>(b.exact-b.n)-(a.exact-a.n) || a.i-b.i)) if (over-->0) p.n++;
  for (const p of rest) text[p.i] = p.n+'%';
  return text;
}
export const clamp = n=>Math.max(0,Math.min(1,n||0));

// ---------- the pieces ----------
// One rule for all text: a number and a name are always whole, and get smaller when the tile is too narrow for them.
// A note stands beside them if there is room. If not it goes under them, or in a tile one row high it is left out.
// ems is how wide a text is in its own font size: the widths of the letters of Inter, and a little more for bold.
export const widths = [['ijl',.26],[" I’.,:;'",.31],['t',.35],['fr()/1',.41],['-',.47],['szxkvLcyJaeF7',.58],['uonhE5bdgpqPZ23689',.62],['wm%WM—',.95],['ABCDGHKNOQRUVXY',.76]];
export const ems = text=>[...String(text)].reduce((n,c)=>n+(widths.find(([letters])=>letters.includes(c))?.[1] || .67),0);
// The narrowest these words can be on n lines.
const inLines = (words,n)=>n===1?ems(words.join(' ')):Math.min(...words.map((_,i)=>Math.max(ems(words.slice(0,i+1).join(' ')),inLines(words.slice(i+1),n-1))));
// A name has two lines. In the smallest tile a long one has three.
const three = text=>{ const words = text.split(' '), two = inLines(words,2); return two>5.7 && inLines(words,3)<two; };
export const twoLines = (text,tiny)=>inLines(text.split(' '),tiny && three(text)?3:2);
// Pull-up stays on one line: a hyphen that does not break.
export const Name = ({children,one,tiny})=>{ const text = String(children); return <span className={one?'w-name one':'w-name'} style={{'--wide':Math.max(1,one?ems(text):twoLines(text,tiny))}}>{text.replaceAll('-','\u2011')}</span>; };
export const digitEms = value=>[...String(value ?? '—')].reduce((n,c)=>n+(/[.,: ]/.test(c)?.3:c==='%'?.95:.64),0), unitEms = unit=>unit?(unit.length+.6)*.64:0;
// after is the rest of a number whose unit stands in the middle: 100 kg × 5. room is the width that has to stay free beside it.
export function Figure({value,unit,after='',room,wide=digitEms(value)+(after?digitEms(after):0),more=unitEms(unit)}) {
  const known = value!=null && value!=='—';
  return <strong className="w-figure" style={{'--wide':Math.max(1,wide),'--more':known?more:0,'--room':room}}>{known?value:'—'}{known && unit && <small> {unit}</small>}{known && after}</strong>;
}
export const Title = ({children,quiet})=><span className={quiet?'w-title quiet':'w-title'} dir="auto" style={{'--wide':Math.max(1,ems(children))}}>{children}</span>;
// A number over the words that finish its sentence. A note is left out of a flat tile without room for it, a period never is:
// there the number gets smaller. In the smallest tile the unit goes under the number when it does not fit beside it, but not over a name of three lines.
export function Num({value,unit,after,name,small=name,note,period,size,one,children}) {
  const tiny = size[0]===1, known = value!=null && value!=='—', flat = size[1]===1 && period;
  const full = tiny && three(small);
  if (tiny) return <><span className="w-top"><Figure value={value} unit={full?unit:undefined} after={after}/>{known && unit && !full && <span className="w-unit">{unit}</span>}</span><Name tiny>{small}</Name></>;
  return <><span className={size[1]>1?'w-top w-under':'w-top'}><Figure value={value} unit={unit} after={after} room={flat?'calc('+(ems(period)*.75+.05).toFixed(2)+'rem + 8px)':undefined}/>
    {period && <span className="w-note w-period">{period}</span>}{note && <span className="w-note">{note}</span>}</span>{children}<Name one={one}>{name}</Name></>;
}
// Numbers of the same size side by side: [value, unit, what it is].
export function Facts({cells,kind='trio'}) {
  const [wide,more] = cells.map(([value,unit])=>[digitEms(value),unitEms(unit)]).reduce((a,b)=>b[0]+b[1]*.7>a[0]+a[1]*.7?b:a);
  return <span className={kind}>{cells.map(([value,unit,label])=><span key={label}><Figure value={value} unit={unit} wide={wide} more={more}/><span className="w-note">{label}</span></span>)}</span>;
}
// label says in words what the chart shows. Without one a screen reader gets the number and the name, and skips the drawing.
export function Chart({value,unit,when,name,children,label}) {
  return <><span className="w-top w-line"><Figure value={value} unit={unit}/>{when && <span className="w-note">{when}</span>}</span>
    <span className="w-plot" {...(label?{role:'img','aria-label':label}:{'aria-hidden':true})}>{children}</span><Name>{name}</Name></>;
}
// points: {value, now, label}. mark is the goal. least is the smallest amount that fills the height.
// A value of 0 is a thin line on the ground, null (not known, not there yet) an outline. tubes: each bar is an outline that fills up.
const barKind = (p,tubes)=>'bar'+(tubes?' tube':'')+(p.value==null?' none':p.value>0?'':' zero')+(p.now?' now':'');
export function Bars({points,mark,least=0,pins=false,tubes=false}) {
  const high = Math.max(...points.map(p=>p.value||0),mark||0,least) || 1;
  const letters = Math.max(1,...points.map(p=>p.label?ems(p.label):0));
  return <span className={pins?'bars pins':'bars'}>
    <span className="bars-area">{mark>0 && <i className="mark" style={{bottom:mark/high*100+'%'}}/>}
      {points.map((p,i)=>{ const share = p.value>0?{height:Math.max(3,p.value/high*100)+'%'}:undefined; return <i key={i} className={barKind(p,tubes)} style={tubes?undefined:share}>{tubes && p.value!=null && <b style={share}/>}</i>; })}</span>
    {points.some(p=>p.label) && <span className="bars-days" aria-hidden="true" style={{'--count':points.length*letters}}>{points.map((p,i)=><span key={i} className={p.now?'now':undefined}>{p.label}</span>)}</span>}
  </span>;
}
export function Line({points,mark}) {
  const known = points.filter(p=>p.value!=null).map(p=>p.value);
  if (!known.length) return <span className="line"><i className="point none"/></span>;
  const all = mark?[...known,mark]:known;
  const top = Math.max(...all), bottom = Math.min(...all), room = (top-bottom)*.12 || top*.1 || 1;
  const low = bottom-room, high = top+room;
  const x = i=>points.length===1?50:i/(points.length-1)*100, y = v=>(v-low)/(high-low)*100;
  let path = '', open = false;
  points.forEach((p,i)=>{ if (p.value==null) { open = false; return; } path += (open?'L':'M')+x(i).toFixed(2)+' '+(100-y(p.value)).toFixed(2); open = true; });
  return <span className="line">{mark>0 && <i className="mark" style={{bottom:y(mark)+'%'}}/>}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={path} vectorEffect="non-scaling-stroke"/></svg>
    {points.map((p,i)=>p.value!=null && <i key={i} className={i===points.length-1?'point now':'point'} style={{left:x(i)+'%',bottom:y(p.value)+'%'}}/>)}
  </span>;
}
// Labelled bars lying down. The longest one fills the row, or the goal does.
export function Lanes({rows,full}) {
  const high = full || Math.max(...rows.map(r=>r.value||0)) || 1;
  const wide = Math.max(...rows.map(r=>ems(r.name)+ems(r.text)+.8));
  return <span className="lanes" style={{'--wide':wide}}>{rows.map(r=><span key={r.name} className={r.now===false?'lane':'lane now'}>
    <span className="lane-name">{r.name}</span><span className="lane-value">{r.text}</span>
    <span className="lane-track">{r.value!=null && <i className={r.value>0?undefined:'zero'} style={r.value>0?{width:clamp(r.value/high)*100+'%'}:undefined}/>}</span></span>)}</span>;
}
// total is how many there are, when rows does not hold all of them.
export function List({name,when,rows,total=rows.length,size,empty}) {
  const shown = rows.slice(0,size[1]>2?8:4), more = total-shown.length, wide = Math.max(1,...shown.map(r=>ems(r.name)+(r.value==null?0:ems(r.value)+.9)));
  return <><span className="w-rows" style={{'--wide':wide}}>{shown.length?shown.map((r,i)=><span key={i} className="w-row"><span dir="auto">{r.name}</span>{r.value!=null && <b>{r.value}</b>}</span>)
    :<><span className="w-empty">{empty}</span>{[72,54,63].map(n=><i key={n} className="w-blank" style={{width:n+'%'}}/>)}</>}</span>
    <span className="w-foot"><Name>{name}</Name>{when && rows.length>0 && <span className="w-note">{when}</span>}{more>0 && <span className="w-note">+{show(more)} more</span>}</span></>;
}
// Parts of a whole, stacked: on their side in a strip, on top of each other in a square.
export function Stack({name,parts,size,empty}) {
  const texts = parts && percents(parts.map(p=>p.value)), widths = parts?parts.map((p,i)=>ems(p.key)+ems(texts[i])+.5):[1], side = size[1]===1;
  return <><span className={side?'stack side':'stack'} style={{'--wide':side?widths.reduce((a,b)=>a+b,0):Math.max(...widths)}}>{parts?parts.map((p,i)=><span key={p.key} className={'part part-'+i} style={{flexGrow:Math.max(p.value,.001)}}><span>{p.key}</span> <b>{texts[i]}</b></span>)
    :<span className="part part-none"><span>{empty}</span></span>}</span><Name>{name}</Name></>;
}
export function Ring({share,children}) {
  return <span className="w-ring"><svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><circle cx="50" cy="50" r="46"/>
    {share>0 && <circle className="on" cx="50" cy="50" r="46" pathLength="100" strokeDasharray={clamp(share)*100+' 100'} transform="rotate(-90 50 50)"/>}</svg><span>{children}</span></span>;
}
// The days of this month under the first weekday of the app.
export function Month({food,has,name,value,unit}) {
  const first = food.today.slice(0,8)+'01', last = +new Date(+first.slice(0,4),+first.slice(5,7),0).getDate();
  const days = Array.from({length:last},(_,i)=>first.slice(0,8)+String(i+1).padStart(2,'0'));
  const start = (new Date(first+'T12:00:00').getDay()+7-weekdays.indexOf(food.weekStart))%7;
  return <Chart value={value} unit={unit} when={dayName(first,{month:'short'})} name={name}><span className="month">
    {days.map((day,i)=><i key={day} style={i?undefined:{gridColumnStart:start+1}} className={(day>food.today?'later':has(day)?'has':'')+(day===food.today?' now':'')}/>)}</span></Chart>;
}

// ---------- the body ----------
// Drawn once for the whole page. Every figure points at these shapes.
export const Shapes = ()=><svg width="0" height="0" className="shapes" aria-hidden="true"><defs>{Object.entries(BODY).map(([side,muscles])=><g key={side} id={'home-'+side}>
  {Object.entries(muscles).map(([muscle,d])=><path key={muscle} d={d} className={muscle?'muscle':'skin'}/>)}</g>)}</defs></svg>;
export const Body = ({side,box,lit})=><svg className="body" viewBox={box} aria-hidden="true"><use href={'#home-'+side}/>
  {Object.entries(lit).map(([muscle,level])=>BODY[side][muscle] && <path key={muscle} d={BODY[side][muscle]} className={'lit-'+level}/>)}</svg>;
export const boxes = {front:'45 88 638 1262', back:'765 88 638 1262'};
// Where a muscle is: the side, the top of the picture, and for a wide one its left edge and width.
export const spots = {chest:['front',262],abs:['front',400],obliques:['front',400],biceps:['front',262],shoulders:['front',262],forearms:['front',360,109,512],neck:['front',150],quads:['front',635],adductors:['front',635],shins:['front',860],
  lats:['back',262],traps:['back',262],rotatorcuff:['back',262],reardelts:['back',262],triceps:['back',262],lowerback:['back',400],glutes:['back',560],abductors:['back',560],hamstrings:['back',690],calves:['back',860]};
export const spotBox = muscle=>{ const [side,y,x=side==='front'?154:873,wide=420] = spots[muscle]; return [x,y,wide,wide].join(' '); };
export const levels = parts=>{ const top = Math.max(0,...Object.values(parts)); return Object.fromEntries(Object.entries(parts).map(([m,v])=>[m,v>=top*.55?3:v>=top*.25?2:1])); };

export const byDay = (food,key,n)=>range(food.today,n).map(day=>({day,value:food.amount(key,day),now:day===food.today,label:letter(day)}));
export const noFood = 'No food logged yet', noTraining = 'No workouts logged yet';
// The words of an empty tile that looks at the last n days: "yet" only when nothing was ever logged.
export const noneIn = ({log},n,never=noFood)=>log.length?'None in '+n+' days':never;
