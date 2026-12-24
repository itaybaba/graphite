import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {applyUpdate, installApp, updatedTo, useNewApp, useUpdate} from './vault.js';
import {changesSince, news} from './news.js';

function Popup({title,text,notes,yes,no,close}) {
  const dialog = useRef(null), born = useRef(0);
  useLayoutEffect(()=>{
    const node = dialog.current;
    node.showModal();
    born.current = performance.now();
    return ()=>node.close();
  },[]);
  // It opens by itself, so a tap meant for what was there before must not answer it.
  const tap = answer => ()=>{ if (performance.now()-born.current>400) answer(); };
  return <dialog ref={dialog} className="popup" aria-labelledby="popup-title" onCancel={e=>{e.preventDefault();close();}}>
    <div className="popup-body" tabIndex={-1}>
      <h2 id="popup-title">{title}</h2>
      <p>{text}</p>
      {notes && <><h3>What's new</h3><ul>{notes.map(note=><li key={note}>{note}</li>)}</ul></>}
    </div>
    <div className="popup-foot">
      {no && <button className="popup-no" onClick={tap(close)}>{no}</button>}
      <button className="primary" onClick={tap(yes.act)}>{yes.name}</button>
    </div>
  </dialog>;
}

// Says that there is an update, and after one what changed. It waits until nothing else is going on (quiet).
export function Updates({quiet,today}) {
  const update = useUpdate(), app = useNewApp();
  const [from,setFrom] = useState(()=>updatedTo(news[0][0]));
  const [later,setLater] = useState('');
  const [shown,show] = useState('');
  const ready = update||app;
  // Later puts it off to the next day. A new page is loaded before that anyway, when the app is put away.
  const want = from!=null ? 'news' : ready && later!==ready+today ? ready : '';
  const calm = useRef(quiet);
  calm.current = quiet;
  useEffect(()=>{
    if (!want || shown===want) return;
    const timer = setInterval(()=>{ if (document.visibilityState==='visible' && calm.current()) show(want); },500);
    return ()=>clearInterval(timer);
  },[want,shown]);
  if (!want || shown!==want) return null;
  const wait = ()=>{setLater(ready+today);show('');};
  if (want==='news') {
    const read = ()=>{updatedTo(news[0][0],true);setFrom(null);show('');};
    return <Popup key="news" title="Graphite was updated" text={'You now have version '+APP_VERSION+'.'} notes={changesSince(from)} yes={{name:'OK',act:read}} close={read}/>;
  }
  return update
    ? <Popup key={update} title="Update ready" text="A new version of Graphite is here. It takes a second, and your data stays." no="Later" yes={{name:'Update',act:()=>applyUpdate(true)}} close={wait}/>
    : <Popup key={app} title={'Graphite '+app+' is ready'} text="The app closes to install it, and your data stays." no="Later" yes={{name:'Install',act:()=>{wait();installApp();}}} close={wait}/>;
}
