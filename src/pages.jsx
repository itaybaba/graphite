import {Fragment, useState} from 'react';
import {
  Bookmark, ChevronDown, ChevronLeft, ChevronRight, CircleDashed, Plus,
  Search, Settings, Utensils,
  History, Undo2, X
} from 'lucide-react';
import {Nutrition} from './nutrition.jsx';
import {MealIcon} from './art.jsx';
import {meals, macros, number, relative, dateKey, shift, weekOf, dayName, servingLabel} from './log.js';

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
      <h1>{tab}</h1>
      {tab==='Food' && date!==dateKey() &&
        <button className="return-today" onClick={()=>select(dateKey())}>
          <Undo2 size={16} strokeWidth={2.4} aria-hidden="true"/>Return to today
        </button>}
      <div className="actions">
        <button className="glass circle" aria-label="Settings" title="Settings" onClick={settings}><Settings size={22} strokeWidth={1.9}/></button>
      </div>
    </header>
    {tab==='Food' && <Dates date={date} log={log} select={select} open={open}/>}
  </>;
}

// 145 kcal · 2 P · 3 C · 1 F: the same line under a meal and under each food in it.
const amounts = (pairs)=>pairs.map(([value,unit],i)=><Fragment key={unit}>{i>0 && ' · '}<span className="amount"><b>{number(value)}</b> {unit}</span></Fragment>);
const macroPairs = of=>macros.map(key=>[of(key),key[0]]);

function Entry({item,open,showMeal=false}) {
  const details = [showMeal?item.meal:'', item.servings && item.servings!==1?servingLabel(item.servings):''].filter(Boolean).join(' · ');
  return <button className="entry" onClick={()=>open('edit',{item})}>
    {showMeal && <MealIcon meal={item.meal}/>}
    <span className="entry-label"><b dir="auto">{item.name}</b>{(details || !showMeal) && <small>{details}{!showMeal && <>{details && ' · '}{amounts(macroPairs(key=>item[key]||0))}</>}</small>}</span>
    <span className="energy">{number(item.Calories)} kcal</span><ChevronRight size={15}/>
  </button>;
}

// Every meal looks and works the same: its calories and macros under its name, a plus, and the foods listed inside it.
function Meal({meal,entries,open,folded,toggle}) {
  const add = ()=>open('add',{meal});
  const filled = entries.length>0;
  const sum = key => entries.reduce((total,item)=>total+(item[key]||0),0);
  const head = <>
    <MealIcon meal={meal}/>
    <span className="meal-copy">
      <span className="meal-title">{meal}{filled && <ChevronDown className="chevron" size={15}/>}</span>
      <span className="meal-detail">{amounts([[sum('Calories'),'kcal'],...macroPairs(sum)])}</span>
    </span>
  </>;
  return <div className="surface meal">
    <div className="meal-head">
      {filled?
        <button className="meal-row" aria-expanded={!folded} aria-controls={meal+'-entries'} onClick={toggle}>{head}</button>:
        <button className="meal-row" onClick={add} aria-label={'Add food to '+meal}>{head}</button>}
      <button className="meal-plus" aria-label={'Add food to '+meal} onClick={add}><span className="add"><Plus size={19} strokeWidth={2.2}/></span></button>
    </div>
    {filled && <div id={meal+'-entries'} className="meal-body" hidden={folded}>
      <div className="entries">{entries.map(item=><Entry key={item.id} item={item} open={open}/>)}</div>
    </div>}
  </div>;
}
export function Food({items,sums,goals,microGoals,open,date,feedback,preferences}) {
  const [folds,setFolds] = useState({});
  const groups = meals.map(meal=>({meal,entries:items.filter(item=>item.meal===meal)}));
  const isFolded = g=>folds[g.meal]===g.entries.length;
  return <>
    <Nutrition items={items} sums={sums} goals={goals} microGoals={microGoals} open={open} ring={preferences.ring}/>
    <section className="meal-list" aria-label="Meals">
      <div className="meals-heading">
        <h2>Meals</h2>
        {feedback}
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

export function SavedList({saved,choose,add,meal,recent=false}) {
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
    <div className="favorites">
      {!filtered.length && <p role="status">No matching foods</p>}
      {filtered.slice(0,limit).map(item=><div className="favorite" key={item.id}>
        <button type="button" onClick={()=>choose(item)} aria-label={'Choose '+item.name}>
          <Icon size={20} fill={recent?'none':'currentColor'}/>
          <span className="entry-label"><b dir="auto">{item.name}</b><small>{number(item.Calories)} kcal{item.servings && item.servings!==1?' · '+servingLabel(item.servings):''}</small></span>
        </button>
        <button type="button" aria-label={'Add '+item.name+' to '+meal} onClick={()=>add(item)}><span className="add"><Plus size={18}/></span></button>
      </div>)}
      {filtered.length>limit && <button type="button" className="show-more" onClick={()=>setLimit(limit+30)}>Show more</button>}
    </div>
  </>;
}

// Holds the fifth tab until its feature is made.
export function Soon() {
  return <section className="empty">
    <div className="glass medallion"><CircleDashed size={35} strokeWidth={1.6}/></div>
    <h2>Nothing here yet</h2>
    <p>A new feature will go here.</p>
  </section>;
}
