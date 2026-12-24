import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {CircleDashed, Dumbbell, House, Plus, Check} from 'lucide-react';
import {dateKey, currentMeal, totals, nutrients, portionOf, undoChange} from './log.js';
import {applyUpdate, currentFood, emptyHere, installApp, loadWorkout, setFood, startLater, useBackup, useFood, useNewApp, useUpdate, workoutEngine, workoutRunning} from './vault.js';
import {native, started} from './native.js';
import {Food, Soon, Header} from './pages.jsx';
import {Home} from './home/Home.jsx';
import {idNow, widgetOf} from './home/catalog.js';
import {Workout} from './workout/Workout.jsx';
import {Utensils} from './art.jsx';
import {MicroEditor} from './micros.jsx';
import {Editor, Sheet, Calendar} from './sheets.jsx';
import {SettingsPage, useSettingsNavigation} from './settings.jsx';

const tabs = {Home:House, Food:Utensils, 'Quick Add':Plus, Workout:Dumbbell, Soon:CircleDashed};
function Dock({tab,go,open}) {
  return <div className="dock-wrap">
    <nav className="glass dock" aria-label="Main">
      <span aria-hidden="true" className="selection" style={{'--index':Object.keys(tabs).indexOf(tab)}}/>
      {Object.entries(tabs).map(([name,Icon])=>name==='Quick Add'
        ? <button key={name} className="quick" aria-label="Quick Add" title="Quick Add" onClick={()=>open('add')}><Plus size={30} strokeWidth={2.15}/></button>
        : <button key={name} className="tab" aria-current={tab===name?'page':undefined} onClick={()=>go(name)}>
            <Icon size={23} strokeWidth={1.95} aria-hidden="true"/>{name}
          </button>)}
    </nav>
  </div>;
}
const pages = {Food,Home,Workout,Soon};
function Feedback({notice,restore,inline=false}) {
  const born = useRef(0);
  useLayoutEffect(()=>{born.current=performance.now();},[notice]);
  const slot = useRef(null);
  const [visible,show] = useState(inline);
  useLayoutEffect(()=>{
    if(!inline) return;
    const target = slot.current;
    const content = target.closest('main');
    const sync = ()=>{
      const box = target.getBoundingClientRect();
      const viewport = content.getBoundingClientRect();
      show(box.width>=140 && box.top>=viewport.top && box.bottom<=viewport.bottom);
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(target);
    observer.observe(content);
    content.addEventListener('scroll',sync,{passive:true});
    return ()=>{observer.disconnect(); content.removeEventListener('scroll',sync);};
  },[inline]);
  const message = <div className={visible?'receipt':'toast glass'} role="status">
    <Check size={16}/><span>{notice.message}</span>
    {notice.undo && <button onClick={()=>{ if (performance.now()-born.current>400) restore(); /* else the second half of a double tap on Add */ }}>Undo</button>}
  </div>;
  return <div className={inline?'notice-slot':undefined} ref={slot}>
    {visible ? message : createPortal(message,document.getElementById('root'))}
  </div>;
}
const uid = ()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
function App() {
  const data = useFood();
  const backup = useBackup();
  const {preferences} = data;
  const [tab,setTab] = useState(preferences.startPage);
  const settings = useSettingsNavigation();
  const [date,setDate] = useState(()=>dateKey());
  const [sheet,setSheet] = useState(null);
  const [toast,setToast] = useState(null);
  const [today,setToday] = useState(dateKey);
  const [designing,design] = useState(false);
  // The browser's Forward button can open Settings from anywhere.
  useLayoutEffect(()=>{ if (settings.screen) design(false); },[settings.screen]);
  const content = useRef(null);
  const Page = pages[tab];
  const items = data.log.filter(item=>item.date===date);
  const sums = totals(items);
  useLayoutEffect(()=>{content.current.scrollTo(0,0);},[tab,date]);
  useLayoutEffect(()=>{
    document.title = 'Graphite '+APP_VERSION+' · '+(settings.screen?'Settings':tab);
  },[tab,settings.screen]);
  useLayoutEffect(()=>{
    document.documentElement.classList.toggle('reduce-motion',preferences.reduceMotion);
    // The Workout tab reads this one when it is shown.
    document.documentElement.classList.toggle('autoplay',preferences.autoplay);
    document.documentElement.dataset.theme = preferences.theme.toLowerCase();
  },[preferences.reduceMotion,preferences.autoplay,preferences.theme]);
  useEffect(()=>{
    if(!toast) return;
    const timer = setTimeout(()=>setToast(null),toast.undo?5500:2100);
    return ()=>clearTimeout(timer);
  },[toast]);
  useEffect(()=>{
    if(sheet) return;
    function onWake() {
      const now = dateKey();
      if(today===now) return;
      if(date===today) setDate(now);
      // Refresh relative labels even when the user is browsing another date.
      setToday(now);
    }
    onWake();
    const clock = setInterval(onWake,30000);
    // Coming back to the app the next morning must not leave it on yesterday, not even for the first tap.
    window.addEventListener('focus',onWake);
    document.addEventListener('visibilitychange',onWake);
    return ()=>{clearInterval(clock);window.removeEventListener('focus',onWake);document.removeEventListener('visibilitychange',onWake);};
  },[sheet,date,today]);
  // Back in the app after five minutes or more away, Food shows today again. Not while a sheet or Settings is open,
  // since the person may be in the middle of logging for another day.
  const busy = useRef(false);
  busy.current = !!sheet || !!settings.screen;
  useEffect(()=>{
    let hiddenAt = document.visibilityState==='hidden' ? Date.now() : null;
    function seen() {
      if (document.visibilityState==='hidden') { hiddenAt ??= Date.now(); return; }
      const away = hiddenAt;
      hiddenAt = null;
      if (away!==null && Date.now()-away>=5*60*1000 && !busy.current) { setToast(null); setDate(dateKey()); }
    }
    document.addEventListener('visibilitychange',seen);
    return ()=>document.removeEventListener('visibilitychange',seen);
  },[]);
  // A newer version from GitHub or the Graphite server. It is loaded right away when the app has only just opened, and otherwise
  // while the app is out of sight, but never under an open sheet, the settings or a running workout.
  const update = useUpdate(), newer = useNewApp();
  useEffect(()=>{
    if (!update) return;
    const quiet = ()=>!sheet && !settings.screen && !designing && !workoutRunning() && (workoutEngine()?.workoutIdle() ?? true);
    if (performance.now()<5000 && quiet()) return applyUpdate();
    const away = ()=>{ if (document.visibilityState==='hidden' && quiet()) applyUpdate(); };
    document.addEventListener('visibilitychange',away);
    return ()=>document.removeEventListener('visibilitychange',away);
  },[update,sheet,settings.screen,designing]);
  useEffect(started,[]);
  const committed = useRef(-1e9);
  function open(kind,props={}) {
    // The rest of a double tap on Add lands on whatever was under the sheet.
    if (performance.now()-committed.current<400) return;
    setToast(null);
    setSheet({kind,meal:currentMeal(preferences.meal),...props});
  }
  function close() {setSheet(null);}
  function select(day) {
    setToast(null);
    setDate(day);
  }
  // Home has no way to pick a day, so Quick Add there logs to today.
  function go(page,day=date) {
    setToast(null); setDate(page==='Home'?dateKey():day); setTab(page); close(); content.current.scrollTo(0,0);
  }
  // Changes always start from currentFood(), since another device or window may have saved after this page was drawn.
  function saveSettings(changes,message) {
    setFood({...currentFood(),...changes});
    setToast(message?{message}:null);
  }
  // Food and workouts have their own storage keys. Restore both or leave both as they were.
  function restoreBackup({workout,...food}) {
    const previous = currentFood();
    if (previous.temporary) return false;
    if (workout && !workoutEngine()) return false;
    // A backup without a Home screen leaves the one here as it is.
    if (!setFood({...(previous.home?{home:previous.home}:{}),...food}) || (workout && !workoutEngine().replaceWorkout(workout))) { setFood(previous); return false; }
    setToast({message:'Backup restored'});
    return true;
  }
  function commit(next,message,undo=false) {
    const before = currentFood();
    setFood(next);
    committed.current = performance.now();
    setToast({message,undo:undo?{before,after:next}:null});
    close();
  }
  function submit({food,meal,bookmark,base=food}) {
    const {kind,item} = sheet;
    const data = currentFood();
    const next = {...data};
    const duplicate = data.saved.some(f=>f.name.toLowerCase()===base.name.toLowerCase() &&
      nutrients.every(k=>base[k]===f[k]));
    if (bookmark && !duplicate) next.saved = [{...base,id:uid()},...data.saved];
    const entry = {...food, id:kind==='edit'?item.id:uid(), date, meal};
    if (kind==='edit') next.log = data.log.map(f=>f.id===item.id?entry:f);
    else next.log = [...data.log,entry];
    commit(next,kind==='edit'?'Entry updated':'Added to '+meal,true);
  }
  function saveMicros(updated) {
    const data = currentFood();
    const item = sheet.item;
    const {id,meal,date} = item;
    const entry = item.perServing ? {...portionOf(updated,item.servings||1),id,meal,date} : updated;
    commit({...data,log:data.log.map(f=>f.id===item.id?entry:f)},'Micronutrients updated',true);
  }
  function remove() {
    const data = currentFood();
    commit({...data,log:data.log.filter(f=>f.id!==sheet.item.id)},'Entry deleted',true);
  }
  const inline = !settings.screen && tab==='Food';
  const feedback = toast && <Feedback inline={inline} notice={toast} restore={()=>commit(undoChange(currentFood(),toast.undo.before,toast.undo.after),'Restored')}/>;
  const warning = backup.mode==='opening' && emptyHere() ? <div role="status" className="warning quiet">Getting your saved data…</div> : data.temporary ? <div role="alert" className="warning">{native?'The phone could not save. Changes may be lost when the app closes. Free up some space on your phone.':'Storage unavailable. Changes will only last until you reload. Allow site storage to keep your log.'}</div>
    : update && <div role="status" className="warning quiet update"><span>A new version of Graphite is ready.</span><button onClick={()=>applyUpdate(true)}>Update</button></div>
    || newer && <div role="status" className="warning quiet update"><span>Graphite {newer} is ready. The app closes to install it.</span><button onClick={installApp}>Install</button></div>;
  return <>
    <main ref={content} className="app" hidden={!!settings.screen}>
      <Header tab={tab} date={date} log={data.log} select={select} open={open} design={tab==='Home' && data.home?.some(item=>widgetOf(idNow(item.id))) && !designing?()=>{setToast(null);design(true);}:undefined}
        settings={()=>{setToast(null);loadWorkout();settings.visit('settings');}}/>
      {warning}
      <div key={tab} className="page">
        <Page key={tab==='Food'?date:tab} {...data} items={items} sums={sums} date={date} select={select} open={open} go={go} designing={designing} design={design} scroller={content} feedback={inline?feedback:null}/>
      </div>
    </main>
    {settings.screen ? <SettingsPage {...settings} data={data} backup={backup} save={saveSettings} restore={restoreBackup} warning={warning}/> :
      !designing && <Dock tab={tab} open={open} go={go}/>}
    {!inline && feedback}
    {sheet && !settings.screen && <Sheet kind={sheet.kind} date={date} close={close} units={preferences.units}>
      {sheet.kind==='date'?<Calendar date={date} log={data.log} weekStart={preferences.weekStart} choose={d=>go(tab,d)}/>:
       sheet.kind==='micros'?<MicroEditor standalone values={sheet.item.perServing?{...sheet.item.perServing,name:sheet.item.name}:sheet.item}
          focus={sheet.focus} units={preferences.units} quantity={sheet.item.servings||1} perServing={!!sheet.item.perServing} onCancel={close} onDone={saveMicros}/>:
       <Editor {...sheet} log={data.log} saved={data.saved} showRecent={preferences.showRecent}
         sliders={preferences.sliders?{kcal:preferences.calorieStep,g:preferences.gramStep,sound:preferences.wheelSound}:null} submit={submit} remove={remove}/>}
    </Sheet>}
  </>;
}
// The second half of a double tap on End Workout lands on the dock that comes back in its place. The same goes for the
// buttons that open and close designing Home and its gallery.
const changes = ['.workout-host','.design-bar','.home-blank'];
let tap = {time:-1e9};
document.addEventListener('click',e=>{
  const last = tap;
  tap = {time:performance.now(),x:e.clientX,y:e.clientY,on:changes.find(name=>e.target.closest?.(name))};
  if (last.on && tap.on!==last.on && tap.time-last.time<400 && Math.hypot(tap.x-last.x,tap.y-last.y)<40) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
},true);
const start = ()=>{ createRoot(document.getElementById('root')).render(<App/>); startLater(); };
// The Workout tab as the first screen needs its engine before the first frame.
if (currentFood().preferences.startPage==='Workout') loadWorkout().then(start); else start();
