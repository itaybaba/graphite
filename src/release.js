// Two small things that the page needs before its code has started (src/handover.js) and again afterwards (src/update.js).
// The build writes them into the start of the page as text, so they use nothing from outside.

// '0.3.4b' is the second release of 0.34. Newer is a higher version, or a later letter of the same one.
export function isNewer(a, b) {
  const [x, y] = [a, b].map(v => { const m = /^(\d+)\.(\d+)\.(\d+)([a-z]?)$/.exec(v || ''); return m && [+m[1], +m[2], +m[3], m[4]]; });
  const i = x && y ? x.findIndex((part, n) => part !== y[n]) : -1;
  return i >= 0 && x[i] > y[i];
}

// What stands on the screen while a new version is loaded. The page that is left and the one that comes both draw it, and
// the ring turns by the clock, so the screen stays the same from the first moment to the last.
export function updating(version, line) {
  return '<div class="updating-ring" style="animation-delay:-' + Date.now() % 1200 + 'ms"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><path d="M32 6a26 26 0 0 1 26 26"/></svg></div>' +
    '<h2>Updating Graphite</h2><p>' + (/^[\d.]+$/.test(version) ? 'Version ' + version : 'A new version') + '</p><p class="updating-line" role="status">' + line + '</p>';
}
