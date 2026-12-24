// The New Year season: from December 1 to January 14 (the old New Year), Moscow days. Outside it every page
// looks as usual, without a release. The lights (the garlands and the snow) can be put out on any page;
// the choice is kept for all of them in the browser.
const HOUR = 3_600_000, KEY = 'gridstudio.garland';
const moscow = (now) => new Date(now + 3 * HOUR);

export function isNewYear(now = Date.now()) {
  const day = moscow(now);
  return day.getUTCMonth() === 11 || (day.getUTCMonth() === 0 && day.getUTCDate() <= 14);
}

const listeners = new Set();
let on = null;
const read = () => { try { return globalThis.localStorage?.getItem(KEY) !== 'off'; } catch { return true; } };
export const lightsOn = () => (on ??= read());
// `<html data-season="new-year" data-lights="on|off">`: what the styles look at (src/season/season.css).
function mark() {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  if (isNewYear()) { root.dataset.season = 'new-year'; root.dataset.lights = lightsOn() ? 'on' : 'off'; }
  else { delete root.dataset.season; delete root.dataset.lights; }
}
export function setLights(value) {
  on = !!value;
  try { if (on) globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, 'off'); } catch { /* Kept until the page closes. */ }
  mark(); for (const listener of listeners) listener();
}
export function onLights(listener) { listeners.add(listener); return () => listeners.delete(listener); }

// Called by every page's entry. `garland`: a small string of lights along the page's top edge; the editor, the
// constructor (work goes on there) and the home page (it has a big one) go without.
export function startSeason({ garland = true } = {}) {
  mark();
  if (!isNewYear()) return;
  if (garland) {
    const string = document.createElement('div');
    string.className = 'season-garland'; string.setAttribute('aria-hidden', 'true');
    string.append(document.createElement('i'), document.createElement('i'));
    document.body.append(string);
  }
  globalThis.addEventListener?.('storage', (event) => {
    if (event.key !== KEY) return;
    on = read(); mark(); for (const listener of listeners) listener();
  });
}
