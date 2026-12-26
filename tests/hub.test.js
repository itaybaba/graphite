// The Graphite server, tested the way it is used: an MCP client on one side, a copy of the app's sync code on the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { startServer } from '../hub/server.js';
import { makeHubDb } from '../src/hub.js';
import { makeBook, makeCloud } from '../src/sync.js';
import { foodParts, workoutParts } from '../src/records.js';
import { defaultPreferences, initialGoals, dateKey, readBackup } from '../src/log.js';
import { blankWorkout } from '../src/workout/store.js';

const page = id => `<!doctype html><title>Graphite</title>\n<meta name="graphite-build" content="${id}">\n<body>app</body>`;
const until = async (ok, what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await ok()) return; await new Promise(r => setTimeout(r, 20)); } assert.fail('never happened: ' + what); };
const today = dateKey();

async function world(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'graphite-hub-')), appFile = join(dir, 'index.html'); writeFileSync(appFile, page('b1'));
  const logs = []; let s = await startServer({ port: 0, dataDir: join(dir, 'data'), appFile, log: t => logs.push(t), ...options });
  const clients = [], devices = [];
  // An assistant.
  async function assistant() { const c = new Client({ name: 'test', version: '1' }); await c.connect(new StreamableHTTPClientTransport(new URL(s.url + 'mcp'))); clients.push(c); return c; }
  // The app: the same books and the same sync code, with a Map where the browser has its storage.
  function app() {
    const disk = new Map(), storage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) };
    const d = { food: { log: [], saved: [], goals: initialGoals, preferences: defaultPreferences }, S: blankWorkout(), status: {}, build: '' };
    const foodBook = makeBook({ metaKey: 'f', storage, immutable: true, changed: () => cloud.soon(), ...foodParts }), workBook = makeBook({ metaKey: 'w', storage, changed: () => cloud.soon(), ...workoutParts });
    foodBook.boot(d.food, false); workBook.boot(d.S, false);
    const db = makeHubDb({ base: s.url.slice(0, -1), build: 'b1', onBuild: b => { d.build = b; } });
    const cloud = makeCloud({ db, books: [foodBook, workBook], wait: 5, status: x => { d.status = x; }, apply(b, records) {
      if (b === foodBook) { foodBook.commit(d.food); const got = b.merge(records(), d.food); if (got) { d.food = got.state; got.done(); } return; }
      workBook.commit(d.S); const got = b.merge(records(), d.S); if (got) { d.S = got.state; got.done(); }
    } });
    d.saveFood = next => { d.food = next; foodBook.commit(next); }; d.saveWork = () => workBook.commit(d.S);
    d.stop = () => { cloud.stop(); db.stop(); }; devices.push(d); return d;
  }
  return { dir, appFile, logs, get s() { return s; }, assistant, app,
    async restart() { for (const c of clients.splice(0)) await c.close(); for (const d of devices.splice(0)) d.stop(); await s.close(); s = await startServer({ port: 0, dataDir: join(dir, 'data'), appFile, log: t => logs.push(t), ...options }); },
    async end() { for (const c of clients) await c.close(); for (const d of devices) d.stop(); await s.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const use = async (c, name, args = {}) => { const r = await c.callTool({ name, arguments: args }); const out = r.content[0].text; if (r.isError) throw new Error(out); return JSON.parse(out); };
const refuses = async (c, name, args, why) => { const r = await c.callTool({ name, arguments: args }); assert.equal(r.isError, true, name + ' should be refused'); assert.match(r.content[0].text, why); };

test('an assistant sees every tool, described and typed', async () => {
  const w = await world(), c = await w.assistant();
  try {
    const { tools } = await c.listTools();
    assert.ok(tools.length >= 40);
    for (const t of tools) { assert.ok(t.description.length > 20, t.name); assert.equal(t.inputSchema.type, 'object'); assert.equal(typeof t.annotations.readOnlyHint, 'boolean'); }
    for (const name of ['log_food', 'delete_food_entry', 'create_plan', 'delete_plan', 'log_workout', 'update_settings', 'set_goals']) assert.ok(tools.some(t => t.name === name), name);
    assert.match(c.getInstructions(), /Graphite/);
  } finally { await w.end(); }
});

test('food: what the assistant logs reaches the app, and what the app logs reaches the assistant', async () => {
  const w = await world(), c = await w.assistant(), app = w.app();
  try {
    const a = await use(c, 'log_food', { name: 'Chicken and rice', calories: 650, protein: 48, carbs: 70, fat: 14, meal: 'Lunch', micros: { Iron: 2.5 } });
    assert.equal(a.day.eaten.calories, 650); assert.equal(a.day.remaining.calories, 1350); assert.equal(a.day.meals.Lunch[0].name, 'Chicken and rice');
    await until(() => app.food.log.length === 1, 'the app got the food');
    assert.deepEqual({ ...app.food.log[0], id: 0 }, { name: 'Chicken and rice', Calories: 650, Protein: 48, Carbs: 70, Fat: 14, Iron: 2.5, id: 0, date: today, meal: 'Lunch' });
    // Calories alone, and servings.
    await use(c, 'log_food', { calories: 120 });
    const twice = await use(c, 'log_food', { name: 'Yogurt', calories: 2170.14, protein: 10, servings: 4.75, meal: 'Snacks' });
    assert.equal(twice.logged.calories, 10308.17); assert.equal(twice.logged.servings, 4.75);
    await until(() => app.food.log.length === 3, 'three entries');
    assert.equal(app.food.log.find(e => e.name === 'Quick add').Calories, 120);
    assert.deepEqual(app.food.log.find(e => e.name === 'Yogurt').perServing, { Calories: 2170.14, Protein: 10 });
    // The app adds one.
    app.saveFood({ ...app.food, log: [...app.food.log, { id: 'fromapp', name: 'Apple', Calories: 95, date: today, meal: 'Snacks' }] });
    await until(async () => (await use(c, 'get_day')).meals.Snacks.some(e => e.id === 'fromapp'), 'the assistant sees the apple');
    // Change and delete.
    const changed = await use(c, 'update_food_entry', { id: 'fromapp', calories: 100, meal: 'Breakfast' });
    assert.equal(changed.updated.calories, 100); await until(() => app.food.log.find(e => e.id === 'fromapp')?.meal === 'Breakfast', 'the change reached the app');
    await use(c, 'update_food_entry', { id: twice.logged.id, servings: 2 });
    await until(() => app.food.log.find(e => e.name === 'Yogurt').Calories === 4340.28, 'servings changed');
    await use(c, 'delete_food_entry', { id: a.logged.id });
    await until(() => !app.food.log.some(e => e.id === a.logged.id), 'the delete reached the app');
    await refuses(c, 'delete_food_entry', { id: a.logged.id }, /No entry has this id/);
    await refuses(c, 'log_food', { calories: 10, date: '2026-02-30' }, /not a date/);
    await refuses(c, 'log_food', { calories: 10, micros: { Unobtainium: 1 } }, /not a nutrient/);
    const bad = await c.callTool({ name: 'log_food', arguments: { calories: -5 } }); assert.equal(bad.isError, true);
    const hist = await use(c, 'get_food_history'); assert.equal(hist.days.length, 1); assert.equal(hist.days[0].entries, 3);
  } finally { await w.end(); }
});

test('saved foods, goals, targets and settings', async () => {
  const w = await world(), c = await w.assistant(), app = w.app();
  try {
    const s = await use(c, 'save_food', { name: 'Protein shake', calories: 160, protein: 30 });
    await use(c, 'log_food', { name: 'Oats', calories: 300, also_save: true });
    await until(() => app.food.saved.length === 2, 'saved foods in the app'); assert.equal(app.food.saved[0].name, 'Oats');
    assert.equal((await use(c, 'list_saved_foods', { search: 'shake' })).foods[0].id, s.saved.id);
    const l = await use(c, 'log_saved_food', { name: 'protein shake', servings: 2 }); assert.equal(l.logged.calories, 320);
    await use(c, 'update_saved_food', { id: s.saved.id, calories: 170 }); await use(c, 'delete_saved_food', { id: (await use(c, 'list_saved_foods', { search: 'oats' })).foods[0].id });
    await until(() => app.food.saved.length === 1 && app.food.saved[0].Calories === 170, 'saved food changed and one deleted');
    await use(c, 'set_goals', { calories: 2400, protein: 180 });
    await use(c, 'set_micronutrient_targets', { targets: { 'Vitamin C': 200, Thiamin: 2 } });
    await use(c, 'update_settings', { start_page: 'Workout', ring_shows: 'Eaten', week_starts_on: 'Sunday', autoplay_seconds: 30 });
    await until(() => app.food.goals.Calories === 2400 && app.food.preferences.startPage === 'Workout' && app.S.auto === 30, 'goals and settings in the app');
    assert.deepEqual(app.food.goals, { Calories: 2400, Protein: 180, Carbs: 215, Fat: 60 }); assert.deepEqual(app.food.microGoals, { 'Vitamin B1': 2, 'Vitamin C': 200 });
    assert.equal(app.food.preferences.ring, 'Eaten'); assert.equal(app.food.preferences.weekStart, 'Sunday');
    await use(c, 'set_micronutrient_targets', { targets: { 'Vitamin C': null } });
    const all = await use(c, 'get_settings'); assert.equal(all.goals.calories, 2400); assert.equal(all.micronutrient_targets.find(n => n.name === 'Vitamin C').target, 90); assert.equal(all.workout_settings.autoplay_seconds, 30);
    // The app changes a setting: the assistant sees it.
    app.saveFood({ ...app.food, preferences: { ...app.food.preferences, reduceMotion: true } });
    await until(async () => (await use(c, 'get_settings')).settings.reduce_motion === true, 'the app setting reached the assistant');
    await refuses(c, 'set_micronutrient_targets', { targets: { Kryptonite: 3 } }, /not a nutrient/);
  } finally { await w.end(); }
});

test('an exercise no longer offered is left out of search but keeps its real name and data where it is used', async () => {
  const w = await world(), c = await w.assistant();
  try {
    assert.equal((await use(c, 'search_exercises', { search: 'atlas stones' })).found, 0);
    const e = await use(c, 'get_exercise', { exercise: 'Atlas Stones' });
    assert.equal(e.name, 'Atlas Stones'); assert.deepEqual(e.main_muscles, ['Lower Back']); assert.equal(e.logged_as, 'weight_and_reps'); assert.ok(e.steps.length > 0);
    const l = await use(c, 'log_workout', { exercises: [{ exercise: 'Atlas Stones', sets: [{ weight_kg: 100, reps: 3 }] }] });
    assert.equal(l.logged.exercises[0].exercise, 'Atlas Stones');
    // Someone who has used it can find it again.
    assert.equal((await use(c, 'search_exercises', { search: 'atlas stones' })).found, 1);
    // The joint actions come up for "joint", and the new basics by name.
    const j = await use(c, 'search_exercises', { search: 'joint', limit: 100 });
    assert.equal(j.found, 95); assert.ok(j.exercises.every(x => x.movement === 'Joint Action' && x.logged_as === 'weight_and_reps'));
    assert.ok((await use(c, 'search_exercises', { search: 'cable lateral raise' })).exercises.some(x => x.name === 'Cable Lateral Raise'));
  } finally { await w.end(); }
});

test('plans, workouts and exercises', async () => {
  const w = await world(), c = await w.assistant(), app = w.app();
  try {
    assert.ok((await use(c, 'search_exercises', { search: 'bench press', equipment: 'Barbell' })).found > 0);
    const p = await use(c, 'create_plan', { name: 'Push Pull', goal: 'Build Strength', days: [
      { name: 'Push', weekday: 'Monday', exercises: [{ exercise: 'Barbell Bench Press - Medium Grip', sets: [{ count: 3, weight_kg: 60, reps: 8, rest_seconds: 90 }] }, { exercise: 'Pushups' }] },
      { name: 'Rest', weekday: 'Tuesday', rest_day: true }] });
    assert.equal(p.created.current, true); assert.equal(p.created.days[0].exercises[0].sets.length, 3); assert.equal(p.created.days[0].exercises[1].sets.length, 3);
    await until(() => app.S.plans.length === 1 && app.S.cur === p.created.id, 'the plan is in the app');
    assert.deepEqual(app.S.plans[0].days[0].ex[0].sets[0], { t: 'N', w: 60, r: 8, rest: 90 }); assert.equal(app.S.plans[0].days[0].day, 1); assert.equal(app.S.plans[0].days[1].rest, true);
    const pull = await use(c, 'add_plan_day', { day: { name: 'Pull', weekday: 'Wednesday', exercises: [{ exercise: 'Pullups', sets: [{ count: 4, reps: 6 }] }] } });
    await use(c, 'update_plan_day', { day_id: pull.added.id, name: 'Pull day' }); await use(c, 'update_plan', { name: 'PPL', note: 'Three days' });
    await until(() => app.S.plans[0].name === 'PPL' && app.S.plans[0].days[2]?.name === 'Pull day', 'plan edits in the app');
    await refuses(c, 'add_plan_day', { day: { name: 'X', exercises: [{ exercise: 'Flying carpet press' }] } }, /no exercise called/);
    await refuses(c, 'add_plan_day', { day: { name: 'X', exercises: [{ exercise: 'press' }] } }, /matches \d+ exercises/);
    // A workout from start to finish.
    const push = p.created.days[0].id, run = await use(c, 'start_workout', { day_id: push }); assert.equal(run.started.name, 'Push Workout');
    await until(() => app.S.run?.name === 'Push Workout', 'the app shows the running workout');
    await refuses(c, 'start_workout', { day_id: push }, /already running/); await refuses(c, 'delete_plan', { plan_id: p.created.id }, /End the running workout/); await refuses(c, 'finish_workout', {}, /No set is done/);
    await use(c, 'log_workout_set', { weight_kg: 62.5, reps: 8 }); await use(c, 'log_workout_set', { weight_kg: 62.5, reps: 7 }); const third = await use(c, 'log_workout_set', { reps: 6 });
    assert.equal(third.running.current_exercise, 2); assert.equal(third.running.exercises[0].sets[2].weight_kg, 60);
    await until(() => app.S.run?.ex[0].sets.every(s => s.done), 'logged sets reached the app');
    const done = await use(c, 'finish_workout'); assert.equal(done.saved.exercises.length, 1); assert.equal(done.saved.exercises[0].sets.length, 3);
    await until(() => !app.S.run && app.S.log.length === 1, 'the finished workout is in the app');
    assert.equal(app.S.log[0].id, 'w' + app.S.log[0].at); assert.deepEqual(app.S.log[0].ex[0].sets[0], { t: 'N', w: 62.5, r: 8, rest: 90 });
    assert.equal(app.S.plans[0].days[0].ex[0].sets[0].w, 62.5, 'the plan keeps the weights that were lifted');
    // One that is already over.
    const old = await use(c, 'log_workout', { name: 'Morning run', date: '2026-12-01', start_time: '07:30', minutes: 32, exercises: [{ exercise: 'Running, Treadmill', sets: [{ minutes: 30, km: 5, kcal: 320 }] }] });
    assert.equal(old.logged.exercises[0].sets[0].km, 5);
    await until(() => app.S.log.length === 2, 'the logged workout is in the app');
    assert.equal((await use(c, 'list_workouts')).found, 2); assert.equal((await use(c, 'get_workout', { workout_id: old.logged.id })).minutes, 32);
    await use(c, 'update_workout', { workout_id: old.logged.id, minutes: 35, date: '2026-12-02' }); await use(c, 'delete_workout', { workout_id: done.saved.id });
    await until(() => app.S.log.length === 1 && app.S.log[0].dur === 2100 && app.S.log[0].date === '2026-12-02', 'workout edits in the app');
    // Exercises: notes, goals, favorites, custom.
    await use(c, 'add_exercise_note', { exercise: 'Pullups', text: 'Use the wide bar' }); await use(c, 'set_exercise_goal', { exercise: 'Barbell Bench Press - Medium Grip', one_rep_max_kg: 100 }); await use(c, 'set_favorite_exercise', { exercise: 'Pullups', favorite: true });
    const mine = await use(c, 'create_custom_exercise', { name: 'Sled push', main_muscle: 'Quads', other_muscles: ['Glutes'], equipment: 'Other', logged_as: 'reps_and_duration' });
    await until(() => app.S.custom.length === 1 && app.S.favs.includes('Pullups') && app.S.goals['Barbell Bench Press - Medium Grip'] === 100 && app.S.notes.Pullups?.[0].t === 'Use the wide bar', 'exercise details in the app');
    const info = await use(c, 'get_exercise', { exercise: 'pullups' }); assert.equal(info.favorite, true); assert.equal(info.notes.length, 1); assert.ok(info.steps.length > 0);
    // A pop-up note: armed in the app, marked as such for the assistant, blank text refused like in the app.
    const popped = await use(c, 'add_exercise_note', { exercise: 'Pullups', text: 'Grip wider today', pop_up: true }); assert.equal(popped.note.pop_up, true); assert.match(popped.note.time, /^\d\d:\d\d$/);
    await until(() => app.S.notes.Pullups?.some(n => n.id === popped.note.id && n.pop === true && n.at > 0), 'the popup note in the app');
    assert.deepEqual((await use(c, 'get_exercise', { exercise: 'pullups' })).notes.map(n => !!n.pop_up).sort(), [false, true]);
    await refuses(c, 'add_exercise_note', { exercise: 'Pullups', text: '   ', pop_up: true }, /text/i);
    await use(c, 'delete_exercise_note', { exercise: 'Pullups', note_id: popped.note.id });
    await use(c, 'delete_exercise_note', { exercise: 'Pullups', note_id: info.notes[0].id });await use(c, 'update_custom_exercise', { id: mine.created.id, name: 'Prowler push' }); await use(c, 'set_available_weights', { equipment: 'Dumbbell', weights_kg: [10, 5, 20] });
    await until(() => app.S.custom[0]?.name === 'Prowler push' && !app.S.notes.Pullups && app.S.weights.Dumbbell?.on.join() === '5,10,20', 'more exercise details in the app');
    await use(c, 'delete_custom_exercise', { id: mine.created.id });
    // The plan goes last.
    const second = await use(c, 'create_plan', { name: 'Second', type: 'numbered_days' }); await use(c, 'set_current_plan', { plan_id: p.created.id });
    await use(c, 'delete_plan_day', { day_id: pull.added.id }); const gone = await use(c, 'delete_plan', { plan_id: p.created.id }); assert.equal(gone.current_plan, 'Second');
    await until(() => app.S.plans.length === 1 && app.S.cur === second.created.id && !app.S.custom.length, 'the plan is gone from the app');
    assert.equal(app.S.log.length, 1, 'logged workouts stay');
    // The app deletes the last plan: the assistant sees none.
    app.S.plans = []; app.S.cur = null; app.saveWork();
    await until(async () => (await use(c, 'list_plans')).plans.length === 0, 'the assistant sees the plan deleted in the app');
  } finally { await w.end(); }
});

test('everything is still there after the server restarts, and a backup can be restored', async () => {
  const w = await world();
  try {
    let c = await w.assistant();
    await use(c, 'log_food', { name: 'Soup', calories: 210 }); await use(c, 'create_plan', { name: 'Kept' });
    const b = await use(c, 'export_backup'), other = await use(c, 'export_backup'); assert.ok(existsSync(b.file)); assert.notEqual(other.file, b.file); assert.ok(existsSync(other.file)); const back = readBackup(readFileSync(b.file, 'utf8')); assert.equal(back.log[0].name, 'Soup'); assert.equal(back.workout.plans[0].name, 'Kept');
    await w.restart(); c = await w.assistant();
    assert.equal((await use(c, 'get_day')).meals[(await use(c, 'get_day')).meals.Breakfast.length ? 'Breakfast' : Object.entries((await use(c, 'get_day')).meals).find(([, l]) => l.length)[0]][0].name, 'Soup');
    assert.equal((await use(c, 'list_plans')).plans[0].name, 'Kept');
    // An app that was offline with its own changes joins after the restart: both sides keep theirs.
    const app = w.app(); app.saveFood({ ...app.food, log: [{ id: 'offline', name: 'Banana', Calories: 105, date: today, meal: 'Snacks' }] });
    await until(async () => app.food.log.length === 2 && (await use(c, 'get_day')).eaten.calories === 315, 'both copies have both foods');
    // A data file that cannot be read is set aside, never written over.
    await w.restart(); const file = join(w.dir, 'data', 'data.json'); await w.s.close(); writeFileSync(file, '{broken');
    await w.restart(); assert.ok(w.logs.some(t => /could not be read/.test(t))); c = await w.assistant(); assert.equal((await use(c, 'get_day')).eaten.calories, 0);
  } finally { await w.end(); }
});

test('the app hears about a new version, and only this server\'s own pages may talk to it', async () => {
  const w = await world(), app = w.app();
  try {
    const base = w.s.url, get = (path, headers) => fetch(base + path, { headers });
    const home = await get(''); assert.equal(home.status, 200); const html = await home.text(); assert.match(html, /name="graphite-hub"/); assert.equal(home.headers.get('etag'), '"b1"'); assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert.equal((await get('', { 'If-None-Match': '"b1"' })).status, 304);
    await until(() => app.status.started, 'the app is connected'); assert.equal(app.build, '');
    writeFileSync(w.appFile, page('b2'));
    await until(() => app.build === 'b2', 'the app was told about the new version', 12000);
    assert.equal((await get('')).headers.get('etag'), '"b2"');
    // Another site, in a browser on this computer.
    assert.equal((await get('api/sync?since=0', { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await fetch(base + 'mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' }, body: '{}' })).status, 403);
    assert.equal((await fetch(base + 'api/sync', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"docs":[]}' })).status, 415);
    // A name that is not this computer's (DNS rebinding).
    const status = await new Promise((ok, no) => import('node:http').then(({ default: http }) => http.get({ host: '127.0.0.1', port: w.s.port, path: '/api/sync?since=0', headers: { Host: 'evil.example' } }, r => { r.resume(); ok(r.statusCode); }).on('error', no)));
    assert.equal(status, 403);
    assert.equal((await get('nothing')).status, 404);
  } finally { await w.end(); }
});

test('another program holds the data file for a while: the server goes on, says so, and writes it later', async () => {
  const w = await world(), file = join(w.dir, 'data', 'data.json');
  try {
    // A folder in its place stands in for a file that cannot be replaced.
    mkdirSync(join(file, 'held'), { recursive: true }); const c = await w.assistant();
    const row = id => ['e/' + today + '/' + id, 0, Date.now(), 1, { id, name: id, Calories: 1, date: today, meal: 'Lunch' }];
    const send = id => fetch(w.s.url + 'api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docs: [[`food/${today.slice(0, 4)}/days/${today}`, { r: [row(id)] }]] }) });
    assert.equal((await send('app')).status, 500); assert.equal((await fetch(w.s.url + 'api/health')).status, 200);
    const said = await use(c, 'log_food', { name: 'Pizza', calories: 300, meal: 'Lunch' }); assert.equal(said.logged.name, 'Pizza'); assert.match(said.warning, /change is made/);
    assert.equal(w.logs.filter(l => /could not be written/.test(l)).length, 1);
    // Held only for a moment: nobody notices.
    setTimeout(() => rmSync(file, { recursive: true }), 700); assert.equal((await send('late')).status, 200);
    assert.deepEqual(readFileSync(file, 'utf8').match(/"name":"\w+"/g).sort(), ['"name":"Pizza"', '"name":"app"', '"name":"late"']);
    assert.equal((await use(c, 'log_food', { name: 'Tea', calories: 1, meal: 'Lunch' })).warning, undefined);
  } finally { await w.end(); }
});

test('on the home network a key is needed', async t => {
  const mine = Object.values(networkInterfaces()).flat().find(a => a && a.family === 'IPv4' && !a.internal)?.address;
  if (!mine) return t.skip('this computer has no network address');
  const w = await world({ lan: true });
  try {
    const base = `http://${mine}:${w.s.port}/`; assert.ok(w.s.key.length >= 20); assert.match(w.s.phone[0], /#key=/);
    assert.equal((await fetch(base)).status, 200, 'the app itself opens');
    assert.equal((await fetch(base + 'api/sync?since=0')).status, 401);
    assert.equal((await fetch(base + 'api/sync?since=0', { headers: { Authorization: 'Bearer wrong' } })).status, 401);
    assert.equal((await fetch(base + 'mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
    assert.equal((await fetch(base + 'api/sync?since=0', { headers: { Authorization: 'Bearer ' + w.s.key } })).status, 200);
  } finally { await w.end(); }
});

test('assistants that start a program (stdio) reach the same data, and start the server when it is not running', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'graphite-stdio-')), appFile = join(dir, 'index.html'); writeFileSync(appFile, page('b1'));
  const probe = await startServer({ port: 0, dataDir: join(dir, 'probe') }), port = probe.port; await probe.close(); // a free port
  const args = [fileURLToPath(new URL('../hub/server.js', import.meta.url)), '--stdio', '--port', String(port), '--data', join(dir, 'data'), '--app', appFile];
  const open = async () => { const c = new Client({ name: 'test', version: '1' }); await c.connect(new StdioClientTransport({ command: process.execPath, args, stderr: 'pipe' })); return c; };
  let pid = 0;
  try {
    const one = await open(); assert.ok((await one.listTools()).tools.length >= 40);
    await use(one, 'log_food', { name: 'Toast', calories: 180 });
    pid = (await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()).pid; assert.ok(pid > 0);
    await one.close();
    // A second assistant, later: the server is still there with the data.
    const two = await open(); assert.equal((await use(two, 'get_day')).eaten.calories, 180); await two.close();
  } finally { if (pid) try { process.kill(pid); } catch { /* already gone */ } await new Promise(r => setTimeout(r, 300)); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});

test('an app that has not seen the newest running workout gets that first', async () => {
  const w = await world(), c = await w.assistant(), base = w.s.url.slice(0, -1);
  try {
    const post = (docs, rev, epoch) => fetch(base + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docs, rev, epoch }) }).then(r => r.json()), now = () => fetch(base + '/api/sync?since=0').then(r => r.json());
    const run = (t, w1) => ['state/run', { r: [['r/1000', 0, t, 1, { start: 1000, name: 'Push', i: 0, ex: [{ id: 'e', x: 'Barbell Squat', sets: [{ t: 'N', w: w1, r: 5, rest: 60 }] }] }]] }], first = await now(), weight = async () => (await now()).docs['state/run'].r[0][4].ex[0].sets[0].w;
    const a = await post([run(5, 50)], first.rev, first.epoch); assert.equal(a.stale, undefined); assert.equal(await weight(), 50);
    const b = await post([run(9, 60), ['saved/a', { r: [] }]], first.rev, first.epoch); assert.deepEqual(b.stale, ['state/run']); assert.equal(await weight(), 50);
    assert.equal((await post([run(9, 60)], b.rev, first.epoch)).stale, undefined); assert.equal(await weight(), 60);
    // An app from before 0.35 does not say what it has seen.
    await post([run(12, 70)]); assert.equal(await weight(), 70);
  } finally { await w.end(); }
});
