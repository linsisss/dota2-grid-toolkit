// The site's pages that share one frame (src/site/Site.jsx): the address, the page and what it needs before it is
// drawn. Not here, so opened as documents of their own: the editor (it takes the
// whole window and has styles of its own), the pages for search (server/seo-*.mjs).
const words = { common: () => import('../i18n/en/common.js'), server: () => import('../i18n/en/server.js'), catalog: () => import('../i18n/en/catalog.js'),
  guides: () => import('../i18n/en/guides.js'), landing: () => import('../i18n/en/landing.js'), dotadle: () => import('../i18n/en/dotadle.js'), minigames: () => import('../i18n/en/minigames.js'),
  customize: () => import('../i18n/en/customize.js'), portraits: () => import('../i18n/en/portraits.js'),
  studio: () => import('../i18n/en/editor-ui.js'), editor: () => import('../i18n/en/editor.js') };
export const ROUTES = {
  home: { title: 'GridStudio — кастомизация Dota 2: сетки героев, фоны, HUD и шрифты', load: () => import('../landing/Home.jsx'), words: [words.common, words.catalog, words.landing] },
  // A creator's profile shows their guides' cards: the guides' dictionary too.
  workshop: { title: 'Сетки героев Dota 2 — скачать готовые | Мастерская GridStudio', load: () => import('../catalog/CatalogApp.jsx'), words: [words.common, words.server, words.catalog, words.guides] },
  guides: { title: 'Гайды по оформлению Dota 2 — GridStudio', load: () => import('../guides/GuidesApp.jsx'), words: [words.common, words.server, words.catalog, words.guides] },
  dotadle: { title: 'Dotadle — угадай героя дня — GridStudio', load: () => import('../dotadle/DotadleApp.jsx'), words: [words.common, words.server, words.catalog, words.dotadle] },
  minigames: { title: 'Мини-игры — GridStudio', load: () => import('../minigames/MinigamesApp.jsx'), words: [words.common, words.server, words.catalog, words.minigames] },
  customize: { title: 'Кастомизация Dota 2: свой фон, HUD, курсор и шрифт — GridStudio', load: () => import('../customize/CustomizeApp.jsx').then(async (page) => { await page.prepare(); return page; }), words: [words.common, words.server, words.catalog, words.customize, words.portraits] },
  studio: { title: 'Студия — GridStudio', load: () => import('./StudioPage.jsx'), words: [words.common, words.server, words.catalog, words.studio, words.editor] },
};
const PATHS = { '': 'home', index: 'home', workshop: 'workshop', catalog: 'workshop', guides: 'guides', dotadle: 'dotadle', minigames: 'minigames', customize: 'customize' };
// The route of an address, or '' for what opens as a document. `base`: the site's folder (its pages lie side by side).
export function routeOf(url, base = '/') {
  if (!url.pathname.startsWith(base)) return '';
  const name = url.pathname.slice(base.length).replace(/\.html$/, '').replace(/\/$/, '');
  // Only the plain list of files: ?new=1, a grid sent to a file, a file itself are the editor's.
  if (name === 'editor') return url.searchParams.has('files') && [...url.searchParams.keys()].every((key) => key === 'files' || key === 'show') ? 'studio' : '';
  // An old address of the ready backgrounds: customize.html sends it to the workshop.
  if (name === 'customize' && url.searchParams.get('tab') === 'gallery') return '';
  // The language in the address is settled as the page loads (scripts/i18n.mjs); a finished sign-in too.
  if (url.searchParams.has('lang') || url.searchParams.has('login')) return '';
  return Object.hasOwn(PATHS, name) ? PATHS[name] : '';
}
