const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..'), read = (path) => readFileSync(join(root, path), 'utf8');

// «Работа с холстом» shows the keys the editor really has.
test('every tool key on the help keyboard is handled by the editor', () => {
  const help = read('src/EditorHelp.jsx'), app = read('scripts/app.mjs');
  const keys = help.slice(help.indexOf('const KEYS = ['), help.indexOf('const ALL ='));
  const items = [...keys.matchAll(/\['[^']+', '[^']*', \[([^\]]*)\](, true)?\]/g)];
  let letters = 0;
  for (const [, codes, ctrl] of items) for (const [, letter] of codes.matchAll(/'Key([A-Z])'/g)) {
    letters++;
    assert.match(app, new RegExp(`key === '${letter.toLowerCase()}'`), `${ctrl ? 'Ctrl + ' : ''}${letter}`);
  }
  assert.ok(letters >= 18, `only ${letters} letters found`);
});

// The lessons come once: their marks are written when they close.
test('the first-visit lessons keep their mark and respect the old tour', () => {
  assert.match(read('src/intro/lessons.js'), /`gridstudio\.lesson\.\$\{name\}`/);
  const grid = read('src/intro/GridLesson.jsx'), menu = read('src/intro/MenuLesson.jsx');
  assert.match(grid, /gridstudio\.tour\.v1/);
  assert.match(grid, /lessonDone\('grid'\)/);
  assert.match(menu, /fresh && !lessonSeen\('menu'\)/);
  assert.match(menu, /lessonDone\('menu'\)/);
  // A grid's page has its own, only from its button: who came by a link sees the grid.
  const change = read('src/catalog/ChangeHeroes.jsx');
  assert.doesNotMatch(change, /useEffect|setTimeout/, 'never opens by itself'); assert.match(change, /lessonDone\(NAME\)/); assert.match(change, /className="catalog-button work-how"/);
  assert.match(grid, /has\('catalog'\) && lessonSeen\('change'\)/, 'not two lessons in a row');
});

// The owner's word of 26.12.2026: nothing spins under the pointer.
test('no icon turns on hover', () => {
  const SHAPE = /\.kz-w-arrow/; // the arrow of Valve's button is a square's corner: its turn is its shape
  const files = [];
  const walk = (dir) => { for (const name of readdirSync(join(root, dir))) { const path = `${dir}/${name}`; if (statSync(join(root, path)).isDirectory()) { if (!path.includes('minigames')) walk(path); } else if (path.endsWith('.css') && path !== 'src/landing/landing.css' /* the old home page's pictures */) files.push(path); } };
  walk('src'); walk('styles');
  for (const path of files) for (const [rule] of read(path).matchAll(/[^{}]*:hover[^{}]*\{[^}]*\}/g))
    if (!SHAPE.test(rule)) assert.ok(!/rotate(:|\()\s*-?[1-9]/.test(rule), `${path}: ${rule.trim().slice(0, 120)}`);
});

// The menu's styles after the common ones, whatever the bundler joins (a page's h2 is as strong as the menu's).
test('the shell loads its styles after the common ones', () => {
  const shell = read('src/shell/SiteShell.jsx');
  for (const file of ['../catalog/catalog.css', '../catalog/work.css', '../workspaces.css', '../site-kit.css']) assert.ok(shell.indexOf(`import '${file}'`) > 0 && shell.indexOf(`import '${file}'`) < shell.indexOf("import './shell.css'"), file);
});
// Nothing to show is one block, and a crash is never an empty screen.
test('a page that breaks says so inside the site frame', () => {
  assert.match(read('src/site/Site.jsx'), /<PageGuard frame=\{SiteShell\}><View\/><\/PageGuard>/);
  assert.match(read('src/main.jsx'), /<PageGuard><App \/><\/PageGuard>/);
  assert.match(read('src/PageGuard.jsx'), /getDerivedStateFromError/);
});
