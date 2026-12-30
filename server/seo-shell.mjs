// The frame of the pages for search (server/seo-pages.mjs, server/seo-guides.mjs): the site's menu, the phones'
// tabs and the footer as plain HTML (the redesign of 2026-12-25; the React one is src/shell/SiteShell.jsx, whose
// colours and sizes are repeated here: these pages load no bundle), and the parts both kinds of page share.
// No script but the folded menu, the season's lights and the visit counter: what is chosen in a row of pictures is a radio, and the big picture follows
// it in CSS (`main:has(#t2:checked)`).
import { readFileSync } from 'node:fs';
import { ICONS } from '../scripts/icons.mjs';
import { COMMUNITY } from '../scripts/community.mjs';
import { METRIKA_ORIGIN, withMetrika } from '../scripts/metrika.mjs';

export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const icon = (name, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name]}</svg>`;
const MARK = '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="m5 4 23 24M5 18v10h10M18 4h10v10"/></svg>';
const SOURCE_URL = 'https://github.com/linsisss/dota2-grid-toolkit';

// ---- The works ---------------------------------------------------------------------------------------
const ADULT = '18+', MAX_PAGES = 4;
const adult = (item) => (item.tags || []).includes(ADULT);
export const authorName = (item) => item.creator?.name || item.author || '';
export const number = (n, lang = 'ru') => Number(n || 0).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU');
// The most liked first, 18+ left out. `list(section, tag, page)` is the workshop's own list.
export function collect(list, section, tag, want) {
  const items = [];
  for (let page = 0; items.length < want && page < MAX_PAGES; page++) {
    const result = list(section, tag, page);
    items.push(...result.items.filter((item) => !adult(item)));
    if (result.items.length === 0 || (result.total !== undefined && (page + 1) * result.items.length >= result.total)) break;
  }
  return items.slice(0, want);
}
export const workHref = (section, item) => (section === 'grids' ? `/workshop?id=${item.id}` : `/workshop?backgrounds&id=${item.id}`);
export const workFile = (section, item) => (section === 'grids' ? `/api/catalog/preview/work/${item.id}.jpg?revision=${item.revision}` : `/api/catalog/backgrounds/${item.id}/poster.jpg`);

// ---- The big picture ---------------------------------------------------------------------------------
// Pictures one over another (`.look`); the chosen one (`.p0`, `.p1`…) shows, and of the links `.q0`, `.q1`… the
// chosen one's. `over`: what lies on top of them all.
export const SEO_PICTURES = '/assets/og/seo/';
export const picture = (src, { alt = '', className = '', lazy = false } = {}) => `<img src="${escape(src)}" alt="${escape(alt)}" class="${className}"${lazy ? ' loading="lazy"' : ''}>`;
export const DOTA_MENU = `<img src="${SEO_PICTURES}menu.webp" alt="" class="over">`;
// A work's picture; a grid's is its link preview (server/link-preview.mjs) without the caption under the grid (`.is-grid`).
export const workPicture = (section, item, { className = '', ...options } = {}) => picture(workFile(section, item), { ...options, className: `${className}${section === 'grids' ? ' is-grid' : ''}`.trim() });
export const stage = (layers, over = '', className = '') => `<div class="stage ${className}">${layers.join('')}${over}</div>`;
export const MAX_CHOICES = 6;
const chosen = (at) => `main:has(#t${at}:checked)`;
const LATER = Array.from({ length: MAX_CHOICES - 1 }, (_, at) => at + 1);
export const radio = (at) => `<input type="radio" name="look" id="t${at}"${at ? '' : ' checked'}>`;

// ---- The frame ---------------------------------------------------------------------------------------
const WORDS = {
  ru: { menu: 'Меню сайта', fold: 'Свернуть меню', home: 'Главная', grids: 'Сетки', backgrounds: 'Фоны', guides: 'Гайды', make: 'Сделать своё', studio: 'Студия', customize: 'Оформление Dota', play: 'Поиграть', games: 'Мини-игры', mine: 'Моё', works: 'Мой профиль', liked: 'Понравилось', follows: 'Подписки', more: 'Ещё',
    signIn: 'Войти', profile: 'Мой профиль', lights: 'Гирлянда', find: { grids: 'Найти сетку или автора', backgrounds: 'Найти фон' },
    workshop: 'Мастерская', chat: 'Чат и новости', support: 'Поддержать', promo: 'Реклама', rules: 'Правила' },
  en: { menu: 'Site menu', fold: 'Collapse menu', home: 'Home', grids: 'Grids', backgrounds: 'Backgrounds', guides: 'Guides', make: 'Make your own', studio: 'Studio', customize: 'Dota customization', play: 'Play', games: 'Minigames', mine: 'Mine', works: 'My profile', liked: 'Liked', follows: 'Following', more: 'More',
    signIn: 'Sign in', profile: 'My profile', lights: 'Festive lights', find: { grids: 'Find a grid or an author', backgrounds: 'Find a background' },
    workshop: 'Workshop', chat: 'Chat and news', support: 'Support us', promo: 'Advertising', rules: 'Rules' },
};
const inLanguage = (path, lang) => (lang === 'en' ? `${path}${path.includes('?') ? '&' : '?'}lang=en` : path);
// Whose they are is known only in the browser: the workshop puts the account in place of «me» (src/catalog/CatalogApp.jsx).
const MINE = [['user', 'works', '/workshop?creator=me'], ['heart', 'liked', '/workshop?creator=me&tab=liked'], ['bell', 'follows', '/workshop?creator=me&tab=follows']];
// `here`: grids or backgrounds; `group`: { title, items: [{ href, name, active }] } under the sections; `totals`: how many works.
function menu({ here, group, totals, lang }) {
  const words = WORDS[lang];
  const item = (name, label, href, active = false, count = 0) => `<a class="shell-item" href="${escape(inLanguage(href, lang))}"${active ? ' aria-current="page"' : ''} title="${escape(label)}">${icon(name)}<span class="shell-label">${escape(label)}</span>${count ? `<small>${number(count, lang)}</small>` : ''}</a>`;
  return `<aside class="shell-side" aria-label="${words.menu}"><a class="shell-brand" href="${inLanguage('/', lang)}" aria-label="GridStudio">${MARK}<span class="shell-label">GridStudio</span></a><nav class="shell-nav">
${item('home', words.home, '/')}${item('grid', words.grids, lang === 'en' ? '/workshop' : '/grids', here === 'grids', totals?.grids)}${item('image', words.backgrounds, lang === 'en' ? '/workshop?backgrounds' : '/backgrounds', here === 'backgrounds', totals?.backgrounds)}${item('guideBook', words.guides, '/guides', false, totals?.guides)}<a class="shell-item is-spot" target="_blank" rel="noopener sponsored" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"></svg><span class="shell-label"><b></b><i>${MARKS[lang]}</i></span><i class="is-spot-mark" aria-hidden="true">${MARKS[lang]}</i></a>
${group ? `<div class="shell-group"><h2>${escape(group.title)}</h2>${group.items.map(({ href, name, active }) => `<a class="shell-item" href="${href}"${active ? ' aria-current="page"' : ''}><span class="shell-label">${escape(name)}</span></a>`).join('')}</div>` : ''}
<h2>${words.make}</h2>${item('edit', words.studio, '/editor?files=1')}${item('palette', words.customize, '/customize')}
<h2>${words.play}</h2>${item('gamepad', words.games, '/minigames')}${item('target', 'Dotadle', '/dotadle')}
<h2>${words.mine}</h2>${MINE.map(([name, key, href]) => item(name, words[key], href)).join('')}</nav>
<div class="shell-foot"><button type="button" class="shell-item" hidden>${icon('labelsHide')}${icon('labelsShow')}<span class="shell-label">${words.fold}</span></button></div></aside>${FOLD}`;
}
function tabs({ here, lang }) {
  const words = WORDS[lang], line = (name, label, href) => `<a class="shell-item" href="${escape(inLanguage(href, lang))}">${icon(name)}<span>${escape(label)}</span></a>`, tab = (name, label, href, active = false) => `<a href="${escape(inLanguage(href, lang))}"${active ? ' aria-current="page"' : ''}>${icon(name, 22)}<span>${label}</span></a>`;
  return `<nav class="shell-tabs" aria-label="${words.menu}">${tab('home', words.home, '/')}${tab('grid', words.workshop, '/workshop', !!here)}${tab('edit', words.studio, '/editor?files=1')}${tab('guideBook', words.guides, '/guides')}<button type="button" popovertarget="more">${icon('menu', 22)}<span>${words.more}</span></button></nav>
<div class="shell-sheet" id="more" popover>${line('palette', words.customize, '/customize')}${line('gamepad', words.games, '/minigames')}${line('target', 'Dotadle', '/dotadle')}<hr>${MINE.map(([name, key, href]) => line(name, words[key], href)).join('')}</div>`;
}
// The footer's version, the same number as on the site.
const VERSION = (() => { try { return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { return ''; } })();
function footer({ lang, pair }) {
  // A page only in Russian leads to the English home page.
  const words = WORDS[lang], other = pair ? `/${pair}` : lang === 'en' ? '/' : '/?lang=en', languages = `<span class="languages">${['ru', 'en'].map((one) => (one === lang ? `<b>${one.toUpperCase()}</b>` : `<a href="${other}"${pair ? ` hreflang="${one}"` : ''}>${one.toUpperCase()}</a>`)).join('')}</span>`;
  return `<footer class="shell-footer"><a href="${COMMUNITY.chat}" rel="noreferrer">${icon('chat', 16)}${words.chat}</a><a href="${inLanguage('/?support', lang)}" rel="nofollow">${icon('heart', 16)}${words.support}</a><a href="${inLanguage('/workshop?advertise', lang)}">${icon('news', 16)}${words.promo}</a><a href="${inLanguage('/workshop?rules', lang)}">${icon('shield', 16)}${words.rules}</a>
<span class="shell-footer-end"><a href="${SOURCE_URL}" rel="noreferrer">GitHub</a>${VERSION ? `<span>v${VERSION}</span>` : ''}${languages}</span></footer>`;
}

// The row on top, as on the site's own pages: the workshop's search, the New Year bulb and the account. Who is signed in
// the browser alone knows: until it says, and for a guest, the button leads to the sign-in window.
const BULB = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="cap" d="M9.4 2.6h5.2v4H9.4z"/><path class="glass" d="M12 6.6c-3.4 0-5.3 2.4-5.3 5.5 0 4 3.1 9 5.3 9s5.3-5 5.3-9c0-3.1-1.9-5.5-5.3-5.5z"/></svg>';
function top({ here, lang }) {
  const words = WORDS[lang], label = words.find[here];
  const search = label ? `<form class="search" action="/workshop" role="search">${icon('search')}${here === 'backgrounds' ? '<input type="hidden" name="backgrounds" value="">' : ''}${lang === 'en' ? '<input type="hidden" name="lang" value="en">' : ''}<input type="search" name="q" maxlength="80" placeholder="${label}" aria-label="${label}"></form>` : '<span></span>';
  return `<div class="shell-top">${search}<a class="gs-spot-top" target="_blank" rel="noopener sponsored" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"></svg><span>${MARKS[lang]}</span></a><button type="button" class="bulb" title="${words.lights}" aria-label="${words.lights}">${BULB}</button><a class="button account" href="${inLanguage('/workshop?creator=me', lang)}" rel="nofollow">${icon('user')}<span>${words.signIn}</span></a></div>
<script>(function(){var r=document.documentElement,b=document.querySelector('.bulb'),a=document.querySelector('.account'),k='gridstudio.garland';if(typeof season!=='undefined'&&season)b.style.display='grid';
b.onclick=function(){var on=r.dataset.lights==='on';if(on)delete r.dataset.lights;else r.dataset.lights='on';try{if(on)localStorage.setItem(k,'off');else localStorage.removeItem(k)}catch(e){}};
fetch('/api/catalog/auth/me',{credentials:'same-origin'}).then(function(x){return x.json()}).then(function(x){var u=x.user;if(!u)return;var n=u.nickname||(u.username?'@'+u.username:'Telegram'),i=document.createElement(u.avatar?'img':'i');if(u.avatar){i.src=u.avatar;i.alt=''}else i.textContent=n[0].toUpperCase();
a.classList.add('is-in');a.title=${JSON.stringify(words.profile)};a.replaceChild(i,a.firstElementChild);a.lastElementChild.textContent=n}).catch(function(){})})()</script>`;
}

// The advertising line of the menu (src/Spot.jsx MenuSpot): these pages are cached, so what runs now is asked in the browser; the
// last answer, the turns and «already seen in this tab» are shared with the site's own pages.
const MARKS = { ru: 'Реклама', en: 'Advertising' };
const spotLine = (lang) => `<script>(function(){var L=[].slice.call(document.querySelectorAll('.is-spot,.gs-spot-top')),K='gridstudio.spot',T=K+'.turns',S=K+'.seen',turn=null,item=null;
function get(s,k){try{return JSON.parse(s.getItem(k))}catch(e){}}function set(s,k,v){try{s.setItem(k,JSON.stringify(v))}catch(e){}}
function count(click){if(navigator.webdriver)return;fetch('/api/catalog/spot/count',{method:'POST',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:item.id,click:click,phone:innerWidth<761})}).catch(function(){})}
function seen(){var a=get(sessionStorage,S)||[];if(a.indexOf(item.id)<0){set(sessionStorage,S,a.concat(item.id));count(false)}}
function draw(x){var a=(x&&x.items||[]).filter(function(i){return i.kind==='menu'});if(!a.length){L.forEach(function(e){e.hidden=true});return}
if(turn===null){var t=get(localStorage,T)||{};turn=typeof t.menu==='number'?t.menu+1:Math.floor(Math.random()*1000);t.menu=turn%1000000;set(localStorage,T,t)}item=a[turn%a.length];
L.forEach(function(e){e.href=item.href;e.title=item.name;e.setAttribute('aria-label',item.name+', ${MARKS[lang]}');e.firstElementChild.innerHTML=item.shape;var b=e.querySelector('b');if(b)b.textContent=item.name;e.hidden=false;e.onclick=function(){count(true)}});
if(typeof IntersectionObserver==='function'){var o=new IntersectionObserver(function(r){if(r.some(function(e){return e.isIntersecting})){o.disconnect();seen()}},{threshold:.5});L.forEach(function(e){o.observe(e)})}}
draw(get(localStorage,K));fetch('/api/catalog/spot',{credentials:'omit'}).then(function(r){return r.ok?r.json():null}).then(function(x){if(x){set(localStorage,K,x);draw(x)}}).catch(function(){})})()</script>`;

// The menu folded to icons, one choice for the whole site (src/shell/SiteShell.jsx MENU_KEY).
const FOLD = `<script>(function(){var k='gridstudio.menu',r=document.documentElement,b=document.querySelector('.shell-foot button');function set(f){r.classList.toggle('is-folded',f);b.setAttribute('aria-expanded',!f)}
try{set(localStorage.getItem(k)==='folded');b.hidden=false;b.onclick=function(){var f=!r.classList.contains('is-folded');r.classList.add('is-folding');set(f);localStorage.setItem(k,f?'folded':'open')}}catch(e){}})()</script>`;

// The New Year lights, as on the site's other pages (scripts/season.mjs: December 1 – January 14 in Moscow, one choice to put them out).
const SEASON = `<div class="season-garland" aria-hidden="true"><i></i><i></i></div><script>var season;(function(){var d=new Date(Date.now()+108e5),m=d.getUTCMonth();season=m===11||m===0&&d.getUTCDate()<15;try{if(season&&localStorage.getItem('gridstudio.garland')!=='off')document.documentElement.dataset.lights='on'}catch(e){}})()</script>`;

const STYLE = `:root{--gs-font:'Onest','SF Pro Display',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;--gs-ground:#1e1e24;--gs-side:#17171c;--gs-surface:#26262e;--gs-raised:#2b2b34;--gs-control:#32323d;--gs-control-hover:#3b3b47;--gs-field:#131317;--gs-ink:#f3f2f7;--gs-text:#c9c7d4;--gs-muted:#a3a1b0;--gs-line:#33333e;--gs-accent:#c4b5ed;--gs-accent-hover:#d5c9f4;--gs-accent-ink:#1c1728;--gs-feature:#3a315f;--gs-feature-control:#524780;--gs-out:cubic-bezier(.2,.8,.2,1);--gs-side-width:249px;interpolate-size:allow-keywords}
@view-transition{navigation:auto}
::view-transition-group(shell-side),::view-transition-group(shell-tabs){animation:none}::view-transition-old(shell-side),::view-transition-old(shell-tabs){display:none}::view-transition-new(shell-side),::view-transition-new(shell-tabs){animation:none}::view-transition-old(root){animation-duration:.16s}::view-transition-new(root){animation-duration:.26s}
*{box-sizing:border-box}body{display:grid;grid-template-columns:var(--gs-side-width) minmax(0,1fr);align-items:start;min-height:100dvh;margin:0;background:var(--gs-ground);color:var(--gs-ink);font:15px/1.5 var(--gs-font)}
a{color:inherit;text-decoration:none}h1,h2,p,ul,ol,figure{margin:0;padding:0}ul,ol{list-style:none}img{display:block}:focus-visible{outline:2px solid var(--gs-accent);outline-offset:2px}
.shell-side{position:sticky;top:0;width:var(--gs-side-width);display:flex;flex-direction:column;height:100dvh;padding:0 12px;overflow:hidden auto;overscroll-behavior:contain;background:var(--gs-side);color:var(--gs-text);font:500 15px/1.3 var(--gs-font);scrollbar-width:none;view-transition-name:shell-side}
.shell-brand{display:flex;align-items:center;gap:10px;min-height:44px;margin:15px 0 19px;padding:0 12px;border-radius:8px;color:var(--gs-ink);font-size:17px;font-weight:700;letter-spacing:-.01em}.shell-brand svg{flex:none;width:26px;height:26px;stroke:var(--gs-accent);stroke-width:2.7}
.shell-nav{display:flex;flex-direction:column;gap:2px}.shell-nav h2{margin:18px 0 4px;padding:0 12px;color:var(--gs-muted);font-size:13px;font-weight:600;line-height:1.4}
.shell-item{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:8px;transition:background-color .16s,color .16s}.shell-item svg{flex:none}.shell-item:hover{background:#ffffff0a;color:var(--gs-ink)}.shell-item[aria-current]{background:var(--gs-control);color:var(--gs-ink);font-weight:600}.shell-group .shell-item{min-height:40px}
.shell-side .is-spot{min-height:50px}.is-spot i{display:block;color:#9492a3;font-size:12px;font-style:normal;font-weight:400;line-height:1.3}.is-spot b{font-weight:inherit}.is-spot .is-spot-mark,.gs-spot-top{display:none}.shell-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.shell-item small{color:var(--gs-muted);font-size:13px;font-variant-numeric:tabular-nums}
.shell-body{display:flex;flex-direction:column;min-width:0;min-height:100dvh}main{flex:1;display:flex;flex-direction:column;gap:32px;width:100%;max-width:1760px;margin:0 auto;padding:24px 32px 32px}main>*{min-width:0}
.shell-footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 24px;width:calc(100% - 64px);max-width:1696px;margin:0 auto;padding:18px 0 24px;border-top:1px solid var(--gs-line);color:var(--gs-text);font-size:14px}.shell-footer a{display:inline-flex;align-items:center;gap:8px;min-height:32px;transition:color .16s}.shell-footer a:hover{color:var(--gs-ink)}.shell-footer-end{display:flex;align-items:center;gap:20px;margin-left:auto}
.languages{display:inline-grid;grid-template-columns:1fr 1fr;gap:2px;padding:2px;border:1px solid #ffffff1f;border-radius:7px;font-size:12px;letter-spacing:.04em}.shell-footer .languages>*{display:grid;place-items:center;min-width:30px;min-height:0;padding:2px 6px;border-radius:5px;font-weight:400}.languages a{opacity:.6}.languages a:hover{opacity:1}.languages b{background:#ffffff1a}
.shell-top{display:flex;align-items:center;gap:10px;width:100%;max-width:1760px;min-height:44px;margin:0 auto;padding:20px 32px 0}.shell-top>:first-child{flex:1;min-width:0}[data-lights=on] .shell-top{padding-top:42px}.search{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 14px;border:1px solid transparent;border-radius:8px;background:var(--gs-field);color:var(--gs-muted);transition:border-color .16s}.search:focus-within{border-color:var(--gs-accent)}.search svg{flex:none}.search input[type=search]{flex:1;min-width:0;height:42px;padding:0;border:0;outline:0;background:none;color:var(--gs-ink);font:inherit;appearance:none}.search input::placeholder{color:var(--gs-muted)}
.bulb{display:none;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:8px;background:var(--gs-surface);cursor:pointer;transition:background-color .16s}.bulb:hover{background:var(--gs-control)}.bulb .cap{fill:#9492a3}.bulb .glass{fill:#4a4359;transition:fill .3s}[data-lights=on] .bulb .glass{fill:#ffcf7a}
.account{flex:none;max-width:220px;padding:0 14px}.account span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account.is-in{padding:0 12px 0 6px}.account :is(img,i){flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;object-fit:cover;background:#4a4163;font-style:normal}.shell-tabs,.shell-sheet:not(:popover-open){display:none}
.season-garland{position:absolute;z-index:3;top:0;left:var(--gs-side-width);right:0;height:33px;overflow:hidden;pointer-events:none;opacity:.85}:root:not([data-lights=on]) .season-garland{display:none}.season-garland i{position:absolute;inset:0;background:url(/assets/season/garland-wire.svg) 50% 0/450px 33px repeat-x}.season-garland i+i{background-image:url(/assets/season/garland-lights.svg);animation:season-breathe 7s ease-in-out infinite}@keyframes season-breathe{50%{opacity:.45}}:root[data-lights=on] .shell-brand svg{background:url(/assets/season/mark-snow.svg) center/contain no-repeat}:root[data-lights=on] main{padding-top:44px}
h1{font-size:36px;font-weight:700;letter-spacing:-.02em;line-height:1.15;text-wrap:balance}main h2{font-size:21px;font-weight:700;letter-spacing:-.01em;line-height:1.3}.lead{max-width:34em;color:var(--gs-text);font-size:17px;line-height:1.5;text-wrap:pretty}
.buttons{display:flex;flex-wrap:wrap;gap:10px}.button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:44px;max-width:100%;padding:0 18px;border-radius:8px;background:var(--gs-control);font-weight:600;transition:background-color .16s,scale .16s var(--gs-out)}.button:hover{background:var(--gs-control-hover)}.button:active{scale:.97}.button.primary{background:var(--gs-accent);color:var(--gs-accent-ink)}.button.primary:hover{background:var(--gs-accent-hover)}.button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.stage{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:14px;background:var(--gs-field);container-type:inline-size}.stage>*{position:absolute;inset:0}.stage img:not(.is-grid){width:100%;height:100%;object-fit:cover}
main:has(.is-grid) :is(.pic,.stage){aspect-ratio:2/1}img.is-grid{width:126%;max-width:none;height:auto;margin:-1% 0 0 -13%;aspect-ratio:1200/630}
.look{transition:opacity .45s ease,visibility .45s}${LATER.map((at) => `.p${at}`).join()}{opacity:0;visibility:hidden}${LATER.map((at) => `${chosen(at)} .p0`).join()}{opacity:0;visibility:hidden}${LATER.map((at) => `${chosen(at)} .p${at}`).join()}{opacity:1;visibility:visible}
${LATER.map((at) => `.q${at}`).join()},${LATER.map((at) => `${chosen(at)} .q0`).join()}{display:none}${LATER.map((at) => `${chosen(at)} .q${at}`).join()}{display:inline-flex}
.picks{display:grid;gap:14px}.pick{position:relative;min-width:0}.pick input{position:absolute;opacity:0;pointer-events:none}.pick label{display:block;cursor:pointer}.pic{display:block;overflow:hidden;border-radius:10px;background:var(--gs-raised);outline:2px solid transparent;outline-offset:2px;transition:outline-color .2s}.pic img{transition:scale .5s var(--gs-out)}.pic{aspect-ratio:16/9}.pic img:not(.is-grid){width:100%;height:100%;object-fit:cover}:is(label,a):hover>.pic img{scale:1.04}
.pick input:checked+label .pic{outline-color:var(--gs-accent)}.pick input:focus-visible+label .pic{outline-color:var(--gs-ink)}.pick-name{display:block;margin-top:8px;overflow:hidden;font-weight:500;text-overflow:ellipsis;white-space:nowrap}a.pick-name:hover{color:var(--gs-accent)}
.steps{display:grid;gap:12px}.steps li{display:grid;grid-template-columns:30px minmax(0,1fr);gap:14px;font-size:16px;line-height:1.45}.steps li>span{padding-top:3px}.steps b{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--gs-feature);font-size:14px}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips a{display:flex;align-items:center;min-height:42px;padding:0 16px;border-radius:8px;background:var(--gs-surface);color:#d8d6e2;font-weight:500;white-space:nowrap;transition:background-color .16s,color .16s}.chips a:hover{background:var(--gs-control);color:var(--gs-ink)}.chips a[aria-current]{background:#4a4163;color:var(--gs-ink)}
@keyframes shell-rise{from{opacity:0;translate:0 14px}}@media(prefers-reduced-motion:no-preference){main>*{animation:shell-rise .5s var(--gs-out) backwards}main>:nth-child(2){animation-delay:50ms}main>:nth-child(3){animation-delay:.1s}main>:nth-child(n+4){animation-delay:.15s}}
@media(prefers-reduced-motion:reduce){@view-transition{navigation:none}*{transition:none!important}}
button.shell-item{width:100%;border:0;background:none;color:var(--gs-muted);font:inherit;text-align:left;cursor:pointer}.shell-item[hidden]{display:none}.shell-foot{position:sticky;bottom:0;margin:auto -12px 0;padding:12px;background:linear-gradient(transparent,var(--gs-side) 12px)}.shell-foot svg:nth-of-type(2){display:none}
@media(min-width:1061px){.is-folding body{transition:grid-template-columns .32s var(--gs-out)}.is-folding .shell-side{transition:width .32s var(--gs-out)}.shell-side .shell-item{overflow:hidden}.shell-side small{transition:opacity .2s}
.is-folded{--gs-side-width:68px}.is-folded .shell-label,.is-folded .shell-side small{opacity:0}.is-folded .shell-brand{padding:0 9px}.is-folded .shell-nav h2{height:1px;margin:10px 12px;overflow:hidden;background:var(--gs-line);color:transparent}.is-folded .is-spot{position:relative}.is-folded .is-spot>svg{translate:0 -7px}.is-folded .is-spot .is-spot-mark{position:absolute;right:0;bottom:6px;left:0;display:block;font-size:10px;text-align:center}.is-folded .shell-group{display:none}.is-folded .shell-foot svg:nth-of-type(1){display:none}.is-folded .shell-foot svg:nth-of-type(2){display:inline}}
@media(max-width:1060px){.shell-foot{display:none}}
@media(max-width:1060px) and (min-width:761px){:root{--gs-side-width:66px}.shell-label,.shell-side small,.shell-nav h2,.shell-group{display:none}.shell-item,.shell-brand{justify-content:center;padding:0}.shell-side .is-spot{flex-direction:column;gap:3px}.is-spot .is-spot-mark{display:block;font-size:11px}main,.shell-top{padding-inline:24px}.shell-footer{width:calc(100% - 48px)}}
@media(max-width:760px){.shell-top{padding:14px 16px 0}[data-lights=on] .shell-top{padding-top:34px}.gs-spot-top:not([hidden]){display:grid;place-items:center;align-content:center;gap:2px;flex:none;width:52px;height:44px;border-radius:10px;background:#26262e;color:var(--gs-ink);font:400 10.5px/1.1 var(--gs-font)}.account{width:44px;padding:0!important}.account span{display:none}.season-garland{left:0}body{display:block;padding-bottom:calc(76px + env(safe-area-inset-bottom))}.shell-side{display:none}.shell-body{min-height:0}main{gap:24px;padding:14px 16px 28px}h1{font-size:27px}.lead{font-size:16px}.shell-footer{gap:4px 18px;width:calc(100% - 32px);padding-bottom:16px}.shell-footer-end{margin-left:0}
.shell-tabs{position:fixed;z-index:20;inset:auto 0 0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:var(--gs-side);view-transition-name:shell-tabs}.shell-tabs :is(a,button){display:grid;justify-items:center;align-content:center;gap:5px;min-width:0;min-height:56px;border-radius:8px;color:var(--gs-muted);font:600 12px/1.2 var(--gs-font);border:0;background:none}.shell-tabs span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.shell-tabs [aria-current]{color:var(--gs-accent)}
.shell-sheet:popover-open{display:block;position:fixed;inset:auto 0 0;width:100%;max-width:560px;margin:0 auto;padding:12px 10px calc(14px + env(safe-area-inset-bottom));border:0;border-radius:18px 18px 0 0;background:#17171c;color:var(--gs-text);font:500 16px/1.3 var(--gs-font)}.shell-sheet::backdrop{background:#08080bb8}.shell-sheet .shell-item{min-height:50px;padding:0 14px}.shell-sheet hr{height:1px;margin:8px 14px;border:0;background:#ffffff14}:root[data-lights=on] main{padding-top:32px}
.is-strip{display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:142px;justify-content:start;margin:0 -16px;padding:4px 16px;overflow-x:auto;scrollbar-width:none;scroll-padding:16px;scroll-snap-type:x proximity}.is-strip>*{scroll-snap-align:start}.chips.is-strip{grid-auto-columns:max-content;padding-block:0}.chips [aria-current]{background:#4a4163;color:var(--gs-ink)}}
@media(max-width:380px){.shell-tabs{padding-inline:2px}.shell-tabs :is(a,button){font-size:11.5px;letter-spacing:-.02em}}`;

// The visit goes into the site's statistics like the other pages' (src/site-stats.js countVisit).
export const counter = (page, lang = 'ru') => `<script>(function(){try{if(navigator.webdriver)return;var k='gridstudio.visitor',v=localStorage.getItem(k);if(!/^[A-Za-z0-9_-]{22}$/.test(v||'')){v=btoa(String.fromCharCode.apply(null,crypto.getRandomValues(new Uint8Array(16)))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');localStorage.setItem(k,v)}
var r='';try{var h=new URL(document.referrer).hostname;if(h&&h!==location.hostname)r=h}catch(e){}
fetch('/api/catalog/hit',{method:'POST',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({page:${JSON.stringify(page)},referrer:r,mobile:matchMedia('(pointer: coarse)').matches,lang:'${lang}',visitor:v})}).catch(function(){})}catch(e){}})()</script>`;

const ONEST = 'family=Onest:wght@400..700';
// The whole document. `structured`: JSON-LD objects; `languages`: [{ lang, url }] of the same page; `fonts`: more Google
// Fonts families; `pair`: the address of the page in the other language; `noindex`: a page that is not there.
// A button of these pages into the constructor opens it with only that thing (?only, src/customize/look-state.js
// openClean): someone who came for a background does not get it mixed with an older build of this browser.
const onlyThat = (body) => body.replace(/href="(\/customize\?(?:background|part|tab)=[^"]*)"/g, 'href="$1&amp;only"');
export function seoDocument({ lang = 'ru', origin, url, title, shareTitle, description, image, type = 'website', languages = [], structured, fonts = '', style = '', here = '', group = null, totals = null, pair = '', page, body, noindex = false }) {
  return withMetrika(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}">${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${escape(url)}">`}${languages.map((one) => `<link rel="alternate" hreflang="${one.lang}" href="${escape(one.url)}">`).join('')}
<meta property="og:type" content="${type}"><meta property="og:site_name" content="GridStudio"><meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ru_RU'}"><meta property="og:title" content="${escape(shareTitle)}">
<meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${escape(url)}"><meta property="og:image" content="${escape(image)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#1e1e24"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${ONEST}${fonts}&amp;display=swap"><style>${STYLE}${style}</style>
${structured.map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`).join('')}</head><body>
${SEASON}${menu({ here, group, totals, lang })}<div class="shell-body">${top({ here, lang })}<main>
${onlyThat(body)}
</main>${footer({ lang, pair })}</div>${tabs({ here, lang })}${spotLine(lang)}${noindex ? '' : counter(page, lang)}</body></html>`, origin === METRIKA_ORIGIN);
}
export const stepList = (steps) => `<ol class="steps">${steps.map((step, i) => `<li><b>${i + 1}</b><span>${escape(step)}</span></li>`).join('')}</ol>`;
// Questions of a page: [question, answer, [href, text]?]: the third leads on, to the page about just that. The same
// words go to search engines (faqData). In columns (`.asked`) when there is room for them; the steps (`.how`) stand in a row.
export const FAQ_STYLE = `
.faq{display:grid;gap:8px}.faq details{border-radius:10px;background:var(--gs-surface);transition:background-color .2s}.faq details:hover{background:var(--gs-raised)}.faq summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:50px;padding:8px 18px;border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq svg{flex:none;color:var(--gs-muted);transition:rotate .3s var(--gs-out)}.faq [open] svg{rotate:180deg}
.faq p{max-width:44em;padding:2px 18px 16px;color:var(--gs-text)}.faq details::details-content{height:0;overflow:clip;transition:height .3s var(--gs-out),content-visibility .3s allow-discrete}.faq details[open]::details-content{height:auto}
.faq p a{color:var(--gs-accent);font-weight:600;white-space:nowrap}.faq p a:hover{color:var(--gs-accent-hover)}
.how{display:grid;gap:16px}.how .steps{grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px 28px}
.asked{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:16px 24px}@media(max-width:760px){.asked{grid-template-columns:minmax(0,1fr);gap:8px}.how .steps{grid-template-columns:minmax(0,1fr);gap:12px}}`;
export const questions = (faq, columns = 1) => {
  const size = Math.ceil(faq.length / columns);
  return Array.from({ length: columns }, (_, side) => `<div class="faq">${faq.slice(side * size, (side + 1) * size).map(([q, a, link], at) => `<details name="faq"${at || side ? '' : ' open'}><summary>${escape(q)}${icon('chevron', 18)}</summary><p>${escape(a)}${link ? ` <a href="${escape(link[0])}">${escape(link[1])}</a>` : ''}</p></details>`).join('')}</div>`).join('');
};
export const faqData = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
// Where the page stands on the site, for the line above its title in search results: [[name, path]…].
export const crumbsData = (origin, steps) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [['GridStudio', '/'], ...steps].map(([name, path], at) => ({ '@type': 'ListItem', position: at + 1, name, item: `${origin}${path}` })) });
export const chips = (items) => `<nav class="chips is-strip">${items.map(({ href, name, active }) => `<a href="${href}"${active ? ' aria-current="page"' : ''}>${escape(name)}</a>`).join('')}</nav>`;
