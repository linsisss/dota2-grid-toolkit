import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AccountProvider } from '../catalog/Account.jsx';
import SiteShell, { ShellFrame } from '../shell/SiteShell.jsx';
import PageGuard from '../PageGuard.jsx';
import { needLanguage, languageReady, onLanguage, t } from '../../scripts/i18n.mjs';
import { countVisit, currentPage } from '../site-stats.js';
import { loadYandexAds } from '../yandex-ads.js';
import { checkForUpdate, updateSeen, watchUpdates } from '../update-notice.js';
import { applyGridBackground } from '../../scripts/grid-background.mjs';
import { SITE_SLIDES, autoSlides } from '../../scripts/slide-indicator.mjs';
import { startSeason } from '../../scripts/season.mjs';
import { watchErrors } from '../../scripts/community.mjs';
import { METRIKA_ID } from '../../scripts/metrika.mjs';
import { ROUTES, routeOf } from './routes.js';
import { setMover } from './go.js';
import './site-styles.js';

// The site's pages in one frame (asked for on 2026-12-26: «чтобы переходы между сайтом ощущались бесшовными»). Each
// address still has its own HTML — for search, for links, for a reload — and opened that way it draws itself. From then
// on a link to another page of src/site/routes.js changes only what is inside the frame: the menu, the row on top and
// the account stay as they are. The next page is made at once but out of sight, under the one on the screen, and takes
// its place when it has what to show (READY at most), so there is no empty page and no grey shapes in between.
//
// Everything else is an ordinary load: another site, the editor, a new version of the site on the
// server, a page that failed to load, and with Yandex's ads on the page the admin panel and the games, where they must
// not be (src/yandex-ads.js).
const READY = 700, SLOW = 220;
const BASE = new URL('./', location.href).pathname;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The title an address has in its HTML; a page then names itself (its effects run after this one's: it comes later).
let title = '';
onLanguage(() => { if (title) document.title = t(title); });
function Title({ text }) { useEffect(() => { title = text; document.title = t(text); }, []); return null; }

// One page of the frame. Its element never changes, so only the page itself redraws it.
const Page = memo(function Page({ route, View, first }) { return <>{!first && <Title text={ROUTES[route].title}/>}<PageGuard frame={SiteShell}><View/></PageGuard></>; });

let show = null, entry = 0, current = null, turn = 0, moving = false;
const scrolls = new Map();
const keepScroll = () => { if (current) scrolls.set(current.at, scrollY); };

function leaving() {
  // A page with something not saved asks as it does when the tab is closed (src/guides/GuideWrite.jsx).
  const ask = new Event('beforeunload', { cancelable: true });
  return dispatchEvent(ask) || confirm(t('Есть несохранённые изменения. Уйти со страницы?'));
}
const adsHere = () => !!document.querySelector('script[data-page-id]');
const ownDocument = (route, url) => !route || updateSeen() || (adsHere() && (route === 'minigames' || url.searchParams.has('moderate')));

// Goes to `target`. `back`: the browser has already changed the address («Назад», «Вперёд»).
async function go(target, { back = null } = {}) {
  const url = new URL(target, location.href), route = routeOf(url, BASE);
  if (ownDocument(route, url)) return back ? location.reload() : location.assign(url);
  if (!leaving()) { if (back) history.go(current.at - back.at); return; }
  const mine = ++turn, slow = setTimeout(() => document.documentElement.classList.add('is-going'), SLOW);
  const done = () => { clearTimeout(slow); if (mine === turn) document.documentElement.classList.remove('is-going'); };
  if (!back) keepScroll();
  try {
    const [view] = await Promise.all([ROUTES[route].load(), needLanguage(...ROUTES[route].words)]);
    if (mine !== turn) return;
    if (!moving) { moving = true; history.scrollRestoration = 'manual'; }
    const from = location.href, at = back ? back.at : ++entry;
    // The address first: a page reads it as it is made.
    if (!back) history[url.href === from ? 'replaceState' : 'pushState']({ gs: at }, '', url);
    const next = { at, route, View: view.default, key: `${at}.${mine}` };
    await show.prepare(next);
    if (mine !== turn) return;
    const swap = () => { flushSync(() => show.take(next)); place(url, back ? scrolls.get(at) : 0); };
    current = next;
    if (document.startViewTransition && !calm() && document.visibilityState === 'visible') {
      const change = document.startViewTransition(swap);
      change.ready.catch(() => {}); await change.updateCallbackDone.catch(() => {});
    } else swap();
    done();
    const page = currentPage();
    if (page) countVisit(page);
    if (typeof window.ym === 'function') window.ym(METRIKA_ID, 'hit', url.href, { title: document.title, referer: from });
    loadYandexAds();
    checkForUpdate({ atLeast: 60_000 });
  } catch {
    // A part of this build the site no longer has, or no connection: the browser opens the address itself.
    done(); if (mine === turn) { if (back) location.reload(); else location.assign(url); }
  }
}
function place(url, top) {
  const mark = url.hash.length > 1 && !url.hash.includes('=') ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
  if (mark && !top) mark.scrollIntoView(); else scrollTo({ top: top || 0, behavior: 'instant' });
}

// A page out of sight is ready once nothing in it is loading.
const LOADING = '.skeleton, .is-loading, [aria-busy=true], .catalog-loading, .kz-holding, .cz-holding';
async function ready(node) {
  const until = performance.now() + READY;
  await wait(0);
  while (performance.now() < until) {
    const main = node();
    if (main?.firstElementChild && !main.querySelector(LOADING)) return;
    await wait(25);
  }
}

function Site({ start }) {
  const [pages, setPages] = useState([start]), [taken, setTaken] = useState(start.key), nodes = useRef(new Map());
  show = useMemo(() => ({
    prepare: (next) => { flushSync(() => setPages((list) => [...list.filter((page) => page.key === current.key), next])); return ready(() => nodes.current.get(next.key)); },
    take: (next) => { setPages([next]); setTaken(next.key); },
  }), []);
  return <AccountProvider><ShellFrame pages={pages.map((page) => ({ key: page.key, element: <Page route={page.route} View={page.View} first={page === start}/> }))} shown={taken}
    onNode={(key, node) => { if (node) nodes.current.set(key, node); else nodes.current.delete(key); }}/></AccountProvider>;
}

// A link of the site clicked with nothing held: here instead of a new document.
function follow(event) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[href]');
  if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !routeOf(url, BASE)) return;
  if (url.hash && url.pathname === location.pathname && url.search === location.search) return;  // a place on this page
  event.preventDefault();
  if (url.href === location.href) keepScroll();
  go(url);
}
// The page of a link the pointer is over is loaded before the click.
const warmed = new Set();
function warm(event) {
  const link = event.target.closest?.('a[href]');
  if (!link || navigator.connection?.saveData) return;
  const url = new URL(link.href, location.href), route = url.origin === location.origin ? routeOf(url, BASE) : '';
  if (!route || warmed.has(route)) return;
  warmed.add(route); ROUTES[route].load().catch(() => warmed.delete(route));
}

// Every page's entry: `route`, and its component, which came with the entry.
export async function startSite(route, View) {
  applyGridBackground();
  countVisit(currentPage());
  await languageReady(...ROUTES[route].words);
  title = document.title; if (t(title) !== title) document.title = t(title);
  entry = Number(history.state?.gs) || 0;
  const start = { at: entry, route, View, key: `${entry}.0` };
  current = start; warmed.add(route);
  history.replaceState({ ...history.state, gs: entry }, '');
  createRoot(document.getElementById('catalog-root') || document.getElementById('landing-root')).render(<PageGuard><Site start={start}/></PageGuard>);
  setMover(go);
  document.addEventListener('click', follow);
  for (const type of ['pointerover', 'touchstart', 'focusin']) document.addEventListener(type, warm, { passive: true });
  addEventListener('popstate', (event) => {
    const at = event.state?.gs;
    // A game opened over its hub, a place on the page: the page's own.
    if (at === current.at) return;
    keepScroll(); entry = Math.max(entry, at || 0);
    go(location.href, { back: { at: at ?? ++entry } });
  });
  // A place on the page makes an entry of the browser's own: it belongs to this page.
  addEventListener('hashchange', () => { if (history.state?.gs === undefined) history.replaceState({ ...history.state, gs: current.at }, ''); });
  // A reload keeps its place as always.
  addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });
  autoSlides(document.body, SITE_SLIDES);
  // Errors nothing caught go into the note «Сообщить о баге» copies (scripts/community.mjs).
  watchErrors();
  // «Вышла новая версия GridStudio», if the site was updated while the page is open.
  watchUpdates();
  // The New Year lights (scripts/season.mjs), December 1 – January 14.
  startSeason();
  // Yandex's ads (src/yandex-ads.js): not in the editor, the admin panel or the games, only on gridstudio.me.
  if (route !== 'minigames') loadYandexAds();
}
