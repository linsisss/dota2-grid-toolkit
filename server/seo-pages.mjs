// Pages for search engines (1.8.18; nearly all visitors come from Google and Yandex): /backgrounds and
// /grids with a page per workshop tag, drawn here as plain HTML in the site's frame (server/seo-shell.mjs):
// the most liked items, the first five to try on the big picture. A crawler reads them without JavaScript.
// `text` is the description in the search results, its first sentence also stands on the page. `faq`: the page's own
// questions with links on (2026-12-30, from the phrases of Metrika; [question, answer, [href, text]?]). Also robots.txt
// and sitemap.xml (the site had neither: both answered with the home page). Nothing 18+ is listed.
// nginx sends /backgrounds, /grids, /robots.txt and /sitemap.xml to /api/catalog/seo/….
import { authorName, chips, collect, crumbsData, DOTA_MENU, escape, FAQ_STYLE, faqData, icon, number, picture, questions, radio, seoDocument, stage, stepList, workFile, workHref, workPicture } from './seo-shell.mjs';
const BACKGROUND_COPY = {
  '': { tag: '', h1: 'Фоны для главного меню Dota 2', title: 'Фоны для Dota 2 — живые обои для главного меню, скачать бесплатно',
    text: 'Живые и обычные обои для главного меню Dota 2: аниме, природа, игры, герои. Выбери фон, посмотри его на экране меню и поставь бесплатно.',
    faq: [
      ['Как скачать фон для Dota 2?', 'Открой его и нажми «Собрать и установить»: сайт даст команду или файл для игры. Входить не нужно.'],
      ['Как поставить свой фон?', 'Загрузи картинку, GIF или видео до 50 МБ.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Подойдёт к моему монитору?', 'Да, кадр подгоняется в конструкторе: 16:9, 16:10, 21:9 и 4:3.'],
      ['Можно поставить фон под сетку героев?', 'Да, тот же или другой. Его можно затемнить, чтобы сетка читалась.'],
      ['Упадёт ли FPS?', 'Нет, в матче фона нет. В меню играет сжатое видео: 1080p, 30 кадров.'],
      ['Почему включается русская озвучка?', 'Dota читает моды из папки озвучки, а для английской такой папки нет. Интерфейс может остаться английским.'],
      ['Как убрать фон?', 'В оформлении есть кнопка «Убрать из Dota». Она уберёт всё или только то, что выберешь.'],
      ['Забанят?', 'Valve не разрешает менять файлы игры, но о банах за вид, который видишь только ты, не известно.'],
    ] },
  anime: { tag: 'Аниме', h1: 'Аниме фоны для Dota 2', title: 'Аниме фоны для Dota 2 — живые обои в главное меню',
    text: 'Аниме фоны для меню Dota 2: «Токийский гуль», «Код Гиас», «Берсерк», «Евангелион» и другие. Живые обои, которые ставятся бесплатно за пару минут.',
    faq: [
      ['Какие аниме здесь есть?', '«Токийский гуль», «Код Гиас», «Берсерк», «Евангелион», «Магическая битва» и ещё много других.'],
      ['Моего аниме нет, что делать?', 'Найди ролик или арт и загрузи его сам.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Где скачать живые аниме обои?', 'На MoeWalls и MotionBGs. Ролик до 30 секунд сразу подойдёт.'],
      ['Есть аниме сетки героев?', 'Да, их ставят вместе с фоном.', ['/grids/anime', 'Аниме сетки']],
    ] },
  'dota-2': { tag: 'Dota 2', h1: 'Фоны с героями Dota 2', title: 'Фоны с героями Dota 2 для главного меню',
    text: 'Фоны главного меню с героями Dota 2: Invoker, Windranger, Arc Warden, Ember Spirit и другие. Картинки и живые обои, ставятся бесплатно.',
    faq: [
      ['Какие герои есть?', 'Invoker, Windranger, Arc Warden, Ember Spirit, Shadow Fiend, Phantom Assassin и другие.'],
      ['Можно вернуть старый фон Dota?', 'Да, если найдёшь его картинку или видео: загрузи файл в конструктор.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Можно поставить фон за героя?', 'Да, на странице героя за моделью может быть фон меню или другой.'],
      ['Можно поменять портрет героя?', 'Да, на свою картинку или видео.', ['/portrety-geroev-dota-2', 'Свои портреты']],
    ] },
  games: { tag: 'Игры', h1: 'Фоны из других игр для Dota 2', title: 'Фоны из игр для меню Dota 2 — Sekiro, Warcraft, Dark Souls',
    text: 'Фоны из других игр для главного меню Dota 2: Sekiro, Warcraft, Dark Souls, NieR: Automata, Minecraft. Поставь готовый или загрузи свой ролик.',
    faq: [
      ['Из каких игр есть фоны?', 'Sekiro, Warcraft, Dark Souls, NieR: Automata, Minecraft и другие.'],
      ['Можно поставить свою запись из игры?', 'Да, ролик MP4 или WebM до 50 МБ. В фон войдёт до 30 секунд.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Можно поставить фон на загрузку матча?', 'Да, той же сборкой.', ['/ekran-zagruzki-dota-2', 'Свой экран загрузки']],
    ] },
  cute: { tag: 'Милота', h1: 'Милые фоны для Dota 2', title: 'Милые фоны для меню Dota 2 — котики и уютные обои',
    text: 'Милые фоны для главного меню Dota 2: котики, аниме-персонажи, спокойные анимации. Все бесплатные, ставятся за пару минут.',
    faq: [
      ['Можно поставить фото своего кота?', 'Да, подойдёт любая картинка.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Фон слишком яркий', 'Затемни его в конструкторе или размой, чтобы кнопки читались.'],
      ['Есть милые сетки героев?', 'Да, с котиками и сердечками.', ['/grids/cute', 'Милые сетки']],
    ] },
  memes: { tag: 'Мемы', h1: 'Мемные фоны для Dota 2', title: 'Мемные фоны для меню Dota 2 — смешные обои и видео',
    text: 'Мемы на главном экране Dota 2: смешные видео и картинки от пользователей. Выбери готовый фон или поставь свой мем, бесплатно.',
    faq: [
      ['Можно поставить свой мем?', 'Да: картинку, GIF или видео.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Будет ли звук?', 'Нет, фон играет без звука.'],
      ['Друзья увидят мой фон?', 'Нет, он виден только на твоём компьютере.'],
      ['Есть мемные сетки героев?', 'Да, с рисунками из символов.', ['/grids/memes', 'Мемные сетки']],
    ] },
  'dead-inside': { tag: 'Dead inside', h1: 'Dead inside фоны для Dota 2', title: 'Dead inside фоны для Dota 2 — Канеки, Токийский гуль',
    text: 'Dead inside фоны для главного меню Dota 2: Канеки, «Токийский гуль», тёмные аниме-сцены. Живые обои ставятся бесплатно за пару минут.',
    faq: [
      ['Есть фоны с Канеки?', 'Да, Канеки и «Токийский гуль» здесь встречаются чаще всего.'],
      ['Есть фон как у Курседа?', 'Да, и подробная инструкция к нему.', ['/fon-kak-u-kurseda', 'Фон как у Курседа']],
      ['Какой HUD к нему подойдёт?', 'Тёмный или прозрачный, он ставится той же сборкой.', ['/hud-dota-2', 'Поменять HUD']],
      ['Есть такие же сетки героев?', 'Да, с тёмными артами из символов.', ['/grids/dead-inside', 'Dead inside сетки']],
    ] },
  nature: { tag: 'Природа', h1: 'Фоны с природой для Dota 2', title: 'Фоны с природой для меню Dota 2 — трава, лес, зима',
    text: 'Фоны с природой для главного меню Dota 2: трава в тумане, лес, вода, зима, сакура. Спокойные живые обои, ставятся бесплатно.',
    faq: [
      ['Есть фон с травой в тумане?', 'Да, например «Wavy Grass».', ['/workshop?backgrounds&q=grass', 'Найти в мастерской']],
      ['Есть зимние фоны?', 'Да, со снегом и лесом. Поищи в мастерской по слову winter.', ['/workshop?backgrounds&q=winter', 'Зимние фоны']],
      ['Сетка героев на нём будет видна?', 'Да. Под сеткой фон можно сделать темнее, чем в меню.'],
    ] },
  space: { tag: 'Космос', h1: 'Космические фоны для Dota 2', title: 'Космические фоны для меню Dota 2 — планеты и чёрные дыры',
    text: 'Космос в главном меню Dota 2: Сатурн, Луна, Земля, чёрные дыры и туманности. Готовые живые обои, ставятся бесплатно за пару минут.',
    faq: [
      ['Что есть в этом разделе?', 'Сатурн, Луна, Земля, чёрные дыры, туманности.'],
      ['Подойдёт для широкого монитора?', 'Да, выбери в конструкторе 21:9 и поправь кадр.'],
      ['Можно поставить другое видео?', 'Да, любое до 30 секунд.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
    ] },
  abstract: { tag: 'Абстракция', h1: 'Абстрактные фоны для Dota 2', title: 'Абстрактные фоны для меню Dota 2 — тёмные и минимализм',
    text: 'Абстрактные фоны для главного меню Dota 2: спокойные узоры, тёмные сцены, минимализм. Не спорят с кнопками меню, ставятся бесплатно.',
    faq: [
      ['Можно поставить просто чёрный фон?', 'Да, загрузи чёрную картинку.', ['/fon-glavnogo-menyu-dota-2', 'Как поставить свой']],
      ['Фон закроет кнопки?', 'Нет, панели меню остаются сверху. Их тоже можно сделать прозрачнее.', ['/konstruktor-menyu-dota-2', 'Настроить меню']],
      ['Что лучше для слабого компьютера?', 'Картинка: в отличие от видео, её не нужно всё время проигрывать.'],
    ] },
};
const GRID_COPY = {
  '': { tag: '', h1: 'Сетки героев для Dota 2', title: 'Сетки героев Dota 2 — скачать красивые кастомные сетки',
    text: 'Красивые кастомные сетки героев Dota 2 от пользователей: с аниме, артами из символов и рамками. Скачай готовую бесплатно или переделай под себя.',
    faq: [
      ['Как скачать сетку героев?', 'Открой её и нажми «Скачать сетку»: получишь файл или команду PowerShell. Входить не нужно.'],
      ['Куда кидать файл сетки?', 'В папку cfg своего аккаунта Steam.', ['/kak-postavit-setku-geroev', 'Как поставить']],
      ['Как сохранить свои старые сетки?', 'Открой новую в редакторе: она добавится к твоему файлу, и скачаешь всё вместе.'],
      ['Можно поменять героев?', 'Да, любая сетка открывается в редакторе.', ['/sozdat-setku-geroev', 'Создать сетку']],
      ['Есть сетки по ролям и позициям?', 'Да, а ещё такую можно собрать по мете автоматически.', ['/setka-geroev-po-rolyam', 'Сетка по ролям']],
      ['Как сделать сетку с картинкой?', 'Редактор переведёт картинку в символы.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Сколько сеток можно поставить?', 'Сколько угодно. Они лежат в одном файле и переключаются в «Сортировке».'],
      ['Забанят?', 'Нет, сетка героев встроена в Dota 2.'],
    ] },
  anime: { tag: 'Аниме', h1: 'Аниме сетки героев для Dota 2', title: 'Аниме сетки героев Dota 2 — скачать бесплатно',
    text: 'Аниме сетки героев для Dota 2 с рисунками из символов. Скачай готовую бесплатно или открой в редакторе и поменяй героев под себя.',
    faq: [
      ['Как сделать сетку со своим персонажем?', 'Загрузи картинку в редактор, он переведёт её в символы.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Можно поменять героев и оставить рисунок?', 'Да, в редакторе герои и рисунок двигаются отдельно.'],
      ['Есть аниме фоны для меню?', 'Да, их можно поставить и под сетку.', ['/backgrounds/anime', 'Аниме фоны']],
    ] },
  cute: { tag: 'Милота', h1: 'Милые сетки героев для Dota 2', title: 'Милые сетки героев Dota 2 — котики и сердечки',
    text: 'Милые сетки героев для Dota 2: котики, сердечки и рисунки из символов на экране выбора героя. Скачай готовую бесплатно или собери свою.',
    faq: [
      ['Как добавить котика в свою сетку?', 'Возьми арт из библиотеки редактора или загрузи картинку.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Можно поменять героев?', 'Да, открой сетку в редакторе и перетащи нужных.'],
      ['Есть милые фоны для меню?', 'Да.', ['/backgrounds/cute', 'Милые фоны']],
    ] },
  frames: { tag: 'Рамки', h1: 'Сетки героев с рамками для Dota 2', title: 'Сетки героев с рамками для Dota 2 — аккуратные раскладки',
    text: 'Сетки героев Dota 2, где герои разложены по аккуратным рамкам. Нужного героя легко найти на пике. Скачай готовую или нарисуй свою рамку.',
    faq: [
      ['Как сделать рамку в своей сетке?', 'В редакторе есть конструктор рамок: выбери символы и протяни её на холсте.', ['/sozdat-setku-geroev', 'Создать сетку']],
      ['Рамки не съедут в игре?', 'Нет, со шрифтом Dota они встают как на превью. Если шрифт свой, включи в нём «Рисунки в сетке героев не съедут».'],
      ['Можно разложить героев по ролям?', 'Да, редактор сделает это сам.', ['/setka-geroev-po-rolyam', 'Сетка по ролям']],
    ] },
  'hero-focused': { tag: 'С упором на героя', h1: 'Сетки с упором на героя для Dota 2', title: 'Сетки героев Dota 2 с упором на героя — арт и мейн',
    text: 'Сетки героев Dota 2 вокруг одного героя: большой арт из символов и герои под рукой. Для тех, кто играет на любимом персонаже.',
    faq: [
      ['Как сделать сетку под своего мейна?', 'Возьми арт героя из библиотеки или загрузи картинку и расставь остальных вокруг.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Можно собрать сетку из моих героев?', 'Да, редактор возьмёт тех, на ком ты играешь.', ['/setka-geroev-po-rolyam', 'Из моих героев']],
      ['Можно поменять портрет героя?', 'Да, на свою картинку или видео.', ['/portrety-geroev-dota-2', 'Свои портреты']],
    ] },
  memes: { tag: 'Мемы', h1: 'Мемные сетки героев для Dota 2', title: 'Мемные сетки героев Dota 2 — смешные рисунки',
    text: 'Смешные сетки героев для Dota 2 с мемами из символов. Скачай готовую бесплатно или переведи свой мем в рисунок для экрана выбора героя.',
    faq: [
      ['Как сделать сетку со своим мемом?', 'Загрузи картинку в редактор, он переведёт её в символы.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Союзники увидят мою сетку?', 'Нет, она видна только тебе.'],
      ['Есть мемные фоны для меню?', 'Да.', ['/backgrounds/memes', 'Мемные фоны']],
    ] },
  'dead-inside': { tag: 'Dead inside', h1: 'Dead inside сетки героев для Dota 2', title: 'Dead inside сетки героев Dota 2 — тёмные арты',
    text: 'Dead inside сетки героев для Dota 2: тёмные арты из символов на экране выбора героя. Скачай готовую бесплатно или сделай свою.',
    faq: [
      ['Как сделать такую же со своим артом?', 'Загрузи контрастную картинку в редактор.', ['/arty-dlya-setki-geroev', 'Как сделать рисунок']],
      ['Есть такие же фоны для меню?', 'Да, с Канеки и «Токийским гулем».', ['/backgrounds/dead-inside', 'Dead inside фоны']],
      ['Можно поменять шрифт в Dota?', 'Да, в меню, чате и сетке.', ['/shrift-dota-2', 'Поменять шрифт']],
    ] },
};
export const SEO_SECTIONS = {
  backgrounds: { copy: BACKGROUND_COPY, name: 'Фоны для Dota 2', all: 'Все фоны', more: '/workshop?backgrounds', make: { href: '/customize', text: 'Загрузить свой' },
    lead: 'Выбери фон, он сразу появится на экране меню.', use: 'Поставить', alt: 'Фон',
    steps: ['Открой фон: он появится в конструкторе, на экране меню', 'Нажми «Собрать и установить» и вставь команду в PowerShell', 'Запусти Dota 2'],
    guides: [['/fon-glavnogo-menyu-dota-2', 'Свой фон меню'], ['/animirovannyj-fon-dota-2', 'Анимированный фон'], ['/ekran-zagruzki-dota-2', 'Экран загрузки'], ['/konstruktor-menyu-dota-2', 'Конструктор меню'], ['/kastomizaciya-dota-2', 'Кастомизация Dota 2'], ['/grids', 'Сетки героев']] },
  grids: { copy: GRID_COPY, name: 'Сетки героев Dota 2', all: 'Все сетки', more: '/workshop', make: { href: '/editor', text: 'Собрать свою' },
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

const LIST_STYLE = `${FAQ_STYLE}
.top{display:grid;grid-template-columns:minmax(320px,.59fr) minmax(0,1fr);overflow:hidden;border-radius:14px;background:var(--gs-feature)}.top .stage{min-height:100%;border-radius:0}.top-text{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:14px;min-width:0;padding:28px 32px}.top h1{font-size:34px}.top .lead{color:#e4def5;font-size:16px}
.top .buttons{max-width:100%;margin-top:6px}.top .button:not(.primary){background:var(--gs-feature-control)}.top .button:not(.primary):hover{background:#5f5291}
.top .picks{grid-template-columns:repeat(5,minmax(0,74px));gap:12px;margin-top:8px}.top .pic{border-radius:6px}
.items{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.items a{display:block;height:100%;overflow:hidden;border-radius:12px;background:var(--gs-surface);transition:background-color .2s,translate .3s var(--gs-out)}.items a:hover{background:var(--gs-raised);translate:0 -3px}.items .pic{border-radius:0}
.work{display:flex;align-items:center;gap:12px;padding:12px 16px 14px}.face{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;object-fit:cover;background:#4a4163;color:#e6def9;font-style:normal;font-weight:600}.names{flex:1;display:grid;min-width:0}.work b,.work small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.work b{font-size:16px;font-weight:600}.work small{color:var(--gs-muted);font-size:14px}.count,.count span{display:flex;align-items:center;gap:6px}.count{gap:14px;font-size:14px;color:var(--gs-text);font-variant-numeric:tabular-nums}
.more{align-self:center}.empty{color:var(--gs-muted)}.only-phone{display:none}
@media(min-width:1700px){.items{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1180px){.top{grid-template-columns:minmax(0,1fr)}.top .stage{order:-1;min-height:0}.items{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.top-text{align-items:stretch;gap:12px;padding:16px}.top h1{font-size:25px}.top .buttons{display:grid}.top .button{min-height:48px}.top .picks{grid-template-columns:repeat(5,minmax(0,1fr));margin:2px 0 4px}
.only-phone{display:grid;order:-1}.items{grid-template-columns:minmax(0,1fr);gap:12px}}`;

// The page of a section and a tag's slug ('' for the whole section), or null for one there is none of.
// `list(section, tag, page)` gives the workshop's list (most liked first); `image`: the link preview.
export function seoPage(section, slug, { list, origin, image }) {
  const def = Object.hasOwn(SEO_SECTIONS, section) ? SEO_SECTIONS[section] : null, copy = def && Object.hasOwn(def.copy, slug) ? def.copy[slug] : null;
  if (!copy) return null;
  const path = `/${section}${slug ? `/${slug}` : ''}`, url = `${origin}${path}`;
  const items = collect(list, section, copy.tag, ON_PAGE), grid = section === 'grids', tried = items.slice(0, TO_TRY);
  const tags = Object.entries(def.copy).map(([key, value]) => ({ href: `/${section}${key ? `/${key}` : ''}`, name: key ? value.tag : def.all, active: key === slug }));
  const structured = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: copy.h1, description: copy.text, url, inLanguage: 'ru',
    mainEntity: { '@type': 'ItemList', itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: `${def.alt} «${item.title}»`, url: `${origin}${workHref(section, item)}`, image: `${origin}${workFile(section, item)}` })) } };
  const about = slug ? `${copy.text.slice(0, copy.text.indexOf('. ') + 1)} ${def.lead}` : def.lead;
  const look = tried.length ? stage(tried.map((item, at) => workPicture(section, item, { className: `look p${at}` })), grid ? '' : DOTA_MENU) : stage([picture(`/assets/og/${grid ? 'workshop' : 'backgrounds'}.jpg`)]);
  const picks = tried.length > 1 ? `<div class="picks">${tried.map((item, at) => `<div class="pick">${radio(at)}<label for="t${at}" title="${escape(item.title)}"><span class="pic">${workPicture(section, item, { alt: item.title })}</span></label></div>`).join('')}</div>` : '';
  const body = `${chips(tags).replace('class="chips', 'class="only-phone chips')}
<section class="top"><div class="top-text"><h1>${escape(copy.h1)}</h1><p class="lead">${escape(about)}</p>${picks}
<div class="buttons">${tried.map((item, at) => `<a class="button primary q${at}" href="${grid ? workHref(section, item) : `/customize?background=${item.id}`}"><span>${def.use} «${escape(item.title)}»</span></a>`).join('')}<a class="button" href="${def.make.href}">${def.make.text}</a></div></div>${look}</section>
${items.length ? `<ul class="items">${items.map((item, at) => card(section, item, at)).join('')}</ul>` : '<p class="empty">Здесь пока пусто.</p>'}
<a class="button more" href="${def.more}">Показать ещё</a>
<section class="how"><h2>Как поставить</h2>${stepList(def.steps)}</section>
<section class="how"><h2>Вопросы</h2><div class="asked">${questions(copy.faq, 2)}</div></section>
${chips(def.guides.map(([href, name]) => ({ href, name })))}`;
  return seoDocument({ origin, url, title: `${copy.title} | GridStudio`, shareTitle: copy.title, description: copy.text, image, structured: [structured, crumbsData(origin, [[def.name, `/${section}`], ...(slug ? [[copy.tag, path]] : [])]), faqData(copy.faq)], style: LIST_STYLE,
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

// `entries`: [{ path, updated? (ms), image? }] beyond the fixed pages; `image`: a picture for the search of pictures. `lists`:
// when something was last added to a section, by its name.
export function sitemapXML(origin, entries, lists = {}) {
  const fixed = ['/', '/editor', '/workshop', '/workshop?backgrounds', '/customize', '/customize?tab=font', '/minigames', '/guides', '/dotadle', ...seoPaths()].map((path) => ({ path, updated: lists[/^\/(grids|backgrounds)$/.exec(path)?.[1]] }));
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const rows = [...fixed, ...entries].map(({ path, updated, image }) => `<url><loc>${escape(`${origin}${path}`)}</loc>${updated ? `<lastmod>${day(updated)}</lastmod>` : ''}${image ? `<image:image><image:loc>${escape(`${origin}${image}`)}</image:loc></image:image>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>\n`;
}
