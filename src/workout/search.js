// Exercise search that forgives: spelling slips, run-together words, the other names gym words go by, and muscles in everyday words.
// Used by the picker and by the assistant's search, so both find the same things.

// Words that are written as one or as two.
const JOINED = ['pull up', 'push up', 'chin up', 'sit up', 'step up', 'pull down', 'push down', 'press down', 'pull over', 'roll out', 'kick back', 'dead lift', 'skull crusher', 'over head', 'dumb bell', 'bar bell', 'kettle bell', 'body weight', 'ez bar', 't bar', 'v up'];
const joined = new RegExp(`\\b(${JOINED.map(p => p.replace(' ', ' ?')).join('|')})(s?)\\b`, 'g');
const flat = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(joined, (_, p, s) => p.replace(' ', '') + s);
const ODD = { calves: 'calf', flyes: 'fly', flye: 'fly', flys: 'fly', flies: 'fly', abs: 'ab', delts: 'delt', lats: 'lat', presses: 'press', crunches: 'crunch', bis: 'bi', tris: 'tri', hams: 'ham' };
const stem = w => ODD[w] || (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);
const split = s => flat(s).split(' ').filter(Boolean);
const words = s => split(s).map(stem);

// Names for the same thing. Each line: what people type and what exercises are called (first list), and the muscles the words mean.
const SAME = [
  ['chest, pec, pectoral', 'chest'], ['shoulder, delt, deltoid', 'shoulders reardelts'],
  ['front delt, front shoulder, anterior delt, front raise', ''], ['side delt, side shoulder, lateral delt, medial delt, middle delt, side raise, lat raise, lateral raise', ''],
  ['rear delt, rear shoulder, posterior delt, back delt, reverse fly, reverse pec deck, face pull', 'reardelts'],
  ['bicep, bi', 'biceps'], ['tricep, tri', 'triceps'], ['forearm, grip, wrist', 'forearms'], ['arm', 'biceps triceps forearms'],
  ['trap, trapezius, upper trap', 'traps'], ['middle back, mid back, upper back, midback, rhomboid, mid trap, lower trap', 'traps'],
  ['rotator cuff, rotator, infraspinatus, supraspinatus, subscapularis, tere, teres, teres major, teres minor', 'rotatorcuff'],
  ['lat, latissimus, back width, wing', 'lats'], ['lower back, low back, erector, spinal erector', 'lowerback'], ['back', 'lats traps lowerback rotatorcuff'],
  ['ab, abdominal, core, stomach, tummy, six pack, sixpack', 'abs'], ['oblique, side ab, love handle', 'obliques'], ['neck', 'neck'],
  ['glute, gluteus, butt, booty, buttock, bum', 'glutes'], ['abductor, abduction, outer thigh, outer hip, outer leg, side glute, glute med, glute medius', 'abductors'],
  ['adductor, adduction, inner thigh, inner leg, groin', 'adductors'], ['hip', 'glutes abductors adductors'],
  ['quad, quadricep, front thigh, front leg', 'quads'], ['hamstring, ham, back thigh, back of leg', 'hamstrings'], ['thigh', 'quads hamstrings adductors'],
  ['leg, lower body', 'quads hamstrings glutes adductors abductors calf'], ['calf, lower leg', 'calves'], ['shin, tibialis, tib', 'shins'],
  ['dumbbell, db', ''], ['barbell, bb', ''], ['kettlebell, kb', ''], ['bodyweight, bw, calisthenic, no equipment', ''], ['cable, pulley', ''], ['band, resistance band', ''], ['ezbar, curl bar', ''],
  ['single arm, one arm, single leg, one leg, one side, one handed, unilateral, single', ''],
  ['pec deck, butterfly, machine fly', ''], ['pushdown, pressdown', ''], ['skullcrusher, lying tricep extension, nose breaker', ''],
  ['overhead press, shoulder press, military press, ohp', ''], ['romanian deadlift, rdl', ''], ['stiff leg deadlift, sldl, straight leg deadlift', ''],
  ['hip thrust, glute bridge', ''], ['pullup, chinup', ''], ['back extension, hyperextension', ''], ['leg curl, hamstring curl', ''], ['leg extension, quad extension', ''],
  ['bulgarian split squat, bss', ''], ['glute ham raise, ghr', ''], ['ab wheel, ab roller, rollout', ''],
  ['run, running, jog, jogging, treadmill', ''], ['bike, bicycle, cycling, spin', ''], ['rower, rowing machine', ''], ['stair, stairmaster, step mill', '']
].map(([names, muscles]) => ({ names: names.split(', ').map(words), muscles: muscles.split(' ').filter(Boolean).map(m => m === 'calf' ? 'calves' : m) }));
const SKIP = new Set(['a', 'an', 'and', 'the', 'for', 'of', 'to', 'with', 'my', 'on', 'exercise', 'workout', 'muscle']);
// A muscle word inside these says how or with what, not which muscle.
const NOT_ABOUT = /\b(chest supported|trap bar|behind the (back|neck)|back squat)\b/g;
const ONE_SIDE = /^(single arm|single leg|single side|unilateral|one arm) /;

// ---------- what each exercise can be found by ----------
const docs = new WeakMap();
function doc(e) {
  let d = docs.get(e);
  if (!d) docs.set(e, d = { name: words(e.name), about: words(e.name.toLowerCase().replace(NOT_ABOUT, ' ')), eq: words(e.eq), extra: [...(e.pt === 'Joint Action' ? ['joint', 'action'] : []), ...(e.rt === 'c' ? ['cardio'] : [])], p: e.p, one: ONE_SIDE.test(e.name.toLowerCase() + ' ') });
  return d;
}

// ---------- spelling ----------
// How far the typed a is from the word b. One letter added, dropped, changed or swapped costs 1. The usual slips cost less: a vowel
// left out or mixed up, a double letter typed once or the other way round.
const vowel = c => 'aeiou'.includes(c);
function apart(a, b, max) {
  if (Math.abs(a.length - b.length) > max * 2) return max + 1;
  const left = j => vowel(b[j - 1]) || b[j - 1] === b[j - 2] ? .6 : 1, over = i => a[i - 1] === a[i - 2] ? .6 : 1;
  let two = [], one = [0];
  for (let j = 1; j <= b.length; j++) one[j] = one[j - 1] + left(j);
  for (let i = 1; i <= a.length; i++) {
    const row = [one[0] + over(i)];
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      row[j] = Math.min(one[j] + over(i), row[j - 1] + left(j), one[j - 1] + (x === y ? 0 : vowel(x) && vowel(y) ? .7 : 1));
      if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    two = one; one = row;
  }
  return one[b.length];
}
const head = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
let known = null, knownFor = null;
function vocabulary(list) {
  if (knownFor !== list.length) {
    knownFor = list.length; known = new Set(SAME.flatMap(g => g.names.flat()));
    for (const e of list) for (const w of doc(e).name) known.add(w);
    for (const w of ['joint', 'action', 'cardio', 'machine', 'other', 'body', 'weight']) known.add(w);
    for (const w of SKIP) known.delete(w);
  }
  return known;
}
const starts = (w, vocab) => [...vocab].some(v => v.startsWith(w));
// What one typed word may stand for: itself if it is a word or the start of one, else the closest words, else two words run together.
function read(raw, vocab) {
  const w = stem(raw);
  if (vocab.has(w)) return [[{ w, off: 0 }]];
  if (raw.length < 3 || starts(raw, vocab)) return [[{ w: raw, off: 0 }]];
  const max = raw.length < 5 ? 1 : raw.length < 8 ? 2 : 3, near = [];
  let best = max + 1;
  for (const v of vocab) { if (raw.length === 3 && v.length !== 4) continue; const d = Math.min(apart(raw, v, max), apart(raw, v + 's', max)); if (d <= max) { near.push({ w: v, off: d }); best = Math.min(best, d); } }
  if (best > 1) for (let i = 3; i <= raw.length - 3; i++) {
    const a = stem(raw.slice(0, i)), end = raw.slice(i), b = vocab.has(stem(end)) ? stem(end) : starts(end, vocab) ? end : null;
    if (vocab.has(a) && b) return [[{ w: a, off: 0 }], [{ w: b, off: 0 }]];
  }
  if (!near.length) return [[{ w: raw, off: 0 }]];
  // A long word may be one slip from one thing and two from another that is mixed up with it (abductor, adductor). Both stay.
  const lead = Math.max(...near.filter(n => n.off <= best + .01).map(n => head(w, n.w)));
  return [near.filter(n => n.off <= best + .01 && head(w, n.w) === lead || raw.length >= 8 && n.off > best + .01 && n.off <= best + 1.01).sort((a, b) => a.off - b.off).slice(0, 4)];
}
// Two typed words that are one misspelt word, such as "skul crusher".
function together(typed, vocab) {
  const out = [];
  for (let i = 0; i < typed.length; i++) {
    const a = typed[i], b = typed[i + 1];
    const one = b && !(vocab.has(stem(a)) && vocab.has(stem(b))) && JOINED.map(p => p.replace(' ', '')).find(p => apart(a + stem(b), p, 1) <= 1);
    if (one) { out.push(one); i++; } else out.push(a);
  }
  return out;
}

// The query as a list of things that must each be found. Each thing has one or more readings.
function terms(q, vocab) {
  const typed = split(q), kept = typed.filter(w => !SKIP.has(w)), slots = together(kept.length ? kept : typed, vocab).flatMap(w => read(w, vocab));
  const out = [];
  for (let i = 0; i < slots.length;) {
    let hit = null;
    for (const g of SAME) for (const n of g.names) {
      if (i + n.length > slots.length || hit && n.length <= hit.len) continue;
      const got = n.map((w, k) => slots[i + k].find(c => c.w === w));
      if (got.every(Boolean)) hit = { len: n.length, off: Math.max(...got.map(c => c.off)), said: n };
    }
    const len = hit?.len || 1, readings = [];
    const add = (said, off) => {
      const groups = SAME.filter(g => g.names.some(n => n.join(' ') === said.join(' ')));
      readings.push({ said, off, also: groups.flatMap(g => g.names).filter(n => n.join(' ') !== said.join(' ')), muscles: groups.flatMap(g => g.muscles) });
    };
    if (hit) add(hit.said, hit.off);
    // Other spellings the same letters could have meant.
    if (len === 1) for (const c of slots[i]) if (!hit || c.w !== hit.said[0]) add([c.w], c.off);
    out.push(readings); i += len;
  }
  return out;
}

// How well a phrase is in a name: 2 as whole words, 1 as the start of words, 0 not at all.
function inside(name, phrase) {
  let found = 2;
  for (const w of phrase) { if (name.includes(w)) continue; if (name.some(n => n.startsWith(w))) found = 1; else return 0; }
  return found;
}
function score(d, readings, vocab) {
  let top = 0;
  for (const r of readings) {
    const own = inside(d.name, r.said), whole = r.said.every(w => vocab.has(w));
    let s = own === 2 ? 10 : own === 1 ? (whole && r.muscles.length ? 3 : 8) : 0;
    if (s && r.muscles.length && !inside(d.about, r.said)) s = 3;
    // Another name for it only counts as whole words, so "ham" never brings the hammer curls along. When the words mean a muscle, it
    // also has to be an exercise for that muscle: "inner thigh" is not a shoulder adduction.
    if ((!r.muscles.length || r.muscles.some(m => d.p.includes(m))) && r.also.some(n => inside(d.name, n) === 2)) s = Math.max(s, 7);
    if (r.muscles.some(m => d.p.includes(m))) s = Math.max(s, 6) + (s >= 7 ? 1 : 0);
    if (inside(d.eq, r.said) || r.also.some(n => inside(d.eq, n) === 2)) s = Math.max(s, 5);
    if (inside(d.extra, r.said)) s = Math.max(s, 5);
    if (s) top = Math.max(top, s - r.off * 1.5);
  }
  return top;
}

// The exercises of list that answer q, best first; equally good ones keep the list's order. all holds every exercise there is, so that
// the spelling of one that is filtered away is still known.
export function search(list, q, all = list) {
  const vocab = vocabulary(all), t = terms(q, vocab);
  if (!t.length) return list;
  const one = t.some(rs => rs.some(r => ONE_SIDE.test(r.said.join(' ') + ' ') || r.said.join(' ') === 'single'));
  const joint = t.some(rs => rs.some(r => r.said[0] === 'joint'));
  // Asking for a muscle and nothing else lists its exercises in the list's order, the well known ones first.
  const muscles = t.length === 1 ? t[0].flatMap(r => r.muscles) : [];
  const phrase = t.length > 1 ? ` ${t.map(rs => rs[0].said.join(' ')).join(' ')}` : null;
  const rows = list.map((e, i) => {
    const d = doc(e), got = t.map(rs => score(d, rs, vocab)), n = got.filter(Boolean).length;
    let s = got.reduce((a, b) => a + b, 0);
    if (muscles.length) s = !n ? 0 : d.p.some(m => muscles.includes(m)) ? 10 : 3;
    else s += d.name.filter(w => t.some(rs => rs.some(r => r.said.some(q => w.startsWith(q)) || r.also.some(a => a.includes(w) && inside(d.name, a) === 2)))).length / d.name.length * 2
      + (phrase && ` ${d.name.join(' ')}`.includes(phrase) ? 3 : 0);
    return { e, i, n, s: s - (d.one && !one ? 4 : 0) - (e.pt === 'Joint Action' && !joint ? 3.5 : 0) - (e.old ? 1 : 0) };
  }).filter(r => r.n);
  // Everything typed has to be found. When nothing has it all, what has the most of it is shown instead.
  const most = rows.reduce((a, r) => Math.max(a, r.n), 0);
  return rows.filter(r => r.n === most && most * 2 >= t.length).sort((a, b) => b.s - a.s || a.i - b.i).map(r => r.e);
}
