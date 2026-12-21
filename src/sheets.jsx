import {useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Bookmark, ChevronDown, ChevronLeft, ChevronRight, Trash2, X, Plus, Minus} from 'lucide-react';
import {meals, macros, nutrients, dateOf, dayName, relative, shift, dateKey, weekDates, number, round, portionOf, recentFoods} from './log.js';
import {MicroEditor, MicroLink, OpenMicroPanel} from './micros.jsx';
import {SavedList} from './pages.jsx';

const titles = {goals:'Daily goals', add:'Quick Add', edit:'Edit entry', favorite:'Edit saved food', save:'Save a food', date:'Choose date'};
export function Sheet({kind,close,children,date,title=titles[kind],units}) {
  const dialog = useRef(null);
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
    onCancel={e=>{e.preventDefault();dismiss();}} onClick={e=>{if(e.target===dialog.current)dismiss();}}>
    <OpenMicroPanel.Provider value={setPanel}>
      <div className="sheet" hidden={!!panel}>
        {kind!=='micros' && <div className="sheet-head"><h2 id="sheet-title">{title}</h2>
          {(kind==='add'||kind==='edit') && <span>{relative(date)}</span>}
          <button aria-label="Close" className="circle" onClick={close}><X size={20}/></button>
        </div>}
        {children}
      </div>
      {panel && <div className="sheet">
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
const parse = value=>Number(String(value).replace(',','.'));
const asNumbers = (values,keys)=>Object.fromEntries(keys.filter(k=>values[k]!=='' && values[k]!=null)
  .map(k=>[k,parse(values[k])]));
const focusValue = e=>e.target.select();

function Amount({name,values,set,required=false,goal=false,first=false}) {
  const unit = name==='Calories'?'kcal':'g';
  return <label className={'field '+name}>
    <span>{macros.includes(name) && <i/>}{name}</span>
    <span className="input">
      <input type="text" name={name} aria-label={name+' ('+unit+')'} inputMode={goal?'numeric':'decimal'} required={required}
        value={values[name]??''} autoComplete="off" placeholder={required?'0':'—'} data-start={first?'':undefined}
        enterKeyHint={first?'done':'next'} onFocus={focusValue} pattern={goal?'[1-9][0-9]{0,4}':numericPattern}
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
function Wheel({name,values,set,step,first=false}) {
  const unit = name==='Calories'?'kcal':'g';
  const max = wheelMax[name];
  const required = name==='Calories';
  const raw = values[name];
  const empty = raw==null || raw==='';
  const amount = parse(raw);
  const known = !empty && Number.isFinite(amount) && amount>=0;
  // A value that is not on the wheel gets its own place, and keeps it while the editor is open so nothing shifts
  // under the finger. While a number is being typed it waits for the typing to end.
  const extras = useRef(new Set());
  const typing = useRef(false);
  const [,refresh] = useState(0);
  if (known && !typing.current) extras.current.add(amount);
  const key = [...extras.current].sort((a,b)=>a-b).join();
  const places = useMemo(()=>wheelPlaces(max,step,extras.current),[max,step,key]);
  const at = empty ? 0 : known ? places.indexOf(amount) : -1;
  const id = useId();
  const scroller = useRef(null);
  const input = useRef(null);
  const state = useRef({shown:-1,settled:null,timer:0,drag:null});
  const row = ()=>scroller.current.firstChild.offsetHeight;
  const indexNow = ()=>{ const h = row(); return h ? Math.max(0,Math.min(places.length-1,Math.round(scroller.current.scrollTop/h))) : state.current.settled ?? 0; };
  function mark(i) {
    const s = state.current, items = scroller.current.children;
    if (s.shown===i) return;
    items[s.shown]?.classList.remove('on');
    items[i]?.classList.add('on');
    s.shown = i;
  }
  function commit() {
    const s = state.current;
    if (s.drag || !row()) return;
    const i = indexNow();
    if (i===s.settled) return;
    s.settled = i;
    const text = places[i]===null ? '' : String(places[i]);
    set(v=>String(v[name]??'')===text?v:{...v,[name]:text});
  }
  function go(i,smooth=true) {
    i = Math.max(0,Math.min(places.length-1,i));
    const reduce = document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.current.scrollTo({top:i*row(),behavior:smooth && !reduce?'smooth':'auto'});
  }
  // The wheel follows the value when it changes from outside: on opening, after typing, or a moved place.
  function place() {
    if (at<0 || !row()) return;
    state.current.settled = at;
    if (indexNow()!==at) scroller.current.scrollTop = at*row();
    mark(at);
  }
  useLayoutEffect(place,[at,places]);
  // A wheel inside a hidden part of the form (a picked food before "Nutrition per serving" opens) is placed when it shows.
  const placeLater = useRef(place);
  placeLater.current = place;
  useEffect(()=>{
    const watch = new ResizeObserver(()=>placeLater.current());
    watch.observe(scroller.current);
    return ()=>watch.disconnect();
  },[]);
  // Set up once, so a pending pause survives re-renders. The handlers always call this render's functions.
  const live = useRef(null);
  live.current = {commit,go,mark,indexNow,row};
  useEffect(()=>{
    const node = scroller.current;
    const s = state.current;
    const commit = ()=>live.current.commit();
    const go = i=>live.current.go(i);
    const mark = i=>live.current.mark(i);
    const indexNow = ()=>live.current.indexNow();
    const row = ()=>live.current.row();
    // The value is taken when scrolling ends. Without scrollend, or if it never comes, a pause does the same,
    // and a wheel that was left between two values is first brought onto the nearest one.
    function rest() {
      if (s.touching || s.drag) return;
      const h = row();
      if (h && Math.abs(node.scrollTop-indexNow()*h)>1) go(indexNow());
      else commit();
    }
    function moved() {
      mark(indexNow());
      clearTimeout(s.timer);
      s.timer = setTimeout(rest,settles?400:150);
    }
    const down = ()=>{ s.touching = true; };
    const up = ()=>{ s.touching = false; clearTimeout(s.timer); s.timer = setTimeout(rest,settles?400:150); };
    node.addEventListener('scroll',moved,{passive:true});
    node.addEventListener('touchstart',down,{passive:true});
    node.addEventListener('touchend',up,{passive:true});
    node.addEventListener('touchcancel',up,{passive:true});
    if (settles) node.addEventListener('scrollend',commit);
    return ()=>{
      node.removeEventListener('scroll',moved); node.removeEventListener('scrollend',commit);
      node.removeEventListener('touchstart',down); node.removeEventListener('touchend',up); node.removeEventListener('touchcancel',up);
      clearTimeout(s.timer);
    };
  },[]);
  return <div className="wheel-field">
    <div className="wheel-label" id={id+'label'}>{name}<small>{unit}</small></div>
    <div className="wheel">
      <span className="wheel-band" aria-hidden="true"/>
      <div className="wheel-scroll" ref={scroller} tabIndex={0} role="spinbutton" data-start={first?'':undefined}
        aria-labelledby={id+'label'} aria-valuemin={0} aria-valuemax={max} aria-valuenow={known?amount:undefined}
        aria-valuetext={known?number(amount)+' '+unit:empty?'Not entered':raw} aria-required={required || undefined}
        onKeyDown={e=>{
          const i = indexNow();
          const to = {ArrowUp:i+1,ArrowDown:i-1,PageUp:i+10,PageDown:i-10,Home:0,End:places.length-1}[e.key];
          if (to!==undefined) { e.preventDefault(); go(to); }
          else if (e.key==='Enter') { e.preventDefault(); input.current.focus(); }
        }}
        onClick={e=>{
          const item = e.target.closest('.wheel-item');
          if (!item || state.current.dragged) return;
          const i = +item.dataset.i;
          if (i===indexNow()) input.current.focus(); else go(i);
        }}
        // A mouse drags the numbers too. Touch and the mouse wheel use the browser's own scrolling.
        onPointerDown={e=>{
          state.current.dragged = false;
          if (e.pointerType!=='mouse' || e.button!==0) return;
          e.preventDefault();
          e.currentTarget.focus({preventScroll:true});
          state.current.drag = {id:e.pointerId,y:e.clientY,top:e.currentTarget.scrollTop};
        }}
        onPointerMove={e=>{
          const d = state.current.drag;
          if (d?.id!==e.pointerId) return;
          if (!state.current.dragged && Math.abs(e.clientY-d.y)<4) return;
          if (!state.current.dragged) { state.current.dragged = true; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('dragging'); }
          e.currentTarget.scrollTop = d.top-(e.clientY-d.y);
        }}
        onPointerUp={e=>{
          const d = state.current.drag;
          if (d?.id!==e.pointerId) return;
          state.current.drag = null;
          if (!state.current.dragged) return;
          e.currentTarget.classList.remove('dragging');
          const i = indexNow();
          go(i,false);
          commit();
        }}>
        {places.map((v,i)=><div key={v===null?'none':v} className="wheel-item" data-i={i} aria-hidden="true">{v===null?'—':number(v)}</div>)}
      </div>
      <input ref={input} className="wheel-input" type="text" name={name} aria-label={name+' ('+unit+'), exact amount'} inputMode="decimal"
        required={required} value={raw??''} autoComplete="off" placeholder="—" enterKeyHint="done" pattern={numericPattern}
        onFocus={e=>{typing.current = true; focusValue(e);}} onBlur={()=>{typing.current = false; refresh(n=>n+1);}} onKeyDown={e=>{ if (e.key==='Enter') { e.preventDefault(); scroller.current.focus({preventScroll:true}); } }}
        onChange={e=>set(v=>({...v,[name]:e.target.value}))}/>
    </div>
  </div>;
}

function ActionRow({error,submitText,remove,library,total}) {
  return <div className="sheet-footer">
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="submit-row">
      {remove && <button type="button" className="remove" aria-label={library?'Remove saved food':'Delete entry'} onClick={remove}><Trash2 size={20}/></button>}
      <button className="primary" aria-label={submitText} aria-describedby={Number.isFinite(total)?'serving-total':undefined}>
        {submitText}{Number.isFinite(total) && <span id="serving-total" aria-live="polite">· {number(total)} kcal</span>}
      </button>
    </div>
  </div>;
}

function validate(form,setError,goal=false) {
  const invalid = form.querySelector('input:invalid');
  if(!invalid) return true;
  const name = invalid.name;
  const message = name==='Food name'?'Enter a name to save this food.':
    name==='Servings'?'Enter 0.01 to 100 servings.':
    goal?'Use a whole number from 1 to 99,999 for '+name.toLowerCase()+'.':
    invalid.validity.valueMissing?'Enter the calories for this food.':
    invalid.value.startsWith('-')?'Enter zero or more for '+name.toLowerCase()+'.':
    'Enter up to five digits and two decimal places for '+name.toLowerCase()+'.';
  setError(message);
  invalid.focus();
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
      placeholder={nameRequired?'Name':'Optional'} required={nameRequired} name="Food name"
      aria-label="Food name" pattern={nameRequired?'.*\\S.*':undefined}
      maxLength={100} value={values.name||''} onChange={e=>set({...values,name:e.target.value})}/></span>
  </label>;
  if (sliders) return <>
    <div className="wheel-name">{name}</div>
    <div className="wheels">
      <Wheel name="Calories" values={values} set={set} step={sliders.kcal} first={first}/>
      {macros.map(k=><Wheel key={k} name={k} values={values} set={set} step={sliders.g}/>)}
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

export function Editor({kind,item,meal:initialMeal,saved,log,showRecent,sliders,submit,remove}) {
  const library = kind==='save'||kind==='favorite';
  const editing = kind==='edit'||kind==='favorite';
  const recent = kind==='add' && showRecent?recentFoods(log):[];
  const [meal,setMeal] = useState(item?.meal||initialMeal);
  const [values,set] = useState(item?.perServing?{...item.perServing,name:item.name}:item||{});
  const [amount,setAmount] = useState(String(item?.servings||1));
  const [bookmark,toggle] = useState(false);
  const [source,setSource] = useState('New food');
  const [picked,pick] = useState(kind==='add' && item?'Saved foods':'');
  const [adjust,setAdjust] = useState(false);
  const draft = useRef(null);
  const [error,setError] = useState('');
  const options = ['New food'];
  if (kind==='add' && saved.length) options.push('Saved foods');
  if (recent.length) options.push('Recent');
  const picking = source!=='New food' && !picked;
  const portion = !library && (picked || editing);
  const nameRequired = library||bookmark;
  const fields = useRef(null);
  const qty = parse(amount);
  const per = parse(values.Calories);
  const total = qty>0 && qty<=100 && per>=0 && values.Calories!=='' ? round(qty*per) : null;
  const submitText = editing?'Save changes':library?'Save food':'Add to '+meal;

  function switchSource(next) {
    if (picked) {
      set(draft.current?.values || {});
      setAmount('1');
      pick('');
      toggle(draft.current?.bookmark || false);
      setAdjust(false);
    }
    setSource(next);
    setError('');
    if(fields.current) fields.current.scrollTop=0;
  }
  function chooseFood(food) {
    draft.current={values,bookmark};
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
    if(picking || !validate(e.currentTarget,setError)) return;
    if (portion && !(qty>=.01 && qty<=100)) {
      setError('Enter 0.01 to 100 servings.');
      e.currentTarget.elements.namedItem('Servings').focus();
      return;
    }
    const base = {name:values.name?.trim()||'Quick add',...asNumbers(values,nutrients)};
    submit({food:portion?portionOf(base,qty):base,meal,bookmark,base});
  }
  return <form onSubmit={apply} noValidate onInput={()=>setError('')}>
    <div className="sheet-scroll" ref={fields}>
      {!library && <div className="segmented meals-choice" role="group" aria-label="Meal">
        {meals.map(m=><button key={m} type="button" aria-pressed={meal===m} onClick={()=>setMeal(m)}>{m}</button>)}
      </div>}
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
            <FoodFields values={values} set={set} first={kind==='add'&&!item&&!picked} nameRequired={nameRequired}
              perServing={!!portion||library} sliders={sliders}/>
          </div>
          {!library && !picked && <button className="bookmark-toggle" type="button" aria-pressed={bookmark} onClick={()=>{toggle(!bookmark);setError('');}}>
            <Bookmark size={18} fill={bookmark?'currentColor':'none'}/>Save to my foods
            <span className="check"/>
          </button>}
        </>}
    </div>
    {!picking && <ActionRow error={error} submitText={submitText} remove={editing?remove:null} library={library} total={portion?total:null}/>}
  </form>;
}
