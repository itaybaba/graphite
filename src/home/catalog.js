// Every widget there is. No two of them show the same thing: what only differs in the nutrient, the muscle, the exercise, the meal,
// the total or the number of days is one widget with a setting. The ids are saved with the Home screen, so an id never changes its
// meaning and is never used again.
import {lifts, options, offered, fill, plainName} from './options.js';
import {base} from './base.js';
import {more} from './more/index.js';
import {kinds} from './kinds.js';

const order = ['Overview','Calories','Macros','Nutrients','Vitamins & minerals','Meals','Foods','Food & training','Training','Plan','Muscles','Exercises','Cardio','Milestones'];
// One entry for each part, and in it one list for each heading, whichever files they come from.
const sources = order.map(part=>{
  const sections = new Map();
  for (const [about,list] of [...base,...more].filter(one=>one[0]===part).flatMap(one=>one[1])) sections.set(about,[...sections.get(about)||[],...list]);
  return [part,sections];
});
export const catalog = [];
export const parts = order;
for (const [part,sections] of sources) {
  for (const [about,list] of sections) for (const w of list) {
    // asks: {key:0} can be any nutrient, {days:[7,30]} one of these. What it starts with is the first one.
    const asks = Object.entries(w.asks||{}).map(([kind,only])=>({kind, all:only || options[kind].all}));
    catalog.push({words:'', ...w, part, about, asks, sizes:w.sizes || kinds[w.kind].sizes.filter(([wide])=>wide>1 || w.small)});
  }
}
for (const {asks} of catalog) for (const {kind,all} of asks) if (kind==='lift') for (const id of all) offered.add(id);
export const types = new Map(catalog.map(w=>[w.id,w]));
// What people choose from in each part, such as the muscles: the setting that most of its widgets have.
export const chooser = Object.fromEntries(parts.map(part=>{
  const own = catalog.filter(w=>w.part===part), n = kind=>own.filter(w=>w.asks.some(ask=>ask.kind===kind && ask.all.length>4 || ask.kind===kind && kind==='meal')).length;
  const best = ['key','meal','muscle','measure','lift'].sort((a,b)=>n(b)-n(a))[0];
  return [part,n(best)?best:null];
}));

// ---------- ids ----------
// A widget on the Home screen is saved as its id and its settings: n-left.Protein. Exercise ids have signs that the save does not allow.
const wrap = value=>String(value).replace(/[^\w -]|_/g,c=>'_'+c.charCodeAt(0).toString(16)+'_');
const unwrap = text=>text.replace(/_([\da-f]+)_/g,(_,code)=>String.fromCharCode(parseInt(code,16)));
const allows = ({kind,all},value)=>all.includes(value) || (kind==='lift' && all===options.lift.all && typeof value==='string' && !!value.trim());
export function idOf(type,of={}) {
  const w = types.get(type);
  return [type,...w.asks.map(ask=>wrap(allows(ask,of[ask.kind])?of[ask.kind]:ask.all[0]))].join('.');
}
// In 0.28 every nutrient, muscle, meal, total and exercise had widgets of its own. Those are the same widgets with a setting now.
const once = {'o.split':['o-split',{days:1}], 'o.split7':['o-split',{days:7}], 'o.vitamins':['o-micros',{group:'vitamins'}], 'o.minerals':['o-micros',{group:'minerals'}],
  'o.map7':['o-map',{days:7}], 'o.map30':['o-map',{days:30}]};
// Those that were one widget for each stretch of time, or a second look at the same thing.
const joined28 = {'n.week':['n-days',{days:7}], 'n.month':['n-days',{days:30}], 'n.ring':['n-today',{look:'ring'}], 'u.sets':['u-week',{measure:'sets'}], 'u.volume':['u-week',{measure:'volume'}], 'u.map':['u-week',{measure:'sets'}], 't.week':['t-total',{span:'week'}], 't.month':['t-total',{span:'month'}],
  't.ever':['t-total',{span:'ever'}], 't.days':['t-chart',{span:'days'}], 't.weeks':['t-chart',{span:'weeks'}], 't.year':['t-chart',{span:'year'}]};
const before = {n:'key',m:'meal',t:'measure',u:'muscle',l:'lift'};
export function idNow(id) {
  if (types.has(id.split('.')[0])) return id;
  const [letter,of,rest] = id.split('.');
  if (Object.hasOwn(once,id)) return idOf(...once[id]);
  if (letter==='o' && types.has('o-'+of)) return idOf('o-'+of);
  if (!before[letter] || !rest) return id;
  const one = joined28[letter+'.'+rest], amount = letter==='m' && {calories:'Calories',protein:'Protein'}[rest], type = one?one[0]:letter+'-'+(amount?'amount':rest);
  const value = letter==='l'?lifts[of]?.[0]:of;
  return types.has(type) && value?idOf(type,{[before[letter]]:value,...(amount?{key:amount}:{}),...(one?.[1])}):id;
}
const made = new Map();
// The widget an id stands for, with its settings and its name. Nothing for one that only a newer version knows.
export function widgetOf(id) {
  if (made.has(id)) return made.get(id);
  const [type,...values] = id.split('.'), w = types.get(type);
  let one = null;
  if (w && values.length===w.asks.length) {
    const of = Object.fromEntries(w.asks.map((ask,i)=>[ask.kind,ask.kind==='days'?+values[i]:unwrap(values[i])]));
    if (w.asks.every(ask=>allows(ask,of[ask.kind]))) one = {...w,id,type,of,title:w.name,name:fill(w.name,of),small:w.small && fill(w.small,of)};
  }
  made.set(id,one);
  return one;
}
// The name with the exercise in it. Most of those are only known once the exercise list is there.
export const called = (w,train)=>w.of.lift?fill(w.title,w.of,train):w.name;

// ---------- finding one ----------
// "b 12", "b-12" and "work out" are one word.
const plain = text=>text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9& ]+/g,' ').replace(/\bb +(\d+)\b/g,'b$1').replace(/\bwork +out/g,'workout');
// These say little: calories for breakfast is about breakfast and calories. What has them too only goes first among equals.
const joining = new Set(['and','&','for','in','of','the','my']);
const wordsOf = text=>plain(text).split(' ').filter(Boolean);
// Two words next to each other also count as one, for someone who types pullup or benchpress.
const joined = words=>words.slice(1).map((word,i)=>words[i]+word);
const entry = (title,also)=>{ const name = wordsOf(title), rest = wordsOf(also); return {name,rest,pairs:[...joined(name),...joined(rest)]}; };
const index = catalog.map((w,at)=>({w, at, ...entry(plainName(w.name),[w.about,w.part,w.words].join(' '))}));
// The settings are found by their own words: chest sets is the widget with the sets of a muscle, set to chest.
const values = Object.fromEntries(['key','meal','muscle','measure','lift','group'].map(kind=>[kind,(kind==='lift'?[...new Set([...options.lift.all,...offered])]:options[kind].all).map(value=>({value,...entry(options[kind].word(value),options[kind].words(value))}))]));
values.span = options.span.all.map(value=>({value,...entry(options.span.word(value),'')}));
values.days = options.days.all.map(value=>({value,...entry(value===1?'today':value+' days','')}));
const every = [...new Set([...index,...Object.values(values).flat()].flatMap(one=>[...one.name,...one.rest]))];
// One letter too many, too few or wrong, or two neighbours swapped. The first letter has to be right.
function near(word,term) {
  if (word[0]!==term[0]) return false;
  let i = 0;
  while (i<term.length && word[i]===term[i]) i++;
  const goes = (from,to)=>word.startsWith(term.slice(from),to);
  return goes(i+1,i+1) || goes(i+1,i) || goes(i,i+1) || (term[i]===word[i+1] && term[i+1]===word[i] && goes(i+2,i+2));
}
const single = term=>term.length>3 && term.endsWith('s')?[term,term.slice(0,-1),...(term.length>5 && term.endsWith('es')?[term.slice(0,-2)]:[])]:[term];
// Every word has to be the start of a word of the widget or of one of its settings. Matches in a name come first, whole words before the
// start of one: the d of vitamin d is not the d of days. A single letter is whole for b1 and b12 too.
const has = (words,forms)=>words.some(word=>forms.some(form=>word.startsWith(form)));
const whole = (words,forms)=>words.some(word=>forms.some(form=>word===form || (form.length===1 && word[0]===form && word.slice(1)>0)));
const points = (one,forms,pairs)=>whole(one.name,forms)?3:has(one.name,forms)?2:whole(one.rest,forms)?1.5:has(one.rest,forms) || (pairs && has(one.pairs,forms))?1:0;
const add = list=>list.reduce((a,b)=>a+b,0);
function search(terms,pairs) {
  const set = Object.fromEntries(Object.entries(values).map(([kind,list])=>[kind,new Map(list.map(one=>[one.value,terms.map(forms=>points(one,forms,pairs))]).filter(([,got])=>got.some(Boolean)))]));
  const found = [];
  for (const one of index) {
    let got = terms.map(forms=>points(one,forms,pairs));
    const of = {}, sum = list=>add(list)+list.filter(Boolean).length*9;
    // The setting that explains the most words goes first: vitamin d is the vitamin and not dinner.
    for (let left = one.w.asks;left.length;) {
      let best = null;
      // Of two values that fit as well, such as 7 and 30 for days, the first one of the widget.
      for (const {kind,all} of left) for (const value of all) {
        const more = set[kind]?.get(value);
        if (!more) continue;
        const both = got.map((n,i)=>Math.max(n,more[i]));
        if (sum(both)>sum(best?.both || got)) best = {kind,value,both};
      }
      if (!best) break;
      got = best.both; of[best.kind] = best.value; left = left.filter(ask=>ask.kind!==best.kind);
    }
    if (got.every(Boolean)) found.push({w:one.w, of, score:add(got)-one.name.length/100-(one.w.asks.length-Object.keys(of).length)/20, at:one.at});
  }
  return found.sort((a,b)=>b.score-a.score || a.at-b.at);
}
// Exactly what was typed. Only if nothing has that: without the joining words, without the plural s, then as one word, then with one wrong letter.
// A word of four letters is only taken for another of about that length: zink is zinc, but milk is not military.
// Each answer is a widget and the settings that the words named.
export function find(text) {
  let terms = wordsOf(text);
  if (!terms.length) return [];
  let found = search(terms.map(term=>[term]));
  const telling = terms.filter(term=>!joining.has(term));
  if (telling.length && telling.length<terms.length) {
    const too = new Set(found.map(one=>one.w)); terms = telling;
    found = search(terms.map(term=>[term])).map(one=>too.has(one.w)?{...one,score:one.score+.5}:one).sort((a,b)=>b.score-a.score || a.at-b.at);
  }
  const forms = terms.map(single);
  if (!found.length) found = search(forms);
  if (!found.length) found = search(forms,true);
  if (!found.length) found = search(terms.map((term,i)=>term.length<4 || every.some(word=>forms[i].some(form=>word.startsWith(form)))?forms[i]:every.filter(word=>forms[i].some(form=>form.length>3 && near(word,form) && (form.length>4 || Math.abs(word.length-4)<2)))),true);
  return found;
}
