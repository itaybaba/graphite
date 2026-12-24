// What changed, newest version first, in words for the person using the app. The message after an update shows it.
// Every new version gets an entry here: a test compares the first one with package.json. A version that is released
// again gets another one, with a letter: 0.32b.
export const news = [
  ['0.33c', ['Swiping between exercises in a workout is smooth now.']],
  ['0.33b', ['A second theme, Highlighter: white, with yellow marker strokes. You find it in Settings, under App.', 'Settings could get stuck open when you tapped Back. Fixed.']],
  ['0.32b', ['You can turn automatic updates off in Settings, under App. Graphite then asks before it updates.']],
  ['0.32', ['A message now tells you when Graphite has an update, and what is new in it.']]
];
// The changes since the version this device showed last. Without one, those of the newest version.
export function changesSince(seen, list = news) {
  const at = list.findIndex(([version]) => version === seen);
  return (at < 0 ? list.slice(0, 1) : list.slice(0, at)).flatMap(([, notes]) => notes);
}
