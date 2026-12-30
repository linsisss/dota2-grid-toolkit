const test = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join, relative } = require('node:path');

// A name nobody declared breaks only when its line runs: the build does not say a word. 2.5.3 went out with
// `reading` of one function used in another (no hero portrait from a video could be built), and `packOf` was
// never imported. So every name in the site's and the server's code is looked up in the scopes around it.
const ROOT = join(__dirname, '..');
const BROWSER = `window document navigator location history screen localStorage sessionStorage indexedDB caches self top parent
  scrollX scrollY dispatchEvent alert confirm prompt getComputedStyle matchMedia requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback
  addEventListener removeEventListener postMessage scrollTo scrollBy innerWidth innerHeight devicePixelRatio visualViewport isSecureContext
  Image Audio Option Node Element HTMLElement HTMLInputElement HTMLTextAreaElement HTMLSelectElement HTMLImageElement HTMLVideoElement HTMLCanvasElement
  HTMLDialogElement HTMLAnchorElement HTMLButtonElement SVGElement ShadowRoot Range Selection DOMParser XMLSerializer XMLHttpRequest FileReader FileList DataTransfer
  KeyboardEvent MouseEvent PointerEvent TouchEvent WheelEvent InputEvent ClipboardEvent DragEvent FocusEvent UIEvent CSS CSSStyleSheet NodeFilter
  FontFace ImageData ImageBitmap createImageBitmap ImageDecoder OffscreenCanvas Path2D DOMMatrix DOMRect DOMPoint ClipboardItem Worker SharedWorker
  VideoDecoder VideoEncoder VideoFrame VideoColorSpace AudioContext AudioDecoder AudioEncoder MediaRecorder MediaSource
  ResizeObserver IntersectionObserver MutationObserver EyeDropper Notification customElements onmessage importScripts
  __APP_VERSION__ __APP_COMMIT__ __DEV_SITE__ arguments undefined require module exports __dirname __filename`.split(/\s+/);
const KNOWN = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER]);

const files = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? files(join(dir, one.name))
  : /\.(jsx?|mjs)$/.test(one.name) ? [join(dir, one.name)] : []));
const isNode = (value) => value && typeof value.type === 'string';
const children = (node) => Object.entries(node).flatMap(([key, value]) => (key === 'parent' ? [] : Array.isArray(value) ? value.filter(isNode) : isNode(value) ? [value] : []));
const isFunction = (node) => /^(Function(Declaration|Expression)|ArrowFunctionExpression)$/.test(node.type);
// The names a pattern declares: `{ a, b: [c = 1, ...d] }` → a, c, d.
const names = (node) => (!node ? [] : node.type === 'Identifier' ? [node.name] : node.type === 'ObjectPattern' ? node.properties.flatMap((one) => names(one.type === 'RestElement' ? one.argument : one.value))
  : node.type === 'ArrayPattern' ? node.elements.flatMap(names) : node.type === 'AssignmentPattern' ? names(node.left) : node.type === 'RestElement' ? names(node.argument) : []);

function undeclared(tree) {
  const found = [];
  // What a block declares itself: let, const, class, function and imports.
  const own = (body) => body.flatMap((raw) => {
    const node = /^Export(Named|Default)Declaration$/.test(raw.type) && raw.declaration ? raw.declaration : raw;
    if (node.type === 'VariableDeclaration') return node.declarations.flatMap((one) => names(one.id));
    if (node.type === 'ImportDeclaration') return node.specifiers.map((one) => one.local.name);
    return /^(Function|Class)Declaration$/.test(node.type) && node.id ? [node.id.name] : [];
  });
  // `var` belongs to the whole function, however deep it stands.
  const vars = (node) => (node.type === 'VariableDeclaration' && node.kind === 'var' ? node.declarations.flatMap((one) => names(one.id)) : [])
    .concat(children(node).filter((one) => !isFunction(one)).flatMap(vars));
  const visit = (node, scopes) => {
    const has = (name) => KNOWN.has(name) || scopes.some((scope) => scope.has(name));
    const go = (list, extra) => { const next = extra ? [...scopes, new Set(extra)] : scopes; for (const one of list) if (one) visit(one, next); };
    switch (node.type) {
      case 'Identifier': if (!has(node.name)) found.push(node); return;
      case 'JSXIdentifier': if (/^[A-Z]/.test(node.name) && !has(node.name)) found.push(node); return;
      case 'JSXMemberExpression': return visit(node.object, scopes);
      case 'JSXAttribute': return go([node.value]);
      case 'MemberExpression': return go([node.object, node.computed && node.property]);
      case 'Property': case 'PropertyDefinition': case 'MethodDefinition': return go([node.computed && node.key, node.value]);
      case 'LabeledStatement': return go([node.body]);
      case 'BreakStatement': case 'ContinueStatement': case 'ImportDeclaration': case 'ExportAllDeclaration': case 'MetaProperty': return undefined;
      case 'ExportNamedDeclaration': return node.source ? undefined : go(node.declaration ? [node.declaration] : node.specifiers.map((one) => one.local));
      case 'ClassDeclaration': case 'ClassExpression': return go([node.superClass, node.body], node.id ? [node.id.name] : []);
      case 'CatchClause': return go([node.param, node.body], names(node.param));
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': return go(children(node), own([node.init || node.left].filter(Boolean)));
      case 'Program': return go(node.body, [...own(node.body), ...vars(node)]);
      case 'BlockStatement': case 'StaticBlock': return go(node.body, own(node.body));
      case 'SwitchStatement': return go([node.discriminant, ...node.cases], own(node.cases.flatMap((one) => one.consequent)));
      default:
        if (isFunction(node)) return go([...node.params, node.body], [...(node.id ? [node.id.name] : []), ...node.params.flatMap(names), ...vars(node.body)]);
        return go(children(node));
    }
  };
  visit(tree, []);
  return found;
}

test('every name in the code is declared or imported', async () => {
  const { parseSync } = await import('vite');
  const check = (name, code) => {
    const { program, errors } = parseSync(name, code, { lang: 'jsx', sourceType: 'module' });
    assert.equal(errors.length, 0, name);
    return undeclared(program).map((node) => `${name}:${code.slice(0, node.start).split('\n').length} ${node.name}`);
  };
  // The two that went out, and what must not be taken for one.
  assert.deepEqual(check('a.js', 'async function a(){ const reading = 1; return reading; }\nasync function b(x){ return new Map(x, reading); }'), ['a.js:2 reading']);
  assert.deepEqual(check('b.jsx', 'const A = () => <B.C on={() => packOf(1)} data-x="1"><Lost/></B.C>;'), ['b.jsx:1 B', 'b.jsx:1 packOf', 'b.jsx:1 Lost', 'b.jsx:1 B']);
  assert.deepEqual(check('c.js', 'import x, { y as z } from "q"; for (const [k, { v = k, ...r }] of x) { z.no({ v, r }); var late = 1; } try { late(); } catch (e) { e; } export { x as def };'), []);
  // scripts/**/*.js are pieces for other programs (Blender's scenes), not modules.
  const all = ['src', 'scripts', 'server'].flatMap(files).filter((file) => !/^scripts.*\.js$/.test(file)), lost = all.flatMap((file) => check(relative('.', file), readFileSync(join(ROOT, file), 'utf8')));
  assert.ok(all.length > 400); assert.deepEqual(lost, []);
});
