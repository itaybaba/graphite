# Graphite: calorie tracker and workout app

Graphite is a free, offline calorie and macro tracker and workout (gym) log for Android and the browser. There is no account, no ads and no analytics, and what you log stays on your own device.

- **Calories and food**: log calories, protein, carbs and fat by meal, plus 13 vitamins and 14 minerals, each with a daily target.
- **Workouts**: training plans, set-by-set logging with rest timers, history and charts. 742 lifts and joint actions and 20 kinds of cardio are built in.
- **Home**: your own screen, put together from 900 widgets.
- **Your own server** (optional): keeps a second copy on your computer and lets an assistant such as Claude read and change your data over MCP.

[Download for Android](https://github.com/itaybaba/graphite-calorie-tracker/releases/latest) · [Build it yourself](#build-it-yourself) · [Server and MCP](#your-own-server-and-assistants-mcp)

## Screenshots

| Food | Adding a food | Home |
| :---: | :---: | :---: |
| <img src="docs/screenshots/food.webp" width="260" alt="Food page: 705 calories left, protein, carbs and fat bars, and the meals of the day"> | <img src="docs/screenshots/add-food.webp" width="260" alt="Quick Add sheet for logging a food with calories, protein, carbs, fat and servings, above the app's number keyboard"> | <img src="docs/screenshots/home.webp" width="260" alt="Home page with widgets for calories and macros, muscles trained and calories over 7 days, bench press progress and the week"> |
| **Workout plan** | **Workout in progress** | **Exercise history** |
| <img src="docs/screenshots/workout-plan.webp" width="260" alt="Workout page with a Push, Pull and Legs training plan and a Start Workout button"> | <img src="docs/screenshots/workout.webp" width="260" alt="A running workout with the bench press sets, their weight and reps, and a rest timer"> | <img src="docs/screenshots/exercise-history.webp" width="260" alt="History of the barbell bench press with weight, reps and estimated one rep max for each set"> |

The numbers in these pictures are made-up examples. Graphite starts empty.

## Get it

### On Android

1. On your phone, open the [latest release](https://github.com/itaybaba/graphite-calorie-tracker/releases/latest) and download the APK (`Graphite-0.3.apk`).
2. Open the file and install it. You need Android 8 or later. Android may ask you to allow installing apps from your browser, and Google Play Protect may offer to scan it.

The APK is still numbered 0.3: it is only the shell around the app, which has not changed since then. Graphite updates itself to the newest version, so you do not have to download the APK again.

### Build it yourself

You need Node.js 22 or newer.

```
git clone https://github.com/itaybaba/graphite-calorie-tracker.git
cd graphite-calorie-tracker
npm ci
npm run build
```

This makes `dist/index.html`, the whole app in one file. Open it in a modern browser: the font, icons, styles and JavaScript are inside, and it runs offline. It also makes `dist/graphite-hub.mjs`, the [server](#your-own-server-and-assistants-mcp). `npm run apk` makes the [Android app](#android-app).

## Food

- Food starts empty on first launch. Tap a meal’s plus or the center plus button to log calories. A name is optional. A blank name displays as “Quick add”.
- The ring fills as you log calories. Its center shows how many calories you have left or how far over your goal you are. The three bars track protein, carbs and fat in grams. A dash means no amounts were entered for that macro. Edit your targets in Settings > Daily goals.
- Tap a logged item to edit or remove it. Tap the meal name to expand or collapse a list of multiple foods. Undo reverses a recent change.
- Food opens with today in the middle. Each arrow or side date moves one day. Tap the center date to open the calendar. The orange **Return to today** button appears when viewing a different day. A small orange dot marks a day with entries. Coming back to the app after five minutes or more shows today again, unless a sheet or Settings is open.
- Quick Add shows Saved foods and Recent when available. Tap a name to adjust servings or the plus to add the listed portion immediately. Recent contains up to 20 distinct named foods you have logged.
- Turn on **Save to my foods** when you log a food to use it again later. From a saved food’s serving screen you can remove it, or change its numbers and update it. Saving under a name you already have asks whether to update that food or save a new one.
- A new food can have servings too. On the serving screen, tap the number to enter a custom amount. The plus and minus buttons adjust by half a serving. The macro preview and total calories reflect the selected amount. Editing “Nutrition per serving” there changes this log entry only, unless you choose to update the saved food.
- The **Soon** tab is empty for now and is kept for a future feature.

## Vitamins and minerals

- In Quick Add or a food's editor, tap **Micronutrients**. Choose Vitamins or Minerals, or search both lists at once. Try a label name such as “folate” or its code “B9”. Tap **Done** to return to the food, then add or save it. Closing the nutrient editor discards that panel's changes and preserves the rest of the food draft.
- The app covers all [13 essential vitamins](https://medlineplus.gov/ency/article/002399.htm) and 14 minerals. Amounts are in milligrams (mg) or micrograms (µg). Vitamin A uses retinol activity equivalents (RAE), B3 uses niacin equivalents (NE), and B9 uses dietary folate equivalents (DFE). Use the units shown by each field.
- **Amount** is the default. If you have a US Nutrition Facts label for ages 4 and up, you can switch to **US %DV** and enter the printed percentage. The app converts it using [FDA Daily Values](https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels). Label percentages can be rounded, so use the absolute amount if available. Switching units by itself preserves stored values. These conversions do not change personal goals.
- Every vitamin and mineral has a daily target. It starts at the FDA Daily Value for ages 4 and up. Change any of them in **Settings > Micronutrient targets**, or tap **Use recommended** there to go back. Food shows each total next to its target.
- Expand **Micronutrients** on Food for totals. The Logged tab shows nutrients you entered. A dash means there is no recorded amount. A typed zero counts as a real reading. Totals include only known amounts, with no guesses for unrecorded nutrients.
- Tap a nutrient total and then a food to correct a value. On Food you can also add a missing amount this way. For multiple or fractional servings you enter the value per serving and see the amount for the portion in the footer. Changes affect that log entry only.

## Workouts

- The Workout tab starts empty. Tap **Add plan** to add training days and exercises, then start a workout to log your sets. Tap a day to open it, and Back to return to the plan.
- During a workout, swipe left or right to move between exercises. A running workout and its timers keep going while you use the other tabs.
- When you end a workout, its weights and reps and the exercises you added go into that day of your plan. A workout you forget to end stops by itself four hours after your last set. The next time you open Graphite it asks whether to save or discard it, and a saved one is as long as it was up to that set.
- Workouts are saved on their own, apart from the food log. Every note keeps its date and time and stays with its exercise. When you add one you can tick **Pop-up note**: it then shows by itself in every later workout that reaches that exercise, until you delete it.
- The exercise list is TinyTrain's 742 lifts and joint actions, plus 20 kinds of cardio. Search forgives spelling slips and knows other names and muscles in everyday words (“inner thighs”, “rdl”, “side delts”); “joint” lists the joint actions, for a movement that has no entry of its own.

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

## Home

Home is blank until you tap **Design your home screen**. There are 900 different widgets to choose from. Many have a setting, such as the nutrient, muscle, exercise, meal or number of days, that you can change at any time. You can add, move, resize and remove them. Every change is saved as you make it, and your Home is part of backups and of the copy on the Graphite server.

## Settings and backups

Tap the gear on any tab. Back returns to the tab and date you were viewing. Choices are saved with the rest of your data.

- **Tracking** lets you edit calorie and macro goals, set a daily target for each vitamin and mineral, show remaining or eaten calories in the ring, and choose which day starts each week in the calendar and on Home.
- **Quick Add** sets the default meal, the initial micronutrient entry units and whether to show recent foods. Automatic chooses the meal by time of day. Tapping a specific meal’s plus always selects that meal.
- **Use sliders** (under Quick Add) turns calories (up to 2,000 kcal), protein (up to 200 g), carbs (up to 300 g) and fat (up to 150 g) into four number wheels side by side, with calories as the large main wheel: drag or flick a number up or down and it settles on a value, with a tick for each value it passes (a short vibration in the Android app, and a soft click sound that **Wheel sound** turns off). The step is 5, 10, 25 or 50 kcal and 1, 5 or 10 g. Each wheel starts on a dash, which means not entered and is different from 0.
- Without sliders, calories and macros open the app's own number keyboard with + and − on a touch screen, and take a calculation: 10+10 counts as 20. Two quick taps on the point give a ×.
- **Workout** has **Show Autoplay button**, which is off by default. It puts the Autoplay button next to Start Workout: each set then gets a countdown and is logged when it ends.
- **App** lets you choose the theme (Graphite or Highlighter) and the start page, and reduce motion. The app also honors the device’s reduced motion preference. In the Android app it also has **Automatic updates** and **Check for updates**.
- **Data & privacy** (under App) lets you download a JSON backup of this device’s log, saved foods, goals, micronutrient targets, Home screen, preferences and workouts. Keep the file private. A restore first shows what you have now next to what the backup holds, warns when a workout is running, and offers to download what you have now. It replaces the current data. A backup made before the Workout tab existed has no workouts, so restoring it leaves yours alone. Reset preferences keeps the log, saved foods, goals and workouts intact.

## Your data

- There are no accounts, no external food database and no analytics.
- In a browser the app saves to that browser's local storage. The food log is under `graphite.food.v1` and workouts are under `graphite.workout.v1`. Each preview URL, browser profile and local file can have its own storage. Opened as a file or from the preview server, that is the only copy: keep using the same address and browser, and remember that site data removal or closing a private session erases it.
- The Android app writes to the phone's own files. It leaves Android's own phone backup allowed, so if that is on, your Graphite data can be part of it.
- Opened as a Claude artifact, the app also keeps a second copy in the artifact's private database, which only the owner can read or write. `src/sync.js` compares the two record by record, so a set or a food logged with no connection is sent later, a deleted one stays deleted, and a new or cleared browser gets everything back. `src/records.js` defines the records and `src/vault.js` connects them to the app. Data & privacy in Settings shows whether the latest changes are backed up.

## Your own server and assistants (MCP)

`dist/graphite-hub.mjs` is one program for your own computer. It serves the app, keeps a copy of everything the app saves, and is an MCP server, so an assistant such as Claude can read and change the same data. It needs only Node.js, and it listens on this computer only. `npm run build` makes it, next to `dist/index.html`.

- Start it with `node dist/graphite-hub.mjs`, then open [http://127.0.0.1:4190/](http://127.0.0.1:4190/). The app opened from there shows what an assistant changes within a moment, and the assistant sees what you change. The data is in `~/Graphite/data.json` (`--data <folder>` to change, `--port <number>` for another port). Each run keeps the previous file as `data.json.bak`, and a file that cannot be read is set aside, never written over.
- The app keeps saving in the browser first, exactly as before. The server is a second copy, compared record by record with the same rules as the artifact database, so it can be off, restarted or behind and nothing is lost. A running workout is put together set by set (`src/workout/runmerge.js`), so a set logged on the phone and one an assistant logged at the same time both stay.
- Assistants connect in one of two ways. Over HTTP at `http://127.0.0.1:4190/mcp` (Streamable HTTP, no session, JSON answers). Or as a program: `node dist/graphite-hub.mjs --stdio` (give your assistant the full path), which starts the server if it is not running and passes messages on to it, so there is always one program in charge of the data file.
- The 44 tools cover the food log, saved foods, goals, micronutrient targets, settings, exercises (search, custom, notes, goals, favorites, weights), plans and their days, logged workouts, the running workout and a backup file. `hub/tools.js` holds them. Each one applies the same checks as the app, and tools that delete are marked as destructive.
- `--lan` also lets other devices on your network in. The app itself opens for anyone on the network, but reading or changing data needs the key in `~/Graphite/key.txt`. The server prints an address that carries the key once (`#key=…`); the app keeps it and removes it from the address bar. Traffic on the network is not encrypted, so use it on a network you trust.
- A page from any other site cannot talk to the server: it checks the Host and Origin of each request.
- The claude.ai artifact cannot reach a server on your computer, so the artifact and the server are separate copies. Move data between them with **Download backup** and **Restore from backup** in Settings.

## Updates

Every build carries an id (`<meta name="graphite-build">`, a hash of the page) and the release it belongs to (`graphite-release`). The server reads `index.html` again whenever the file changes and tells each open app. An app that was just opened, or just came back, updates in plain sight: a screen says so and stays until the new version is there. One that is in use shows **Update ready** with an Update button, and otherwise updates when it is put away. After an update a message tells what is new (`src/news.js`). It never restarts under an open sheet, Settings or a running workout. Updating the app is replacing `index.html` next to the server. Data is not touched.

## Android app

`npm run apk` (`node build-apk.mjs`) makes `dist/Graphite-<version>.apk`, Graphite as an Android app (Android 8 and later). It is the same page inside a small shell, with no network needed to open or use it. Building it needs the Android SDK (platform 35 and build-tools) and a JDK, not Gradle. `--debug` makes a build whose page can be inspected from a computer. A release has a new APK only when the shell changed; until then the last one goes along, which is why releases still carry the one from 0.3.

- Everything you log is written to the phone's own files the moment you tap, each file replaced whole, so closing or losing the app right after a tap does not lose it. A running workout carries on after the app is closed or restarted.
- Back closes the sheet or page that is open; with nothing open the app steps aside and keeps running.
- Download backup lets you choose where the file goes; Restore from backup lets you pick it.
- To use it with the server on your computer, start the server with `--lan`, then in Settings → Data & privacy enter the `Phone` address the server prints. On the same network, changes go both ways, and when a newer `index.html` is put next to the server the phone fetches it and offers it, without a new APK.
- It keeps itself up to date from this repository. When it is opened or comes back, and every five minutes while it stays open, the page asks GitHub for the newest commit of the branch `updates` (`src/updater.js`). That branch holds only the newest page and a signed note about it. A newer page is fetched into the phone's storage, and the page the phone starts hands over to it (`src/handover.js`). One that does not start is dropped. **Check for updates** in Settings looks right away. With **Automatic updates** off, the page in use leaves a copy of itself there instead, which stays until the person taps Update.
- The Android shell looks too, at the last release and at most every half hour (`Updater.java`). It is the second way to a new page and the only one to a new APK, which is needed only when the shell itself changed. Then the app asks to install it; the first time, Android asks to allow Graphite to install apps, and Google Play Protect may offer to scan it. A page that fails to start three times is dropped and the built-in one comes back. Everything the app takes, either way, has to be signed with the app's own key.
- Make a release by raising `version` in `package.json`, adding its entry to `src/news.js` and running `npm run release -- --publish notes.md`. It writes `update.json`, the page and the APK to `dist/release`, replaces the branch `updates` with the new page and makes the GitHub release. The APK is built again only when something in `android/` or `build-apk.mjs` changed; otherwise the last one goes along unchanged.
- The APK is signed with a key made on the first build and kept in `~/Graphite/signing`. Android installs a new version over the old one, keeping the data, only when it is signed with the same key, so keep that folder.

## Speed

- The first screen is drawn once, in the right font: the font starts loading before the script runs.
- The Workout engine and its exercise library load after the first frame, unless Workout is the start page. The exercise steps travel as plain text in the page and are read only when one is opened.
- A tap saves the data and nothing else. The sync notes are written a moment later, when the app is idle and when it is put away. `src/sync.js` marks the notes as behind first, so a crash in between is caught at the next start.
- Only records that changed are compared again. History draws its first rows at once and the rest right after.

## Development

Use Node.js 22 or newer. Run `npm ci` and then `npm start`. Visit [the preview](http://127.0.0.1:4187/). Set the `PORT` environment variable to use a different port.

Run `npm test` to check nutrition calculations, week boundaries, preferences, backup validation, the second copy under random crashes, dropouts and several devices writing at once, and the server with a real MCP client over HTTP and stdio. Run `npm run build` after edits to regenerate the portable HTML and `dist/graphite-hub.mjs`. `npm run hub` runs the server from source. The preview serves that file on each refresh. The source is in `src/`, with the Workout tab in `src/workout/` and the server in `hub/`, and third-party licenses are embedded in the HTML. The version is written in `package.json`; the build, the server and the release take it from there.

## Credits

- Exercise list: [TinyTrain](https://github.com/Colon101/TinyTrain), Copyright (c) 2026 Colon101 (MIT License). Muscles, equipment and record types were added for Graphite.
- How-to steps and cardio: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain, The Unlicense).
- Muscle map shapes: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter) by Hicham El Abbassi (MIT, `src/workout/body-LICENSE.txt`).
- React, lucide-react and the Inter and Rubik fonts. Their licenses travel inside the built page.
