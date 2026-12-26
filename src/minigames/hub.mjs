// The «Мини-игры» hub (src/minigames/MinigamesApp.jsx): what the page says about every game. The order is
// the hub's own (action and quick ones first), not Valve's popup order (games/index.js keeps that one).
// name — Russian title (English in src/i18n/en/minigames.js), pitch — a line or two in the site's voice,
// genre and length — the line over the name, kinds — the hub's sections, controls — what it is played with,
// phone — 'any' (fine in any orientation) or 'landscape' (playable, better sideways), accent — the game's colour.
// The art (assets/minigames/hub/<id>.webp, <id>-480.webp and <id>.webm) is made by scripts/make-minigames-hub.mjs.
export const HUB = [
  { id: 'thorns', name: 'Терновый трон', genre: 'Выживание', length: '15 минут', kinds: ['action'], controls: ['keyboard', 'mouse', 'touch'], phone: 'landscape', accent: '#e57ad0',
    pitch: 'Орды Империи против одного героя. Собирай улучшения и дойди до тронного зала.' },
  { id: 'zaug', name: 'Логово Зауга', genre: 'Стрелялка', length: '3 минуты', kinds: ['action'], controls: ['keyboard', 'mouse', 'touch'], phone: 'landscape', accent: '#8f8cff',
    pitch: 'Щит глотает пули своего цвета, враги другого цвета получают двойной урон.' },
  { id: 'race', name: 'Крылатые гонки', genre: 'Раннер', length: '1 минута', kinds: ['quick'], controls: ['keyboard', 'mouse', 'touch'], phone: 'any', accent: '#f0a95b',
    pitch: 'Гонка через каньон на одной кнопке. Обгони всадника, и откроется бесконечный забег.' },
  { id: 'fighter', name: 'Сосулечный боец', genre: 'Файтинг', length: '10 минут', kinds: ['action'], controls: ['keyboard', 'gamepad', 'touch'], phone: 'landscape', accent: '#f07a5b',
    pitch: 'Пять героев, приёмы и связки. Можно вдвоём за одной клавиатурой.' },
  { id: 'chess', name: 'Драконьи шахматы', genre: 'Три в ряд', length: '10–20 минут', kinds: ['think'], controls: ['mouse', 'keyboard', 'touch'], phone: 'landscape', accent: '#7fb4ff',
    pitch: 'Каждый ряд бьёт противника, четыре и пять камней дают способности.' },
  { id: 'castle', name: 'Замкобой', genre: 'Артиллерия', length: '18 уровней', kinds: ['think'], controls: ['keyboard', 'mouse', 'touch'], phone: 'landscape', accent: '#7cc8f0',
    pitch: 'Угол, сила, оружие. Чем меньше выстрелов, тем больше звёзд.' },
  { id: 'fishing', name: 'Рыбалка', genre: 'На реакцию', length: '3 минуты', kinds: ['quick'], controls: ['mouse', 'keyboard', 'touch'], phone: 'landscape', accent: '#5fd0bd',
    pitch: 'Забрось, дождись поклёвки и удержи рыбу в полосе.' },
  { id: 'spoon', name: 'Подрывник Спун', genre: 'Бомбермен', length: '3 минуты на этап', kinds: ['action'], controls: ['keyboard', 'touch'], phone: 'landscape', accent: '#f2c14e',
    pitch: 'Взрывай стены, собирай ключи и не попади под свой огонь.' },
  { id: 'sweeper', name: 'Сапёр Сплин', genre: 'Головоломка', length: '3 минуты', kinds: ['quick', 'think'], controls: ['mouse', 'touch'], phone: 'any', accent: '#93d46b',
    pitch: 'Сапёр на время. Echo Slash открывает одну клетку без риска.' },
];

// Sections of the hub: [id, label].
export const KINDS = [['all', 'Все'], ['quick', 'Быстрые'], ['think', 'На подумать'], ['action', 'Экшен']];
export const inKind = (game, kind) => kind === 'all' || game.kinds.includes(kind);

// The art of a game: the poster in two sizes and the loop (none for sweeper: a still board).
export const HUB_ART = './assets/minigames/hub/';
export const hubArt = (id) => ({ poster: `${HUB_ART}${id}.webp`, small: `${HUB_ART}${id}-480.webp`, loop: id === 'sweeper' ? null : `${HUB_ART}${id}.webm` });

// «Игра дня»: the same one for everybody on a date (local), a different one the next day.
export function gameOfDay(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return HUB[((day * 7) % HUB.length + HUB.length) % HUB.length];
}

// What a best score means: Замкобой keeps the stars of all levels, the others points.
export const bestUnit = (id) => (id === 'castle' ? 'stars' : 'points');

// The last game opened from the hub (for «Продолжить»).
export const LAST_KEY = 'gridstudio.minigames.last';
