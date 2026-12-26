import { APP_VERSION } from '../scripts/version.mjs';
import { t } from '../scripts/i18n.mjs';
import './update-notice.css';

// «Вышла новая версия GridStudio» (asked for on 2026-12-25): a page opened before a release goes on with the old
// code while the server is new, and in the first seconds the API restarts. An open page asks for version.json (vite.config.mjs puts it
// beside the pages; nginx serves it itself, so it answers while the API restarts) every few minutes while it is shown, when the tab is
// returned to, and at once when a request fails (src/catalog/api.js) or a part of the page is gone. It only offers: the page
// reloads on the user's click, and the work is saved as on any reload.
const EVERY = 3 * 60_000, SOON = 20_000;
let started = false, lastCheck = 0, checking = null, later = '', card = null;

// The version the site has now, if it is another one than this page's. Anything that is not our file (a static copy
// without it, index.html in its place) says nothing.
export function otherVersion(value, current = APP_VERSION) {
  const version = value && typeof value === 'object' ? value.version : '';
  return typeof version === 'string' && /^[\w.+-]{1,60}$/.test(version) && version !== current ? version : '';
}
const enabled = () => import.meta.env?.PROD && /^https?:$/.test(location.protocol);
// A game takes the whole window: said once it is closed.
const busy = () => document.visibilityState !== 'visible' || !!document.fullscreenElement || new URLSearchParams(location.search).has('game');

// A newer version was seen: the next page is opened as a new document (src/site/Site.jsx), which brings it.
export const updateSeen = () => !!(card || later);

export function checkForUpdate({ atLeast = SOON } = {}) {
  if (!started || card || Date.now() - lastCheck < atLeast) return checking || Promise.resolve();
  lastCheck = Date.now();
  checking = fetch(new URL('./version.json', location.href), { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout?.(10_000) })
    .then((response) => (response.ok ? response.json() : null)).then((value) => {
      const version = otherVersion(value);
      if (version && version !== later && !busy()) show(version);
    }).catch(() => { /* Offline, or not our file: next time. */ }).finally(() => { checking = null; });
  return checking;
}

function show(version) {
  card = document.createElement('section');
  card.className = 'update-notice'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
  const text = document.createElement('div'), title = document.createElement('b'), hint = document.createElement('span'), actions = document.createElement('div');
  title.textContent = t('Вышла новая версия GridStudio'); hint.textContent = t('Обнови страницу, чтобы не было ошибок.');
  text.append(title, hint);
  const button = (label, name, act) => { const one = document.createElement('button'); one.type = 'button'; one.className = name; one.textContent = label; one.addEventListener('click', act); return one; };
  actions.append(button(t('Позже'), 'is-later', () => { later = version; card?.remove(); card = null; }), button(t('Обновить'), 'is-now', () => location.reload()));
  card.append(text, actions);
  document.body.append(card);
}

// Once per page, from its entry.
export function watchUpdates() {
  if (started || !enabled()) return;
  started = true; lastCheck = Date.now();
  setInterval(() => { if (!busy()) checkForUpdate(); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate({ atLeast: 60_000 }); });
  // A chunk of this page's build that the site no longer has.
  addEventListener('vite:preloadError', () => { later = ''; checkForUpdate({ atLeast: 0 }); });
}
