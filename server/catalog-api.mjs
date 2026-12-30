import { createServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CatalogStore, CatalogError, digest, equal, secret, fail } from './catalog-store.mjs';
import { CATALOG_TAGS, CATALOG_LIMITS, catalogText, normalizeCatalogGrid } from '../scripts/catalog-document.mjs';
import { BACKGROUND_FRAMES, FRAME_H, FRAME_W, backgroundFingerprint, backgroundFrame } from '../scripts/similarity.mjs';
import { Accounts, SESSION_AGE } from './accounts.mjs';
import { CapCaptcha, CatalogCaptcha } from './catalog-captcha.mjs';
import { SteamProfiles } from './steam-profile.mjs';
import { CatalogArts } from './catalog-arts.mjs';
import { ART_CATEGORIES, ART_LIMITS, artSubmission } from '../scripts/art-document.mjs';
import { CatalogBackgrounds } from './catalog-backgrounds.mjs';
import { DOTA_TEXTS_LANGUAGES, DotaTexts } from './dota-texts.mjs';
import { DotaStyles } from './dota-styles.mjs';
import { StudioBackgrounds } from './studio-backgrounds.mjs';
import { StudioLooks } from './studio-looks.mjs';
import { MenuWidgets } from './menu-widgets.mjs';
import { WIDGET_SHARE } from '../scripts/menu-widgets.mjs';
import { pickSafeGrid, renderSpaceThumbnail } from './catalog-preview.mjs';
import { pageMeta, tabOf } from '../scripts/og-pages.mjs';
import { STAT_ROBOT, SiteStats } from './site-stats.mjs';
import { Analytics } from './analytics.mjs';
import { periodOf, dayISO } from './analytics-math.mjs';
import { Metrika } from './metrika.mjs';
import { adminUsers, userStory } from './admin-users.mjs';
import { InstallPacks, PACK_LIMITS } from './install-packs.mjs';
import { PREVIEW_TEXT, authorOf, backgroundPreviewImage, dotadlePreviewImage, gridPreviewImage, guidePreviewImage, previewTitle, profilePreviewImage, sitePage, withPreview } from './link-preview.mjs';
import { badgeOf } from '../scripts/profile-badges.mjs';
import { BACKGROUND_TAGS, BACKGROUND_LIMITS, backgroundMeta, unpackBackgroundUpload } from '../scripts/background-document.mjs';
import { MENU_SIZES } from '../scripts/menu-background.mjs';
import { HeroMeta } from './hero-meta.mjs';
import { MetaWidget } from './meta-widget.mjs';
import { metaPrefs, metaPrefsText } from '../scripts/meta-widget.mjs';
import { GRID_INSTALL_BYTES, GridInstalls } from './grid-installs.mjs';
import { withGridNote } from '../scripts/grid-note.mjs';
import { CatalogGuides } from './guides.mjs';
import { guideAdminRoutes, guideRoutes } from './guides-api.mjs';
import { adminJournal, journalAct, journalEntry, restrict } from './admin-journal.mjs';
import { authorStats } from './author-stats.mjs';
import { WorkBatches } from './work-batches.mjs';
import { MyHeroes } from './my-heroes.mjs';
import { MODERATOR_ACTIONS, Moderators, moderatorAllows } from './moderators.mjs';
import { SiteSpot, SPOT_LIMITS } from './site-spot.mjs';
import { ItemComments } from './item-comments.mjs';
import { NICK_LIMITS, pictureType } from './profiles.mjs';
import { pcPage } from '../scripts/pc-link.mjs';
import { missingPage, robotsText, seoPage, sitemapXML } from './seo-pages.mjs';
import { rudeText } from './home-words.mjs';
import { SEO_GUIDES, SEO_GUIDES_UPDATED, seoGuide } from './seo-guides.mjs';
import { Dotadle } from './dotadle.mjs';
import { MinigameBoards } from './minigames.mjs';

const cookies = (request) => Object.fromEntries((request.headers.cookie || '').split(';').map(pair => {
  const at = pair.indexOf('='); return at < 0 ? ['', ''] : [pair.slice(0, at).trim(), pair.slice(at + 1)];
}));
// A creator's published works for their profile (creatorWorks): light rows with `value`, what they are ordered by.
const WORK_KINDS = ['grids', 'backgrounds', 'guides'], WORKS_PART = 24;
const LIKES = { grids: 'likes WHERE work=w.id', backgrounds: 'background_likes WHERE background=w.id', guides: 'guide_likes WHERE guide=w.id' };
const DOWNLOADS = { grids: "downloads WHERE kind='work' AND item=w.id", backgrounds: "downloads WHERE kind='background' AND item=CAST(w.id AS TEXT)" };
const workValue = (kind, sort) => { const from = { likes: LIKES, downloads: DOWNLOADS }[sort]?.[kind]; return from ? `(SELECT count(*) FROM ${from})` : '0'; };
const WORK_ROWS = {
  grids: (sort) => `SELECT w.id, w.created made, ${workValue('grids', sort)} value FROM works w WHERE w.account=? AND w.state='active' AND w.public_revision IS NOT NULL`,
  backgrounds: (sort) => `SELECT w.id, w.created made, ${workValue('backgrounds', sort)} value FROM backgrounds w WHERE w.account=? AND w.status='approved'`,
  guides: (sort) => `SELECT w.id, w.published made, ${workValue('guides', sort)} value FROM guides w WHERE w.account=? AND w.status='approved'`
};
const local = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
// ?sort=popular → all-time likes, ?sort=week → the week's likes first, ?sort=downloads → all-time
// downloads, ?sort=categories / categories-asc → the most / fewest categories (grids only), anything else → newest.
const SORTS = { popular: true, week: 'week', downloads: 'downloads', categories: 'categories', 'categories-asc': 'categories-asc' };
const sortOf = (url) => SORTS[url.searchParams.get('sort')] || false;
// The authors credited on the home page (src/landing/Home.jsx), by Telegram username.
const TEAM = ['linsissya', 'dissonance'];
export function catalogConfig(env = process.env) {
  const development = env.CATALOG_DEV === '1';
  const origin = env.CATALOG_ORIGIN || (development ? 'http://127.0.0.1:4173' : 'https://gridstudio.me');
  const url = new URL(origin);
  if (url.origin !== origin || (development ? !local(url.hostname) : url.protocol !== 'https:')) throw new Error('CATALOG_ORIGIN должен быть HTTPS origin; локальный режим разрешён только на loopback.');
  let salt = env.CATALOG_SECRET;
  if (!salt && development) {
    mkdirSync('.catalog-data', { recursive: true });
    const path = '.catalog-data/local-secret';
    if (!existsSync(path)) writeFileSync(path, secret(), { mode: 0o600, flag: 'wx' });
    salt = readFileSync(path, 'utf8').trim();
  }
  if (!salt || salt.length < 32) throw new Error('Задай CATALOG_SECRET длиной от 32 символов.');
  // The site admin panel opens only for these Telegram accounts (signed in through the bot).
  // There is no password fallback; without the list nobody gets in.
  const adminIds = String(env.CATALOG_ADMIN_TELEGRAM_IDS || '').split(/[\s,]+/).filter(Boolean);
  if (adminIds.some(id => !/^[1-9]\d{0,15}$/.test(id))) throw new Error('CATALOG_ADMIN_TELEGRAM_IDS: укажи числовые Telegram ID через запятую.');
  // Trusted authors whose Telegram accounts have no daily publication limit (the network limit stays).
  const unlimitedIds = String(env.CATALOG_UNLIMITED_TELEGRAM_IDS || '').split(/[\s,]+/).filter(Boolean);
  if (unlimitedIds.some(id => !/^[1-9]\d{0,15}$/.test(id))) throw new Error('CATALOG_UNLIMITED_TELEGRAM_IDS: укажи числовые Telegram ID через запятую.');
  const moderationChat = env.CATALOG_TELEGRAM_CHAT_ID || '-1004309207941';
  const moderationTopic = Number(env.CATALOG_TELEGRAM_TOPIC_ID || 6);
  if (!/^-100\d+$/.test(moderationChat) || !Number.isSafeInteger(moderationTopic) || moderationTopic < 1) throw new Error('Неверный чат или топик модерации.');
  const botUsername = env.CATALOG_TELEGRAM_BOT_USERNAME || 'grid_studio_bot';
  if (!/^[A-Za-z0-9_]{5,32}$/.test(botUsername)) throw new Error('Неверное имя Telegram-бота.');
  return { development, origin, salt, admins: new Set(adminIds), unlimited: new Set(unlimitedIds), botUsername, steamApiKey: env.STEAM_WEB_API_KEY || '',
    // STRATZ's key for the hero meta (server/hero-meta.mjs); without it the meta answers 503.
    stratzToken: env.STRATZ_API_TOKEN || '',
    // Yandex Metrika's OAuth token (metrika:read) for «Аналитика → Метрика» (server/metrika.mjs); server only.
    metrikaToken: env.METRIKA_TOKEN || '',
    // Cap Standalone (server/catalog-captcha.mjs CapCaptcha, /home/code/gridstudio/cap): all three set — the
    // forms use Cap; otherwise ALTCHA as before (tests, local runs).
    cap: env.CATALOG_CAP_URL && env.CATALOG_CAP_SITE_KEY && env.CATALOG_CAP_SECRET
      ? { url: env.CATALOG_CAP_URL.replace(/\/$/, ''), siteKey: env.CATALOG_CAP_SITE_KEY, secret: env.CATALOG_CAP_SECRET } : null,
    moderationUrl: `https://t.me/c/${moderationChat.slice(4)}/${moderationTopic}`,
    trustProxy: env.CATALOG_TRUST_PROXY === 'loopback', database: env.CATALOG_DB || '.catalog-data/catalog.sqlite',
    // Shared menu backgrounds' files, next to the database unless set.
    media: env.CATALOG_MEDIA || join(dirname(env.CATALOG_DB || '.catalog-data/catalog.sqlite'), 'backgrounds'),
    // «Гайды»' uploads (server/guides.mjs), next to the database unless set.
    guides: env.CATALOG_GUIDES || join(dirname(env.CATALOG_DB || '.catalog-data/catalog.sqlite'), 'guides'),
    packs: env.CATALOG_PACKS || join(dirname(env.CATALOG_DB || '.catalog-data/catalog.sqlite'), 'install-packs'),
    // «Мастерская виджетов»' pictures and videos (server/menu-widgets.mjs), next to the database unless set.
    widgetMedia: env.CATALOG_WIDGET_MEDIA || join(dirname(env.CATALOG_DB || '.catalog-data/catalog.sqlite'), 'widget-media'),
    // The built site (its pages get link previews for shared works): the release's dist unless set.
    site: env.CATALOG_SITE || fileURLToPath(new URL('../dist/', import.meta.url)) };
}
async function readJSON(request, limit = CATALOG_LIMITS.bytes) {
  if (!(request.headers['content-type'] || '').startsWith('application/json')) fail(415, 'Нужен Content-Type application/json.');
  if (Number(request.headers['content-length']) > limit) fail(413, `Файл больше ${limit / 1_000_000} МБ.`);
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > limit) fail(413, 'Файл слишком большой.'); chunks.push(chunk); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!value || typeof value !== 'object' || Array.isArray(value)) throw 0; return value; }
  catch { fail(400, 'Не удалось прочитать JSON.'); }
}
// A raw upload (a shared menu background), bounded like JSON bodies.
async function readBytes(request, limit) {
  if (Number(request.headers['content-length']) > limit) fail(413, `Файл больше ${Math.floor(limit / 1_000_000)} МБ.`);
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > limit) fail(413, `Файл больше ${Math.floor(limit / 1_000_000)} МБ.`); chunks.push(chunk); }
  return new Uint8Array(Buffer.concat(chunks));
}
// Sends a file with Range support, so <video> can seek in a shared background. With `mtime` it has an
// The browser has this version already. nginx's gzip makes the ETag weak (W/"…"), and the browser sends it back so.
const sameTag = (request, tag) => String(request.headers['if-none-match'] || '').replace(/^W\//, '') === tag;
// ETag and Last-Modified: without them Chrome keeps no part of a video it got in ranges (206) and
// downloaded it again on every hover (2026-10-04); If-None-Match answers 304, If-Range a stale range whole.
// `shared`: seconds nginx may keep the file for everyone (X-Accel-Expires, which it does not pass on); see docs/catalog.md.
function sendFile(request, response, { path, size, mtime }, type, cache, shared = 0) {
  if (shared) response.setHeader('X-Accel-Expires', String(shared));
  const tag = mtime ? `"${size.toString(36)}-${Math.floor(mtime).toString(36)}"` : null;
  const validators = tag ? { ETag: tag, 'Last-Modified': new Date(mtime).toUTCString() } : {};
  if (tag && request.headers['if-none-match'] === tag) { response.writeHead(304, { ...validators, 'Cache-Control': cache }); return response.end(); }
  const ifRange = request.headers['if-range'];
  const range = ifRange && tag && ifRange !== tag && ifRange !== validators['Last-Modified'] ? null : /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
  let start = 0, end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end || start >= size) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }); return response.end(); }
  }
  response.writeHead(range ? 206 : 200, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ...validators,
    ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
  createReadStream(path, { start, end }).pipe(response);
}
// A shared background's files: the poster, the full video, the light copy for the card's hover.
// nginx keeps public posters and hover copies and asks again after ten minutes, so a hidden background is gone by then.
const MEDIA_SHARED = 600;
const BACKGROUND_FILE = /^\/backgrounds\/([1-9]\d{0,12})\/(poster\.jpg|video\.webm|preview\.webm|cover\.webm|cover\.jpg)$/;
// The landing's picture sizes (server/editor-showcase.mjs SHOWCASE_WIDTHS), kept here so the API
// module does not load the canvas renderer until a picture is asked for.
const LANDING_WIDTHS = [1440, 2160, 2880];
export function createCatalogAPI(config, { dotaTexts = null, dotaStyles = null, store = new CatalogStore(config.database, config.salt), steamProfiles = new SteamProfiles({ apiKey: config.steamApiKey }), myHeroes = new MyHeroes({ token: config.stratzToken }), backgrounds = null, heroMeta = new HeroMeta({ token: config.stratzToken }), dotadle = new Dotadle({ secret: config.salt, store }), metrika = new Metrika({ token: config.metrikaToken || '' }) } = {}) {
  const accounts = new Accounts(store), boards = new MinigameBoards(store), arts = new CatalogArts(store), stats = new SiteStats(store), analytics = new Analytics(store, stats, { timers: !config.development || config.analyticsTimers === true }), moderators = new Moderators(store), spot = new SiteSpot(store), packs = new InstallPacks(store, { dir: config.packs || join(tmpdir(), 'gridstudio-install-packs') });
  // Shared menu backgrounds keep files next to the database (config.media).
  let galleries = backgrounds;
  let menuCounts = null; // GET /counts, five minutes
  analytics.spot = spot; // Views and clicks of the banners, kept for good (server/site-spot.mjs).
  const gallery = () => (galleries ||= new CatalogBackgrounds(store, { dir: config.media || mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), origin: config.origin }));
  // Dota's texts for the interface builder's «Тексты» (server/dota-texts.mjs), beside the backgrounds.
  const texts = { ...(dotaTexts ? { russian: dotaTexts } : {}) }, textsDir = () => join(dirname(config.media || mkdtempSync(join(tmpdir(), 'gridstudio-texts-'))), 'dota-texts');
  const dotaText = (language = 'russian') => (texts[language] ||= new DotaTexts({ dir: textsDir(), language }));
  // Valve's menu stylesheets for «Тема меню» (server/dota-styles.mjs), beside the texts.
  let styles = dotaStyles;
  // «Мета героев» in Dota: the meta above and the heroes' builds (server/meta-widget.mjs).
  const metaWidget = new MetaWidget({ heroMeta, token: config.stratzToken || '' });
  const dotaStyle = () => (styles ||= new DotaStyles({ dir: join(dirname(textsDir()), 'dota-styles') }));
  store.unlimited = config.unlimited || new Set();
  const batches = new WorkBatches(store);
  // «Гайды» (server/guides.mjs): uploads next to the database (config.guides); unused ones are swept hourly.
  let guideStore = null;
  // Comments under grids and backgrounds (server/item-comments.mjs).
  const comments = new ItemComments(store);
  const guides = () => (guideStore ||= new CatalogGuides(store, { dir: config.guides || mkdtempSync(join(tmpdir(), 'gridstudio-guides-')), salt: config.salt }));
  setInterval(() => { try { guideStore?.cleanup(); } catch { /* Next hour. */ } }, 3_600_000).unref();
  let studios = null;
  const studio = () => (studios ||= new StudioBackgrounds(store));
  // «Оформление» items of «Студия» (server/studio-looks.mjs, 2026-10-22).
  let lookStore = null;
  const looks = () => (lookStore ||= new StudioLooks(store));
  let widgetStore = null;
  const widgets = () => (widgetStore ||= new MenuWidgets(store, { dir: config.widgetMedia || join(tmpdir(), 'gridstudio-widget-media') }));
  // Landing pictures (the grid opened in the editor) by work revision, up to 24 grids (~0.4 MB each
  // for all sizes); the renderer loads on first use.
  const landingImages = new Map();
  // The editor captures behind the picture (assets/landing, scripts/capture-editor-template.cjs) go
  // into its address, so browsers that kept a picture for a day fetch a new one after a recapture.
  let landingVersion = '';
  const captures = () => (landingVersion ||= ['editor-template.webp', 'editor-rows.webp', 'editor-template.json']
    .reduce((hash, name) => hash.update(readFileSync(new URL(`../assets/landing/${name}`, import.meta.url))), createHash('sha1')).digest('hex').slice(0, 10));
  const landingImage = (item) => {
    const key = `${item.id}:${item.revision}`;
    if (!landingImages.has(key)) {
      const rendering = import('./editor-showcase.mjs').then(({ renderEditorShowcase }) => renderEditorShowcase(item.grid, LANDING_WIDTHS));
      rendering.catch(() => landingImages.delete(key));
      landingImages.set(key, rendering);
      if (landingImages.size > 24) landingImages.delete(landingImages.keys().next().value);
    }
    return landingImages.get(key);
  };
  // Link-preview pictures of shared works by revision (server/link-preview.mjs), the last 32.
  const seoCache = new Map();
  // The sitemap's shared pages: grids, backgrounds and guides, none 18+.
  // Newest first. Only backgrounds name their picture: a poster is a file, a grid's is drawn when asked for, and a crawler
  // would ask for a thousand of them at once.
  const seoEntries = () => {
    const has = (name) => !!store.get('SELECT 1 x FROM sqlite_master WHERE name=?', name), adult = (tags) => `NOT EXISTS (SELECT 1 FROM json_each(${tags}) WHERE value='18+')`;
    const works = store.all(`SELECT w.id, r.created updated FROM works w JOIN revisions r ON r.id=w.public_revision WHERE w.state='active' AND ${adult('r.tags')} ORDER BY r.created DESC`)
      .map((row) => ({ path: `/workshop?id=${row.id}`, updated: row.updated }));
    const backgrounds = has('backgrounds') ? store.all(`SELECT id, updated FROM backgrounds WHERE status='approved' AND ${adult('tags')} ORDER BY updated DESC`)
      .map((row) => ({ path: `/workshop?backgrounds&id=${row.id}`, updated: row.updated, image: `/api/catalog/backgrounds/${row.id}/poster.jpg` })) : [];
    const guides = has('guides') ? store.all("SELECT id, updated FROM guides WHERE status='approved' AND public_revision IS NOT NULL ORDER BY updated DESC")
      .map((row) => ({ path: `/guides?id=${row.id}`, updated: row.updated })) : [];
    return [...backgrounds, ...works, ...guides];
  };
  // 160 pictures (about 20 MB): the search pages (server/seo-pages.mjs) show up to 24 grids each.
  const previews = new Map();
  const previewImage = (key, render) => {
    if (!previews.has(key)) { const made = render(); made.catch(() => previews.delete(key)); previews.set(key, made); if (previews.size > 160) previews.delete(previews.keys().next().value); }
    return previews.get(key);
  };
  const captcha = config.cap ? new CapCaptcha(store, config.cap) : new CatalogCaptcha(store, config.salt);
  const gridInstalls = new GridInstalls(store, config.salt);
  const signature = (value) => createHmac('sha256', config.salt).update(value).digest('base64url');
  const cookie = (name, value, age) => `${name}=${value}; Path=/api/catalog; HttpOnly; SameSite=Strict; Max-Age=${age}${config.development ? '' : '; Secure'}`;
  const token = request => /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization || '')?.[1] || '';
  const isAdmin = user => !!user && !!config.admins?.has(String(user.id));
  // 'admin', 'moderator' (server/moderators.mjs: approve or turn down grids, arts, backgrounds and guides) or null.
  const roleOf = user => (isAdmin(user) ? 'admin' : user && moderators.has(user.id) ? 'moderator' : null);
  // Who may see what waits for a decision (a pending background's files, a guide's version under review).
  const canReview = user => !!roleOf(user);
  const handler = async (request, response) => {
    response.setHeader('Cache-Control', 'no-store'); response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer'); response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const send = (status, body) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); response.end(JSON.stringify(body)); };
    try {
      const url = new URL(request.url, config.origin), path = url.pathname.replace(/^\/api\/catalog/, '');
      const method = request.method;
      if (!url.pathname.startsWith('/api/catalog/')) fail(404, 'Не найдено.');
      const remote = request.socket.remoteAddress || '';
      const forwarded = config.trustProxy && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote);
      const ip = forwarded ? String(request.headers['x-forwarded-for'] || remote).split(',').at(-1).trim() : remote;
      const ipHash = store.identity('ip', ip);
      // The analytics' beacons (sendBeacon may come without an Origin) and the installers' reports (PowerShell
      // sends none) are counted, not trusted: a foreign Origin or a cross-site request is still refused, and their
      // limits live in memory (server/analytics.mjs).
      const counted = method === 'POST' && (path === '/collect' || path === '/install/report' || path === '/spot/count');
      if (counted) {
        if ((request.headers.origin && request.headers.origin !== config.origin) || request.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Отправка разрешена только с сайта GridStudio.');
        store.burst(`${path}:${ipHash}`, path === '/collect' ? 240 : 30, 60_000);
      } else if (!['GET','HEAD'].includes(method)) {
        if (request.headers.origin !== config.origin || request.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Отправка разрешена только с сайта GridStudio.');
        store.rate(`http:${ipHash}`, 90, 60_000);
      } else store.burst(`read:${ipHash}`, 600, 60_000);
      let browser = cookies(request).gs_catalog_browser || '';
      const [value, proof] = browser.split('.');
      // A background's or the banner's file sets no cookie: it needs none, and a response that sets one is
      // kept by no shared cache.
      const media = method === 'GET' && (BACKGROUND_FILE.test(path) || path.startsWith('/spot/') || path.startsWith('/widget-media/'));
      if (media && !(value && proof)) browser = secret();
      else if (!value || !proof || value.length !== 43 || !equal(proof, signature(value))) {
        browser = secret(); response.setHeader('Set-Cookie', cookie('gs_catalog_browser', `${browser}.${signature(browser)}`, 365 * 86400));
      } else browser = value;
      const identity = { browser: store.identity('browser', browser), ip: ipHash };
      const session = cookies(request).gs_account, user = accounts.user(session);
      const requireUser = () => accounts.require(session);
      // Checked on every admin request against the live Telegram session, never cached. A moderator only
      // gets the queues waiting for a decision and the decision itself (server/moderators.mjs).
      const requireStaff = () => {
        const member = accounts.user(session), role = roleOf(member);
        if (!member) fail(401, 'Войди, чтобы открыть админку.');
        if (!role) fail(403, 'Админка доступна только администраторам и модераторам GridStudio.');
        if (role === 'moderator' && !moderatorAllows(method, path)) fail(403, 'Модератору доступны только сетки, арты, фоны и гайды на проверке.');
        return { member, role };
      };
      const setCookie = value => response.appendHeader('Set-Cookie', value);
      const loginCookie = () => {
        const [id, verifier] = (cookies(request).gs_login || '').split('.');
        if (!id || !verifier) fail(401, 'Начни вход в этом браузере.');
        return { id, verifier };
      };
      if (path === '/auth/me' && method === 'GET') return send(200, { user, admin: isAdmin(user), moderator: roleOf(user) === 'moderator' });
      if (path === '/steam/resolve' && method === 'GET') {
        store.rate(`steam:${ipHash}`, 20, 60_000);
        store.rate('steam:global', 300, 60_000);
        return send(200, await steamProfiles.resolve(url.searchParams.get('profile')));
      }
      // The site's statistics (server/site-stats.mjs): a page shown or an action done, from the pages.
      // The visitor: the page's own random id (src/site-stats.js; kept as its HMAC), else the browser cookie.
      // Robots and programs are not counted: no User-Agent, or one that says so (the page itself skips
      // browsers driven by a program).
      if (path === '/hit' && method === 'POST') {
        const body = await readJSON(request, 2_000), agent = String(request.headers['user-agent'] || '');
        if (agent && !STAT_ROBOT.test(agent)) {
          const who = /^[A-Za-z0-9_-]{22}$/.test(String(body.visitor || '')) ? store.identity('visitor', body.visitor) : identity.browser;
          if (body.page) stats.visit(String(body.page), who, { account: user?.id || null, referrer: body.referrer, mobile: body.mobile === true, lang: body.lang, ping: body.ping === true });
          if (['grid-export', 'background-pack', 'font-pack', 'interface-pack', 'customize-pack'].includes(body.event)) stats.event(body.event, who, body.parts);
        }
        response.writeHead(204); return response.end();
      }
      // The analytics' batch from a page (src/site-stats.js; server/analytics.mjs collect).
      if (path === '/collect') {
        const body = await readJSON(request, 24_000), agent = String(request.headers['user-agent'] || '');
        if (agent && !STAT_ROBOT.test(agent) && /^[A-Za-z0-9_-]{22}$/.test(String(body.v || '')))
          analytics.collect(body, { who: store.identity('visitor', body.v), account: user?.id || null, agent, country: String(request.headers['cf-ipcountry'] || '').toUpperCase() });
        response.writeHead(204); return response.end();
      }
      // The menu's advertising line on the pages for search (server/seo-shell.mjs), which load no analytics.
      if (path === '/spot/count') {
        const body = await readJSON(request, 1_000), agent = String(request.headers['user-agent'] || '');
        if (agent && !STAT_ROBOT.test(agent) && Number.isSafeInteger(body.item)) spot.count(body.click === true ? 'spot.click' : 'spot.view', { place: 'menu', item: body.item }, body.phone === true ? 'phone' : 'desktop');
        response.writeHead(204); return response.end();
      }
      // What a PowerShell installer reports at its end (scripts/installer.mjs REPORT): the pack and ok/fail/removed.
      if (path === '/install/report') {
        const body = await readJSON(request, 1_000);
        analytics.install(body.pack, body.result, body.error);
        response.writeHead(204); return response.end();
      }
      // A background's or font's pack for its PowerShell command (server/install-packs.mjs): sent in parts,
      // checked, kept a week; the command's script downloads it from /install/file/<id>.
      if (path === '/install/packs' && method === 'POST') {
        const body = await readJSON(request);
        const state = packs.start(body.kind, body.sha256, Number(body.size), ipHash);
        if (state.ready) analytics.serverEvent('install.command', { kind: body.kind }, { account: user?.id });
        return send(200, state);
      }
      const packPart = /^\/install\/packs\/((?:bg|font|all)-[0-9a-f]{64})$/.exec(path);
      if (packPart && method === 'PUT') {
        const state = packs.write(packPart[1], Number(url.searchParams.get('offset')), await readBytes(request, PACK_LIMITS.part));
        if (state.ready) analytics.serverEvent('install.command', { kind: packPart[1].split('-')[0] }, { account: user?.id });
        return send(200, state);
      }
      // The grid's hero_grid_config.json for its command's script (server/grid-installs.mjs), as bytes.
      const gridFile = /^\/install\/file\/grid-([A-Za-z0-9_-]{16})$/.exec(path);
      if (gridFile && ['GET', 'HEAD'].includes(method)) {
        const bytes = gridInstalls.file(gridFile[1]);
        if (!bytes) fail(404, 'Файл устарел или не найден.');
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': bytes.length, 'Cache-Control': 'private, no-store' });
        return response.end(method === 'HEAD' ? undefined : bytes);
      }
      const packFile = /^\/install\/file\/((?:bg|font|all)-[0-9a-f]{64})$/.exec(path);
      if (packFile && ['GET', 'HEAD'].includes(method)) {
        const file = packs.ready(packFile[1]);
        if (!file) fail(404, 'Файл устарел или не найден.');
        if (method === 'HEAD') { response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': file.size }); return response.end(); }
        return sendFile(request, response, file, 'application/octet-stream', 'private, no-store');
      }
      // A grid for the PowerShell command (server/grid-installs.mjs): stored for a week, its script by address.
      if (path === '/install' && method === 'POST') {
        store.rate(`install:${ipHash}`, 60, 600_000);
        const body = await readJSON(request, GRID_INSTALL_BYTES + 4096), saved = gridInstalls.save(body.grid, body.lang);
        analytics.serverEvent('install.command', { kind: 'grid' }, { account: user?.id });
        return send(201, { ...saved, address: `${config.origin}/api/catalog/install/${saved.id}` });
      }
      const installMatch = /^\/install\/([A-Za-z0-9_-]{1,96})$/.exec(path);
      if (installMatch && method === 'GET') {
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return response.end(gridInstalls.script(installMatch[1], `${config.origin}/api/catalog/install/`));
      }
      // Creator profiles (server/profiles.mjs): one's own settings, and anyone's page and avatar.
      if (path === '/profile' && method === 'GET') return send(200, store.profiles.own(requireUser().id));
      if (path === '/profile' && method === 'PATCH') {
        const member = requireUser(), body = await readJSON(request, 20_000);
        store.rate(`profile:${member.id}`, 60, 3_600_000);
        gallery();  // the backgrounds' table, for `cover`
        const own = store.profiles.update(member.id, { nickname: body.nickname, bio: body.bio, telegram: typeof body.telegram === 'boolean' ? body.telegram : undefined, notifications: body.notifications, cover: body.cover, coverFrame: body.coverFrame, badges: body.badges, hiddenBadges: body.hiddenBadges });
        if (body.cover === undefined && body.coverFrame === undefined) return send(200, own);
        if (body.cover) await gallery().cover(body.cover);
        return send(200, { ...own, cover: gallery().profileCover(store.profiles.ensure(member.id)) });
      }
      // The site's authors on the home page show their profile avatars (asked for on 2026-10-03): by their
      // Telegram usernames; one who has not signed in keeps the picture in the page.
      if (path === '/team' && method === 'GET') {
        const team = {};
        for (const name of TEAM) {
          const account = store.get('SELECT id FROM accounts WHERE lower(username)=?', name)?.id;
          if (account) team[name] = store.profiles.creator(account).avatar;
        }
        response.setHeader('Cache-Control', 'public, max-age=300');
        return send(200, team);
      }
      // How one's own works do (server/author-stats.mjs): only for oneself.
      if (path === '/profile/stats' && method === 'GET') {
        const member = requireUser();
        store.rate(`profile-stats:${member.id}`, 30, 60_000);
        response.setHeader('Cache-Control', 'no-store');
        return send(200, authorStats(store, member.id));
      }
      // What one liked (asked for on 2026-10-02): only for oneself, on one's own profile page.
      if (path === '/profile/likes' && method === 'GET') {
        const member = requireUser();
        response.setHeader('Cache-Control', 'no-store');
        return send(200, { grids: store.liked(member.id), backgrounds: gallery().liked(member.id), guides: guides().liked(member.id) });
      }
      // The authors one follows («Подписки»): only for oneself, the latest first.
      if (path === '/profile/follows' && method === 'GET') {
        const member = requireUser();
        response.setHeader('Cache-Control', 'no-store');
        // Each with their background and three newest works; on top the newest works of all of them.
        const newest = (authors, limit) => [...store.newestOf(authors, limit), ...gallery().newestOf(authors, limit)].sort((a, b) => b.created - a.created).slice(0, limit);
        const authors = [], items = store.follows(member.id, { more: (author) => { authors.push(author); return { cover: gallery().coverPicture(store.profiles.ensure(author)), works: newest([author], 3) }; } });
        const latest = newest(authors, 4).map(({ kind, id, created }) => ({ ...(kind === 'grids' ? store.publicCard(id, member.id) : gallery().card(id, member.id)), kind, created }));
        return send(200, { items, latest });
      }
      if (path === '/profile/avatar' && (method === 'PUT' || method === 'POST')) {
        const member = requireUser();
        store.rate(`profile-avatar:${member.id}`, 30, 3_600_000);
        if (method === 'PUT') return send(200, await store.profiles.setAvatar(member.id, 'custom', await readBytes(request, NICK_LIMITS.avatar + 1024)));
        return send(200, await store.profiles.setAvatar(member.id, (await readJSON(request)).mode));
      }
      // Following a creator from their profile: the bot writes about their new grids (as /works/:id/subscribe).
      const followMatch = /^\/profiles\/([A-Za-z0-9_-]{12})\/subscribe$/.exec(path);
      if (followMatch && method === 'PUT') {
        const member = requireUser(), body = await readJSON(request);
        if (typeof body.subscribed !== 'boolean') fail(400, 'Неверное значение подписки.');
        store.rate(`subscribe:${member.id}`, 60, 60_000);
        return send(200, store.follow(member.id, store.profiles.byKey(followMatch[1]).account, body.subscribed));
      }
      const profileMatch = /^\/profiles\/([A-Za-z0-9_-]{12})(\/avatar)?$/.exec(path);
      if (profileMatch && method === 'GET') {
        if (profileMatch[2]) {
          const image = store.profiles.avatar(profileMatch[1], url.searchParams.has('large'));
          response.writeHead(200, { 'Content-Type': image.type, 'Content-Length': image.body.length, 'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Content-Type-Options': 'nosniff' });
          return response.end(image.body);
        }
        return send(200, creatorPage(profileMatch[1], user?.id || null, isAdmin(user)));
      }
      const worksMatch = /^\/profiles\/([A-Za-z0-9_-]{12})\/works$/.exec(path);
      if (worksMatch && method === 'GET') {
        const { kind = 'all', sort = 'new', offset = '0' } = Object.fromEntries(url.searchParams);
        if (!(kind === 'all' || WORK_KINDS.includes(kind)) || !['new', 'likes', 'downloads'].includes(sort) || !/^\d{1,6}$/.test(offset)) fail(400, 'Неверный список работ.');
        return send(200, creatorWorks(store.profiles.byKey(worksMatch[1]).account, user?.id || null, { kind, sort, offset: Number(offset) }));
      }
      if (path === '/auth/avatar' && method === 'GET') {
        const photo = accounts.avatar(requireUser());
        if (!photo) fail(404, 'Фото профиля недоступно.');
        response.writeHead(200, { 'Content-Type': pictureType(photo), 'Content-Length': photo.length });
        return response.end(photo);
      }
      if (path === '/auth/start' && method === 'POST') {
        // `back`: the page the window was opened on — the bot's «Вернуться на сайт» leads there (2026-10-19).
        const body = await readJSON(request, 2_000).catch(() => ({}));
        const login = accounts.begin(ipHash, identity.browser, body.back, request.headers['user-agent']);
        analytics.loginBegin(login.id, body.from, String(request.headers['user-agent'] || ''));
        setCookie(cookie('gs_login', `${login.id}.${login.verifier}`, 300));
        return send(201, { id: login.id, expires: login.expires, url: `https://t.me/${config.botUsername || 'grid_studio_bot'}?start=login_${login.id}` });
      }
      // The window's way to the bot (the link, the app, the code copied): only the sign-in funnel needs it.
      if (path === '/auth/opened' && method === 'POST') {
        const login = loginCookie(), body = await readJSON(request, 1_000);
        if (body.id !== login.id) fail(409, 'Попытка входа изменилась.');
        analytics.loginStep(login.id, 'opened', body.way);
        response.writeHead(204); return response.end();
      }
      if (path === '/auth/status' && method === 'GET') {
        const login = loginCookie(); if (url.searchParams.get('id') !== login.id) fail(409, 'В другой вкладке начат новый вход. Начни заново.');
        return send(200, accounts.poll(login.id, login.verifier));
      }
      if (path === '/auth/finish' && method === 'POST') {
        const login = loginCookie(), body = await readJSON(request);
        if (body.id !== login.id) fail(409, 'Попытка входа изменилась.');
        // A first sign-in makes the account: where it came from is kept once (server/site-stats.mjs signup).
        const fresh = !store.get('SELECT 1 x FROM accounts WHERE id=?', String(body.userId));
        const result = accounts.finish(login.id, login.verifier, body.userId, session);
        stats.event('login', result.user?.id);
        if (result.user) { analytics.serverEvent('auth.login', { fresh }, { account: result.user.id }); analytics.loginStep(login.id, 'finished'); analytics.loginStep(login.id, 'fresh', fresh); if (body.back === true) analytics.loginStep(login.id, 'back'); }
        if (fresh && result.user) stats.signup(result.user.id, body.source, /^[A-Za-z0-9_-]{22}$/.test(String(body.source?.visitor || '')) ? store.identity('visitor', body.source.visitor) : identity.browser);
        setCookie(cookie('gs_account', result.session, SESSION_AGE)); setCookie(cookie('gs_login', '', 0));
        return send(200, { user: result.user });
      }
      if (path === '/auth/logout' && method === 'POST') { accounts.logout(session); setCookie(cookie('gs_account', '', 0)); return send(200, { user: null }); }
      if (path === '/mine' && method === 'GET') return send(200, { items: accounts.publications(requireUser()) });
      if (path === '/spaces' && method === 'GET') return send(200, { items: accounts.listSpaces(requireUser(), url.searchParams.get('archived') === '1') });
      // A grid of an account file as a picture, for «Студия» on another device (src/WorkspacePreview.jsx).
      const thumbnailMatch = /^\/spaces\/([a-f0-9-]{36})\/thumbnail\.webp$/.exec(path);
      if (thumbnailMatch && method === 'GET') {
        const member = requireUser();
        store.rate(`space-thumbnail:${member.id}`, 240, 60_000);
        const image = await accounts.spaceThumbnail(thumbnailMatch[1], member, Number(url.searchParams.get('grid') || 0), renderSpaceThumbnail);
        response.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': image.length, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
        return response.end(image);
      }
      const spaceMatch = /^\/spaces\/([a-f0-9-]{36})$/.exec(path);
      if (spaceMatch) {
        const member = requireUser(), id = spaceMatch[1];
        if (method === 'GET') return send(200, accounts.space(id, member));
        if (method === 'PUT') { const body = await readJSON(request, 20_500_000), saved = accounts.saveSpace(id, member, body); stats.event('studio-save', member.id); analytics.serverEvent('studio.save', {}, { account: member.id }); return send(200, saved); }
        if (method === 'PATCH') { const body = await readJSON(request); if (typeof body.archived !== 'boolean') fail(400, 'Неверная настройка архива.'); return send(200, accounts.archiveSpace(id, member, body.revision, body.archived)); }
      }
      // «Студия» backgrounds of the signed-in account: recipes and posters only (server/studio-backgrounds.mjs).
      if (path === '/studio/backgrounds' && method === 'GET') return send(200, { items: studio().list(requireUser()) });
      const studioMatch = /^\/studio\/backgrounds\/([a-f0-9-]{36})(\/poster\.jpg)?$/.exec(path);
      if (studioMatch) {
        const member = requireUser(), id = studioMatch[1];
        if (studioMatch[2] && method === 'GET') {
          const image = studio().poster(member, id);
          response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': image.length, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' });
          return response.end(image);
        }
        if (!studioMatch[2] && method === 'PUT') return send(200, studio().save(member, id, await readJSON(request, 120_000)));
        if (!studioMatch[2] && method === 'DELETE') return send(200, studio().remove(member, id));
      }
      // «Оформление» items of the signed-in account: the documents (up to 1.5 MB each) and posters (server/studio-looks.mjs).
      if (path === '/studio/looks' && method === 'GET') return send(200, { items: looks().list(requireUser()) });
      const lookMatch = /^\/studio\/looks\/([a-f0-9-]{36})(\/poster\.jpg)?$/.exec(path);
      if (lookMatch) {
        const member = requireUser(), id = lookMatch[1];
        if (lookMatch[2] && method === 'GET') {
          const image = looks().poster(member, id);
          response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': image.length, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' });
          return response.end(image);
        }
        if (!lookMatch[2] && method === 'GET') return send(200, looks().get(member, id));
        if (!lookMatch[2] && method === 'PUT') return send(200, looks().save(member, id, await readJSON(request, 2_200_000)));
        if (!lookMatch[2] && method === 'DELETE') return send(200, looks().remove(member, id));
      }
      if (path === '/captcha/challenge' && method === 'GET') {
        if (request.headers['sec-fetch-site'] === 'cross-site' || (request.headers.origin && request.headers.origin !== config.origin)) fail(403, 'Проверка доступна только на GridStudio.');
        return send(200, await captcha.issue(identity, url.searchParams.get('action')));
      }
      // Hero meta from STRATZ for the editor's «Мета» (server/hero-meta.mjs); an hour in the browser.
      if (path === '/meta' && method === 'GET') {
        const meta = await heroMeta.get(url.searchParams.get('bracket') || '');
        response.setHeader('Cache-Control', 'public, max-age=3600');
        return send(200, meta);
      }
      // «Мои герои» (server/my-heroes.mjs): the heroes of a Steam profile by position. The profile comes in the
      // body, so it is in no log of addresses.
      if (path === '/heroes/mine' && method === 'POST') {
        store.rate(`my-heroes:${ipHash}`, 15, 60_000);
        store.rate('my-heroes:global', 90, 60_000);
        const body = await readJSON(request, 2_000), { accountId } = await steamProfiles.resolve(body.profile);
        return send(200, await myHeroes.get(accountId, body.period));
      }
      // «Мета героев» in Dota (server/meta-widget.mjs): the widget's web panel asks here and reads the answer off the
      // address it is sent on to (/w/ok?…&d=), since Panorama's scripts cannot read a web page. An error goes the same
      // way, as e=<status>. /w/ok itself is an empty page, the same for everyone.
      const widgetAsk = /^\/w\/(meta|build)$/.exec(path);
      if (widgetAsk && method === 'GET') {
        // t: the widget's own number of the question, given back so it knows its answer.
        const kind = widgetAsk[1], bracket = url.searchParams.get('b') || 'all', answer = new URLSearchParams({ k: kind, b: bracket, t: (url.searchParams.get('t') || '').replace(/\D/g, '').slice(0, 9) });
        try {
          store.rate(`meta-widget:${ipHash}`, 240, 3_600_000);
          if (kind === 'meta') answer.set('d', await metaWidget.meta(bracket, Number(url.searchParams.get('n')) || 0));
          else {
            const hero = Number(url.searchParams.get('h')), position = Number(url.searchParams.get('p'));
            answer.set('h', String(hero)); answer.set('p', String(position));
            answer.set('d', await metaWidget.build(Number.isSafeInteger(hero) ? hero : 0, Number.isSafeInteger(position) ? position : 0, bracket, url.searchParams.get('l') || 'ru', url.searchParams.get('v') === '2' ? 2 : 1));
          }
        } catch (error) { answer.set('e', String(error instanceof CatalogError ? error.status : 500)); }
        response.writeHead(302, { Location: `${config.origin}/api/catalog/w/ok?${answer}` });
        return response.end();
      }
      // The widget's own settings, changed in Dota (scripts/meta-widget.mjs metaPrefs): kept in a cookie of this site in
      // Steam's browser, given back the same way as the data. Nothing is stored here.
      if (path === '/w/prefs' && method === 'GET') {
        const cookie = /(?:^|;\s*)gs_meta=([a-z0-9.]{1,40})/.exec(request.headers.cookie || '')?.[1] || '';
        const set = url.searchParams.get('set'), given = set === null ? metaPrefs(cookie) : metaPrefs(set);
        const answer = new URLSearchParams({ k: 'prefs', t: (url.searchParams.get('t') || '').replace(/\D/g, '').slice(0, 9), d: given ? metaPrefsText(given) : '' });
        const headers = { Location: `${config.origin}/api/catalog/w/ok?${answer}` };
        if (set !== null) headers['Set-Cookie'] = given ? `gs_meta=${metaPrefsText(given)}; Path=/api/catalog/w/; Max-Age=63072000; Secure; HttpOnly; SameSite=Lax`
          : 'gs_meta=; Path=/api/catalog/w/; Max-Age=0; Secure; HttpOnly; SameSite=Lax';
        response.writeHead(302, headers);
        return response.end();
      }
      if (path === '/w/ok' && method === 'GET') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=86400' });
        return response.end('<!doctype html><meta charset="utf-8"><title>GridStudio</title><body style="background:#000"></body>');
      }
      // Pages for search engines, robots.txt and sitemap.xml (server/seo-pages.mjs; nginx sends /backgrounds,
      // /grids, /robots.txt and /sitemap.xml here). Kept ten minutes: the lists change slowly.
      const seo = /^\/seo\/(?:(backgrounds|grids)(?:\/([a-z0-9-]{1,40}))?|(robots\.txt|sitemap\.xml)|guide\/([a-z0-9-]{1,60})|missing)$/.exec(path);
      if (seo && ['GET', 'HEAD'].includes(method)) {
        const key = path === '/seo/missing' ? '' : seo[3] || (seo[4] ? `guide/${seo[4]}` : `${seo[1]}/${seo[2] || ''}`);
        const seoList = (section, tag, page) => section === 'guides' ? { items: [], total: guides().counts().approved } : section === 'grids' ? store.list({ tag, popular: true, page }) : gallery().list({ tag, popular: true, page });
        let cached = key ? seoCache.get(key) : { at: Date.now(), body: null };
        if (!cached || cached.at < Date.now() - 600_000) {
          let body = null, type = 'text/html; charset=utf-8';
          if (seo[3] === 'robots.txt') { body = robotsText(config.origin); type = 'text/plain; charset=utf-8'; }
          else if (seo[3] === 'sitemap.xml') {
            const works = seoEntries(), newest = (start) => works.find((entry) => entry.path.startsWith(start))?.updated;
            body = sitemapXML(config.origin, [...Object.entries(SEO_GUIDES).map(([slug, page]) => ({ path: `/${slug}`, updated: SEO_GUIDES_UPDATED, image: `/assets/og/${page.image}.jpg` })), ...works], { grids: newest('/workshop?id='), backgrounds: newest('/workshop?backgrounds') });
            type = 'application/xml; charset=utf-8';
          }
          else if (seo[4]) body = seoGuide(seo[4], { origin: config.origin, list: seoList, find: (id) => { try { return gallery().item(id); } catch { return null; } } });
          else body = seoPage(seo[1], seo[2] || '', { origin: config.origin, image: pageMeta(seo[1] === 'grids' ? 'workshop' : 'backgrounds', config.origin).image,
            list: seoList });
          cached = { at: Date.now(), body, type };
          if (body) { seoCache.set(key, cached); if (seoCache.size > 64) seoCache.delete(seoCache.keys().next().value); }
        }
        if (!cached.body) {
          response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
          // Kept like the pages above: whoever scans for addresses the site never had must not cost a page each time.
          const lang = !/\b(?:ru|uk|be|kk)\b/i.test(request.headers['accept-language'] || 'ru') ? 'en' : 'ru', name = `missing/${lang}`;
          let kept = seoCache.get(name);
          if (!kept || kept.at < Date.now() - 600_000) seoCache.set(name, kept = { at: Date.now(), body: missingPage(lang, { origin: config.origin, list: seoList }) });
          return response.end(method === 'HEAD' ? undefined : kept.body);
        }
        response.writeHead(200, { 'Content-Type': cached.type, 'Cache-Control': 'public, max-age=600' });
        return response.end(method === 'HEAD' ? undefined : cached.body);
      }
      // Dotadle (server/dotadle.mjs): an account's game is kept here; a guest's in the browser, sent whole
      // (POST /dotadle/guest) and carried to the account after signing in (POST /dotadle/adopt).
      if (path === '/dotadle' && method === 'GET') return send(200, user ? await dotadle.state(user.id) : await dotadle.guestState(undefined, []));
      if (path === '/dotadle/guest' && method === 'POST') {
        store.rate(`dotadle-guest:${ipHash}`, 60, 60_000);
        const body = await readJSON(request, 2_000), result = await dotadle.guestState(body.number, body.guesses);
        if (result.error) fail(400, result.error);
        if (result.done && body.guess === true) analytics.serverEvent('dotadle.guess', { solved: !!result.solved });
        return send(200, result);
      }
      if (path === '/dotadle/adopt' && method === 'POST') {
        const member = requireUser(); store.rate(`dotadle:${member.id}`, 30, 60_000);
        const body = await readJSON(request, 2_000);
        return send(200, await dotadle.adopt(member.id, body.number, body.guesses));
      }
      if (path === '/dotadle/guess' && method === 'POST') {
        const member = requireUser(); store.rate(`dotadle:${member.id}`, 30, 60_000);
        const body = await readJSON(request, 2_000), result = await dotadle.guess(member.id, body.number, body.hero);
        if (result.error) fail(400, result.error);
        if (result.done) analytics.serverEvent('dotadle.guess', { solved: !!result.solved }, { account: member.id });
        return send(200, result);
      }
      if (path === '/dotadle/reminder' && method === 'POST') {
        const member = requireUser(); store.rate(`dotadle-reminder:${member.id}`, 20, 60_000);
        return send(200, dotadle.setReminder(member.id, !!(await readJSON(request, 200)).on));
      }
      const shareMatch = /^\/dotadle\/share\/([A-Za-z0-9]{3,8})$/.exec(path);
      if (shareMatch && method === 'GET') { const result = dotadle.shared(shareMatch[1]); if (!result) fail(404, 'Не найдено.'); return send(200, result); }
      if (path === '/dotadle/miss' && method === 'POST') {
        store.rate(`dotadle-miss:${ipHash}`, 30, 600_000);
        const body = await readJSON(request, 500);
        return send(200, dotadle.miss(body.text, body.hero));
      }
      if (path === '/dotadle/practice' && method === 'GET') return send(200, await dotadle.practice());
      if (path === '/dotadle/practice' && method === 'POST') {
        store.rate(`dotadle-practice:${ipHash}`, 60, 60_000);
        const result = dotadle.practiceGuess((await readJSON(request, 2_000)).hero);
        if (result.error) fail(400, result.error);
        return send(200, result);
      }
      // «Мини-игры»: global tables of records (server/minigames.mjs). Anyone reads a table; a signed-in
      // account starts a run (a single-use token) and sends its result at the end.
      const boardMatch = /^\/minigames\/boards\/([a-z]{2,16})$/.exec(path);
      if (boardMatch && method === 'GET') return send(200, { ...boards.top(boardMatch[1], url.searchParams.get('board') || '', url.searchParams.get('period') || 'all', user?.id ?? null), login: !user });
      if (path === '/minigames/ranks' && method === 'GET') return send(200, { ranks: user ? boards.ranks(user.id) : {} });
      if (path === '/minigames/runs' && method === 'POST') {
        const member = requireUser(); store.rate(`minigame-run:${member.id}`, 240, 600_000);
        const body = await readJSON(request, 500);
        const run = boards.start(member.id, String(body.game || ''), String(body.board || ''));
        analytics.serverEvent('minigames.run', { game: String(body.game || '') }, { account: member.id });
        return send(200, run);
      }
      if (path === '/minigames/submit' && method === 'POST') {
        const member = requireUser(); store.rate(`minigame-submit:${member.id}`, 120, 600_000, { message: 'Слишком много результатов подряд. Подожди немного.' });
        const body = await readJSON(request, 2_000), game = store.get('SELECT game FROM minigame_runs WHERE token=?', String(body.token || ''))?.game;
        const result = boards.submit(member.id, body);
        if (game) analytics.serverEvent('minigames.record', { game }, { account: member.id });
        return send(200, result);
      }
      // «Прислать на ПК» (scripts/pc-link.mjs): to the bot with the page's code; the bot sends the link.
      const toPC = /^\/pc\/([\w-]{1,64})$/.exec(path);
      if (toPC && method === 'GET') {
        if (!pcPage(toPC[1])) fail(404, 'Не найдено.');
        response.writeHead(302, { Location: `https://t.me/${config.botUsername}?start=pc_${toPC[1]}` }); return response.end();
      }
      // Valve's dota_russian.txt, fresh (server/dota-texts.mjs); the first request waits for the download.
      const textsPath = /^\/dota-texts\/([a-z]+)$/.exec(path);
      if (textsPath && method === 'GET' && DOTA_TEXTS_LANGUAGES.includes(textsPath[1])) {
        const source = dotaText(textsPath[1]);
        if (!source.current()) await source.refresh().catch(() => {});
        else source.refresh().catch(() => {});
        const copy = source.current();
        if (!copy) fail(503, 'Тексты Dota пока не загрузились. Попробуй через минуту.');
        // nginx's gzip makes the ETag weak (W/"…"); the browser sends it back so.
        if (sameTag(request, copy.tag)) { response.writeHead(304, { ETag: copy.tag }); return response.end(); }
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ETag: copy.tag, 'Cache-Control': 'public, max-age=600' });
        return response.end(copy.body);
      }
      // Valve's menu stylesheets for «Тема меню», fresh (server/dota-styles.mjs), gzipped once per version.
      if (path === '/dota-styles' && method === 'GET') {
        const source = dotaStyle();
        if (!source.current()) await source.refresh().catch(() => {});
        else source.refresh().catch(() => {});
        const copy = source.current();
        if (!copy) fail(503, 'Стили Dota пока не загрузились. Попробуй через минуту.');
        if (sameTag(request, copy.tag)) { response.writeHead(304, { ETag: copy.tag }); return response.end(); }
        const gzip = /\bgzip\b/.test(String(request.headers['accept-encoding'] || ''));
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ETag: copy.tag, 'Cache-Control': 'public, max-age=600', Vary: 'Accept-Encoding', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}) });
        return response.end(gzip ? copy.gzip : copy.body);
      }
      if (path === '/config' && method === 'GET') return send(200, { captcha: captcha.kind, ...(captcha.endpoint ? { captchaEndpoint: captcha.endpoint } : {}), development: config.development, paused: store.paused(), tags: CATALOG_TAGS, limits: CATALOG_LIMITS,
        artCategories: ART_CATEGORIES, artLimits: ART_LIMITS, backgroundTags: BACKGROUND_TAGS, backgroundLimits: BACKGROUND_LIMITS, moderationUrl: config.moderationUrl });
      // The side menu's numbers (src/shell/SiteShell.jsx): published grids, backgrounds and guides, by tag too.
      if (path === '/counts' && method === 'GET') {
        const now = Date.now();
        if (!menuCounts || now - menuCounts.at > 300_000) {
          const tags = (rows) => Object.fromEntries(rows.map((row) => [row.tag, row.n]));
          const shown = "FROM works w JOIN revisions r INDEXED BY revisions_list ON r.id=w.public_revision";
          gallery(); guides();
          menuCounts = { at: now, value: {
            grids: store.get(`SELECT count(*) n ${shown} WHERE w.state='active'`).n,
            backgrounds: store.get("SELECT count(*) n FROM backgrounds WHERE status='approved'").n,
            guides: store.get("SELECT count(*) n FROM guides WHERE status='approved'").n,
            gridTags: tags(store.all(`SELECT j.value tag, count(*) n ${shown}, json_each(r.tags) j WHERE w.state='active' GROUP BY j.value`)),
            backgroundTags: tags(store.all("SELECT j.value tag, count(*) n FROM backgrounds b, json_each(b.tags) j WHERE b.status='approved' GROUP BY j.value")) } };
        }
        response.setHeader('Cache-Control', 'public, max-age=300');
        return send(200, menuCounts.value);
      }
      // The workshop's «Реклама» page: the site's numbers for advertisers (server/site-stats.mjs audience).
      if (path === '/audience' && method === 'GET') { response.setHeader('Cache-Control', 'public, max-age=600'); return send(200, stats.audience()); }
      // The advertising places (server/site-spot.mjs): the banners that run today, and their pictures.
      if (path === '/spot' && method === 'GET') {
        const { tag, body } = spot.public(), etag = `"spot-${tag}"`;
        response.setHeader('Cache-Control', 'no-cache'); response.setHeader('ETag', etag);
        if (sameTag(request, etag)) { response.writeHead(304); return response.end(); }
        return send(200, body);
      }
      const spotFile = /^\/spot\/([0-9a-f]{12})(-960)?\.webp$/.exec(path);
      if (spotFile && method === 'GET') {
        const image = spot.file(spotFile[1], !!spotFile[2]);
        if (!image) fail(404, 'Этого баннера уже нет.');
        response.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': image.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
        return response.end(image);
      }
      if (path === '/arts' && method === 'GET') {
        const tag = `"arts-${arts.version()}"`;
        response.setHeader('Cache-Control', 'no-cache'); response.setHeader('Vary', 'Accept-Encoding');
        if (sameTag(request, tag)) { response.writeHead(304, { ETag: tag }); return response.end(); }
        const copy = await arts.packed(), small = /\bgzip\b/.test(String(request.headers['accept-encoding'] || '')), body = small ? copy.gzip : copy.body;
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, ETag: `"arts-${copy.version}"`, ...(small ? { 'Content-Encoding': 'gzip' } : {}) });
        return response.end(body);
      }
      if (path === '/arts' && method === 'POST') {
        // An art from the editor is up to 3 000 rows with their places (scripts/art-document.mjs ART_ROWS).
        const body = await readJSON(request, 800_000);
        artSubmission(body); // Spare the captcha when the art itself is not accepted.
        await captcha.verify(body.captcha, identity, 'art');
        return send(201, arts.submit(body, identity, user?.id));
      }
      // «Мастерская виджетов» (server/menu-widgets.mjs): the gallery for everyone, sharing for signed-in authors.
      const widgetMediaPath = /^\/widget-media\/([a-f0-9]{64})$/.exec(path);
      if (widgetMediaPath && method === 'HEAD') { widgets().media(widgetMediaPath[1]); response.writeHead(200); return response.end(); }
      if (widgetMediaPath && method === 'GET') { const file = widgets().media(widgetMediaPath[1]); response.setHeader('X-Content-Type-Options', 'nosniff'); return sendFile(request, response, file, file.type, 'public, max-age=31536000, immutable'); }
      if (widgetMediaPath && method === 'PUT') return send(201, widgets().putMedia(requireUser(), widgetMediaPath[1], await readBytes(request, WIDGET_SHARE.mediaBytes.video)));
      if (path === '/widgets' && method === 'GET') return send(200, widgets().gallery({ sort: url.searchParams.get('sort') === 'new' ? 'new' : 'popular', page: Math.max(0, Math.min(500, Number(url.searchParams.get('page')) || 0)) | 0,
        search: String(url.searchParams.get('q') || '').trim().slice(0, 60) }, user));
      if (path === '/widgets' && method === 'POST') return send(201, widgets().submit(requireUser(), await readJSON(request, 400_000)));
      const widgetPath = /^\/widgets\/([1-9]\d{0,12})(?:\/(like|use))?$/.exec(path);
      if (widgetPath && !widgetPath[2] && method === 'GET') return send(200, widgets().one(Number(widgetPath[1]), user));
      if (widgetPath && !widgetPath[2] && method === 'DELETE') return send(200, widgets().remove(Number(widgetPath[1]), requireUser()));
      if (widgetPath?.[2] === 'like' && method === 'POST') { const body = await readJSON(request); return send(200, widgets().like(Number(widgetPath[1]), requireUser(), body.liked !== false)); }
      if (widgetPath?.[2] === 'use' && method === 'POST') return send(200, widgets().use(Number(widgetPath[1]), identity));
      // Shared menu backgrounds (the workshop's «Фоны», docs/customize.md).
      if (path === '/backgrounds' && method === 'GET') {
        const tag = url.searchParams.get('tag') || '', aspect = url.searchParams.get('aspect') || '', query = (url.searchParams.get('q') || '').trim().slice(0, 80);
        if (tag && !BACKGROUND_TAGS.includes(tag)) fail(400, 'Неизвестный тег.');
        if (aspect && !Object.hasOwn(MENU_SIZES, aspect)) fail(400, 'Неизвестный формат экрана.');
        const found = gallery().list({ query, tag, aspect, popular: sortOf(url), account: user?.id || null, page: Math.min(1000, Math.max(0, Number(url.searchParams.get('page')) || 0)) | 0 });
        // ?home: the tiles of the home page (server/home-words.mjs).
        return send(200, url.searchParams.has('home') ? { ...found, items: found.items.filter((item) => !rudeText(item.title)) } : found);
      }
      if (path === '/backgrounds' && method === 'POST') {
        const upload = unpackBackgroundUpload(await readBytes(request, BACKGROUND_LIMITS.video + BACKGROUND_LIMITS.poster + 8_000));
        backgroundMeta(upload.meta); // Spare the captcha when the form itself is wrong.
        await captcha.verify(upload.meta.captcha, identity, 'background');
        return send(201, await gallery().submit(upload.meta, upload.poster, upload.video, identity, user?.id));
      }
      // The signed-in author's own backgrounds with their statuses (the workshop's «Мои публикации»).
      if (path === '/backgrounds/mine' && method === 'GET') { response.setHeader('Cache-Control', 'no-store'); return send(200, { items: gallery().mine(requireUser().id) }); }
      // One background, for a link that opens it in the builder (the workshop's «Использовать»).
      const backgroundItem = /^\/backgrounds\/([1-9]\d{0,12})$/.exec(path);
      if (backgroundItem && method === 'GET') return send(200, gallery().item(Number(backgroundItem[1]), user?.id || null));
      // Likes (Telegram accounts) and reports (anyone, with the captcha) as for grids.
      const backgroundAction = /^\/backgrounds\/([1-9]\d{0,12})\/(like|report|downloaded|comments|around)$/.exec(path);
      if (backgroundAction?.[2] === 'around' && method === 'GET') return send(200, gallery().around(Number(backgroundAction[1]), user?.id || null));
      if (backgroundAction && backgroundAction[2] === 'like' && method === 'PUT') {
        const member = requireUser(), body = await readJSON(request);
        if (typeof body.liked !== 'boolean') fail(400, 'Неверное значение лайка.');
        store.rate(`like:${member.id}`, 90, 60_000); return send(200, gallery().like(Number(backgroundAction[1]), member.id, body.liked));
      }
      // Comments under a background, as under a grid (server/item-comments.mjs).
      if (backgroundAction && backgroundAction[2] === 'comments') {
        gallery();
        if (method === 'GET') return send(200, comments.list('background', Number(backgroundAction[1]), { account: user?.id || null, admin: isAdmin(user), offset: url.searchParams.get('offset') }));
        if (method === 'POST') { const member = requireUser(), body = await readJSON(request, 20_000); return send(201, comments.add('background', Number(backgroundAction[1]), member.id, body)); }
      }
      // A comment under a grid or a background: deleted by its author, the work's author or an admin; reported by others.
      const commentAction = /^\/comments\/([1-9]\d{0,12})(\/report)?$/.exec(path);
      if (commentAction && method === 'DELETE' && !commentAction[2]) {
        const member = requireUser();
        return send(200, comments.remove(Number(commentAction[1]), member.id, { admin: isAdmin(member),
          actor: isAdmin(member) ? JSON.stringify({ id: String(member.id), name: `${member.username ? `@${member.username}` : member.name} · сайт`.slice(0, 100) }) : null }));
      }
      if (commentAction && method === 'POST' && commentAction[2]) {
        const member = requireUser(), body = await readJSON(request, 20_000);
        return send(200, comments.report(member.id, Number(commentAction[1]), body.reason));
      }
      // A file built in the builder from this background (src/customize/MenuBackground.jsx download).
      if (backgroundAction && backgroundAction[2] === 'downloaded' && method === 'POST') {
        const row = gallery().get(Number(backgroundAction[1]));
        if (row?.status !== 'approved') fail(404, 'Фон не найден.');
        store.rate(`download:${ipHash}`, 240, 3_600_000);
        store.countDownload('background', row.id, user ? `a:${user.id}` : `b:${identity.browser}`, row.account);
        return send(200, { downloads: store.downloads('background', row.id) });
      }
      // Reports only from signed-in accounts, everywhere (asked for on 2026-10-07; guides and comments already were).
      if (backgroundAction && backgroundAction[2] === 'report' && method === 'POST') {
        requireUser();
        const body = await readJSON(request), reason = catalogText(body.reason, 500, 'Причина жалобы', true);
        return send(200, gallery().report(Number(backgroundAction[1]), identity, reason));
      }
      // The author's view of a submission: pending, approved, rejected (with the reason) or hidden.
      const backgroundStatus = /^\/backgrounds\/([1-9]\d{0,12})\/status$/.exec(path);
      if (backgroundStatus && method === 'GET') { response.setHeader('Cache-Control', 'no-store'); return send(200, gallery().status(Number(backgroundStatus[1]), url.searchParams.get('token') || '')); }
      const backgroundFile = BACKGROUND_FILE.exec(path);
      if (backgroundFile && ['GET', 'HEAD'].includes(method)) {
        const kind = { 'poster.jpg': 'poster', 'preview.webm': 'preview', 'cover.webm': 'cover', 'cover.jpg': 'still' }[backgroundFile[2]] || 'video';
        const file = gallery().media(Number(backgroundFile[1]), kind, canReview(user), user?.id || null);
        // A background's files never change; pending ones stay private to admins and moderators.
        return sendFile(request, response, file, kind === 'poster' || kind === 'still' ? 'image/jpeg' : 'video/webm', file.public ? 'public, max-age=31536000, immutable' : 'private, no-store',
          file.public && kind !== 'video' ? MEDIA_SHARED : 0);
      }
      // The landing page's random well-liked grid. Never cached, so every visit draws again. The
      // picture is rendered only for grids that may be on the landing, once per revision.
      // A shared work's page with its link preview (nginx sends /workshop?id=, ?creator=, /background?background=,
      // /guides?id= and the tabs of scripts/og-pages.mjs here).
      const page = /^\/page\/(workshop|customize|guides|dotadle)$/.exec(path);
      if (page && ['GET', 'HEAD'].includes(method)) {
        const html = sitePage(config.site, { workshop: 'catalog', customize: 'customize', guides: 'guides', dotadle: 'dotadle' }[page[1]]);
        if (!html) fail(503, 'Страница временно недоступна.');
        let meta = null;
        try {
          if (page[1] === 'workshop' && /^[0-9a-f-]{36}$/.test(url.searchParams.get('id') || '')) {
            const item = store.publicItem(url.searchParams.get('id'));
            meta = { title: previewTitle(item), description: PREVIEW_TEXT.grid, url: `${config.origin}/workshop?id=${item.id}`,
              image: `${config.origin}/api/catalog/preview/work/${item.id}.jpg?revision=${item.revision}`, alt: `Сетка «${item.title}»` };
          }
          if (page[1] === 'guides' && /^[A-Za-z0-9_-]{12}$/.test(url.searchParams.get('id') || '')) {
            const guide = guides().view(url.searchParams.get('id'));
            if (guide.public) meta = { title: guide.author ? `${guide.title} — ${guide.author.name}` : guide.title, description: guide.excerpt || PREVIEW_TEXT.guide,
              url: `${config.origin}/guides?id=${guide.id}`, image: `${config.origin}/api/catalog/preview/guide/${guide.id}.jpg?revision=${guide.revision}`, alt: `Гайд «${guide.title}»` };
          }
          // A creator's profile (/workshop?creator=<key>): the nickname, the description, the counts.
          if (page[1] === 'workshop' && /^[A-Za-z0-9_-]{12}$/.test(url.searchParams.get('creator') || '')) {
            const card = profilePreview(url.searchParams.get('creator'));
            meta = { title: card.nickname, description: card.bio || `${PREVIEW_TEXT.profile} ${card.stats}.`, url: `${config.origin}/workshop?creator=${card.key}`,
              image: `${config.origin}/api/catalog/preview/profile/${card.key}.jpg?v=${card.version}`, alt: `Профиль ${card.nickname}` };
          }
          // Dotadle (nginx sends every /dotadle here): a shared result (?r=<code>, server/dotadle.mjs shared) gets
          // its score and squares as the picture; the page itself, the game's picture. A result's og:url and
          // canonical are its own address: Telegram merges links by og:url and showed /dotadle's picture for
          // every result (2026-10-06); such pages are not for search engines (noindex below).
          if (page[1] === 'dotadle') {
            const code = url.searchParams.get('r'), result = dotadle.shared(code);
            meta = result ? { title: `Dotadle #${result.number} — ${result.solved ? result.tries : 'X'}/6`, description: 'Угадай героя Dota 2 по портрету из символов. Новый герой каждый день — сможешь быстрее?',
              url: `${config.origin}/dotadle?r=${code}`, image: `${config.origin}/api/catalog/preview/dotadle/${code}.jpg`, alt: `Результат Dotadle #${result.number}`, noindex: true }
              : { title: 'Dotadle — угадай героя дня', description: 'Угадай героя Dota 2 по портрету из символов. Новый герой каждый день, 6 попыток: с каждой ошибкой картинка чётче.',
                url: `${config.origin}/dotadle`, image: `${config.origin}/api/catalog/preview/dotadle.jpg`, alt: 'Dotadle — угадай героя Dota 2' };
          }
          // A background's page, and the builder with it: the page is the address search engines keep.
          const backgroundId = (page[1] === 'customize' ? url.searchParams.get('background') : page[1] === 'workshop' && url.searchParams.has('backgrounds') ? url.searchParams.get('id') : '') || '';
          if ( /^[1-9]\d{0,12}$/.test(backgroundId)) {
            const row = gallery().get(Number(backgroundId));
            if (row?.status === 'approved') meta = { title: previewTitle(row, backgroundAuthor(row)), description: PREVIEW_TEXT.background, url: `${config.origin}/workshop?backgrounds&id=${row.id}`,
              image: `${config.origin}/api/catalog/preview/background/${row.id}.jpg?updated=${row.updated}`, alt: `Фон «${row.title}»` };
          }
        } catch (error) { if (!(error instanceof CatalogError)) throw error; }
        // A tab with an address of its own: /workshop?backgrounds, /workshop?rules, /background?tab=font.
        if (!meta) { const tab = tabOf(page[1], url.searchParams); if (tab) meta = pageMeta(tab, config.origin); }
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...(meta?.noindex ? { 'X-Robots-Tag': 'noindex' } : {}) });
        return response.end(method === 'HEAD' ? undefined : meta ? withPreview(html, meta) : html);
      }
      const shared = /^\/preview\/dotadle(?:\/([A-Za-z0-9]{3,8}))?\.jpg$/.exec(path);
      if (shared && method === 'GET') {
        const result = shared[1] ? dotadle.shared(shared[1]) : null;
        if (shared[1] && !result) fail(404, 'Не найдено.');
        const key = `dotadle:${shared[1] || ''}:${result?.rows.join('.') || ''}`;
        if (!previews.has(key)) store.rate(`preview:${ipHash}`, 30, 60_000);
        const image = await previewImage(key, () => dotadlePreviewImage(result));
        response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' });
        return response.end(image);
      }
      const preview = /^\/preview\/(?:work\/([0-9a-f-]{36})|background\/([1-9]\d{0,12})|guide\/([A-Za-z0-9_-]{12})|profile\/([A-Za-z0-9_-]{12}))\.jpg$/.exec(path);
      if (preview && method === 'GET') {
        let key, render;
        if (preview[4]) { const card = profilePreview(preview[4]); key = `profile:${card.key}:${card.version}`; render = () => profilePreviewImage(card); }
        else if (preview[1]) { const item = store.publicItem(preview[1]); key = `work:${item.id}:${item.revision}:${item.tags.join()}:${authorOf(item)}`; render = () => gridPreviewImage(item); }
        else if (preview[3]) { const source = guides().preview(preview[3]); key = `guide:${preview[3]}:${source.revision}`; render = () => guidePreviewImage(source); }
        else {
          const row = gallery().get(Number(preview[2])); if (row?.status !== 'approved') fail(404, 'Фон не найден.');
          const author = backgroundAuthor(row);
          key = `background:${row.id}:${row.updated}:${row.tags}:${author}`; render = () => backgroundPreviewImage(row, { video: gallery().file(row.id, 'video'), poster: gallery().file(row.id, 'poster') }, author);
        }
        if (!previews.has(key)) store.rate(`preview:${ipHash}`, 30, 60_000);
        const image = await previewImage(key, render);
        response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin' });
        return response.end(image);
      }
      if (path === '/landing' && method === 'GET') {
        const item = store.landingWork(url.searchParams.get('except') || '');
        response.setHeader('Cache-Control', 'no-store');
        const src = (width) => `/api/catalog/landing.webp?id=${item.id}&revision=${item.revision}&w=${width}&v=${captures()}`;
        return send(200, { item: item && { id: item.id, revision: item.revision, title: item.title, author: item.creator?.name || item.author, likes: item.likes,
          image: src(LANDING_WIDTHS[0]), srcset: LANDING_WIDTHS.map((width) => `${src(width)} ${width}w`).join(', ') } });
      }
      if (path === '/landing.webp' && method === 'GET') {
        const id = url.searchParams.get('id') || '';
        if (!store.landingEligible(id)) fail(404, 'Этой сетки нет на главной.');
        const item = store.publicItem(id), width = Number(url.searchParams.get('w')) || LANDING_WIDTHS[0];
        if (!LANDING_WIDTHS.includes(width)) fail(400, 'Нет такого размера.');
        const image = (await landingImage(item)).get(width);
        response.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': image.length,
          'Cache-Control': url.searchParams.get('revision') === String(item.revision) ? 'public, max-age=86400' : 'no-cache' });
        return response.end(image);
      }
      if (path === '/works' && method === 'GET') return send(200, store.list({ query: (url.searchParams.get('q') || '').slice(0, 80), tag: url.searchParams.get('tag') || '', popular: sortOf(url), account: user?.id, home: url.searchParams.has('home'), page: Math.min(1000, Math.max(0, Number(url.searchParams.get('page')) || 0)) | 0 }));
      // Before sending: the published works a grid or a background looks like (server/similarity.mjs).
      if (path === '/works/similar' && method === 'POST') {
        const body = await readJSON(request);
        store.rate(`similar:${ipHash}`, 30, 60_000);
        const grid = normalizeCatalogGrid(body.grid).grid;
        return send(200, { similar: store.similarity.similarToGrid(grid, { work: typeof body.work === 'string' ? body.work : '', account: user?.id || null, browser: identity.browser }) });
      }
      if (path === '/backgrounds/similar' && method === 'POST') {
        store.rate(`similar-bg:${ipHash}`, 10, 60_000);
        const raw = await readBytes(request, BACKGROUND_FRAMES * FRAME_W * FRAME_H * 3), size = FRAME_W * FRAME_H * 3;
        if (!raw.length || raw.length % size) fail(400, 'Неверные кадры.');
        const frames = [];
        for (let at = 0; at < raw.length; at += size) frames.push(backgroundFrame(raw.subarray(at, at + size)));
        gallery();  // its tables
        return send(200, { similar: await store.similarity.similarToBackground(backgroundFingerprint(frames), { account: user?.id || null, browser: identity.browser }) });
      }
      // «Загрузить пачкой»: what the account may still send today, and a ticket for that many grids.
      if (path === '/works/batch' && method === 'GET') return send(200, batches.allowance(requireUser().id));
      if (path === '/works/batch' && method === 'POST') {
        const member = requireUser(), body = await readJSON(request, 10_000);
        await captcha.verify(body.captcha, identity, 'submit');
        return send(201, batches.start(member.id, body.count));
      }
      if (path === '/works' && method === 'POST') {
        const body = await readJSON(request);
        const receipt = store.receipt(body.requestId, body.managementToken, user?.id);
        if (receipt) return send(200, receipt);
        // One of a batch (server/work-batches.mjs): its ticket stands for the check passed once.
        if (body.batch) batches.spend(body.batch, user?.id); else await captcha.verify(body.captcha, identity, 'submit');
        const concurrentReceipt = store.receipt(body.requestId, body.managementToken, user?.id);
        if (concurrentReceipt) return send(200, concurrentReceipt);
        return send(201, store.save(body, identity, null, null, null, user?.id));
      }
      const match = /^\/(works|manage)\/([0-9a-f-]{36})(?:\/(download|downloaded|report|like|claim|grid|subscribe|comments|around))?$/.exec(path);
      if (match) {
        const [, scope, id, operation] = match;
        if (scope === 'works' && operation === 'grid' && method === 'GET') {
          // A revision's grid never changes. A link to an outdated revision still gets the current grid, uncached.
          const { revision, grid } = store.publicGrid(id);
          if (url.searchParams.get('revision') === String(revision)) response.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
          response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return response.end(grid);
        }
        if (scope === 'manage' && !operation) {
          if (method === 'GET') return send(200, store.ownerView(id, token(request), user?.id));
          if (method === 'DELETE') { store.remove(id, token(request), user?.id); return send(200, { deleted: true }); }
          if (method === 'PATCH') {
            const work = store.owned(id, token(request), user?.id);
            if (work.public_revision && (!user || work.account !== user.id)) fail(401, 'Для изменения опубликованной сетки войди и привяжи её к аккаунту.');
            const body = await readJSON(request);
            await captcha.verify(body.captcha, identity, 'submit');
            return send(200, store.save(body, identity, id, token(request), body.revision, user?.id));
          }
        }
        if (scope === 'works' && method === 'GET') {
          const item = store.publicItem(id, user?.id);
          if (operation === 'download') {
            store.countDownload('work', id, user ? `a:${user.id}` : `b:${identity.browser}`, store.get('SELECT account FROM works WHERE id=?', id)?.account);
            response.setHeader('Content-Disposition', 'attachment; filename="hero_grid_config.json"'); return send(200, withGridNote(pickSafeGrid(item.grid)));
          }
          if (!operation) return send(200, item);
          if (operation === 'around') return send(200, store.around(id, user?.id));
        }
        if (scope === 'manage' && operation === 'claim' && method === 'POST') return send(200, accounts.claim(id, token(request), requireUser()));
        if (scope === 'works' && operation === 'comments') {
          if (method === 'GET') return send(200, comments.list('work', id, { account: user?.id || null, admin: isAdmin(user), offset: url.searchParams.get('offset') }));
          if (method === 'POST') { const member = requireUser(), body = await readJSON(request, 20_000); return send(201, comments.add('work', id, member.id, body)); }
        }
        // A grid downloaded or installed by a command from the workshop (src/catalog/api.js countDownload).
        if (scope === 'works' && operation === 'downloaded' && method === 'POST') {
          store.publicCard(id);
          store.rate(`download:${ipHash}`, 240, 3_600_000);
          store.countDownload('work', id, user ? `a:${user.id}` : `b:${identity.browser}`, store.get('SELECT account FROM works WHERE id=?', id)?.account);
          return send(200, { downloads: store.downloads('work', id) });
        }
        if (scope === 'works' && operation === 'like' && method === 'PUT') {
          const member = requireUser(), body = await readJSON(request);
          if (typeof body.liked !== 'boolean') fail(400, 'Неверное значение лайка.');
          store.rate(`like:${member.id}`, 90, 60_000); return send(200, store.like(id, member.id, body.liked));
        }
        if (scope === 'works' && operation === 'subscribe' && method === 'PUT') {
          const member = requireUser(), body = await readJSON(request);
          if (typeof body.subscribed !== 'boolean') fail(400, 'Неверное значение подписки.');
          store.rate(`subscribe:${member.id}`, 60, 60_000); return send(200, store.subscribe(member.id, id, body.subscribed));
        }
        if (scope === 'works' && operation === 'report' && method === 'POST') {
          requireUser(); // signed-in only, like every report (2026-10-07)
          const body = await readJSON(request), reason = catalogText(body.reason, 500, 'Причина жалобы', true);
          store.report(id, identity, reason);
          return send(200, { reported: true });
        }
      }
      // Who decided, for the audit log and the Telegram card.
      const actorOf = (member) => JSON.stringify({ id: String(member.id), name: `${member.username ? `@${member.username}` : member.name} · сайт`.slice(0, 100) });
      if (path.startsWith('/guides') && await guideRoutes({ request, response, url, path, method, send, user, requireUser, isAdmin, canReview, identity, guides, readJSON, readBytes, sendFile, actor: actorOf })) return;
      if (path.startsWith('/admin/')) {
        const { member, role } = requireStaff();
        // Recorded in the audit log and shown on the Telegram moderation card.
        const actor = JSON.stringify({ id: String(member.id), name: `${member.username ? `@${member.username}` : member.name} · сайт`.slice(0, 100) });
        // A moderator's lists are what waits for a decision; their decision is an approval or a refusal.
        if (role === 'moderator') url.searchParams.set('filter', 'pending');
        const limit = (action) => { if (role === 'moderator' && !MODERATOR_ACTIONS.includes(action)) fail(403, 'Модератор может только одобрить или отклонить.'); };
        if (path === '/admin/session' && method === 'GET') return send(200, { admin: role === 'admin', moderator: role === 'moderator' });
        // An admin makes an account a moderator or takes it back («Пользователи»); recorded in «Журнал».
        const moderatorMatch = /^\/admin\/users\/([1-9]\d{0,15})\/moderator$/.exec(path);
        if (moderatorMatch && method === 'POST') {
          const body = await readJSON(request);
          if (typeof body.on !== 'boolean') fail(400, 'Неверный запрос.');
          if (body.on && isAdmin({ id: moderatorMatch[1] })) fail(409, 'У администраторов и так есть все права.');
          if (moderators.set(moderatorMatch[1], body.on)) store.audit(`profile:${store.profiles.creator(moderatorMatch[1]).key}`, `moderator-${body.on ? 'on' : 'off'}`, actor);
          return send(200, { moderator: moderators.has(moderatorMatch[1]) });
        }
        // «Проверенный автор» (server/work-batches.mjs): a higher daily limit of submitted grids.
        const trustedMatch = /^\/admin\/users\/([1-9]\d{0,15})\/trusted$/.exec(path);
        if (trustedMatch && method === 'POST') {
          const body = await readJSON(request);
          if (typeof body.on !== 'boolean') fail(400, 'Неверный запрос.');
          if (store.authors.set(trustedMatch[1], body.on)) store.audit(`profile:${store.profiles.creator(trustedMatch[1]).key}`, `trusted-${body.on ? 'on' : 'off'}`, actor);
          return send(200, { trusted: store.authors.has(trustedMatch[1]) });
        }
        // What waits for a decision in every section, for the panel's menu and «Входящие».
        if (path === '/admin/summary' && method === 'GET') {
          const table = (name) => !!store.get('SELECT 1 x FROM sqlite_master WHERE name=?', name);
          const count = (sql) => store.get(sql).n;
          return send(200, { paused: store.paused(), counts: {
            works: { pending: count("SELECT count(*) n FROM works w JOIN revisions r ON r.id=COALESCE(w.draft_revision,w.public_revision) WHERE w.state='active' AND r.status='pending'"),
              reports: count("SELECT count(*) n FROM works w WHERE w.state='active' AND EXISTS(SELECT 1 FROM reports WHERE work=w.id AND resolved=0)") },
            arts: { pending: count("SELECT count(*) n FROM arts WHERE status='pending'"), reports: 0 },
            backgrounds: table('backgrounds') ? { pending: count("SELECT count(*) n FROM backgrounds WHERE status='pending'"),
              reports: count("SELECT count(*) n FROM backgrounds b WHERE b.status='approved' AND EXISTS(SELECT 1 FROM background_reports p WHERE p.background=b.id AND p.resolved=0)") } : { pending: 0, reports: 0 },
            guides: (({ pending, reports }) => ({ pending, reports }))(guides().counts()),
            widgets: { pending: table('menu_widgets') ? count("SELECT count(*) n FROM menu_widgets WHERE status='pending'") : 0, reports: 0 } } });
        }
        // A creator's badges (scripts/profile-badges.mjs): give or take back one; recorded in «Журнал».
        const badgeMatch = /^\/admin\/profiles\/([A-Za-z0-9_-]{12})\/badges$/.exec(path);
        if (badgeMatch && method === 'POST') {
          const body = await readJSON(request);
          if (typeof body.on !== 'boolean') fail(400, 'Неверный запрос.');
          const { account, changed } = store.profiles.setBadge(badgeMatch[1], body.badge, body.on);
          if (changed) store.audit(`profile:${badgeMatch[1]}`, `badge-${body.on ? 'on' : 'off'}:${body.badge}`, actor);
          return send(200, store.profiles.badgeLists(account, creatorStats(account).likes));
        }
        // A row of a minigame's table that cannot be real: the account goes off the game's tables (all
        // boards and periods), with `ban` it stays off (server/minigames.mjs remove); recorded in «Журнал».
        const minigameMatch = /^\/admin\/minigames\/([a-z]{2,16})\/([A-Za-z0-9_-]{12})$/.exec(path);
        if (minigameMatch && method === 'DELETE') {
          const profile = store.profiles.byKey(minigameMatch[2]);
          if (!profile) fail(404, 'Профиль не найден.');
          const ban = url.searchParams.get('ban') === '1', result = boards.remove(minigameMatch[1], profile.account, { ban });
          store.audit(`profile:${minigameMatch[2]}`, `minigame-${ban ? 'ban' : 'remove'}:${minigameMatch[1]}`, actor);
          return send(200, result);
        }
        // «Реклама» (server/site-spot.mjs): admins only — a moderator's requests stop at moderatorAllows.
        if (path === '/admin/spot' && method === 'GET') return send(200, spot.admin());
        if (path === '/admin/spot' && method === 'PATCH') return send(200, spot.update(await readJSON(request), actor));
        if (path === '/admin/spot/stats' && method === 'GET') return send(200, spot.stats(periodOf(Object.fromEntries(url.searchParams), store.now()), { item: Number(url.searchParams.get('item')) || 0 }));
        if (path === '/admin/spot/items' && method === 'POST') return send(201, await spot.addItem(await readBytes(request, SPOT_LIMITS.bytes + 1024), url.searchParams.get('name'), actor));
        if (path === '/admin/spot/menu' && method === 'POST') return send(201, spot.addMenu(await readJSON(request), actor));
        const spotItem = /^\/admin\/spot\/items\/([1-9]\d{0,8})(\/picture)?$/.exec(path);
        if (spotItem && !spotItem[2] && method === 'PATCH') return send(200, spot.updateItem(Number(spotItem[1]), await readJSON(request), actor));
        if (spotItem?.[2] && method === 'PUT') return send(200, await spot.setPicture(Number(spotItem[1]), await readBytes(request, SPOT_LIMITS.bytes + 1024), actor));
        // Who decided what lately, on the site and in Telegram (server/admin-journal.mjs).
        if (path === '/admin/journal' && method === 'GET') return send(200, adminJournal(store, { before: Number(url.searchParams.get('before')) || 0,
          show: url.searchParams.get('show') || '', who: url.searchParams.get('who') || '', q: url.searchParams.get('q') || '' }));
        const journalMatch = /^\/admin\/journal\/([1-9]\d{0,12})$/.exec(path);
        if (journalMatch && method === 'GET') return send(200, journalEntry(store, Number(journalMatch[1])));
        if (journalMatch && method === 'POST') {
          const body = await readJSON(request);
          if (!['recheck', 'hide', 'restore', 'reject'].includes(body.action)) fail(400, 'Неизвестное действие.');
          return send(200, journalAct(store, Number(journalMatch[1]), { action: body.action, reason: catalogText(body.reason ?? '', 500, 'Причина') },
            { actor, sections: { backgrounds: gallery, arts: () => arts, guides, widgets } }));
        }
        // A grid of any state for the journal's and a person's pictures; a stored version never changes.
        const workGrid = /^\/admin\/works\/([0-9a-f-]{36})\/grid$/.exec(path);
        if (workGrid && method === 'GET') {
          const row = store.get('SELECT grid FROM revisions WHERE work=? AND id=?', workGrid[1], Number(url.searchParams.get('revision')) || 0);
          if (!row) fail(404, 'Этой версии сетки уже нет.');
          response.setHeader('Cache-Control', 'private, max-age=86400');
          response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          return response.end(row.grid);
        }
        // «Статистика» (server/site-stats.mjs): visits, sign-ups, downloads and activity for 7, 30, 90 or 365 days.
        if (path === '/admin/stats' && method === 'GET') return send(200, stats.report(Number(url.searchParams.get('days')) || 30));
        if (path === '/admin/stats/live' && method === 'GET') return send(200, stats.live());
        // «Аналитика» (server/analytics.mjs, docs/analytics.md): admins only, never moderators.
        if (path.startsWith('/admin/analytics') && role !== 'admin') fail(403, 'Аналитика доступна только администраторам.');
        if (path === '/admin/analytics' && method === 'GET') {
          const p = periodOf({ days: url.searchParams.get('days'), from: url.searchParams.get('from'), to: url.searchParams.get('to') }, store.now());
          const result = analytics.report(url.searchParams.get('tab') || 'overview', p, { device: url.searchParams.get('device') || '', source: url.searchParams.get('source') || '' });
          if (!result) fail(404, 'Нет такой вкладки.');
          return send(200, result);
        }
        // Yandex Metrika for the same period (server/metrika.mjs): kept an hour; without METRIKA_TOKEN, { configured: false }.
        if (path === '/admin/analytics/metrika' && method === 'GET') {
          const p = periodOf({ days: url.searchParams.get('days'), from: url.searchParams.get('from'), to: url.searchParams.get('to') }, store.now());
          return send(200, await metrika.report(dayISO(p.from), dayISO(p.to)));
        }
        // What Dotadle's hero search did not find this week (server/dotadle.mjs miss).
        if (path === '/admin/dotadle/misses' && method === 'GET') return send(200, { items: dotadle.misses(7) });
        // «Пользователи» (server/admin-users.mjs): everyone who signed in with Telegram, their profile and Telegram.
        if (path === '/admin/users' && method === 'GET') return send(200, adminUsers(store, stats, { q: url.searchParams.get('q') || '', sort: url.searchParams.get('sort') || 'new',
          offset: Number(url.searchParams.get('offset')) || 0, source: url.searchParams.get('source') || '', group: url.searchParams.get('group') || '', admins: config.admins || new Set() }));
        // A person's page there: the latest works, the likes on all of them, what happened to the account.
        const userMatch = /^\/admin\/users\/([1-9]\d{0,15})(\/restrict)?$/.exec(path);
        if (userMatch && !userMatch[2] && method === 'GET') {
          const account = userMatch[1];
          if (!store.get('SELECT 1 x FROM accounts WHERE id=?', account)) fail(404, 'Такого пользователя нет.');
          const { total, items } = creatorWorks(account, user.id);
          return send(200, { id: account, likes: store.profiles.likes(account, true), total, works: items.slice(0, 8), story: userStory(store, stats, account) });
        }
        if (userMatch?.[2] && method === 'POST') {
          const body = await readJSON(request);
          if (isAdmin({ id: userMatch[1] })) fail(409, 'Администратора ограничить нельзя.');
          return send(200, { blocked: restrict(store, userMatch[1], body.days, actor) });
        }
        const search = (url.searchParams.get('q') || '').trim().slice(0, 80);
        if (path.startsWith('/admin/guides') && await guideAdminRoutes({ request, url, path, method, send, guides, readJSON, actor, search, limit })) return;
        if (path === '/admin/works' && method === 'GET') return send(200, { ...store.moderation(url.searchParams.get('filter'), Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0)) | 0, search),
          artsPending: store.get("SELECT count(*) n FROM arts WHERE status='pending'").n,
          widgetsPending: store.get("SELECT count(*) n FROM sqlite_master WHERE name='menu_widgets'").n ? store.get("SELECT count(*) n FROM menu_widgets WHERE status='pending'").n : 0,
          guidesPending: (({ pending, reports }) => pending + reports)(guides().counts()),
          backgroundsPending: (store.get("SELECT count(*) n FROM sqlite_master WHERE name='backgrounds'").n ? store.get("SELECT count(*) n FROM backgrounds WHERE status='pending'").n : 0)
            // Open reports on published backgrounds need a look too.
            + (store.get("SELECT count(*) n FROM sqlite_master WHERE name='background_reports'").n ? store.get("SELECT count(DISTINCT p.background) n FROM background_reports p JOIN backgrounds b ON b.id=p.background WHERE p.resolved=0 AND b.status='approved'").n : 0) });
        if (path === '/admin/settings' && method === 'PATCH') { const body = await readJSON(request); if (typeof body.paused !== 'boolean') fail(400, 'Неверная настройка.'); store.setPaused(body.paused, actor); return send(200, { paused: store.paused() }); }
        if (path === '/admin/widgets' && method === 'GET') return send(200, widgets().moderation(url.searchParams.get('filter'), Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0)) | 0, search));
        const widgetReview = /^\/admin\/widgets\/([1-9]\d{0,12})$/.exec(path);
        if (widgetReview && method === 'POST') { const body = await readJSON(request); limit(body.action); body.reason = catalogText(body.reason ?? '', 500, 'Причина'); return send(200, widgets().moderate(Number(widgetReview[1]), body, { actor })); }
        if (path === '/admin/arts' && method === 'GET') return send(200, arts.moderation(url.searchParams.get('filter'), Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0)) | 0, search));
        if (path === '/admin/backgrounds' && method === 'GET') return send(200, gallery().moderation(url.searchParams.get('filter'), Math.max(0, Math.min(1000, Number(url.searchParams.get('page')) || 0)) | 0, search));
        const backgroundReview = /^\/admin\/backgrounds\/([1-9]\d{0,12})$/.exec(path);
        if (backgroundReview && method === 'POST') { const body = await readJSON(request); limit(body.action); body.reason = catalogText(body.reason ?? '', 500, 'Причина'); const result = gallery().moderate(Number(backgroundReview[1]), body, { actor }); return send(200, { reviewed: true, ...result }); }
        const artReview = /^\/admin\/arts\/([1-9]\d{0,12})$/.exec(path);
        if (artReview && method === 'POST') { const body = await readJSON(request); limit(body.action); body.reason = catalogText(body.reason ?? '', 500, 'Причина'); const result = arts.moderate(Number(artReview[1]), body, { actor }); return send(200, { reviewed: true, ...result }); }
        const review = /^\/admin\/works\/([0-9a-f-]{36})$/.exec(path);
        if (review && method === 'POST') { const body = await readJSON(request); limit(body.action); body.reason = catalogText(body.reason ?? '', 500, 'Причина'); const result = store.moderate(review[1], body, { actor }); return send(200, { reviewed: true, ...(body.action === 'edit' ? result : {}) }); }
      }
      fail(404, 'Не найдено.');
    } catch (error) {
      const status = error instanceof CatalogError || error.status === 400 ? error.status : 500;
      if (status >= 500) { try { analytics.serverError(request.method, new URL(request.url, config.origin).pathname.replace(/^\/api\/catalog/, ''), status); } catch { /* Never in the way. */ } }
      if (error.extra?.retryAfter) response.setHeader('Retry-After', error.extra.retryAfter);
      send(status, { error: status === 500 ? 'Не удалось сохранить данные. Попробуй ещё раз.' : error.message, ...(error.extra || {}) });
    }
  };
  // A creator's page: the profile, the first part of what they published, and the likes they got on all of it.
  // What a creator published and how many likes it got (their profile page, the like badges).
  function creatorStats(account) {
    const count = (sql) => store.get(sql, account).n;
    gallery(); guides();  // their tables
    return {
      grids: count("SELECT count(*) n FROM works WHERE account=? AND state='active' AND public_revision IS NOT NULL"),
      backgrounds: count("SELECT count(*) n FROM backgrounds WHERE account=? AND status='approved'"),
      guides: count("SELECT count(*) n FROM guides WHERE account=? AND status='approved'"),
      likes: store.profiles.likes(account, true),
      downloads: count("SELECT count(*) n FROM downloads d JOIN works w ON d.kind='work' AND w.id=d.item WHERE w.account=? AND w.state='active' AND w.public_revision IS NOT NULL")
        + count("SELECT count(*) n FROM downloads d JOIN backgrounds b ON d.kind='background' AND b.id=CAST(d.item AS INTEGER) WHERE b.account=? AND b.status='approved'")
    };
  }
  // What a profile's link preview shows (server/link-preview.mjs profilePreviewImage); `version` changes
  // with any of it, so the picture's address changes too.
  // A background's author for its link preview: the profile's nickname of a signed-in author, a guest's signature.
  const backgroundAuthor = (row) => (row.account ? store.profiles.creator(row.account)?.name : row.author) || '';
  function profilePreview(key) {
    const row = store.profiles.byKey(key), stats = creatorStats(row.account), card = store.profiles.card(row);
    const counts = [[stats.likes, ['лайк', 'лайка', 'лайков']], [stats.grids, ['сетка', 'сетки', 'сеток']], [stats.backgrounds, ['фон', 'фона', 'фонов']], [stats.guides, ['гайд', 'гайда', 'гайдов']]]
      .filter(([n], i) => i === 0 || n > 0).map(([n, forms]) => `${n} ${forms[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2]}`).join(' · ');
    const badges = store.profiles.badges(row.account, stats.likes).map(badgeOf).filter(Boolean);
    const version = createHmac('sha256', 'profile-preview').update(JSON.stringify(['words', card.nickname, card.avatar, badges.map((b) => b.id), counts])).digest('hex').slice(0, 12);
    return { key, nickname: card.nickname, bio: card.bio.replace(/\s+/g, ' ').slice(0, 200), stats: counts, version, badges, avatar: store.profiles.avatar(key, true).body };
  }
  // A part of what a creator published: `kind` one of WORK_KINDS or 'all', in the order asked for over all of it
  // (guides have no downloads), WORKS_PART from `offset` on. Only what is shown becomes cards.
  function creatorWorks(account, viewer, { kind = 'all', sort = 'new', offset = 0 } = {}) {
    gallery(); guides();  // their tables
    const rows = (kind === 'all' ? WORK_KINDS : [kind]).flatMap((name) => store.all(WORK_ROWS[name](sort), account).map((row) => ({ kind: name, ...row })));
    rows.sort((a, b) => b.value - a.value || b.made - a.made);
    const card = { grids: ({ id }) => store.publicCard(id, viewer), backgrounds: ({ id }) => gallery().card(id, viewer), guides: ({ id }) => guides().publicCard(id) };
    return { total: rows.length, items: rows.slice(offset, offset + WORKS_PART).map((row) => ({ kind: row.kind, item: { ...card[row.kind](row), created: row.made } })) };
  }
  function creatorPage(key, viewer, admin = false) {
    const row = store.profiles.byKey(key), account = row.account;
    const stats = creatorStats(account);
    // The hidden ones: only for their owner and the admins, who see what is given.
    const lists = store.profiles.badgeLists(account, stats.likes);
    return { ...store.profiles.card(row), badges: lists.badges, ...(viewer === account || admin ? { hiddenBadges: lists.hiddenBadges } : {}), mine: viewer === account, stats, cover: gallery().profileCover(row), works: creatorWorks(account, viewer),
      followable: viewer !== account, subscribed: !!(viewer && store.get('SELECT 1 x FROM subscriptions WHERE account=? AND author=?', viewer, account)),
      // Dotadle (asked for on 2026-10-06): the streak and the wins, once the account has played.
      dotadle: (({ played, won, streak, best }) => played ? { played, won, streak, best } : null)(dotadle.stats(account)),
      // «Мини-игры» (2026-10-18): the best places in the tables of records (server/minigames.mjs).
      minigames: boards.placements(account) };
  }
  const server = createServer(handler); server.requestTimeout = 15000; server.headersTimeout = 10000;
  return { server, dotaText, dotaStyle, store, accounts, handler, gallery, analytics };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = catalogConfig();
  const { server, store, gallery, dotaText, dotaStyle } = createCatalogAPI(config);
  const port = Number(process.env.CATALOG_PORT || 4174);
  server.listen(port, '127.0.0.1', () => console.log(`Catalog API: http://127.0.0.1:${port} (${config.development ? 'local testing; ALTCHA enabled' : 'production'})`));
  // Backgrounds sent before fingerprints get theirs in the background (server/similarity.mjs).
  setTimeout(() => gallery().fingerprintMissing().then((n) => n && console.log(`Отпечатки фонов: ${n}`), () => {}), 10_000).unref();
  // And the grids published before their glyphs were compared.
  setTimeout(() => store.similarity.mapMissing().then((n) => n && console.log(`Карты сеток: ${n}`), (problem) => console.error(`Карты сеток: ${problem.message}`)), 60_000).unref();
  // The hover copies of the backgrounds sent before them (server/catalog-backgrounds.mjs PREVIEW), after the fingerprints.
  setTimeout(() => gallery().previewMissing().then((n) => n && console.log(`Превью фонов: ${n}`), () => {}), 30_000).unref();
  // Dota's texts for «Тексты»: the first copy soon after the start, then every six hours (server/dota-texts.mjs).
  const texts = () => { for (const language of DOTA_TEXTS_LANGUAGES) dotaText(language).refresh().then((changed) => changed && console.log(`Тексты Dota (${language}) обновлены`), (problem) => console.error(`Тексты Dota: ${problem.message}`)); };
  setTimeout(texts, 20_000).unref(); setInterval(texts, 3_600_000).unref();
  // Valve's menu stylesheets for «Тема меню» the same way (server/dota-styles.mjs).
  const styles = () => dotaStyle().refresh().then((changed) => changed && console.log('Стили Dota обновлены'), (problem) => console.error(`Стили Dota: ${problem.message}`));
  setTimeout(styles, 40_000).unref(); setInterval(styles, 3_600_000).unref();
  // An update restarts the API: what is being answered has three seconds, so the new one starts soon.
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => {
    server.close(() => { store.close(); process.exit(0); });
    setTimeout(() => server.closeAllConnections(), 3000).unref();
  });
}
