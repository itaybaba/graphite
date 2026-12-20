import {ChevronRight} from 'lucide-react';
import {macros, number, round} from './log.js';
import {MicroSummary} from './micros.jsx';

function CalorieRing({value,goal,ring}) {
  const delta = round(goal-value);
  const state = delta === 0 ? 'met' : delta < 0 ? 'over' : 'open';
  const balance = ring==='Eaten' ? number(value) : state === 'met' ? '100%' : number(Math.abs(delta));
  const caption = ring==='Eaten' ? 'kcal eaten' : {open:'kcal left', met:'Goal reached', over:'kcal over'}[state];
  const progress = Math.min(1,value/goal);
  const digits = balance.replace(/[,.]/g,'').length;
  const units = digits*.64+(balance.length-digits)*.28;
  return <div className="calorie-ring" data-state={state}>
    <svg viewBox="0 0 160 160" className="ring-meter" fill="none" strokeWidth="8" role="meter"
      aria-label="Calories eaten" aria-valuemin={0} aria-valuemax={goal}
      aria-valuenow={Math.min(value,goal)} aria-valuetext={number(value)+' of '+number(goal)+' kcal'}>
      <circle cx="80" cy="80" r="74" className="calorie-track" />
      <circle cx="80" cy="80" r="74" className="calorie-fill" transform="rotate(-90 80 80)"
        pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-progress)}
        strokeLinecap="round" visibility={progress>0 ? 'visible' : 'hidden'} />
    </svg>
    <div className="remainder" aria-live="polite" aria-atomic="true">
      <strong style={{'--units':Math.max(1,units)}}>{balance}</strong>
      <span>{caption}</span>
    </div>
  </div>;
}

function MacroRows({sums,goals,items}) {
  return <div className="macro-rows">{macros.map(key=>{
    const known = !items.length || items.some(item=>item[key]!=null);
    const value = sums[key];
    const goal = goals[key];
    const label = known ? number(value)+' of '+number(goal)+' g' : 'No amount entered';
    return <div key={key} className={'macro '+key} role="group" aria-label={key+', '+label}>
      <div className="macro-amount">
        <span className="macro-label">{key}</span>
        <span className="macro-grams"><b className={known?undefined:'unknown'}>{known?number(value):'—'}</b><span> / {number(goal)} g</span></span>
      </div>
      <div className="macro-track" aria-hidden="true">
        <div style={{width:Math.min(100,100*value/goal)+'%'}}/>
      </div>
    </div>;
  })}</div>;
}

export function Nutrition({items,sums,goals,microGoals,open,ring}) {
  const goal = number(goals.Calories);
  return <section aria-label="Daily nutrition" className="surface nutrition">
    <div className="calorie-heading">
      <h2>Calories</h2>
      <button type="button" className="target" aria-label={'Edit daily goals, '+goal+' kcal'} onClick={()=>open('goals')}>
        <span className="reading"><strong>{number(sums.Calories)}</strong> / {goal} kcal</span><ChevronRight size={16}/>
      </button>
    </div>
    <div className="daily-stats">
      <CalorieRing value={sums.Calories} goal={goals.Calories} ring={ring}/>
      <MacroRows sums={sums} goals={goals} items={items}/>
    </div>
    <MicroSummary items={items} sums={sums} goals={microGoals} open={open}/>
  </section>;
}
