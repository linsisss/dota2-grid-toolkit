const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, existsSync } = require('node:fs');

// «Вышла новая версия GridStudio» (src/update-notice.js) and what an update's restart used to break (2026-12-25).
const read = (path) => readFileSync(path, 'utf8');

test('every page watches for a new version, and the build says which one it is', () => {
  const pages = ['src/landing/home.jsx', 'src/main.jsx', ...readdirSync('src').map((dir) => `src/${dir}/main.jsx`).filter((path) => existsSync(path) && !/landing|design/.test(path))];
  assert.ok(pages.length >= 7);
  // The pages of the site's one frame start through src/site/Site.jsx.
  const start = read('src/site/Site.jsx');
  assert.match(start, /\n {2}watchUpdates\(\);/);
  for (const page of pages) assert.match(read(page), /\nwatchUpdates\(\);|\nstartSite\('\w+', \w+\);/, page);
  const config = read('vite.config.mjs');
  assert.match(config, /fileName: 'version\.json', source: JSON\.stringify\(\{ version: APP_VERSION \}\)/);
  assert.match(config, /__APP_VERSION__: JSON\.stringify\(APP_VERSION\)/, 'the pages and the file have one version');
});

test('only readings are asked again while the API restarts', () => {
  const api = read('src/catalog/api.js');
  assert.match(api, /const wait = method === 'GET' && /);
  assert.match(api, /!\/json\/\.test\(response\.headers\.get\('content-type'\)/, 'the API\'s own 502 (STRATZ is down) is an answer');
});

test('«Сейчас на сайте» reads the last minutes by their index, not every visit there was', async (t) => {
  const [{ CatalogStore }, { SiteStats }] = await Promise.all([import('../server/catalog-store.mjs'), import('../server/site-stats.mjs')]);
  const store = new CatalogStore(':memory:', 'test-update-notice'); t.after(() => store.close());
  const stats = new SiteStats(store), asked = [], get = store.get.bind(store);
  store.get = (sql, ...args) => { asked.push([sql, args]); return get(sql, ...args); };
  stats.visit('home', 'a'); stats.visit('editor', 'a'); stats.visit('home', 'b');
  assert.equal(stats.online(), 2);
  const [sql, args] = asked.find(([text]) => /FROM visits WHERE last/.test(text));
  const plan = store.db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args).map((row) => row.detail).join(' ');
  assert.match(plan, /SEARCH visits USING INDEX visits_last/); assert.doesNotMatch(plan, /SCAN visits/);
});
