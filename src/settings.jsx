import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  CalendarDays, Check, ChevronLeft, ChevronRight, CircleDashed, Download,
  Flame, FlaskConical, History, House, Leaf, SlidersHorizontal, Wind, RotateCcw, ShieldCheck, Target, Upload, Utensils, Weight
} from 'lucide-react';
import {choices, dateKey, defaultPreferences, makeBackup, number, readBackup} from './log.js';
import {Goals, Sheet} from './sheets.jsx';
import {MicroTargets} from './micros.jsx';
import {loadWorkout, restart} from './vault.js';
import {link, native, readLink, saveFile, setLink} from './native.js';

// The slider steps are shown only while sliders are on.
const groupsFor = sliders=>[
  ['Tracking', ['goals','microGoals','ring','weekStart']],
  ['Quick Add', ['meal','units','showRecent','sliders',...(sliders?['calorieStep','gramStep']:[])]],
  ['App', ['startPage','reduceMotion','privacy']]
];
const settings = {
  goals: {label:'Daily goals', icon:Target, color:'#ffad69'},
  microGoals: {label:'Micronutrient targets', icon:FlaskConical, color:'#70dca1'},
  ring: {label:'Calorie ring', icon:CircleDashed, color:'#83caff',
    hint:'Choose what the center of the ring shows on the Food page.'},
  weekStart: {label:'Week starts on', icon:CalendarDays, color:'#b4a5ff',
    hint:'This changes the calendar and which days count toward each week.'},
  meal: {label:'Default meal', icon:Utensils, color:'#ffba6d',
    hint:'Automatic picks a meal based on the time of day. You can always choose another meal when logging.'},
  units: {label:'Micronutrients', icon:Leaf, color:'#70dca1',
    hint:'Choose the starting units for vitamins and minerals. You can switch units while entering a food.'},
  showRecent: {label:'Show recent foods', icon:History, color:'#81c4ff'},
  sliders: {label:'Use sliders', icon:SlidersHorizontal, color:'#d4d5dd'},
  calorieStep: {label:'Calorie slider step', icon:Flame, color:'#d4d5dd',
    hint:'How much the calorie slider moves with each step. Tap the number above a slider to enter an exact amount.'},
  gramStep: {label:'Gram slider step', icon:Weight, color:'#d4d5dd',
    hint:'How much the protein, carbs and fat sliders move with each step. Tap the number above a slider to enter an exact amount.'},
  startPage: {label:'Start page', icon:House, color:'#8fbdff',
    hint:'Choose which page opens when you launch Graphite.'},
  reduceMotion: {label:'Reduce motion', icon:Wind, color:'#b6a5ff'},
  privacy: {label:'Data & privacy', icon:ShieldCheck, color:'#70dca1'}
};

// Keep the originating tab mounted. Browser and Android Back follow the same
// two steps as the close button in a picker and the back button on Settings.
const session = performance.timeOrigin;
export function useSettingsNavigation() {
  const [screen,setScreen] = useState(null);
  const trigger = useRef(null);
  useEffect(()=>{
    function sync({state}) {
      const page = state?.graphite===session ? state.screen : null;
      setScreen(page);
      if (!page) requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}));
    }
    window.addEventListener('popstate',sync);
    return ()=>window.removeEventListener('popstate',sync);
  },[]);
  function visit(next) {
    if (next==='settings') trigger.current=document.querySelector('header button[aria-label="Settings"]');
    try { history.pushState({graphite:session,screen:next},''); } catch { /* Embedded local files can restrict history. */ }
    setScreen(next);
  }
  function back() {
    if (history.state?.graphite===session && history.state.screen===screen) history.back();
    else setScreen(screen==='settings'?null:'settings');
  }
  return {screen,visit,back};
}

const display = (value,name)=>name==='calorieStep'?value+' kcal':name==='gramStep'?value+' g':value==='Saved'?'Saved foods':value;
function SettingRow({name,value,activate}) {
  const {label,icon:Icon,color} = settings[name];
  const toggle = typeof value==='boolean';
  return <button type="button" className="setting-row" onClick={activate} aria-label={label}
    role={toggle?'switch':undefined} aria-checked={toggle?value:undefined}
    aria-haspopup={toggle?undefined:'dialog'} aria-describedby={!toggle && value?'current-'+name:undefined}>
    <span className="setting-symbol" style={{'--tone':color}}><Icon size={19} strokeWidth={2.1} aria-hidden="true"/></span>
    <span className="setting-name">{label}</span>
    {toggle ? <span className="setting-switch" aria-hidden="true"/> :
      <span className="setting-end" id={'current-'+name}>
        {value && <span>{display(value,name)}</span>}<ChevronRight size={17} aria-hidden="true"/>
      </span>}
  </button>;
}

function Choices({name,value,choose}) {
  return <div className="sheet-scroll setting-picker">
    <p>{settings[name].hint}</p>
    <div className="option-list">
      {choices[name].map(option=>
        <button key={option} aria-pressed={option===value} onClick={()=>choose(option)}>
          {display(option,name)}{value===option && <Check size={20} strokeWidth={2.5} aria-hidden="true"/>}
        </button>)}
    </div>
  </div>;
}

const backupLabel = {saved:'Backed up',saving:'Backing up…',opening:'Connecting…',problem:'Not backed up',none:'Not backed up'};
export function SettingsPage({screen,visit,back,data,backup,save,restore,warning}) {
  const {preferences,goals,microGoals} = data;
  const changed = Object.keys(microGoals||{}).length;
  const backButton = useRef(null);
  useLayoutEffect(()=>{ backButton.current.focus({preventScroll:true}); },[]);
  function change(name,value) {
    save({preferences:{...preferences,[name]:value}});
  }
  const values = {...preferences,goals:number(goals.Calories)+' kcal',
    privacy:backupLabel[backup.mode],
    microGoals:changed?changed+' changed':'Recommended'};
  return <main className="settings-page" aria-labelledby="settings-title"
    onKeyDown={e=>{if (screen==='settings' && e.key==='Escape') {e.preventDefault();back();}}}>
    <header>
      <button className="glass circle" aria-label="Back" ref={backButton} onClick={back}><ChevronLeft size={24} strokeWidth={2.2}/></button>
      <h1 id="settings-title">Settings</h1>
    </header>
    <div className="settings-scroll">
      {warning}
      {groupsFor(preferences.sliders).map(([title,names])=><section className="setting-group" key={title} aria-label={title}>
        <h2>{title}</h2>
        <div className="surface">
          {names.map(name=><SettingRow key={name} name={name} value={values[name]}
            activate={()=>typeof values[name]==='boolean'?change(name,!values[name]):visit(name)}/>)}
        </div>
      </section>)}
    </div>
    {screen!=='settings' && <Sheet key={screen} kind={screen==='microGoals'?'micros':screen} title={settings[screen].label} close={back}>
      {screen==='goals' ? <Goals goals={goals} save={next=>{save({goals:next},'Goals updated');back();}}/> :
       screen==='microGoals' ? <MicroTargets goals={microGoals} units={preferences.units} onCancel={back}
         onDone={next=>{save({microGoals:next},'Micronutrient targets updated');back();}}/> :
       screen==='privacy' ? <DataPrivacy data={data} backup={backup} save={save} restore={restore} close={back}/> :
       <Choices name={screen} value={preferences[screen]} choose={value=>{change(screen,value);back();}}/>}
    </Sheet>}
  </main>;
}

async function downloadBackup(data) {
  const text = makeBackup(data,(await loadWorkout()).currentWorkout()), filename = 'Graphite-'+dateKey()+'.json';
  // An artifact can't start a download by itself. It asks Claude to save the file.
  if (window.claude?.use) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) throw Error('Downloads unavailable');
    return downloads.save({filename,data:text});
  }
  // The Android app asks the phone where to put the file.
  if (native) return saveFile(filename,text);
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function recordCount({log,saved}) {
  return number(log.length)+(log.length===1?' entry':' entries')+' · '+number(saved.length)+(saved.length===1?' saved food':' saved foods');
}

// Only in the Android app: where the Graphite server is. The address is the one the server prints when it starts.
function ServerLink() {
  const now = link();
  const [text,setText] = useState('');
  const [error,setError] = useState('');
  function connect(e) {
    e.preventDefault();
    const next = readLink(text);
    if (!next) return setError('That is not a server address. Use the Phone line the server shows, like http://192.168.1.5:4190/#key=…');
    if (setLink(next)) restart(); else setError('The address could not be saved.');
  }
  return <form className="server-link" noValidate onSubmit={connect}>
    <h3>Graphite server</h3>
    {now ? <>
      <p>Connected to <b>{now.base.replace(/^https?:\/\//,'')}</b>. When your phone is on the same network, changes go both ways, and new versions of the app arrive by themselves.</p>
      <button type="button" className="cancel-change" onClick={()=>{ if (setLink(null)) restart(); }}>Disconnect</button>
    </> : <>
      <p>To use Graphite with your computer and your assistant, start the server with <b>--lan</b> and enter its Phone address here.</p>
      <label className="field"><span>Server address</span>
        <span className="input"><input type="text" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck="false" aria-label="Server address"
          placeholder="http://192.168.1.5:4190/#key=…" value={text} onChange={e=>{setText(e.target.value);setError('');}}/></span></label>
      {error && <div role="alert" className="form-error">{error}</div>}
      <button className="primary" disabled={!text.trim()}>Connect</button>
    </>}
  </form>;
}

const here = native ? 'on this phone' : 'in this browser';
function DataPrivacy({data,backup,save,restore,close}) {
  const file = useRef(null);
  const [pending,setPending] = useState(null);
  const [error,setError] = useState('');
  const [reading,setReading] = useState(false);
  const reset = pending==='reset';
  async function load(e) {
    const upload=e.currentTarget.files?.[0];
    e.currentTarget.value='';
    if (!upload) return;
    setError('');
    setReading(true);
    try {
      if (upload.size>32*1024*1024) throw Error();
      setPending(readBackup(await upload.text()));
    } catch {
      setError('Choose a valid Graphite backup (.json). Your data is unchanged.');
    } finally {setReading(false);}
  }
  function confirm() {
    if (reset) save({preferences:defaultPreferences},'Preferences reset');
    else if (!restore(pending)) {
      setError('Couldn’t save the backup. Check your available '+(native?'phone':'browser')+' storage. Your data is unchanged.');
      return;
    }
    close();
  }
  return <div className="sheet-scroll data-privacy">
    {pending ? <>
      <h3>{reset?'Reset preferences?':'Restore backup?'}</h3>
      {reset ? <p>This restores the default app settings. Your daily goals, saved foods, log and workouts will stay as they are.</p> :
        <><p className="backup-summary">{recordCount(pending)}</p>
          <p>This replaces your current log, saved foods, goals{pending.workout?', settings and workouts':' and settings'} with the contents of this backup.{!pending.workout && ' It has no workouts, so yours will stay as they are.'} You can’t undo this.</p></>}
      {error && <div role="alert" className="form-error">{error}</div>}
      <button className="primary" onClick={confirm}>{reset?'Reset preferences':'Restore backup'}</button>
      <button className="cancel-change" data-start="" onClick={()=>{setPending(null);setError('');}}>Cancel</button>
    </> : <>
      <h3>{recordCount(data)}</h3>
      <p role="status">{backup.mode==='saved'?(backup.kind==='server'?'Everything is also saved on your Graphite server. Changes made there, by you or by an assistant, show up here.':'Everything is backed up to your private Graphite storage on Claude. Open the same link on another device and it’s all there.'):
        backup.mode==='saving'?'Saved '+here+'. Backing up the latest changes now.':
        backup.mode==='opening'?'Saved '+here+'. Connecting to your '+(backup.kind==='server'?'Graphite server.':'private storage on Claude.'):
        backup.mode==='problem' && !data.temporary?'Saved '+here+', but the latest changes are not backed up yet. Graphite keeps trying.':
        data.temporary?'Changes are temporary. Download a backup before leaving this page.':
        native?'Graphite stores your log, saved foods, goals, settings and workouts on this phone. Removing the app removes them.':
        'Graphite stores your log, saved foods, goals, settings and workouts in this browser only. Clearing site data removes them.'}</p>
      <div className="option-list">
        <button onClick={()=>downloadBackup(data).catch(()=>setError('The backup file was not saved. Try again.'))}><Download size={19}/>Download backup</button>
        <button disabled={reading || !!data.temporary} onClick={()=>file.current.click()}><Upload size={19}/>{reading?'Reading backup…':'Restore from backup'}</button>
        <input hidden type="file" ref={file} accept=".json,application/json" onChange={load}/>
      </div>
      {error && <div role="alert" className="form-error">{error}</div>}
      <p>Backups contain your food and workout history in a readable JSON file. Keep them somewhere private.</p>
      {native && <ServerLink/>}
      <button className="reset-preferences" onClick={()=>{setError('');setPending('reset');}}><RotateCcw size={17}/>Reset preferences</button>
    </>}
  </div>;
}
