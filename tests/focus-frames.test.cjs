const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');

// Asked for many times until 2026-12-26: no frame around what was clicked. A rule may draw one on focus only behind
// <html data-keys> (src/focus-ring.js), so that it shows after Tab and never after the mouse.
const root = path.join(__dirname, '..');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(dir, entry.name)) : entry.name.endsWith('.css') ? [path.join(dir, entry.name)] : []));
const draws = ({ prop, value }) => (/^outline(-color)?$/.test(prop) && !/^(none|0|transparent)\b/.test(value)) || (prop === 'box-shadow' && !/^none/.test(value)) || (/^border(-color)?$/.test(prop) && !/^(0|none|transparent|1px solid transparent)/.test(value));
// Moved over with the arrow keys, the cell in focus is the game's cursor.
const CURSORS = /\.ms-cell/;

test('a frame on focus is drawn for the keyboard only', () => {
  const wrong = [];
  for (const file of ['src', 'styles'].flatMap((dir) => files(path.join(root, dir)))) {
    postcss.parse(fs.readFileSync(file, 'utf8')).walkRules((rule) => {
      if (!/:focus/.test(rule.selector) || !rule.nodes.some((node) => node.type === 'decl' && draws(node))) return;
      for (const part of rule.selectors) if (/:focus/.test(part) && !/:hover|data-keys/.test(part) && !CURSORS.test(part)) wrong.push(`${path.relative(root, file)}:${rule.source.start.line} ${part}`);
    });
  }
  assert.deepEqual(wrong, [], 'start the selector with :root[data-keys]');
  assert.match(fs.readFileSync(path.join(root, 'src/site-kit.css'), 'utf8'), /:root:not\(\[data-keys\]\) :is\(:focus, :focus-visible, :focus-within\) \{ outline: none !important; \}/);
});
