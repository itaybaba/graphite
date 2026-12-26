// How widgets sit on the Home screen. No page access in here.
//
// The screen is four columns wide. What is saved is a list in order: which widget, its column and its size.
// The row is never saved: each widget rests on whatever is above it in its own columns. So two widgets can't overlap,
// and a list from a backup or from another device can't be a broken one.
export const COLUMNS = 4;
const TALLEST = 6, MOST = 2000;
const whole = (n,low,high)=>Number.isInteger(n) && n>=low && n<=high;
export function validHome(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), good = [];
  for (const item of list) {
    if (good.length===MOST) break;
    const {id,x,w,h} = item || {};
    if (typeof id!=='string' || !/^[\w .-]{1,80}$/.test(id) || seen.has(id)) continue;
    if (!whole(w,1,COLUMNS) || !whole(h,1,TALLEST) || !whole(x,0,COLUMNS-w)) continue;
    seen.add(id);
    good.push({id,x,w,h});
  }
  return good;
}
const lands = (tops,x,w)=>{ let y = 0; for (let i=x;i<x+w;i++) y = Math.max(y,tops[i]); return y; };
const rest = (tops,{x,w,h})=>{ const y = lands(tops,x,w); for (let i=x;i<x+w;i++) tops[i] = y+h; return y; };
// The same list, with the row of each widget.
export function settle(list) {
  const tops = Array(COLUMNS).fill(0);
  return list.map(item=>({...item, y:rest(tops,item)}));
}
export const rows = list=>settle(list).reduce((n,item)=>Math.max(n,item.y+item.h),0);
// From the top down and from left to right, as it is seen. Sorting a list this way never changes the picture, and every
// change below gives its list back in this order: otherwise a widget could be saved behind others that are drawn next to
// it or under it, and would fall below them when it grows.
export const reading = list=>settle(list).sort((a,b)=>a.y-b.y || a.x-b.x);
const tidy = list=>reading(list).map(({y,...item})=>item);
const without = (list,id)=>list.filter(item=>item.id!==id);
// A new widget goes to the highest free place at the end.
export function add(list,id,[w,h]) {
  if (list.some(item=>item.id===id)) return list;
  const tops = Array(COLUMNS).fill(0);
  list.forEach(item=>rest(tops,item));
  let x = 0;
  for (let i=1;i<=COLUMNS-w;i++) if (lands(tops,i,w)<lands(tops,x,w)) x = i;
  return tidy([...list,{id,x,w,h}]);
}
export const remove = (list,id)=>tidy(without(list,id));
// The same place for a widget that is set to something else.
export const rename = (list,id,to)=>list.some(item=>item.id===to)?list:list.map(item=>item.id===id?{...item,id:to}:item);
export const resize = (list,id,[w,h])=>tidy(tidy(list).map(item=>item.id===id?{...item,w,h,x:Math.min(item.x,COLUMNS-w)}:item));
// How low the others are together. The lower this is, the fewer holes there are.
const depth = (settled,id)=>settled.reduce((n,item)=>n+(item.id===id?0:item.y),0);
// Puts a widget as close as possible to where it is held: column x, and y in rows, which can be a fraction.
// Every place in the order is tried. Between equally close ones, the one with the fewest holes wins, and then the one
// that moves the fewest others.
export function move(list,id,x,y) {
  const now = reading(list), own = now.find(item=>item.id===id);
  if (!own) return list;
  const {y:row,...held} = own, item = {...held, x:Math.max(0,Math.min(COLUMNS-held.w,Math.round(x)))};
  // Still nearest to its own place.
  if (item.x===held.x && Math.abs(y-row)<.5) return list;
  const others = remove(list,id), before = new Map(now.map(other=>[other.id,other.y]));
  const above = Array(COLUMNS).fill(0), far = [Math.abs(lands(above,item.x,item.w)-y)];
  for (const other of others) { rest(above,other); far.push(Math.abs(lands(above,item.x,item.w)-y)); }
  const nearest = Math.min(...far);
  // Its own place is still the nearest one. Only a pull down by a row or more lets those below it pass.
  if (item.x===held.x && Math.abs(y-row)<=nearest+1e-9 && y-row<1) return list;
  let best = null;
  far.forEach((off,at)=>{
    if (off>nearest+1e-9) return;
    const next = settle([...others.slice(0,at),item,...others.slice(at)]), low = depth(next,id);
    const moved = next.filter(other=>other.id!==id && before.get(other.id)!==other.y).length;
    if (!best || low<best.low || (low===best.low && moved<best.moved)) best = {low,moved,next};
  });
  // Held over one of the same size in other columns, the two change places when that leaves fewer holes.
  const twin = item.x!==held.x && now.find(other=>other.x===item.x && other.w===item.w && other.h===item.h && Math.abs(other.y-y)<.5);
  if (twin) {
    const next = settle(now.map(other=>other===own?{...twin,x:held.x}:other===twin?item:other));
    if (depth(next,id)<best.low) best = {next};
  }
  return tidy(best.next);
}
// For the arrow keys: up (-1) or down (1) past the nearest widget that is in the way. An order that would look the same
// on the screen is no step.
export function step(list,id,by) {
  const now = reading(list), from = now.findIndex(item=>item.id===id);
  if (from<0) return list;
  const others = without(now,id);
  let best = null;
  for (let to=from+by; to>=0 && to<now.length; to+=by) {
    const next = settle([...others.slice(0,to),now[from],...others.slice(to)]), {y} = next.find(item=>item.id===id), low = depth(next,id);
    if (!best && (y-now[from].y)*by<=0) continue;
    if (best && y!==best.y) break;
    if (!best || low<best.low) best = {y,low,next};
  }
  return best?tidy(best.next):list;
}
// The size closest to where the corner is pulled to, in columns and rows. The last one stays until another is clearly
// closer, so a finger that trembles between two sizes changes nothing.
export function nearest(sizes,w,h,last) {
  const off = size=>Math.hypot(size[0]-w,size[1]-h), best = sizes.reduce((best,size)=>off(size)<off(best)?size:best);
  return last && off(last)<off(best)+.12?last:best;
}
