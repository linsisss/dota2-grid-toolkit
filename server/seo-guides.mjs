import { STYLE, counter, escape, seoItems } from './seo-pages.mjs';
import { SAFE, SEO_TOPICS } from './seo-topics.mjs';
import { METRIKA_ORIGIN, withMetrika } from '../scripts/metrika.mjs';

// Answers to what people search (asked for on 2026-10-08: «создать сетку дота 2» and the like found only
// articles and forums): a page per question, drawn here as plain HTML like the workshop's search pages
// (server/seo-pages.mjs) — what the tool does, the steps, the answers to the usual questions (FAQ and HowTo
// structured data) and a big button into the tool. The texts say only what the site really does
// (the install guides: src/catalog/InstallGuide.jsx, src/customize/BackgroundSteps.jsx, FontPicker.jsx).
const FIRST_GUIDES = {
  'sozdat-setku-geroev': {
    title: 'Редактор сетки героев Dota 2 онлайн — создать свою сетку бесплатно',
    h1: 'Создать сетку героев Dota 2 онлайн',
    lead: 'GridStudio — бесплатный редактор сеток героев Dota 2 прямо в браузере. Расставь героев по группам, нарисуй арт из символов или преврати картинку в ASCII-арт, собери сетку по текущей мете — и поставь её в игру одним файлом.',
    image: 'editor', cta: { href: '/editor', text: 'Открыть редактор' }, more: { href: '/grids', text: 'Готовые сетки' },
    features: [
      ['Холст как в игре', 'Размер 1193 × 593 и те же портреты: что видишь в редакторе, то и будет на экране выбора героя.'],
      ['Группы героев', 'Создавай категории — «Керри», «Мид», «Мои мейны» — и перетаскивай героев мышью.'],
      ['Арты из символов', 'Рисуй прямо на сетке символами, которые Dota действительно показывает, или вставь готовый арт из библиотеки.'],
      ['Картинка в ASCII-арт', 'Загрузи любую картинку — редактор сам переведёт её в символы для сетки.'],
      ['Сетка «По мете»', 'Герои по ролям и винрейту текущего патча по данным STRATZ — за один клик.'],
      ['Без установки', 'Всё работает в браузере, файлы сохраняются в «Студии», а со входом — в аккаунте на любом устройстве.'],
    ],
    steps: ['Открой редактор и создай файл в «Студии» (или открой готовую сетку из мастерской).', 'Добавь группы, перетащи героев, при желании — арт из символов.', 'Нажми «Экспортировать» — скачается файл hero_grid_config.json. Как положить его в игру — в инструкции «Как поставить сетку героев в Dota 2».', 'В Dota 2 открой «Герои» и выбери свою сетку в списке «Сортировка» внизу слева.'],
    faq: [
      ['Это бесплатно?', 'Да, полностью: редактор, мастерская и установка — без оплаты и без регистрации. Вход нужен только чтобы публиковать работы и хранить файлы в аккаунте.'],
      ['Нужно что-то скачивать?', 'Нет, редактор работает в браузере. Скачивается только сам файл сетки hero_grid_config.json.'],
      ['Можно ли сделать несколько сеток?', 'Да: в одном файле может быть сколько угодно сеток, в игре они переключаются в списке «Сортировка».'],
      ['Забанят ли за свою сетку?', 'Нет. Сетка героев — встроенная функция Dota 2, редактор лишь собирает тот же файл, который игра пишет сама.'],
      ['Где взять готовые сетки?', 'В мастерской GridStudio сотни сеток от пользователей: любую можно скачать или открыть в редакторе и переделать под себя.'],
    ],
  },
  'kak-postavit-setku-geroev': {
    title: 'Как поставить сетку героев в Dota 2 — папка, файл и команда',
    h1: 'Как поставить сетку героев в Dota 2',
    lead: 'Сетка героев хранится в одном файле — hero_grid_config.json в папке твоего аккаунта Steam. Поставить её можно вручную или одной командой PowerShell, которая всё сделает сама.',
    image: 'workshop', cta: { href: '/grids', text: 'Выбрать сетку' }, more: { href: '/editor', text: 'Сделать свою' },
    sections: [
      ['Способ 1. Командой PowerShell (Windows)', ['На странице сетки нажми «Как поставить в Dota» → «Командой PowerShell» и скопируй команду.', 'Нажми Win, набери PowerShell и нажми Enter.', 'Вставь команду и нажми Enter. Она сама найдёт папку аккаунта, открытого сейчас в Steam, попросит закрыть Dota 2 и заменит сетки, а прежние сохранит копией.']],
      ['Способ 2. Файлом вручную', ['Скачай сетку — браузер сохранит файл hero_grid_config.json в «Загрузки».', 'Открой папку Steam\\userdata\\<ID аккаунта>\\570\\remote\\cfg. ID аккаунта — это код друга в Dota 2; на сайте можно вставить ссылку на профиль Steam, и он покажет точный путь.', 'Закрой Dota 2 и положи файл в эту папку с заменой. Имя должно быть ровно hero_grid_config.json — если браузер назвал его «hero_grid_config (1).json», убери « (1)».']],
      ['После установки', ['Запусти Dota 2, открой «Герои» и выбери сетку в списке «Сортировка» внизу слева.']],
    ],
    faq: [
      ['Сетка не появилась — что делать?', 'Проверь, что Dota 2 была закрыта, когда ты клал файл, что файл называется ровно hero_grid_config.json и что он лежит в папке того аккаунта Steam, под которым ты играешь.'],
      ['Пропадут ли мои старые сетки?', 'Файл заменяется целиком. Команда PowerShell сохраняет прежний файл копией и даёт команду, чтобы вернуть его. Чтобы оставить свои сетки, открой новую в редакторе: она добавится к твоему файлу.'],
      ['Где найти ID аккаунта?', 'Это код друга в Dota 2 (вкладка «Друзья»). Или вставь на сайте ссылку на свой профиль Steam — путь к папке найдётся сам.'],
      ['Это безопасно?', 'Да: сетка героев — встроенная функция игры, файл тот же, что Dota 2 создаёт сама.'],
    ],
  },
  'fon-glavnogo-menyu-dota-2': {
    title: 'Свой фон в Dota 2 — как поставить картинку, GIF или видео в меню',
    h1: 'Свой фон главного меню Dota 2',
    lead: 'В Dota 2 нет настройки фона меню, но его можно заменить своим: картинкой, GIF или видео. GridStudio собирает готовый файл для игры прямо в браузере — ничего не загружается на сервер.',
    image: 'background', cta: { href: '/customize', text: 'Сделать фон' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    features: [
      ['Картинка, GIF или видео', 'PNG, JPEG, WebP, GIF, MP4 и WebM до 50 МБ. Из видео выбираешь отрезок до 30 секунд, звук убирается.'],
      ['Превью как в игре', 'Видно меню Dota с твоим фоном: кадр можно двигать, масштабировать, размыть и затемнить.'],
      ['За героем и под сеткой', 'Можно заменить фон и на странице героя, и под сеткой героев — в том же файле.'],
      ['Готовые фоны', 'В мастерской сотни фонов от пользователей: аниме, Dota 2, природа, космос.'],
    ],
    steps: ['Открой конструктор и перетащи картинку, GIF или видео (или выбери готовый фон в мастерской).', 'Выбери пропорции экрана и кадр, при желании — размытие и затемнение.', 'Нажми «Собрать и установить» и скопируй команду PowerShell: она сама найдёт Dota 2, разложит файлы и включит русскую озвучку.', 'Без команды: скачай сборку «Только файл» и скопируй папку game из архива в dota 2 beta с заменой, затем поставь в Dota русский язык озвучки.', 'Запусти Dota 2: фон уже в главном меню.'],
    faq: [
      ['Почему нужна русская озвучка?', 'Моды Dota 2 читает только из папки языка озвучки, а папку для английского не читает. Интерфейс при этом может остаться английским.'],
      ['Как убрать фон?', 'На странице оформления внизу есть кнопка «Убрать из Dota»: она даст команду, которая уберёт всё от GridStudio. Вручную — удали файл pak02_dir.vpk из папки game\\dota_russian и перезапусти игру.'],
      ['Фон пропал после обновления', 'После крупного обновления Dota меню иногда меняется: удали файл и собери фон заново — настройки сохранены в «Студии».'],
      ['Это безопасно?', SAFE],
    ],
  },
  'shrift-dota-2': {
    title: 'Как поменять шрифт в Dota 2 — любой шрифт с кириллицей',
    h1: 'Поменять шрифт в Dota 2',
    lead: 'Шрифт чата, меню и сетки героев в Dota 2 можно заменить своим. GridStudio показывает, как он будет выглядеть в игре, и собирает архив под имена файлов Dota — в браузере, бесплатно.',
    image: 'font', cta: { href: '/customize?tab=font', text: 'Выбрать шрифт' }, more: { href: '/guides', text: 'Гайды по оформлению' },
    features: [
      ['Готовые шрифты с кириллицей', 'Подборка свободных шрифтов, которые нормально выглядят в Dota.'],
      ['Свой шрифт', 'Загрузи любой TTF или OTF — подойдут статичные шрифты (вариативные Dota не понимает).'],
      ['Превью в игре', 'Видно чат, меню и сетку героев с выбранным шрифтом до установки.'],
    ],
    steps: ['Открой страницу шрифта и выбери шрифт или загрузи свой.', 'Нажми «Собрать и установить» и скопируй команду PowerShell — она поставит шрифт сама и сохранит прежние файлы.', 'Вручную: выбери «Только файл», затем в Steam открой Dota 2 → «Свойства» → «Установленные файлы» → «Обзор», зайди в game\\dota\\panorama\\fonts, сохрани копию папки и скопируй туда файлы из архива с заменой.', 'Если есть папка %TEMP%\\fontconfig — удали её, затем перезапусти Dota 2.'],
    faq: [
      ['Как вернуть стандартный шрифт?', 'В Steam: Dota 2 → «Свойства» → «Установленные файлы» → «Проверить целостность файлов игры». Или нажми на странице оформления «Убрать из Dota» и вставь команду в PowerShell.'],
      ['Шрифт не поменялся', 'Удали папку %TEMP%\\fontconfig (вставь %TEMP% в адресную строку проводника) и перезапусти игру.'],
      ['Это безопасно?', SAFE],
    ],
  },
};
// The first four, and a page per system of the site (server/seo-topics.mjs).
export const SEO_GUIDES = { ...FIRST_GUIDES, ...SEO_TOPICS };
export const seoGuidePaths = () => Object.keys(SEO_GUIDES).map((slug) => `/${slug}`);

const WORDS = {
  ru: { how: 'Как это сделать', faq: 'Частые вопросы', more: 'Ещё о Dota 2 на GridStudio', foot: 'GridStudio — сетки героев, фоны и шрифты для Dota 2. Бесплатно, в браузере.', locale: 'ru_RU',
    nav: [['/customize', 'Оформление'], ['/editor', 'Редактор'], ['/grids', 'Сетки героев'], ['/backgrounds', 'Фоны'], ['/workshop', 'Мастерская'], ['/guides', 'Гайды'], ['/dotadle', 'Dotadle']] },
  en: { how: 'How to do it', faq: 'Questions', more: 'More for Dota 2 on GridStudio', foot: 'GridStudio — hero grids, backgrounds and fonts for Dota 2. Free, in the browser.', locale: 'en_US',
    nav: [['/customize?lang=en', 'Customization'], ['/editor?lang=en', 'Editor'], ['/workshop?lang=en', 'Workshop'], ['/guides?lang=en', 'Guides'], ['/dotadle?lang=en', 'Dotadle']] },
};
// `list(section, tag, page)`: the workshop's list for a page's gallery, as in seoPage.
export function seoGuide(slug, { origin, list = null }) {
  const page = Object.hasOwn(SEO_GUIDES, slug) ? SEO_GUIDES[slug] : null;
  if (!page) return null;
  const lang = page.lang || 'ru', words = WORDS[lang];
  const url = `${origin}/${slug}`, image = `${origin}/assets/og/${page.image}.jpg`;
  const steps = page.steps || page.sections.flatMap(([, list]) => list);
  const structured = [
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: page.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'HowTo', name: page.h1, description: page.lead, image, step: steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })) },
  ];
  const others = Object.entries(SEO_GUIDES).filter(([key, other]) => key !== slug && (other.lang || 'ru') === lang).map(([key, other]) => `<li><a href="/${key}">${escape(other.h1)}</a></li>`).join('');
  // The same page in the other language, for search engines and as a link in the header.
  const pair = page.pair || Object.keys(SEO_GUIDES).find((key) => SEO_GUIDES[key].pair === slug), other = lang === 'en' ? 'ru' : 'en';
  const languages = pair ? `<link rel="alternate" hreflang="${lang}" href="${escape(url)}"><link rel="alternate" hreflang="${other}" href="${escape(`${origin}/${pair}`)}">` : '';
  const gallery = page.gallery && list ? seoItems(page.gallery.section, page.gallery.tag, list, 12) : '';
  const body = [
    gallery ? `<h2>${escape(page.gallery.title)}</h2>${gallery}` : '',
    page.features ? `<ul class="features">${page.features.map(([name, text]) => `<li><b>${escape(name)}</b><span>${escape(text)}</span></li>`).join('')}</ul>` : '',
    page.steps ? `<h2>${words.how}</h2><ol>${page.steps.map((step) => `<li>${escape(step)}</li>`).join('')}</ol>` : '',
    ...(page.sections || []).map(([title, list]) => `<h2>${escape(title)}</h2><ol>${list.map((step) => `<li>${escape(step)}</li>`).join('')}</ol>`),
    `<h2>${words.faq}</h2><dl class="faq">${page.faq.map(([q, a]) => `<dt>${escape(q)}</dt><dd>${escape(a)}</dd>`).join('')}</dl>`,
  ].join('\n');
  return withMetrika(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(page.title)} | GridStudio</title><meta name="description" content="${escape(page.lead)}"><link rel="canonical" href="${escape(url)}">${languages}
<meta property="og:type" content="article"><meta property="og:site_name" content="GridStudio"><meta property="og:locale" content="${words.locale}"><meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.lead)}"><meta property="og:url" content="${escape(url)}"><meta property="og:image" content="${escape(image)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#15141a"><style>${STYLE}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,520px);gap:32px;align-items:center;margin-top:26px}.hero img{width:100%;height:auto;border-radius:14px;border:1px solid #ffffff1c}
.features{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin:28px 0 0;padding:0;list-style:none}.features li{display:grid;align-content:start;gap:4px;padding:14px 16px;border:1px solid #ffffff1c;border-radius:12px;background:#1b1922}.features span{color:#afa7bf;font-size:14px}
ol li{margin:6px 0}.faq{margin:0;max-width:860px}.faq dt{margin-top:18px;font-weight:600}.faq dd{margin:4px 0 0;color:#afa7bf}.others{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px 20px;margin:0;padding:0;list-style:none}.others a{color:#c4b5ed}
@media(max-width:860px){.hero{grid-template-columns:1fr}}</style>
${structured.map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`).join('')}</head><body>
<header><a href="/">GridStudio</a><nav>${words.nav.map(([href, name]) => `<a href="${href}">${name}</a>`).join('')}${pair ? `<a href="/${pair}" hreflang="${other}">${other.toUpperCase()}</a>` : ''}</nav></header>
<main><div class="hero"><div><h1>${escape(page.h1)}</h1><p class="lead">${escape(page.lead)}</p>
<p class="cta"><a href="${page.cta.href}">${escape(page.cta.text)}</a><a href="${page.more.href}">${escape(page.more.text)}</a></p></div>
<img src="${escape(image)}" alt="${escape(page.h1)}" width="1200" height="630"></div>
${body}
<h2>${words.more}</h2><ul class="others">${others}</ul>
</main><footer>${words.foot}</footer>${counter(`seo:guide/${slug}`, lang)}</body></html>`, origin === METRIKA_ORIGIN);
}
