const { tempMedia } = require('./temp-media.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

// «Статистика» on one's own profile (server/author-stats.mjs).
test('an author sees the downloads and likes of their own published works, nobody else does', async (t) => {
  const [{ CatalogStore }, { createCatalogAPI }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs')]);
  const DAY = 86_400_000; let now = Date.UTC(2026, 11, 20, 12);
  const store = new CatalogStore(':memory:', 'test-stats', () => now);
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-stats', admins: new Set(), database: ':memory:', media: tempMedia() };
  const { server, accounts } = createCatalogAPI(config, { store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); store.close(); });
  const signIn = (id) => { const r = accounts.begin(`ip-${id}`, `b-${id}`); accounts.candidate(r.id, { id: Number(id), first_name: `U${id}`, is_bot: false }); accounts.approve(r.id, Number(id), true); return accounts.finish(r.id, r.verifier, id).session; };
  const stats = async (session) => { const response = await fetch(`http://127.0.0.1:${server.address().port}/api/catalog/profile/stats`, { headers: session ? { Cookie: `gs_account=${session}` } : {} }); return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }; };
  const grid = (x) => ({ version: 3, configs: [{ config_name: 'T', categories: [{ category_name: '@', x_position: x, y_position: 1, width: 30, height: 30, hero_ids: [] }] }] });
  const work = (title, x, account) => store.save({ title, author: '', tags: [], grid: grid(x) }, { browser: `b-${title}`, ip: 'i' }, null, null, null, account);
  const publish = (saved) => { store.moderate(saved.id, { action: 'approve', revision: saved.revision }); return saved.id; };
  const mine = publish(work('Моя', 1, '7')), other = publish(work('Чужая', 100, '8')); work('На проверке', 200, '7');

  // A month and more ago, last week, today; a download counts once a visitor a day.
  const at = (days, act) => { const was = now; now -= days * DAY; act(); now = was; };
  at(40, () => { store.countDownload('work', mine, 'b:1'); store.like(mine, '8', true); });
  at(10, () => { store.countDownload('work', mine, 'b:1'); store.countDownload('work', mine, 'b:2'); });
  store.countDownload('work', mine, 'b:1'); store.countDownload('work', mine, 'b:1'); store.countDownload('work', mine, 'a:7', '7');
  store.like(mine, '9', true); store.countDownload('work', other, 'b:1');

  assert.equal((await stats()).status, 401);
  const answer = await stats(signIn('7'));
  assert.equal(answer.cache, 'no-store');
  assert.deepEqual(answer.body.items.map((item) => [item.kind, item.title, item.downloads, item.likes]),
    [['grid', 'Моя', { all: 4, month: 3, week: 1 }, { all: 2, month: 1, week: 1 }]], 'only their own, only published');
  assert.equal(answer.body.daily.length, 30);
  assert.deepEqual(answer.body.daily.at(-1), { day: '2026-12-20', downloads: 1, likes: 1 });
  assert.deepEqual(answer.body.daily.at(-11), { day: '2026-12-10', downloads: 2, likes: 0 });
  assert.equal(answer.body.daily.reduce((sum, day) => sum + day.downloads, 0), 3);
  assert.deepEqual((await stats(signIn('10'))).body.items, []);
});
