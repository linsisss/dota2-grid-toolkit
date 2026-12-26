// The answer pages for search (server/seo-guides.mjs draws them): a page per thing the site does, chosen by what
// people really type (Yandex Metrika's search phrases; the first four are of 2026-10-08, the rest of 2026-12-24).
// Shortened on 2026-12-25 («страницы … пустые и с кучей нейрослоп текста»): one line, a big picture to try things
// on, three steps and short answers. Only what the site does today, and no page that repeats another; nginx lists
// the addresses.
//
// `title` and `lead` are for the search results, `text` is the line on the page, `name` the page's chip on the others.
// `look`: what the big picture shows (LOOKS in seo-guides.mjs) and `tryOn` the heading of the row under it.
// The order is the chips' one. `lang: 'en'` with `pair`: an English page and the Russian one about the same. `stratz`: the data is STRATZ's.
const SAFE = 'Valve не разрешает менять файлы игры, но о банах за вид, который видишь только ты, не известно.';
const SAFE_EN = 'Valve does not allow changing game files, but no bans are known for a look that only you can see.';
const REMOVE = 'В оформлении есть кнопка «Убрать из Dota». Она уберёт всё или только то, что выберешь.';
const REMOVE_EN = 'Press “Remove from Dota” in the constructor: it takes away everything, or only what you choose.';
const RUSSIAN = 'Dota читает моды из папки озвучки, а для английской такой папки нет. Интерфейс может остаться английским.';
const RUSSIAN_EN = 'Dota reads mods from the folder of the audio language, and English has none. The interface can stay in English.';
const INSTALL = 'Нажми «Собрать и установить» и вставь команду в PowerShell';
const INSTALL_EN = 'Press “Build and install” and paste the command into PowerShell';
const START = 'Запусти Dota 2';

export const SEO_GUIDES = {
  'kastomizaciya-dota-2': {
    title: 'Кастомизация Dota 2 — фон меню, HUD, курсор, шрифт и сетка героев',
    h1: 'Кастомизация Dota 2', name: 'Кастомизация Dota 2',
    lead: 'Что в Dota 2 можно поменять под себя и как это сделать без программ: свой фон главного меню, виджеты, вид HUD, курсор, шрифт, портреты и сетка героев. Всё собирается в браузере и ставится одним файлом.',
    text: 'Фон меню, HUD, курсор, шрифт, портреты и сетка героев. Собираешь в браузере, ставишь одним файлом.',
    image: 'background', cta: { href: '/customize', text: 'Открыть конструктор' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    look: 'menu', tryOn: 'Примерь фон',
    steps: ['Открой конструктор и поменяй что хочешь', INSTALL, START],
    faq: [
      ['Это видят другие?', 'Нет, только ты.'],
      ['Почему включается русская озвучка?', RUSSIAN],
      ['Как вернуть обычную Dota?', REMOVE],
      ['Забанят?', SAFE],
      ['Работает на macOS и Linux?', 'Да, но команда только для Windows. На других системах файлы кладутся вручную.'],
    ],
  },
  'fon-glavnogo-menyu-dota-2': {
    title: 'Свой фон в Dota 2 — как поставить картинку, GIF или видео в меню',
    h1: 'Свой фон главного меню Dota 2', name: 'Свой фон меню',
    lead: 'В Dota 2 нет настройки фона меню, но его можно заменить своим: картинкой, GIF или видео. GridStudio собирает готовый файл для игры прямо в браузере — ничего не загружается на сервер.',
    text: 'Картинка, GIF или видео вместо сезонного фона.',
    image: 'background', cta: { href: '/customize', text: 'Загрузить свой' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    look: 'menu', tryOn: 'Или возьми готовый',
    steps: ['Перетащи файл в конструктор: до 50 МБ, видео до 30 секунд', 'Поправь кадр прямо на экране меню', INSTALL],
    faq: [
      ['Фон пропал после обновления', 'Собери его заново, настройки сохранены в «Студии».'],
      ['Почему включается русская озвучка?', RUSSIAN],
      ['Как убрать фон?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'animirovannyj-fon-dota-2': {
    title: 'Анимированный фон для Dota 2 — живые обои в главное меню',
    h1: 'Анимированный фон в меню Dota 2', name: 'Анимированный фон',
    lead: 'Живой фон для главного меню Dota 2: выбери готовое видео из мастерской или собери своё из GIF и роликов. Ниже — самые популярные фоны, любой ставится за пару минут.',
    text: 'Видео или GIF, которое играет в главном меню по кругу.',
    image: 'backgrounds', cta: { href: '/backgrounds', text: 'Все живые фоны' }, more: { href: '/customize', text: 'Загрузить своё видео' },
    look: 'menu', tryOn: 'Популярные фоны',
    steps: ['Выбери фон или загрузи ролик в MP4, WebM или GIF', INSTALL, START],
    faq: [
      ['Упадёт ли FPS?', 'Нет, в матче фона нет. В меню играет сжатое видео: 1080p, 30 кадров.'],
      ['Подойдут обои из Wallpaper Engine?', 'Да, если это видео. Интерактивные сцены не подойдут.'],
      ['Вместо фона чёрный экран', 'Собери фон заново: так бывает после обновления Dota или с очень тяжёлым видео.'],
      ['Как убрать фон?', REMOVE],
    ],
  },
  'konstruktor-menyu-dota-2': {
    title: 'Конструктор меню Dota 2 — виджеты, фон и кнопки онлайн',
    h1: 'Конструктор меню Dota 2', name: 'Конструктор меню',
    lead: 'Собери своё главное меню Dota 2 мышью: поставь фон, добавь часы, таймер, кнопки и картинки, убери лишнее. На экране — настоящее меню игры, поэтому видно, как всё ляжет рядом с панелями Valve.',
    text: 'Часы, таймер, кнопки, картинки и видео поверх главного меню. Лишнее можно скрыть.',
    image: 'background', cta: { href: '/customize', text: 'Открыть конструктор' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    look: 'widgets', tryOn: 'Примерь фон под виджет',
    steps: ['Перетащи виджет на меню и растяни до нужного размера', 'Скрой кнопки и карточки, которые мешают', INSTALL],
    faq: [
      ['Виджеты будут в матче?', 'Нет, только в главном меню.'],
      ['Можно потом поменять?', 'Да. Конструктор помнит всё, новая сборка заменит старую.'],
      ['Как убрать?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'hud-dota-2': {
    title: 'HUD для Dota 2 — скины интерфейса и прозрачные панели',
    h1: 'Поменять HUD в Dota 2', name: 'HUD',
    lead: 'Сделай интерфейс матча прозрачным или тёмным, уменьши нижнюю панель, передвинь чат или поставь готовый HUD-скин. Превью показывает настоящий интерфейс Dota с твоими настройками.',
    text: 'Готовые скины или свой вид: прозрачные панели, другой цвет, меньше размер, чат в другом месте.',
    image: 'background', cta: { href: '/customize?part=hud', text: 'Настроить HUD' }, more: { href: '/customize?part=hudskin', text: 'Все скины' },
    look: 'hud', tryOn: 'Посмотри скины в матче',
    steps: ['Выбери скин или настрой панели сам', INSTALL, 'Зайди в демо героя и посмотри'],
    faq: [
      ['Это даёт преимущество?', 'Нет, меняется только вид панелей.'],
      ['HUD выглядит сломанным', 'Обычно мешают моды с других сайтов. Удали чужие файлы pakNN_dir.vpk из game\\dota_russian и поставь сборку ещё раз.'],
      ['Как вернуть обычный?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'kursor-dota-2': {
    title: 'Курсор для Dota 2 — поставить свой или готовый',
    h1: 'Свой курсор в Dota 2', name: 'Курсор',
    lead: 'Поменяй курсор Dota 2: возьми готовый набор или нарисуй свой из картинки. Меняются и обычная стрелка, и курсоры атаки, способностей и союзников — в меню и в матче.',
    text: 'Готовый набор или твоя картинка. Меняются все курсоры: обычный, атака, способность, союзник.',
    image: 'background', cta: { href: '/customize?part=cursor', text: 'Выбрать курсор' }, more: { href: '/kastomizaciya-dota-2', text: 'Кастомизация Dota 2' },
    look: 'cursor', tryOn: 'Готовые наборы',
    steps: ['Выбери набор или загрузи PNG', 'Поправь размер и точку, которой курсор нажимает', INSTALL],
    faq: [
      ['Курсор слишком мелкий', 'Сделай картинку крупнее внутри рамки. Сам размер Dota берёт из масштаба интерфейса.'],
      ['Можно анимированный?', 'Нет, Dota показывает неподвижную картинку.'],
      ['Как вернуть обычный?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'shrift-dota-2': {
    title: 'Как поменять шрифт в Dota 2 — любой шрифт с кириллицей',
    h1: 'Поменять шрифт в Dota 2', name: 'Шрифт',
    lead: 'Шрифт чата, меню и сетки героев в Dota 2 можно заменить своим. GridStudio показывает, как он будет выглядеть в игре, и собирает архив под имена файлов Dota — в браузере, бесплатно.',
    text: 'Любой TTF или OTF в чате, меню и сетке героев. У готовых есть кириллица.',
    image: 'font', cta: { href: '/customize?tab=font', text: 'Выбрать шрифт' }, more: { href: '/kastomizaciya-dota-2', text: 'Кастомизация Dota 2' },
    look: 'font', tryOn: 'Примерь',
    steps: ['Выбери шрифт или загрузи свой, обычный, не вариативный', INSTALL, START],
    faq: [
      ['Шрифт не поменялся', 'Удали папку %TEMP%\\fontconfig и перезапусти игру.'],
      ['Как вернуть обычный?', 'Кнопкой «Убрать из Dota» или проверкой файлов игры в Steam.'],
      ['Забанят?', SAFE],
    ],
  },
  'portrety-geroev-dota-2': {
    title: 'Свои иконки героев в Dota 2 — поменять портреты',
    h1: 'Свои портреты героев в Dota 2', name: 'Портреты героев',
    lead: 'Поставь свою картинку или видео вместо портрета любого героя. Меняется вся Dota сразу: карточки в сетке и на выборе героя, верхняя панель и таблица счёта.',
    text: 'Твоя картинка или видео вместо портрета: в сетке, на выборе героя, в верхней панели и таблице счёта.',
    image: 'background', cta: { href: '/customize?part=portraits', text: 'Поменять портреты' }, more: { href: '/grids', text: 'Сетки героев' },
    look: 'portraits', tryOn: 'Посмотри на сетке', how: 'Как сделать',
    steps: ['Найди героя и перетащи картинку, GIF или видео', 'Выбери кадр', INSTALL],
    faq: [
      ['Сколько героев можно поменять?', 'Всех.'],
      ['Увидят союзники?', 'Нет, только ты.'],
      ['Как вернуть обычные?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'ekran-zagruzki-dota-2': {
    title: 'Свой экран загрузки Dota 2 — картинка, GIF или видео',
    h1: 'Свой экран загрузки в Dota 2', name: 'Экран загрузки',
    lead: 'Пока грузится матч, Dota может показывать твою картинку, GIF или видео. Предмет из магазина для этого не нужен: экран загрузки собирается в браузере и ставится вместе с фоном меню.',
    text: 'Картинка, GIF или видео, пока грузится матч. Предмет из магазина не нужен.',
    image: 'background', cta: { href: '/customize?part=loading', text: 'Сделать экран загрузки' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    look: 'loading', tryOn: 'Примерь',
    steps: ['Загрузи файл до 50 МБ или возьми фон из мастерской', 'Выбери кадр', INSTALL],
    faq: [
      ['Мой экран из арсенала пропадёт?', 'Нет, предмет останется в аккаунте. Другие видят всё как раньше.'],
      ['Можно другую картинку, чем в меню?', 'Да, у меню, загрузки и сетки могут быть разные фоны.'],
      ['Как вернуть обычный?', REMOVE],
      ['Забанят?', SAFE],
    ],
  },
  'sozdat-setku-geroev': {
    title: 'Редактор сетки героев Dota 2 онлайн — создать свою сетку бесплатно',
    h1: 'Создать сетку героев Dota 2 онлайн', name: 'Создать сетку героев',
    lead: 'GridStudio — бесплатный редактор сеток героев Dota 2 прямо в браузере. Расставь героев по группам, нарисуй арт из символов или преврати картинку в ASCII-арт, собери сетку по текущей мете — и поставь её в игру одним файлом.',
    text: 'Расставь героев по группам и нарисуй вокруг что хочешь. Холст такой же, как в игре.',
    image: 'editor', cta: { href: '/editor', text: 'Открыть редактор' }, more: { href: '/grids', text: 'Готовые сетки' },
    look: 'grids', tryOn: 'Что делают другие', how: 'Как сделать',
    steps: ['Начни с пустой сетки или открой готовую', 'Перетащи героев, добавь надписи и рисунок', 'Скачай файл или поставь сетку командой'],
    faq: [
      ['Это бесплатно?', 'Да. Вход нужен, только чтобы публиковать и хранить файлы в аккаунте.'],
      ['Забанят?', 'Нет, сетка героев встроена в Dota 2.'],
      ['Можно несколько сеток?', 'Да, в одном файле сколько угодно. В игре они переключаются в «Сортировке».'],
      ['Можно картинку в сетку?', 'Да. Редактор переведёт её в символы, из которых в Dota и делают рисунки.'],
    ],
  },
  'kak-postavit-setku-geroev': {
    title: 'Как поставить сетку героев в Dota 2 — папка, файл и команда',
    h1: 'Как поставить сетку героев в Dota 2', name: 'Поставить сетку',
    lead: 'Сетка героев хранится в одном файле — hero_grid_config.json в папке твоего аккаунта Steam. Поставить её можно вручную или одной командой PowerShell, которая всё сделает сама.',
    text: 'Одной командой или файлом в папку Steam.',
    image: 'workshop', cta: { href: '/grids', text: 'Выбрать сетку' }, more: { href: '/editor', text: 'Сделать свою' },
    look: 'folder', tryOn: 'Популярные сетки',
    steps: ['Закрой Dota 2', 'Скопируй команду на странице сетки и вставь в PowerShell или положи файл в папку cfg', 'В Dota открой «Герои» и выбери сетку в «Сортировке» внизу слева'],
    faq: [
      ['Сетка не появилась', 'Проверь имя файла: ровно hero_grid_config.json, без «(1)». И что это папка того аккаунта, с которого играешь.'],
      ['Где взять ID?', 'Это твой код друга в Dota 2. Или вставь на сайте ссылку на профиль Steam, он покажет путь.'],
      ['Старые сетки пропадут?', 'Файл заменится целиком. Команда сохранит копию прежнего.'],
      ['Забанят?', 'Нет, сетка героев встроена в Dota 2.'],
    ],
  },
  'setka-geroev-po-rolyam': {
    title: 'Сетка героев по ролям и мете Dota 2 — собрать автоматически',
    h1: 'Сетка героев по ролям и по мете', name: 'Сетка по ролям и мете',
    lead: 'Сетка на пять позиций: керри, мид, оффлейн, поддержка и полная поддержка. Редактор соберёт её сам — из сильных героев текущей меты или из тех, на ком играешь ты.',
    text: 'Пять позиций: из сильных героев недели или из тех, на ком играешь ты.',
    image: 'editor', cta: { href: '/editor?new=1&grid=meta', text: 'Собрать по мете' }, more: { href: '/editor?new=1&grid=mine', text: 'Из моих героев' },
    look: 'positions', tryOn: 'Готовые сетки', how: 'Как сделать', stratz: true,
    steps: ['Выбери «По мете» и свой ранг или вставь ссылку на Steam в «Моих героях»', 'Поправь порядок', 'Поставь сетку в Dota 2'],
    faq: [
      ['Сетка обновляется сама?', 'Нет. Собери её заново, когда захочешь свежие числа.'],
      ['Мои матчи не нашлись', 'Включи в Dota «Общедоступная история матчей» и подожди, пока их увидит STRATZ.'],
      ['Забанят?', 'Нет, сетка героев встроена в Dota 2.'],
    ],
  },
  'arty-dlya-setki-geroev': {
    title: 'Арты для сетки героев Dota 2 — рисунок из точек и символов',
    h1: 'Арты и рисунки для сетки героев', name: 'Арты для сетки',
    lead: 'Рисунки в сетке Dota 2 делаются из символов. Возьми готовый арт из библиотеки, преврати картинку в символы или нарисуй сам — и расставь вокруг него героев.',
    text: 'Рисунки из символов: готовые, из твоей картинки или нарисованные кистью.',
    image: 'workshop', cta: { href: '/editor', text: 'Открыть редактор' }, more: { href: '/grids', text: 'Сетки с артами' },
    look: 'arts', tryOn: 'Арты из библиотеки', how: 'Как сделать',
    steps: ['Открой в редакторе «ASCII-арты»', 'Возьми готовый или загрузи картинку, лучше контрастную', 'Поставь на холст и расставь вокруг героев'],
    faq: [
      ['В игре часть символов пустая', 'В шрифте Dota нет, например, Брайля. Редактор предупредит и предложит замену.'],
      ['Сколько символов можно?', 'Больше 2 000 категорий могут тормозить. Кнопка «Сократить» уменьшит их число.'],
      ['Какая картинка подойдёт?', 'Контрастная с простым фоном: лицо, силуэт, логотип.'],
    ],
  },
  // English pages: what people outside Russia type for the same three things.
  'dota-2-hero-grid': {
    lang: 'en', pair: 'sozdat-setku-geroev',
    title: 'Dota 2 hero grid editor online — make a custom grid for free',
    h1: 'Dota 2 hero grid editor', name: 'Hero grid editor',
    lead: 'Make a custom hero grid for Dota 2 in the browser: arrange heroes into groups, draw with symbols, turn a picture into ASCII art, or build a grid from the current meta. Then install it with one file.',
    text: 'Arrange heroes into groups and draw around them. The canvas is the same as in the game.',
    image: 'editor', cta: { href: '/editor?lang=en', text: 'Open the editor' }, more: { href: '/workshop?lang=en', text: 'Ready-made grids' },
    look: 'grids', tryOn: 'Made by other users', how: 'How to make one', stratz: true,
    steps: ['Start from a blank grid, a meta grid or one from the workshop', 'Drag heroes, add labels and art', 'Install it with a PowerShell command, or put hero_grid_config.json into Steam\\userdata\\<ID>\\570\\remote\\cfg', 'In Dota 2 open Heroes and pick the grid in the sorting list'],
    faq: [
      ['Is it free?', 'Yes. You only sign in to publish grids or keep files in an account.'],
      ['Can I get banned?', 'No, hero grids are built into Dota 2.'],
      ['Will I lose my old grids?', 'The file is replaced as a whole. The command keeps a copy of the old one.'],
      ['Where does the meta come from?', 'From STRATZ: ranked matches of the last week, by position and rank.'],
    ],
  },
  'dota-2-custom-menu-background': {
    lang: 'en', pair: 'fon-glavnogo-menyu-dota-2',
    title: 'Custom Dota 2 menu background — animated wallpapers from video or GIF',
    h1: 'Custom main menu background for Dota 2', name: 'Menu background',
    lead: 'Replace the Dota 2 main menu background with your own picture, GIF or video, or pick one of the animated backgrounds made by other users. The file is built in your browser.',
    text: 'A picture, GIF or video in place of the seasonal background.',
    image: 'backgrounds', cta: { href: '/customize?lang=en', text: 'Upload your own' }, more: { href: '/workshop?backgrounds&lang=en', text: 'Ready-made backgrounds' },
    look: 'menu', tryOn: 'Or take a ready one',
    steps: ['Drop a file into the constructor: up to 50 MB, video up to 30 seconds', 'Adjust the frame right on the menu', INSTALL_EN, 'Start Dota 2'],
    faq: [
      ['Why does the audio switch to Russian?', RUSSIAN_EN],
      ['Does it lower FPS?', 'No, there is no background in a match. The menu plays a compressed video: 1080p, 30 frames.'],
      ['How do I remove it?', REMOVE_EN],
      ['Can I get banned?', SAFE_EN],
    ],
  },
  'dota-2-customization': {
    lang: 'en', pair: 'kastomizaciya-dota-2',
    title: 'Dota 2 customization — menu, HUD, cursor, font and hero grid',
    h1: 'Dota 2 customization', name: 'Dota 2 customization',
    lead: 'What you can change in Dota 2 and how to do it in the browser: the main menu and its background, widgets, the HUD, the cursor, the font, hero portraits and the hero grid. Everything installs as one build.',
    text: 'Menu background, HUD, cursor, font, portraits and the hero grid. Build it in the browser, install it as one file.',
    image: 'background', cta: { href: '/customize?lang=en', text: 'Open the constructor' }, more: { href: '/workshop?backgrounds&lang=en', text: 'Ready-made backgrounds' },
    look: 'menu', tryOn: 'Try a background on',
    steps: ['Open the constructor and change what you like', INSTALL_EN, 'Start Dota 2'],
    faq: [
      ['Do other people see it?', 'No, only you do.'],
      ['Why does the audio switch to Russian?', RUSSIAN_EN],
      ['How do I put everything back?', REMOVE_EN],
      ['Can I get banned?', SAFE_EN],
      ['Does it work on macOS and Linux?', 'Yes, but the command is for Windows only. Elsewhere the files are copied by hand.'],
    ],
  },
};
