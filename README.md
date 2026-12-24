# Graphite

A calorie, nutrition and workout tracker for your phone. It works offline, keeps your data on your own device, and has no accounts, ads or analytics.

- **Food**: log calories, protein, carbs and fat by meal, plus 13 vitamins and 14 minerals, each with a daily target.
- **Workout**: build plans, log sets, and look back at your history. The exercise list is TinyTrain's 742 lifts and joint actions, plus 20 kinds of cardio. Search forgives spelling slips and knows other names and muscles in everyday words ("inner thighs", "rdl", "side delts"); "joint" lists the joint actions, for a movement that has no entry of its own.
- **Android app**: the same app as an APK.
- **Your own server**: an optional program for your computer that keeps a second copy and lets an assistant such as Claude read and change your data over MCP.

## Get it

You need Node.js 22 or newer.

```
npm ci
npm run build
```

This makes `dist/index.html`, the whole app in one file. Open it in a modern browser. The file includes the font, icons, styles and JavaScript and runs offline. It also makes `dist/graphite-hub.mjs`, the server described below. `npm run apk` makes the Android app (see **Android app**).

## Use

- Food starts empty on first launch. Tap a meal’s plus or the center plus button to log calories. A name is optional. A blank name displays as “Quick add”.
- The ring fills as you log calories. Its center shows how many calories you have left or how far over your goal you are. Edit your targets in Settings > Tracking. The three bars track protein, carbs and fat in grams. A dash means no amounts were entered for that macro.
- Tap a logged item to edit or remove it. Tap the meal name to expand or collapse a list of multiple foods. Undo reverses a recent change.
- Food opens with today in the middle. Each arrow or side date moves one day. Tap the center date to open the calendar. The **Return to today** button appears when viewing a different day. A small dot marks a day with entries. Coming back to the app after five minutes or more shows today again, unless a sheet or Settings is open.
- Turn on “Save to my foods” when you log a food to use it again later. The **Soon** tab is empty for now and is kept for a future feature.
- Quick Add shows Saved foods and Recent when available. Tap a name to adjust servings or the plus to add the listed portion immediately. Recent contains up to 20 distinct named foods you have logged.
- On the serving screen, tap the number to enter a custom amount. The plus and minus buttons adjust by half a serving. The macro preview and total calories reflect the selected amount. Editing “Nutrition per serving” here affects this log entry only.
- Home is blank until you tap **Design your home screen**. There are 900 different widgets to choose from. Many have a setting, such as the nutrient, muscle, exercise, meal or number of days, that you can change at any time. You can add, move, resize and remove them. Every change is saved as you make it, and your Home is part of backups and of the copy on the Graphite server.

## Workout

The Workout tab starts empty. Tap **Add plan** to add training days and exercises, then start a workout to log your sets. Tap a day to open it, and Back to return to the plan. During a workout, swipe left or right to move between exercises. A running workout and its timers keep going while you use the other tabs. When you end it, its weights and reps and the exercises you added go into that day of your plan. Workouts are saved on their own, apart from the food log. Every note keeps its date and time and stays with its exercise. When you add one you can tick **Pop-up note**: it then shows by itself in every later workout that reaches that exercise, until you delete it.

### Plan files

**Save to file** in a plan's menu writes the plan as JSON, and **Add plan** can import one from a file. An import is always a new plan; nothing you have is replaced. The fields have the names the assistant tools use, so an assistant can write a file too:

```json
{
  "format": "graphite-workout-plan",
  "version": 1,
  "name": "Push Pull Legs",
  "type": "weekly",
  "goal": "Bulking",
  "level": "Intermediate",
  "days": [
    { "name": "Push", "weekday": "Monday", "exercises": [
      { "exercise": "Barbell Bench Press", "sets": [
        { "count": 1, "type": "warmup", "weight_kg": 40, "reps": 10, "rest_seconds": 60 },
        { "count": 3, "type": "working", "weight_kg": 80, "reps": 8, "rest_seconds": 120 }
      ] }
    ] },
    { "name": "Rest", "weekday": "Tuesday", "rest_day": true }
  ]
}
```

Only `days` and the exercise names are needed. `type` is `weekly` or `numbered_days`; a set can also have `seconds`, `minutes`, `km` and `kcal`; `superset_with_next` ties an exercise to the next one; `custom_exercises` describes exercises that are not in the list. An exercise the app does not recognize is added as your own exercise with its name and sets, and no muscles light up for it.

## Settings

Tap the gear on any tab. Back returns to the tab and date you were viewing. Choices are saved with the rest of your data.

- **Tracking** lets you edit calorie and macro goals, set a daily target for each vitamin and mineral, show remaining or eaten calories in the ring, and choose which day starts each week in the calendar and on Home.
- **Quick Add** sets the default meal, the initial micronutrient entry units and whether to show recent foods. **Use sliders** turns calories (up to 2,000 kcal), protein (up to 200 g), carbs (up to 300 g) and fat (up to 150 g) into four number wheels side by side, with calories as the large main wheel: drag or flick a number up or down and it settles on a value, with a tick for each value it passes (a short vibration in the Android app, and a soft click sound that **Wheel sound** turns off). The step is 5, 10, 25 or 50 kcal and 1, 5 or 10 g. Each wheel starts on a dash, which means not entered and is different from 0. Without sliders, calories and macros open the app's own number keyboard with + and − on a touch screen, and take a calculation: 10+10 counts as 20. Automatic chooses the meal by time of day. Tapping a specific meal’s plus always selects that meal.
- **Workout** has **Show Autoplay button**, which is off by default. It puts the Autoplay button next to Start Workout: each set then gets a countdown and is logged when it ends.
- **App** lets you choose the theme (Graphite by default, or Dusk for midnight blue with lilac accents) and the start page, and reduce motion. The app also honors the device’s reduced motion preference.
- **Data & privacy** lets you download a JSON backup of this browser’s log, saved foods, goals, micronutrient targets, Home screen, preferences and workouts. Keep the file private. Review the counts before you confirm a restore, which replaces the current data. A backup made before the Workout tab existed has no workouts, so restoring it leaves yours alone. Reset preferences keeps the log, saved foods, goals and workouts intact.

## Vitamins and minerals

- In Quick Add or a food's editor, tap **Micronutrients**. Choose Vitamins or Minerals, or search both lists at once. Try a label name such as “folate” or its code “B9”. Tap **Done** to return to the food, then add or save it. Closing the nutrient editor discards that panel's changes and preserves the rest of the food draft.
- The app covers all [13 essential vitamins](https://medlineplus.gov/ency/article/002399.htm) and 14 minerals. Amounts are in milligrams (mg) or micrograms (µg). Vitamin A uses retinol activity equivalents (RAE), B3 uses niacin equivalents (NE), and B9 uses dietary folate equivalents (DFE). Use the units shown by each field.
- **Amount** is the default. If you have a US Nutrition Facts label for ages 4 and up, you can switch to **US %DV** and enter the printed percentage. The app converts it using [FDA Daily Values](https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels). Label percentages can be rounded, so use the absolute amount if available. Switching units by itself preserves stored values. These conversions do not change personal goals.
- Every vitamin and mineral has a daily target. It starts at the FDA Daily Value for ages 4 and up. Change any of them in **Settings > Micronutrient targets**, or tap **Use recommended** there to go back. Food shows each total next to its target.
- Expand **Micronutrients** on Food for totals. The Logged tab shows nutrients you entered. A dash means there is no recorded amount. A typed zero counts as a real reading. Totals include only known amounts, with no guesses for unrecorded nutrients.
- Tap a nutrient total and then a food to correct a value. On Food you can also add a missing amount this way. For multiple or fractional servings you enter the value per serving and see the amount for the portion in the footer. Changes affect that log entry only.

## Local data

This app saves data to local storage in the current browser. The food log is under `graphite.food.v1` and workouts are under `graphite.workout.v1`. No accounts, external food database or analytics. Each preview URL, browser profile and local file can have its own storage. Opened as a file or from the preview server, that is the only copy: keep using the same address and browser, and remember that site data removal or closing a private session erases it.

Opened as a Claude artifact, the app also keeps a second copy in the artifact's private database, which only the owner can read or write. `src/sync.js` compares the two record by record, so a set or a food logged with no connection is sent later, a deleted one stays deleted, and a new or cleared browser gets everything back. `src/records.js` defines the records and `src/vault.js` connects them to the app. Data & privacy in Settings shows whether the latest changes are backed up.

## Your own server and assistants (MCP)

`dist/graphite-hub.mjs` is one program for your own computer. It serves the app, keeps a copy of everything the app saves, and is an MCP server, so an assistant such as Claude can read and change the same data. It needs only Node.js, and it listens on this computer only.

- Start it with `node graphite-hub.mjs`, then open [http://127.0.0.1:4190/](http://127.0.0.1:4190/). The app opened from there shows what an assistant changes within a moment, and the assistant sees what you change. The data is in `~/Graphite/data.json` (`--data <folder>` to change, `--port <number>` for another port). Each run keeps the previous file as `data.json.bak`, and a file that cannot be read is set aside, never written over.
- The app keeps saving in the browser first, exactly as before. The server is a second copy, compared record by record with the same rules as the artifact database, so it can be off, restarted or behind and nothing is lost.
- Assistants connect in one of two ways. Over HTTP at `http://127.0.0.1:4190/mcp` (Streamable HTTP, no session, JSON answers). Or as a program: `node graphite-hub.mjs --stdio`, which starts the server if it is not running and passes messages on to it, so there is always one program in charge of the data file.
- The 44 tools cover the food log, saved foods, goals, micronutrient targets, settings, exercises (search, custom, notes, goals, favorites, weights), plans and their days, logged workouts, the running workout and a backup file. `hub/tools.js` holds them. Each one applies the same checks as the app, and tools that delete are marked as destructive.
- `--lan` also lets other devices on your network in. The app itself opens for anyone on the network, but reading or changing data needs the key in `~/Graphite/key.txt`. The server prints an address that carries the key once (`#key=…`); the app keeps it and removes it from the address bar. Traffic on the network is not encrypted, so use it on a network you trust.
- A page from any other site cannot talk to the server: it checks the Host and Origin of each request.
- The claude.ai artifact cannot reach a server on your computer, so the artifact and the server are separate copies. Move data between them with **Download backup** and **Restore** in Settings.

## Updates

Every build carries an id (`<meta name="graphite-build">`, a hash of the page). The server reads `index.html` again whenever the file changes and tells each open app. An app that was just opened loads the new version at once. One that is in use waits until it is put away, or shows **Update ready** with an Update button. After an update a message tells what is new (`src/news.js`). It never reloads under an open sheet, Settings or a running workout. Updating the app is replacing `index.html` next to the server. Data is not touched.

## Android app

`dist/Graphite-<version>.apk` is Graphite as an Android app (Android 8 and later). It is the same page inside a small shell, with no network needed to open or use it.

- Everything you log is written to the phone's own files the moment you tap, each file replaced whole, so closing or losing the app right after a tap does not lose it. A running workout carries on after the app is closed or restarted.
- Back closes the sheet or page that is open; with nothing open the app steps aside and keeps running.
- Download backup lets you choose where the file goes; Restore from backup lets you pick it.
- To use it with the server on your computer, start the server with `--lan`, then in Settings → Data & privacy enter the `Phone` address the server prints. On the same network, changes go both ways, and when a newer `index.html` is put next to the server the phone fetches it and offers it, without a new APK.
- Build it with `npm run apk` (`node build-apk.mjs`). It needs the Android SDK (platform 35 and build-tools) and a JDK, not Gradle. `--debug` makes a build whose page can be inspected from a computer.
- It keeps itself up to date from this repository's releases, looked up when the app is opened or comes back, at most every half hour. Nearly every update is only a new page: it is fetched in the background and loaded as described under Updates. A new APK is needed only when the Android shell itself changed. Then the app fetches that too and asks to install it; the first time, Android asks to allow Graphite to install apps, and Google Play Protect may offer to scan it. Everything it takes has to be signed with the app's own key. A page that fails to start three times is dropped and the built-in one comes back. With **Automatic updates** off in Settings the page in use leaves a copy of itself in the phone's storage, and a newer page hands over to that copy (`src/handover.js`) until the person taps Update.
- Make a release with `npm run release -- --publish notes.md` after raising the version. It writes `update.json`, the page and the APK to `dist/release` and puts them on GitHub. The APK is built again only when something in `android/` or `build-apk.mjs` changed; otherwise the last one goes along unchanged.
- The APK is signed with a key made on the first build and kept in `~/Graphite/signing`. Android installs a new version over the old one, keeping the data, only when it is signed with the same key, so keep that folder.

## Speed

- The first screen is drawn once, in the right font: the font starts loading before the script runs.
- The Workout engine and its exercise library load after the first frame, unless Workout is the start page. The exercise steps travel as plain text in the page and are read only when one is opened.
- A tap saves the data and nothing else. The sync notes are written a moment later, when the app is idle and when it is put away. `src/sync.js` marks the notes as behind first, so a crash in between is caught at the next start.
- Only records that changed are compared again. History draws its first rows at once and the rest right after.

## Development

Use Node.js 22 or newer. Run `npm ci` and then `npm start`. Visit [the preview](http://127.0.0.1:4187/). Set the PORT environment variable to use a different port.

Run `npm test` to check nutrition calculations, week boundaries, preferences, backup validation, the second copy under random crashes, dropouts and several devices writing at once, and the server with a real MCP client over HTTP and stdio. Run `npm run build` after edits to regenerate the portable HTML and `dist/graphite-hub.mjs`. `npm run hub` runs the server from source. The preview serves that file on each refresh. The source is in `src/`, with the Workout tab in `src/workout/` and the server in `hub/`, and third-party licenses are embedded in the HTML.

## Credits

- Exercise list: [TinyTrain](https://github.com/Colon101/TinyTrain), Copyright (c) 2026 Colon101 (MIT License). Muscles, equipment and record types were added for Graphite.
- How-to steps and cardio: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain, The Unlicense).
- Muscle map shapes: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter) by Hicham El Abbassi (MIT, `src/workout/body-LICENSE.txt`).
- React, lucide-react and the Inter font. Their licenses travel inside the built page.
