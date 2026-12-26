// The ways a widget can be drawn, and the sizes of each. draw.jsx draws them. No page access in here.
// The first size is the one a new widget starts with. The smallest size is only for widgets that have a short name for it.
const SMALL = [1,1], SHORT = [2,1], SQUARE = [2,2], STRIP = [4,1], WIDE = [4,2], BIG = [4,3];
export const kinds = {
  // One number: {value, unit, after, note, period}
  num:{sizes:[SHORT,SMALL]},
  // One number and how far along it is: {value, unit, note, share}
  track:{sizes:[SHORT,STRIP]},
  // Words instead of a number: {title, note}
  text:{sizes:[SHORT,STRIP]},
  // Three or four numbers side by side: {cells:[[value, unit, label]]}
  facts:{sizes:[STRIP,SQUARE]},
  // Names with a value: {rows:[[name, value]], when, total}
  list:{sizes:[WIDE,SQUARE,BIG]},
  // A table: {head:[…], rows:[[…]]}
  table:{sizes:[WIDE,BIG]},
  // Bars lying down, up to four: {rows:[{name, value, text, now}], full, note}. rows is the same with up to seven.
  lanes:{sizes:[SQUARE,WIDE]},
  rows:{sizes:[BIG]},
  // Bars standing up: {value, unit, when, points:[{value, now, label, was}], mark, least}. pins stand for averages.
  bars:{sizes:[SQUARE,WIDE]},
  pins:{sizes:[SQUARE,WIDE]},
  // Bars above and below a middle line: {value, unit, when, points:[{value, now, label}]}
  swing:{sizes:[SQUARE,WIDE]},
  // {value, unit, when, points:[{value}], mark, before:[{value}]}
  line:{sizes:[SQUARE,WIDE]},
  // Two amounts against each other: {value, unit, when, points:[{x, y, now}], x, y}
  scatter:{sizes:[SQUARE,WIDE]},
  // Squares that get lighter: {value, unit, when, rows:[{label, cells:[0…1 or null]}]}
  heat:{sizes:[SQUARE,WIDE]},
  // The days of this month: {value, unit, when, day:day=>0…1 or null}
  month:{sizes:[SQUARE]},
  // Circles that fill up, thirty at most: {value, unit, when, dots:[0…1 or null]}
  dots:{sizes:[SQUARE]},
  // Yes, no or unknown in a row: {value, unit, note, marks:[true, false or null]}
  ticks:{sizes:[STRIP,SHORT]},
  // Names that are lit or not: {value, unit, when, items:[[name, true, false or null]]}
  checks:{sizes:[WIDE]},
  // A share of a whole: {share, value, unit, note}
  ring:{sizes:[SQUARE]},
  // The parts of a whole, two to four: {parts:[{key, value}]}
  stack:{sizes:[SQUARE,STRIP]},
  // Where a value is between two ends: {value, unit, when, at, low, high, mark} with at and mark from 0 to 1
  range:{sizes:[SQUARE,STRIP]},
  // Muscles on the body: {lit:{muscle:1…3}, note}
  body:{sizes:[SQUARE,BIG]}
};
