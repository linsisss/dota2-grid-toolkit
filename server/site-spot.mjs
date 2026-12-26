import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fail } from './catalog-store.mjs';
import { mskDay } from './site-stats.mjs';
import { ICONS } from '../scripts/icons.mjs';

// The advertising places (src/Spot.jsx), run from the admin panel's «Реклама» (asked for on 2026-10-04; several
// banners with numbers of their own since 2026-12-26: «сделай настройку рекламы нормальную, а не 1 баннер»).
// `site_spot` is one row: shown at all or not, and where «Здесь может быть ваша реклама» leads. `spot_items` are the
// banners: a name for the panel, the picture (WebP, 1920 px wide at most, and a half-size copy for phones, served by
// GET /api/catalog/spot/<version>[-960].webp), the link, the pages it stands on and the days it runs. Banners that
// share a page take turns there. `spot_daily` counts views and clicks by day, banner, page and device
// for good: the analytics keep their raw events only 90 days. A line of the site's menu under «Гайды» (`kind` 'menu',
// the place N1 of the offer to advertisers, 2026-12-26) is a banner without a picture: a text, a short one for the narrow
// menu and an icon; its only page is 'menu'. The names say «spot», not «ad»: ad-blocker lists
// hide `.ad-slot` and the like, even from the site's owner.
export const SPOT_PLACES = Object.freeze(['landing', 'grids', 'backgrounds', 'guides']);
export const SPOT_ICONS = Object.freeze(['wallet', 'card', 'gamepad', 'shield', 'monitor', 'support', 'chat', 'trophy', 'star', 'zap', 'medal', 'diamond', 'target', 'heart', 'news', 'external']);
export const SPOT_LIMITS = Object.freeze({ menu: 20, short: 10, bytes: 8 * 1024 * 1024, width: 1920, minWidth: 960, minRatio: 1.8, maxRatio: 4, url: 500, alt: 160, name: 60, items: 40 });
// Before the first change the place holds the banner it started with (assets/spot).
const FIRST = Object.freeze({
  on: true, contact: 'https://t.me/m/BMIIe9ImNzUy', places: Object.fromEntries(SPOT_PLACES.map((place) => [place, true])),
  href: 'https://t.me/voidhostbot?start=u_9mx5kc', alt: 'VOIP: анонимная регистрация доменов, VPS и хостинг'
});
const asset = (name) => readFileSync(new URL(`../assets/spot/${name}`, import.meta.url));
const versionOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);
const DEVICES = ['desktop', 'phone', 'tablet'];

// An https link or nothing.
function link(value, label) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.length > SPOT_LIMITS.url) fail(400, `${label}: ссылка длиннее ${SPOT_LIMITS.url} символов.`);
  let url;
  try { url = new URL(text); } catch { fail(400, `${label}: это не ссылка.`); }
  if (url.protocol !== 'https:') fail(400, `${label}: нужна ссылка https://.`);
  return url.href;
}

// A Moscow day as «2026-12-26» ↔ its number (server/site-stats.mjs mskDay); empty: no limit.
const isoOf = (day) => (day === null || day === undefined ? '' : new Date(day * 86_400_000).toISOString().slice(0, 10));
function dayOf(value, label) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
  if (!Number.isFinite(at)) fail(400, `${label}: это не дата.`);
  return Math.floor(at / 86_400_000);
}
const COLUMNS = 'id, kind, name, short, icon, href, alt, places, enabled, starts, ends, width, height, version, created, updated, removed';

// «Срок: было без срока, стало до 31.01.2027» for «Журнал»: what an edit changed, in the words of its window.
const PLACE_NAMES = { landing: 'Главная', grids: 'Сетки', backgrounds: 'Фоны', guides: 'Гайды', menu: 'Меню' };
const dated = (day) => isoOf(day).split('-').reverse().join('.');
function changes(row, next) {
  const term = ({ starts, ends }) => [starts !== null && `с ${dated(starts)}`, ends !== null && `до ${dated(ends)}`].filter(Boolean).join(' ') || 'без срока';
  const pages = ({ places }) => places ? places.split(',').map((place) => PLACE_NAMES[place] || place).join(', ') : 'нигде';
  return [['Название', row.name, next.name], ['Коротко', row.short, next.short], ['Ссылка', row.href, next.href], ['Описание', row.alt, next.alt], ['Срок', term(row), term(next)], ['Страницы', pages(row), pages(next)]]
    .filter(([, was, now]) => was !== now).map(([name, was, now]) => `${name}: было ${was || 'пусто'}, стало ${now || 'пусто'}`).join('\n').slice(0, 600);
}

export class SiteSpot {
  constructor(store) {
    this.store = store;
    store.db.exec(`CREATE TABLE IF NOT EXISTS site_spot(id INTEGER PRIMARY KEY CHECK(id=1), settings TEXT NOT NULL, image BLOB NOT NULL, small BLOB NOT NULL,
        width INTEGER NOT NULL, height INTEGER NOT NULL, version TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS spot_items(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, href TEXT NOT NULL DEFAULT '', alt TEXT NOT NULL DEFAULT '', places TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 0, starts INTEGER, ends INTEGER, image BLOB NOT NULL, small BLOB NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, version TEXT NOT NULL,
        created INTEGER NOT NULL, updated INTEGER NOT NULL, removed INTEGER);
      CREATE TABLE IF NOT EXISTS spot_daily(day INTEGER NOT NULL, item INTEGER NOT NULL, place TEXT NOT NULL, device TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0,
        offers INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, item, place, device)) WITHOUT ROWID;`);
    const columns = new Set(store.all('PRAGMA table_info(spot_items)').map((column) => column.name));
    for (const [name, type] of [['kind', "TEXT NOT NULL DEFAULT 'banner'"], ['short', "TEXT NOT NULL DEFAULT ''"], ['icon', "TEXT NOT NULL DEFAULT ''"]]) if (!columns.has(name)) store.db.exec(`ALTER TABLE spot_items ADD COLUMN ${name} ${type}`);
    store.tx(() => {
      if (!store.get('SELECT 1 x FROM site_spot WHERE id=1')) {
        const image = asset('voip-1920.webp');
        store.run('INSERT INTO site_spot(id,settings,image,small,width,height,version,updated) VALUES(1,?,?,?,?,?,?,?)',
          JSON.stringify(FIRST), image, asset('voip-960.webp'), 1920, 800, versionOf(image), store.now());
      }
      // The one banner of the versions before becomes the first of the list, with its pages; its row stays as it was
      // (an older version of the site still reads it), and the general switch goes on as it is.
      if (store.get('SELECT 1 x FROM spot_items')) return;
      const old = { ...FIRST, ...this.settings() }, places = { ...FIRST.places, ...old.places }, now = store.now();
      store.run(`INSERT INTO spot_items(name, href, alt, places, enabled, image, small, width, height, version, created, updated)
        SELECT ?, ?, ?, ?, 1, image, small, width, height, version, ?, ? FROM site_spot WHERE id=1`,
      String(old.alt || '').split(':')[0].trim().slice(0, SPOT_LIMITS.name) || 'Баннер 1', old.href, old.alt, SPOT_PLACES.filter((place) => places[place]).join(), now, now);
      this.countOld();
    });
  }
  // What the analytics already counted belongs to the first banner.
  countOld() {
    const { store } = this;
    if (!store.get("SELECT 1 x FROM sqlite_master WHERE name='an_events'")) return;
    const first = store.get('SELECT min(id) id FROM spot_items').id;
    for (const row of store.all(`SELECT day, name, json_extract(props, '$.place') place, json_extract(props, '$.target') target, device, count(*) n FROM an_events
      WHERE name IN ('spot.view','spot.click') GROUP BY day, name, place, target, device`)) this.add(row.day, first, row.place, row.device, row.name === 'spot.view' ? 'views' : row.target === 'offer' ? 'offers' : 'clicks', row.n);
  }
  settings() { const saved = JSON.parse(this.store.get('SELECT settings FROM site_spot WHERE id=1').settings); return { ...saved, on: saved.on !== false, contact: saved.contact ?? FIRST.contact }; }
  items({ removed = false } = {}) { return this.store.all(`SELECT ${COLUMNS} FROM spot_items${removed ? '' : ' WHERE removed IS NULL'} ORDER BY id`); }
  item(id) { const row = this.store.get(`SELECT ${COLUMNS} FROM spot_items WHERE id=?`, id); return row || fail(404, 'Этого баннера нет.'); }
  // off (its switch), none (no pages), soon, over (its days) or live.
  state(row, today = mskDay(this.store.now())) {
    return !row.enabled ? 'off' : !row.places ? 'none' : row.starts !== null && today < row.starts ? 'soon' : row.ends !== null && today > row.ends ? 'over' : 'live';
  }
  shown(row) {
    if (row.kind === 'menu') return { id: row.id, kind: 'menu', name: row.name, short: row.short || row.name.slice(0, SPOT_LIMITS.short), icon: row.icon, shape: ICONS[row.icon], href: row.href, places: ['menu'] };
    return { id: row.id, image: `/api/catalog/spot/${row.version}.webp`, small: `/api/catalog/spot/${row.version}-960.webp`, width: row.width, height: row.height, href: row.href, alt: row.alt, places: row.places ? row.places.split(',') : [] };
  }

  // What the pages draw: the banners that run today. `tag` changes with the answer, for the ETag.
  public() {
    const { on, contact } = this.settings(), today = mskDay(this.store.now());
    const body = { contact, items: on ? this.items().filter((row) => this.state(row, today) === 'live').map((row) => this.shown(row)) : [] };
    return { tag: versionOf(JSON.stringify(body)), body };
  }
  // The admin panel: every banner, the ones that wait and the ones that are over too.
  admin() {
    const { on, contact } = this.settings(), today = mskDay(this.store.now());
    return { on, contact, limits: SPOT_LIMITS, icons: SPOT_ICONS, today: isoOf(today), items: this.items().map((row) => ({ ...this.shown(row), kind: row.kind, name: row.name, ...(row.kind === 'menu' ? { short: row.short } : {}), on: !!row.enabled, from: isoOf(row.starts), to: isoOf(row.ends), state: this.state(row, today), created: row.created })) };
  }
  // The banner's file: `small` for the half-size copy; null when that version is gone.
  file(version, small) {
    const row = this.store.get(`SELECT ${small ? 'small' : 'image'} bytes FROM spot_items WHERE version=?`, version);
    return row ? Buffer.from(row.bytes) : null;
  }
  // The general switch and «Здесь может быть ваша реклама»; recorded in «Журнал», as every change here.
  update(input, actor = null) {
    const now = this.settings();
    const next = { ...now, on: typeof input.on === 'boolean' ? input.on : now.on, contact: 'contact' in input ? link(input.contact, '«Здесь может быть ваша реклама»') : now.contact };
    this.store.run('UPDATE site_spot SET settings=?, updated=? WHERE id=1', JSON.stringify(next), this.store.now());
    this.store.audit('spot:site', next.on !== now.on ? (next.on ? 'spot-on' : 'spot-off') : 'spot-settings', actor);
    return this.admin();
  }
  // A new banner begins with its picture, switched off, until its link and pages are set. → { ...admin(), added }
  async addItem(bytes, name, actor = null) {
    if (this.items().length >= SPOT_LIMITS.items) fail(400, `Больше ${SPOT_LIMITS.items} баннеров не держим: удали старые.`);
    const picture = await encodePicture(bytes), now = this.store.now();
    const { lastInsertRowid } = this.store.run('INSERT INTO spot_items(name, image, small, width, height, version, created, updated) VALUES(?,?,?,?,?,?,?,?)',
      cleanName(name) || 'Новый баннер', picture.large, picture.small, picture.width, picture.height, picture.version, now, now);
    this.store.audit(`spot:${lastInsertRowid}`, 'spot-add', actor);
    return { ...this.admin(), added: Number(lastInsertRowid) };
  }
  // A new line of the menu: it has no picture, so it comes with everything at once.
  addMenu(input, actor = null) {
    if (this.items().length >= SPOT_LIMITS.items) fail(400, `Больше ${SPOT_LIMITS.items} мест не держим: удали старые.`);
    return this.store.tx(() => {
      const now = this.store.now(), none = Buffer.alloc(0);
      const added = Number(this.store.run("INSERT INTO spot_items(kind, name, places, image, small, width, height, version, created, updated) VALUES('menu', '', 'menu', ?, ?, 0, 0, '', ?, ?)", none, none, now, now).lastInsertRowid);
      this.updateItem(added, { on: true, icon: SPOT_ICONS[0], ...input, removed: false }, actor, 'spot-add');
      return { ...this.admin(), added };
    });
  }
  updateItem(id, input, actor = null, action = '') {
    const row = this.item(id), menu = row.kind === 'menu';
    const next = {
      name: 'name' in input || (menu && !row.name) ? cleanName(input.name, menu ? SPOT_LIMITS.menu : SPOT_LIMITS.name) || fail(400, menu ? 'Напиши текст пункта: его видно в меню.' : 'Назови баннер: так его проще найти в списке и статистике.') : row.name,
      short: menu && 'short' in input ? cleanName(input.short, SPOT_LIMITS.short) : row.short,
      icon: menu && 'icon' in input ? (SPOT_ICONS.includes(input.icon) ? input.icon : fail(400, 'Такой иконки нет.')) : row.icon,
      href: 'href' in input || (menu && !row.href) ? link(input.href, menu ? 'Ссылка пункта' : 'Ссылка баннера') || (menu ? fail(400, 'Укажи ссылку: без неё пункту меню некуда вести.') : '') : row.href,
      alt: 'alt' in input ? String(input.alt ?? '').trim().slice(0, SPOT_LIMITS.alt) : row.alt,
      places: !menu && Array.isArray(input.places) ? SPOT_PLACES.filter((place) => input.places.includes(place)).join() : row.places,
      enabled: typeof input.on === 'boolean' ? Number(input.on) : row.enabled,
      starts: 'from' in input ? dayOf(input.from, 'Начало показа') : row.starts,
      ends: 'to' in input ? dayOf(input.to, 'Конец показа') : row.ends,
      removed: typeof input.removed === 'boolean' ? (input.removed ? this.store.now() : null) : row.removed
    };
    if (next.starts !== null && next.ends !== null && next.ends < next.starts) fail(400, 'Конец показа раньше начала.');
    this.store.run('UPDATE spot_items SET name=?, short=?, icon=?, href=?, alt=?, places=?, enabled=?, starts=?, ends=?, removed=?, updated=? WHERE id=?',
      next.name, next.short, next.icon, next.href, next.alt, next.places, next.enabled, next.starts, next.ends, next.removed, this.store.now(), id);
    this.store.audit(`spot:${id}`, action || (!!next.removed !== !!row.removed ? (next.removed ? 'spot-remove' : 'spot-restore') : next.enabled !== row.enabled ? (next.enabled ? 'spot-start' : 'spot-stop') : 'spot-edit'), actor, action ? '' : changes(row, next));
    return this.admin();
  }
  async setPicture(id, bytes, actor = null) {
    if (this.item(id).kind === 'menu') fail(400, 'У пункта меню нет картинки, только иконка.');
    const picture = await encodePicture(bytes);
    this.store.run('UPDATE spot_items SET image=?, small=?, width=?, height=?, version=?, updated=? WHERE id=?', picture.large, picture.small, picture.width, picture.height, picture.version, this.store.now(), id);
    this.store.audit(`spot:${id}`, 'spot-banner', actor);
    return this.admin();
  }

  // ——— The numbers. server/analytics.mjs hands over every spot.view and spot.click it keeps; a page from before the
  // list (no `item`) means the first banner.
  count(name, { place, item, target } = {}, device = '', day = mskDay(this.store.now())) {
    const id = item ?? this.store.get('SELECT min(id) id FROM spot_items')?.id;
    const kind = this.store.get('SELECT kind FROM spot_items WHERE id=?', id)?.kind;
    if (!kind || (kind === 'menu') !== (place === 'menu')) return;
    this.add(day, id, place, device, name === 'spot.view' ? 'views' : target === 'offer' ? 'offers' : 'clicks', 1);
  }
  add(day, item, place, device, column, n) {
    if (place !== 'menu' && !SPOT_PLACES.includes(place)) return;
    this.store.run(`INSERT INTO spot_daily(day, item, place, device, ${column}) VALUES(?,?,?,?,?) ON CONFLICT(day, item, place, device) DO UPDATE SET ${column}=${column}+excluded.${column}`,
      day, item, place, DEVICES.includes(device) ? device : 'desktop', n);
  }
  // `p`: a period (server/analytics-math.mjs periodOf); `item`: one banner only. Banners taken away stay in the
  // list while the period has their numbers.
  stats(p, { item = 0 } = {}) {
    const only = item ? ' AND item=?' : '', args = item ? [item] : [], sums = 'sum(views) views, sum(clicks) clicks, sum(offers) offers';
    const total = (from, to) => { const row = this.store.get(`SELECT ${sums} FROM spot_daily WHERE day BETWEEN ? AND ?${only}`, from, to, ...args); return { views: row.views || 0, clicks: row.clicks || 0, offers: row.offers || 0 }; };
    const by = (column) => this.store.all(`SELECT ${column} key, ${sums} FROM spot_daily WHERE day BETWEEN ? AND ?${only} GROUP BY ${column} ORDER BY sum(views) DESC`, p.from, p.to, ...args);
    const days = Array.from({ length: p.span }, (_, i) => p.from + i), daily = new Map(by('day').map((row) => [row.key, row]));
    const series = (rows, column) => days.map((day) => rows.get(day)?.[column] || 0);
    const names = new Map(this.items({ removed: true }).map((row) => [row.id, row])), perItem = new Map();
    for (const row of this.store.all('SELECT item, day, sum(views) views, sum(clicks) clicks FROM spot_daily WHERE day BETWEEN ? AND ? GROUP BY item, day', p.from, p.to)) {
      if (!perItem.has(row.item)) perItem.set(row.item, new Map());
      perItem.get(row.item).set(row.day, row);
    }
    const ids = [...names.values()].filter((row) => !row.removed || perItem.has(row.id)).map((row) => row.id);
    return { from: p.from, to: p.to, span: p.span, prevFrom: p.prevFrom, prevTo: p.prevTo, days, item: item || null, now: total(p.from, p.to), before: total(p.prevFrom, p.prevTo),
      series: { views: series(daily, 'views'), clicks: series(daily, 'clicks') },
      items: ids.map((id) => { const rows = perItem.get(id) || new Map(), sum = (column) => [...rows.values()].reduce((n, row) => n + row[column], 0);
        return { id, kind: names.get(id).kind, name: names.get(id).name, removed: !!names.get(id).removed, views: sum('views'), clicks: sum('clicks'), daily: { views: series(rows, 'views'), clicks: series(rows, 'clicks') } }; }),
      places: by('place'), devices: by('device'), since: this.store.get('SELECT min(day) day FROM spot_daily').day };
  }
}

const cleanName = (value, max = SPOT_LIMITS.name) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

// A banner's picture: PNG, JPEG, WebP or GIF (its first frame), from 960 px wide, from 1.8 : 1 to 4 : 1.
async function encodePicture(bytes) {
  if (!bytes?.length) fail(400, 'Выбери картинку.');
  if (bytes.length > SPOT_LIMITS.bytes) fail(413, 'Картинка больше 8 МБ.');
  let image;
  try { image = await loadImage(Buffer.from(bytes)); } catch { fail(415, 'Это не картинка PNG, JPEG, WebP или GIF.'); }
  const { width, height } = image;
  if (!width || !height || width * height > 40_000_000) fail(415, 'Картинка слишком большая.');
  if (width < SPOT_LIMITS.minWidth) fail(400, `Баннер ${width} px в ширину, нужно от ${SPOT_LIMITS.minWidth} px (лучше 1920 × 800).`);
  const ratio = width / height;
  if (ratio < SPOT_LIMITS.minRatio || ratio > SPOT_LIMITS.maxRatio)
    fail(400, `Пропорции ${width} × ${height} не подходят: нужен широкий баннер, от 1,8 : 1 до 4 : 1 (лучше 1920 × 800, 2,4 : 1).`);
  const encode = async (w) => {
    const h = Math.round(w / ratio), canvas = createCanvas(w, h), ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, w, h);
    return canvas.encode('webp', 86);
  };
  const w = Math.min(width, SPOT_LIMITS.width), large = await encode(w), small = await encode(Math.min(w, 960));
  return { large, small, width: w, height: Math.round(w / ratio), version: versionOf(large) };
}
