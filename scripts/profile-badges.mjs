// Profile badges (asked for on 2026-10-02): admins give the first four on a creator's profile
// (server/profiles.mjs setBadge, POST /admin/profiles/<key>/badges); «Модератор» (2026-10-04) shows while the
// account has the moderator role (server/moderators.mjs) and goes with it; the like ones come by themselves
// from the likes on the creator's published grids, backgrounds and guides — only the higher one shows.
// Shared by the server and the pages (src/catalog/Badges.jsx). A badge looks like its short `word` in its `colour`
// (2026-12-26, the owner's pick out of six packs of drawings; `heart`: a heart after it). `rare` ones come first until
// the profile's owner puts them in their own order.
export const BADGES = Object.freeze([
  { id: 'developer', word: 'разраб', colour: '#b9a5f7', label: 'Разработчик', hint: 'Делает GridStudio', rare: true },
  { id: 'moderator', word: 'модер', colour: '#7db0ff', label: 'Модератор', hint: 'Проверяет сетки, арты, фоны и гайды', role: true },
  { id: 'bughunter', word: 'баги', colour: '#63d68b', label: 'Ловец багов', hint: 'Находит баги и сообщает о них' },
  { id: 'idea', word: 'идеи', colour: '#ffd65c', label: 'Автор идей', hint: 'Идеи этого пользователя появились на сайте' },
  { id: 'sponsor', word: 'донат', colour: '#ffa65a', label: 'Поддержавший', hint: 'Поддерживает разработку сайта', rare: true },
  { id: 'likes100', word: '100', colour: '#ff8299', heart: true, label: '100 лайков', hint: 'Работы собрали 100 лайков', likes: 100 },
  { id: 'likes500', word: '500', colour: '#dd8cff', heart: true, label: '500 лайков', hint: 'Работы собрали 500 лайков', likes: 500, rare: true },
  // Dotadle (asked for on 2026-10-06): the best streak of guessed heroes of the day; kept once reached.
  { id: 'dotadle7', word: '7 дней', colour: '#ff9a62', label: '7 дней подряд в Dotadle', hint: 'Угадал героя дня 7 дней подряд', streak: 7 },
  { id: 'dotadle21', word: '21 день', colour: '#6fd0f7', label: '21 день подряд в Dotadle', hint: 'Угадал героя дня 21 день подряд', streak: 21, rare: true },
]);
// The ones an admin gives (the moderator one comes with the role, given in «Пользователи»).
export const GRANTED_BADGES = Object.freeze(BADGES.filter((badge) => !badge.likes && !badge.role && !badge.streak).map((badge) => badge.id));
export const badgeOf = (id) => BADGES.find((badge) => badge.id === id) || null;
// The badges' own order: the rare ones first, each group as in the list.
export const badgesByWeight = (ids) => (ids || []).map(badgeOf).filter(Boolean).sort((a, b) => (b.rare ? 1 : 0) - (a.rare ? 1 : 0));
// How many badges a nickname has outside its own profile: on cards, in comments and guides.
export const BADGES_BY_NAME = 2;
// The ids in the order their owner dragged them into (`saved`: ids by spaces, profiles.badge_order); one that came later goes
// to the end. «500 лайков» takes the place of «100 лайков», the 21 days of the 7.
const kindOf = (id) => { const badge = badgeOf(id); return badge?.likes ? 'likes' : badge?.streak ? 'streak' : id; };
export function orderBadges(ids, saved = '') {
  const order = String(saved || '').split(' ').filter(Boolean).map(kindOf), place = (badge) => { const at = order.indexOf(kindOf(badge.id)); return at < 0 ? order.length : at; };
  return badgesByWeight(ids).sort((a, b) => place(a) - place(b)).map((badge) => badge.id);
}
// Whether the owner took a badge off their name (`saved`: ids by spaces, profiles.badge_hidden): then nobody sees it anywhere.
// A hidden «100 лайков» stays hidden as «500 лайков».
export const isHiddenBadge = (id, saved = '') => String(saved || '').split(' ').filter(Boolean).map(kindOf).includes(kindOf(id));
// The badges to show: the given ones and the role's in the list's order, then the highest like badge
// reached, then the highest Dotadle streak badge (by the best streak).
export function profileBadges(granted, likes = 0, { moderator = false, streak = 0 } = {}) {
  const given = BADGES.filter((badge) => (badge.role ? moderator : !badge.likes && !badge.streak && granted.includes(badge.id))).map((badge) => badge.id);
  const earned = BADGES.filter((badge) => badge.likes && likes >= badge.likes).at(-1), played = BADGES.filter((badge) => badge.streak && streak >= badge.streak).at(-1);
  return [...given, ...(earned ? [earned.id] : []), ...(played ? [played.id] : [])];
}
// The streak badge a best streak of `best` has just reached, or null.
export const streakBadge = (before, after) => BADGES.find((badge) => badge.streak && before < badge.streak && after >= badge.streak) || null;
// What the author can still earn by themselves: the next like badge and the next Dotadle one, with how far they are.
export const badgesAhead = ({ likes = 0, streak = 0 }) => [[BADGES.find((badge) => badge.likes > likes), likes], [BADGES.find((badge) => badge.streak > streak), streak]]
  .filter(([badge]) => badge).map(([badge, now]) => ({ badge, now, goal: badge.likes || badge.streak }));
