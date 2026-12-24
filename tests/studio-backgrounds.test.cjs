const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
// Valve's two layouts the menu video goes into (scripts/menu-background.mjs MENU_BACKGROUND).
const backdrop = { manager: require('node:fs').readFileSync('assets/dota-menu/dashboard_background_manager.xml', 'utf8'), lastMatch: require('node:fs').readFileSync('assets/dota-menu/dashboard_background_last_match.xml', 'utf8') };

const recipe = (extra = {}) => ({ aspect: '16:9', fit: 'cover', blur: 40, dim: 20, frame: { zoom: 1.5, x: 0.25, y: 0.5 }, clean: false, folder: 'russian', delivery: 'file',
  piece: { start: 1.5, end: 21.5 }, crossfade: 1, source: { kind: 'workshop', id: 7, title: 'Корги' }, hero: { mode: 'menu' }, event: true, profile: true, grid: { mode: 'menu' }, loading: { mode: 'off' }, hide: [], ...extra });

test('studio recipes: the settings and the source, nothing else', async () => {
  const { studioRecipe, defaultStudioName } = await import('../scripts/studio-background.mjs');
  assert.deepEqual(studioRecipe(recipe()), recipe());
  // Turned and mirrored (2026-10-05): kept; a wrong turn is refused.
  assert.deepEqual(studioRecipe(recipe({ frame: { zoom: 1, x: 0.5, y: 0.5, rotate: -90, flipX: true } })).frame, { zoom: 1, x: 0.5, y: 0.5, rotate: -90, flipX: true });
  assert.throws(() => studioRecipe(recipe({ frame: { zoom: 1, x: 0.5, y: 0.5, rotate: 400 } })));
  const own = studioRecipe(recipe({ piece: null, crossfade: 0, source: { kind: 'file', name: 'Лес.MP4', size: 123, type: 'video', label: 'MP4', path: 'C:/x' } }));
  assert.deepEqual(own.source, { kind: 'file', name: 'Лес.MP4', size: 123, type: 'video', label: 'MP4' }, 'only what identifies the file');
  assert.equal(defaultStudioName(own.source), 'Лес');
  assert.equal(defaultStudioName(recipe().source), 'Корги');
  for (const wrong of [{ aspect: '5:4' }, { blur: 101 }, { dim: 1.5 }, { crossfade: 3 }, { folder: 'dota' }, { piece: { start: 5, end: 5 } }, { source: { kind: 'url', href: 'x' } }, { clean: 'yes' }, { event: 'no' }, { profile: 1 }, { grid: { mode: 'dark' } }, { grid: { mode: 'dim', dim: 101 } },
    { frame: { zoom: 0.5, x: 0.5, y: 0.5 } }, { frame: { zoom: 4, x: 0.5, y: 0.5 } }, { frame: { zoom: 1, x: -0.1, y: 0.5 } }, { frame: { zoom: 1, x: 0.5 } }])
    assert.throws(() => studioRecipe(recipe(wrong)), /не читаются/, JSON.stringify(wrong));
  const { frame, ...before } = recipe();
  assert.deepEqual(studioRecipe(before).frame, { zoom: 1, x: 0.5, y: 0.5 }, 'recipes from before 1.6.1: the middle, not enlarged');
  const { event, profile, ...older } = recipe();
  assert.equal(studioRecipe(older).event, true, 'recipes from before 1.6.4 get the event button');
  // The Dota language (1.7): 'custom' (dota_123, which Dota no longer reads) is a Russian Dota now.
  assert.equal(studioRecipe(recipe({ folder: 'english' })).folder, 'english');
  assert.equal(studioRecipe(recipe({ folder: 'custom' })).folder, 'russian');
  assert.equal(studioRecipe(older).profile, true, '…and the profile buttons');
  assert.deepEqual(studioRecipe(older).grid, { mode: 'menu' }, '…and the «Герои» page as it was');
  assert.deepEqual(studioRecipe(recipe({ grid: { mode: 'dim', dim: 60 } })).grid, { mode: 'dim', dim: 60 });
  // The loading screen and hidden top bar buttons (2026-10-16): none before.
  const { loading, hide, ...older2 } = recipe();
  assert.deepEqual([studioRecipe(older2).loading, studioRecipe(older2).hide], [{ mode: 'off' }, []]);
  assert.deepEqual(studioRecipe(recipe({ loading: { mode: 'menu' }, hide: ['plus', 'shards', 'plus'] })).hide, ['plus', 'shards']);
  const ownLoading = studioRecipe(recipe({ loading: { mode: 'own', fit: 'contain', blur: 0, dim: 10, frame: null, piece: null, crossfade: 0, source: { kind: 'workshop', id: 3, title: 'Лес' } } })).loading;
  assert.equal(ownLoading.mode, 'own'); assert.deepEqual(ownLoading.source, { kind: 'workshop', id: 3, title: 'Лес' });
  for (const wrong of [{ loading: { mode: 'dim' } }, { hide: ['play'] }, { hide: 'plus' }])
    assert.throws(() => studioRecipe(recipe(wrong)), /не читаются/, JSON.stringify(wrong));
  assert.equal(studioRecipe(recipe({ event: false, profile: false })).event, false);
  assert.equal(studioRecipe(recipe({ event: false, profile: false })).profile, false);
});

test('framing: the picture fills or fits the screen, is enlarged and placed as the builder draws it', async () => {
  const { framePlacement, menuFrame, frameAngle } = await import('../scripts/menu-background.mjs');
  const close = (actual, expected) => { for (const key of Object.keys(expected)) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} ≠ ${expected[key]}`); };
  // A 4:3 picture on a 16:9 screen: filling it is 4/3 of the screen high, whole it is 3/4 as wide.
  close(framePlacement(16 / 9, 4 / 3, 'cover'), { x: 0, y: -1 / 6, w: 1, h: 4 / 3 });
  close(framePlacement(16 / 9, 4 / 3, 'contain'), { x: 1 / 8, y: 0, w: 3 / 4, h: 1 });
  // Placed at the top (y 0) and twice as large: its top edge at the screen's.
  close(framePlacement(16 / 9, 4 / 3, 'cover', 1, { zoom: 2, x: 0.5, y: 0 }), { x: -0.5, y: 0, w: 2, h: 8 / 3 });
  // The blur's enlargement and the frame's multiply.
  close(framePlacement(16 / 9, 16 / 9, 'cover', 1.1, { zoom: 1.5, x: 1, y: 0.5 }), { x: 1 - 1.65, y: (1 - 1.65) / 2, w: 1.65, h: 1.65 });
  assert.deepEqual(menuFrame({ zoom: 9, x: -1, y: 'a' }), { zoom: 3, x: 0, y: 0.5, rotate: 0, flipX: false, flipY: false }, 'out of range: clamped; not a number: the middle');
  // Turned (2026-10-05): a quarter turn swaps the sides; filling still covers the screen, whole still fits in it.
  const turned = framePlacement(16 / 9, 4 / 3, 'cover', 1, { rotate: 90 });
  close(turned, { bw: turned.h * 9 / 16, bh: turned.w * 16 / 9 });
  assert.ok(turned.bw >= 1 - 1e-9 && turned.bh >= 1 - 1e-9);
  const fitted = framePlacement(16 / 9, 4 / 3, 'contain', 1, { rotate: 90 });
  assert.ok(fitted.bw <= 1 + 1e-9 && fitted.bh <= 1 + 1e-9 && Math.max(fitted.bw, fitted.bh) > 1 - 1e-9);
  // At 30°, filling covers every corner of the screen: the screen's corners lie inside the turned picture.
  const slant = framePlacement(16 / 9, 16 / 9, 'cover', 1, { rotate: 30 }), a = Math.PI / 6;
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const dx = (sx - (slant.x + slant.w / 2)) * 16 / 9, dy = sy - (slant.y + slant.h / 2);
    const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a);
    assert.ok(Math.abs(u) <= slant.w * 16 / 9 / 2 + 1e-9 && Math.abs(v) <= slant.h / 2 + 1e-9, `corner ${sx},${sy}`);
  }
  assert.deepEqual([frameAngle(270), frameAngle(-190), frameAngle(180), frameAngle(-180), frameAngle(45.04)], [-90, 170, 180, 180, 45]);
  assert.deepEqual(menuFrame({ rotate: 400, flipX: true, flipY: 'yes' }).rotate, 40);
  assert.equal(menuFrame({ flipY: 'yes' }).flipY, false);
});

test('studio recipes: behind the hero — the menu video by default, a video of its own, or Valve\'s picture', async () => {
  const { studioRecipe } = await import('../scripts/studio-background.mjs');
  const { hero, ...before } = recipe();
  assert.deepEqual(studioRecipe(before).hero, { mode: 'menu' }, 'recipes from before 1.6.1 show the menu video behind the hero');
  assert.deepEqual(studioRecipe(recipe({ hero: { mode: 'off', fit: 'cover' } })).hero, { mode: 'off' }, 'settings of an unused mode are dropped');
  const own = { mode: 'own', fit: 'contain', blur: 10, dim: 50, frame: { zoom: 1, x: 0.5, y: 0.5 }, piece: null, crossfade: 0, source: { kind: 'file', name: 'Герой.gif', size: 99, type: 'image', label: 'GIF' } };
  assert.deepEqual(studioRecipe(recipe({ hero: own })).hero, own);
  for (const wrong of [{ mode: 'custom' }, { ...own, dim: 101 }, { ...own, source: null }, { ...own, fit: 'stretch' }])
    assert.throws(() => studioRecipe(recipe({ hero: wrong })), /не читаются/, JSON.stringify(wrong));
});

test('the pack: Valve\'s hero page shows the menu video through, plays a video of its own, or is left alone', async () => {
  const { readFileSync } = require('node:fs');
  const { menuBackgroundPack, HERO_PAGE, HERO_STYLE, HERO_VIDEO, HERO_OPACITY, MENU_VIDEO } = await import('../scripts/menu-background.mjs');
  const { readVPK, panoramaSource } = await import('../scripts/vpk.mjs');
  const { md5 } = await import('../scripts/md5.mjs');
  const layout = (name) => readFileSync(require('node:path').join(__dirname, '../assets/dota-menu', name), 'utf8');
  const pack = (hero) => { const read = readVPK(menuBackgroundPack({ backdrop, video: new Uint8Array([1, 2, 3]), dashboard: layout('dashboard.xml'), hero, md5 })); return read.files || read; };
  const paths = (files) => files.map((file) => file.path).sort();
  assert.ok(!paths(pack(null)).includes(HERO_PAGE), 'off: Valve\'s page untouched');
  const same = pack({ page: layout('dashboard_page_hero_new_v2.xml') });
  assert.ok(!paths(same).includes(HERO_VIDEO), 'the menu video is not stored twice');
  // The menu's video is not decoded a second time (2026-10-22, «фоны с грида лагают»): the page stops
  // hiding the menu's background and a veil dims it as the movie at HERO_OPACITY did.
  const samePage = panoramaSource(same.find((file) => file.path === HERO_PAGE).data), sameStyle = panoramaSource(same.find((file) => file.path === HERO_STYLE).data);
  assert.ok(!samePage.includes('<MoviePanel') && !samePage.includes(MENU_VIDEO), 'no second movie of the menu video');
  assert.ok(!samePage.includes('hidebackground="true"'), 'the menu background shows through');
  assert.equal(samePage.replace(/\n\t\t<include src="s2r:\/\/panorama\/styles\/gridstudio_hero_background\.vcss_c" \/>/, '').replace('<DOTAHeroPageNewV2 class="DashboardPage CanRandomize"', '<DOTAHeroPageNewV2 class="DashboardPage CanRandomize" hidebackground="true"'), layout('dashboard_page_hero_new_v2.xml'), 'otherwise Valve\'s page');
  assert.match(sameStyle, /#HeroLoadoutBackgroundImageContainer\s*\{\s*background-color: #00000066;/);
  assert.ok(Math.abs(0x66 / 255 - (1 - HERO_OPACITY)) < 0.003);
  const own = pack({ page: layout('dashboard_page_hero_new_v2.xml'), video: new Uint8Array([9]) });
  assert.deepEqual([...own.find((file) => file.path === HERO_VIDEO).data], [9]);
  const ownPage = panoramaSource(own.find((file) => file.path === HERO_PAGE).data);
  assert.ok(ownPage.includes(`<MoviePanel id="GridStudioHeroMovie" src="s2r://${HERO_VIDEO}"`) && ownPage.includes('hidebackground="true"'));
  assert.match(panoramaSource(own.find((file) => file.path === HERO_STYLE).data), /#GridStudioHeroMovie\s*\{[^}]*opacity: 0\.6;/);
});

test('the pack plays as few movies as it can: the menu video once, whatever page shows it', async () => {
  // d2pfx's menu backgrounds play one MoviePanel; ours played the same 1080p video twice (menu and hero
  // page) in 1576 of 2112 packs of a week (2026-10-22), and decoders of pages once opened keep running.
  const { readFileSync } = require('node:fs');
  const { menuBackgroundPack } = await import('../scripts/menu-background.mjs');
  const { readVPK, panoramaSource } = await import('../scripts/vpk.mjs');
  const { md5 } = await import('../scripts/md5.mjs');
  const layout = (name) => readFileSync(require('node:path').join(__dirname, '../assets/dota-menu', name), 'utf8');
  const movies = (options) => readVPK(menuBackgroundPack({ backdrop, video: new Uint8Array([1]), dashboard: layout('dashboard.xml'), md5, ...options })).files
    .filter((file) => file.path.endsWith('.vxml_c')).reduce((sum, file) => sum + (panoramaSource(file.data).match(/<MoviePanel\b/g) || []).length, 0);
  const hero = layout('dashboard_page_hero_new_v2.xml'), heroes = layout('dashboard_page_heroes.xml'), loading = layout('loading_screen_background_image.xml');
  assert.equal(movies({ hero: { page: hero } }), 1, 'menu + «За героем» as in the menu (the default): one movie');
  assert.equal(movies({ hero: { page: hero }, grid: { page: heroes, dim: 0.5 } }), 1, 'a darker grid page plays nothing');
  assert.equal(movies({ hero: { page: hero, video: new Uint8Array([2]) } }), 2, 'a video of its own behind the hero is a movie of its own');
  // The loading screen is not part of the menu: it needs its own movie even with the menu video.
  assert.equal(movies({ hero: { page: hero }, loading: { page: loading } }), 2);
});

test('studio backgrounds API: signed-in only, per account, recipes and posters without video', async t => {
  const [{ CatalogStore }, { createCatalogAPI }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs')]);
  const store = new CatalogStore(':memory:', 'test-studio');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-studio', admins: new Set(), database: ':memory:' };
  const { server, accounts } = createCatalogAPI(config, { store }); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); store.close(); });
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  const signIn = (telegram, where) => { const login = accounts.begin(where, where); accounts.candidate(login.id, { id: telegram, first_name: 'A', is_bot: false }); accounts.approve(login.id, telegram, true); return `gs_account=${accounts.finish(login.id, login.verifier, String(telegram)).session}`; };
  const call = async (path, { method = 'GET', body, cookie = '' } = {}) => {
    const response = await fetch(base + path, { method, headers: { Origin: config.origin, Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const type = response.headers.get('content-type') || '';
    return { status: response.status, headers: response.headers, body: type.startsWith('application/json') ? await response.json() : new Uint8Array(await response.arrayBuffer()) };
  };
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64'), id = randomUUID();
  assert.equal((await call('/studio/backgrounds')).status, 401, 'only with Telegram');
  const alice = signIn(1001, 'a'), bob = signIn(1002, 'b');
  const saved = await call(`/studio/backgrounds/${id}`, { method: 'PUT', cookie: alice, body: { name: '  Корги  на веранде ', recipe: recipe(), poster: jpeg, published: { id: 5, token: 'a'.repeat(32) } } });
  assert.equal(saved.status, 200);
  const list = (await call('/studio/backgrounds', { cookie: alice })).body.items;
  assert.deepEqual(list.map(({ id, name, recipe, poster, published }) => ({ id, name, recipe, poster, published })), [{ id, name: 'Корги на веранде', recipe: recipe(), poster: true, published: { id: 5, token: 'a'.repeat(32) } }]);
  const poster = await call(`/studio/backgrounds/${id}/poster.jpg`, { cookie: alice });
  assert.equal(poster.status, 200); assert.equal(poster.headers.get('content-type'), 'image/jpeg'); assert.match(poster.headers.get('cache-control'), /private/);
  assert.deepEqual((await call('/studio/backgrounds', { cookie: bob })).body.items, [], 'another account sees nothing');
  assert.equal((await call(`/studio/backgrounds/${id}/poster.jpg`, { cookie: bob })).status, 404);
  // Renaming keeps the poster; a poster must be a JPEG; the recipe is checked.
  assert.equal((await call(`/studio/backgrounds/${id}`, { method: 'PUT', cookie: alice, body: { name: 'Корги', recipe: recipe({ blur: 0 }) } })).status, 200);
  assert.equal((await call(`/studio/backgrounds/${id}/poster.jpg`, { cookie: alice })).status, 200, 'poster kept');
  assert.deepEqual((await call('/studio/backgrounds', { cookie: alice })).body.items[0].published, { id: 5, token: 'a'.repeat(32) }, 'and the submission');
  assert.equal((await call(`/studio/backgrounds/${randomUUID()}`, { method: 'PUT', cookie: alice, body: { name: 'x', recipe: recipe(), published: { id: 5, token: 'nope' } } })).status, 400);
  assert.equal((await call(`/studio/backgrounds/${randomUUID()}`, { method: 'PUT', cookie: alice, body: { name: 'x', recipe: recipe(), poster: Buffer.from('<svg/>').toString('base64') } })).status, 415);
  assert.equal((await call(`/studio/backgrounds/${randomUUID()}`, { method: 'PUT', cookie: alice, body: { name: 'x', recipe: recipe({ fit: 'stretch' }) } })).status, 400);
  assert.equal((await call(`/studio/backgrounds/${randomUUID()}`, { method: 'PUT', cookie: alice, body: { name: ' ', recipe: recipe() } })).status, 400);
  assert.equal((await call(`/studio/backgrounds/${id}`, { method: 'DELETE', cookie: bob })).status, 200);
  assert.equal((await call('/studio/backgrounds', { cookie: alice })).body.items.length, 1, 'bob cannot delete alice’s');
  assert.equal((await call(`/studio/backgrounds/${id}`, { method: 'DELETE', cookie: alice })).status, 200);
  assert.deepEqual((await call('/studio/backgrounds', { cookie: alice })).body.items, []);
  // At most STUDIO_BACKGROUND_LIMITS.perAccount per account.
  const { STUDIO_BACKGROUND_LIMITS } = await import('../scripts/studio-background.mjs');
  const bobId = (await call('/auth/me', { cookie: bob })).body.user.id;
  for (let i = 0; i < STUDIO_BACKGROUND_LIMITS.perAccount; i++) store.run('INSERT INTO studio_backgrounds(account,id,name,recipe,created,updated) VALUES(?,?,?,?,1,1)', bobId, randomUUID(), 'x', '{}');
  const full = await call(`/studio/backgrounds/${randomUUID()}`, { method: 'PUT', cookie: bob, body: { name: 'ещё', recipe: recipe() } });
  assert.equal(full.status, 409);
});
