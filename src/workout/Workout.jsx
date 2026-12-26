import {useLayoutEffect, useRef} from 'react';
import {loadWorkout, useWorkoutEngine} from '../vault.js';

// The tab itself is plain markup in one lasting shadow root, so a running workout keeps its timers on every other tab.
export function Workout({scroller}) {
  const slot = useRef(null), engine = useWorkoutEngine();
  // On the first paint this effect runs before the ref of the <main> around it is filled in.
  useLayoutEffect(()=>{
    if (!engine) { loadWorkout(); return; }
    return engine.attachWorkout(slot.current,scroller?.current||slot.current.closest('main'));
  },[scroller,engine]);
  return <div ref={slot}/>;
}
