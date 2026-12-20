import {useEffect, useRef} from 'react';

// Keep vertical scrolling and pinch zoom native. Only a deliberate horizontal
// gesture owns the pointer, so a swipe across a meal can't also open its editor.
export function useDaySwipe(content,enabled,moveDay) {
  const drag = useRef(null);
  const blockClick = useRef(false);

  function clear(area) {
    drag.current=null;
    area.classList.remove('swiping');
    area.style.removeProperty('--drag-x');
  }

  useEffect(()=>{
    if (!enabled) return;
    const area=content.current;
    // Otherwise Chromium can treat the next tap as a request to stop a fling.
    function preventFling(event) {
      if (drag.current?.horizontal && event.cancelable) event.preventDefault();
    }
    area.addEventListener('touchmove',preventFling,{passive:false});
    return ()=>{
      area.removeEventListener('touchmove',preventFling);
      clear(area);
    };
  },[content,enabled]);

  if (!enabled) return {};
  return {
    onPointerDown(event) {
      const {pointerId,clientX,clientY,isPrimary,button} = event;
      if (!isPrimary || button!==0) return clear(event.currentTarget);
      blockClick.current=false;
      drag.current={pointerId,x:clientX,y:clientY};
    },
    onPointerMove(event) {
      const start=drag.current;
      if (start?.pointerId!==event.pointerId) return;
      const area=event.currentTarget;
      if (event.pointerType==='mouse' && !event.buttons) return clear(area);
      const dx=event.clientX-start.x;
      const dy=event.clientY-start.y;
      if (!start.horizontal) {
        if (Math.max(Math.abs(dx),Math.abs(dy))<10) return;
        if (Math.abs(dx)<1.4*Math.abs(dy)) return clear(area);
        start.horizontal=true;
        blockClick.current=true;
        area.setPointerCapture(event.pointerId);
        area.classList.add('swiping');
      }
      area.style.setProperty('--drag-x',Math.max(-14,Math.min(14,dx*.2))+'px');
    },
    onPointerUp(event) {
      const start=drag.current;
      if (start?.pointerId!==event.pointerId) return;
      clear(event.currentTarget);
      const dx=event.clientX-start.x;
      const dy=event.clientY-start.y;
      if (Math.abs(dx)>=44 && Math.abs(dx)>1.4*Math.abs(dy)) {
        blockClick.current=true;
        moveDay(dx<0?1:-1);
      }
    },
    onPointerCancel(event) {clear(event.currentTarget);},
    onClickCapture(event) {
      if (blockClick.current && event.detail>0) {
        event.preventDefault();
        event.stopPropagation();
      }
      blockClick.current=false;
    }
  };
}
