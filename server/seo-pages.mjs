// Pages for search engines (1.8.18; nearly all visitors come from Google and Yandex): /backgrounds and
// /grids with a page per workshop tag, drawn here as plain HTML in the site's frame (server/seo-shell.mjs):
// the most liked items, the first five to try on the big picture. A crawler reads them without JavaScript.
// `text` is the description in the search results, its first sentence also stands on the page. Also robots.txt
// and sitemap.xml (the site had neither: both answered with the home page). Nothing 18+ is listed.
// nginx sends /backgrounds, /grids, /robots.txt and /sitemap.xml to /api/catalog/seo/….
import { DOTA_MENU, authorName, chips, collect, escape, icon, number, picture, radio, seoDocument, stage, stepList, workHref, workPicture } from './seo-shell.mjs';
const BACKGROUND_COPY = {
  '': { tag: '', h1: 'Фоны для главного меню Dota 2', title: 'Фоны для Dota 2 — живые обои для главного меню, скачать бесплатно',
    text: 'Видео и картинки для главного меню Dota 2 от пользователей GridStudio. Выбери фон, и сайт соберёт файл для Dota прямо в браузере. Поставить его можно командой PowerShell или вручную. Можно сделать и свой фон из любого видео, GIF или картинки.' },
  anime: { tag: 'Аниме', h1: 'Аниме фоны для Dota 2', title: 'Аниме фоны для меню Dota 2 — живые обои',
    text: 'Аниме-обои для главного меню Dota 2: живые видео и картинки с персонажами из аниме. Любой фон ставится в игру за пару минут, а свой можно собрать из ролика с MoeWalls или MotionBGs.' },
  'dota-2': { tag: 'Dota 2', h1: 'Фоны с героями Dota 2', title: 'Фоны с героями Dota 2 для главного меню',
    text: 'Фоны главного меню с героями и артами Dota 2: арканы, персоны, сцены из трейлеров. Сайт собирает файл в браузере, и фон появляется в меню после перезапуска игры.' },
  games: { tag: 'Игры', h1: 'Фоны из других игр для Dota 2', title: 'Фоны из игр для меню Dota 2',
    text: 'Фоны главного меню Dota 2 из других игр. Выбери понравившийся и поставь его в Dota за пару минут или собери свой из любого видео.' },
  cute: { tag: 'Милота', h1: 'Милые фоны для Dota 2', title: 'Милые фоны для меню Dota 2',
    text: 'Уютные и милые фоны для главного меню Dota 2: котики, пиксель-арт, спокойные анимации. Все бесплатно, ставятся в игру за пару минут.' },
  memes: { tag: 'Мемы', h1: 'Мемные фоны для Dota 2', title: 'Мемные фоны для меню Dota 2',
    text: 'Мемы на главном экране Dota 2: смешные видео и картинки от пользователей GridStudio. Выбери фон и поставь его в игру.' },
  'dead-inside': { tag: 'Dead inside', h1: 'Dead inside фоны для Dota 2', title: 'Dead inside фоны для меню Dota 2',
    text: 'Мрачные dead inside фоны для главного меню Dota 2: тёмные аниме-сцены, дождь, одиночество. Ставятся в игру за пару минут.' },
  nature: { tag: 'Природа', h1: 'Фоны с природой для Dota 2', title: 'Фоны с природой для меню Dota 2',
    text: 'Спокойные фоны с природой для главного меню Dota 2: лес, трава, вода, закаты. Живые обои, которые не отвлекают от поиска игры.' },
  space: { tag: 'Космос', h1: 'Космические фоны для Dota 2', title: 'Космические фоны для меню Dota 2',
    text: 'Космос в главном меню Dota 2: звёзды, туманности и планеты. Выбери фон или собери свой из любого видео.' },
  abstract: { tag: 'Абстракция', h1: 'Абстрактные фоны для Dota 2', title: 'Абстрактные фоны для меню Dota 2',
    text: 'Абстрактные живые фоны для главного меню Dota 2: градиенты, волны, геометрия. Не перебивают интерфейс и ставятся за пару минут.' },
};
const GRID_COPY = {
  '': { tag: '', h1: 'Сетки героев для Dota 2', title: 'Сетки героев Dota 2 — скачать готовые красивые сетки',
    text: 'Готовые сетки героев Dota 2 от пользователей GridStudio: с артами из символов, рамками и удобной раскладкой героев. Любую можно скачать и поставить в игру или открыть в редакторе и переделать под себя.' },
  anime: { tag: 'Аниме', h1: 'Аниме сетки героев для Dota 2', title: 'Аниме сетки героев Dota 2',
    text: 'Сетки героев Dota 2 с аниме-артами из символов. Скачай готовую или открой её в редакторе и поменяй героев под себя.' },
  cute: { tag: 'Милота', h1: 'Милые сетки героев для Dota 2', title: 'Милые сетки героев Dota 2',
    text: 'Милые сетки героев для Dota 2: котики, сердечки и рисунки из символов прямо на экране выбора героя.' },
  frames: { tag: 'Рамки', h1: 'Сетки героев с рамками для Dota 2', title: 'Сетки героев с рамками для Dota 2',
    text: 'Сетки героев Dota 2, где герои разложены по аккуратным рамкам. Удобно искать нужного героя на пике, а сетка смотрится чисто.' },
  'hero-focused': { tag: 'С упором на героя', h1: 'Сетки с упором на героя для Dota 2', title: 'Сетки героев Dota 2 с упором на героя',
    text: 'Сетки героев Dota 2, собранные вокруг одного героя: большой арт и герои под рукой. Для тех, кто играет на любимом персонаже.' },
  memes: { tag: 'Мемы', h1: 'Мемные сетки героев для Dota 2', title: 'Мемные сетки героев Dota 2',
    text: 'Смешные сетки героев для Dota 2 с мемами из символов. Удиви тиммейтов на экране выбора героя.' },
  'dead-inside': { tag: 'Dead inside', h1: 'Dead inside сетки героев для Dota 2', title: 'Dead inside сетки героев Dota 2',
    text: 'Мрачные dead inside сетки героев для Dota 2: тёмные арты из символов на экране выбора героя.' },
};
export const SEO_SECTIONS = {
  backgrounds: { copy: BACKGROUND_COPY, all: 'Все фоны', more: '/workshop?backgrounds', make: { href: '/customize', text: 'Загрузить свой' },
    lead: 'Выбери фон, он сразу появится на экране меню.', use: 'Поставить', alt: 'Фон',
    steps: ['Открой фон: он появится в конструкторе, на экране меню', 'Нажми «Собрать и установить» и вставь команду в PowerShell', 'Запусти Dota 2'],
    guides: [['/fon-glavnogo-menyu-dota-2', 'Свой фон меню'], ['/animirovannyj-fon-dota-2', 'Анимированный фон'], ['/ekran-zagruzki-dota-2', 'Экран загрузки'], ['/konstruktor-menyu-dota-2', 'Конструктор меню'], ['/kastomizaciya-dota-2', 'Кастомизация Dota 2'], ['/grids', 'Сетки героев']] },
  grids: { copy: GRID_COPY, all: 'Все сетки', more: '/workshop', make: { href: '/editor', text: 'Собрать свою' },
    lead: 'Скачай готовую или поменяй её под себя в редакторе.', use: 'Открыть', alt: 'Сетка героев',
    steps: ['Открой сетку и нажми «Скачать сетку»', 'Положи файл в папку Dota: сайт подскажет путь для твоего Steam', 'Перезапусти Dota 2 и выбери сетку в «Сортировке»'],
    guides: [['/kak-postavit-setku-geroev', 'Поставить сетку'], ['/sozdat-setku-geroev', 'Создать сетку героев'], ['/setka-geroev-po-rolyam', 'Сетка по ролям и мете'], ['/arty-dlya-setki-geroev', 'Арты для сетки'], ['/kastomizaciya-dota-2', 'Кастомизация Dota 2'], ['/backgrounds', 'Фоны меню']] },
};
const ON_PAGE = 24, TO_TRY = 5;

// `at`: the first pictures load at once, the rest when they come near.
function card(section, item, at) {
  const name = authorName(item), face = item.creator?.avatar ? `<img class="face" src="${escape(item.creator.avatar)}" alt="" loading="lazy">` : name ? `<i class="face">${escape([...name][0].toUpperCase())}</i>` : '';
  return `<li><a href="${escape(workHref(section, item))}"><span class="pic">${workPicture(section, item, { alt: `${SEO_SECTIONS[section].alt} «${item.title}»`, lazy: at > 5 })}</span>`
    + `<span class="work">${face}<span class="names"><b>${escape(item.title)}</b><small>${escape(name)}</small></span><span class="count">${item.downloads ? `<span>${icon('download', 16)}${number(item.downloads)}</span>` : ''}<span>${icon('heart', 16)}${number(item.likes)}</span></span></span></a></li>`;
}

const LIST_STYLE = `
.top{display:grid;grid-template-columns:minmax(320px,.59fr) minmax(0,1fr);overflow:hidden;border-radius:14px;background:var(--gs-feature)}.top .stage{min-height:100%;border-radius:0}.top-text{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:14px;min-width:0;padding:28px 32px}.top h1{font-size:34px}.top .lead{color:#e4def5;font-size:16px}
.top .buttons{max-width:100%;margin-top:6px}.top .button:not(.primary){background:var(--gs-feature-control)}.top .button:not(.primary):hover{background:#5f5291}
.top .picks{grid-template-columns:repeat(5,minmax(0,74px));gap:12px;margin-top:8px}.top .pic{border-radius:6px}
.items{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.items a{display:block;height:100%;overflow:hidden;border-radius:12px;background:var(--gs-surface);transition:background-color .2s,translate .3s var(--gs-out)}.items a:hover{background:var(--gs-raised);translate:0 -3px}.items .pic{border-radius:0}
.work{display:flex;align-items:center;gap:12px;padding:12px 16px 14px}.face{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;object-fit:cover;background:#4a4163;color:#e6def9;font-style:normal;font-weight:600}.names{flex:1;display:grid;min-width:0}.work b,.work small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.work b{font-size:16px;font-weight:600}.work small{color:var(--gs-muted);font-size:14px}.count,.count span{display:flex;align-items:center;gap:6px}.count{gap:14px;font-size:14px;color:var(--gs-text);font-variant-numeric:tabular-nums}
.more{align-self:center}.how{display:grid;gap:16px}.how .steps{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 28px}.empty{color:var(--gs-muted)}.only-phone{display:none}
@media(min-width:1700px){.items{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1180px){.top{grid-template-columns:minmax(0,1fr)}.top .stage{order:-1;min-height:0}.items{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.top-text{align-items:stretch;gap:12px;padding:16px}.top h1{font-size:25px}.top .buttons{display:grid}.top .button{min-height:48px}.top .picks{grid-template-columns:repeat(5,minmax(0,1fr));margin:2px 0 4px}
.only-phone{display:grid;order:-1}.items{grid-template-columns:minmax(0,1fr);gap:12px}.how .steps{grid-template-columns:minmax(0,1fr)}}`;

// The page of a section and a tag's slug ('' for the whole section), or null for one there is none of.
// `list(section, tag, page)` gives the workshop's list (most liked first); `image`: the link preview.
export function seoPage(section, slug, { list, origin, image }) {
  const def = Object.hasOwn(SEO_SECTIONS, section) ? SEO_SECTIONS[section] : null, copy = def && Object.hasOwn(def.copy, slug) ? def.copy[slug] : null;
  if (!copy) return null;
  const path = `/${section}${slug ? `/${slug}` : ''}`, url = `${origin}${path}`;
  const items = collect(list, section, copy.tag, ON_PAGE), grid = section === 'grids', tried = items.slice(0, TO_TRY);
  const tags = Object.entries(def.copy).map(([key, value]) => ({ href: `/${section}${key ? `/${key}` : ''}`, name: key ? value.tag : def.all, active: key === slug }));
  const structured = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: copy.h1, description: copy.text, url, inLanguage: 'ru',
    mainEntity: { '@type': 'ItemList', itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.title, url: `${origin}${workHref(section, item)}` })) } };
  const about = slug ? `${copy.text.slice(0, copy.text.indexOf('. ') + 1)} ${def.lead}` : def.lead;
  const look = tried.length ? stage(tried.map((item, at) => workPicture(section, item, { className: `look p${at}` })), grid ? '' : DOTA_MENU) : stage([picture(`/assets/og/${grid ? 'workshop' : 'backgrounds'}.jpg`)]);
  const picks = tried.length > 1 ? `<div class="picks">${tried.map((item, at) => `<div class="pick">${radio(at)}<label for="t${at}" title="${escape(item.title)}"><span class="pic">${workPicture(section, item, { alt: item.title })}</span></label></div>`).join('')}</div>` : '';
  const body = `${chips(tags).replace('class="chips', 'class="only-phone chips')}
<section class="top"><div class="top-text"><h1>${escape(copy.h1)}</h1><p class="lead">${escape(about)}</p>${picks}
<div class="buttons">${tried.map((item, at) => `<a class="button primary q${at}" href="${grid ? workHref(section, item) : `/customize?background=${item.id}`}"><span>${def.use} «${escape(item.title)}»</span></a>`).join('')}<a class="button" href="${def.make.href}">${def.make.text}</a></div></div>${look}</section>
${items.length ? `<ul class="items">${items.map((item, at) => card(section, item, at)).join('')}</ul>` : '<p class="empty">Здесь пока пусто.</p>'}
<a class="button more" href="${def.more}">Показать ещё</a>
<section class="how"><h2>Как поставить</h2>${stepList(def.steps)}</section>
${chips(def.guides.map(([href, name]) => ({ href, name })))}`;
  return seoDocument({ origin, url, title: `${copy.title} | GridStudio`, shareTitle: copy.title, description: copy.text, image, structured: [structured], style: LIST_STYLE,
    here: section, group: { title: 'Подборки', items: tags }, totals: totalsOf(list), page: `seo:${path.slice(1)}`, body });
}
// How many works each section has, for the menu.
export const totalsOf = (list) => ({ grids: list('grids', '', 0).total, backgrounds: list('backgrounds', '', 0).total, guides: list('guides', '', 0)?.total });

// An address the site does not have (nginx sends it to /api/catalog/seo/missing, answered with 404).
const MISSING = {
  ru: { title: 'Такой страницы нет', lead: 'Проверь адрес или открой нужный раздел.', links: [['/', 'На главную'], ['/workshop', 'Сетки героев'], ['/workshop?backgrounds', 'Фоны для меню'], ['/guides', 'Гайды'], ['/editor?files=1', 'Студия']] },
  en: { title: 'There is no such page', lead: 'Check the address or open the section you need.', links: [['/', 'Home page'], ['/workshop?lang=en', 'Hero grids'], ['/workshop?backgrounds&lang=en', 'Menu backgrounds'], ['/guides?lang=en', 'Guides'], ['/editor?files=1&lang=en', 'Studio']] },
};
const MISSING_STYLE = '.missing{display:grid;justify-items:center;align-content:center;gap:14px;flex:1;min-height:60dvh;text-align:center}.missing pre{margin:0 0 6px;color:var(--gs-accent);font:600 clamp(9px,2.6vw,17px)/1.05 ui-monospace,Consolas,monospace}.missing .buttons{justify-content:center;margin-top:10px}';
// 404 drawn as a grid's picture is: out of symbols.
const NUMBER = ['##  ##  ######  ##  ##', '##  ##  ##  ##  ##  ##', '######  ##  ##  ######', '    ##  ##  ##      ##', '    ##  ######      ##'].join('\n');
export function missingPage(lang, { origin, list = null }) {
  const { title, lead, links } = MISSING[lang];
  return seoDocument({ lang, origin, url: `${origin}/`, title: `${title} | GridStudio`, shareTitle: title, description: lead, image: `${origin}/assets/og/default.jpg`, structured: [], style: MISSING_STYLE, page: 'missing', noindex: true, ...(list ? { totals: totalsOf(list) } : {}),
    body: `<section class="missing"><pre aria-hidden="true">${NUMBER}</pre><h1>${title}</h1><p class="lead">${lead}</p><div class="buttons">${links.map(([href, name], at) => `<a class="button${at ? '' : ' primary'}" href="${href}">${name}</a>`).join('')}</div></section>` });
}

// Every SEO page's address, for the sitemap.
export const seoPaths = () => Object.entries(SEO_SECTIONS).flatMap(([section, def]) => Object.keys(def.copy).map((slug) => `/${section}${slug ? `/${slug}` : ''}`));

export const robotsText = (origin) => `User-agent: *\nDisallow: /api/\nAllow: /api/catalog/preview/\nAllow: /api/catalog/backgrounds/\nDisallow: /workshop?moderate\nDisallow: /landing\nDisallow: /design\n\nSitemap: ${origin}/sitemap.xml\n`;

// `entries`: [{ path, updated? (ms) }] beyond the fixed pages.
export function sitemapXML(origin, entries) {
  const fixed = ['/', '/editor', '/workshop', '/workshop?backgrounds', '/customize', '/customize?tab=font', '/minigames', '/guides', '/dotadle', ...seoPaths()].map((path) => ({ path }));
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const rows = [...fixed, ...entries].map(({ path, updated }) => `<url><loc>${escape(`${origin}${path}`)}</loc>${updated ? `<lastmod>${day(updated)}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}
