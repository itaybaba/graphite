// Draws what a widget in more/ found out. The kinds and what each of them needs are in kinds.js.
import {dayName, weekdays} from '../log.js';
import {show, clamp, ems, percents, Name, Figure, Title, Num, Facts, Chart, Bars, Line, Lanes, List, Ring, Body, boxes, noFood, noTraining} from './pieces.jsx';

const text = value=>typeof value==='number'?show(value):value;
const Foot = ({name,note})=><span className="w-foot"><Name>{name}</Name>{note && <span className="w-note">{note}</span>}</span>;
const Plot = ({d,name,children})=>d.value===undefined?<><span className="w-plot">{children}</span><Foot name={name} note={d.when}/></>:<Chart value={text(d.value)} unit={d.unit} when={d.when} name={name} label={d.label}>{children}</Chart>;

function Swing({points}) {
  const high = Math.max(...points.map(p=>Math.max(0,p.value||0))), low = Math.max(...points.map(p=>Math.max(0,-(p.value||0)))), all = high+low || 1;
  const letters = Math.max(1,...points.map(p=>p.label?ems(p.label):0));
  // The middle line stays clear of the edges, so a side without bars is still seen as one.
  const zero = Math.max(.08,Math.min(.92,high/all));
  return <span className="bars"><span className="bars-area swing"><i className="mark" style={{top:zero*100+'%'}}/>
    {points.map((p,i)=>{ const up = p.value>0, share = Math.abs(p.value||0)/all*(up?zero/(high/all || 1):(1-zero)/(low/all || 1))*100;
      return <span key={i}>{p.value!=null && <i className={'bar'+(p.now?' now':'')} style={{height:'max(2px,'+share+'%)',...(up?{bottom:(1-zero)*100+'%'}:{top:zero*100+'%'})}}/>}</span>; })}</span>
    {points.some(p=>p.label) && <span className="bars-days" aria-hidden="true" style={{'--count':points.length*letters}}>{points.map((p,i)=><span key={i} className={p.now?'now':undefined}>{p.label}</span>)}</span>}</span>;
}
function Scatter({points,x,y}) {
  const span = key=>{ const all = points.map(p=>p[key]), low = Math.min(...all), room = (Math.max(...all)-low) || 1; return v=>Math.max(...all)===low?50:4+(v-low)/room*92; };
  const [across,up] = [span('x'),span('y')];
  return <span className="scatter"><span className="w-note">{y} ↑</span><span className="cloud">{points.map((p,i)=><i key={i} className={p.now?'now':undefined} style={{left:across(p.x)+'%',bottom:up(p.y)+'%'}}/>)}</span><span className="w-note">{x} →</span></span>;
}
const shade = n=>n==null?undefined:{'--on':(n>0?18+clamp(n)*82:0)+'%'};
const Heat = ({rows})=>{ const wide = Math.max(0,...rows.map(r=>r.label?ems(r.label):0)), names = wide>0; return <span className="heat" style={{'--names':wide}}>{rows.map((r,i)=><span key={i} className="heat-row">{names && <span className="heat-name">{r.label}</span>}
  {r.cells.map((n,k)=><i key={k} className={n==null?'none':n>0?undefined:'zero'} style={shade(n)}/>)}</span>)}</span>; };
function Days({food,day}) {
  const first = food.today.slice(0,8)+'01', last = +new Date(+first.slice(0,4),+first.slice(5,7),0).getDate(), start = (new Date(first+'T12:00:00').getDay()+7-weekdays.indexOf(food.weekStart))%7;
  return <span className="month">{Array.from({length:last},(_,i)=>{ const key = first.slice(0,8)+String(i+1).padStart(2,'0'), n = key>food.today?undefined:day(key);
    return <i key={key} style={{...(i?undefined:{gridColumnStart:start+1}),...shade(n)}} className={(n===undefined?'later':n==null?'':n>0?'shade':'zero')+(key===food.today?' now':'')}/>; })}</span>;
}
const Checks = ({items})=><span className="checks">{items.map(([name,on])=><span key={name} className={on?'on':on==null?'unknown':undefined} style={{'--wide':Math.max(1,ems(name))}}><span>{name}</span></span>)}</span>;
const Table = ({head,rows,size})=>{ const shown = rows.slice(0,size[1]>2?8:4); return <span className="table" style={{'--columns':head.length,'--lines':shown.length+1}} role="table">
  <span role="row">{head.map((h,i)=><b key={i} role="columnheader">{h}</b>)}</span>{shown.map((r,i)=><span key={i} role="row">{r.map((c,k)=><span key={k} role="cell">{text(c) ?? '—'}</span>)}</span>)}</span>; };
const Between = ({at,mark,low,high})=><span className="between"><span className="between-track">{mark!=null && <i className="mark" style={{left:clamp(mark)*100+'%'}}/>}{at!=null && <i className="dot" style={{left:clamp(at)*100+'%'}}/>}</span><span className="between-ends"><span className="w-note">{text(low)}</span><span className="w-note">{text(high)}</span></span></span>;

const draw = {
  num:(d,{name,size,small})=><Num size={size} value={text(d.value)} unit={size[0]===1 && d.unit?.length>4?undefined:d.unit} after={d.after} note={d.note} period={d.period} name={name} small={small||name}/>,
  track:(d,{name,size})=><Num size={size} value={text(d.value)} unit={d.unit} note={d.note} name={name} one><span className="lane-track solo">{d.share>0 && <i style={{width:clamp(d.share)*100+'%'}}/>}</span></Num>,
  text:(d,{name,size})=><><Title>{d.title}</Title>{size[0]===4?<Foot name={name} note={d.note}/>:<Name>{name}</Name>}</>,
  facts:(d,{name,size})=>size[1]===1 || d.cells.length>3?<><Facts kind={d.cells.length>3?'facts':'trio'} cells={d.cells.map(([value,unit,label])=>[text(value),unit,label])}/><Foot name={name} note={d.note}/></>
    :<List size={size} name={name} rows={d.cells.map(([value,unit,label])=>({name:label,value:value==null?'—':text(value)+(unit?' '+unit:'')}))}/>,
  list:(d,{name,size})=><List size={size} name={name} when={d.when} total={d.total} rows={d.rows.map(([name,value])=>({name:String(name),value:text(value)}))}/>,
  table:(d,{name,size})=><><Table {...d} size={size}/><Foot name={name} note={d.when}/></>,
  lanes:(d,{name})=><><span className="w-plot"><Lanes rows={d.rows.slice(0,4)} full={d.full}/></span><Foot name={name} note={d.note}/></>,
  rows:(d,{name})=><><span className="w-plot"><Lanes rows={d.rows.slice(0,7)} full={d.full}/></span><Foot name={name} note={d.note}/></>,
  bars:(d,{name})=><Plot d={d} name={name}><Bars points={d.points} mark={d.mark} least={d.least}/></Plot>,
  pins:(d,{name})=><Plot d={d} name={name}><Bars pins points={d.points} mark={d.mark} least={d.least}/></Plot>,
  swing:(d,{name})=><Plot d={d} name={name}><Swing points={d.points}/></Plot>,
  line:(d,{name})=><Plot d={d} name={name}><Line points={d.points} mark={d.mark} before={d.before}/></Plot>,
  scatter:(d,{name})=><Plot d={d} name={name}><Scatter {...d}/></Plot>,
  heat:(d,{name})=><Plot d={d} name={name}><Heat rows={d.rows}/></Plot>,
  month:(d,{name,food})=><Plot d={{when:dayName(food.today,{month:'short'}),...d}} name={name}><Days food={food} day={d.day}/></Plot>,
  dots:(d,{name})=><Plot d={d} name={name}><span className="dots">{d.dots.map((n,i)=><i key={i} className={(n===0?'zero':'')+(i===d.dots.length-1?' now':'')}>{n>0 && <b style={{scale:String(Math.max(.22,Math.sqrt(clamp(n))))}}/>}</i>)}</span></Plot>,
  ticks:(d,{name})=><><span className="w-top w-line"><Figure value={text(d.value)} unit={d.unit}/>{d.note && <span className="w-note">{d.note}</span>}</span>
    <span className="ticks" aria-hidden="true">{d.marks.map((m,i)=><i key={i} className={m==null?'unknown':m?'yes':'no'}/>)}</span><Name one>{name}</Name></>,
  checks:(d,{name})=><Plot d={d} name={name}><Checks items={d.items}/></Plot>,
  ring:(d,{name})=><><Ring share={d.share}><Figure value={text(d.value)} unit={d.unit}/>{d.note && <span className="w-note">{d.note}</span>}</Ring><Name>{name}</Name></>,
  stack(d,{name,size}) {
    const texts = percents(d.parts.map(p=>p.value)), side = size[1]===1, tall = side && d.parts.length>3, widths = d.parts.map((p,i)=>tall?Math.max(ems(p.key),ems(texts[i])):ems(p.key)+ems(texts[i])+.5);
    return <><span className={'stack'+(side?' side':'')+(tall?' tall':'')} style={{'--wide':side?widths.reduce((a,b)=>a+b,0):Math.max(...widths),'--parts':d.parts.length}}>{d.parts.map((p,i)=><span key={p.key} className={'part part-'+i} style={{flexGrow:Math.max(p.value,.001)}}><span>{p.key}</span> <b>{texts[i]}</b></span>)}</span><Foot name={name} note={d.note}/></>;
  },
  range:(d,{name,size})=>size[1]===1?<><span className="w-top w-line"><Figure value={text(d.value)} unit={d.unit}/>{d.when && <span className="w-note">{d.when}</span>}</span><Between {...d}/><Name one>{name}</Name></>:<Chart value={text(d.value)} unit={d.unit} when={d.when} name={name}><Between {...d}/></Chart>,
  body:(d,{name})=><><span className="bodies" aria-hidden="true"><Body side="front" box={boxes.front} lit={d.lit}/><Body side="back" box={boxes.back} lit={d.lit}/></span><Foot name={name} note={d.note}/></>
};
const numbers = new Set(['num','track','text']);
// What a widget shows when there is nothing to work it out from. It says so, and never a zero.
export function Drawn({widget,name,size,food,train}) {
  const got = widget.get({food,train,of:widget.of,size}), title = got?.name || name;
  if (got && !got.none) return draw[widget.kind](got,{name:title,size,food,small:got.small || widget.small});
  const none = got?.none || (widget.train?train.first?'Nothing to show yet':noTraining:food.log.length?'Nothing to show yet':noFood);
  if (size[0]===1) return <Num size={size} value={null} name={title} small={widget.small||title}/>; // no room for the reason
  if (numbers.has(widget.kind)) return <><Title quiet>{none}</Title><Name>{title}</Name></>;
  if (size[1]===1) return <><Title quiet>{none}</Title><Name one>{title}</Name></>;
  return <List size={size} name={title} rows={[]} empty={none}/>;
}
