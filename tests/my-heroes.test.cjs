const test = require('node:test');
const assert = require('node:assert/strict');

// «Мои герои» (server/my-heroes.mjs, scripts/hero-meta.mjs myHeroes, scripts/core.mjs addMetaConfig compact).
const row = (heroId, matchCount, winCount) => ({ heroId, matchCount, winCount });
const player = (anonymous, positions) => ({ data: { player: { steamAccount: { isAnonymous: anonymous }, ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`p${n}`, positions[n - 1] || []])) } } });

test('a profile’s heroes by position come from STRATZ, checked and kept for an hour', async () => {
  const { MyHeroes } = await import('../server/my-heroes.mjs');
  let now = 1_800_000_000_000, asked = [];
  let answer = player(false, [[row(1, 20, 12), row(8, 0, 0), row(-1, 5, 1), row(9, 3, 7)], [row(11, 4, 1)]]);
  const fetch = async (url, options) => { asked.push(JSON.parse(options.body).query); assert.equal(options.headers.Authorization, 'Bearer key'); return { ok: true, json: async () => answer }; };
  const heroes = new MyHeroes({ token: 'key', fetch, now: () => now });
  const [first, again] = await Promise.all([heroes.get(321, 'year'), heroes.get(321, 'year')]);
  assert.deepEqual(first, { accountId: '321', period: 'year', open: true, positions: [[{ id: 1, wins: 12, matches: 20 }], [{ id: 11, wins: 1, matches: 4 }], [], [], []] });
  assert.equal(again, first);
  assert.equal(asked.length, 1, 'one question for two at once');
  assert.match(asked[0], /steamAccountId: 321\)/); assert.match(asked[0], /POSITION_5/);
  assert.match(asked[0], /take: 20000, startDateTime: 1768464000/, 'STRATZ counts ten matches unless told');
  await heroes.get(321, 'all');
  assert.doesNotMatch(asked[1], /startDateTime/);
  now += 3_600_001; await heroes.get(321, 'year');
  assert.equal(asked.length, 3);

  answer = player(true, []);
  assert.equal((await heroes.get(5, 'year')).open, false);
  answer = { data: { player: { steamAccount: null } } };
  await assert.rejects(heroes.get(6, 'year'), (error) => error.status === 404);
  answer = {};
  await assert.rejects(heroes.get(7, 'year'), (error) => error.status === 502);
  for (const [id, period] of [['1) { x }', 'year'], [0, 'year'], [1, 'week']]) await assert.rejects(heroes.get(id, period), (error) => error.status === 400);
  await assert.rejects(new MyHeroes({ fetch }).get(1, 'year'), (error) => error.status === 503);
});

test('POST /heroes/mine takes a profile link or a friend code and never shows the key', async (t) => {
  const [{ CatalogStore }, { createCatalogAPI }, { MyHeroes }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs'), import('../server/my-heroes.mjs')]);
  const store = new CatalogStore(':memory:', 'test-mine');
  const myHeroes = new MyHeroes({ token: 'secret', fetch: async () => ({ ok: true, json: async () => player(false, [[row(1, 2, 1)]]) }) });
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-mine', admins: new Set(), database: ':memory:' };
  const { server } = createCatalogAPI(config, { store, myHeroes });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); store.close(); });
  const ask = async (body) => { const response = await fetch(`http://127.0.0.1:${server.address().port}/api/catalog/heroes/mine`, { method: 'POST', headers: { Origin: config.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, text: await response.text() }; };
  const link = await ask({ profile: 'https://steamcommunity.com/profiles/76561198281846390', period: 'year' });
  assert.equal(link.status, 200);
  assert.equal(JSON.parse(link.text).accountId, '321580662');
  assert.doesNotMatch(link.text, /secret/);
  assert.equal((await ask({ profile: '321580662', period: 'quarter' })).status, 200);
  assert.equal((await ask({ profile: '', period: 'year' })).status, 400);
  assert.equal((await ask({ profile: '321580662', period: 'nope' })).status, 400);
});

test('the personal grid: its own captions, no empty positions, one floor for win rates', async () => {
  const [{ default: C }, { myHeroes, MY_CAPTIONS, MY_FLOOR }] = await Promise.all([import('../scripts/core.mjs'), import('../scripts/hero-meta.mjs')]);
  const rows = [{ id: 1, wins: 6, matches: 10 }, { id: 2, wins: 2, matches: 2 }, { id: 3, wins: 5, matches: 5 }, { id: 999, wins: 50, matches: 50 }];
  const known = new Set([1, 2, 3]);
  assert.deepEqual(myHeroes(rows, { known }).map((hero) => hero.id), [1, 3, 2]);
  assert.deepEqual(myHeroes(rows, { known, order: 'wins' }).map((hero) => hero.id), [3, 1], `fewer than ${MY_FLOOR} matches say nothing`);
  assert.deepEqual(myHeroes(rows, { known, size: 1 }).map((hero) => hero.id), [1]);

  const groups = [[1, 2], [], [], [], [3]], labels = groups.map((ids) => ids.map(() => ['10', '60']));
  const doc = C.addMetaConfig(C.createDocument('x'), 'Мои герои', 'МОИ ГЕРОИ', groups, { labels, captions: MY_CAPTIONS, compact: true, measure: (text) => text.length * 9 });
  const heroes = doc.entities.filter((entity) => entity.type === 'heroes');
  assert.deepEqual(heroes.map((entity) => entity.heroIds), [[1, 2], [3]], 'no group for a position without heroes');
  assert.deepEqual(heroes[0].meta.captions.map(([text]) => text), MY_CAPTIONS);
  const out = JSON.stringify(C.exportDota(doc));
  assert.match(out, /MATCHES/); assert.match(out, /WINRATE/); assert.doesNotMatch(out, /PICKRATE/);
  // The meta grid keeps its five places and its own captions.
  const meta = C.addMetaConfig(C.createDocument('x'), 'М', 'М', groups, { labels, measure: (text) => text.length * 9 });
  assert.equal(meta.entities.filter((entity) => entity.type === 'heroes').length, 5);
  assert.match(JSON.stringify(C.exportDota(meta)), /PICKRATE/);
});
