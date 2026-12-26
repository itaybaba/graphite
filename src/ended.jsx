import {useEffect, useState} from 'react';
import {Popup} from './updates.jsx';
import {useWorkoutEdition, useWorkoutEngine} from './vault.js';

const span = s => { const m = Math.max(1,Math.round(s/60)); return m<60 ? m+' min' : Math.floor(m/60)+' h'+(m%60 ? ' '+m%60+' min' : ''); };
const day = at => new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(at);

// A workout that was left running ended by itself (see over in workout/store.js). The next time the app is open it asks what to do with it.
// free: nothing is open that the question would land on. opening: the second copy is still being read, and may know more of its sets.
export function Ended({free,opening,say}) {
  const engine = useWorkoutEngine();
  useWorkoutEdition();
  const [asked,ask] = useState(0);
  const [sure,setSure] = useState(false);
  const run = engine?.endedWorkout(), id = run?.start || 0;
  useEffect(()=>{
    if (!engine) return;
    let patience = 12;
    const timer = setInterval(()=>{
      const id = engine.endedWorkout()?.start || 0;
      if (!id) { patience = 12; return ask(0); }
      if (document.visibilityState!=='visible' || !free() || (opening() && patience-->0)) return;
      ask(id);
    },250);
    return ()=>clearInterval(timer);
  });
  useEffect(()=>setSure(false),[id]);
  if (!id || asked!==id) return null;
  const end = keep => { engine.endWorkout(keep); say(keep?'Workout saved':'Workout discarded'); };
  const sets = run.sets+(run.sets===1?' set':' sets');
  if (!run.sets) return <Popup key="none" stay title="Your workout has ended" text={run.name+' from '+day(id)+' ran for 4 hours without a logged set, so there is nothing to save.'} yes={{name:'OK',act:()=>end(false)}}/>;
  return sure
    ? <Popup key="sure" stay title="Discard this workout?" text={run.sets===1?'The set you logged in it is not saved.':'The '+sets+' you logged in it are not saved.'} no="Discard" close={()=>end(false)} yes={{name:'Go back',act:()=>setSure(false)}}/>
    : <Popup key={id} stay title="Save your workout?" text={run.name+' from '+day(id)+' ended by itself, 4 hours after your last set. You logged '+sets+' in '+span(run.dur)+'.'}
        no="Discard" close={()=>setSure(true)} yes={{name:'Save',act:()=>end(true)}}/>;
}
