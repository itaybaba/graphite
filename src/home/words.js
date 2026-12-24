// How the widgets write numbers and dates. No page access in here.
import {dateKey, dayName} from '../log.js';

const formats = [0,1,2,3,4,5,6].map(digits=>new Intl.NumberFormat('en-US',{maximumFractionDigits:digits}));
const digitsOf = size=>size>=100?0:size>=10?1:2;
// Rounded to what can be read at a glance. More than nothing is never written as 0.
export const show = n=>{ const size = Math.abs(n); return size>0 && size<.005?(size<.0005?'<0.001':formats[3].format(n)):formats[digitsOf(size)].format(n); };
// What a person typed (the weight of a set, a goal) keeps every digit.
export const typed = n=>formats[4].format(n);
// An amount next to its goal. It gets one digit more for as long as rounding would put it on the goal or on the other side of it.
export const beside = (n,goal)=>{
  const size = Math.abs(n);
  if (n===goal) return typed(n);
  if (size<.005) return show(n);
  // Judged by the text itself: 17.95 is written 18, though its binary value lies a hair under it.
  let digits = digitsOf(size), text;
  do text = formats[digits++].format(n); while (digits<7 && Math.sign(+text.replaceAll(',','')-goal)!==Math.sign(n-goal));
  return text;
};
export const count = (n,word)=>show(n)+' '+word+(n===1?'':'s');
export const amountOf = (n,unit)=>n==null?'—':show(n)+(unit?' '+unit:'');
export const ago = days=>days===0?'Today':days===1?'Yesterday':days+' days ago';
export const weekday = day=>dayName(day,{weekday:'short'});
export const letter = day=>dayName(day,{weekday:'narrow'});
export const date = (day,today=dateKey())=>dayName(day,day.slice(0,4)===today.slice(0,4)?undefined:{month:'short',day:'numeric',year:'numeric'});
// short is for the smallest tile: 15h 51m
export const duration = (minutes,short)=>{
  const m = Math.round(minutes), h = show(Math.floor(m/60)), [hours,mins] = short?['h','m']:[' h',' min'];
  return minutes>0 && !m?'<1 min':m<60?m+' min':h+hours+(m%60?' '+m%60+mins:'');
};
// 100% is only written for exactly 100: just under it is 99%, just over it 101%.
export const percent = n=>{ const p = +n.toFixed(6); return n>0 && p<.5?'<1%':(p<100?Math.min(99,Math.round(p)):p>100?show(Math.max(101,Math.round(p))):100)+'%'; };
// The shares of one whole, in any unit, as texts that add up to 100. A part under 1 takes one point, so nothing else reads 100%.
export function percents(values) {
  const all = values.reduce((sum,n)=>sum+(n||0),0);
  if (!all) return values.map(()=>'0%');
  const parts = values.map((n,i)=>({i,part:(n||0)/all*100})), small = parts.filter(p=>p.part>0 && p.part<1), rest = parts.filter(p=>p.part>=1);
  const free = 100-small.length, big = rest.reduce((sum,p)=>sum+p.part,0), text = values.map(()=>'0%');
  for (const p of small) text[p.i] = percent(p.part);
  for (const p of rest) { p.exact = p.part/big*free; p.n = Math.floor(p.exact+1e-9); }
  let over = free-rest.reduce((sum,p)=>sum+p.n,0);
  for (const p of [...rest].sort((a,b)=>(b.exact-b.n)-(a.exact-a.n) || a.i-b.i)) if (over-->0) p.n++;
  for (const p of rest) text[p.i] = p.n+'%';
  return text;
}
export const clamp = n=>Math.max(0,Math.min(1,n||0));
// ems is how wide a text is in its own font size: the widths of the letters of Inter, and a little more for bold.
export const widths = [['ijl',.26],[" I’.,:;'",.31],['t',.35],['fr()/1',.41],['-',.47],['szxkvLcyJaeF7',.58],['uonhE5bdgpqPZ23689',.62],['wm%WM—',.95],['ABCDGHKNOQRUVXY',.76]];
export const ems = text=>[...String(text)].reduce((n,c)=>n+(widths.find(([letters])=>letters.includes(c))?.[1] || .67),0);
