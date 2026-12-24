const { tempMedia } = require('./temp-media.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { proof } = require('./captcha-helper.cjs');

// «Загрузить пачкой» and «Проверенный автор» (server/work-batches.mjs).
const input = (x) => ({ title: `Сетка ${x}`, tags: [], grid: { version: 3, configs: [{ config_name: 'Сетка', categories: [
  { category_name: '@', x_position: x, y_position: 20, width: 30, height: 30, hero_ids: [] }] }] } });

test('a batch: one check for many grids, only for its account, within the daily limit; an admin raises the limit', async (t) => {
  const [{ CatalogStore }, { createCatalogAPI }, { CATALOG_LIMITS }] = await Promise.all([
    import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs'), import('../scripts/catalog-document.mjs')]);
  let now = Date.now();
  const store = new CatalogStore(':memory:', 'test-batch', () => now);
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-batch', admins: new Set(['99']), database: ':memory:', media: tempMedia() };
  const { server, accounts } = createCatalogAPI(config, { store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); store.close(); });
  const client = (id) => {
    let cookie = '';
    if (id) { const r = accounts.begin(`ip-${id}`, `b-${id}`); accounts.candidate(r.id, { id: Number(id), first_name: `U${id}`, is_bot: false }); accounts.approve(r.id, Number(id), true); cookie = `gs_account=${accounts.finish(r.id, r.verifier, id).session}`; }
    return async (path, method = 'GET', body) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/catalog${path}`, { method, headers: { Origin: config.origin, Cookie: cookie, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      for (const value of response.headers.getSetCookie()) cookie += `; ${value.split(';')[0]}`;
      return { status: response.status, body: await response.json() };
    };
  };
  const author = client('123'), other = client('124'), admin = client('99'), guest = client('');

  assert.equal((await guest('/works/batch')).status, 401);
  assert.equal((await author('/works/batch', 'POST', { count: 3 })).status, 400, 'the check comes first');
  assert.deepEqual((await author('/works/batch')).body, { limit: CATALOG_LIMITS.accountDaily, used: 0, left: CATALOG_LIMITS.accountDaily });
  assert.equal((await author('/works/batch', 'POST', { count: CATALOG_LIMITS.batch + 1, captcha: await proof(author) })).status, 400);

  const started = await author('/works/batch', 'POST', { count: 2, captcha: await proof(author) });
  assert.equal(started.status, 201);
  const { ticket } = started.body;
  assert.equal((await author('/works', 'POST', { ...input(1), batch: ticket })).status, 201);
  assert.equal((await other('/works', 'POST', { ...input(50), batch: ticket })).status, 400, 'another account’s ticket');
  assert.equal((await guest('/works', 'POST', { ...input(51), batch: ticket })).status, 400, 'a guest with a ticket');
  assert.equal((await author('/works', 'POST', { ...input(2), batch: 'nope' })).status, 400);
  assert.equal((await author('/works', 'POST', { ...input(2), batch: ticket })).status, 201);
  assert.equal((await author('/works', 'POST', { ...input(3), batch: ticket })).status, 400, 'the ticket is spent');
  assert.equal(store.get('SELECT count(*) n FROM works WHERE account=?', '123').n, 2, 'each grid is its own work');
  assert.equal((await author('/works/batch')).body.used, 2);

  // The limit holds inside a batch; a ticket does not outlive its half hour.
  const rest = CATALOG_LIMITS.accountDaily - 2;
  const second = await author('/works/batch', 'POST', { count: CATALOG_LIMITS.batch, captcha: await proof(author) });
  assert.equal(second.body.left, rest);
  for (let i = 0; i < rest; i++) assert.equal((await author('/works', 'POST', { ...input(10 + i), batch: second.body.ticket })).status, 201);
  assert.equal((await author('/works/batch', 'POST', { count: 1, captcha: await proof(author) })).status, 429);

  // «Проверенный автор»: only an admin gives it, it raises the daily number and shows in the journal.
  assert.equal((await author('/admin/users/123/trusted', 'POST', { on: true })).status, 403);
  assert.equal((await admin('/admin/users/555/trusted', 'POST', { on: true })).status, 404);
  assert.deepEqual((await admin('/admin/users/123/trusted', 'POST', { on: true })).body, { trusted: true });
  assert.equal((await admin('/admin/journal')).body.items[0].action, 'trusted-on');
  assert.equal((await admin('/admin/users')).body.items.find((item) => String(item.id) === '123').trusted, true);
  assert.deepEqual((await author('/works/batch')).body, { limit: CATALOG_LIMITS.trustedDaily, used: CATALOG_LIMITS.accountDaily, left: CATALOG_LIMITS.trustedDaily - CATALOG_LIMITS.accountDaily });
  const third = await author('/works/batch', 'POST', { count: 5, captcha: await proof(author) });
  assert.equal((await author('/works', 'POST', { ...input(200), batch: third.body.ticket })).status, 201);
  now += 31 * 60_000;
  assert.equal((await author('/works', 'POST', { ...input(201), batch: third.body.ticket })).status, 400, 'an old ticket');
  assert.deepEqual((await admin('/admin/users/123/trusted', 'POST', { on: false })).body, { trusted: false });
  assert.equal((await author('/works/batch')).body.left, 0);
});
