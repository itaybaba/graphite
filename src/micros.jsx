import {createContext, useContext, useId, useLayoutEffect, useRef, useState} from 'react';
import {ChartPie, ChevronDown, ChevronRight, Pencil, Search, X} from 'lucide-react';
import {vitamins, minerals, micros, hasAmount, enteredCount, matches, convertDV, formatMicro, microGoal, changedMicroGoals, isGrouped, readNumber} from './nutrients.js';
import {dayName, number} from './log.js';

export const OpenMicroPanel = createContext(null);
const groups = {Vitamins:vitamins, Minerals:minerals};
const coverage = vitamins.length+' vitamins · '+minerals.length+' minerals';
const byGroup = n => vitamins.includes(n)?'Vitamins':'Minerals';
function lowerEdge() {
  const dock = document.querySelector('nav')?.getBoundingClientRect().top ?? window.innerHeight;
  const notice = document.querySelector('.toast');
  return Math.min(dock-14,notice?notice.getBoundingClientRect().top-10:dock-14);
}

function Categories({value,change,recorded}) {
  const choices = Object.keys(groups);
  if(recorded) choices.push('Logged');
  return <div className="segmented nutrient-groups" role="group" aria-label="Nutrient group">
    {choices.map(group=><button type="button" key={group} aria-label={group}
      aria-pressed={value===group} onClick={()=>change(group)}>
      {group}<span>{group==='Logged'?recorded:groups[group].length}</span>
    </button>)}
  </div>;
}

function Label({n,compact=false}) {
  const b = n.key.startsWith('Vitamin B') && n.name;
  return <span className="nutrient-label">
    <span>{n.key}</span>
    {n.name && (!compact || b) && <small>{n.name}</small>}
  </span>;
}

function Reading({n,value,goal}) {
  return <span className={'nutrient-reading'+(value==null?' unknown':'')}>
    {value==null?<span aria-label="Not entered">—</span>:formatMicro(value)} <small>{goal!=null && '/ '+formatMicro(goal)+' '}{n.unit}</small>
  </span>;
}

function DisclosureTitle({hint,id,icon=true}) {
  return <>{icon && <ChartPie size={19} strokeWidth={1.8}/>}
    <span className="micro-title">Micronutrients<small id={id}>{hint}</small></span></>;
}

export function MicroLink({values,set,perServing=false}) {
  const show = useContext(OpenMicroPanel);
  const count = enteredCount(values);
  const info = useId();
  return <button className="disclosure micro-link" type="button" aria-label="Micronutrients"
    aria-describedby={info}
    onClick={e=>show({values,perServing,trigger:e.currentTarget,commit:updated=>set(updated)})}>
    <DisclosureTitle id={info} hint={count?count+' entered':coverage}/><ChevronRight className="chevron" size={18}/>
  </button>;
}

export function MicroSummary({items,sums,goals,open}) {
  const [expanded,expand] = useState(false);
  const [group,select] = useState(null);
  const [detail,setDetail] = useState(null);
  const anchor = useRef(null);
  const sourceList = useRef(null);
  const previousScroll = useRef(0);
  const info = useId();
  const recorded = micros.filter(n=>items.some(item=>hasAmount(item[n.key])));
  const active = group==='Logged'&&!recorded.length?'Vitamins':group || (recorded.length?'Logged':'Vitamins');
  const list = active==='Logged'?recorded:groups[active];
  // Leave room for the floating dock and the nutrient group switcher.
  useLayoutEffect(()=>{
    if(!expanded) return;
    const trigger = anchor.current;
    const content = trigger.closest('main');
    const panel = trigger.nextElementSibling;
    const bottom = lowerEdge();
    const bounds = panel.getBoundingClientRect();
    const available = content.getBoundingClientRect();
    const top = trigger.getBoundingClientRect().top - available.top - 12;
    // Keep the category controls in place when switching between full nutrient lists.
    const delta = bounds.height > available.height * .7 ? top : Math.min(top,bounds.bottom-bottom);
    if(delta>0) content.scrollBy(0,delta);
  },[expanded,active]);
  useLayoutEffect(()=>{
    if(!detail || !sourceList.current) return;
    const content = anchor.current.closest('main');
    const row = sourceList.current.parentElement.getBoundingClientRect();
    const limit = lowerEdge();
    const delta = Math.min(row.top-content.getBoundingClientRect().top-70,row.bottom-limit);
    if(delta>0) content.scrollBy(0,delta);
  },[detail]);
  function switchGroup(value) {
    if(value===active) return;
    select(value);
    setDetail(null);
    const content = anchor.current.closest('main');
    if(anchor.current.getBoundingClientRect().top<content.getBoundingClientRect().top) anchor.current.scrollIntoView({block:'start'});
  }
  function toggle() {
    if(expanded) return backToTop();
    previousScroll.current=anchor.current.closest('main').scrollTop;
    select(null);
    expand(!expanded);
    setDetail(null);
  }
  function backToTop() {
    expand(false);
    setDetail(null);
    requestAnimationFrame(()=>{
      if(!anchor.current) return;
      anchor.current.closest('main').scrollTo(0,previousScroll.current);
      anchor.current.focus({preventScroll:true});
    });
  }
  return <>
    <button ref={anchor} type="button" className="disclosure micro-link" aria-expanded={expanded}
      aria-controls={expanded?'micros':undefined} aria-label="Micronutrients" aria-describedby={info} onClick={toggle}>
      <DisclosureTitle icon={false} id={info} hint={recorded.length?recorded.length+' logged':coverage}/>
      <ChevronDown className="chevron" size={18}/>
    </button>
    {expanded && <div id="micros" className="nutrient-summary">
      <Categories value={active} recorded={recorded.length} change={switchGroup}/>
      <div className="nutrient-table">
        {list.map(n=>{
          const known = recorded.includes(n);
          const showing = detail===n.key;
          const row = <><Label n={n} compact/><Reading n={n} value={known?sums[n.key]:null} goal={microGoal(goals,n)}/></>;
          if(!items.length) return <div className="nutrient-row" key={n.key}>{row}</div>;
          return <div key={n.key} className="nutrient-sources">
            <button type="button" className="nutrient-row" aria-expanded={showing} onClick={()=>setDetail(showing?null:n.key)}>
              {row}<ChevronDown size={14} className="chevron"/>
            </button>
            {showing && <div className="source-items" ref={sourceList}>
              {items.map(food=><button type="button" className="source-item" key={food.id}
                aria-label={'Edit '+n.key+' for '+food.name+', '+food.meal+', '+dayName(food.date)}
                onClick={()=>open('micros',{item:food,focus:n.key})}>
                <span className="entry-label"><b dir="auto">{food.name}</b>
                  <small>{food.meal}{food.servings&&food.servings!==1?' · '+number(food.servings)+'×':''}</small>
                </span>
                {food[n.key]!=null?<Reading n={n} value={food[n.key]}/>:<span className="enter-missing">Enter amount</span>}
                <Pencil size={14}/>
              </button>)}
            </div>}
          </div>;
        })}
      </div>
      <p>{!items.length?'A dash means no amount has been entered.':'Totals include only the amounts you entered.'}</p>
      {list.length>6 && <button type="button" className="hide-micros" onClick={backToTop}>Hide micronutrients<ChevronDown size={15}/></button>}
    </div>}
  </>;
}

const recommended = Object.fromEntries(micros.map(n=>[n.key,n.dv]));
const decimal = /^(?:\d{1,7}(?:[.,]\d{0,6})?|[.,]\d{1,6})$/;
const valid = text => text==='' || decimal.test(isGrouped(text)?text.replaceAll(',',''):text);
function problem(key,text) {
  if(text.startsWith('-')) return key+' must be zero or more.';
  if(/^\d{8}/.test(text)) return 'Use up to seven digits before the decimal for '+key+'.';
  if(/[.,]\d{7}/.test(text)) return 'Use up to six decimal places for '+key+'.';
  return 'Enter a number for '+key+' or leave it blank.';
}
const numeric = readNumber;
const asText = (value,percent) => {
  if (!value) return '0';
  const places = percent ? Math.max(2,2-Math.floor(Math.log10(value))) : 8;
  return String(Number(value.toFixed(places)));
};
const absolute = (cell,n) => cell.percent?convertDV(numeric(cell.text),n):numeric(cell.text);
function fieldValue(cell,n,percent) {
  if (!cell || cell.text==='') return '';
  if (cell.percent===percent) return cell.text;
  const value = absolute(cell,n);
  return asText(percent?100*value/n.dv:value,percent);
}

// Only user edits are converted. Changing the display unit alone never rewrites data.
// With targets set, the same list edits the daily targets and a blank field means the Daily Value.
export function MicroTargets({goals,units,onDone,onCancel}) {
  return <MicroEditor targets values={{...recommended,...goals}} units={units} onCancel={onCancel}
    onDone={next=>onDone(changedMicroGoals(next))}/>;
}

export function MicroEditor({targets=false,values,onDone,onCancel,focus,perServing,quantity=1,standalone=false,units}) {
  const start = micros.find(n=>n.key===focus);
  const [group,setGroup] = useState(start?byGroup(start):'Vitamins');
  const [query,setQuery] = useState('');
  const [percent,setPercent] = useState(units==='US %DV');
  const [error,setError] = useState(null);
  const [edits,update] = useState({});
  const [current,setCurrent] = useState(start);
  const listRef = useRef(null);
  const search = useRef(null);
  const back = useRef(null);
  const fields = useRef(new Map());
  const told = useRef(false);
  const fieldId = useId();
  const filtered = query.trim() ? micros.filter(n=>matches(n,query)) : groups[group];
  const valueFor = n=>edits[n.key] || {text:hasAmount(values[n.key])?String(values[n.key]):'',percent:false};
  const count = micros.filter(n=>valueFor(n).text!=='' && (!edits[n.key]||valid(edits[n.key].text))).length;

  function revealField(input) {
    const row = input?.closest('.nutrient-input');
    if(!row) return;
    const area = listRef.current.getBoundingClientRect();
    const box = row.getBoundingClientRect();
    if(box.bottom>area.bottom || box.top<area.top) row.scrollIntoView({block:'center'});
  }
  useLayoutEffect(()=>{
    const observer = new ResizeObserver(()=>revealField(document.activeElement));
    observer.observe(listRef.current);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    if(!start) {
      back.current?.focus({preventScroll:true});
      return;
    }
    const frame = requestAnimationFrame(()=>{
      const target = fields.current.get(start.key);
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  useLayoutEffect(()=>{
    if(!error) return;
    const input = fields.current.get(error.key);
    input?.focus();
    input?.scrollIntoView({block:'nearest'});
  },[error]);
  function chooseGroup(value) {
    setGroup(value);
    setQuery('');
    if(listRef.current) listRef.current.scrollTop=0;
  }
  const tooLow = cell=>targets && cell.text!=='' && numeric(cell.text)===0;
  const changed = targets && micros.filter(n=>{
    const {text} = valueFor(n);
    return text!=='' && (!edits[n.key]||valid(text)) && absolute(valueFor(n),n)!==n.dv;
  }).length;
  function useRecommended() {
    setError(null);
    update(Object.fromEntries(micros.map(n=>[n.key,{text:String(n.dv),percent:false}])));
  }
  function check() {
    // 1,200 can be meant as twelve hundred or as one point two. It is written out, and only the next tap saves it.
    const unclear = micros.find(n=>edits[n.key] && isGrouped(edits[n.key].text) && valid(edits[n.key].text));
    if (unclear) {
      const {text,percent:was} = edits[unclear.key], clear = text.replaceAll(',','');
      chooseGroup(byGroup(unclear));
      update({...edits,[unclear.key]:{text:clear,percent:was}});
      setError({key:unclear.key,message:text+' is read as '+clear+' '+(was?'%':unclear.unit)+' of '+unclear.key+'. Tap again if that is right, or type it with a point.'});
      return false;
    }
    const invalid = micros.find(n=>edits[n.key]&&(!valid(edits[n.key].text)||tooLow(edits[n.key])));
    if(!invalid) return true;
    chooseGroup(byGroup(invalid));
    setError({key:invalid.key,message:valid(edits[invalid.key].text)?invalid.key+' must be more than zero.':problem(invalid.key,edits[invalid.key].text)});
    return false;
  }
  function save(e) {
    e.preventDefault();
    if(!check()) return;
    const next={...values};
    for (const n of micros) {
      const cell=edits[n.key];
      if (!cell) continue;
      if(cell.text==='') delete next[n.key];
      else next[n.key]=absolute(cell,n);
    }
    // Something to know before it is saved. The second tap saves.
    const said = onDone(next,told.current);
    if (typeof said==='string') { told.current = true; setError({message:said}); }
  }
  const reading = current && valueFor(current);
  const preview = perServing && quantity!==1 && reading?.text && (!edits[current.key]||valid(reading.text))
    && filtered.includes(current);
  return <form className="nutrient-editor" onSubmit={save} noValidate>
    <div className="sheet-head">
      <div className="micro-heading">
        <h2 id="micro-title">{targets?'Micronutrient targets':'Micronutrients'}</h2>
        {perServing && quantity!==1 && <small>Per serving · {number(quantity)}× logged</small>}
      </div>
      <button type="button" className="circle" aria-label={targets?'Cancel target changes':'Cancel micronutrient changes'} ref={back} onClick={onCancel}><X size={19}/></button>
    </div>
    <div className="micro-toolbar">
      <div className="micro-search-row">
        <div className="search">
          <Search size={17}/><input ref={search} type="search" autoComplete="off" placeholder="Find a nutrient"
            aria-label="Find a nutrient" value={query} onChange={e=>{setQuery(e.target.value);listRef.current.scrollTop=0;}}
            onKeyDown={e=>{
              if(e.key==='Enter') {e.preventDefault();fields.current.get(filtered[0]?.key)?.focus();}
              if(e.key==='Escape' && query){e.preventDefault();setQuery('');}
            }}/>
          {query && <button type="button" aria-label="Clear search" onClick={()=>{setQuery('');search.current.focus();}}><X size={16}/></button>}
        </div>
        <label className="unit-picker">
          {percent?'US %DV':'Amount'}<ChevronDown size={14}/>
          <select aria-label="Nutrient units" value={percent?'percent':'amount'}
            onChange={e=>{if(check())setPercent(e.target.value==='percent');}}>
            <option value="amount">Amount</option>
            <option value="percent">US %DV</option>
          </select>
        </label>
      </div>
      {query.trim()?<div className="match-count" role="status">{filtered.length?filtered.length+' '+(filtered.length===1?'match':'matches'):'No matching nutrients'}</div>:
        <Categories value={group} change={chooseGroup}/>}
      {targets ? <p className="dv-note">Starts at the US recommended Daily Values for ages 4+. Change any you want.</p> :
        percent && <p className="dv-note">Use the % Daily Value on US labels for ages 4+.</p>}
    </div>
    <div className="sheet-scroll micro-fields" ref={listRef}>
      {filtered.map(n=>{
        const cell = valueFor(n);
        const unit = percent?'% DV':n.unit;
        const displayValue = fieldValue(cell,n,percent);
        const wide = displayValue.length+unit.length>10;
        const id=fieldId+n.key.replaceAll(' ','-');
        return <label key={n.key} className="nutrient-input" htmlFor={id}>
          <Label n={n}/>
          <span className={wide?'input long-value':'input'}
            style={wide?{'--characters':displayValue.length+unit.length}:undefined}>
            <input type="text" id={id} name={n.key} aria-label={n.key+' ('+unit+')'} inputMode="decimal" autoComplete="off"
              enterKeyHint={n===filtered.at(-1)?'done':'next'} aria-describedby={error?.key===n.key?'micro-error':undefined}
              ref={el=>{if(el)fields.current.set(n.key,el);else fields.current.delete(n.key);}}
              placeholder={targets?fieldValue({text:String(n.dv),percent:false},n,percent):'—'} value={displayValue} aria-invalid={error?.key===n.key}
              onFocus={e=>{setCurrent(n);e.target.select();revealField(e.target);}}
              onKeyDown={e=>{
                if(e.key!=='Enter') return;
                const next=filtered[filtered.indexOf(n)+1];
                if(!next) return;
                e.preventDefault();
                if(check()) fields.current.get(next.key)?.focus();
              }}
              onChange={e=>{setError(null);told.current = false;update({...edits,[n.key]:{text:e.target.value,percent}});}}/>
            <small>{unit}</small>
          </span>
        </label>;
      })}
      {!filtered.length && <button className="clear-micro-filter" type="button" onClick={()=>chooseGroup(group)}>Show all {group.toLowerCase()}</button>}
    </div>
    <div className="sheet-footer">
      {error?<div role="alert" id="micro-error" className="form-error">{error.message}</div>:
        targets ? <div className="micro-note target-note"><span>{changed?changed+' changed':'All at recommended'}</span>
          {changed>0 && <button type="button" onClick={useRecommended}>Use recommended</button>}</div> :
        <div className="micro-note"><span dir="auto">{values.name?.trim() || (perServing?'Per serving':'This food')}</span>
          <span>{preview ? current.key+' · '+formatMicro(absolute(reading,current)*quantity)+' '+current.unit :
            (perServing&&values.name?.trim()?'Per serving · ':'')+count+' entered'}</span></div>}
      <button className="primary" type="submit">{targets?'Save targets':standalone?'Save changes':'Done'}</button>
    </div>
  </form>;
}
