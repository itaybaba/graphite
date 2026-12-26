// Puts two versions of a running workout together, such as a set checked on the phone and one the assistant logged.
//   was: the version both sides last agreed on, mine: the one here, theirs: the one from the other side.
// What only one side changed is taken from that side. Where both changed the same number, the one here stays, and a set
// that either side logged stays logged.
const same = (a, b) => canon(a) === canon(b);
const canon = x => x === null || typeof x !== 'object' ? JSON.stringify(x) ?? 'null' : Array.isArray(x) ? '[' + x.map(canon).join() + ']'
  : '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}';
const copy = x => x === undefined ? x : JSON.parse(JSON.stringify(x));

function fields(was, mine, theirs, skip = []) {
  const out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (skip.includes(k)) continue;
    const v = same(mine[k], was[k]) ? theirs[k] : mine[k]; if (v !== undefined) out[k] = copy(v);
  }
  return out;
}
function oneSet(was, mine, theirs) {
  const s = fields(was, mine, theirs);
  if (!was.done && (mine.done || theirs.done)) {
    s.done = true;
    // Logged on one side only: its numbers are what was done.
    if (!mine.done !== !theirs.done) { const did = mine.done ? mine : theirs; for (const k of ['w', 'r', 's', 'm', 'km', 'kc']) if (did[k] !== undefined) s[k] = did[k]; }
  }
  return s;
}
// Which set of `was` each set of `now` is, or -1 for a new one. Sets have no names. New ones go to the end, and when some are gone,
// the ones that are equal at the start and at the end show which.
function places(was, now) {
  if (now.length >= was.length) return now.map((_, i) => i < was.length ? i : -1);
  let a = 0, z = 0; while (a < now.length && same(was[a], now[a])) a++;
  while (z < now.length - a && same(was[was.length - 1 - z], now[now.length - 1 - z])) z++;
  return now.map((_, i) => i >= now.length - z ? i + was.length - now.length : i);
}
function sets(was, mine, theirs) {
  const at = places(was, mine), to = places(was, theirs), out = [];
  was.forEach((s, i) => {
    const a = mine[at.indexOf(i)], b = theirs[to.indexOf(i)];
    if (a && b) out.push(oneSet(s, a, b));
    // Taken away on one side: gone, unless the other side changed it or logged it.
    else if (a ? !same(a, s) : b && !same(b, s)) out.push(copy(a || b));
  });
  return [...out, ...copy(mine.filter((_, i) => at[i] < 0)), ...copy(theirs.filter((_, i) => to[i] < 0))];
}
export function mergeRun(was, mine, theirs) {
  const key = e => e.id ?? e.x, by = list => new Map(list.map(e => [key(e), e])), W = by(was.ex), M = by(mine.ex), T = by(theirs.ex);
  const order = list => list.map(key).filter(k => W.has(k)).join('\n'), moved = order(mine.ex) !== order(was.ex);
  const [first, second] = moved ? [mine.ex, theirs.ex] : [theirs.ex, mine.ex], list = [];
  const take = k => {
    const w = W.get(k), a = M.get(k), b = T.get(k);
    if (a && b) return { ...fields(w || a, a, b, ['sets']), sets: a.x !== b.x && w ? copy(a.x !== w.x ? a.sets : b.sets) : w ? sets(w.sets, a.sets, b.sets) : copy(a.sets) };
    const one = a || b; return !w || !same(one, w) ? copy(one) : null;
  };
  for (const e of first) { const n = take(key(e)); if (n) list.push(n); }
  second.forEach((e, i) => {
    if (first.some(f => key(f) === key(e))) return; const n = take(key(e)); if (!n) return;
    const before = second.slice(0, i).map(key).reverse().map(k => list.findIndex(f => key(f) === k)).find(n => n >= 0); list.splice(before === undefined ? 0 : before + 1, 0, n);
  });
  if (!list.length) return copy(mine);
  // This device stays on the exercise it shows, and keeps its own timers.
  const here = list.findIndex(e => key(e) === key(mine.ex[mine.i] || {})), out = fields(was, mine, theirs, ['ex', 'i', 'rest', 'work', 'last']);
  // Only a rest that started with a set the other side just logged comes along, when nothing counts here.
  const rest = mine.rest || (!mine.work && theirs.rest && !same(theirs.rest, was.rest) ? copy(theirs.rest) : null);
  return { ...out, last: Math.max(mine.last || 0, theirs.last || 0) || undefined, ex: list, i: Math.max(0, here >= 0 ? here : Math.min(mine.i || 0, list.length - 1)), ...(rest && { rest }), ...(mine.work && { work: mine.work }) };
}
