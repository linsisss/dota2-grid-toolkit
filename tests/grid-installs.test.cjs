const test = require('node:test');
const assert = require('node:assert/strict');

test('saving a grid command clears the old ones by the index, not by reading every stored grid', async () => {
  const { CatalogStore } = await import('../server/catalog-store.mjs');
  const { GridInstalls, GRID_INSTALL_TTL } = await import('../server/grid-installs.mjs');
  let now = 1_700_000_000_000;
  const store = new CatalogStore(':memory:', 'test-installs'), installs = new GridInstalls(store, 'salt');
  store.now = () => now;
  const grid = (name) => ({ version: 3, configs: [{ config_name: name, categories: [] }] });
  const first = installs.save(grid('one'), 'ru');
  now += GRID_INSTALL_TTL + 1;
  const second = installs.save(grid('two'), 'ru');
  assert.deepEqual(store.all('SELECT id FROM installs').map((row) => row.id), [second.id]); assert.notEqual(first.id, second.id);
  const plan = store.all('EXPLAIN QUERY PLAN DELETE FROM installs WHERE expires < ?', now).map((row) => row.detail).join(' ');
  assert.match(plan, /installs_expires/); assert.doesNotMatch(plan, /\bSCAN\b/);
  store.close();
});
