import { meals } from './log.js';

function Rays({half=false}) {
  return <g stroke="currentColor" strokeWidth="2.15" strokeLinecap="round">
    {Array.from({length:half?5:8},(_,i)=><path key={i} transform={'rotate('+(i*45-90)+' 14 14)'} d="M14 2v2.7"/>)}
  </g>;
}
export function MealIcon({meal}) {
  const icons = [
    <g transform="translate(0 2)">
      <Rays half/>
      <path fill="currentColor" d="M6.9 14a7.1 7.1 0 1 1 14.2 0Z"/>
      <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M2.5 17h23M7.7 21.5h12.6"/>
    </g>,
    <g><Rays/><circle cx="14" cy="14" r="7" fill="currentColor"/></g>,
    <g fill="currentColor">
      <path d="M12.4 3.7A11.2 11.2 0 1 0 24.3 18c.2-.6-.4-1.1-.9-.8A9.1 9.1 0 0 1 13 4.6c.3-.5 0-1-.6-.9Z"/>
      <path d="M20.3 1.9c.8 3.6 1.3 4.2 4.7 4.9-3.4.6-3.9 1.2-4.7 4.9-.7-3.7-1.2-4.3-4.7-4.9 3.5-.7 4-1.3 4.7-4.9Z"/>
    </g>,
    <g fill="currentColor">
      <path d="M14.2 8c-.1-3.9 2.4-6.3 6.3-6.6-.2 4-2.6 6.3-6.3 6.6ZM13.9 10c-3.3 0-5-2.7-8.4.3C1 14.2 5.1 25.9 10.2 26c1.7 0 2.2-.9 3.8-.9s2.1.9 3.8.9c5.2-.1 9.1-11.9 4.7-15.7-3.5-3-5.6-.3-8.6-.3Z"/>
      <path d="M13.1 11.2c0-3-.9-5.1-3.2-6.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"/>
    </g>
  ];
  return <span className={'meal-art m'+meals.indexOf(meal)} aria-hidden="true">
    <svg viewBox="0 0 28 28" width="24" height="24">{icons[meals.indexOf(meal)]}</svg>
  </span>;
}

export function Utensils() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M4.4 1.8a.78.78 0 0 1 1.56.09v5.85a.55.55 0 0 0 1.1 0l.12-5.95a.82.82 0 0 1 1.64 0l.12 5.95a.55.55 0 0 0 1.1 0V1.89a.78.78 0 0 1 1.56-.09l.56 6.25c.15 1.84-.85 3.16-2.83 3.92l.36 9.12A1.65 1.65 0 0 1 8.04 23h-.08a1.65 1.65 0 0 1-1.65-1.91l.36-9.12c-1.98-.76-2.98-2.08-2.83-3.92zM18.2 1.3c-2.3 1.35-4.51 7.05-4.51 11.23 0 .83.67 1.51 1.5 1.51h1.6l-.27 7.21A1.69 1.69 0 0 0 18.21 23c.94 0 1.7-.76 1.7-1.7V2.17c0-.99-.93-1.34-1.71-.87Z"/>
  </svg>;
}
