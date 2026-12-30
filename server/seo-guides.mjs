import { authorName, chips, collect, crumbsData, DOTA_MENU, escape, FAQ_STYLE, faqData, icon, MAX_CHOICES, picture, questions, radio, SEO_PICTURES, seoDocument, stage, stepList, workHref, workPicture } from './seo-shell.mjs';
import { totalsOf } from './seo-pages.mjs';
import { SEO_GUIDES } from './seo-topics.mjs';
import { d2pfxPreview } from '../scripts/d2pfx.mjs';

// Answers to what people search (asked for on 2026-10-08: «создать сетку дота 2» and the like found only
// articles and forums): a page per question (server/seo-topics.mjs), drawn here as plain HTML in the site's frame
// (server/seo-shell.mjs): a line, the button into the tool, a big picture to try things on, the steps and the
// answers (FAQ and HowTo structured data say the same words).
export { SEO_GUIDES };
// When the pages' words last changed, for the sitemap: search engines come back sooner to what is newer.
export const SEO_GUIDES_UPDATED = Date.UTC(2026, 11, 30);
export const seoGuidePaths = () => Object.keys(SEO_GUIDES).map((slug) => `/${slug}`);

// ---- What the big picture shows ------------------------------------------------------------------------
// A look is { items: [{ title, href?, layer, tile }], over, use }: `layer` stands on the big picture, `tile` in the
// row under it; `use`: the link that takes the chosen work.
const shown = (section) => (item) => ({ title: item.title, href: workHref(section, item), ...(section === 'backgrounds' ? { use: `/customize?background=${item.id}` } : {}),
  layer: workPicture(section, item), tile: workPicture(section, item, { alt: item.title, lazy: true }) });
const works = (section) => (list) => (list ? collect(list, section, '', MAX_CHOICES) : []).map(shown(section));
const backgrounds = works('backgrounds'), grids = works('grids');
const own = (name, title) => ({ title, layer: picture(`${SEO_PICTURES}${name}.webp`), tile: picture(`${SEO_PICTURES}${name}.webp`, { alt: title, lazy: true }) });
const HUDS = [['valve', 'Как в Dota'], ['black', 'Black Hud'], ['blue', 'Blue Web Hud'], ['purple', 'Purple Hud'], ['kawaii', 'Kawaii Hud']];
// d2pfx's cursor packs by hrdq: the pictures come from where the constructor takes them (scripts/d2pfx.mjs), never from here.
const CURSORS = ['Earthshaker', 'Diretide', 'Emerald', 'Necronub', 'Holy Flame', 'Chaos Knight'];
const FONTS = [['Playfair Display', 600], ['Comic Relief', 400], ['Cormorant Unicase', 600], ['Oswald', 500]];
// A sheet of eight arts of the editor's library, four in a row.
const ARTS = ['Techies', 'Drow Ranger', 'Undying', 'Vergil', 'Punpun', 'Supra'];
const art = (at) => `<span class="art" role="img" aria-label="${ARTS[at]}" style="background-position:${at % 4 * 100 / 3}% ${Math.floor(at / 4) * 100}%"></span>`;
const FACES = [35, 14, 7, 25, 3, 29, 18];
const FOLDER = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.900a2 2 0 0 1-1.690-.9L9.600 3.900A2 2 0 0 0 7.930 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';
const TREE = `<div class="tree">${['Steam', 'userdata', 'твой ID', '570', 'remote', 'cfg'].map((name, at) => `<span style="--at:${at}">${FOLDER}${name}</span>`).join('')}<b style="--at:6">${icon('files')}hero_grid_config.json</b></div>`;
const CLOCK = '<div class="clock"><b>20:34</b><span>пятница, 25 декабря</span></div>', LOADING = '<div class="loading"><span>Нажми Alt, чтобы увидеть радиус атаки</span><i></i></div>';
const faces = (many) => `<div class="faces">${FACES.slice(0, many).map((at) => `<i style="background-position:${at % 12 * 100 / 11}% ${Math.floor(at / 12) * 50}%"></i>`).join('')}</div>`;
const LOOKS = {
  menu: { items: backgrounds, over: DOTA_MENU, use: true },
  widgets: { items: backgrounds, over: `${DOTA_MENU}${CLOCK}`, use: true },
  loading: { items: backgrounds, over: LOADING, use: true },
  grids: { items: grids, use: true },
  folder: { items: grids, over: TREE },
  positions: { items: (list) => [own('positions', 'По позициям'), ...grids(list).slice(0, MAX_CHOICES - 1)], use: true },
  portraits: { items: grids, over: faces(), use: true },
  hud: { items: () => HUDS.map(([name, title]) => own(`hud-${name}`, title)) },
  cursor: { items: () => CURSORS.map((name) => { const src = d2pfxPreview(`assets/previews/cursors/${encodeURIComponent(`${name} Cursor`)}.webp`); return { title: name, layer: picture(src), tile: picture(src, { alt: name }) }; }),
    note: 'Наборы автора hrdq из коллекции <a href="https://h6rd.github.io/Dota2PornFxWeb/?category=cursors" rel="noreferrer">Dota2PornFX</a>' },
  font: { items: () => FONTS.map(([name, weight]) => ({ title: name, layer: `<div class="words" style="font-family:'${name}';font-weight:${weight}"><b>${name}</b><span>Рошан через 30 секунд, купите сентри</span><small>Герои, арсенал, просмотр, 1234567890</small></div>`,
    tile: `<span class="letters" style="font-family:'${name}';font-weight:${weight}">Абв Dota</span>` })),
    fonts: FONTS.map(([name, weight]) => `&amp;family=${name.replace(/ /g, '+')}:wght@${weight}`).join('') },
  arts: { items: () => ARTS.map((title, at) => ({ title, layer: art(at), tile: art(at) })) },
};

// A page about one background: it plays on the big picture (still for those who asked for less motion), the row has the ones like it.
// What a picture of a background says to a search for pictures.
const named = (item) => `Живой фон «${item.title}» в главном меню Dota 2`;
const moving = (item) => `<video src="/api/catalog/backgrounds/${item.id}/video.webm" poster="/api/catalog/backgrounds/${item.id}/poster.jpg" autoplay muted loop playsinline aria-label="${escape(named(item))}"></video>${workPicture('backgrounds', item, { alt: named(item), className: 'still' })}`;
const about = (page, find) => {
  const [work, ...alike] = [page.work, ...page.alike].map((id) => (find ? find(id) : { id, title: String(id) }));
  return work && [{ ...shown('backgrounds')(work), layer: moving(work), work }, ...alike.filter((item) => item && !(item.tags || []).includes('18+')).map((item) => ({ ...shown('backgrounds')(item), tile: workPicture('backgrounds', item, { alt: named(item), lazy: true }) }))];
};
// The background itself, for a search for videos.
const videoOf = (page, { work }, origin) => ({ '@context': 'https://schema.org', '@type': 'VideoObject', name: page.h1, description: page.lead,
  thumbnailUrl: `${origin}/api/catalog/backgrounds/${work.id}/poster.jpg`, contentUrl: `${origin}/api/catalog/backgrounds/${work.id}/video.webm`,
  ...(work.updated ? { uploadDate: new Date(work.updated).toISOString() } : {}), ...(work.seconds ? { duration: `PT${Math.round(work.seconds)}S` } : {}) });
// The pictures of the steps told in full: the constructor's own screens and what the command prints (scripts/installer.mjs).
const screen = (name, alt) => ({ shots }) => picture(`${SEO_PICTURES}step-${name}${shots ? `-${shots}` : ''}.webp`, { alt, lazy: true });
const WALKS = {
  constructor: screen('constructor', 'Конструктор GridStudio: фон стоит в главном меню Dota 2'),
  build: screen('build', 'Окно «Собрать и установить» с кнопкой «Собрать и получить команду»'),
  terminal: () => `<div class="terminal"><p><span>PS C:\\Users\\user&gt;</span> irm https://gridstudio.me/api/catalog/install/… | iex</p><p>Скачиваю сборку с GridStudio…</p><p>Dota 2: C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta</p><p>&nbsp; dota_russian\\pak02_dir.vpk</p><p class="ok">Готово. Файлов поставлено: 1</p><p>Перезапусти Dota 2.</p></div>`,
  grid: screen('grid', 'Тот же фон под сеткой героев в Dota 2'),
};
const walk = (page) => `<ol class="walk">${page.walk.map(([name, text], at) => `<li><div class="stage">${WALKS[name](page)}</div><h3><b>${at + 1}</b>${escape(page.steps[at])}</h3><p>${escape(text)}</p></li>`).join('')}</ol>`;
// The rest of the site for those who came for one background: [address, name, line, picture].
const cursor = () => picture(d2pfxPreview(`assets/previews/cursors/${encodeURIComponent('Chaos Knight Cursor')}.webp`), { alt: 'Набор курсоров', lazy: true });
// `works`: posters to lay them on; the white lettering needs the darker ones, so not the page's own.
const TOUR = (works) => [
  ['/grids', 'Сетки героев', 'Раскладки с рисунками: готовые или своя в редакторе.', picture(`${SEO_PICTURES}positions.webp`, { alt: 'Сетка героев по позициям', lazy: true })],
  ['/hud-dota-2', 'Вид HUD', 'Прозрачные и тёмные панели, готовые скины.', picture(`${SEO_PICTURES}hud-black.webp`, { alt: 'Тёмный HUD в матче', lazy: true })],
  ['/konstruktor-menyu-dota-2', 'Виджеты в меню', 'Часы, таймер, кнопки и картинки поверх фона.', `${works[1]}${DOTA_MENU}${CLOCK}`],
  ['/portrety-geroev-dota-2', 'Портреты героев', 'Своя картинка или видео вместо портрета.', `<div class="heads">${faces(4)}</div>`],
  ['/kursor-dota-2', 'Курсор', 'Готовый набор или из своей картинки.', cursor()],
  ['/shrift-dota-2', 'Шрифт', 'Любой TTF или OTF в меню, чате и сетке.', `<div class="words" style="font-family:'${FONTS[2][0]}';font-weight:${FONTS[2][1]}"><b>Рошан жив</b><span>Герои, арсенал, 1234567890</span></div>`],
  ['/ekran-zagruzki-dota-2', 'Экран загрузки', 'Картинка или видео, пока грузится матч.', `${works[2]}${LOADING}`],
  ['/minigames', 'Мини-игры и Dotadle', 'Игры из Crownfall и загадка про героя каждый день.', picture(`${SEO_PICTURES}games.webp`, { alt: 'Мини-игра «Сосулечный боец»', lazy: true })],
];
const tour = (items) => `<section class="tour"><h2>Что ещё есть на GridStudio</h2><p class="lead">Это бесплатный сайт для оформления Dota 2. Всё делается в браузере, фон, HUD, курсор и шрифт ставятся одной сборкой.</p>
<ul>${TOUR([0, 2, 3].map((at) => (items[at] || items[0]).tile)).map(([href, name, line, look]) => `<li><a href="${href}"><div class="stage">${look}</div><h3>${name}</h3><p>${line}</p></a></li>`).join('')}</ul></section>`;

const WORDS = {
  ru: { how: 'Как поставить', faq: 'Вопросы', more: 'Что ещё можно поменять', set: 'Поставить', open: 'Открыть', quote: '«»' },
  en: { how: 'How to install', faq: 'Questions', more: 'More for Dota 2', set: 'Install', open: 'Open', quote: '“”' },
};
const GUIDE_STYLE = `${FAQ_STYLE}
.top{display:grid;grid-template-columns:minmax(300px,.63fr) minmax(0,1fr);gap:40px;align-items:center}.top-text{display:grid;gap:16px}.top .buttons{margin-top:8px}
.over{pointer-events:none}.clock{display:grid;align-content:start;justify-items:center;padding-top:11%;color:#fff;text-shadow:0 2px 12px #000}.clock b{font-size:9cqw;font-weight:500;line-height:1}.clock span{font-size:2.5cqw}
.loading{display:grid;align-content:end;justify-items:center;gap:10px;padding:0 20% 7%;color:#fff;font-size:max(12px,2.2cqw);font-weight:600;text-shadow:0 1px 6px #000}.loading i{width:100%;height:4px;border-radius:2px;background:linear-gradient(90deg,#fff 62%,#fff3 0)}
.stage>.faces{inset:auto 0 0;display:flex;justify-content:center;gap:1.200cqw;padding:1.800cqw;background:#0d0c11f0}.faces i{width:11%;aspect-ratio:106/140;border-radius:6px;background:url(${SEO_PICTURES}heroes.webp) 0 0/1200% 300%}
.art{display:block;aspect-ratio:264/200;background:url(${SEO_PICTURES}arts.webp) 0 0/400% 200%}.stage>.look:has(>.art){display:grid;place-items:center;background:#141318}.stage .art{height:92%}.pick .art{margin:6px 14%}
.words{display:grid;align-content:center;gap:2cqw;height:100%;padding:0 7%}.words b{font:inherit;font-size:6.800cqw;line-height:1.1}.words span{font-size:3.500cqw;line-height:1.3}.words small{color:var(--gs-muted);font-size:2.700cqw}.pic:has(.letters,.art){aspect-ratio:auto}.letters{display:grid;place-items:center;height:84px;padding:0 8px;font-size:22px;white-space:nowrap}
main .stage:has(.tree){aspect-ratio:16/9}.tree{display:flex;flex-direction:column;justify-content:center;gap:2px;padding:0 6%;background:var(--gs-field);font-size:clamp(13px,2.4cqw,17px);color:#d8d6e2}.tree>*{display:flex;align-items:center;gap:10px;min-height:min(34px,5cqw);margin-left:calc(var(--at)*3.200cqw)}.tree svg{flex:none;color:var(--gs-accent)}.tree b{align-self:start;min-height:42px;padding:0 14px;border-radius:8px;background:var(--gs-feature);color:#fff}
.try{display:grid;gap:14px}.try-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}.try-head a{min-width:0;color:var(--gs-accent);font-weight:600}.try-head a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.try-head a:hover{color:var(--gs-accent-hover)}.try-head h2{flex:none}.try .picks{grid-template-columns:repeat(var(--n),minmax(0,1fr))}.note{color:var(--gs-muted);font-size:14px}.note a{color:var(--gs-accent)}
.others{display:grid;gap:14px}
.stage video{width:100%;height:100%;object-fit:cover}.stage .still{display:none}@media(prefers-reduced-motion:reduce){.stage video{display:none}.stage .still{display:block}}
.walks,.tour{display:grid;gap:16px}main h3{display:flex;align-items:center;gap:12px;margin:0;font-size:17px;font-weight:600;line-height:1.35}.walk,.tour ul{display:grid;gap:28px 24px}.walk{grid-template-columns:repeat(2,minmax(0,1fr))}.walk li{display:grid;gap:10px;align-content:start}.walk h3{margin-top:4px}.walk h3 b{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;background:var(--gs-feature);font-size:14px}.walk p{max-width:38em;color:var(--gs-text);font-size:16px}
.terminal{display:grid;align-content:center;gap:.7em;padding:0 6%;background:var(--gs-field);font:clamp(11px,2.3cqw,16px)/1.45 ui-monospace,Consolas,monospace}main .terminal p{max-width:none;color:#d8d6e2;font:inherit;overflow-wrap:anywhere}.terminal span{color:var(--gs-muted)}main .terminal .ok{color:#7fd1a0}
.tour ul{grid-template-columns:repeat(4,minmax(0,1fr));margin-top:4px}.tour a{display:grid;gap:4px}.tour .stage{margin-bottom:6px;border-radius:10px}.tour .stage>img:first-child{transition:scale .5s var(--gs-out)}.tour a:hover .stage>img:first-child{scale:1.04}.tour li p{color:var(--gs-text)}.tour .loading{font-size:max(10px,3.4cqw)}.tour .clock b{font-size:14cqw}.tour .clock span{font-size:4.2cqw}
.heads{display:grid;place-items:center;background:#0d0c11}.heads .faces{display:grid;grid-template-columns:repeat(4,1fr);gap:3cqw;width:90%}.heads .faces i{width:auto}
.tour .words{align-content:center;gap:4cqw}.tour .words b{font-size:15cqw}.tour .words span{font-size:6cqw}
@media(max-width:1180px){.tour ul{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:760px){.walk{grid-template-columns:minmax(0,1fr)}.tour ul{gap:20px 14px}main h3{font-size:16px}.tour li p{font-size:14px}.top .note{order:3;margin-top:-6px}}
@media(max-width:1180px){.top{grid-template-columns:minmax(260px,.8fr) minmax(0,1fr);gap:28px}h1{font-size:30px}}
@media(max-width:760px){main{gap:22px}.top{grid-template-columns:minmax(0,1fr);gap:16px}.top-text{display:contents}.top h1{order:0}.top .lead{margin-top:-8px}.top .stage{order:1}.top .buttons{order:2;display:grid;margin:0}.top .button{min-height:48px}
.others{order:-1}.others h2{display:none}.try .picks{grid-template-columns:none}.try-head a{display:none!important}}`;

// `list(section, tag, page)`: the workshop's list, for the works on the page; `find(id)`: one background, or null.
export function seoGuide(slug, { origin, list = null, find = null }) {
  const page = Object.hasOwn(SEO_GUIDES, slug) ? SEO_GUIDES[slug] : null;
  if (!page) return null;
  const lang = page.lang || 'ru', words = WORDS[lang], look = LOOKS[page.look], items = page.work ? about(page, find) : look.items(list);
  if (!items) return null;
  const url = `${origin}/${slug}`, image = `${origin}/assets/og/${page.image}.jpg`;
  const structured = [
    crumbsData(origin, [[page.name, `/${slug}`]]),
    faqData(page.faq),
    { '@context': 'https://schema.org', '@type': 'HowTo', name: page.h1, description: page.lead, image, step: page.steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, ...(page.walk ? { name: text, text: page.walk[i][1] } : { text }) })) },
    ...(page.work && find ? [videoOf(page, items[0], origin)] : []),
  ];
  // The same page in the other language, for search engines and in the footer.
  const pair = page.pair || Object.keys(SEO_GUIDES).find((key) => SEO_GUIDES[key].pair === slug) || '';
  const languages = pair ? [{ lang, url }, { lang: lang === 'en' ? 'ru' : 'en', url: `${origin}/${pair}` }] : [];
  const others = Object.entries(SEO_GUIDES).filter(([, other]) => (other.lang || 'ru') === lang).map(([key, other]) => ({ href: `/${key}`, name: other.name, active: key === slug }));
  // The folders stand over the row's pictures: there is nothing to choose, the works are only links.
  const still = page.look === 'folder', english = lang === 'en' ? '&lang=en' : '';
  const layers = still ? [] : items.map((item, at) => `<div class="look p${at}">${item.layer}</div>`);
  const big = stage(layers.length || still ? layers : [picture(image.slice(origin.length), { alt: page.h1 })], layers.length || still ? look.over : '');
  const tiles = items.map((item, at) => {
    const name = item.href ? `<a class="pick-name" href="${escape(item.href + english)}">${escape(item.title)}</a>` : `<span class="pick-name">${escape(item.title)}</span>`;
    return `<li class="pick">${still ? `<a href="${escape(item.href)}" tabindex="-1"><span class="pic">${item.tile}</span></a>` : `${radio(at)}<label for="t${at}"><span class="pic">${item.tile}</span></label>`}${name}</li>`;
  }).join('');
  const use = look.use ? items.map((item, at) => (item.href ? `<a class="q${at}" href="${escape((item.use || item.href) + english)}"><span>${(item.use || item.href).startsWith('/customize') ? words.set : words.open} ${words.quote[0]}${escape(item.title)}${words.quote[1]}</span></a>` : '')).join('') : '';
  const body = `<section class="top"><div class="top-text"><h1>${escape(page.h1)}</h1><p class="lead">${escape(page.text)}</p>
<div class="buttons"><a class="button primary" href="${escape(page.cta.href)}">${escape(page.cta.text)}</a><a class="button" href="${escape(page.more.href)}">${escape(page.more.text)}</a></div>${page.work && find ? `<p class="note">Фон «${escape(items[0].title)}» из мастерской${authorName(items[0].work) ? `, автор публикации ${items[0].work.creator?.key ? `<a href="/workshop?creator=${escape(items[0].work.creator.key)}">${escape(authorName(items[0].work))}</a>` : escape(authorName(items[0].work))}` : ''}</p>` : ''}</div>${big}</section>
${tiles ? `<section class="try"><div class="try-head"><h2>${escape(page.tryOn)}</h2>${use}</div><ul class="picks is-strip" style="--n:${Math.max(4, items.length)}">${tiles}</ul>${look.note ? `<p class="note">${look.note}</p>` : ''}</section>` : ''}
${page.walk ? `<section class="walks"><h2>${page.how}</h2>${walk(page)}</section>` : ''}
${page.walk ? '' : `<section class="how"><h2>${page.how || words.how}</h2>${stepList(page.steps)}${page.stratz ? '<p class="note"><a href="https://stratz.com" rel="noreferrer">Powered by STRATZ</a></p>' : ''}</section>`}
<section class="how"><h2>${words.faq}</h2><div class="asked">${questions(page.faq, 2)}</div></section>
${page.tour ? tour(items) : ''}
<section class="others"><h2>${page.tour ? 'Другие инструкции' : words.more}</h2>${chips(others)}</section>`;
  return seoDocument({ lang, origin, url, title: `${page.title} | GridStudio`, shareTitle: page.title, description: page.lead, image, type: 'article', languages, structured, fonts: page.tour ? `&amp;family=${FONTS[2][0].replace(/ /g, '+')}:wght@${FONTS[2][1]}` : look.fonts || '', style: GUIDE_STYLE,
    totals: list ? totalsOf(list) : null, pair, page: `seo:guide/${slug}`, body });
}
