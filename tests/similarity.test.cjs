const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

// Near copies for the moderators (scripts/similarity.mjs, server/similarity.mjs): grids and menu
// backgrounds that look like published ones, and updates shown as updates with «Было / Стало».
const load = () => import('../scripts/similarity.mjs');
// An ASCII-art-like grid: `n` rows of glyph categories, some with heroes.
function art(seed, n = 60, dx = 0, dy = 0) {
  const categories = [];
  for (let i = 0; i < n; i++) categories.push({ category_name: '.:-=+*#%@'.slice((i * seed) % 7, ((i * seed) % 7) + 2), x_position: 20 + ((i * 37 * seed) % 900) + dx,
    y_position: 10 + i * 9 + dy, width: 60 + (i % 5) * 10, height: 12, hero_ids: i % 7 === 0 ? [1 + ((i * seed) % 120), 2 + (i % 50)] : [] });
  return { version: 3, configs: [{ config_name: `Арт ${seed}`, categories }] };
}

test('grid fingerprints: a copy moved or renamed matches, an edit stays close, another grid does not', async () => {
  const { gridSignature, gridSimilarity, GRID_SIMILAR, GRID_HASHES } = await load();
  const original = art(3), sig = gridSignature(original);
  assert.equal(sig.length, GRID_HASHES * 8 * 2, 'two MinHash signatures of hex numbers');
  assert.equal(gridSimilarity(sig, gridSignature(art(3))), 1, 'the same grid');
  const moved = art(3, 60, 37, 21); moved.configs[0].config_name = 'Моя сетка';
  assert.equal(gridSimilarity(sig, gridSignature(moved)), 1, 'moved as a whole and renamed');
  const edited = structuredClone(original);
  edited.configs[0].categories.splice(0, 8); edited.configs[0].categories.push({ category_name: 'НОВОЕ', x_position: 5, y_position: 600, width: 80, height: 20, hero_ids: [] });
  assert.ok(gridSimilarity(sig, gridSignature(edited)) >= GRID_SIMILAR + 0.3, 'a few categories changed');
  assert.ok(gridSimilarity(sig, gridSignature(art(5))) < GRID_SIMILAR, 'another grid');
  assert.equal(gridSignature({ version: 3, configs: [{ categories: [] }] }), '');
  assert.equal(gridSimilarity('', sig), 0);
});

// A synthetic frame: rgb bytes of FRAME_W × FRAME_H drawn by `paint(x, y) → [r, g, b]`.
async function frame(paint) {
  const { FRAME_W, FRAME_H, backgroundFrame } = await load();
  const rgb = new Uint8Array(FRAME_W * FRAME_H * 3);
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) rgb.set(paint(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * FRAME_W + x) * 3);
  return backgroundFrame(rgb);
}
const still = async (paint, n = 3) => { const { backgroundFingerprint, prepareBackground } = await load(); const f = await frame(paint); return prepareBackground(backgroundFingerprint(Array(n).fill(f))); };
// A picture with detail: rings and a diagonal stripe pattern in orange.
const picture = (x, y) => { const v = 128 + 90 * Math.sin(Math.hypot(x - 40, y - 15) / 2.2) * Math.cos((x + y) / 7); return [v, v * 0.6, v * 0.2]; };

test('background frames: a black or flat frame has nothing to compare, a still picture is one distinct frame', async () => {
  const { backgroundFingerprint, backgroundSimilarity, prepareBackground } = await load();
  assert.equal((await frame(() => [8, 8, 8])).informative, false, 'black');
  assert.equal((await frame(() => [120, 60, 30])).informative, false, 'one colour');
  assert.equal((await frame(picture)).informative, true);
  const fp = backgroundFingerprint([await frame(picture), await frame(picture), await frame(() => [8, 8, 8])]);
  assert.equal(fp.frames.length, 2); assert.deepEqual(fp.order, [0, 0, 1]);
  const black = prepareBackground(backgroundFingerprint([await frame(() => [8, 8, 8])]));
  assert.equal(backgroundSimilarity(black, black), 0, 'two black videos are not copies');
});

test('background similarity: darker, mirrored, zoomed and grey copies match; another picture with the same light does not', async () => {
  const { backgroundSimilarity, BACKGROUND_SIMILAR } = await load();
  const original = await still(picture);
  const close = async (paint, why) => assert.ok(backgroundSimilarity(original, await still(paint)) >= BACKGROUND_SIMILAR, why);
  await close((x, y) => picture(x, y).map((v) => v * 0.55), 'darker');
  await close((x, y) => picture(63 - x, y), 'mirrored');
  await close((x, y) => picture(6.4 + x * 0.8, 3.6 + y * 0.8), 'zoomed into the centre');
  await close((x, y) => picture(x * 0.85, y * 0.85), 'a crop from the corner');
  await close((x, y) => { const [r, g, b] = picture(x, y), v = 0.3 * r + 0.59 * g + 0.11 * b; return [v, v, v]; }, 'no colour');
  // The same overall light (bright top, dark bottom), another picture.
  const sky = (detail) => (x, y) => { const v = 220 - y * 5 + detail(x, y); return [v * 0.9, v * 0.7, v * 0.4]; };
  const one = await still(sky((x, y) => 25 * Math.sin(x * 1.3) * Math.sin(y * 0.9))), two = await still(sky((x, y) => 25 * Math.cos(x * 0.45 + y * 1.7)));
  assert.ok(backgroundSimilarity(one, two) < BACKGROUND_SIMILAR, `the same light, other detail: ${backgroundSimilarity(one, two)}`);
  // Colourful frames must share their hues.
  const blue = await still((x, y) => picture(x, y).reverse());
  assert.ok(backgroundSimilarity(original, blue) < BACKGROUND_SIMILAR, 'orange vs blue');
});

const identity = (n) => ({ browser: `browser-${n}`, ip: `ip-${n}` });
const submission = (grid, title) => ({ title, author: 'автор', tags: ['Аниме'], grid });
async function store(t) {
  const { CatalogStore } = await import('../server/catalog-store.mjs');
  const s = new CatalogStore(':memory:', 'test-similarity'); t.after(() => s.close());
  return s;
}

test('the moderation queue names the published grids a version looks like, and says when the same sender sent both', async (t) => {
  const s = await store(t);
  const first = s.save(submission(art(3), 'Оригинал'), identity(1));
  s.moderate(first.id, { action: 'approve', revision: first.revision });
  const copy = art(3, 60, 40, 0); copy.configs[0].categories.splice(20, 12);
  const stolen = s.save(submission(copy, 'Моя работа'), identity(2));
  const other = s.save(submission(art(5), 'Другая'), identity(3));
  const own = s.save(submission(art(3, 60, 0, 30), 'Оригинал 2'), identity(1));
  const items = new Map(s.moderation('pending').items.map((item) => [item.id, item]));
  const match = items.get(stolen.id).similar;
  assert.equal(match.length, 1);
  assert.equal(match[0].work, first.id); assert.equal(match[0].title, 'Оригинал'); assert.equal(match[0].revision, first.revision);
  assert.ok(match[0].score > 0.6 && match[0].score < 0.9, String(match[0].score)); assert.equal(match[0].same, false);
  assert.deepEqual(items.get(other.id).similar, []);
  assert.equal(items.get(own.id).similar[0].same, true, 'the same browser');
  // A published grid with reports shows the ones it looks like too; one without does not.
  assert.equal(s.moderation('published').items.find((item) => item.id === first.id).similar.length, 0);
  // A new version of a pending grid replaces its fingerprint.
  const again = s.save(submission(art(7), 'Моя работа'), identity(2), stolen.id, stolen.managementToken, stolen.revision);
  assert.equal(s.get("SELECT count(*) n FROM fingerprints WHERE kind='grid' AND id=?", stolen.revision).n, 0);
  assert.deepEqual(s.moderation('pending').items.find((item) => item.id === stolen.id).similar, []);
  assert.ok(again.revision > stolen.revision);
});

test('somebody else\'s copy is refused as it is sent; an own one and an update go to the moderators', async (t) => {
  const s = await store(t);
  const first = s.save(submission(art(3), 'Оригинал'), identity(1));
  s.moderate(first.id, { action: 'approve', revision: first.revision });
  const copy = art(3, 60, 40, 0); copy.configs[0].categories.pop(); copy.configs[0].config_name = 'Моя работа';
  assert.throws(() => s.save(submission(copy, 'Моя работа'), identity(2)), (e) => e.status === 409 && e.extra.duplicateId === first.id && /сходство с «Оригинал» — 9\d%/.test(e.message));
  assert.equal(s.moderation('pending').total, 0, 'nothing for the moderators');
  const { normalizeCatalogGrid } = await import('../scripts/catalog-document.mjs'), sent = normalizeCatalogGrid(copy).grid;
  assert.equal(s.similarity.similarToGrid(sent, { browser: 'browser-2' })[0].copy, true, 'said before sending');
  assert.deepEqual(s.similarity.similarToGrid(sent, { browser: 'browser-1' }), [], 'not to its author');
  const tiny = normalizeCatalogGrid({ version: 3, configs: [{ config_name: 'x', categories: art(3).configs[0].categories.slice(0, 3) }] }).grid;
  assert.ok(s.similarity.similarToGrid(tiny, { browser: 'browser-2' }).every((one) => !one.copy), 'a few categories: for a person to judge');
  assert.equal(s.save(submission(copy, 'Моя вторая'), identity(1)).status, 'pending', 'the author\'s own variant');
  const update = art(3); update.configs[0].categories.pop();
  assert.equal(s.save(submission(update, 'Оригинал'), identity(1), first.id, first.managementToken, first.revision).status, 'pending', 'an update of the grid itself');
});

// An art drawn glyph by glyph, as grids from before 1.5 are: `lines` of dashes and slashes with gaps, one glyph a category.
function drawn(seed, lines = 14) {
  const categories = [{ category_name: 'Керри', x_position: 900, y_position: 40, width: 200, height: 100, hero_ids: [1, 8, 44] }];
  for (let row = 0; row < lines; row++) for (let i = 0; i < 40; i++) if ((i * 7 + row * seed) % 5 !== 0)
    categories.push({ category_name: '-/|\\'[(i + row * seed) % 4], x_position: 30 + i * 11, y_position: 30 + row * 19, width: 30, height: 30, hero_ids: [] });
  return { version: 3, configs: [{ config_name: 'Арт', categories }] };
}
test('an old grid sent again from the editor is a copy, though its glyphs were joined into rows', async (t) => {
  const s = await store(t), { gridSignature, gridSimilarity } = await load();
  const [{ default: C }, { selectedCatalogGrid }, { measureCategoryText, measureCategoryWidth }, { createCanvas }, { loadFonts }] = await Promise.all([import('../scripts/core.mjs'), import('../scripts/catalog-document.mjs'),
    import('../scripts/dota-rendering.mjs'), import('@napi-rs/canvas'), import('../server/catalog-preview.mjs')]);
  loadFonts(); const ctx = createCanvas(8, 8).getContext('2d');
  // «Открыть в редакторе» and «Опубликовать», nothing changed.
  const resent = (grid) => { const doc = C.importDota(grid); for (const item of doc.entities) if (item.type !== 'heroes') item.textMetrics = measureCategoryText(ctx, item.text); return selectedCatalogGrid(doc, (text) => measureCategoryWidth(ctx, text)); };
  // Rows whose glyphs stand at the font's own advances, so they can be joined.
  const original = drawn(3), dash = original.configs[0].categories; for (const row of new Set(dash.map((c) => c.y_position))) { let x = 30; for (const c of dash) if (c.y_position === row && !c.hero_ids.length) { c.category_name = '-'; c.x_position = x; x += measureCategoryText(ctx, '-').advances[0]; } }
  const first = s.save(submission(original, 'Старая'), identity(1)); s.moderate(first.id, { action: 'approve', revision: first.revision });
  const again = resent(original);
  assert.ok(again.configs[0].categories.length < dash.length / 4, 'joined into rows');
  assert.ok(gridSimilarity(gridSignature(original), gridSignature(again)) < 0.5, 'by the categories not even alike');
  const [near] = s.similarity.similarToGrid(again, { browser: 'browser-2' });
  assert.equal(near.work, first.id); assert.equal(near.copy, true); assert.ok(near.score >= 0.97, String(near.score));
  assert.throws(() => s.save(submission(again, 'Моя'), identity(2)), (e) => e.status === 409 && e.extra.duplicateId === first.id);
  // Its author may; the moderators are told whose it is.
  const own = s.save(submission(again, 'Моя новая'), identity(1));
  assert.ok(s.moderation('pending').items.find((item) => item.id === own.id).similar[0].score >= 0.97);
  // Another art of the same size in the same place is not one.
  assert.ok(s.similarity.similarToGrid(drawn(2), { browser: 'browser-2' }).every((one) => !one.copy));
  // A grid published before the maps gets its own in the background; until then only the categories are compared.
  s.run("DELETE FROM fingerprints WHERE kind='grid-marks' AND id=?", first.revision); s.similarity.maps.clear();
  assert.deepEqual(s.similarity.similarToGrid(again, { browser: 'browser-2' }), []);
  assert.equal(await s.similarity.mapMissing(0), 1); assert.equal(await s.similarity.mapMissing(0), 0);
  assert.equal(s.similarity.similarToGrid(again, { browser: 'browser-2' })[0].copy, true);
});

// «Юно Гасай», 2026-12-26: the same 4213 glyphs in the same places, the rows cut into 1219 categories instead of 420. By its
// categories 8 % alike, so the moderators were told nothing.
test('a copy cut into other pieces, moved, signed or with heroes added is still found', async (t) => {
  const s = await store(t), { gridSignature, gridSimilarity } = await load();
  const [{ lineAdvances }] = await Promise.all([import('../server/catalog-preview.mjs')]);
  const line = '=:::::#::::::#=::##:', art = (cut, dx = 0, dy = 0) => {
    const steps = lineAdvances(line), categories = [];
    for (let row = 0; row < 12; row++) { let x = 40 + row * 7; for (let i = 0; i < line.length; i += cut) { const part = line.slice(i, i + cut); categories.push({ category_name: part, x_position: x + dx, y_position: 60 + row * 21 + dy, width: 30, height: 30, hero_ids: [] }); for (let k = 0; k < part.length; k++) x += steps[i + k]; } }
    return { version: 3, configs: [{ config_name: 'Арт', categories }] };
  };
  const first = s.save(submission(art(20), 'Юно'), identity(1)); s.moderate(first.id, { action: 'approve', revision: first.revision });
  assert.ok(gridSimilarity(gridSignature(art(20)), gridSignature(art(3))) < 0.2, 'by the categories another grid');
  const signed = art(3, 63, 38); signed.configs[0].categories.unshift({ category_name: 'by me', x_position: 0, y_position: 0, width: 80, height: 20, hero_ids: [] });
  const heroes = art(5); heroes.configs[0].categories.push({ category_name: ' ', x_position: 700, y_position: 300, width: 200, height: 100, hero_ids: [1, 2, 3, 4, 5] });
  for (const [name, grid] of Object.entries({ cut: art(3), moved: art(4, 25, 12), signed, heroes })) {
    const [near] = s.similarity.similarToGrid(grid, { browser: 'browser-2' });
    assert.equal(near?.work, first.id, name); assert.equal(near.copy, true, `${name}: ${near.score}`);
  }
});

test('glyph by glyph: heroes count, a moved copy matches, a shift within a pixel and a half too', async () => {
  const { gridPoints, pointSimilarity } = await load(), widths = (line) => Array.from(line, () => 10), points = (grid) => gridPoints(grid, widths, 20);
  const grid = (x, names, heroes) => ({ configs: [{ categories: [{ category_name: names, x_position: x, y_position: 10, hero_ids: [] }, { category_name: ' ', x_position: x + 300, y_position: 60, hero_ids: heroes }] }] });
  assert.deepEqual(points(grid(5, 'a b\nc', [7])), [[65, 5, 10], [66, 25, 10], [67, 5, 30], [0x110007, 305, 60]]);
  const one = points(grid(5, 'керри', [1, 2, 3, 4, 5]));
  assert.equal(pointSimilarity(one, points(grid(105, 'КЕРРИ', [5, 4, 3, 2, 1]))), 1);
  assert.equal(pointSimilarity(one, one.map(([code, x, y]) => [code, x + 1, y + 1])), 1);
  assert.ok(pointSimilarity(one, points(grid(5, 'керри', [11, 12, 13, 14, 15]))) < 0.4, 'the same caption, other heroes');
  assert.equal(pointSimilarity([], one), 0);
});

test('Telegram: an update is an update with «Было / Стало», a near copy names the original and links it', async (t) => {
  const [{ CatalogStore }, { CatalogTelegram, reviewCaption, reviewKeyboard }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-telegram.mjs')]);
  const s = new CatalogStore(':memory:', 'test-similarity'); t.after(() => s.close());
  const config = { chatId: '-1004309207941', topicId: 6, origin: 'https://gridstudio.me', local: false };
  const sent = [], compared = [];
  const api = { getMe: async () => ({ id: 42, username: 'bot' }), getChat: async () => ({ is_forum: true, title: 'T' }), getChatMember: async () => ({ status: 'administrator' }),
    getWebhookInfo: async () => ({ url: '' }), sendPhoto: async (params) => { sent.push(params); return { message_id: 100 + sent.length, message_thread_id: 6, chat: { id: -1004309207941 } }; } };
  const worker = new CatalogTelegram(s, config, api, { render: async (grid) => Buffer.from(`png:${grid.configs[0].config_name}`), log: () => {},
    compare: async (parts) => { compared.push(parts.map((part) => [String(part.image), part.label])); return Buffer.from('compared'); } });
  await worker.check();
  const first = s.save(submission(art(3), 'Оригинал'), identity(1));
  s.moderate(first.id, { action: 'approve', revision: first.revision });
  // An update of the published grid.
  const update = s.save(submission(art(3, 50), 'Оригинал, v2'), identity(1), first.id, first.managementToken, first.revision);
  await worker.deliverOne();
  const updateJob = s.get('SELECT * FROM telegram_reviews WHERE revision=?', update.revision);
  assert.match(reviewCaption(updateJob, config), /Обновление сетки на проверку/);
  assert.match(reviewCaption(updateJob, config), /Было: "Оригинал", 60 → стало 50 категорий/);
  assert.deepEqual(compared.at(-1).map(([, label]) => label), ['Было — опубликованная версия', 'Стало — на проверке']);
  assert.deepEqual(reviewKeyboard(updateJob, config).inline_keyboard.at(-1).map((button) => button.text), ['Опубликованная версия']);
  // A near copy from someone else.
  const alike = art(3, 60, 20, 0); alike.configs[0].categories.splice(20, 12);
  const copy = s.save(submission(alike, 'Моя'), identity(2));
  await worker.deliverOne();
  const copyJob = s.get('SELECT * FROM telegram_reviews WHERE revision=?', copy.revision);
  const caption = reviewCaption(copyJob, config);
  assert.match(caption, /Новая сетка на проверку/);
  assert.match(caption, /Похоже на сетку<\/b> <a href="https:\/\/gridstudio\.me\/workshop\?id=[^"]+">"Оригинал"<\/a> \(автор\): [6-8]\d%/);
  assert.match(compared.at(-1)[1][1], /^Похожа на «Оригинал» — [6-8]\d%$/); assert.equal(compared.at(-1)[0][1], 'На проверке');
  assert.deepEqual(reviewKeyboard(copyJob, config).inline_keyboard.at(-1), [{ text: 'Оригинал', url: `https://gridstudio.me/workshop?id=${first.id}` }]);
});

test('the comparison picture stacks two pictures under their labels', async () => {
  const [{ renderComparison }, { createCanvas, loadImage }] = await Promise.all([import('../server/catalog-preview.mjs'), import('@napi-rs/canvas')]);
  const picture = async (color) => { const c = createCanvas(400, 200); const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 400, 200); return c.encode('png'); };
  const out = await loadImage(await renderComparison([{ image: await picture('#f00'), label: 'Было' }, { image: await picture('#00f'), label: 'Стало' }], { width: 800 }));
  assert.equal(out.width, 800); assert.equal(out.height, (46 + 400) * 2);
});

const hasFFmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('background videos: a darker, trimmed, zoomed or mirrored copy is close, another video is not', { skip: !hasFFmpeg && 'ffmpeg is not installed' }, async (t) => {
  const { videoFingerprint } = await import('../server/similarity.mjs');
  const { backgroundSimilarity, prepareBackground, BACKGROUND_SIMILAR } = await load();
  const dir = mkdtempSync(join(tmpdir(), 'similarity-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const make = (name, source, filter = 'null', seek = 0) => {
    const path = join(dir, name);
    const made = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `${source}=s=640x360:r=15`, '-ss', String(seek), '-t', '6', '-vf', filter,
      '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8', '-an', '-f', 'webm', path]);
    assert.equal(made.status, 0, String(made.stderr));
    return path;
  };
  const print = async (...args) => prepareBackground(await videoFingerprint(make(...args)));
  const original = await print('a.webm', 'testsrc2');
  for (const [name, filter, seek] of [['darker', 'eq=brightness=-0.15,boxblur=1'], ['trimmed', 'null', 2], ['zoomed', 'crop=iw*0.8:ih*0.8,scale=640:360'], ['mirrored', 'hflip']]) {
    const score = backgroundSimilarity(original, await print(`${name}.webm`, 'testsrc2', filter, seek));
    assert.ok(score >= BACKGROUND_SIMILAR, `${name}: ${score}`);
  }
  const other = backgroundSimilarity(original, await print('c.webm', 'mandelbrot'));
  assert.ok(other < BACKGROUND_SIMILAR, `other: ${other}`);
});

test('a background is compared with the others once, after it arrives; the moderation queue names the published one', { skip: !hasFFmpeg && 'ffmpeg is not installed' }, async (t) => {
  const { CatalogStore } = await import('../server/catalog-store.mjs');
  const { videoFingerprint } = await import('../server/similarity.mjs');
  const s = new CatalogStore(':memory:', 'test-similarity-bg'); t.after(() => s.close());
  const { CatalogBackgrounds } = await import('../server/catalog-backgrounds.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'similarity-bg-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  new CatalogBackgrounds(s, { dir });
  const video = (name, source, filter = 'null') => {
    const path = join(dir, name);
    spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `${source}=s=640x360:r=15`, '-t', '4', '-vf', filter, '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8', '-an', path]);
    return path;
  };
  const now = s.now(), add = (title, status, browser) => Number(s.run(`INSERT INTO backgrounds(title,author,aspect,seconds,bytes,hash,browser,ip,created,updated,status) VALUES(?,'',?,4,1,?,?,'ip',?,?,?)`,
    title, '16:9', title, browser, now, now, status).lastInsertRowid);
  const first = add('Оригинал', 'approved', 'b1'), copy = add('Копия', 'pending', 'b2'), other = add('Другой', 'pending', 'b3');
  await s.similarity.saveBackground(first, await videoFingerprint(video('1.webm', 'testsrc2')));
  const row = (id) => s.get('SELECT * FROM backgrounds WHERE id=?', id);
  const pending = s.similarity.saveBackground(copy, await videoFingerprint(video('2.webm', 'testsrc2', 'eq=brightness=-0.1,hflip')));
  assert.equal(s.similarity.backgroundReady(row(copy)), false, 'the card waits for the comparison');
  await pending;
  assert.equal(s.similarity.backgroundReady(row(copy)), true);
  await s.similarity.saveBackground(other, await videoFingerprint(video('3.webm', 'mandelbrot')));
  const near = s.similarity.similarBackgrounds(row(copy));
  assert.equal(near.length, 1); assert.equal(near[0].id, first); assert.equal(near[0].title, 'Оригинал'); assert.equal(near[0].same, false);
  assert.deepEqual(s.similarity.similarBackgrounds(row(other)), []);
  // Somebody else's copy is turned down by itself, the way a moderator would; another video and an own copy wait for them.
  assert.equal(row(copy).status, 'rejected');
  assert.equal(row(copy).reason, `Такой фон уже есть в мастерской — https://gridstudio.me/customize?background=${first}`);
  assert.equal(row(other).status, 'pending');
  const { adminJournal } = await import('../server/admin-journal.mjs');
  assert.equal(adminJournal(s).items[0].actor.name, 'Автооценка');
  const own = add('Своя копия', 'pending', 'b1');
  await s.similarity.saveBackground(own, await videoFingerprint(join(dir, '2.webm')));
  assert.equal(row(own).status, 'pending');
  assert.deepEqual(s.similarity.similarBackgrounds(row(first)), [], 'pending copies are not «published» matches');
  // Fingerprints of the first kind are dropped so that fingerprintMissing makes them anew.
  s.run("INSERT OR REPLACE INTO fingerprints(kind,id,sig) VALUES('background',99,'[\"00ff\"]')");
  new (s.similarity.constructor)(s);
  assert.equal(s.get("SELECT count(*) n FROM fingerprints WHERE kind='background' AND id=99").n, 0);
});
