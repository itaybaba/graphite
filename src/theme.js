import {store} from './native.js';

// How the app looks. Graphite is styles.css. Another theme is a style sheet of its own that works on top of it as long as
// <html> has its name in data-theme: highlighter.css here, and the one of the same name in workout/ for the Workout tab.
const bars = {graphite:'#09090b',highlighter:'#ffffff'};
export function showTheme(name) {
  const id = name.toLowerCase();
  document.documentElement.dataset.theme = id;
  // The color of the browser's own bar around the page.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',bars[id]);
  // For the script at the top of the page (build.mjs), which dresses the page before anything is drawn.
  try { if (store.getItem('graphite.theme')!==id) store.setItem('graphite.theme',id); } catch { /* the next start shows Graphite for a moment */ }
}
