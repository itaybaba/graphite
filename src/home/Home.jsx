import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal, flushSync} from 'react-dom';
import {Plus, SlidersHorizontal, Trash2} from 'lucide-react';
import {dateKey} from '../log.js';
import {onBack} from '../back.js';
import {Sheet} from '../sheets.jsx';
import {currentFood, loadWorkout, setFood, useWorkoutEdition, useWorkoutEngine} from '../vault.js';
import {called, idNow, widgetOf} from './catalog.js';
import {makeFood, makeTraining} from './figures.js';
import {COLUMNS, add, move, nearest, reading, remove, rename, resize, rows, settle, step, validHome} from './layout.js';
import {Face, Shapes, calm, isTraining} from './widgets.jsx';
import {Choose} from './Choose.jsx';
import {Gallery} from './Gallery.jsx';

const GAP = 8;
const HOLD = 170; // how long a finger rests before it picks a widget up, in milliseconds
const ease = 'cubic-bezier(.16,1,.3,1)';
// Every change is saved as it is made. Leaving the editor has nothing left to save, and closing the app loses nothing.
function save(home) {
  setFood({...currentFood(),home});
}
const known = item=>!!widgetOf(item.id);
// A Home from before widgets had settings is read with the ids they have now.
const now = home=>validHome((home || []).map(item=>({...item,id:idNow(item.id)})));
const saved = ()=>now(currentFood().home).filter(known);
// Every change starts from what is saved right now, since another device may have changed it a moment ago.
// Widgets that only a newer version of the app knows are not drawn here, but they stay in the list.
function change(f) {
  const all = now(currentFood().home), here = all.filter(known), next = f(here);
  if (JSON.stringify(reading(next))!==JSON.stringify(reading(here))) save([...next,...all.filter(item=>!known(item))]);
}
// One step of the grid in pixels: a column or a row, with the gap after it. The same sums as in home.css.
function steps(grid) {
  const width = grid.parentElement.getBoundingClientRect().width, column = (width-GAP*(COLUMNS-1))/COLUMNS;
  return {across:column+GAP, down:Math.max(column,4.75*parseFloat(getComputedStyle(document.documentElement).fontSize))+GAP};
}
const place = ({x,y,w,h})=>({'--x':x,'--y':y,'--w':w,'--h':h});
const tileOf = (page,id)=>page?.querySelector('[data-widget="'+CSS.escape(id)+'"]');
// What is inside a widget is only drawn again when its size or the data changes, not for every step of a drag.

export function Home({log,saved:foods,goals,microGoals,preferences,home,open,go,designing,design,scroller}) {
  const engine = useWorkoutEngine(), edition = useWorkoutEdition();
  const today = dateKey(), {weekStart} = preferences;
  useEffect(()=>{ loadWorkout(); },[]);
  const food = useMemo(()=>makeFood({log,saved:foods,goals,microGoals},today,weekStart),[log,foods,goals,microGoals,today,weekStart]);
  const train = useMemo(()=>engine && makeTraining(engine.liveWorkout(),engine.exerciseOf,today,weekStart),[engine,edition,today,weekStart]);
  const [adding,setAdding] = useState(false);
  const list = useMemo(()=>now(home).filter(known),[home]);
  const [choosing,choose] = useState(null);
  useLayoutEffect(()=>()=>design(false),[design]);
  const newest = useRef([]), last = useRef(null);
  // What was taken off in the gallery, and the arrangement from before that. A second tap brings it back as it was.
  const off = useRef(new Map());
  // However designing ends, the gallery goes with it.
  useLayoutEffect(()=>{ if (!designing) { setAdding(false); choose(null); } },[designing]);
  // The button that opened or closed something can be gone after that. Then the keyboard goes on from the nearest thing.
  const first = useRef(true);
  useEffect(()=>{
    if (first.current) { first.current = false; return; }
    if (adding) return;
    const page = scroller.current, added = last.current && tileOf(page,last.current);
    last.current = null;
    if (document.activeElement!==document.body) return;
    (designing?added || page.querySelector('.designing .tile') || document.querySelector('.design-bar .more')
      :page.querySelector('.home-blank button, header [aria-label="Design your home screen"]'))?.focus({preventScroll:true});
  },[designing,adding,scroller]);
  function closeGallery() {
    setAdding(false); off.current.clear();
    if (!saved().length) return design(false);
    const id = last.current = newest.current.at(-1);
    newest.current = [];
    if (id) requestAnimationFrame(()=>tileOf(scroller.current,id)?.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'}));
  }
  function tap(widget,target) {
    // My foods opens the list of them, and a food in it that food's portions.
    if (widget.view==='savedList' && foods.length) {
      const id = target.closest('[data-id]')?.dataset.id, item = foods.find(f=>f.id===id);
      return open('add',item?{item}:{source:'Saved foods'});
    }
    if (widget.view==='addButton') open('add',widget.of.meal?{meal:widget.of.meal}:{});
    else go(isTraining(widget) || widget.view==='startButton'?'Workout':'Food');
  }
  return <>
    <Shapes/>
    {!designing && !list.length ? <div className="home-blank"><button className="primary" onClick={()=>{design(true);setAdding(true);}}>Design your home screen</button></div>
      : designing ? <Editor list={list} food={food} train={train} scroller={scroller} add={()=>setAdding(true)} choose={choose} done={()=>design(false)} uncover={adding?closeGallery:null}/>
      : <div className="home-grid" style={{'--rows':rows(list)}}>{reading(list).map(item=>{
          const widget = widgetOf(item.id);
          return <div key={item.id} className="tile" style={place(item)}><button className={'widget surface size-'+item.w+item.h} onClick={e=>tap(widget,e.target)}>
            <Face id={item.id} w={item.w} h={item.h} food={food} train={train}/></button></div>;
        })}</div>}
    {adding && createPortal(<Sheet kind="widgets" title="Add widgets" close={closeGallery}>
      <Gallery have={list} food={food} train={train} engine={engine} toggle={widget=>{
        const has = saved().some(item=>item.id===widget.id), others = newest.current.filter(id=>id!==widget.id);
        newest.current = has?others:[...others,widget.id];
        change(now=>{
          if (has) { const next = remove(now,widget.id); off.current.set(widget.id,{was:now,now:JSON.stringify(next)}); return next; }
          const from = off.current.get(widget.id);
          return from?.now===JSON.stringify(now)?from.was:add(now,widget.id,widget.sizes[0]);
        });
      }}/></Sheet>,document.getElementById('root'))}
    {choosing && list.some(item=>item.id===choosing) && createPortal(<Sheet kind="choose" title={called(widgetOf(choosing),train)} close={()=>choose(null)}>
      <Choose id={choosing} have={list.map(item=>item.id)} train={train} engine={engine} change={to=>{ change(now=>rename(now,choosing,to)); choose(to); }}/></Sheet>,document.getElementById('root'))}
  </>;
}

// ---------- moving, sizing and removing ----------
// The nearest step, but the last one stays until it is clearly left. So a finger that trembles on a border moves nothing.
const steady = (last,now,step,slack)=>Math.abs(now-last)<step/2+slack?last:Math.round(now/step)*step;
// Past the smallest and the largest size a widget gives way a little, 14 pixels at most.
const give = n=>14*n/(n+60);
const soft = (n,low,high)=>n<low?low-give(low-n):n>high?high+give(n-high):n;
function Editor({list,food,train,scroller,add:more,choose,done,uncover}) {
  const grid = useRef(null), bar = useRef(null), ghost = useRef(null);
  // draft: the arrangement while something is held. held: what it is, where it was, and how big in pixels. While its
  // corner is pulled, size is the one it would get now.
  const [draft,setDraft] = useState(null);
  const [held,setHeld] = useState(null);
  const [over,setOver] = useState(false);
  const grown = useRef(null);
  const now = useRef({}); // what the pointer handlers need, without waiting for a new drawing
  now.current.list = list;
  // The elements keep one order while things move. An element that changes its place in the page would lose the finger
  // on it and its movement. Only the Tab key, which goes by that order, brings it back to what is on the screen.
  const [,redraw] = useState(0);
  const order = useRef(null), tall = useRef(0);
  order.current ??= reading(list).map(item=>item.id);
  // One that was set to something else has another id. It keeps its place among the elements.
  const gone = order.current.filter(id=>!list.some(item=>item.id===id)), fresh = list.filter(item=>!order.current.includes(item.id));
  if (!held && gone.length===1 && fresh.length===1) order.current = order.current.map(id=>id===gone[0]?fresh[0].id:id);
  const shown = settle(draft || list);
  // Over the bin the held widget is out of the arrangement, but its element stays until the finger lets go.
  if (held && !shown.some(item=>item.id===held.id)) shown.push({...held.spot,gone:true});
  for (const {id} of shown) if (!order.current.includes(id)) order.current.push(id);
  shown.sort((a,b)=>order.current.indexOf(a.id)-order.current.indexOf(b.id));
  // While something is held the page only gets longer. Another height means that all of it is laid out again.
  tall.current = held?Math.max(tall.current,rows(draft||list),rows(list)):rows(draft||list);

  useEffect(()=>{
    // Letting go comes first, then the gallery, then the editor.
    const leave = ()=>{ if (now.current.drag) now.current.cancel(); else if (uncover) uncover(); else done(); return true; };
    const off = onBack(leave);
    const key = e=>{
      if (e.key==='Escape' && !document.querySelector('dialog[open]')) leave();
      if (e.key!=='Tab' || now.current.drag || held) return;
      const seen = reading(list).map(item=>item.id);
      if (seen.join()!==order.current.join()) { order.current = seen; flushSync(()=>redraw(n=>n+1)); }
    };
    window.addEventListener('keydown',key);
    return ()=>{off(); window.removeEventListener('keydown',key);};
  });

  useEffect(()=>{
    const el = grid.current, page = scroller.current, my = now.current;
    let drag = null, wait = 0, frame = 0, count = 0;
    // What the held widget does to the others, on what is saved now. One that was removed on another device while it
    // is held here comes back where it is dropped.
    const apply = (was,list)=>was.put(list.some(one=>one.id===was.id)?list:[...list,was.item]);
    function put(name,f) {
      if (drag.name===name && drag.base===my.list) return;
      drag.name = name; drag.base = my.list; drag.put = f;
      setDraft(apply(drag,my.list));
    }
    function pick() {
      clearTimeout(wait);
      const tile = tileOf(el,drag.id), spot = settle(my.list).find(one=>one.id===drag.id);
      if (!tile || !spot) { drag = my.drag = null; return; }
      const box = tile.getBoundingClientRect(), {y,...item} = spot;
      Object.assign(drag,{on:true,item,col:item.x,row:y,dx:drag.px-box.left,dy:drag.py-box.top,w:box.width,h:box.height});
      setDraft(my.list); setOver(false);
      setHeld({key:++count,id:drag.id,spot,w:box.width,h:box.height});
      frame = requestAnimationFrame(roll);
    }
    // Where the held widget is, and what that does to the others.
    function follow() {
      const root = document.getElementById('root').getBoundingClientRect(), box = el.getBoundingClientRect(), edge = bar.current.getBoundingClientRect();
      // It is drawn on the screen, however far the finger goes. A held widget is drawn a little bigger.
      const sx = drag.w*.015, sy = drag.h*.015;
      const left = Math.max(root.left+sx,Math.min(root.right-drag.w-sx,drag.x-drag.dx));
      // Its middle stays above the bar, so a small one can still be seen when it is over the bin.
      const top = Math.max(root.top+sy,Math.min(root.bottom-drag.h-sy,edge.top-drag.h/2,drag.y-drag.dy));
      if (ghost.current) ghost.current.style.translate = (left-root.left)+'px '+(top-root.top)+'px';
      // Until the finger has really moved, everything stays where it is.
      if (!drag.far) return;
      const out = drag.y>=edge.top && drag.y<=root.bottom && drag.x>=edge.left-12 && drag.x<=edge.right+12, {id} = drag;
      if (out!==!!drag.out) { drag.out = out; setOver(out); }
      if (out) return put('out',list=>remove(list,id));
      // Where it goes is up to the finger alone, not to where there was room to draw it.
      const {across,down} = steps(el);
      const x = drag.col = steady(drag.col,(drag.x-drag.dx-box.left)/across,1,.1), y = drag.row = steady(drag.row,(drag.y-drag.dy-box.top)/down,.25,.05);
      put(x+' '+y,list=>move(list,id,x,y));
    }
    // The corner is pulled: the widget grows and shrinks with the finger, over the place it would get.
    function stretch() {
      const {id} = drag, spot = settle(my.list).find(one=>one.id===id);
      if (!spot) { drag = my.drag = null; return; }
      const {y,...item} = spot, size = [item.w,item.h], box = el.getBoundingClientRect(), {across,down:tall} = steps(el), {sizes} = widgetOf(id);
      const w = item.w*across-GAP, h = item.h*tall-GAP, most = (f,at)=>f(...sizes.map(one=>one[at]));
      Object.assign(drag,{on:true,key:++count,item,row:y,size,w,h,dx:drag.px-box.left-item.x*across,dy:drag.py-box.top-y*tall,
        low:[most(Math.min,0)*across-GAP,most(Math.min,1)*tall-GAP],high:[most(Math.max,0)*across-GAP,most(Math.max,1)*tall-GAP]});
      my.pulled = true;
      setDraft(my.list); setHeld({key:count,id,spot,w,h,size});
      frame = requestAnimationFrame(pull);
    }
    function pull() {
      if (!drag?.on) return;
      fit();
      frame = requestAnimationFrame(pull);
    }
    function fit() {
      const {id,item,key} = drag, dx = drag.x-drag.px, box = el.getBoundingClientRect(), {across,down:tall} = steps(el);
      // Against the right edge there is little room to pull. There, reaching the edge of the screen is a column more.
      const room = innerWidth-10-drag.px, more = item.x+item.w===COLUMNS && dx>0 && room<across?Math.min(1,dx/Math.max(room,12))*across:0;
      const wide = drag.w+dx+more, high = drag.h+drag.y-drag.py;
      const size = nearest(widgetOf(id).sizes,(wide+GAP)/across,(high+GAP)/tall,drag.size);
      if (size!==drag.size && size.join()!==drag.size.join()) setHeld(one=>one?.key===key?{...one,size}:one);
      drag.size = size;
      put(size.join(),list=>sized(list,id,size));
      if (!ghost.current) return;
      const w = soft(wide,drag.low[0],drag.high[0]), h = soft(high,drag.low[1],drag.high[1]), root = document.getElementById('root').getBoundingClientRect();
      // What does not fit on the right is added on the left.
      const left = Math.max(0,Math.min(item.x*across,COLUMNS*across-GAP-w));
      Object.assign(ghost.current.style,{width:w+'px',height:h+'px',translate:(box.left+left-root.left)+'px '+(box.top+drag.row*tall-root.top)+'px'});
    }
    // Near the top or the bottom the page scrolls along. One that was picked up there first has to go towards that edge.
    function roll(time) {
      if (!drag?.on) return;
      const passed = Math.min(34,time-(drag.time ?? time));
      drag.time = time;
      const box = page.getBoundingClientRect(), up = box.top+70-drag.y, low = drag.y-(box.bottom-50);
      // The nearer to the edge, the faster, up to 900 pixels a second.
      if (up<=0 || drag.y<drag.py-9) drag.up = true;
      if (low<=0 || drag.y>drag.py+9) drag.low = true;
      const speed = drag.out || !drag.far?0:up>0 && drag.up?-Math.min(1,up/45):low>0 && drag.low?Math.min(1,low/45):0;
      if (speed) page.scrollTop += speed*.9*passed;
      follow();
      frame = requestAnimationFrame(roll);
    }
    function down(e) {
      if (e.button || !e.isPrimary) return;
      if (drag) stop(false);
      // A touch near a corner is given to that corner by the browser. What is really under the finger counts.
      const at = document.elementFromPoint(e.clientX,e.clientY);
      if (at?.closest('.set')) return; // that is a button of its own
      const corner = at?.closest('.corner'), tile = at?.closest('[data-widget]');
      my.pulled = !corner; // then the click that may follow is not for a corner
      const item = tile && el.contains(tile) && my.list.find(one=>one.id===tile.dataset.widget);
      if (!item) return;
      drag = my.drag = {id:item.id,item,px:e.clientX,py:e.clientY,x:e.clientX,y:e.clientY,pointer:e.pointerId,touch:e.pointerType==='touch',at:e.timeStamp};
      if (corner) {
        const box = tile.getBoundingClientRect(); drag.corner = true;
        // On the smallest ones the corner begins near the middle. A finger that rests nearer to the middle picks them up.
        const x = drag.px-box.left, y = drag.py-box.top;
        if (drag.touch && item.w*item.h===1 && Math.hypot(x-box.width/2,y-box.height/2)<Math.hypot(box.width-x,box.height-y))
          wait = setTimeout(()=>{ drag.corner = false; pick(); },HOLD);
      }
      // A finger has to rest for a moment, so that a swipe still scrolls the page.
      else if (drag.touch) wait = setTimeout(pick,HOLD);
    }
    function moved(e) {
      if (!drag || e.pointerId!==drag.pointer) return;
      if (e.pointerType==='mouse' && !e.buttons) return stop(false); // let go where the page could not see it
      drag.x = e.clientX; drag.y = e.clientY;
      const dx = drag.x-drag.px, dy = drag.y-drag.py, far = Math.hypot(dx,dy);
      if (far>9) drag.far = my.pulled = true;
      if (drag.corner) {
        if (drag.on || far<6) return;
        clearTimeout(wait);
        stretch();
      } else if (!drag.on) {
        if (drag.touch) {
          if (far<=9) return;
          // A slow phone can be late with the timer. What counts is how long the finger really rested before it left.
          const left = [...(e.getCoalescedEvents?.() || []),e].find(one=>Math.hypot(one.clientX-drag.px,one.clientY-drag.py)>9);
          if (left.timeStamp-drag.at>=HOLD) return pick();
          clearTimeout(wait); drag = my.drag = null;
        }
        else if (far>4) pick();
      }
    }
    // keep: let go by the person. Otherwise everything stays as it was.
    function stop(keep) {
      clearTimeout(wait); cancelAnimationFrame(frame);
      if (keep && drag.on) { if (drag.corner) fit(); else follow(); }
      const was = drag;
      drag = my.drag = null;
      if (was.corner && !keep) my.pulled = true; // the button may still be down: letting go of it is no tap
      if (!was.on) return;
      if (keep && was.size) grow(was.id,()=>was.size,was.item);
      else if (keep && was.put) change(list=>apply(was,list));
      setDraft(null); setOver(false);
      if (was.corner && !keep) setHeld(one=>one?.key===was.key?{...one,size:[was.item.w,was.item.h]}:one);
      const el2 = ghost.current, off = ()=>setHeld(one=>one && one.key===was.key?null:one);
      was.key = count;
      if (!el2 || (was.out && keep) || calm()) return off();
      // Glide from the finger into its place, and into its size.
      requestAnimationFrame(()=>{
        const at = settle(my.list).find(one=>one.id===was.id);
        if (!at || !el.isConnected) return off();
        const box = el.getBoundingClientRect(), root = document.getElementById('root').getBoundingClientRect(), {across,down:tall} = steps(el);
        const {translate,width,height} = el2.style, to = (box.left+at.x*across-root.left)+'px '+(box.top+at.y*tall-root.top)+'px';
        const glide = el2.animate(was.corner?[{translate,width,height},{translate:to,width:(at.w*across-GAP)+'px',height:(at.h*tall-GAP)+'px'}]
          :[{translate,scale:'1.03'},{translate:to,scale:'1'}],{duration:was.corner?260:190,easing:ease,fill:'forwards'});
        glide.onfinish = glide.oncancel = off;
      });
    }
    const end = e=>{
      if (!drag || e.pointerId!==drag.pointer) return;
      const keep = e.type==='pointerup';
      if (keep) { drag.x = e.clientX; drag.y = e.clientY; }
      stop(keep);
    };
    my.cancel = ()=>{ if (drag) stop(false); };
    // Once a widget is held, the finger moves it and not the page.
    const still = e=>{ if (drag && (drag.on || drag.corner) && e.cancelable) e.preventDefault(); };
    const menu = e=>{ if (e.target.closest('[data-widget]')) e.preventDefault(); };
    el.addEventListener('pointerdown',down);
    el.addEventListener('touchmove',still,{passive:false});
    el.addEventListener('contextmenu',menu);
    window.addEventListener('pointermove',moved);
    window.addEventListener('pointerup',end);
    window.addEventListener('pointercancel',end);
    window.addEventListener('resize',my.cancel); // the phone was turned
    window.addEventListener('blur',my.cancel);
    return ()=>{
      clearTimeout(wait); cancelAnimationFrame(frame);
      el.removeEventListener('pointerdown',down); el.removeEventListener('touchmove',still); el.removeEventListener('contextmenu',menu);
      window.removeEventListener('pointermove',moved); window.removeEventListener('pointerup',end); window.removeEventListener('pointercancel',end);
      window.removeEventListener('resize',my.cancel); window.removeEventListener('blur',my.cancel);
    };
  },[scroller]);

  // A widget that grows may have to move aside. Until something else changes, every next size starts from the arrangement
  // before the first one, so the old size also brings back the old place.
  function sized(list,id,size) {
    const from = grown.current;
    return resize(from?.id===id && from.now===JSON.stringify(list)?from.was:list,id,size);
  }
  function grow(id,size,back) {
    change(list=>{
      const item = list.find(one=>one.id===id) || back, from = grown.current;
      if (!item) return list;
      if (!list.includes(item)) list = [...list,item];
      const next = sized(list,id,size(item));
      grown.current = {id,was:from?.id===id && from.now===JSON.stringify(list)?from.was:list,now:JSON.stringify(next)};
      return next;
    });
  }
  function nextSize(e,id) {
    if (e.detail && now.current.pulled) return; // not a tap on the corner itself. The keyboard has no pointer, so no detail.
    const {sizes} = widgetOf(id);
    grow(id,item=>sizes[(sizes.findIndex(size=>size[0]===item.w && size[1]===item.h)+1)%sizes.length]);
  }
  function keys(e,{id}) {
    if (e.target!==e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;
    const aside = by=>list=>{ const {x,y,w} = settle(list).find(one=>one.id===id); return x+by<0 || x+by>COLUMNS-w?list:move(list,id,x+by,y); };
    const f = {ArrowUp:list=>step(list,id,-1), ArrowDown:list=>step(list,id,1), ArrowLeft:aside(-1), ArrowRight:aside(1),
      Delete:list=>remove(list,id), Backspace:list=>remove(list,id)}[e.key];
    if (!f) return;
    e.preventDefault();
    if (now.current.drag) return;
    let tile = e.currentTarget;
    if (e.key==='Delete' || e.key==='Backspace') {
      const seen = reading(list), at = seen.findIndex(one=>one.id===id), next = seen[at+1] || seen[at-1];
      tile = next?tileOf(grid.current,next.id):bar.current.querySelector('.more');
      tile.focus({preventScroll:true});
    }
    change(f);
    setTimeout(()=>tile.scrollIntoView({block:'nearest'}),calm()?0:250); // when it has got there
  }
  const root = document.getElementById('root'), [fw,fh] = held?held.size || [held.spot.w,held.spot.h]:[];
  return <>
    <div className={'home-grid designing'+(held?' holding':'')+(held?.size?' sizing':'')} ref={grid} style={{'--rows':tall.current+1}}>
      {shown.map(item=>{
        const widget = widgetOf(item.id), name = called(widget,train), away = held?.id===item.id;
        return <div key={item.id} data-widget={item.id} className={'tile'+(away?' away':'')+(item.gone?' gone':'')} style={place(item)} tabIndex={0} role="group"
          aria-label={name+', row '+(item.y+1)+', column '+(item.x+1)+'. Arrow keys move it, Delete removes it.'} onKeyDown={e=>keys(e,item)}>
          <div className={'widget surface size-'+item.w+item.h}><Face id={item.id} w={item.w} h={item.h} food={food} train={train}/></div>
          {widget.sizes.length>1 && <button className="corner" aria-label={'Change size of '+name+', now '+item.w+' by '+item.h} onClick={e=>nextSize(e,item.id)}/>}
          {widget.asks.length>0 && <button className="set" aria-label={'Change what '+name+' shows'} onClick={()=>choose(item.id)}><span><SlidersHorizontal size={13} strokeWidth={2.4} aria-hidden="true"/></span></button>}
        </div>;
      })}
    </div>
    {createPortal(<>
      {held && <div className="dock-wrap under-ghost"/>}
      <div className={held?'dock-wrap over-ghost':'dock-wrap'}><div className="design-bar" ref={bar}>
        {held && !held.size ? <div className={over?'bin over':'bin'}><Trash2 size={20} aria-hidden="true"/>Remove widget</div>
          : <><button className="glass more" onClick={more}><Plus size={20} strokeWidth={2.2}/>Add widgets</button>{/* A focused button that disappears makes the browser jump to the top of Home. */}
            <button className="primary" onClick={e=>{ e.currentTarget.blur(); done(); }}>Done</button></>}
      </div></div>
      {held && <div key={held.key} className={'ghost'+(over?' over':'')+(held.size?' sizing':'')} ref={node=>{ ghost.current = node; const drag = now.current.drag; if (node && drag && !node.style.translate) { const box = root.getBoundingClientRect(); node.style.translate = (drag.px-drag.dx-box.left)+'px '+(drag.py-drag.dy-box.top)+'px'; } }} style={{width:held.w,height:held.h}} aria-hidden="true">
        <div key={fw+'x'+fh} className={'widget surface size-'+fw+fh+(fw!==held.spot.w || fh!==held.spot.h?' other':'')}><Face id={held.id} w={fw} h={fh} food={food} train={train}/></div>{held.size && <span className="corner"/>}</div>}
    </>,root)}
  </>;
}
