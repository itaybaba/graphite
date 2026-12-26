// The server's own copy of the app: the food log and the workouts as the app knows them, kept in step with the store.
// A change made here (by an MCP tool) becomes records like any change made in the app, so the two can never overwrite each other.
import { defaultPreferences, initialGoals } from '../src/log.js';
import { makeBook, makeCloud } from '../src/sync.js';
import { foodParts, workoutParts } from '../src/records.js';
import { blankWorkout, validWorkout } from '../src/workout/store.js';
import { makeStore } from './store.js';

export function makeHub({ file = '', log = () => {} } = {}) {
  const mem = new Map(), storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  let food = { log: [], saved: [], goals: initialGoals, preferences: defaultPreferences }, work = blankWorkout(), status = { started: false, waiting: false }, cloud = null;
  const waiters = new Set(), wake = () => { for (const f of [...waiters]) f(); };
  const foodBook = makeBook({ metaKey: 'food', storage, immutable: true, changed: () => cloud?.soon(), ...foodParts });
  const workBook = makeBook({ metaKey: 'work', storage, changed: () => cloud?.soon(), ...workoutParts });
  const store = makeStore({ file, books: [foodBook, workBook], log });
  // Like a device that opens the app for the first time: it starts empty and takes everything from the store.
  foodBook.boot(food, false); workBook.boot(work, false);
  cloud = makeCloud({
    db: store.db(), books: [foodBook, workBook], wait: 0, status: s => { status = s; wake(); },
    apply(book, records) {
      if (book === foodBook) { foodBook.commit(food); const got = book.merge(records(), food); if (got) { food = got.state; got.done(); } return; }
      workBook.commit(work); const got = book.merge(records(), work); if (got) { work = got.state; got.done(); }
    }
  });
  const until = ok => new Promise((done, fail) => {
    if (ok()) return done();
    const check = () => { if (ok()) { clearTimeout(t); waiters.delete(check); done(); } }, t = setTimeout(() => { waiters.delete(check); fail(new Error('Graphite could not finish saving. Try again.')); }, 15000);
    waiters.add(check);
  });
  return {
    store,
    ready: () => until(() => status.started),
    food: () => food,
    work: () => work,
    // next is a whole new food state, built from food() without changing it.
    setFood(next) { food = next; foodBook.commit(food); },
    // change gets a copy of the workouts to edit. The result goes through the same check as everything the app saves.
    setWork(change) { const copy = structuredClone(work); change(copy); work = validWorkout(copy); workBook.commit(work); },
    // Every change is in the store and in the file before a tool says it is done. Returns what to say when the file can't be written now.
    async settle() { for (let i = 0; i < 50 && (status.waiting || !status.started); i++) { cloud.flush(); await new Promise(r => setTimeout(r, i ? 5 : 0)); } await until(() => status.started && !status.waiting); try { await store.saved(); return ''; } catch (e) { return `The change is made. Do not make it again. It could not be written to the data file yet (${e.message}), and Graphite keeps trying.`; } },
    stop() { cloud.stop(); try { store.save(); } catch (e) { log(`The last changes could not be written to the data file (${e.message}).`); } }
  };
}
