// What the widgets are made of. One rule for all of them: white is now, grey is before, an outline is what is not there yet.
import {dayName, weekdays} from '../log.js';
import {BODY} from '../workout/body.js';
import {range} from './sums.js';
import {show, count, letter, percents, clamp, ems} from './words.js';
export * from './words.js';

// ---------- the pieces ----------
// One rule for all text: a number and a name are always whole, and get smaller when the tile is too narrow for them.
// A note stands beside them if there is room. If not it goes under them, or in a tile one row high it is left out.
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
  const high = Math.max(...points.map(p=>Math.max(p.value||0,p.was||0)),mark||0,least) || 1, twins = points.some(p=>p.was!==undefined);
  const letters = Math.max(1,...points.map(p=>p.label?ems(p.label):0));
  return <span className={pins?'bars pins':'bars'}>
    <span className="bars-area">{mark>0 && <i className="mark" style={{bottom:mark/high*100+'%'}}/>}
      {points.flatMap((p,i)=>twins?[{...p,key:i+'was',value:p.was??null,now:false},{...p,key:i,now:true}]:[{...p,key:i}]).map(p=>{ const share = p.value>0?{height:Math.max(3,p.value/high*100)+'%'}:undefined; return <i key={p.key} className={barKind(p,tubes)} style={tubes?undefined:share}>{tubes && p.value!=null && <b style={share}/>}</i>; })}</span>
    {points.some(p=>p.label) && <span className="bars-days" aria-hidden="true" style={{'--count':points.length*letters}}>{points.map((p,i)=><span key={i} className={p.now?'now':undefined}>{p.label}</span>)}</span>}
  </span>;
}
// before: the same stretch of time from earlier, as a line of dots.
export function Line({points,mark,before=[]}) {
  const known = points.filter(p=>p.value!=null).map(p=>p.value);
  if (!known.length) return <span className="line"><i className="point none"/></span>;
  const all = [...known,...(mark?[mark]:[]),...before.filter(p=>p.value!=null).map(p=>p.value)];
  const top = Math.max(...all), bottom = Math.min(...all), room = (top-bottom)*.12 || top*.1 || 1;
  const low = bottom-room, high = top+room;
  const long = Math.max(points.length,before.length), x = i=>long===1?50:i/(long-1)*100, y = v=>(v-low)/(high-low)*100;
  const trace = list=>{ let path = '', open = false; list.forEach((p,i)=>{ if (p.value==null) { open = false; return; } path += (open?'L':'M')+x(i).toFixed(2)+' '+(100-y(p.value)).toFixed(2); open = true; }); return path; };
  return <span className="line">{mark>0 && <i className="mark" style={{bottom:y(mark)+'%'}}/>}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{before.length>0 && <path className="was" d={trace(before)} vectorEffect="non-scaling-stroke"/>}<path d={trace(points)} vectorEffect="non-scaling-stroke"/></svg>
    {points.map((p,i)=>p.value!=null && (points.length<=31 || i===points.length-1) && <i key={i} className={i===points.length-1?'point now':'point'} style={{left:x(i)+'%',bottom:y(p.value)+'%'}}/>)}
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
  return <><span className="w-rows" style={{'--wide':wide}}>{shown.length?shown.map((r,i)=><span key={i} className="w-row" data-id={r.id}><span dir="auto">{r.name}</span>{r.value!=null && <b>{r.value}</b>}</span>)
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
    {share>0 && <g transform="rotate(-90 50 50)"><circle className="edge" cx="50" cy="50" r="46" pathLength="100" strokeDasharray={clamp(share)*100+.5+' 100'} transform="rotate(-.9 50 50)"/>
      <circle className="on" cx="50" cy="50" r="46" pathLength="100" strokeDasharray={clamp(share)*100+' 100'}/></g>}</svg><span>{children}</span></span>;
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
