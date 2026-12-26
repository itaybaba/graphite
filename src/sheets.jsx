import {useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Bookmark, ChevronDown, ChevronLeft, ChevronRight, Delete, Trash2, X, Plus, Minus} from 'lucide-react';
import {meals, macros, nutrients, dateOf, dayName, relative, shift, dateKey, weekDates, number, round, portionOf, recentFoods, calculate, isCalculation} from './log.js';
import {MicroEditor, MicroLink, OpenMicroPanel} from './micros.jsx';
import {SavedList} from './pages.jsx';

const titles = {goals:'Daily goals', add:'Quick Add', edit:'Edit entry', date:'Choose date'};
export function Sheet({kind,close,children,date,title=titles[kind],units}) {
  const dialog = useRef(null), pressed = useRef(null);
  const [panel,setPanel] = useState(null);
  function back() {
    const trigger = panel.trigger;
    setPanel(null);
    requestAnimationFrame(()=>trigger?.focus({preventScroll:true}));
  }
  const dismiss = panel?back:close;
  useLayoutEffect(()=>{
    const node = dialog.current;
    node.showModal();
    const first = node.querySelector('[data-start]');
    first?.focus({preventScroll:true});
    return ()=>node.close();
  },[]);
  return <dialog ref={dialog} aria-labelledby={panel||kind==='micros'?'micro-title':'sheet-title'}
    onCancel={e=>{
      e.preventDefault();
      // Back closes the number keyboard first, as it does with the phone's.
      const field = document.activeElement;
      if (field?.dataset.pad!=null) field.blur(); else dismiss();
    }} onPointerDown={e=>{pressed.current = e.target;}}
    // A press that began in the sheet, such as selecting text, may end outside of it.
    onClick={e=>{if(e.target===dialog.current && pressed.current===dialog.current)dismiss();}}>
    <OpenMicroPanel.Provider value={setPanel}>
      <div className="sheet" hidden={!!panel}>
        {kind!=='micros' && <div className="sheet-head"><h2 id="sheet-title">{title}</h2>
          {(kind==='add'||kind==='edit') && <span>{relative(date)}</span>}
          <button aria-label="Close" className="circle" onClick={close}><X size={20}/></button>
        </div>}
        {children}
      </div>
      {panel && <div className="sheet panel">
        <MicroEditor values={panel.values} perServing={panel.perServing} onCancel={back} units={units}
          onDone={next=>{panel.commit(next);back();}}/>
      </div>}
    </OpenMicroPanel.Provider>
  </dialog>;
}

export function Calendar({date,choose,log,weekStart}) {
  const [month,setMonth] = useState(()=>date.slice(0,7)+'-01');
  const logged = new Set(log.map(item=>item.date));
  const firstWeek = weekDates(month,weekStart);
  const start = firstWeek[0];
  const days = Array.from({length:42},(_,i)=>shift(start,i));
  const jump = n => {
    const d = dateOf(month);
    d.setMonth(d.getMonth()+n);
    setMonth(dateKey(d));
  };
  return <div className="sheet-scroll">
    <div className="calendar-head">
      <button aria-label="Previous month" onClick={()=>jump(-1)}><ChevronLeft size={20}/></button>
      <b aria-live="polite">{dayName(month,{month:'long',year:'numeric'})}</b>
      <button aria-label="Next month" onClick={()=>jump(1)}><ChevronRight size={20}/></button>
    </div>
    <div className="calendar">
      {firstWeek.map(d=><small key={d}>{dayName(d,{weekday:'short'}).slice(0,2)}</small>)}
      {days.slice(0,days[35].slice(0,7)===month.slice(0,7)?42:35).map(d=>
        <button key={d} aria-label={dayName(d,{dateStyle:'long'})+(logged.has(d)?', food logged':'')}
          className={(d.slice(0,7)===month.slice(0,7)?'':'outside ')+(logged.has(d)?'has-log':'')}
          aria-current={d===dateKey()?'date':undefined} aria-pressed={date===d} onClick={()=>choose(d)}>
          <span>{+d.slice(-2)}</span>
        </button>)}
    </div>
    <button className="primary" onClick={()=>choose(dateKey())}>Today</button>
  </div>;
}

const numericPattern = '([0-9]{1,5}([.,][0-9]{0,2})?|[.,][0-9]{1,2})';
const parse = value=>isCalculation(value)?calculate(value):Number(String(value).replace(',','.'));
const asNumbers = (values,keys)=>Object.fromEntries(keys.filter(k=>values[k]!=='' && values[k]!=null)
  .map(k=>[k,parse(values[k])]));
// The value is selected as a whole, so typing replaces it. An unfinished calculation is continued.
const focusValue = ({target})=>{
  if (/[-+−*×x/÷]\s*$/i.test(target.value)) target.setSelectionRange(target.value.length,target.value.length);
  else target.select();
};
const goalPattern = '[1-9][0-9]{0,4}';
const fits = (text,pattern)=>new RegExp('^(?:'+pattern+')$').test(text);
// Why a value cannot be used, or '' when it can. A calculation counts by its result.
function problem(name,value,goal) {
  const text = String(value??'').trim(), field = name.toLowerCase();
  if (value==null || value==='' || fits(text,goal?goalPattern:numericPattern)) return '';
  const sum = isCalculation(text)?calculate(text):null;
  if (Number.isNaN(sum)) return 'Finish the calculation for '+field+'.';
  if (sum!==null && fits(String(sum),goal?goalPattern:numericPattern)) return '';
  if (goal) return 'Use a whole number from 1 to 99,999 for '+field+'.';
  if (sum<0 || text.startsWith('-')) return 'Enter zero or more for '+field+'.';
  return 'Enter up to five digits and two decimal places for '+field+'.';
}

function Amount({name,values,set,required=false,goal=false,first=false}) {
  const unit = name==='Calories'?'kcal':'g';
  const input = useRef(null);
  const value = values[name]??'';
  useLayoutEffect(()=>{ input.current.setCustomValidity(problem(name,value,goal)); });
  // Leaving the field puts the result in it.
  function settle() {
    if (isCalculation(value) && !problem(name,value,goal)) set(now=>({...now,[name]:String(calculate(value))}));
  }
  return <label className={'field '+name}>
    <span>{macros.includes(name) && <i/>}{name}</span>
    <span className="input">
      <input type="text" name={name} aria-label={name+' ('+unit+')'} inputMode={goal?'numeric':ownKeyboard?'none':'decimal'} required={required}
        ref={input} data-pad={goal?undefined:''} onBlur={settle}
        value={value} autoComplete="off" placeholder={required?'0':'—'} data-start={first?'':undefined}
        enterKeyHint={first?'done':'next'} onFocus={focusValue}
        onChange={e=>set({...values,[name]:e.target.value})}/>
      <small>{unit}</small>
    </span>
  </label>;
}

// A wheel covers one food. A larger amount, or one off the step, can still be typed, and one already saved
// gets its own place in the wheel. The first place is a dash: not entered, which is not the same as 0.
const wheelMax = {Calories:2000, Protein:200, Carbs:300, Fat:150};
function wheelPlaces(max,step,extras) {
  const nums = [];
  for (let i=0; i*step<=max; i++) nums.push(round(i*step));
  for (const x of extras) if (!nums.includes(x)) nums.push(x);
  return [null,...nums.sort((a,b)=>a-b)];
}
const settles = typeof window!=='undefined' && 'onscrollend' in window;

// The detent: a tick each time a value passes the middle. The phone app gives a haptic tick, a browser a tiny
// vibration where it has one, and there is a soft click sound unless it is turned off in Settings. The sound is
// made the first time a wheel is touched, never before.
let audio = null, click = null, lastTick = -1e9;
function wakeSound() {
  try {
    if (!audio) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return;
      audio = new Context();
      const rate = audio.sampleRate, length = Math.round(rate*.012);
      click = audio.createBuffer(1,length,rate);
      const wave = click.getChannelData(0);
      for (let i=0; i<length; i++) { const t = i/rate; wave[i] = (.7*Math.sin(2*Math.PI*1150*t)+.3*(Math.random()*2-1))*Math.exp(-t*700); }
    }
    if (audio.state==='suspended') audio.resume().catch(()=>{});
  } catch { /* no sound then */ }
}
function tick(sound) {
  const now = performance.now();
  // A fast flick purrs instead of buzzing: at most about 30 ticks a second.
  if (now-lastTick<33) return;
  lastTick = now;
  try {
    if (globalThis.GraphiteNative?.tick) globalThis.GraphiteNative.tick();
    else navigator.vibrate?.(4);
  } catch { /* no vibration then */ }
  if (sound && audio?.state==='running') {
    try {
      const source = audio.createBufferSource(), gain = audio.createGain();
      source.buffer = click;
      gain.gain.value = .09;
      source.connect(gain).connect(audio.destination);
      source.start();
    } catch { /* no sound then */ }
  }
}

function Wheel({name,values,set,step,sound=false,first=false}) {
  const unit = name==='Calories'?'kcal':'g';
  const max = wheelMax[name];
  const required = name==='Calories';
  const raw = values[name];
  const empty = raw==null || raw==='';
  const amount = parse(raw);
  const known = !empty && Number.isFinite(amount) && amount>=0;
  // A value that is not on the wheel (an entry made before the wheels were turned on, or with another step) gets its
  // own place, and keeps it while the editor is open so nothing shifts under the finger.
  const extras = useRef(new Set());
  if (known) extras.current.add(amount);
  const key = [...extras.current].sort((a,b)=>a-b).join();
  const places = useMemo(()=>wheelPlaces(max,step,extras.current),[max,step,key]);
  const at = empty ? 0 : known ? places.indexOf(amount) : -1;
  const id = useId();
  const scroller = useRef(null);
  // row: the height of one value, measured when the wheel is placed or resized, so scrolling reads no layout.
  // tickAt: the value in the middle the last time it was checked. settled: the value last saved.
  const state = useRef({row:0,tickAt:-1,settled:null,target:-1,timer:0,drag:null,touching:false});
  const indexAt = top=>{ const h = state.current.row; return h ? Math.max(0,Math.min(places.length-1,Math.round(top/h))) : state.current.settled ?? 0; };
  const indexNow = ()=>indexAt(scroller.current.scrollTop);
  function commit() {
    const s = state.current;
    if (s.drag || !s.row) return;
    const i = indexNow();
    s.target = -1;
    scroller.current.classList.remove('moving');
    if (i===s.settled) return;
    s.settled = i;
    const text = places[i]===null ? '' : String(places[i]);
    set(v=>String(v[name]??'')===text?v:{...v,[name]:text});
  }
  // The number of a tap counts at once, before the wheel has turned to it.
  function pick(i) {
    const s = state.current;
    s.target = indexNow()===i?-1:i;
    s.settled = i;
    go(i);
    const text = places[i]===null ? '' : String(places[i]);
    set(v=>String(v[name]??'')===text?v:{...v,[name]:text});
  }
  function go(i,smooth=true) {
    i = Math.max(0,Math.min(places.length-1,i));
    const reduce = document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.current.scrollTo({top:i*state.current.row,behavior:smooth && !reduce?'smooth':'auto'});
  }
  // The wheel follows the value when it changes from outside: on opening, or a wheel that comes into
  // view. This placing never ticks.
  function place() {
    const s = state.current;
    s.row = scroller.current.firstChild.offsetHeight;
    if (at<0 || !s.row) return;
    // On its way there after a tap.
    if (s.target===at && indexNow()!==at) return;
    s.settled = at;
    s.tickAt = at;
    if (indexNow()!==at) scroller.current.scrollTop = at*s.row;
  }
  useLayoutEffect(place,[at,places]);
  // Set up once, so a pending pause survives re-renders. The handlers always call this render's functions.
  const live = useRef(null);
  live.current = {commit,go,place,indexNow,sound};
  useEffect(()=>{
    const node = scroller.current;
    const s = state.current;
    const call = name=>(...a)=>live.current[name](...a);
    const commit = call('commit'), go = call('go'), indexNow = call('indexNow');
    // A wheel inside a hidden part of the form (a picked food before "Nutrition per serving" opens) is placed when it shows.
    const watch = new ResizeObserver(call('place'));
    watch.observe(node);
    // The browser snaps and says when it is done (scrollend). A pause stands in where scrollend is missing, and as a
    // safety net when it never comes: only then, with nothing moving and no finger down, a wheel left between two
    // values is brought onto the nearest one. A wheel the browser is still moving sends scroll events, which keep
    // pushing the pause back, so the two never fight.
    function rest() {
      if (s.touching || s.drag) return;
      if (s.row && Math.abs(node.scrollTop-indexNow()*s.row)>1) go(indexNow());
      else commit();
    }
    const later = ()=>{ clearTimeout(s.timer); s.timer = setTimeout(rest,settles?500:150); };
    function moved() {
      const i = indexNow();
      if (s.row && Math.abs(node.scrollTop-s.settled*s.row)>1) node.classList.add('moving');
      if (i!==s.tickAt) { s.tickAt = i; tick(live.current.sound); }
      later();
    }
    function ended() { clearTimeout(s.timer); commit(); }
    const down = ()=>{ s.touching = true; s.target = -1; if (live.current.sound) wakeSound(); };
    const up = ()=>{ s.touching = false; if (live.current.sound) wakeSound(); later(); };
    node.addEventListener('scroll',moved,{passive:true});
    node.addEventListener('touchstart',down,{passive:true});
    node.addEventListener('touchend',up,{passive:true});
    node.addEventListener('touchcancel',up,{passive:true});
    if (settles) node.addEventListener('scrollend',ended);
    return ()=>{
      watch.disconnect();
      node.removeEventListener('scroll',moved); node.removeEventListener('scrollend',ended);
      node.removeEventListener('touchstart',down); node.removeEventListener('touchend',up); node.removeEventListener('touchcancel',up);
      clearTimeout(s.timer);
    };
  },[]);
  return <div className={'wheel-field '+(required?'main':name)}>
    <div className="wheel-label" id={id+'label'}>{!required && <i aria-hidden="true"/>}{name}<small>{unit}</small></div>
    <div className="wheel">
      <div className="wheel-scroll" ref={scroller} tabIndex={0} role="spinbutton" data-start={first?'':undefined}
        aria-labelledby={id+'label'} aria-valuemin={0} aria-valuemax={max} aria-valuenow={known?amount:undefined}
        aria-valuetext={known?number(amount)+' '+unit:empty?'Not entered':raw} aria-required={required || undefined}
        onKeyDown={e=>{
          const i = indexNow();
          const to = {ArrowUp:i+1,ArrowDown:i-1,PageUp:i+10,PageDown:i-10,Home:0,End:places.length-1}[e.key];
          if (to!==undefined) { e.preventDefault(); go(to); }
        }}
        onClick={e=>{
          const item = e.target.closest('.wheel-item');
          if (!item || state.current.dragged) return;
          pick(+item.dataset.i);
        }}
        // A mouse drags the numbers too. Touch and the mouse wheel use the browser's own scrolling.
        onPointerDown={e=>{
          const s = state.current;
          s.dragged = false;
          if (sound) wakeSound();
          if (e.pointerType!=='mouse' || e.button!==0) return;
          e.preventDefault();
          e.currentTarget.focus({preventScroll:true});
          s.drag = {id:e.pointerId,y:e.clientY,top:e.currentTarget.scrollTop};
        }}
        onPointerMove={e=>{
          const s = state.current, d = s.drag;
          if (d?.id!==e.pointerId) return;
          if (!s.dragged && Math.abs(e.clientY-d.y)<4) return;
          if (!s.dragged) { s.dragged = true; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('dragging'); }
          e.currentTarget.scrollTop = d.top-(e.clientY-d.y);
        }}
        onPointerUp={e=>{
          const s = state.current, d = s.drag;
          if (d?.id!==e.pointerId) return;
          s.drag = null;
          if (!s.dragged) return;
          e.currentTarget.classList.remove('dragging');
          go(indexNow(),false);
          commit();
        }}>
        {places.map((v,i)=><div key={v===null?'none':v} className="wheel-item" data-i={i} aria-hidden="true">{v===null?'—':number(v)}</div>)}
      </div>
      {/* Carries the value for the form's checks. Nothing is typed here: the wheel is the only way in. */}
      <input className="wheel-input" type="text" name={name} required={required} value={raw??''} pattern={numericPattern}
        tabIndex={-1} aria-hidden="true" inputMode="none" autoComplete="off" onChange={()=>{}}/>
    </div>
  </div>;
}

function ActionRow({error,submitText,remove,total}) {
  return <div className="sheet-footer">
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="submit-row">
      {remove && <button type="button" className="remove" aria-label="Delete entry" onClick={remove}><Trash2 size={20}/></button>}
      <button className="primary" aria-label={submitText} aria-describedby={Number.isFinite(total)?'serving-total':undefined}>
        {submitText}{Number.isFinite(total) && <span id="serving-total" aria-live="polite">· {number(total)} kcal</span>}
      </button>
    </div>
  </div>;
}

// The app's own number keyboard for calories and macros. It slides up from the bottom of the screen in place of the
// phone's, over everything, and the sheet moves up to stand on it. A computer has real keys and never
// shows it, and an old browser that cannot show it uses the phone's.
const ownKeyboard = typeof HTMLElement!=='undefined' && 'showPopover' in HTMLElement.prototype && matchMedia('(pointer:coarse)').matches;
const padKeys = ['1','2','3','back','4','5','6','+','7','8','9','−','.','0','next'];
const padNames = {'+':'Plus', '−':'Minus', '.':'Decimal point', back:'Delete digit'};
function Keyboard() {
  const pad = useRef(null), dot = useRef(null);
  const [field,setField] = useState(null);
  useLayoutEffect(()=>{
    const form = pad.current.closest('form');
    let timer = 0, down = false;
    const look = ()=>{
      const now = document.activeElement;
      const next = form.contains(now) && now.dataset.pad!=null ? now : null;
      if (next || !down) setField(next);
    };
    // The keyboard moves the sheet, so it comes and goes only after the tap that moved the focus has landed.
    const later = ()=>{ clearTimeout(timer); timer = setTimeout(look,60); };
    const press = ()=>{ down = true; }, lift = ()=>{ down = false; later(); };
    const events = [[form,'focusin',later],[form,'focusout',later],[window,'pointerdown',press],[window,'pointerup',lift],[window,'pointercancel',lift]];
    events.forEach(([on,name,run])=>on.addEventListener(name,run,true));
    look();
    return ()=>{ clearTimeout(timer); events.forEach(([on,name,run])=>on.removeEventListener(name,run,true)); };
  },[]);
  const shown = !!field;
  useLayoutEffect(()=>{
    if (!shown) return;
    const keys = pad.current, sheet = keys.closest('dialog');
    keys.showPopover();
    sheet.style.setProperty('--keys',innerHeight-keys.offsetTop+'px');
    return ()=>{ sheet.style.removeProperty('--keys'); if (keys.isConnected) keys.hidePopover(); };
  },[shown]);
  useLayoutEffect(()=>{ field?.scrollIntoView({block:'nearest'}); },[field]);
  const after = input=>{ const all = [...input.form.querySelectorAll('[data-pad]')]; return all[all.indexOf(input)+1]; };
  function press(key) {
    // The field in use right now: after a quick Next it is already another one than the last drawn.
    const field = document.activeElement;
    if (field?.dataset.pad==null) return;
    if (key==='next') { const next = after(field); if (next) next.focus(); else field.blur(); return; }
    let {value, selectionStart:start, selectionEnd:end} = field;
    // Two quick taps on the point are a ×, put where the first tap was, as if that one had not typed a point.
    const at = performance.now(), last = dot.current, twice = key==='.' && last?.field===field && at-last.at<500;
    dot.current = key==='.' && !twice ? {field,value,start,end,at} : null;
    if (twice) { ({value,start,end} = last); key = '×'; }
    const sign = key==='+' || key==='−' || key==='×';
    // The whole value is selected when a field is entered. A sign then adds to it and does not replace it.
    if (sign && start===0 && end===value.length) start = end;
    const before = value.slice(0,start);
    if (key==='back') { if (start===end) start = Math.max(0,start-1); }
    else if (sign) { if (!before) return; if (/[+−×]$/.test(before) || twice && /\d[.,]$/.test(before)) start--; }
    else if (key==='.' && /[.,]\d*$/.test(before)) return;
    if (key==='×') field.setRangeText(value,0,field.value.length);
    field.setRangeText(key==='back'?'':key,start,end,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  return <div className="keyboard" ref={pad} popover="manual" role="group" aria-label="Number keyboard" onMouseDown={e=>e.preventDefault()}>
    {padKeys.map(key=><button key={key} type="button" tabIndex={-1} data-key={key} aria-label={padNames[key]}
      onPointerDown={e=>{ e.preventDefault(); if (e.button===0) press(key); }} onClick={e=>{ if (!e.detail) press(key); }}>
      {key==='back'?<Delete size={20}/>:key==='next'?(field && !after(field)?'Done':'Next'):key}
    </button>)}
  </div>;
}

function validate(form,setError,goal=false) {
  const invalid = form.querySelector('input:invalid');
  if(!invalid) return true;
  const name = invalid.name;
  const message = name==='Food name'?'Enter a name to save this food.':
    name==='Servings'?'Enter 0.01 to 100 servings.':
    invalid.validity.customError?invalid.validationMessage:
    goal?problem(name,'0',true):
    invalid.validity.valueMissing?'Enter the calories for this food.':
    problem(name,'?');
  setError(message);
  // A wheel's value is turned, not typed, so the wheel takes the focus.
  (invalid.closest('.wheel')?.querySelector('.wheel-scroll') || invalid).focus();
  invalid.scrollIntoView({block:'nearest'});
  return false;
}

export function Goals({goals,save}) {
  const [values,set] = useState(goals);
  const [error,setError] = useState('');
  function apply(e) {
    e.preventDefault();
    if (validate(e.currentTarget,setError,true)) save(asNumbers(values,['Calories',...macros]));
  }
  return <form onSubmit={apply} noValidate onInput={()=>setError('')}>
    <div className="sheet-scroll goal-fields">
      {['Calories',...macros].map(name=><Amount key={name} name={name} values={values} set={set} goal required/>)}
    </div>
    <ActionRow error={error} submitText="Save goals"/>
  </form>;
}

function Servings({amount,change,calories}) {
  const qty = parse(amount);
  const step = delta=>change(String(Math.max(.5,Math.min(100,round((qty||0)+delta)))));
  return <div className="servings">
    <div><b>Servings</b><small>{number(calories)} kcal each</small></div>
    <div className="quantity">
      <button type="button" onClick={()=>step(-.5)} aria-label="Decrease servings" disabled={qty<=.5}><Minus size={18}/></button>
      <span className="serving-input"><input name="Servings" aria-label="Servings" inputMode="decimal" value={amount} onFocus={focusValue}
        onChange={e=>change(e.target.value)} required autoComplete="off" pattern={numericPattern}/></span>
      <button type="button" onClick={()=>step(.5)} aria-label="Increase servings" disabled={qty>=100}><Plus size={18}/></button>
    </div>
  </div>;
}

function FoodFields({values,set,first,nameRequired,perServing,sliders}) {
  const name = <label className="field">
    <span>Food name</span>
    <span className="input"><input type="text" autoComplete="off" spellCheck="false" autoCapitalize="sentences"
      placeholder={nameRequired?'Name':undefined} required={nameRequired} name="Food name"
      aria-label="Food name" pattern={nameRequired?'.*\\S.*':undefined}
      maxLength={100} value={values.name||''} onChange={e=>set({...values,name:e.target.value})}/></span>
  </label>;
  if (sliders) return <>
    <div className="wheel-name">{name}</div>
    <div className="wheels">
      <Wheel name="Calories" values={values} set={set} step={sliders.kcal} sound={sliders.sound} first={first}/>
      {macros.map(k=><Wheel key={k} name={k} values={values} set={set} step={sliders.g} sound={sliders.sound}/>)}
    </div>
    <MicroLink values={values} set={set} perServing={perServing}/>
  </>;
  return <>
    <div className="name-cal">
      <Amount name="Calories" set={set} values={values} required first={first}/>
      {name}
    </div>
    <div className="macro-fields">
      {macros.map(k=><Amount key={k} name={k} values={values} set={set}/>)}
    </div>
    <MicroLink values={values} set={set} perServing={perServing}/>
  </>;
}

function PortionPreview({values,qty}) {
  return <div className="portion-preview" aria-label="Macros for this portion">
    {macros.map(key=>{
      const amount = parse(values[key])*qty;
      const known = values[key]!=='' && Number.isFinite(amount) && amount>=0 && qty>0;
      return <div className={key} key={key}>
        <div className="macro-name"><i/>{key}</div>
        <b>{known ? number(round(amount))+' g' : '—'}</b>
      </div>;
    })}
  </div>;
}

export function Editor({kind,item,source:from='New food',meal:initialMeal,saved,log,showRecent,sliders,submit,remove,forget}) {
  const editing = kind==='edit';
  const recent = kind==='add' && showRecent?recentFoods(log):[];
  const [meal,setMeal] = useState(item?.meal||initialMeal);
  const [values,set] = useState(item?.perServing?{...item.perServing,name:item.name}:item||{});
  const [amount,setAmount] = useState(String(item?.servings||1));
  const [bookmark,toggle] = useState(false);
  const [source,setSource] = useState(from);
  const [picked,pick] = useState(kind==='add' && item?'Saved foods':'');
  const [adjust,setAdjust] = useState(false);
  // The saved food that was picked, and what to do with a saved one of this name: put the new numbers in it, or keep both.
  const [chosen,setChosen] = useState(kind==='add' && item?item:null);
  const [both,setBoth] = useState(false);
  const draft = useRef(null), told = useRef(false), waiting = useRef(false);
  const [error,setError] = useState('');
  const options = ['New food'];
  if (kind==='add' && saved.length) options.push('Saved foods');
  if (recent.length) options.push('Recent');
  const picking = source!=='New food' && !picked;
  const portion = picked || editing;
  const fields = useRef(null);
  const qty = parse(amount);
  const several = portion || qty!==1;
  const per = parse(values.Calories);
  const total = qty>0 && qty<=100 && per>=0 && values.Calories!=='' ? round(qty*per) : null;
  const numbers = asNumbers(values,nutrients), called = (values.name||'').trim();
  const differs = f=>nutrients.some(k=>(f[k]??undefined)!==numbers[k]);
  const own = picked==='Saved foods' && chosen && saved.find(f=>f.id===chosen.id);
  const changed = own && (differs(own.perServing||own) || own.name!==called);
  const twin = !picked && bookmark && called && !saved.some(f=>f.name.toLowerCase()===called.toLowerCase() && !differs(f))
    && saved.find(f=>f.name.toLowerCase()===called.toLowerCase());
  const submitText = editing?'Save changes':'Add to '+meal;

  function switchSource(next) {
    if (picked) {
      set(draft.current?.values || {});
      setAmount(draft.current?.amount || '1');
      pick('');
      setChosen(null);
      toggle(draft.current?.bookmark || false);
      setAdjust(false);
    }
    setSource(next);
    setError('');
    if(fields.current) fields.current.scrollTop=0;
  }
  function chooseFood(food) {
    draft.current={values,bookmark,amount};
    setChosen(food);
    set(food.perServing?{...food.perServing,name:food.name}:food);
    setAmount(String(food.servings||1));
    pick(source);
    toggle(false);
    setAdjust(false);
    setError('');
    if(fields.current) fields.current.scrollTop=0;
  }
  function change(n) {
    setAmount(n);
    setError('');
  }
  function apply(e) {
    e.preventDefault();
    const form = e.currentTarget, turning = ()=>form.isConnected && form.querySelector('.wheel-scroll.moving');
    if (picking || waiting.current) return;
    // A wheel that still turns first comes to rest, so what is saved is what it shows then.
    if (turning()) {
      const since = performance.now();
      waiting.current = true;
      const wait = ()=>{
        if (turning() && performance.now()-since<4000) return requestAnimationFrame(wait);
        waiting.current = false;
        if (form.isConnected && !turning()) form.requestSubmit();
      };
      requestAnimationFrame(wait);
      return;
    }
    if (!validate(form,setError)) return;
    if (!(qty>=.01 && qty<=100)) {
      setError('Enter 0.01 to 100 servings.');
      form.elements.namedItem('Servings').focus();
      return;
    }
    const base = {name:values.name?.trim()||'Quick add',...asNumbers(values,nutrients)};
    const said = submit({food:several?portionOf(base,qty):base,meal,bookmark,base,replace:own?own.id:!both && twin?twin.id:null,sure:told.current});
    if (said) { told.current = true; setError(said); }
  }
  return <form onSubmit={apply} noValidate onInput={()=>{setError('');told.current = false;}}>
    <div className="sheet-scroll" ref={fields}>
      <div className="segmented meals-choice" role="group" aria-label="Meal">
        {meals.map(m=><button key={m} type="button" aria-pressed={meal===m} onClick={()=>setMeal(m)}>{m}</button>)}
      </div>
      {picked ? <div className="source-return">
        <button type="button" onClick={()=>switchSource(picked)}><ChevronLeft size={16}/>{picked}</button>
        <button type="button" onClick={()=>switchSource('New food')}>{draft.current && (draft.current.values.name || draft.current.values.Calories)?'Resume entry':'New food'}</button>
      </div> : options.length>1 && <div className="sources" role="group" aria-label="Choose food">
        {options.map(opt=><button key={opt} type="button" aria-pressed={source===opt} onClick={()=>switchSource(opt)}>{opt}</button>)}
      </div>}
      {picking ? <SavedList key={source} saved={source==='Recent'?recent:saved} choose={chooseFood}
        meal={meal} recent={source==='Recent'} add={food=>submit({food:portionOf(food,food.servings||1),meal})}/> :
        <>
          {picked && <div className="chosen-name" dir="auto">{values.name||'Quick add'}</div>}
          {portion && <Servings amount={amount} change={change} calories={Number.isFinite(per)&&per>0?per:0}/>}
          {picked ? <>
            <PortionPreview values={values} qty={qty}/>
            <button type="button" className="disclosure" aria-expanded={adjust} onClick={e=>{
              if (adjust && !validate(e.currentTarget.form,setError)) return;
              setAdjust(!adjust);
            }}>Nutrition per serving<ChevronDown className="chevron" size={18}/></button>
          </> : portion && <div className="per-serving">Per serving</div>}
          <div hidden={!!picked&&!adjust}>
            <FoodFields values={values} set={set} first={kind==='add'&&!item&&!picked} nameRequired={bookmark}
              perServing={!!several} sliders={sliders}/>
          </div>
          {!portion && <Servings amount={amount} change={change} calories={Number.isFinite(per)&&per>0?per:0}/>}
          {own && changed && <button className="bookmark-toggle" type="button" aria-pressed={bookmark} onClick={()=>toggle(!bookmark)}>
            <Bookmark size={18} fill={bookmark?'currentColor':'none'}/>Update saved food
            <span className="check"/>
          </button>}
          {own && <button type="button" className="disclosure forget" onClick={()=>forget(own.id)}>Remove from my foods</button>}
          {!picked && <button className="bookmark-toggle" type="button" aria-pressed={bookmark} onClick={()=>{toggle(!bookmark);setError('');}}>
            <Bookmark size={18} fill={bookmark?'currentColor':'none'}/>Save to my foods
            <span className="check"/>
          </button>}
          {twin && <div className="segmented twin" role="group" aria-label={'You already have '+twin.name}>
            <button type="button" aria-pressed={!both} onClick={()=>setBoth(false)}>Update saved food</button>
            <button type="button" aria-pressed={both} onClick={()=>setBoth(true)}>Save as new</button>
          </div>}
        </>}
    </div>
    {!picking && <ActionRow error={error} submitText={submitText} remove={editing?remove:null} total={several?total:null}/>}
    {ownKeyboard && !picking && !sliders && <Keyboard/>}
  </form>;
}
