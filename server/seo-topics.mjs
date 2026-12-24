// More answer pages for search (2026-12-24, the owner: «чтобы его больше выдавало по common запросам … можешь
// делать отдельные страницы для систем»): one per system of the site, chosen by what people really type
// (Yandex Metrika's search phrases of the last two months). Drawn by server/seo-guides.mjs like the first
// four; nginx lists the addresses. Only what the site does today, and no page that repeats another.
//
// Beyond the first pages' fields: `gallery` — live works of the workshop ({ section, tag }); `links` — the
// pages it leads on to; `lang: 'en'` with `pair` — an English page and the Russian one about the same.
export const SAFE = 'Valve формально не разрешает менять файлы игры, но банов за то, что видишь только ты — фон меню, шрифт, интерфейс, — не известно: это ничего не даёт в игре. Сетка героев — вообще встроенная функция Dota 2, это не мод.';
const SAFE_EN = 'Valve does not formally allow changing game files, but no bans are known for what only you can see — the menu background, the font, the interface: it gives nothing in the game. The hero grid is a built-in Dota 2 feature, not a mod.';
const REMOVE = 'На странице оформления внизу есть кнопка «Убрать из Dota»: она даст команду PowerShell, которая уберёт всё, что поставлено с GridStudio, и вернёт шрифты. Вручную — удали из game\\dota_russian файлы pak02–pak05_dir.vpk.';
const RUSSIAN = 'Моды Dota 2 читает только из папки языка озвучки, а папку для английского не читает. Поэтому озвучка переключается на русскую; интерфейс может остаться английским.';
const INSTALL = 'Нажми «Собрать и установить» и скопируй команду PowerShell: она сама найдёт Dota 2, попросит закрыть игру и разложит файлы. Можно скачать и архив, чтобы поставить руками.';

export const SEO_TOPICS = {
  'kastomizaciya-dota-2': {
    title: 'Кастомизация Dota 2 — фон меню, HUD, курсор, шрифт и сетка героев',
    h1: 'Кастомизация Dota 2',
    lead: 'Что в Dota 2 можно поменять под себя и как это сделать без программ: свой фон главного меню, виджеты, вид HUD, курсор, шрифт, портреты и сетка героев. Всё собирается в браузере и ставится одним файлом.',
    image: 'background', cta: { href: '/customize', text: 'Открыть конструктор' }, more: { href: '/workshop', text: 'Готовые работы' },
    features: [
      ['Фон главного меню', 'Картинка, GIF или видео вместо сезонного фона. Отдельно можно поменять фон за героем, под сеткой и на экране загрузки.'],
      ['Меню и виджеты', 'Часы, таймер, кнопки, картинки и видео поверх меню, лишние кнопки и карточки — убрать.'],
      ['HUD в матче', 'Прозрачные или тёмные подложки, размер панелей, место чата, готовые скины.'],
      ['Курсор', 'Своя картинка для каждого курсора Dota или готовый набор.'],
      ['Шрифт и тексты', 'Любой шрифт с кириллицей в чате и меню, свои названия героев и кнопок.'],
      ['Портреты героев', 'Своя картинка или видео вместо портрета — в сетке, на пике и в верхней панели.'],
      ['Сетка героев', 'Группы по ролям, арты из символов и сотни готовых сеток. Это встроенная функция игры.'],
    ],
    steps: ['Открой конструктор: на экране — меню Dota, внизу — разделы с фонами, виджетами, интерфейсом и курсорами.', 'Меняй что хочешь, превью сразу показывает результат. Остальное останется как в игре.', INSTALL, 'Запусти Dota 2. Захочешь что-то поменять — собери заново: новая сборка заменит старую.'],
    faq: [
      ['Нужно ли что-то скачивать или платить?', 'Нет. Сайт бесплатный и работает в браузере; скачивается только готовая сборка для игры.'],
      ['Как вернуть всё как было?', REMOVE],
      ['Почему нужна русская озвучка?', RUSSIAN],
      ['Видят ли это другие?', 'Нет, оформление видишь только ты.'],
      ['Забанят ли за кастомизацию?', SAFE],
      ['Работает ли на macOS и Linux?', 'Да, но команда PowerShell — только для Windows. На других системах файлы кладутся вручную, инструкция есть на сайте.'],
    ],
  },
  'animirovannyj-fon-dota-2': {
    title: 'Анимированный фон для Dota 2 — живые обои в главное меню',
    h1: 'Анимированный фон в меню Dota 2',
    lead: 'Живой фон для главного меню Dota 2: выбери готовое видео из мастерской или собери своё из GIF и роликов. Ниже — самые популярные фоны, любой ставится за пару минут.',
    image: 'backgrounds', cta: { href: '/backgrounds', text: 'Все живые фоны' }, more: { href: '/customize', text: 'Сделать свой' },
    gallery: { section: 'backgrounds', tag: '', title: 'Популярные живые фоны' },
    sections: [
      ['Поставить готовый фон', ['Открой понравившийся фон — он появится в конструкторе прямо в меню Dota.', INSTALL, 'Запусти Dota 2: фон играет по кругу в главном меню.']],
      ['Какое видео подойдёт для своего', ['Короткий зацикленный ролик в 1080p: до 30 секунд и до 50 МБ, лишнее сайт обрежет.', 'MP4, WebM или GIF. Звук убирается.', 'Обои с MoeWalls и MotionBGs подходят без переделки.']],
    ],
    faq: [
      ['Падает ли FPS от живого фона?', 'Фон играет только в меню, в матче его нет. Сайт сжимает видео до 1080p и 30 кадров, чтобы меню не тормозило.'],
      ['Можно ли взять обои из Wallpaper Engine?', 'Если это видеообои — да: загрузи сам видеофайл. Интерактивные сцены Dota показать не может.'],
      ['Вместо фона чёрный экран', 'Так бывает на слишком тяжёлом видео или со старой сборкой после обновления Dota. Собери фон на сайте заново и поставь поверх.'],
      ['Как убрать фон?', REMOVE],
    ],
  },
  'konstruktor-menyu-dota-2': {
    title: 'Конструктор меню Dota 2 — виджеты, фон и кнопки онлайн',
    h1: 'Конструктор меню Dota 2',
    lead: 'Собери своё главное меню Dota 2 мышью: поставь фон, добавь часы, таймер, кнопки и картинки, убери лишнее. На экране — настоящее меню игры, поэтому видно, как всё ляжет рядом с панелями Valve.',
    image: 'background', cta: { href: '/customize', text: 'Открыть конструктор' }, more: { href: '/backgrounds', text: 'Готовые фоны' },
    features: [
      ['Часы и таймер', 'Электронные или со стрелками, обратный отсчёт до любой даты.'],
      ['Картинки, GIF и видео', 'В любом месте меню, любого размера.'],
      ['Кнопки', 'Открывают раздел Dota — например, арсенал — или нужный сайт.'],
      ['Последний матч и лайв', 'Карточка твоего последнего матча, мини-профиль и матч, который сейчас в эфире.'],
      ['Свой виджет', 'Редактор с блоками и шаблонами, а готовые виджеты других пользователей — в библиотеке.'],
      ['Лишнее — убрать', 'Кнопки, новости и карточки на главной можно скрыть, панели — сделать прозрачными.'],
    ],
    steps: ['Открой конструктор на компьютере.', 'Перетащи виджет из полки внизу на меню. Он сам прилипает к краям и колонкам, размер тянется за углы.', 'Выбери фон и то, что убрать из меню.', INSTALL],
    faq: [
      ['Работает ли это в самой Dota?', 'Да, конструктор собирает файлы меню для игры. Виджеты живут только в главном меню, в матче их нет.'],
      ['Можно ли потом изменить меню?', 'Да. Конструктор помнит всё, что ты расставил, а со входом хранит в «Студии». Собери заново — новая сборка заменит старую.'],
      ['Что будет после обновления Dota?', 'После крупного обновления Valve может поменять меню. Тогда собери файл заново: сайт обновляется под новые версии игры.'],
      ['Как убрать своё меню?', REMOVE],
      ['Это безопасно?', SAFE],
    ],
  },
  'hud-dota-2': {
    title: 'HUD для Dota 2 — скины интерфейса и прозрачные панели',
    h1: 'Поменять HUD в Dota 2',
    lead: 'Сделай интерфейс матча прозрачным или тёмным, уменьши нижнюю панель, передвинь чат или поставь готовый HUD-скин. Превью показывает настоящий интерфейс Dota с твоими настройками.',
    image: 'background', cta: { href: '/customize?part=hud', text: 'Настроить HUD' }, more: { href: '/customize?part=hudskin', text: 'HUD-скины' },
    features: [
      ['Подложки панелей', 'Прозрачные, тёмные, фиолетовые или своего цвета. Иконки способностей не меняются.'],
      ['Готовые скины', 'HUD-скины из коллекции d2pfx с превью в матче.'],
      ['Миникарта, таймер, магазин', 'Вид отдельных деталей: миникарты, счёта, таймера, магазина.'],
      ['Чат', 'Место и ширина чата: тяни рамку прямо в превью.'],
      ['Размер панелей', 'Нижнюю панель с миникартой можно сделать меньше.'],
      ['Клик, пинги, денай', 'Цвет стрелок приказа, значок сигнала на карте и знак добитого крипа.'],
    ],
    steps: ['Открой «Вид HUD» в конструкторе — превью переключится на матч.', 'Выбери подложки и размер или готовый скин.', INSTALL, 'Запусти Dota 2 и зайди в любую игру или демо героя.'],
    faq: [
      ['Чем это отличается от HUD из магазина Dota?', 'Скин из магазина — предмет в аккаунте. Здесь меняется вид панелей файлом на твоём компьютере, предметы не затрагиваются.'],
      ['Даёт ли это преимущество?', 'Нет: увеличить миникарту или показать то, чего нет в игре, нельзя.'],
      ['HUD выглядит сломанным', 'Чаще всего мешают моды с других сайтов: Dota смешивает их с этой сборкой. Убери чужие файлы pakNN_dir.vpk из game\\dota_russian и поставь сборку ещё раз.'],
      ['Как вернуть обычный HUD?', REMOVE],
      ['Это безопасно?', SAFE],
    ],
  },
  'kursor-dota-2': {
    title: 'Курсор для Dota 2 — поставить свой или готовый',
    h1: 'Свой курсор в Dota 2',
    lead: 'Поменяй курсор Dota 2: возьми готовый набор или нарисуй свой из картинки. Меняются и обычная стрелка, и курсоры атаки, способностей и союзников — в меню и в матче.',
    image: 'background', cta: { href: '/customize?part=cursor', text: 'Выбрать курсор' }, more: { href: '/kastomizaciya-dota-2', text: 'Что ещё можно поменять' },
    features: [
      ['Готовые наборы', 'Коллекция курсоров с указанием автора у каждого.'],
      ['Свой курсор', 'PNG, WebP, JPG или первый кадр GIF. Одна картинка на все курсоры или своя для каждого.'],
      ['Точка клика', 'Видно, каким местом курсор нажимает, — точку можно передвинуть.'],
    ],
    steps: ['Открой раздел «Курсор» в конструкторе.', 'Выбери набор или загрузи картинку, поправь размер и точку клика.', INSTALL, 'Запусти Dota 2: курсор уже другой, включать ничего не нужно.'],
    faq: [
      ['Как увеличить курсор в Dota 2?', 'Игра берёт размер по масштабу интерфейса: от 32 пикселей. В редакторе картинку можно сделать крупнее внутри этого квадрата, так курсор станет заметнее.'],
      ['Можно ли анимированный курсор?', 'Нет, Dota показывает курсор неподвижной картинкой.'],
      ['Как вернуть стандартный курсор?', REMOVE],
      ['Это безопасно?', SAFE],
    ],
  },
  'portrety-geroev-dota-2': {
    title: 'Свои иконки героев в Dota 2 — поменять портреты',
    h1: 'Свои портреты героев в Dota 2',
    lead: 'Поставь свою картинку или видео вместо портрета любого героя. Меняется вся Dota сразу: карточки в сетке и на выборе героя, верхняя панель и таблица счёта.',
    image: 'background', cta: { href: '/customize?part=portraits', text: 'Поменять портреты' }, more: { href: '/grids', text: 'Сетки героев' },
    steps: ['Открой раздел «Портреты героев» в конструкторе и найди героя.', 'Перетащи картинку, GIF или видео и выбери кадр. Видео оживит карточку при наведении.', 'При желании включи свой портрет и внизу экрана в матче.', INSTALL],
    faq: [
      ['Сколько героев можно поменять?', 'Хоть всех: у каждого своя картинка.'],
      ['Увидят ли это союзники?', 'Нет, портреты меняются только у тебя.'],
      ['Чем это отличается от сетки героев?', 'Сетка раскладывает героев по группам, а портреты меняют сами картинки. Их можно ставить вместе.'],
      ['Как вернуть обычные портреты?', REMOVE],
      ['Это безопасно?', SAFE],
    ],
  },
  'ekran-zagruzki-dota-2': {
    title: 'Свой экран загрузки Dota 2 — картинка, GIF или видео',
    h1: 'Свой экран загрузки в Dota 2',
    lead: 'Пока грузится матч, Dota может показывать твою картинку, GIF или видео. Предмет из магазина для этого не нужен: экран загрузки собирается в браузере и ставится вместе с фоном меню.',
    image: 'background', cta: { href: '/customize?part=loading', text: 'Сделать экран загрузки' }, more: { href: '/backgrounds', text: 'Взять готовый фон' },
    steps: ['Открой раздел «Экран загрузки» в конструкторе.', 'Загрузи свой файл — PNG, JPEG, WebP, GIF, MP4 или WebM до 50 МБ — или оставь тот же фон, что в меню.', 'Выбери кадр: превью показывает экран загрузки как в игре.', INSTALL],
    faq: [
      ['Заменит ли это мой экран загрузки из арсенала?', 'Ты будешь видеть свою картинку. Предмет в аккаунте не меняется, и другие видят всё как раньше.'],
      ['Можно ли разные картинки для меню и загрузки?', 'Да, у меню, экрана загрузки, страницы героя и сетки могут быть разные фоны.'],
      ['Как вернуть обычный экран?', REMOVE],
      ['Это безопасно?', SAFE],
    ],
  },
  'setka-geroev-po-rolyam': {
    title: 'Сетка героев по ролям и мете Dota 2 — собрать автоматически',
    h1: 'Сетка героев по ролям и по мете',
    lead: 'Сетка на пять позиций: керри, мид, оффлейн, поддержка и полная поддержка. Редактор соберёт её сам — из сильных героев текущей меты или из тех, на ком играешь ты.',
    image: 'editor', cta: { href: '/editor?new=1&grid=meta', text: 'Собрать по мете' }, more: { href: '/editor?new=1&grid=mine', text: 'Собрать из моих героев' },
    features: [
      ['По мете', 'Герои каждой позиции с лучшим винрейтом за неделю — для твоего ранга. Под портретами пикрейт и винрейт.'],
      ['Мои герои', 'Вставь ссылку на профиль Steam или код друга: редактор разложит по позициям героев, на которых ты играешь, с числом матчей и винрейтом.'],
      ['По ролям', 'Пустой шаблон на пять групп: героев расставляешь сам.'],
      ['Всё можно править', 'Переставляй героев, добавляй группы, арты и рамки вокруг них.'],
    ],
    steps: ['Открой редактор и выбери шаблон: «По мете», «Мои герои» или «По ролям».', 'Поправь группы и порядок героев.', 'Нажми «Экспортировать»: сетку можно поставить командой PowerShell или файлом hero_grid_config.json.', 'В Dota 2 открой «Герои» и выбери сетку в списке «Сортировка».'],
    faq: [
      ['Откуда статистика?', 'Со STRATZ (stratz.com): рейтинговые матчи за последнюю неделю для меты и твоя история матчей для «Моих героев».'],
      ['Обновляется ли сетка сама?', 'Нет, числа в сетке остаются такими, какими были при создании. Чтобы обновить, собери её заново.'],
      ['Мои матчи не нашлись', 'Включи в настройках Dota «Общедоступная история матчей». Через некоторое время STRATZ их увидит.'],
      ['Есть ли готовые сетки по ролям?', 'Да, в мастерской много сеток от пользователей: любую можно скачать или открыть в редакторе.'],
    ],
  },
  'arty-dlya-setki-geroev': {
    title: 'Арты для сетки героев Dota 2 — рисунок из точек и символов',
    h1: 'Арты и рисунки для сетки героев',
    lead: 'Рисунки в сетке Dota 2 делаются из символов. Возьми готовый арт из библиотеки, преврати картинку в символы или нарисуй сам — и расставь вокруг него героев.',
    image: 'workshop', cta: { href: '/editor', text: 'Открыть редактор' }, more: { href: '/grids', text: 'Готовые сетки с артами' },
    gallery: { section: 'grids', tag: '', title: 'Популярные сетки с артами' },
    sections: [
      ['Картинка в символы', ['В редакторе открой «ASCII-арты» и загрузи картинку.', 'Выбери способ — «Контуры и точки» для чётких линий или строки символов для теней — и поправь контраст.', 'Поставь рисунок на холст: его можно двигать, растягивать и поворачивать.']],
      ['Готовый арт или свой рисунок', ['Библиотека артов — там же: выбери и добавь на холст.', 'Кисть рисует любым символом, есть рамки, отражение и надписи из символов.', 'Скачай сетку или поставь её командой PowerShell.']],
    ],
    faq: [
      ['Почему в игре часть символов пустая?', 'В шрифте Dota есть не все символы: например, точечный шрифт Брайля игра не показывает. Редактор предупреждает о таких и предлагает замену.'],
      ['Сколько символов можно?', 'После 2 000 категорий Dota может тормозить. Счётчик виден в редакторе, а «Оптимизация» уменьшает их число.'],
      ['Подойдёт ли любая картинка?', 'Лучше всего выходят контрастные картинки с простым фоном: лица, силуэты, логотипы.'],
    ],
  },
  // English pages: what people outside Russia type for the same three things.
  'dota-2-hero-grid': {
    lang: 'en', pair: 'sozdat-setku-geroev',
    title: 'Dota 2 hero grid editor online — make a custom grid for free',
    h1: 'Dota 2 hero grid editor',
    lead: 'Make a custom hero grid for Dota 2 in the browser: arrange heroes into groups, draw with symbols, turn a picture into ASCII art, or build a grid from the current meta. Then install it with one file.',
    image: 'editor', cta: { href: '/editor?lang=en', text: 'Open the editor' }, more: { href: '/workshop?lang=en', text: 'Ready-made grids' },
    features: [
      ['A canvas like the game', 'The size of the in-game grid and the same portraits: what you see is what you get.'],
      ['Meta grid', 'The strongest heroes of each position this week for your rank, with STRATZ data.'],
      ['Your heroes', 'Paste a Steam profile link and get the heroes you play, by position, with matches and win rate.'],
      ['Art from symbols', 'A library of ready-made art, a brush and a picture-to-symbols converter.'],
    ],
    steps: ['Open the editor and start from a blank grid, a template or a workshop grid.', 'Arrange the heroes and add art if you like.', 'Press Export: install the grid with a PowerShell command, or put hero_grid_config.json into Steam\\userdata\\<ID>\\570\\remote\\cfg yourself.', 'In Dota 2 open Heroes and pick the grid in the sorting list.'],
    faq: [
      ['Is it free?', 'Yes. You only need to sign in to publish grids or keep files in an account.'],
      ['Can I get banned for a custom grid?', 'No. Hero grids are a built-in Dota 2 feature; the editor makes the same file the game writes.'],
      ['Will I lose my old grids?', 'The file is replaced as a whole. The PowerShell command keeps a copy of the old one and gives you a command to bring it back.'],
    ],
  },
  'dota-2-custom-menu-background': {
    lang: 'en', pair: 'fon-glavnogo-menyu-dota-2',
    title: 'Custom Dota 2 menu background — animated wallpapers from video or GIF',
    h1: 'Custom main menu background for Dota 2',
    lead: 'Replace the Dota 2 main menu background with your own picture, GIF or video, or pick one of the animated backgrounds made by other users. The file is built in your browser.',
    image: 'backgrounds', cta: { href: '/customize?lang=en', text: 'Make a background' }, more: { href: '/workshop?backgrounds&lang=en', text: 'Ready-made backgrounds' },
    gallery: { section: 'backgrounds', tag: '', title: 'Popular animated backgrounds' },
    steps: ['Open the constructor and drop in a picture, GIF or video: PNG, JPEG, WebP, GIF, MP4 or WebM up to 50 MB. A video is cut to 30 seconds.', 'Pick the frame and see it under the real Dota menu.', 'Press “Build and install” and paste the PowerShell command, or download the archive and copy the files yourself.', 'Start Dota 2.'],
    faq: [
      ['Why does the audio language change to Russian?', 'Dota 2 reads mods only from the folder of the audio language, and never from the English one. The interface can stay in English.'],
      ['Does it lower FPS?', 'The background plays only in the menu. Video is converted to 1080p at 30 frames per second.'],
      ['How do I remove it?', 'Press “Remove from Dota” in the constructor and paste the command: it takes away everything installed from GridStudio.'],
      ['Is it safe?', SAFE_EN],
    ],
  },
  'dota-2-customization': {
    lang: 'en', pair: 'kastomizaciya-dota-2',
    title: 'Dota 2 customization — menu, HUD, cursor, font and hero grid',
    h1: 'Dota 2 customization',
    lead: 'What you can change in Dota 2 and how to do it in the browser: the main menu and its background, widgets, the HUD, the cursor, the font, hero portraits and the hero grid. Everything installs as one build.',
    image: 'background', cta: { href: '/customize?lang=en', text: 'Open the constructor' }, more: { href: '/workshop?lang=en', text: 'Workshop' },
    features: [
      ['Main menu', 'Your own background, clocks, timers, buttons, pictures and videos; hide what you do not need.'],
      ['HUD', 'Transparent or dark panels, chat position, ready-made HUD skins.'],
      ['Cursor', 'Your own picture or a ready-made set.'],
      ['Font', 'Any TTF or OTF font in the chat, the menu and the grid.'],
      ['Hero portraits', 'Your picture or video in place of a hero portrait, everywhere in the game.'],
      ['Hero grid', 'Groups, art from symbols and hundreds of grids by other users.'],
    ],
    steps: ['Open the constructor: the screen shows the Dota menu, the shelves below hold backgrounds, widgets, interface and cursors.', 'Change what you like; everything else stays as in the game.', 'Press “Build and install” and paste the PowerShell command, or copy the files by hand.', 'Start Dota 2. A new build replaces the old one.'],
    faq: [
      ['Do I need to install a program?', 'No, everything works in the browser and is free.'],
      ['Do other people see it?', 'No, only you do.'],
      ['How do I put everything back?', 'Press “Remove from Dota” in the constructor and paste the command into PowerShell.'],
      ['Is it safe?', SAFE_EN],
    ],
  },
};
