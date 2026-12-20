import {useState} from 'react';
import {
  Bookmark, ChevronDown, ChevronLeft, ChevronRight, Plus,
  Search, Settings, Utensils, CalendarDays,
  History, ChevronsUpDown, Undo2, X
} from 'lucide-react';
import {Nutrition} from './nutrition.jsx';
import {MealIcon} from './art.jsx';
import {meals, number, relative, dateKey, shift, weekOf, dayName, servingLabel} from './log.js';

function DayLabel({date}) {
  return <span className="day-label">
    <span className="weekday">{dayName(date,{weekday:'short'})}</span>
    <b className="day-number">{+date.slice(-2)}</b>
  </span>;
}

function Dates({date,log,select,open}) {
  const logged = new Set(log.map(item=>item.date));
  const today = dateKey();
  const labels = {[shift(today,-1)]:'Yesterday',[today]:'Today',[shift(today,1)]:'Tomorrow'};
  return <div className="date-strip" role="group" aria-label="Food log dates">
    <button className="date-arrow" aria-label="Previous day" onClick={()=>select(shift(date,-1))}><ChevronLeft size={20}/></button>
    {[-1,0,1].map(offset=>{
      const day = shift(date,offset);
      const selected = offset===0;
      return <button key={offset} className={logged.has(day)?'has-log':''}
        onClick={()=>selected?open('date'):select(day)}
        aria-label={selected?'Choose date, '+relative(day):labels[day] || dayName(day,{weekday:'long'})}
        aria-description={dayName(day,{dateStyle:'full'})+(logged.has(day)?', food logged':'')}
        aria-pressed={selected} aria-current={day===today?'date':undefined} aria-haspopup={selected?'dialog':undefined}>
        <time className="day-label" dateTime={day} aria-live={selected?'polite':undefined} aria-atomic="true">
          <span className="weekday">{labels[day] || dayName(day,{weekday:'short'})}</span>
          <b className="day-number">{dayName(day)}</b>
        </time>
      </button>;
    })}
    <button className="date-arrow" aria-label="Next day" onClick={()=>select(shift(date,1))}><ChevronRight size={20}/></button>
  </div>;
}

export function Header({tab,date,log,select,open,settings}) {
  return <>
    <header className={tab==='Food'?'food-header':undefined}>
      <h1>{tab==='Saved'?'Saved foods':tab}</h1>
      {tab==='Food' && date!==dateKey() &&
        <button className="return-today" onClick={()=>select(dateKey())}>
          <Undo2 size={16} strokeWidth={2.4} aria-hidden="true"/>Return to today
        </button>}
      <div className="actions">
        {tab==='Home' && <div className="glass date-switch">
          <button className="step-day" aria-label="Previous day" onClick={()=>select(shift(date,-1))}><ChevronLeft size={18}/></button>
          <button className="date-button" onClick={()=>open('date')} aria-label={'Choose date, '+relative(date)}>
            <CalendarDays size={17}/>{relative(date)}<ChevronDown size={14} strokeWidth={2.4}/>
          </button>
          <button className="step-day" aria-label="Next day" onClick={()=>select(shift(date,1))}><ChevronRight size={18}/></button>
        </div>}
        <button className="glass circle" aria-label="Settings" title="Settings" onClick={settings}><Settings size={22} strokeWidth={1.9}/></button>
      </div>
    </header>
    {tab==='Food' && <Dates date={date} log={log} select={select} open={open}/>}
  </>;
}

function Entry({item,open,showMeal=false}) {
  const details = [showMeal?item.meal:'', item.servings && item.servings!==1?servingLabel(item.servings):''].filter(Boolean);
  return <button className="entry" onClick={()=>open('edit',{item})}>
    {showMeal && <MealIcon meal={item.meal}/>}
    <span className="entry-label"><b dir="auto">{item.name}</b>{details.length>0 && <small>{details.join(' · ')}</small>}</span>
    <span className="energy">{number(item.Calories)} kcal</span><ChevronRight size={15}/>
  </button>;
}

function Meal({meal,entries,open,folded,toggle}) {
  const add = ()=>open('add',{meal});
  const filled = entries.length>0;
  const single = entries.length===1 ? entries[0] : null;
  const secondary = single
    ? (single.servings && single.servings!==1?number(single.servings)+'× ':'')+single.name
    : entries.length+' foods';
  const row = <>
    <MealIcon meal={meal}/>
    <span className="meal-copy">
      <span className="meal-title">{meal}{filled && (single?<ChevronRight className="chevron" size={14}/>:<ChevronDown className="chevron" size={15}/>)}</span>
      {filled && (folded || single) && <span className="meal-detail" dir="auto">{secondary}</span>}
    </span>
    {filled && <span className="energy">{number(entries.reduce((sum,item)=>sum+item.Calories,0))} kcal</span>}
  </>;
  const plus = <span className="add"><Plus size={19} strokeWidth={2.2}/></span>;
  return <div className="surface meal">
    {filled ? <>
      <div className="filled-meal">
        {single?
          <button className="meal-row entry" onClick={()=>open('edit',{item:single})}
            aria-label={'Edit '+secondary+', '+meal+', '+number(single.Calories)+' kcal'}>{row}</button>:
          <button className="meal-row" aria-expanded={!folded} aria-controls={meal+'-entries'} onClick={toggle}>{row}</button>}
        <button className="meal-plus" aria-label={'Add food to '+meal} onClick={add}>{plus}</button>
      </div>
      {!single && <div id={meal+'-entries'} className="entries" hidden={folded}>
        {entries.map(item=><Entry key={item.id} item={item} open={open}/>)}
      </div>}
    </> : <button className="meal-row" onClick={add} aria-label={'Add food to '+meal}>
      {row}{plus}
    </button>}
  </div>;
}
export function Food({items,sums,goals,microGoals,open,date,feedback,preferences}) {
  const [folds,setFolds] = useState({});
  const groups = meals.map(meal=>({meal,entries:items.filter(item=>item.meal===meal)}));
  const filled = groups.filter(g=>g.entries.length>1);
  const isFolded = g=>folds[g.meal]===g.entries.length;
  const anyOpen = filled.some(g=>!isFolded(g));
  function toggleAll() {
    setFolds(anyOpen?Object.fromEntries(filled.map(g=>[g.meal,g.entries.length])):{});
  }
  return <>
    <Nutrition items={items} sums={sums} goals={goals} microGoals={microGoals} open={open} ring={preferences.ring}/>
    <section className="meal-list" aria-label="Meals">
      <div className="meals-heading">
        <h2>Meals</h2>
        {feedback}
        {filled.length>1 && <button onClick={toggleAll} aria-label={anyOpen?'Collapse all':'Expand all'}>
          <ChevronsUpDown size={15}/>{!feedback && (anyOpen?'Collapse all':'Expand all')}
        </button>}
      </div>
      {groups.map(group=><Meal key={date+group.meal} {...group} open={open} folded={isFolded(group)}
        toggle={()=>setFolds({...folds,[group.meal]:isFolded(group)?0:group.entries.length})}/>)}
    </section>
  </>;
}

function WeekChart({week,date,goal,select}) {
  const scale = Math.max(goal,...week.map(day=>day.sums.Calories));
  const today = dateKey();
  return <div className="chart">
    <div className="legend"><span>Daily goal</span>{number(goal)} kcal</div>
    <div className="columns" style={{'--goal':goal/scale}} role="group" aria-label="Calories by day">
      <div className="guide"/>
      {week.map(day=><button key={day.date} className="day" aria-pressed={date===day.date} aria-current={day.date===today?'date':undefined}
        aria-label={dayName(day.date)+', '+(day.items.length?number(day.sums.Calories)+' kcal':'no entries')} onClick={()=>select(day.date)}>
        <span className="column">
          {day.items.length>0?<i style={{height:(100*day.sums.Calories/scale)+'%'}}/>:<span className="empty-day"/>}
        </span>
        <DayLabel date={day.date}/>
      </button>)}
    </div>
  </div>;
}

export function Home({items,sums,goals,open,date,go,log,preferences}) {
  const left = goals.Calories - sums.Calories;
  const week = weekOf(date,log,preferences.weekStart);
  return <>
    <section className="surface home-energy">
      <div className="cal-label">{left<0?'Calories over goal':'Calories left'}</div>
      <strong>{number(Math.abs(left))} <small>kcal</small></strong>
      <div className="home-progress"><i style={{transform:'scaleX('+Math.min(1,sums.Calories/goals.Calories)+')'}}/></div>
      <div className="split"><span>{number(sums.Calories)} eaten</span><span>{number(goals.Calories)} goal</span></div>
      <button className="wide-link" onClick={()=>go('Food')}><Utensils size={17}/>Food log<ChevronRight size={17}/></button>
    </section>
    <section className="surface overview">
      <h2 className="heading">{week.some(d=>d.date===dateKey())?'This week':'Week of '+dayName(week[0].date)}</h2>
      <WeekChart week={week} date={date} goal={goals.Calories} select={d=>go('Food',d)}/>
    </section>
    <section className="surface recents">
      <h2>Recent entries</h2>
      {items.length ? items.slice(-3).reverse().map(item=><Entry key={item.id} item={item} open={open} showMeal/>) :
        <button className="wide-link" onClick={()=>open('add')}><Plus size={19}/>{log.length?'Log food':'Log your first food'}</button>}
    </section>
  </>;
}

export function SavedList({saved,choose,edit,add,meal,recent=false}) {
  const [search,setSearch] = useState('');
  const [limit,setLimit] = useState(30);
  const query = search.trim().toLowerCase();
  const filtered = saved.filter(item=>item.name.toLowerCase().includes(query));
  const Icon = recent?History:Bookmark;
  const cue = recent?'Search recent foods':'Search saved foods';
  return <>
    {(saved.length>3 || search) && <div className="search"><Search size={18}/>
      <input type="search" value={search} onChange={e=>{setSearch(e.target.value);setLimit(30);}} placeholder={cue} aria-label={cue} autoComplete="off"/>
      {search && <button type="button" aria-label="Clear search" onClick={()=>setSearch('')}><X size={17}/></button>}
    </div>}
    <div className={edit?'surface favorites':'favorites'}>
      {!filtered.length && <p role="status">No matching foods</p>}
      {filtered.slice(0,limit).map(item=><div className="favorite" key={item.id}>
        <button type="button" onClick={()=>edit?edit(item):choose(item)} aria-label={(edit?'Edit ':'Choose ')+item.name}>
          <Icon size={20} fill={recent?'none':'currentColor'}/>
          <span className="entry-label"><b dir="auto">{item.name}</b><small>{number(item.Calories)} kcal{item.servings && item.servings!==1?' · '+servingLabel(item.servings):''}</small></span>
          {edit && <ChevronRight className="favorite-edit" size={16}/>}
        </button>
        <button type="button" aria-label={add?'Add '+item.name+' to '+meal:'Log '+item.name} onClick={()=>add?add(item):choose(item)}><span className="add"><Plus size={18}/></span></button>
      </div>)}
      {filtered.length>limit && <button type="button" className="show-more" onClick={()=>setLimit(limit+30)}>Show more</button>}
    </div>
  </>;
}

export function Saved({saved,open,date}) {
  const create = <button className="primary" onClick={()=>open('save')}><Plus size={18}/>Save a food</button>;
  if (!saved.length) return <section className="empty">
    <div className="glass medallion"><Bookmark size={35} strokeWidth={1.6}/></div>
    <h2>No saved foods</h2>
    <p>Save a food here or bookmark it when you log it.</p>{create}
  </section>;
  return <>
    <div className="saved-tools"><button onClick={()=>open('date')}><CalendarDays size={16}/>{relative(date)}<ChevronDown size={14}/></button>{create}</div>
    <SavedList saved={saved} edit={item=>open('favorite',{item})} choose={item=>open('add',{item})}/>
  </>;
}
