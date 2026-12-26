// What a widget on the Home screen shows: its nutrient, muscle, exercise, meal, total or number of days.
import {useState} from 'react';
import {Search, X} from 'lucide-react';
import {idOf, widgetOf} from './catalog.js';
import {options} from './options.js';

// The exercises someone does come first, the last one done at the top, and then the well-known ones.
export function exercises(train) {
  const own = train?[...train.done()].sort((a,b)=>b.sessions.at(-1).date.localeCompare(a.sessions.at(-1).date)).map(one=>one.id):[];
  return [...new Set([...own,...options.lift.all])];
}
const Choice = ({value,on,taken,pick,children})=><button type="button" role="radio" aria-checked={on} disabled={taken} onClick={()=>pick(value)}>{children}</button>;
function Exercises({value,taken,pick,train,engine}) {
  const [text,setText] = useState(''), query = text.trim();
  const list = query && engine?engine.findExercises(query).map(e=>e.id):exercises(train);
  const shown = [...new Set([...(query?[]:[value]),...list])].slice(0,query?40:30);
  return <>
    <div className="search"><Search size={18}/><input type="search" value={text} onChange={e=>setText(e.target.value)} placeholder="Search exercises" aria-label="Search exercises" autoComplete="off"/>
      {text && <button type="button" aria-label="Clear search" onClick={()=>setText('')}><X size={17}/></button>}</div>
    <div className="choices" role="radiogroup" aria-label="Exercise">{shown.map(id=><Choice key={id} value={id} on={id===value} taken={taken(id)} pick={pick}>{options.lift.word(id,train)}</Choice>)}
      {query && !shown.length && <p>No exercise matches “{query}”.</p>}</div>
  </>;
}
// have: the ids that are on the Home screen. The same widget with the same settings can only be there once.
export function Choose({id,have,change,train,engine}) {
  const {type,of,asks} = widgetOf(id);
  return <div className="choose">{asks.map(({kind,all})=>{
    const {title,word} = options[kind], to = value=>idOf(type,{...of,[kind]:value}), taken = value=>value!==of[kind] && have.includes(to(value));
    const pick = value=>{ if (value!==of[kind]) change(to(value)); };
    return <section key={kind}><h3>{title}</h3>{kind==='lift' && all===options.lift.all?<Exercises value={of.lift} taken={taken} pick={pick} train={train} engine={engine}/>
      :<div className="choices" role="radiogroup" aria-label={title}>{all.map(value=><Choice key={value} value={value} on={value===of[kind]} taken={taken(value)} pick={pick}>{kind==='days'?value===1?'Today':value:word(value,train)}</Choice>)}</div>}</section>;
  })}</div>;
}
