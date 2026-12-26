const { tempMedia } = require('./temp-media.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');

// «Админка → Журнал» and «Пользователи» as redone on 2026-12-26 (server/admin-journal.mjs, server/admin-users.mjs): reasons,
// the story of a work, what can be done about it from there, the restriction of an account.
async function site(t) {
  const [{ CatalogStore }, { createCatalogAPI }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/catalog-api.mjs')]);
  const store = new CatalogStore(':memory:', 'test-admin-journal');
  const config = { development: true, origin: 'http://127.0.0.1:4173', salt: 'test-admin-journal', admins: new Set(['900000099']), database: ':memory:', media: tempMedia() };
  const { server, accounts } = createCatalogAPI(config, { store }); await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); store.close(); });
  const signIn = (id, name) => { const r = accounts.begin(`ip-${id}`, `b-${id}`); accounts.candidate(r.id, { id: Number(id), is_bot: false, first_name: name }); accounts.approve(r.id, Number(id), true); return accounts.finish(r.id, r.verifier, id).session; };
  const base = `http://127.0.0.1:${server.address().port}/api/catalog`;
  const as = (session) => async (path, body) => {
    const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { Origin: config.origin, Cookie: session ? `gs_account=${session}` : '', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  };
  const author = as(signIn('1201', 'Анна')), helper = as(signIn('1202', 'Bob')), admin = as(signIn('900000099', 'Admin'));
  store.profiles.update('1201', { nickname: 'Совушка' });
  const grid = (name) => ({ version: 3, configs: [{ config_name: name, categories: [{ category_name: name, x_position: 1, y_position: 1, width: 30, height: 30, hero_ids: [] }] }] });
  const send = (title, account = '1201') => store.save({ title, author: '', tags: ['Аниме'], grid: grid(title) }, { browser: `b-${account}`, ip: 'i' }, null, null, null, account);
  return { store, author, helper, admin, send };
}
const ACTOR = JSON.stringify({ id: '900000099', name: 'Admin · сайт' });

test('journal: every decision with its reason, picture and author; the search and the filters look through the whole log', async (t) => {
  const { store, admin, helper, send } = await site(t);
  const one = send('Rize'), two = send('Emilia');
  store.moderate(one.id, { action: 'approve', revision: one.revision }, { actor: ACTOR });
  store.moderate(two.id, { action: 'reject', revision: two.revision, reason: 'Пустые категории справа.' }, { actor: ACTOR });

  const all = (await admin('/admin/journal')).body;
  assert.deepEqual(all.items.map((item) => [item.title, item.label, item.group, item.reason, item.by.name]), [['Emilia', 'Отклонено', 'bad', 'Пустые категории справа.', 'Совушка'], ['Rize', 'Одобрено', 'ok', '', 'Совушка']]);
  assert.deepEqual([all.counts.all, all.counts.ok, all.counts.bad], [2, 1, 1]);
  assert.equal(all.people.length, 1); assert.equal(all.more, false);
  const titles = async (query) => (await admin(`/admin/journal?${new URLSearchParams(query)}`)).body.items.map((item) => item.title);
  assert.deepEqual(await titles({ show: 'ok' }), ['Rize']);
  assert.deepEqual(await titles({ q: 'пустые' }), ['Emilia'], 'words of a reason, whatever the case');
  assert.deepEqual(await titles({ q: 'сОвуш' }), ['Emilia', 'Rize'], 'an author');
  assert.deepEqual(await titles({ q: '%' }), [], 'signs of the search language are plain text');
  assert.deepEqual(await titles({ who: '900000099' }), ['Emilia', 'Rize']);
  assert.deepEqual(await titles({ who: 'auto' }), []);
  assert.deepEqual(await titles({ before: String(all.items[0].id) }), ['Rize']);

  // The picture of a refused grid: any stored version, for admins only.
  const picture = `/admin/works/${two.id}/grid?revision=${all.items[0].revision}`;
  assert.equal((await admin(picture)).body.configs[0].config_name, 'Emilia');
  assert.equal((await helper(picture)).status, 403);
  assert.equal((await admin(`/admin/works/${two.id}/grid?revision=999`)).status, 404);
});

test('journal: a refused work goes back to the queue and may be undone, a published one is hidden and returned', async (t) => {
  const { store, admin, helper, send } = await site(t);
  const work = send('Rize');
  store.moderate(work.id, { action: 'reject', revision: work.revision, reason: 'Мало героев.' }, { actor: ACTOR });
  const [refused] = (await admin('/admin/journal')).body.items, at = `/admin/journal/${refused.id}`;
  const entry = (await admin(at)).body;
  assert.deepEqual([entry.state, entry.can], ['rejected', ['recheck']]);
  assert.deepEqual(entry.story.map((line) => [line.label, line.reason || '']), [['Отклонено', 'Мало героев.'], ['Прислано на проверку', '']]);

  assert.equal((await helper(at, { action: 'recheck' })).status, 403);
  assert.equal((await admin(at, { action: 'delete' })).status, 400);
  assert.equal((await admin(at, { action: 'hide' })).status, 409, 'nothing published to hide');
  assert.equal((await admin(at, { action: 'recheck' })).body.state, 'pending');
  assert.equal((await admin(at, { action: 'recheck' })).status, 409, 'already waits');
  const undone = (await admin(at, { action: 'reject', reason: 'Мало героев.' })).body;
  assert.equal(undone.state, 'rejected'); assert.equal(undone.reason, 'Мало героев.');
  assert.equal((await admin(at, { action: 'reject' })).status, 409, 'only right after «На проверку»');

  await admin(at, { action: 'recheck' });
  store.moderate(work.id, { action: 'approve', revision: work.revision }, { actor: ACTOR });
  assert.deepEqual((await admin(at)).body.can, ['hide']);
  assert.deepEqual((await admin(at, { action: 'hide' })).body.can, ['restore']);
  assert.throws(() => store.publicCard(work.id), 'hidden from the site');
  assert.doesNotThrow(() => send('Another'), 'hiding a work does not close the site for its author');
  assert.equal((await admin(at, { action: 'restore' })).body.state, 'approved');
  assert.equal(store.publicCard(work.id).title, 'Rize');
  assert.equal((await admin('/admin/journal/999999')).status, 404);
});

test('users: the groups, the page of a person, «Ограничить» for some days', async (t) => {
  const { store, admin, helper, send } = await site(t);
  const works = ['A', 'B', 'C'].map((title) => send(title));
  for (const work of works) store.moderate(work.id, { action: 'reject', revision: work.revision, reason: 'Копия.' }, { actor: ACTOR });
  const good = send('Rize'); store.moderate(good.id, { action: 'approve', revision: good.revision }, { actor: ACTOR });

  const list = (await admin('/admin/users')).body;
  assert.deepEqual([list.groups.authors, list.groups.team, list.groups.often, list.groups.stop], [1, 1, 1, 0]);
  assert.equal(list.items.find((user) => user.id === '1201').refused, 3);
  assert.deepEqual((await admin('/admin/users?group=often')).body.items.map((user) => user.id), ['1201']);
  assert.equal((await admin('/admin/users?group=authors')).body.total, 1);

  const person = (await admin('/admin/users/1201')).body;
  assert.equal(person.total, 1); assert.equal(person.works[0].item.title, 'Rize');
  assert.deepEqual(person.story.slice(0, 2).map((line) => [line.text, line.note]), [['Сетка «Rize» одобрена', ''], ['Отклонено: 3 сетки', 'Копия.']]);
  assert.equal(person.story.at(-1).text, 'Регистрация');
  assert.equal((await helper('/admin/users/1201')).status, 403);
  assert.equal((await admin('/admin/users/5')).status, 404);

  assert.equal((await helper('/admin/users/1201/restrict', { days: 7 })).status, 403);
  assert.equal((await admin('/admin/users/1201/restrict', { days: 5 })).status, 400);
  assert.equal((await admin('/admin/users/900000099/restrict', { days: 7 })).status, 409, 'not an admin');
  const { blocked } = (await admin('/admin/users/1201/restrict', { days: 7 })).body;
  assert.ok(Math.abs(blocked - Date.now() - 7 * 86_400_000) < 60_000);
  assert.throws(() => send('Later'), (error) => error.status === 403 && /ограничены/.test(error.message));
  assert.doesNotThrow(() => send('Mine', '1202'), 'only the restricted one');
  assert.equal(store.publicCard(good.id).title, 'Rize', 'what was published stays');
  assert.equal((await admin('/admin/users')).body.groups.stop, 1);
  assert.equal((await admin('/admin/journal')).body.items[0].label, 'Ограничение: 7 дней');
  assert.equal((await admin('/admin/users/1201/restrict', { days: 0 })).body.blocked, 0);
  assert.doesNotThrow(() => send('Later'));
  assert.equal((await admin('/admin/users/1201')).body.story[0].text, 'Ограничение снято');
});
