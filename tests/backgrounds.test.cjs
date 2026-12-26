const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { proof } = require('./captcha-helper.cjs');

const hasFFmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
// The colour turns, so the video moves: a still picture is not taken (stillVideo).
const webm = (size, seconds = 2, color = '0x6040a0', still = false) => new Uint8Array(spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=${size}:r=30:d=${seconds}${still ? '' : ',hue=H=t*2'}`,
  '-c:v', 'libvpx-vp9', '-b:v', '200k', '-deadline', 'realtime', '-cpu-used', '8', '-an', '-f', 'webm', '-'], { maxBuffer: 5e7 }).stdout);

test('shared backgrounds: captcha, ffprobe-checked upload, moderation, gallery, ranged video, limits', { skip: !hasFFmpeg && 'ffmpeg is not installed' }, async t => {
  const [{ CatalogStore }, { createCatalogAPI }, { packBackgroundUpload }, { TelegramQueue }, { createCanvas }] = await Promise.all([
    import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs'), import('../scripts/background-document.mjs'), import('../server/catalog-telegram-store.mjs'), import('@napi-rs/canvas')]);
  const media = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-'));
  const store = new CatalogStore(':memory:', 'test-backgrounds');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-backgrounds', admins: new Set(['1253427']), database: ':memory:', media };
  const { server, accounts } = createCatalogAPI(config, { store }); server.keepAliveTimeout = 120_000; // webm() blocks this process: on a busy machine longer than Node's 5 s, and the kept connection died under the next request
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); store.close(); rmSync(media, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  let cookie = '';
  async function call(path, method = 'GET', body, headers = {}) {
    const response = await fetch(base + path, { method, headers: { Origin: config.origin, Cookie: cookie, ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(body ? { body: body instanceof Uint8Array ? body : JSON.stringify(body) } : {}) });
    for (const set of response.headers.getSetCookie()) { const name = set.split('=')[0]; cookie = cookie.split('; ').filter(value => value && !value.startsWith(name + '=')).concat(set.split(';')[0]).join('; '); }
    const type = response.headers.get('content-type') || '';
    return { status: response.status, headers: response.headers, body: type.startsWith('application/json') ? await response.json() : new Uint8Array(await response.arrayBuffer()) };
  }
  const poster = new Uint8Array(await createCanvas(320, 180).encode('jpeg', 80));
  const video = webm('1920x1080');
  const meta = (extra = {}) => ({ title: 'Лес', author: 'тест', tags: ['Природа', 'Космос'], aspect: '16:9', ...extra });
  const upload = async (m, v = video) => call('/backgrounds', 'POST', packBackgroundUpload({ ...m, captcha: await proof(call, 'background') }, poster, v), { 'Content-Type': 'application/octet-stream' });

  assert.ok((await call('/config')).body.backgroundTags.includes('Аниме'));
  assert.equal((await call('/backgrounds', 'POST', packBackgroundUpload(meta(), poster, video), { 'Content-Type': 'application/octet-stream' })).status, 400, 'no captcha');
  assert.equal((await upload(meta({ tags: ['Нет такого'] }))).status, 400);
  assert.equal((await upload(meta({ tags: ['Аниме', 'Игры', 'Мемы', 'Космос'] }))).status, 400, 'at most three tags');
  const wrong = await upload(meta(), webm('640x360'));
  assert.equal(wrong.status, 415); assert.match(wrong.body.error, /640×360.*1920×1080/);
  // A still picture made into a video (2026-10-16): not taken.
  const still = await upload(meta(), webm('1920x1080', 2, '0x6040a0', true));
  assert.equal(still.status, 415); assert.match(still.body.error, /Картинки в мастерскую не публикуем/);
  const sent = await upload(meta());
  assert.equal(sent.status, 201); assert.equal(sent.body.status, 'pending');
  const id = sent.body.id;
  assert.equal((await call('/backgrounds')).body.total, 0, 'pending ones are not public');
  assert.equal((await call(`/backgrounds/${id}/video.webm`)).status, 404);
  assert.equal((await call(`/backgrounds/${id}`)).status, 404, 'a pending one is not found by id either');
  // The author follows the moderation with the token from the answer.
  assert.match(sent.body.token, /^[a-f0-9]{32}$/);
  const status = async (token = sent.body.token) => call(`/backgrounds/${id}/status?token=${token}`);
  assert.deepEqual((await status()).body, { id, status: 'pending', reason: '' });
  assert.equal((await status('0'.repeat(32))).status, 404, 'a wrong token tells nothing');
  assert.equal((await upload(meta())).status, 409, 'the same video twice');

  // The Telegram topic gets a card; approving it there publishes the background.
  const { CatalogBackgrounds } = await import('../server/catalog-backgrounds.mjs');
  const queue = new TelegramQueue(store, { backgrounds: new CatalogBackgrounds(store, { dir: media }) });
  queue.sync();
  const card = store.get("SELECT * FROM telegram_reviews WHERE kind='background'");
  assert.equal(card.revision, id); assert.equal(JSON.parse(card.summary).aspect, '16:9');
  queue.decide(card.id, 'approve', { id: '1253427', name: 'admin' });

  assert.equal((await status()).body.status, 'approved');
  const list = (await call('/backgrounds')).body;
  assert.equal(list.total, 1); assert.deepEqual([list.items[0].title, list.items[0].aspect, list.items[0].tags], ['Лес', '16:9', ['Космос', 'Природа']]);
  assert.ok(list.items[0].seconds > 1.5 && list.items[0].seconds < 2.5);
  assert.deepEqual((({ title, aspect }) => ({ title, aspect }))((await call(`/backgrounds/${id}`)).body), { title: 'Лес', aspect: '16:9' });
  assert.deepEqual((await call(`/backgrounds/${id}/around`)).body, { own: [], similar: [], total: 0 }, 'its page: a guest\'s only background has nothing beside it');
  assert.equal((await call('/backgrounds/999/around')).status, 404);
  const full = await call(`/backgrounds/${id}/video.webm`);
  assert.equal(full.status, 200); assert.equal(full.body.length, video.length); assert.match(full.headers.get('cache-control'), /immutable/);
  const part = await call(`/backgrounds/${id}/video.webm`, 'GET', null, { Range: 'bytes=10-99' });
  assert.equal(part.status, 206); assert.equal(part.body.length, 90); assert.deepEqual([...part.body], [...video.subarray(10, 100)]);
  const cover = await call(`/backgrounds/${id}/poster.jpg`);
  assert.equal(cover.status, 200); assert.equal(cover.headers.get('content-type'), 'image/jpeg');
  // Validators (2026-10-04): without them Chrome kept no ranged part and downloaded the video on every hover.
  const tag = full.headers.get('etag');
  assert.ok(tag && full.headers.get('last-modified'));
  assert.equal((await call(`/backgrounds/${id}/video.webm`, 'GET', null, { 'If-None-Match': tag })).status, 304);
  assert.equal((await call(`/backgrounds/${id}/video.webm`, 'GET', null, { Range: 'bytes=10-99', 'If-Range': tag })).status, 206);
  assert.equal((await call(`/backgrounds/${id}/video.webm`, 'GET', null, { Range: 'bytes=10-99', 'If-Range': '"old"' })).status, 200, 'a stale If-Range gets the whole file');
  // A media file sets no cookie, even for a browser without one.
  const bare = await fetch(`${base}/backgrounds/${id}/poster.jpg`);
  assert.equal(bare.status, 200); assert.deepEqual(bare.headers.getSetCookie(), []);
  // The light hover copy (PREVIEW) is made after the submission; until then the full video stands in, revalidated.
  const { PREVIEW } = await import('../server/catalog-backgrounds.mjs');
  const copy = join(media, `${id}.preview.webm`);
  for (let i = 0; i < 100 && !existsSync(copy); i++) await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(existsSync(copy), 'the hover copy is made after the submission');
  const listed = (await call('/backgrounds')).body.items[0].preview;
  assert.match(listed, /^[0-9a-z]+$/, 'the list gives the copy\'s version');
  const light = await call(`/backgrounds/${id}/preview.webm?v=${listed}`);
  assert.equal(light.status, 200); assert.match(light.headers.get('cache-control'), /immutable/); assert.ok(light.body.length < video.length);
  const probe = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height,codec_name', '-of', 'json', copy]).stdout.toString()).streams[0];
  assert.deepEqual([probe.codec_name, probe.width, probe.height], ['vp9', PREVIEW.width, 360]);
  rmSync(copy);
  assert.equal((await call('/backgrounds')).body.items[0].preview, null, 'no copy: the card plays the full video');
  assert.equal((await call(`/backgrounds/${id}/preview.webm`)).status, 404);
  assert.equal(await new CatalogBackgrounds(store, { dir: media }).previewMissing(), 1);
  assert.ok(existsSync(copy));
  assert.equal((await call('/backgrounds?tag=Аниме')).body.total, 0);
  assert.equal((await call('/backgrounds?tag=Космос')).body.total, 1);
  assert.equal((await call('/backgrounds?tag=Нет')).status, 400);
  assert.equal((await call(`/backgrounds?q=${encodeURIComponent('лЕс')}`)).body.total, 1, 'search ignores case');
  assert.equal((await call('/backgrounds?q=тест')).body.total, 1, 'and finds the author');
  assert.equal((await call('/backgrounds?q=100%')).body.total, 0);
  // The screen filter: its own list, and how many there are for every screen (for the filter's counts).
  assert.deepEqual(list.aspects, { '16:9': 1 });
  assert.equal((await call(`/backgrounds?aspect=${encodeURIComponent('16:9')}`)).body.total, 1);
  const wide = (await call(`/backgrounds?aspect=${encodeURIComponent('21:9')}&tag=${encodeURIComponent('Космос')}`)).body;
  assert.equal(wide.total, 0); assert.deepEqual(wide.aspects, { '16:9': 1 }, 'the counts leave the chosen screen out');
  assert.deepEqual((await call(`/backgrounds?aspect=${encodeURIComponent('16:9')}&tag=${encodeURIComponent('Аниме')}`)).body.aspects, {}, '…but not the tag');
  assert.equal((await call('/backgrounds?aspect=5:4')).status, 400);

  // Guests: three a day (the rejected upload above did not count).
  assert.equal((await upload(meta({ title: 'Два' }), webm('1920x1080', 2, '0x204060'))).status, 201);
  assert.equal((await upload(meta({ title: 'Три' }), webm('1920x1080', 2, '0x602040'))).status, 201);
  const limited = await upload(meta({ title: 'Четыре' }), webm('1920x1080', 2, '0x406020'));
  assert.equal(limited.status, 429); assert.equal(limited.body.code, 'background_guest_limit');

  // Admins moderate on the site; others are refused.
  assert.equal((await call('/admin/backgrounds')).status, 401);
  const login = accounts.begin('ip', 'browser'); accounts.candidate(login.id, { id: 1253427, first_name: 'A', is_bot: false }); accounts.approve(login.id, 1253427, true);
  cookie += `; gs_account=${accounts.finish(login.id, login.verifier, '1253427').session}`;
  const pending = (await call('/admin/backgrounds')).body;
  assert.equal(pending.counts.pending, 2);
  assert.equal((await call(`/backgrounds/${pending.items[0].id}/video.webm`)).status, 200, 'admins can watch pending ones');
  assert.equal((await call(`/admin/backgrounds/${pending.items[0].id}`, 'POST', { action: 'reject', reason: '' })).status, 400, 'a reason is needed');
  assert.equal((await call(`/admin/backgrounds/${pending.items[0].id}`, 'POST', { action: 'reject', reason: 'Не подходит' })).body.status, 'rejected');
  assert.equal((await call(`/admin/backgrounds/${id}`, 'POST', { action: 'hide', reason: 'Повтор' })).body.status, 'hidden');
  assert.deepEqual((await status()).body, { id, status: 'hidden', reason: 'Повтор' }, 'hidden, with the reason');
  assert.equal((await call('/backgrounds')).body.total, 0);
});

test('trusted authors (CATALOG_UNLIMITED_TELEGRAM_IDS) have no account limit for backgrounds; others keep it', { skip: !hasFFmpeg && 'ffmpeg is not installed' }, async t => {
  const [{ CatalogStore }, { CatalogBackgrounds }, { BACKGROUND_LIMITS }, { createCanvas }] = await Promise.all([
    import('../server/catalog-store.mjs'), import('../server/catalog-backgrounds.mjs'), import('../scripts/background-document.mjs'), import('@napi-rs/canvas')]);
  const dir = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), store = new CatalogStore(':memory:', 'test-trusted');
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  store.unlimited = new Set(['424242424']);
  const gallery = new CatalogBackgrounds(store, { dir }), poster = new Uint8Array(await createCanvas(320, 180).encode('jpeg', 80));
  // Both accounts already used today's budget.
  for (const account of ['424242424', 'account-a']) for (let i = 0; i < BACKGROUND_LIMITS.accountDaily; i++) store.run('INSERT INTO limits VALUES(?,?)', `bg-account:${account}`, store.now());
  const send = (account, color) => gallery.submit({ title: 'Фон', author: '', tags: [], aspect: '16:9' }, poster, webm('1920x1080', 1, color), { browser: account, ip: `ip-${account}` }, account);
  assert.equal((await send('424242424', '0x205080')).status, 'pending');
  await assert.rejects(send('account-a', '0x802050'), error => error.extra?.code === 'background_account_limit');
});

test('backgrounds from before tags: the category becomes the only tag, «Другое» none', async t => {
  const [{ CatalogStore }, { CatalogBackgrounds }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-backgrounds.mjs')]);
  const dir = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), store = new CatalogStore(':memory:', 'test-migration');
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  store.db.exec(`CREATE TABLE backgrounds(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, author TEXT NOT NULL, category TEXT NOT NULL,
    aspect TEXT NOT NULL, seconds REAL NOT NULL, bytes INTEGER NOT NULL, hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reason TEXT NOT NULL DEFAULT '',
    account TEXT, browser TEXT NOT NULL, ip TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);`);
  for (const [title, category] of [['Корги', 'Аниме'], ['Что-то', 'Другое']])
    store.run("INSERT INTO backgrounds(title,author,category,aspect,seconds,bytes,hash,status,browser,ip,created,updated) VALUES(?,?,?,'16:9',30,1,?,'approved','b','i',1,1)", title, '', category, title);
  const gallery = new CatalogBackgrounds(store, { dir });
  assert.deepEqual(gallery.list().items.map(item => [item.title, item.tags]).sort(), [['Корги', ['Аниме']], ['Что-то', []]]);
  assert.ok(!store.all('PRAGMA table_info(backgrounds)').some(column => column.name === 'category'));
  new CatalogBackgrounds(store, { dir });  // a second start changes nothing
  assert.equal(gallery.list({ tag: 'Аниме' }).total, 1);
});

test('background likes, the popular order and reports, moderated in Telegram and on the site', async t => {
  const [{ CatalogStore }, { createCatalogAPI }, { TelegramQueue }, { CatalogBackgrounds }] = await Promise.all([
    import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs'), import('../server/catalog-telegram-store.mjs'), import('../server/catalog-backgrounds.mjs')]);
  const media = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), store = new CatalogStore(':memory:', 'test-background-likes');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-background-likes', admins: new Set(['1253427']), database: ':memory:', media };
  const { server, accounts } = createCatalogAPI(config, { store }); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); store.close(); rmSync(media, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  let cookie = '';
  async function call(path, method = 'GET', body, headers = {}) {
    const response = await fetch(base + path, { method, headers: { Origin: config.origin, Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    for (const set of response.headers.getSetCookie()) { const name = set.split('=')[0]; cookie = cookie.split('; ').filter(value => value && !value.startsWith(name + '=')).concat(set.split(';')[0]).join('; '); }
    return { status: response.status, body: await response.json().catch(() => null) };
  }
  const signIn = (telegram) => { const login = accounts.begin(`ip${telegram}`, `b${telegram}`); accounts.candidate(login.id, { id: telegram, first_name: 'A', is_bot: false }); accounts.approve(login.id, telegram, true); return `gs_account=${accounts.finish(login.id, login.verifier, String(telegram)).session}`; };
  const as = (session) => { cookie = cookie.split('; ').filter(value => value && !value.startsWith('gs_account=')).concat(session ? [session] : []).join('; '); };
  const gallery = new CatalogBackgrounds(store, { dir: media });
  const add = (title, updated, status = 'approved') => Number(store.run("INSERT INTO backgrounds(title,author,tags,aspect,seconds,bytes,hash,status,browser,ip,created,updated) VALUES(?,'','[]','16:9',10,1,?,?,'b','i',?,?)", title, title, status, updated, updated).lastInsertRowid);
  const older = add('Старый', 1), newer = add('Новый', 2), pending = add('Ждёт', 3, 'pending');
  const order = async (sort = '') => (await call(`/backgrounds${sort ? `?sort=${sort}` : ''}`)).body.items.map(item => [item.title, item.likes, item.liked]);

  assert.equal((await call(`/backgrounds/${older}/like`, 'PUT', { liked: true })).status, 401, 'likes need Telegram');
  const alice = signIn(2001), bob = signIn(2002);
  as(alice); assert.deepEqual((await call(`/backgrounds/${older}/like`, 'PUT', { liked: true })).body, { likes: 1, liked: true });
  as(bob); assert.deepEqual((await call(`/backgrounds/${older}/like`, 'PUT', { liked: true })).body, { likes: 2, liked: true });
  assert.equal((await call(`/backgrounds/${pending}/like`, 'PUT', { liked: true })).status, 404, 'only approved ones');
  as(alice);
  assert.deepEqual(await order(), [['Новый', 0, false], ['Старый', 2, true]], 'newest first');
  assert.deepEqual(await order('popular'), [['Старый', 2, true], ['Новый', 0, false]], 'most liked first');
  assert.deepEqual((await call(`/backgrounds/${older}/like`, 'PUT', { liked: false })).body, { likes: 1, liked: false });
  as(null); assert.deepEqual((await call(`/backgrounds/${older}`)).body.liked, false);
  // The background behind one's own profile (2026-12-26): saved, seen by everyone, taken off.
  assert.equal((await call('/profile', 'PATCH', { cover: older })).status, 401);
  as(alice); const own = (await call('/profile', 'PATCH', { cover: older })).body;
  assert.equal(own.cover.id, older);
  assert.equal((await call('/profile', 'PATCH', { cover: pending })).status, 404, 'only an approved one');
  assert.equal((await call('/profile', 'PATCH', { bio: 'Привет' })).body.cover, undefined, 'other settings leave it alone');
  assert.deepEqual((await call('/profile', 'PATCH', { coverFrame: { id: older, x: 30, y: 10, zoom: 1.4 } })).body.cover.frame, { x: 30, y: 10, zoom: 1.4 });
  assert.equal((await call('/profile', 'PATCH', { coverFrame: { id: older, x: 30, y: 10, zoom: 40 } })).status, 400);
  as(null); assert.equal((await call(`/profiles/${own.key}`)).body.cover.title, 'Старый');
  as(alice); assert.equal((await call('/profile', 'PATCH', { cover: 0 })).body.cover, null);
  as(null);

  // Reports: signed-in only (2026-10-07), one open report per browser, then the Telegram topic and the admin tab.
  assert.equal((await call(`/backgrounds/${newer}/report`, 'POST', { reason: 'Чужое видео' })).status, 401, 'a guest cannot report');
  as(bob); assert.deepEqual((await call(`/backgrounds/${newer}/report`, 'POST', { reason: 'Чужое видео' })).body, { reported: true });
  const queue = new TelegramQueue(store, { backgrounds: gallery }); queue.sync();
  const card = store.get("SELECT * FROM telegram_reviews WHERE kind='background-report'");
  assert.equal(card.revision, newer); assert.equal(JSON.parse(card.summary).reason, 'Чужое видео');
  as(signIn(1253427));
  const reported = (await call('/admin/backgrounds?filter=reports')).body;
  assert.equal(reported.counts.reports, 1); assert.deepEqual(reported.items[0].reports.map(report => report.reason), ['Чужое видео']);
  queue.decide(card.id, 'keep', { id: '1253427', name: 'admin' });
  assert.equal((await call('/admin/backgrounds?filter=reports')).body.counts.reports, 0, 'kept: the report is closed');
  assert.equal((await call(`/backgrounds/${newer}`)).status, 200);
  // A new report, hidden from the site this time; the Telegram card follows.
  as(alice); await call(`/backgrounds/${newer}/report`, 'POST', { reason: 'Снова' });
  queue.sync(); const second = store.get("SELECT * FROM telegram_reviews WHERE kind='background-report' AND state!='finished'");
  as(signIn(1253427)); assert.equal((await call(`/admin/backgrounds/${newer}`, 'POST', { action: 'hide', reason: 'Жалоба подтвердилась' })).body.status, 'hidden');
  queue.sync(); assert.equal(queue.get(second.id).outcome, 'hide');
  assert.equal((await call(`/backgrounds/${newer}`)).status, 404);
});

test('«Мои публикации» of backgrounds, the author seeing their pending files, and the admin search', async t => {
  const [{ CatalogStore }, { createCatalogAPI }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs')]);
  const media = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), store = new CatalogStore(':memory:', 'test-background-mine');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-background-mine', admins: new Set(['1253427']), database: ':memory:', media };
  const { server, accounts } = createCatalogAPI(config, { store }); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); store.close(); rmSync(media, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  let cookie = '';
  const call = async (path) => { const response = await fetch(base + path, { headers: { Origin: config.origin, Cookie: cookie } }); return { status: response.status, body: response.headers.get('content-type')?.includes('json') ? await response.json() : null }; };
  const signIn = (telegram) => { const login = accounts.begin(`ip${telegram}`, `b${telegram}`); accounts.candidate(login.id, { id: telegram, first_name: 'A', is_bot: false }); accounts.approve(login.id, telegram, true); cookie = `gs_account=${accounts.finish(login.id, login.verifier, String(telegram)).session}`; };
  await call('/backgrounds');  // creates the table
  const add = (title, status, account, reason = '') => Number(store.run("INSERT INTO backgrounds(title,author,tags,aspect,seconds,bytes,hash,status,reason,account,browser,ip,created,updated) VALUES(?,'','[]','16:9',10,1,?,?,?,?,'b','i',1,1)", title, title, status, reason, account).lastInsertRowid);
  const mine = add('Мой на проверке', 'pending', '3001'), refused = add('Мой отклонённый', 'rejected', '3001', 'Не фон'), other = add('Чужой', 'pending', '3002');
  const { readFileSync, writeFileSync } = require('node:fs'); writeFileSync(join(media, `${mine}.jpg`), 'poster');

  assert.equal((await call('/backgrounds/mine')).status, 401, 'needs Telegram');
  signIn(3001);
  assert.deepEqual((await call('/backgrounds/mine')).body.items.map(item => [item.title, item.status, item.reason]).sort(), [['Мой на проверке', 'pending', ''], ['Мой отклонённый', 'rejected', 'Не фон']]);
  assert.equal((await call(`/backgrounds/${mine}/poster.jpg`)).status, 200, 'the author sees their pending poster');
  signIn(3002); assert.equal((await call(`/backgrounds/${mine}/poster.jpg`)).status, 404, 'others do not');
  assert.deepEqual((await call('/backgrounds/mine')).body.items.map(item => item.id), [other]);

  signIn(1253427);
  const found = (await call(`/admin/backgrounds?${new URLSearchParams({ filter: 'pending', q: 'мой' })}`)).body;
  assert.deepEqual(found.items.map(item => item.title), ['Мой на проверке']); assert.equal(found.total, 1); assert.equal(found.counts.pending, 2);
  assert.equal((await call(`/admin/backgrounds?${new URLSearchParams({ filter: 'hidden', q: 'ОТКЛОН' })}`)).body.items[0].id, refused);
});

test('the workshop\'s screen filter knows the builder\'s screens and this device\'s', async () => {
  const { MENU_SIZES } = await import('../scripts/menu-background.mjs');
  const { BACKGROUND_SCREENS, deviceScreen } = await import('../scripts/background-document.mjs');
  assert.deepEqual(BACKGROUND_SCREENS, Object.keys(MENU_SIZES));
  assert.deepEqual([[1920, 1080], [1366, 768], [2560, 1600], [1440, 900], [3440, 1440], [2560, 1080], [1024, 768], [1080, 1920], [1280, 1024], [0, 0]].map(([w, h]) => deviceScreen(w, h)),
    ['16:9', '16:9', '16:10', '16:10', '21:9', '21:9', '4:3', '16:9', '', '']);
});

// 2026-12-26: a workshop background behind a profile's head (docs/accounts-workspaces.md).
test('the background behind a profile: chosen, one’s own by default, none, and gone with the background', { skip: !hasFFmpeg && 'ffmpeg is not installed' }, async t => {
  const [{ CatalogStore }, { CatalogBackgrounds }, { createCanvas, loadImage }, { Accounts }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-backgrounds.mjs'), import('@napi-rs/canvas'), import('../server/accounts.mjs')]);
  const dir = mkdtempSync(join(tmpdir(), 'gridstudio-backgrounds-')), store = new CatalogStore(':memory:', 'test-cover'); new Accounts(store);
  const gallery = new CatalogBackgrounds(store, { dir }), poster = new Uint8Array(await createCanvas(320, 180).encode('jpeg', 80));
  t.after(async () => { await gallery.previews; store.close(); rmSync(dir, { recursive: true, force: true }); });
  const send = async (title, tags, account, color) => { const { id } = await gallery.submit({ title, author: '', tags, aspect: '16:9' }, poster, webm('1920x1080', 1, color), { browser: account, ip: `ip-${account}` }, account); gallery.moderate(id, { action: 'approve' }); return id; };
  const cover = (account) => gallery.profileCover(store.profiles.ensure(account)), set = (account, value) => store.profiles.update(account, { cover: value });
  assert.equal(cover('author'), null, 'a plain strip: nothing chosen, no works');
  const adult = await send('Взрослый', ['18+'], 'author', '0x802050');
  assert.equal(cover('author'), null, 'an 18+ background never stands there');
  const own = await send('Свой', [], 'author', '0x205080'), theirs = await send('Чужой', ['Природа'], 'other', '0x208050');
  assert.equal(cover('author').id, own, 'one’s own by default');
  assert.equal(cover('reader'), null);
  for (const [value, status] of [[adult, 409], [9999, 404], [-1, 400], ['1', 400], [null, 400], [1.5, 400]]) assert.throws(() => set('author', value), (e) => e.status === status, String(value));
  set('author', theirs);
  const shown = cover('author');
  assert.equal(shown.id, theirs); assert.equal(shown.title, 'Чужой'); assert.equal(shown.creator, store.profiles.ensure('other').key, 'its author is named');
  // It moves at once: the uploaded video itself, with its first frame at the full size before it.
  assert.equal(shown.video, 'video.webm');
  assert.equal(await gallery.cover(theirs), true); await gallery.previews;
  const ready = cover('author'); assert.match(ready.still, /^cover\.jpg\?v=/); assert.equal(ready.video, 'video.webm', 'a light one needs no copy');
  // How it is placed: kept for this background only.
  assert.deepEqual(ready.frame, { x: 50, y: 22, zoom: 1 });
  const place = (value) => store.profiles.update('author', { coverFrame: value });
  place({ id: theirs, x: 12.345, y: 100, zoom: 1.5 }); assert.deepEqual(cover('author').frame, { x: 12.35, y: 100, zoom: 1.5 });
  for (const bad of [null, { id: theirs, x: -1, y: 0, zoom: 1 }, { id: theirs, x: 0, y: 101, zoom: 1 }, { id: theirs, x: 0, y: 0, zoom: 9 }, { id: theirs, x: '5', y: 0, zoom: 1 }, { id: 0, x: 5, y: 5, zoom: 1 }]) assert.throws(() => place(bad), (e) => e.status === 400);
  set('author', own); assert.deepEqual(cover('author').frame, { x: 50, y: 22, zoom: 1 }, 'another background starts anew'); set('author', theirs);
  // One over 6 MB gets a lighter copy, played when it is there.
  store.run('UPDATE backgrounds SET bytes=? WHERE id=?', 9_000_000, theirs); const { writeFileSync, statSync } = require('node:fs');
  writeFileSync(gallery.file(theirs, 'video'), Buffer.concat([readFileSync(gallery.file(theirs, 'video')), Buffer.alloc(6_100_000 - statSync(gallery.file(theirs, 'video')).size)]));
  assert.equal(cover('author').video, 'video.webm', 'until then the heavy one'); await gallery.makeCover(theirs);
  assert.match(cover('author').video, /^cover\.webm\?v=/); assert.ok(statSync(gallery.file(theirs, 'cover')).size < 6_000_000);
  const still = await loadImage(readFileSync(gallery.file(theirs, 'still'))); assert.equal(still.width, 1920);
  assert.equal(gallery.media(theirs, 'cover').public, true);
  gallery.moderate(theirs, { action: 'hide', reason: 'Проверка' });
  assert.equal(cover('author'), null, 'a hidden background leaves the profile');
  set('author', 0); assert.equal(cover('author'), null, 'taken off: not even one’s own');
});
