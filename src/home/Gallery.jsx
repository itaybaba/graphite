// The sheet with all the widgets.
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Check, Search, X} from 'lucide-react';
import {called, catalog, chooser, find, idOf, parts, widgetOf} from './catalog.js';
import {options} from './options.js';
import {exercises} from './Choose.jsx';
import {Face, calm} from './widgets.jsx';

const PAGE = 12;
// Too low for the list to scroll on its own: a phone on its side, or one with its keyboard up. There the search and the
// kinds scroll away with the list.
const low = matchMedia('(max-height:535px)');
// A search that names an exercise. The catalog knows twenty of them and the exercise list all, so the widgets that can show any exercise
// are offered for the ones found there.
const forLift = catalog.filter(w=>w.asks.some(ask=>ask.kind==='lift' && ask.all===options.lift.all));
const same = text=>text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function liftsNamed(query,engine,none) {
  const got = engine?engine.findExercises(query):[], words = same(query).split(' ');
  return (none?got.slice(0,3):got.filter(e=>words.every(word=>(' '+same(e.name)).includes(' '+word))).slice(0,3)).map(e=>e.id);
}
export function Gallery({have,food,train,engine,toggle}) {
  const [text,setText] = useState('');
  const [part,setPart] = useState(parts[0]);
  // What the widgets show here: protein, chest, bench press… One tap changes all of them.
  const [of,setOf] = useState({});
  const [limit,setLimit] = useState(PAGE);
  const [short,setShort] = useState(low.matches);
  const whole = useRef(null), top = useRef(null), scroll = useRef(null), end = useRef(null), field = useRef(null), passed = useRef(0);
  const query = text.trim();
  const kind = chooser[part], some = kind==='lift'?exercises(train).slice(0,40):kind?options[kind].all:[], value = of[kind] ?? some[0];
  // Settings that the search names come before the ones chosen here.
  const found = useMemo(()=>{
    const list = (query?find(query):catalog.filter(w=>w.part===part).map(w=>({w,of:{}}))).map(one=>widgetOf(idOf(one.w.id,{...(kind && !query?{[kind]:value}:of),...one.of})));
    if (query) for (const lift of liftsNamed(query,engine,!list.length)) list.push(...forLift.map(w=>widgetOf(idOf(w.id,{lift}))));
    return [...new Set(list)];
  },[query,part,of,kind,value,engine]);
  const chosen = new Set(have.map(item=>item.id));
  // Opening or closing the keyboard keeps the place in the list. passed: how much of the list is above the edge.
  useEffect(()=>{
    const turn = ()=>{
      if (!whole.current.classList.contains('short')) passed.current = scroll.current.scrollTop;
      else if (whole.current.scrollTop) passed.current = Math.max(0,whole.current.scrollTop-top.current.offsetHeight);
      setShort(low.matches);
    };
    low.addEventListener('change',turn);
    return ()=>low.removeEventListener('change',turn);
  },[]);
  useLayoutEffect(()=>{
    if (!short) scroll.current.scrollTop = passed.current;
    // Someone who is typing has to see the field.
    else whole.current.scrollTop = passed.current && document.activeElement!==field.current?passed.current+top.current.offsetHeight:0;
  },[short]);
  useLayoutEffect(()=>{ setLimit(PAGE); passed.current = scroll.current.scrollTop = whole.current.scrollTop = 0; },[query,part]);
  // More are drawn as the end comes near, so opening the gallery never draws all of them.
  useEffect(()=>{
    if (limit>=found.length) return;
    const watch = new IntersectionObserver(([entry])=>{ if (entry.isIntersecting) setLimit(n=>n+PAGE); },{root:short?whole.current:scroll.current,rootMargin:'500px'});
    watch.observe(end.current);
    return ()=>watch.disconnect();
  },[limit,found,short]);
  // What a search finds is one group: the best match comes first, and the names say what each one is about.
  const groups = [];
  for (const widget of found.slice(0,limit)) { if (!groups.length || !query && groups.at(-1).about!==widget.about) groups.push({about:widget.about,list:[]}); groups.at(-1).list.push(widget); }
  const choose = setPart;
  const chip = e=>e.currentTarget.scrollIntoView({block:'nearest',inline:'center',behavior:calm()?'auto':'smooth'});
  return <div className={short?'gallery short':'gallery'} ref={whole}>
    <div className="gallery-top" ref={top}>
      <div className="search"><Search size={18}/><input ref={field} type="search" value={text} onChange={e=>setText(e.target.value)} placeholder={'Search '+catalog.length+' widgets'} aria-label="Search widgets" autoComplete="off"/>
        {text && <button type="button" aria-label="Clear search" onClick={()=>{setText('');field.current.focus();}}><X size={17}/></button>}</div>
      <span className="gallery-said" role="status">{query && (found.length?found.length+(found.length===1?' widget':' widgets'):'No widget matches '+query)}</span>
      {!query && <><div className="chips" role="group" aria-label="Kind">{parts.map(name=><button key={name} aria-pressed={name===part} onClick={e=>{choose(name);chip(e);}}>{name}</button>)}</div>
        {kind && <div className="chips minor" key={part} role="group" aria-label={options[kind].title}>
          {some.map(one=><button key={one} aria-pressed={one===value} onClick={e=>{setOf(now=>({...now,[kind]:one}));chip(e);}}>{options[kind].word(one,train)}</button>)}</div>}</>}
    </div>
    <div className="gallery-list" ref={scroll}>
      {!found.length && <p>No widget matches “{query}”.</p>}
      {groups.map(group=><section key={group.list[0].id}>
        {!query && <h3>{group.about}</h3>}
        <div className="gallery-grid">{group.list.map(widget=>{
          const size = widget.sizes[0], on = chosen.has(widget.id);
          return <div key={widget.id} className="choice" style={{'--w':size[0],'--h':size[1]}}><button className={'widget surface size-'+size[0]+size[1]} aria-pressed={on} aria-label={called(widget,train)} onClick={()=>toggle(widget)}>
            <Face id={widget.id} w={size[0]} h={size[1]} food={food} train={train}/></button>{on && <span className="picked" aria-hidden="true"><Check size={12} strokeWidth={3.4}/></span>}</div>;
        })}</div></section>)}
      <div ref={end}/>
    </div>
  </div>;
}
