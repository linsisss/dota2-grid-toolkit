const test = require('node:test');
const assert = require('node:assert/strict');

const grid = (...categories) => ({ configs: [{ categories: categories.map(([category_name, x_position, y_position]) => ({ category_name, x_position, y_position })) }] });

test('swearing keeps a grid off the home page, ordinary words do not', async () => {
  const { rudeGrid, rudeText } = await import('../server/home-words.mjs');
  for (const text of ['ну и хуета', 'пиздатая сетка', 'XYЙ', 'what the fuck', 'блять']) assert.equal(rudeText(text), true, text);
  for (const text of ['Тебя люблю', 'Хлеб', 'Страховка', 'Употреблять с чаем', 'Оскорбление', 'Художник', 'Рубля', 'Команда', 'Scunthorpe grid', 'Небула']) assert.equal(rudeText(text), false, text);
  assert.equal(rudeGrid(grid(['иди на хуй', 0, 0])), true);
  // Letter by letter, one line drawn at almost one height.
  assert.equal(rudeGrid(grid(['П', 0, 100], ['И', 10, 101], ['З', 20, 99], ['Д', 30, 100])), true);
  assert.equal(rudeGrid(grid(['К', 0, 100], ['О', 10, 100], ['Т', 20, 100], ['●', 30, 100])), false);
  assert.equal(rudeGrid(null), false);
});

test('a moderator keeps a grid off the home page and brings it back', async (t) => {
  const { CatalogStore } = await import('../server/catalog-store.mjs');
  const store = new CatalogStore(':memory:', 'test-home');
  t.after(() => store.close());
  const grid = (name, x) => ({ version: 3, configs: [{ config_name: 'T', categories: [{ category_name: name, x_position: x, y_position: 1, width: 30, height: 30, hero_ids: [] }] }] });
  const publish = (title, name, x) => {
    const saved = store.save({ title, author: '', tags: [], grid: grid(name, x) }, { browser: `b-${title}`, ip: 'i' }, null, null, null, '7');
    store.moderate(saved.id, { action: 'approve', revision: saved.revision });
    return saved;
  };
  const { id: calm, revision } = publish('Керри', 'Лес', 1), { id: rude } = publish('Мид', 'пиздец', 200);
  assert.equal(store.homely(calm), true);
  assert.equal(store.homely(rude), false);
  const titles = (home) => store.list({ home }).items.map(({ title }) => title).sort();
  assert.deepEqual(titles(false), ['Керри', 'Мид']);
  assert.deepEqual(titles(true), ['Керри']);
  store.moderate(calm, { action: 'home', revision, home: false });
  assert.equal(store.homely(calm), false);
  assert.deepEqual(titles(true), []);
  store.moderate(calm, { action: 'home', revision, home: true });
  assert.equal(store.homely(calm), true);
});
