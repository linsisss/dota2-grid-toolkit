const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');

// What kept the API busy, measured on 2026-12-25 (docs/architecture.md «Скорость сервера»).
const load = () => Promise.all([import('../server/catalog-store.mjs'), import('../server/accounts.mjs'), import('../server/workspace-packing.mjs'), import('../scripts/core.mjs')]);
const from = (id) => ({ id, first_name: `U${id}`, username: `u_${id}`, is_bot: false });
async function fixture(t) {
  const [{ CatalogStore }, { Accounts }, packing, C] = await load();
  const store = new CatalogStore(':memory:', 'speed'), accounts = new Accounts(store); t.after(() => store.close());
  const login = (id) => { const r = accounts.begin(`ip${id}`, `b${id}`); accounts.candidate(r.id, from(id)); accounts.approve(r.id, id, true); return accounts.finish(r.id, r.verifier, String(id)).user; };
  return { store, accounts, packing, C: C.default, login };
}
const type = (store, id) => store.get('SELECT typeof(document) t,size FROM workspaces WHERE id=?', id);

test('the workshop list sorts by its own index and its cards carry no grid', async (t) => {
  const { store } = await fixture(t), asked = [], all = store.all.bind(store);
  const grid = (x) => ({ version: 3, configs: [{ config_name: 'T', categories: [{ category_name: '@', x_position: x, y_position: 30, width: 30, height: 30, hero_ids: [] }] }] });
  for (const x of [10, 20]) { const work = store.save({ title: `Сетка ${x}`, author: 'Автор', tags: ['Аниме'], grid: grid(x) }, { browser: 'b', ip: 'i' }); store.moderate(work.id, { revision: work.revision, action: 'approve' }); }
  store.all = (sql, ...args) => { asked.push([sql, args]); return all(sql, ...args); };
  for (const popular of [false, true, 'week', 'downloads', 'categories', 'categories-asc']) {
    asked.length = 0;
    const page = store.list({ popular, tag: 'Аниме', query: 'сетка' });
    assert.equal(page.total, 2); assert.equal(page.items.length, 2);
    for (const item of page.items) { assert.equal('grid' in item, false); assert.equal(item.author, 'Автор'); assert.ok(item.stats.categories); assert.deepEqual(item, (({ grid: _, ...rest }) => rest)(store.publicItem(item.id))); }
    const [sql, args] = asked.find(([text]) => text.includes('LIMIT 12'));
    const plan = store.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args).map((row) => row.detail).join(' | ');
    assert.match(plan, /SEARCH r USING COVERING INDEX revisions_list/, `${popular}: reads no grid`);
  }
});

test('nginx may keep only approved covers and hover copies', () => {
  const api = readFileSync('server/catalog-api.mjs', 'utf8');
  assert.match(api, /file\.public && kind !== 'video' \? MEDIA_SHARED : 0\)/);
  assert.match(api, /if \(shared\) response\.setHeader\('X-Accel-Expires', String\(shared\)\)/);
});

test('«Студия» files stay plain until packing is on; then new saves are packed and read the same', async (t) => {
  const { store, accounts, packing, C, login } = await fixture(t), user = login(1), id = randomUUID(), doc = C.demoDocument('roles');
  const body = { account: user.id, name: 'Файл — ё', revision: 0, document: doc };
  accounts.saveSpace(id, user, body);
  assert.deepEqual({ ...type(store, id) }, { t: 'text', size: null }, 'a version without packing can still read it');
  packing.setPacking(store, true);
  assert.equal(accounts.saveSpace(id, user, { ...body, revision: 1 }).revision, 1, 'the same file is not saved again');
  accounts.saveSpace(id, user, { ...body, revision: 1, name: 'Другое' });
  const packed = type(store, id), space = accounts.space(id, user);
  assert.equal(packed.t, 'blob'); assert.equal(packed.size, Buffer.byteLength(JSON.stringify(space.document)));
  assert.deepEqual(space.document, doc); assert.equal('size' in space, false);
  assert.equal(accounts.saveSpace(id, user, { ...body, revision: 1, name: 'Другое' }).revision, 2, 'an uncertain answer, sent again');
  accounts.archiveSpace(id, user, 2, true); assert.deepEqual(accounts.space(id, user).document, doc);
});

test('the account limit counts the JSON, packed or not', async (t) => {
  const { store, accounts, packing, C, login } = await fixture(t), user = login(1), doc = C.demoDocument('blank');
  packing.setPacking(store, true);
  const id = randomUUID(); accounts.saveSpace(id, user, { account: user.id, name: 'А', revision: 0, document: doc });
  store.run('UPDATE workspaces SET size=199999999 WHERE id=?', id);
  assert.throws(() => accounts.saveSpace(randomUUID(), user, { account: user.id, name: 'Б', revision: 0, document: doc }), (error) => error.status === 413);
  assert.equal(accounts.saveSpace(id, user, { account: user.id, name: 'В', revision: 1, document: doc }).revision, 2, 'the file itself may be saved over');
});

test('stored files are packed and unpacked in place; one saved meanwhile is left alone', async (t) => {
  const { store, accounts, packing, C, login } = await fixture(t), user = login(1), ids = [randomUUID(), randomUUID(), randomUUID()];
  for (const id of ids) accounts.saveSpace(id, user, { account: user.id, name: id, revision: 0, document: C.demoDocument('roles') });
  const before = ids.map((id) => store.get('SELECT * FROM workspaces WHERE id=?', id));
  assert.equal((await packing.repackWorkspaces(store, { dryRun: true, pause: 0 })).files, 3); assert.equal(packing.packing(store), false); assert.equal(type(store, ids[0]).t, 'text');
  const run = store.run.bind(store); let raced = false;
  store.run = (sql, ...args) => { if (!raced && sql.startsWith('UPDATE workspaces SET document')) { raced = true; run('UPDATE workspaces SET revision=revision+1 WHERE id=?', args[2]); } return run(sql, ...args); };
  const first = await packing.repackWorkspaces(store, { pause: 0 });
  assert.deepEqual([first.files, first.skipped], [2, 1]); assert.ok(first.after < first.before);
  store.run = run;
  assert.equal((await packing.repackWorkspaces(store, { pause: 0 })).files, 1, 'the next run takes it'); assert.equal(packing.packing(store), true);
  for (const id of ids) assert.deepEqual(accounts.space(id, user).document, C.demoDocument('roles'));
  assert.equal((await packing.repackWorkspaces(store, { undo: true, pause: 0 })).files, 3); assert.equal(packing.packing(store), false);
  ids.forEach((id, i) => { const row = store.get('SELECT * FROM workspaces WHERE id=?', id); assert.equal(row.document, before[i].document); assert.equal(row.size, null); assert.equal(row.updated, before[i].updated); });
});

test('the site\'s CSS takes its own fonts as WOFF2 made from the same files', async () => {
  const { WEB_FONTS, toWoff2, webFontName } = await import('../scripts/make-web-fonts.mjs'), { brotliDecompressSync } = require('node:zlib'), { globSync } = require('node:fs');
  for (const path of WEB_FONTS) {
    const font = readFileSync(`assets/${path}`), web = readFileSync(`assets/fonts/web/${webFontName(path)}`);
    assert.deepEqual(web, toWoff2(font), `${path} changed: node scripts/make-web-fonts.mjs`);
    assert.equal(web.toString('latin1', 0, 4), 'wOF2'); assert.equal(web.readUInt32BE(8), web.length); assert.ok(web.length < font.length * 0.65);
    const size = web.readUInt32BE(20); let at = 48, total = 0;
    for (let i = 0; i < web.readUInt16BE(12); i++) { const flags = web[at++]; if ((flags & 63) === 63) at += 4; let length = 0, byte; do { byte = web[at++]; length = length * 128 + (byte & 127); } while (byte & 128); total += length; }
    assert.equal(brotliDecompressSync(web.subarray(at, at + size)).length, total);
  }
  for (const css of [...globSync('src/**/*.css'), ...globSync('styles/*.css')]) assert.doesNotMatch(readFileSync(css, 'utf8'), /url\([^)]*\.(otf|ttf)/, css);
});
