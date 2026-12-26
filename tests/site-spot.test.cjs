const { tempMedia } = require('./temp-media.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

// «Реклама» (server/site-spot.mjs): the pages read the banners from GET /spot; only admins change them.
test('the advertising places: several banners with their pages, days and numbers', async (t) => {
  const [{ CatalogStore }, { createCatalogAPI }, { createCanvas }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs'), import('@napi-rs/canvas')]);
  const store = new CatalogStore(':memory:', 'test-spot');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-spot', admins: new Set(['900000099']), database: ':memory:', media: tempMedia() };
  const { server, accounts } = createCatalogAPI(config, { store }); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); store.close(); });
  const signIn = (id) => { const r = accounts.begin(`ip-${id}`, `b-${id}`); accounts.candidate(r.id, { id: Number(id), first_name: `U${id}`, is_bot: false }); accounts.approve(r.id, Number(id), true); return accounts.finish(r.id, r.verifier, id).session; };
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  const call = async (path, session, { method = 'GET', body, raw } = {}) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', Origin: config.origin, Cookie: session ? `gs_account=${session}` : '' },
      ...(raw ? { body: raw } : body ? { body: JSON.stringify(body) } : {}) });
    const type = response.headers.get('content-type') || '';
    return { status: response.status, headers: response.headers, body: type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer()) };
  };
  const admin = signIn('900000099'), mod = signIn('1301'), user = signIn('1302');
  await call('/admin/users/1301/moderator', admin, { method: 'POST', body: { on: true } });

  const file = (url) => url.replace('/api/catalog', '');
  const png = (w, h, color = '#c4b5ed') => { const canvas = createCanvas(w, h), ctx = canvas.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); return canvas.toBuffer('image/png'); };
  const patch = (id, body, who = admin) => call(`/admin/spot/items/${id}`, who, { method: 'PATCH', body });

  // The banner the place started with, on every page, with its links; its name in the panel is not told to the pages.
  const first = await call('/spot'), [one] = first.body.items;
  assert.equal(first.body.items.length, 1);
  assert.deepEqual(one.places, ['landing', 'grids', 'backgrounds', 'guides']);
  assert.equal(one.href, 'https://t.me/voidhostbot?start=u_9mx5kc');
  assert.equal(first.body.contact, 'https://t.me/m/BMIIe9ImNzUy');
  assert.deepEqual([one.width, one.height, 'name' in one], [1920, 800, false]);
  const picture = await call(file(one.image));
  assert.equal(picture.headers.get('content-type'), 'image/webp');
  assert.match(picture.headers.get('cache-control'), /immutable/);
  assert.equal((await call(file(one.small))).status, 200);
  // Unchanged: 304 by its ETag.
  const again = await fetch(`${base}/spot`, { headers: { 'If-None-Match': first.headers.get('etag') } });
  assert.equal(again.status, 304);

  // Only admins: not a moderator, not a user, not a guest.
  for (const session of [mod, user, null]) for (const [path, options] of [['/admin/spot'], ['/admin/spot', { method: 'PATCH', body: { on: false } }], ['/admin/spot/stats'], ['/admin/spot/items', { method: 'POST', raw: png(1920, 800) }],
    [`/admin/spot/items/${one.id}`, { method: 'PATCH', body: { on: false } }], [`/admin/spot/items/${one.id}/picture`, { method: 'PUT', raw: png(1920, 800) }]])
    assert.ok([401, 403].includes((await call(path, session, options)).status), path);

  // The general switch keeps the banners as they are set.
  await call('/admin/spot', admin, { method: 'PATCH', body: { on: false } });
  assert.deepEqual((await call('/spot')).body.items, []);
  const back = (await call('/admin/spot', admin, { method: 'PATCH', body: { on: true } })).body;
  assert.deepEqual([back.on, back.items[0].on, back.items[0].state], [true, true, 'live']);

  // Links: https only; empty takes the link away.
  assert.equal((await patch(one.id, { href: 'http://example.com' })).status, 400);
  assert.equal((await patch(one.id, { href: 'javascript:alert(1)' })).status, 400);
  assert.equal((await patch(one.id, { name: '  ' })).status, 400);
  assert.equal((await patch(999, { name: 'Нет' })).status, 404);
  const changed = (await patch(one.id, { href: 'https://example.com/a?b=1', alt: 'Пример', name: 'Первый', places: ['guides', 'landing', 'nowhere'] })).body.items[0];
  assert.deepEqual([changed.href, changed.alt, changed.name, changed.places], ['https://example.com/a?b=1', 'Пример', 'Первый', ['landing', 'guides']]);
  assert.equal((await call('/admin/spot', admin, { method: 'PATCH', body: { contact: '' } })).body.contact, '');

  // A new banner: wide enough and wide in shape; off until it is switched on.
  const add = (raw, name = 'Второй') => call(`/admin/spot/items?name=${encodeURIComponent(name)}`, admin, { method: 'POST', raw });
  assert.equal((await add(png(1000, 1000))).status, 400, 'square');
  assert.equal((await add(png(600, 250))).status, 400, 'too small');
  assert.equal((await add(Buffer.from('not a picture'))).status, 415);
  const second = await add(png(2400, 1000)), two = second.body.added;
  assert.equal(second.status, 201);
  assert.deepEqual([second.body.items[1].name, second.body.items[1].state, second.body.items[1].width, second.body.items[1].height], ['Второй', 'off', 1920, 800]);
  assert.equal((await call('/spot')).body.items.length, 1);
  assert.equal((await patch(two, { on: true })).body.items[1].state, 'none', 'on no page');
  await patch(two, { places: ['landing', 'grids'], href: 'https://example.org/' });
  assert.deepEqual((await call('/spot')).body.items.map((item) => [item.id, item.places]), [[one.id, ['landing', 'guides']], [two, ['landing', 'grids']]]);

  // Its days, the last one included; the wrong way round is refused.
  const today = (await call('/admin/spot', admin)).body.today, day = (n) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
  const stateFor = async (from, to) => (await patch(two, { from, to })).body.items[1].state;
  assert.equal(await stateFor(day(1), ''), 'soon'); assert.equal((await call('/spot')).body.items.length, 1);
  assert.equal(await stateFor(day(-3), day(-1)), 'over'); assert.equal(await stateFor(day(-3), day(0)), 'live');
  assert.equal((await patch(two, { from: day(2), to: day(1) })).status, 400);
  assert.equal((await patch(two, { from: 'завтра' })).status, 400);
  assert.equal(await stateFor('', ''), 'live');

  // Another picture: the old file is gone.
  const before = (await call('/spot')).body.items[1];
  await call(`/admin/spot/items/${two}/picture`, admin, { method: 'PUT', raw: png(1920, 700, '#3987e5') });
  const after = (await call('/spot')).body.items[1];
  assert.notEqual(after.image, before.image); assert.equal(after.height, 700);
  assert.equal((await call(file(before.image))).status, 404);
  assert.equal((await call(file(after.image))).body.subarray(8, 12).toString(), 'WEBP');

  // The numbers: by banner, page and device; an event without a banner (a page open since before) is the first one's.
  const collect = (letter, agent, events) => fetch(`${base}/collect`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.origin, 'User-Agent': agent },
    body: JSON.stringify({ s: letter.repeat(22), v: letter.repeat(22), p: 'home', c: {}, e: events.map((event) => [...event, 0]) }) });
  const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari';
  await collect('A', PC, [['spot.view', { place: 'landing', item: one.id }], ['spot.click', { place: 'landing', item: one.id, target: 'banner' }], ['spot.view', { place: 'guides' }], ['spot.click', { place: 'guides', item: one.id, target: 'offer' }]]);
  await collect('B', PHONE, [['spot.view', { place: 'landing', item: two }], ['spot.view', { place: 'nowhere', item: two }], ['spot.view', { place: 'landing', item: 777 }]]);
  const stats = (await call('/admin/spot/stats?days=7', admin)).body;
  assert.deepEqual(stats.now, { views: 3, clicks: 1, offers: 1 });
  assert.deepEqual(stats.items.map(({ id, views, clicks }) => [id, views, clicks]), [[one.id, 2, 1], [two, 1, 0]]);
  assert.deepEqual([stats.days.length, stats.series.views.at(-1), stats.series.clicks.at(-1), stats.items[0].daily.views.at(-1)], [7, 3, 1, 2]);
  assert.deepEqual(stats.places.map(({ key, views }) => [key, views]), [['landing', 2], ['guides', 1]]);
  assert.deepEqual(stats.devices.map(({ key, views }) => [key, views]), [['desktop', 2], ['phone', 1]]);
  assert.deepEqual((await call(`/admin/spot/stats?days=7&item=${two}`, admin)).body.now, { views: 1, clicks: 0, offers: 0 });

  // Taken away: off the site and the list, its numbers stay; it can come back.
  assert.equal((await patch(two, { removed: true })).body.items.length, 1);
  assert.equal((await call('/spot')).body.items.length, 1);
  assert.equal((await call('/admin/spot/stats?days=7', admin)).body.items.find((item) => item.id === two).removed, true);
  assert.equal((await patch(two, { removed: false })).body.items.length, 2);

  // «Журнал» names every change, and the banner.
  const journal = (await call('/admin/journal', admin)).body.items.filter((item) => item.kind === 'spot');
  assert.deepEqual(journal.slice(0, 2).map((item) => [item.label, item.title]), [['Баннер возвращён', 'Второй'], ['Баннер удалён', 'Второй']]);
  for (const label of ['Новая картинка', 'Баннер изменён', 'Баннер включён', 'Баннер добавлен', 'Реклама включена', 'Реклама скрыта', 'Настройки изменены']) assert.ok(journal.some((item) => item.label === label), label);
});

// The line in the site's menu under «Гайды»: a banner without a picture, with numbers of its own.
test('the advertising line of the menu: its text, icon and link, its switch and numbers', async (t) => {
  const [{ CatalogStore }, { SiteSpot, SPOT_ICONS }, { adminJournal }, { ICONS }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/site-spot.mjs'), import('../server/admin-journal.mjs'), import('../scripts/icons.mjs')]);
  const store = new CatalogStore(':memory:', 'test-spot-menu'); t.after(() => store.close());
  const spot = new SiteSpot(store), actor = JSON.stringify({ id: '1', name: 'Админ' }), bad = (input, status = 400) => assert.throws(() => spot.addMenu(input, actor), (error) => error.status === status);
  for (const name of SPOT_ICONS) assert.ok(ICONS[name], name);
  bad({ name: 'Пополнение Steam' }); bad({ name: 'Пополнение Steam', href: 'http://example.com' }); bad({ href: 'https://example.com' }); bad({ name: 'Steam', href: 'https://example.com', icon: 'nothing' });
  assert.equal(spot.items().length, 1, 'a refused line leaves nothing');

  const { added, items } = spot.addMenu({ name: 'Пополнение Steam', short: 'Steam', icon: 'wallet', href: 'https://example.com/steam' }, actor), line = items.find((item) => item.id === added);
  assert.deepEqual([line.kind, line.on, line.state, line.places, items[0].kind], ['menu', true, 'live', ['menu'], 'banner']);
  const shown = () => spot.public().body.items.filter((item) => item.kind === 'menu');
  assert.deepEqual(shown(), [{ id: added, kind: 'menu', name: 'Пополнение Steam', short: 'Steam', icon: 'wallet', shape: ICONS.wallet, href: 'https://example.com/steam', places: ['menu'] }]);
  // Its place is the menu only; the text is cut to what the menu holds; the link cannot be taken away.
  assert.deepEqual(spot.updateItem(added, { places: ['landing'], name: 'Очень длинный текст для меню', short: '' }, actor).items[1].places, ['menu']);
  assert.equal(shown()[0].name.length <= 20, true); assert.equal(shown()[0].short, 'Очень длин');
  assert.throws(() => spot.updateItem(added, { href: '' }, actor), { status: 400 });
  await assert.rejects(spot.setPicture(added, Buffer.from('x'), actor), { status: 400 });

  spot.count('spot.view', { place: 'menu', item: added }, 'desktop'); spot.count('spot.click', { place: 'menu', item: added, target: 'banner' }, 'phone');
  spot.count('spot.view', { place: 'landing', item: added }); spot.count('spot.view', { place: 'menu', item: 1 });
  assert.deepEqual(store.all('SELECT item, place, device, views, clicks FROM spot_daily ORDER BY device').map((row) => ({ ...row })),
    [{ item: added, place: 'menu', device: 'desktop', views: 1, clicks: 0 }, { item: added, place: 'menu', device: 'phone', views: 0, clicks: 1 }]);

  spot.updateItem(added, { on: false }, actor); assert.equal(shown().length, 0);
  spot.updateItem(added, { on: true }, actor); spot.update({ on: false }, actor); assert.equal(shown().length, 0, 'the general switch');
  assert.deepEqual(adminJournal(store).items.map((item) => item.label).filter((label) => label.startsWith('Пункт')), ['Пункт меню включён', 'Пункт меню выключен', 'Пункт меню изменён', 'Пункт меню добавлен']);
});

// The one banner of the versions before (one row, the pages as switches) becomes the first of the list.
test('the advertising place: the banner set before the list keeps its picture, links, pages and numbers', async (t) => {
  const [{ CatalogStore }, { SiteSpot }, { SiteStats, mskDay }, { Analytics }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/site-spot.mjs'), import('../server/site-stats.mjs'), import('../server/analytics.mjs')]);
  const store = new CatalogStore(':memory:', 'test-spot-old'); t.after(() => store.close());
  store.db.exec('CREATE TABLE site_spot(id INTEGER PRIMARY KEY CHECK(id=1), settings TEXT NOT NULL, image BLOB NOT NULL, small BLOB NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, version TEXT NOT NULL, updated INTEGER NOT NULL)');
  store.run('INSERT INTO site_spot VALUES(1,?,?,?,1920,800,?,?)', JSON.stringify({ on: false, places: { landing: true, grids: false, backgrounds: false, guides: true }, href: 'https://example.com/', contact: 'https://example.com/me', alt: 'VOID: хостинг' }), Buffer.from('big'), Buffer.from('small'), 'abcabcabcabc', 5);
  new Analytics(store, new SiteStats(store), { timers: false });
  const day = mskDay(store.now()), event = (name, props) => store.run('INSERT INTO an_events(at, day, name, props, device) VALUES(?,?,?,?,?)', store.now(), day, name, JSON.stringify(props), 'desktop');
  event('spot.view', { place: 'landing' }); event('spot.view', { place: 'landing' }); event('spot.click', { place: 'landing', target: 'banner' });
  const spot = new SiteSpot(store), { on, contact, items: [item] } = spot.admin();
  assert.deepEqual([on, contact, item.name, item.on, item.places, item.href], [false, 'https://example.com/me', 'VOID', true, ['landing', 'guides'], 'https://example.com/']);
  assert.deepEqual(spot.public().body.items, [], 'hidden stays hidden');
  assert.equal(spot.file('abcabcabcabc', true).toString(), 'small');
  assert.deepEqual(store.all('SELECT views, clicks FROM spot_daily').map((row) => ({ ...row })), [{ views: 2, clicks: 1 }]);
  assert.equal(new SiteSpot(store).items().length, 1, 'once');
});
