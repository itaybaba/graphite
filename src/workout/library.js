// The list the app offers is tinytrain.js. The entries of exercises.js that are not on it are kept as old: whatever names one still shows it
// in full, and the picker lists it only to someone who uses it.
import { EX } from './exercises.js';
import { TT } from './tinytrain.js';
import { STEPS } from './steps.js';

const at = new Map(EX.map((e, i) => [e[0], i]));
const offered = new Set(TT.map(t => t[0]));

// The steps come from the entry of exercises.js with the same id. The build keeps them outside the code, so the caller says how to read them.
export function library(stepsOf = () => []) {
  const row = (id, name, eq, p, s, pt, rt, k, old) => {
    const i = at.get(id);
    // steps: whether there are any, without reading them.
    return { id, name, eq, p, s, pt, rt, k, old, steps: i !== undefined || !!STEPS[id], get how() { return i === undefined ? STEPS[id] || [] : EX[i][6] || stepsOf(i); } };
  };
  return [
    ...TT.map(t => row(...t)),
    ...EX.filter(e => !offered.has(e[0])).map(e => row(e[0], e[0].replace(' - Medium Grip', ''), e[1], e[2], e[3], e[4], e[5], undefined, true))
  ];
}
