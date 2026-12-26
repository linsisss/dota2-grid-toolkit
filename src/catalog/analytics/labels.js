// The words of «Аналитика» for the analytics' ids (scripts/analytics-events.mjs): sections, tools, kinds.
// An id with no word here is shown as it is.
export const SOURCE_LABELS = { telegram: 'Telegram', tiktok: 'TikTok', youtube: 'YouTube', google: 'Google', yandex: 'Яндекс', vk: 'ВКонтакте', discord: 'Discord',
  twitch: 'Twitch', steam: 'Steam', reddit: 'Reddit', bing: 'Bing', duckduckgo: 'DuckDuckGo', other: 'Другой сайт', direct: 'Прямой заход', unknown: 'Неизвестно' };
export const DEVICE_LABELS = { desktop: 'Компьютер', phone: 'Телефон', tablet: 'Планшет', '': 'Неизвестно' };
export const CUSTOMIZE_LABELS = { bg: 'Фон меню', grid: 'Под сеткой героев', hero: 'За героем', loading: 'Экран загрузки', buttons: 'Кнопки меню', menuparts: 'Детали меню',
  hud: 'Вид HUD', hudskin: 'HUD-скин', hudparts: 'Детали HUD', chat: 'Чат', cursor: 'Курсор', click: 'Клик', pings: 'Пинги', deny: 'Денай', items: 'Иконки предметов', font: 'Шрифт', texts: 'Тексты', voice: 'Иконка голоса', ranks: 'Медали рангов' };
export const SCENE_LABELS = { menu: 'Главное меню', grid: 'Сетка героев', hero: 'За героем', loading: 'Загрузка', match: 'Матч', font: 'Шрифт' };
export const TOOL_LABELS = { select: 'Выделение', pencil: 'Кисть', eraser: 'Ластик', lasso: 'Лассо', text: 'Текст', rect: 'Прямоугольник', gradient: 'Градиент', eyedropper: 'Пипетка',
  hand: 'Рука', frame: 'Рамка', line: 'Линия', ellipse: 'Эллипс', fill: 'Заливка' };
export const MODE_LABELS = { heroes: 'Герои', draw: 'Рисование', image: 'Картинка' };
export const EXPORT_LABELS = { dota: 'Файл для Dota', command: 'Команда PowerShell', png: 'Картинка PNG', sketch: 'Эскиз PNG', project: 'Файл проекта', optimized: 'Сокращённый файл' };
export const IMPORT_LABELS = { json: 'Файл сеток', project: 'Проект', image: 'Картинка', ascii: 'Текст или ASCII', text: 'Текст-арт', library: 'Арт из библиотеки', art: 'Арт пользователя', workshop: 'Сетка из мастерской' };
export const FILE_LABELS = { create: 'Новый файл', open: 'Открыл файл', template: 'Из шаблона', duplicate: 'Копия файла', workshop: 'Из мастерской' };
export const ASCII_LABELS = { rows: 'Строки символов', points: 'Контуры и точки', trace: 'Точечный рисунок' };
export const KIND_LABELS = { grid: 'Сетки', background: 'Фоны', art: 'Арты', guide: 'Гайды', profile: 'Профили', comment: 'Комментарии', bg: 'Фон', font: 'Шрифт', all: 'Оформление одним файлом' };
export const WAY_LABELS = { file: 'Файлом', command: 'Командой', editor: 'В редактор', builder: 'В оформление' };
export const SECTION_LABELS = { grids: 'Сетки', backgrounds: 'Фоны', arts: 'Арты', guides: 'Гайды' };
export const PLACE_LABELS = { landing: 'Главная', grids: 'Мастерская: сетки', backgrounds: 'Мастерская: фоны', guides: 'Гайды', menu: 'Меню сайта' };
export const DELIVERY_LABELS = { command: 'Командой PowerShell', file: 'Только файл' };
export const RESULT_LABELS = { ok: 'Поставлено', fail: 'Ошибка', removed: 'Убрано' };
export const STEP_LABELS = { download: 'скачивание', find: 'поиск Dota', copy: 'копирование', remove: 'удаление', grid: 'поиск Steam или копирование', '': '—' };
export const FROM_LABELS = { header: 'Кнопка «Войти»', like: 'Лайк', follow: 'Подписка', report: 'Жалоба', comment: 'Комментарий', guide: 'Гайд', dotadle: 'Dotadle', minigames: 'Мини-игры',
  publish: 'Публикация', customize: 'Оформление', admin: 'Админка', page: 'Страница', editor: 'Редактор', workshop: 'Мастерская', menu: 'Меню сайта', widget: 'Виджет' };
export const LANGUAGE_LABELS = { ru: 'Русский', en: 'English', uk: 'Українська', be: 'Беларуская', kk: 'Қазақша', de: 'Deutsch', pl: 'Polski', uz: 'Oʻzbek', '': 'Неизвестно' };
const COUNTRY = typeof Intl === 'object' && Intl.DisplayNames ? new Intl.DisplayNames(['ru'], { type: 'region' }) : null;
export const countryLabel = (code) => { if (!code) return 'Неизвестно'; try { return COUNTRY?.of(code) || code; } catch { return code; } };
export const label = (map, key) => (key === '' || key === undefined || key === null ? (map[''] || 'Без значения') : map[key] || key);
// «Фильтры и сортировка»: tags (CatalogApp.jsx TAG_IDS), orders, sections of the guides.
export const FILTER_LABELS = { all: 'Все', any: 'Любой экран', popular: 'Популярные', week: 'За неделю', downloads: 'Скачивания', categories: 'Категории', new: 'Новые', mine: 'Свои публикации', grids: 'Вкладка «Сетки»', backgrounds: 'Вкладка «Фоны»',
  anime: 'Аниме', cute: 'Милота', adult: '18+', frames: 'Рамки', 'hero-focus': 'С упором на героя', memes: 'Мемы', 'dead-inside': 'Dead inside', 'dota-2': 'Dota 2', games: 'Игры', nature: 'Природа', space: 'Космос', abstract: 'Абстракция',
  general: 'Гайды: общие', profiles: 'Гайды: профили', miniprofiles: 'Гайды: минипрофили' };
// A mod's or a preset's id as words: «blue-top-bar» → «Blue top bar», «cursor:TI5_20Cursor» → «Курсор: TI5 Cursor».
export const idWords = (id) => { const [section, ...rest] = String(id).split(':'), named = rest.length && CUSTOMIZE_LABELS[section], text = (named ? rest.join(':') : String(id)).replace(/_20/g, ' ').replace(/[-_]+/g, ' ').trim();
  return named ? `${named}: ${text}` : text.charAt(0).toUpperCase() + text.slice(1); };
