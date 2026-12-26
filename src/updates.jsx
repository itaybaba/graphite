import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {installApp, justOpened, lookOften, updatedTo, updater, useNewApp, useUpdate} from './update.js';
import {updating} from './release.js';
import {changesSince, news} from './news.js';

// stay: it has to be answered. The browser closes a dialog on a second Back without asking, and then it opens again.
export function Popup({title,text,notes,yes,no,close,still,stay}) {
  const dialog = useRef(null), born = useRef(0);
  useLayoutEffect(()=>{
    const node = dialog.current;
    node.showModal();
    born.current = performance.now();
    return ()=>node.close();
  },[]);
  // It opens by itself, so a tap meant for what was there before must not answer it.
  const tap = answer => ()=>{ if (performance.now()-born.current>400) answer(); };
  return <dialog ref={dialog} className={still?'popup still':'popup'} aria-labelledby="popup-title"
    onCancel={e=>{e.preventDefault(); if (!stay) close();}} onClose={()=>{ if (stay && dialog.current?.isConnected) dialog.current.showModal(); }}>
    <div className="popup-body" tabIndex={-1}>
      <h2 id="popup-title">{title}</h2>
      <p>{text}</p>
      {!!notes?.length && <><h3>What's new</h3><ul>{notes.map(note=><li key={note}>{note}</li>)}</ul></>}
    </div>
    <div className="popup-foot">
      {no && <button className="popup-no" onClick={tap(close)}>{no}</button>}
      <button className="primary" onClick={tap(yes.act)}>{yes.name}</button>
    </div>
  </dialog>;
}

// The whole screen while a new version is fetched and started. The page that comes draws the same one (src/handover.js).
function Updating({step,version,close}) {
  const dialog = useRef(null), leave = step!=='starting';
  useLayoutEffect(()=>{
    const node = dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  const html = useMemo(()=>({__html:updating(version,step==='starting'?'Starting…':'Downloading…')}),[version,step]);
  return <dialog ref={dialog} className="updating" aria-label="Updating Graphite" onCancel={e=>{e.preventDefault(); if (leave) close();}}>
    {step==='failed'
      ? <div tabIndex={-1}><h2>The update stopped</h2><p>Your data is safe. Graphite tries again the next time you open it.</p></div>
      : <div tabIndex={-1} dangerouslySetInnerHTML={html}/>}
    {leave && <button className="popup-no" onClick={close}>{step==='failed'?'OK':'Later'}</button>}
  </dialog>;
}

// Everything the person sees of an update. quiet: nothing is open or running that it would get in the way of.
// automatic: a new version may start without a tap, in plain sight when the app was just opened and otherwise unseen.
export function Updates({quiet,automatic,training,today,say}) {
  const update = useUpdate(), app = useNewApp(), {found,step} = update;
  const [from,setFrom] = useState(()=>updatedTo(news[0][0],updater.notesRead));
  const [later,setLater] = useState('');
  // Straight after an update the message is there with the first picture.
  const [shown,show] = useState(()=>updater.arrived && from!=null ? 'news' : '');
  const ready = found?.build || app;
  // Later puts it off to the next day. With automatic updates it is loaded before that anyway, when the app is put away.
  const want = from!=null ? 'news' : ready && (update.asked || later!==ready+today) ? ready : '';
  const now = useRef(null);
  now.current = {quiet,automatic,update};
  useEffect(()=>{
    if (updater.missed) say('Update failed. You still have '+APP_VERSION+'.');
    else if (updater.notesRead) say('Updated to '+APP_VERSION);
    lookOften();
  },[]);
  useEffect(()=>{
    if (!want || shown===want || step) return;
    let patience = 12;   // three seconds for GitHub to say which version it is and what is new in it
    const timer = setInterval(()=>{
      const {quiet,automatic,update} = now.current, mine = update.found?.build===want;
      if (document.visibilityState!=='visible' || (!update.asked && (!quiet() || (update.look==='looking' && patience-->0)))) return;
      if (mine && automatic && !update.asked && justOpened() && updater.itself()) return void updater.take();
      if (mine && automatic) updater.prepare().catch(()=>{}); // it is there by the time of the tap
      show(want);
    },250);
    return ()=>clearInterval(timer);
  },[want,shown,step]);
  useEffect(()=>{
    const unseen = ()=>document.visibilityState==='hidden' && now.current.automatic && now.current.quiet();
    const away = ()=>{ if (unseen()) updater.takeUnseen(unseen); };
    away();
    document.addEventListener('visibilitychange',away);
    return ()=>document.removeEventListener('visibilitychange',away);
  },[found]);
  const wait = ()=>{setLater(ready+today);show('');updater.putOff();};
  if (step) return <Updating step={step} version={found?.version} close={wait}/>;
  if (!want || shown!==want) return null;
  if (want==='news') {
    const read = ()=>{updatedTo(news[0][0],true);setFrom(null);show('');};
    return <Popup key="news" still={updater.arrived} title="Graphite was updated" text={'You now have version '+APP_VERSION+'.'} notes={changesSince(from)} yes={{name:'OK',act:read}} close={read}/>;
  }
  if (!found) return <Popup key={app} title={'Graphite '+app+' is ready'} text="The app closes to install it, and your data stays." no="Later" yes={{name:'Install',act:()=>{wait();installApp();}}} close={wait}/>;
  const name = found.version?'Version '+found.version:'A new version', notes = found.news && changesSince(news[0][0],found.news);
  return training()
    ? <Popup key="after" title="Update ready" text={name+' is here. Finish your workout first, then load it.'} notes={notes} yes={{name:'OK',act:wait}} close={wait}/>
    : <Popup key={found.build} title="Update ready" text={name+' is here. It takes a few seconds, and your data stays.'} notes={notes} no="Later" yes={{name:'Update',act:()=>{show('');updater.take(!!notes);}}} close={wait}/>;
}
