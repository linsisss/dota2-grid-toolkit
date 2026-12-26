// The site's icons are Lucide (https://lucide.dev, ISC): this picks the ones GridStudio uses from
// @iconify-json/lucide and writes scripts/icons.mjs, which the editor (scripts/app.mjs) and the
// React pages (src/Icon.jsx) share. Each shape keeps Lucide's own stroke attributes, so the icons
// look the same everywhere whatever a page's CSS says about strokes.
//   node scripts/make-icons.mjs   (after changing ICON_NAMES)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lucide = JSON.parse(readFileSync(require.resolve('@iconify-json/lucide/icons.json'), 'utf8'));
// Our name → Lucide's.
const ICON_NAMES = {
  // Pages and files
  studio: 'layout-grid', grid: 'layout-grid', heroes: 'layout-grid', workshop: 'compass', groupPlus: 'grid-2x2-plus',
  archive: 'archive', copy: 'copy', edit: 'pencil', trash: 'trash-2', search: 'search', import: 'file-down', export: 'share',
  download: 'download', upload: 'upload', external: 'external-link', expand: 'maximize', bell: 'bell',
  heart: 'heart', flag: 'flag', brush: 'paintbrush', font: 'type', book: 'book-open', alert: 'circle-alert', help: 'circle-help',
  art: 'image', image: 'image', layers: 'layers', shield: 'shield-check', sparkle: 'sparkles', sliders: 'sliders-horizontal',
  // The side menu (src/shell/SiteShell.jsx)
  home: 'house', settings: 'settings', signOut: 'log-out', camera: 'camera', monitor: 'monitor', wand: 'wand-sparkles', palette: 'palette', target: 'target', guideBook: 'book', menu: 'menu', shuffle: 'arrow-left-right', share: 'forward',
  // Actions and arrows
  plus: 'plus', minus: 'minus', close: 'x', check: 'check', arrow: 'arrow-right', back: 'arrow-left',
  chevron: 'chevron-down', chevronRight: 'chevron-right', chevronLeft: 'chevron-left', chevronUp: 'chevron-up',
  eye: 'eye', eyeOff: 'eye-off', lock: 'lock', unlock: 'lock-open', pin: 'pin',
  // The video guide's player (src/video-guide.js)
  play: 'play', pause: 'pause', volume: 'volume-2', muted: 'volume-x', shrink: 'minimize', replay: 'rotate-ccw',
  // The editor's tour (src/EditorTour.jsx) and the windows' header tiles (src/window-kit.css)
  template: 'layout-template', replace: 'replace', user: 'user-round', terminal: 'square-terminal',
  // «Чат и новости» (src/CommunityDialog.jsx)
  chat: 'messages-square', news: 'megaphone', bug: 'bug',
  // «Гайды» (src/guides/): the page, the editor's toolbar, comments
  guides: 'book-open-text', bold: 'bold', italic: 'italic', underline: 'underline', strike: 'strikethrough', inlineCode: 'code',
  spoiler: 'eye-off', link: 'link', unlink: 'unlink', bulletList: 'list', orderedList: 'list-ordered', quote: 'text-quote',
  codeBlock: 'square-code', heading2: 'heading-2', heading3: 'heading-3', rule: 'separator-horizontal', imagePlus: 'image-plus',
  film: 'film', paperclip: 'paperclip', youtube: 'youtube', comment: 'message-circle', reply: 'reply', clock: 'clock',
  penLine: 'pen-line', idCard: 'id-card', loader: 'loader-circle',
  // «Поддержать разработку» (src/SupportDialog.jsx)
  support: 'coffee', qr: 'qr-code', card: 'credit-card', wallet: 'wallet', files: 'files', gauge: 'gauge', history: 'history', languages: 'languages',
  // Profile badges (scripts/profile-badges.mjs) and the admins' «Значки»
  badgeDev: 'code-xml', badgeIdea: 'lightbulb', badgeSponsor: 'hand-heart', trophy: 'trophy', award: 'award', medal: 'medal', backpack: 'backpack', crown: 'crown',
  // Editor tools
  cursor: 'mouse-pointer-2', hand: 'hand', lasso: 'lasso', pen: 'brush', text: 'type', eyedropper: 'pipette', rect: 'square',
  eraser: 'eraser', undo: 'undo-2', redo: 'redo-2', gridLines: 'grid-3x3', magnet: 'magnet', fit: 'scan',
  rotate: 'rotate-cw', rotateHandle: 'rotate-ccw', flip: 'flip-horizontal-2', flipVertical: 'flip-vertical-2',
  // Its drawing tools (scripts/drawing.mjs DRAWING_TOOLS)
  gradient: 'blend', smartPen: 'spline', line: 'slash', lineAcross: 'move-horizontal', lineDown: 'move-vertical', ellipse: 'circle', triangle: 'triangle',
  diamond: 'diamond', star: 'star', spiral: 'shell', wave: 'audio-waveform', frame: 'square-square', bucket: 'paint-bucket', spray: 'spray-can', move: 'move',
  labelsHide: 'panel-left-close', labelsShow: 'panel-left-open',
  align: 'align-center-vertical', alignLeft: 'align-start-vertical', alignHCenter: 'align-center-vertical', alignRight: 'align-end-vertical',
  alignTop: 'align-start-horizontal', alignVMiddle: 'align-center-horizontal', alignBottom: 'align-end-horizontal',
  distributeX: 'align-horizontal-distribute-center', distributeY: 'align-vertical-distribute-center',
  // «Мини-игры» (src/minigames/MinigamesApp.jsx): controls, phone, the hub's sections
  keyboard: 'keyboard', mouse: 'mouse', phone: 'smartphone', gamepad: 'gamepad-2', zap: 'zap', brain: 'brain', swords: 'swords', dice: 'dices', timer: 'timer',
};
const body = (name) => {
  const icon = lucide.icons[name] || lucide.icons[lucide.aliases?.[name]?.parent];
  if (!icon) throw new Error(`Lucide has no «${name}»`);
  if ((icon.width || lucide.width || 24) !== 24 || (icon.height || lucide.height || 24) !== 24) throw new Error(`«${name}» is not 24 × 24`);
  return icon.body;
};
const icons = Object.fromEntries(Object.entries(ICON_NAMES).map(([ours, theirs]) => [ours, body(theirs)]));
// Telegram: the plane of its logo alone, as large as the other icons and in the text's colour (2026-12-26, the owner's word: the blue
// circle looked wrong on the buttons, Lucide's paper plane was not Telegram's), from Simple Icons (CC0, @iconify-json/simple-icons).
// For everything about Telegram and nothing else. No stroke, whatever a page says.
const simple = JSON.parse(readFileSync(require.resolve('@iconify-json/simple-icons/icons.json'), 'utf8'));
const logo = simple.icons.telegram.body.match(/ d="M11\.944 0[^z]*zm4\.962 7\.224([^"]+)"/)?.[1];
if (!logo) throw new Error('Simple Icons have another drawing of the Telegram logo');
icons.telegram = `<path stroke="none" fill="currentColor" transform="translate(12 12) scale(1.65) translate(-11.05 -12.62)" d="M16.906 7.224${logo}"/>`;
writeFileSync(new URL('./icons.mjs', import.meta.url), `// Generated by scripts/make-icons.mjs from Lucide (ISC, https://lucide.dev) and Simple Icons (CC0, logos). Do not edit.
export const ICONS = ${JSON.stringify(icons, null, 1).replace(/\n\s*/g, '\n  ').replace(/\n  }$/, '\n}')};
// An icon as markup, for the editor's imperative DOM; React pages use src/Icon.jsx.
export const iconSVG = (name, className = '') => \`<svg\${className ? \` class="\${className}"\` : ''} viewBox="0 0 24 24" aria-hidden="true">\${ICONS[name] || ICONS.rect}</svg>\`;
`);
console.log(`scripts/icons.mjs: ${Object.keys(icons).length} icons`);

// Coins for «Поддержать разработку»: their own colours, from Web3 Icons Branded (MIT, 0xa3k5,
// @iconify-json/token-branded), 24 × 24 like Lucide.
const tokens = JSON.parse(readFileSync(require.resolve('@iconify-json/token-branded/icons.json'), 'utf8'));
const COINS = { ton: 'ton', usdt: 'usdt', eth: 'eth', btc: 'btc' };
const coins = Object.fromEntries(Object.entries(COINS).map(([ours, theirs]) => {
  const icon = tokens.icons[theirs];
  if (!icon) throw new Error(`Web3 Icons have no «${theirs}»`);
  return [ours, icon.body];
}));
writeFileSync(new URL('./coin-icons.mjs', import.meta.url), `// Generated by scripts/make-icons.mjs from Web3 Icons Branded (MIT, https://github.com/0xa3k5/web3icons). Do not edit.
export const COIN_ICONS = ${JSON.stringify(coins, null, 1).replace(/\n\s*/g, '\n  ').replace(/\n  }$/, '\n}')};
`);
console.log(`scripts/coin-icons.mjs: ${Object.keys(coins).length} coins`);
