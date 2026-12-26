// The site on a phone (2026-12-26): what has no menu at the left must still be reachable, and what a mouse did a finger does.
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = (file) => readFileSync(join(__dirname, '..', file), 'utf8');

test('the phone bar and its sheet lead to every section of the side menu', () => {
  const shell = read('src/shell/SiteShell.jsx');
  const part = (name, next) => shell.slice(shell.indexOf(`function ${name}(`), shell.indexOf(next));
  const paths = (code) => new Set([...code.matchAll(/[A-Z]+_PATH/g)].map(([name]) => name));
  const side = paths(part('Side', 'function Tabs(')), tabs = paths(part('Tabs', 'const SUPPORT_PATH'));
  for (const path of side) assert.ok(tabs.has(path), `${path} is not in the phone's bar`);
  for (const own of ["own('liked')", "own('follows')", '?moderate']) assert.ok(part('Tabs', 'const SUPPORT_PATH').includes(own), own);
});

test('«Оформление Dota» opens the constructor on a phone, not the old page', () => {
  const page = read('src/customize/CustomizeApp.jsx');
  assert.doesNotMatch(page, /constructorFits|useConstructor/);
  assert.match(read('src/constructor/ConstructorPage.jsx'), /phone\.css/);
});

test('two fingers zoom the canvas of the grid editor, and a gesture of one finger is dropped by them', () => {
  const app = read('scripts/app.mjs'), at = app.indexOf("listen(viewport, 'touchstart'");
  assert.ok(at > 0);
  assert.match(app.slice(at, at + 400), /finishGesture\(null, true\)/);
  assert.match(app.slice(at, at + 900), /setZoom\(fingers\.zoom \* now\.d \/ fingers\.d, now\)/);
});

test('the preview\'s two buttons keep to their own corners: a stretched one covered «Закрыть превью» on a phone', () => {
  assert.match(read('styles/editor-look.css'), /\.preview-background \{ left: 10px; right: auto; \}/);
});
