// «Пользователи» in the admin panel (asked for on 2026-10-03: everyone who signed in with Telegram,
// their accounts on the site and their Telegram): the profile (nickname, avatar, badges, when they
// joined), the Telegram account (name, @username, id, whether the profile shows it), when they were on
// the site last (server/site-stats.mjs visits, else their last sign-in), what they published and
// commented, a restriction if there is one, and where the account came from (server/site-stats.mjs
// signup: the source, the site, utm_* marks, the first page and the page it signed in on; 'unknown' for
// accounts from before 03.10.2026). Admins only. A search finds a nickname, an @username, a Telegram name
// or an id; a source narrows the list; 50 at a time. `role`: 'admin' (CATALOG_ADMIN_TELEGRAM_IDS, `admins`), 'moderator'
// (server/moderators.mjs, given here) or null.
// Since 2026-12-26 the panel is a list beside a person's page: `group` narrows the list (USER_GROUPS), `refused` counts the
// refusals of what the account sent, and adminUser() is the page — the latest works and what happened to the account.
import { KINDS, parseAction } from './admin-journal.mjs';
import { SOURCES } from './site-stats.mjs';
export const USERS_PAGE = 50;
const SORTS = {
  new: 'coalesce(p.created, a.updated) DESC',
  seen: 'coalesce(seen, a.updated) DESC',
  old: 'coalesce(seen, a.updated)',
  works: '(grids + backgrounds + guides) DESC, coalesce(seen, a.updated) DESC',
};

// Where an account's submissions are kept and what the audit log calls them.
const SENT = [['works', "id", 'work'], ['backgrounds', "'bg:' || id", 'bg'], ['arts', "'art:' || id", 'art'], ['guides', "'guide:' || id", 'guide'], ['menu_widgets', "'widget:' || id", 'widget']];
const OFTEN = 3, ONLINE = 5 * 60_000;
// The groups: who published something, is on the site now, helps to run it, was refused OFTEN times, is restricted now.
export const USER_GROUPS = ['authors', 'online', 'team', 'often', 'stop'];
const tables = (store) => new Set(store.all("SELECT name FROM sqlite_master WHERE type='table'").map((row) => row.name));
function groupsOf(store, has, admins) {
  const none = 'SELECT NULL WHERE 0', union = (parts) => parts.filter(Boolean).join(' UNION ') || none, now = Number(store.now());
  return {
    authors: union([has.has('works') && "SELECT account FROM works WHERE account IS NOT NULL AND state='active' AND public_revision IS NOT NULL",
      ...['backgrounds', 'guides', 'arts', 'menu_widgets'].filter((name) => has.has(name)).map((name) => `SELECT account FROM ${name} WHERE account IS NOT NULL AND status='approved'`)]),
    online: has.has('visits') ? `SELECT account FROM visits WHERE last>${now - ONLINE} AND account IS NOT NULL` : none,
    team: union([has.has('moderators') && 'SELECT account FROM moderators', has.has('trusted_authors') && 'SELECT account FROM trusted_authors',
      admins.size && `SELECT id FROM accounts WHERE id IN (${[...admins].filter((id) => /^\d+$/.test(id)).map((id) => `'${id}'`).join(',') || 'NULL'})`]),
    often: `SELECT account FROM refusals WHERE n>=${OFTEN}`,
    stop: `SELECT substr(key, 9) FROM blocks WHERE key LIKE 'account:%' AND until_at>${now}`
  };
}
// How many times each account was refused. A refusal in Telegram is in the log as `reject` too, so each counts once.
const refusals = (has) => `refusals(account, n) AS (SELECT account, count(*) FROM (${SENT.filter(([name]) => has.has(name))
  .map(([name, key]) => `SELECT o.account FROM ${name} o JOIN audit l ON l.work=${key.replace(/\bid\b/, 'o.id')} WHERE l.action='reject' AND o.account IS NOT NULL`).join(' UNION ALL ')}) GROUP BY account)`;

export function adminUsers(store, stats, { q = '', sort = 'new', offset = 0, source = '', group = '', admins = new Set() } = {}) {
  const known = tables(store), has = (name) => known.has(name), groups = groupsOf(store, known, admins), refused = refusals(known);
  // Counted once per table: asked for account by account, the arts' and backgrounds' tables were read thousands of times.
  const counted = [['works', "state='active' AND public_revision IS NOT NULL"], ...['backgrounds', 'guides', 'arts'].map((name) => [name, "status='approved'"]), ...['item_comments', 'guide_comments'].map((name) => [name, "state='visible'"])].filter(([name]) => has(name));
  const sums = counted.map(([name, where]) => `n_${name}(account, n) AS MATERIALIZED (SELECT account, count(*) FROM ${name} WHERE account IS NOT NULL AND ${where} GROUP BY account)`).join(', ');
  const count = (table) => (has(table) ? `coalesce((SELECT n FROM n_${table} c WHERE c.account=a.id), 0)` : '0');
  const query = String(q).trim().replace(/^@/, '').toLowerCase().slice(0, 80);
  const like = `%${query.replace(/[!%_]/g, (c) => `!${c}`)}%`;
  const conditions = [], args = [];
  if (query) { conditions.push(`(unicode_lower(coalesce(p.nickname,'')) LIKE ?${args.length + 1} ESCAPE '!' OR unicode_lower(a.username) LIKE ?${args.length + 1} ESCAPE '!' OR unicode_lower(a.name) LIKE ?${args.length + 1} ESCAPE '!' OR a.id = ?${args.length + 2})`); args.push(like, query); }
  if (SOURCES[source]) { conditions.push(`coalesce(s.source, 'unknown') = ?${args.length + 1}`); args.push(source); }
  if (USER_GROUPS.includes(group)) conditions.push(`a.id IN (${groups[group]})`);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const from = "FROM accounts a LEFT JOIN profiles p ON p.account=a.id LEFT JOIN signup_sources s ON s.account=a.id";
  const rows = store.all(`WITH ${[refused, sums].filter(Boolean).join(', ')} SELECT a.id, a.name, a.username, a.updated, p.key, p.nickname, p.created, p.telegram, (SELECT n FROM refusals f WHERE f.account=a.id) refused, s.source, s.referrer, s.landing, s.signup, s.utm, s.first_seen,
      ${has('visits') ? '(SELECT max(last) FROM visits v WHERE v.account=a.id)' : 'NULL'} seen,
      ${has('moderators') ? '(SELECT 1 FROM moderators m WHERE m.account=a.id)' : 'NULL'} moderator,
      ${has('trusted_authors') ? '(SELECT 1 FROM trusted_authors m WHERE m.account=a.id)' : 'NULL'} trusted,
      ${count('works')} grids,
      ${count('backgrounds')} backgrounds,
      ${count('guides')} guides,
      ${count('arts')} arts,
      ${count('item_comments')} + ${count('guide_comments')} comments,
      (SELECT until_at FROM blocks WHERE key='account:' || a.id AND until_at > ${Number(store.now())}) blocked
    ${from} ${where}
    ORDER BY ${SORTS[sort] || SORTS.new}, a.id LIMIT ${USERS_PAGE + 1} OFFSET ${Math.max(0, Math.min(1_000_000, Number(offset) || 0))}`, ...args);
  const total = store.get(`WITH ${refused} SELECT count(*) n ${from} ${where}`, ...args).n;
  const sources = store.all(`SELECT coalesce(s.source, 'unknown') source, count(*) n ${from} GROUP BY coalesce(s.source, 'unknown') ORDER BY n DESC`)
    .map((row) => ({ source: row.source, label: SOURCES[row.source] || row.source, accounts: row.n }));
  const now = store.now();
  const items = rows.slice(0, USERS_PAGE).map((row) => {
    const creator = row.key ? store.profiles.creator(row.id) : null;
    return { id: row.id, telegram: { name: row.name, username: row.username || '', shown: !!row.telegram },
      profile: creator && { key: creator.key, nickname: creator.name, avatar: creator.avatar, badges: creator.badges },
      joined: row.created || row.updated, seen: row.seen || row.updated, blocked: row.blocked || 0,
      works: { grids: row.grids, backgrounds: row.backgrounds, guides: row.guides, arts: row.arts }, comments: row.comments, refused: row.refused || 0,
      trusted: !!row.trusted, online: !!row.seen && now - row.seen < ONLINE, role: admins.has(String(row.id)) ? 'admin' : row.moderator ? 'moderator' : null,
      came: { source: row.source || 'unknown', label: SOURCES[row.source || 'unknown'], site: row.referrer || '', utm: row.utm ? JSON.parse(row.utm) : null,
        landing: row.landing ? stats.pageLabel(row.landing) : '', signup: row.signup ? stats.pageLabel(row.signup) : '', firstSeen: row.first_seen || null } };
  });
  const counts = store.get(`WITH ${refused} SELECT ${USER_GROUPS.map((name) => `(SELECT count(*) FROM accounts WHERE id IN (${groups[name]})) ${name}`).join(', ')}`);
  return { items, more: rows.length > USERS_PAGE, total, all: store.get('SELECT count(*) n FROM accounts').n, sources, groups: counts };
}

// A line of a person's story: «Сетка «rize» отклонена».
const VERBS = { approve: ['одобрен', 'одобрена'], reject: ['отклонён', 'отклонена'], hide: ['скрыт', 'скрыта'], block: ['скрыт', 'скрыта'], 'report-hide': ['скрыт', 'скрыта'], restore: ['возвращён', 'возвращена'], unblock: ['возвращён', 'возвращена'], recheck: ['снова на проверке', 'снова на проверке'] };
const MANY = { work: ['сетка', 'сетки', 'сеток'], bg: ['фон', 'фона', 'фонов'], art: ['арт', 'арта', 'артов'], guide: ['гайд', 'гайда', 'гайдов'], widget: ['виджет', 'виджета', 'виджетов'] };
const HOW = { approve: 'Одобрено', reject: 'Отклонено', hide: 'Скрыто', block: 'Скрыто', 'report-hide': 'Скрыто', restore: 'Возвращено', unblock: 'Возвращено', recheck: 'Снова на проверке' };
const plural = (n, [one, few, many]) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
// What happened to an account, newest first: decisions on what it sent (the same ones of a day in one line), its roles, badges
// and restrictions, then its first comment, the sign-up and the first visit.
export function userStory(store, stats, account, limit = 14) {
  const has = tables(store), key = store.profiles.creator(account).key, kinds = SENT.filter(([name]) => has.has(name));
  const rows = store.all(`SELECT id, work, action, at, reason FROM audit WHERE work IN (${kinds.map(([name, id]) => `SELECT ${id} FROM ${name} WHERE account=?`).join(' UNION ALL ')} UNION ALL SELECT ?)
    AND action NOT LIKE '%submit%' AND action NOT LIKE 'telegram:%' ORDER BY id DESC LIMIT 200`, ...kinds.map(() => account), `profile:${key}`);
  const title = (kind, id) => (kind === 'work' ? store.get('SELECT title FROM revisions WHERE work=? ORDER BY id DESC LIMIT 1', id)?.title
    : store.get({ bg: 'SELECT title FROM backgrounds WHERE id=?', art: 'SELECT name title FROM arts WHERE id=?', widget: 'SELECT name title FROM menu_widgets WHERE id=?', guide: 'SELECT title FROM guide_revisions WHERE guide=? ORDER BY id DESC LIMIT 1' }[kind], kind === 'guide' ? id : Number(id))?.title) || '';
  const day = (at) => Math.floor((at + 3 * 3_600_000) / 86_400_000), story = [];
  for (const row of rows) {
    const what = parseAction(row.action), [kind, id] = row.work.includes(':') ? row.work.split(/:(.*)/s) : ['work', row.work];
    if (!what) continue;
    if (kind === 'profile') { story.push({ at: row.at, text: what.label, group: what.group }); continue; }
    if (!VERBS[what.action]) continue;
    const last = story.at(-1);
    if (last?.kind === kind && last.action === what.action && day(last.at) === day(row.at)) { last.ids.push(id); if (last.note !== row.reason) last.note = ''; continue; }
    if (story.length > limit) break;
    story.push({ at: row.at, kind, action: what.action, group: what.group, ids: [id], note: row.reason || '' });
  }
  const lines = story.slice(0, limit).map(({ at, kind, action, group, ids, note = '', text }) => ({ at, group, note, text: text || (ids.length > 1 ? `${HOW[action]}: ${plural(ids.length, MANY[kind])}` : `${KINDS[kind]} ${title(kind, ids[0]) ? `«${title(kind, ids[0])}» ` : ''}${VERBS[action][kind === 'work' ? 1 : 0]}`) }));
  const source = store.get('SELECT s.source, s.signup, s.first_seen FROM signup_sources s WHERE s.account=?', account), joined = store.get('SELECT created FROM profiles WHERE account=?', account)?.created;
  const comment = Math.min(...['item_comments', 'guide_comments'].filter((name) => has.has(name)).map((name) => store.get(`SELECT min(created) at FROM ${name} WHERE account=? AND state='visible'`, account).at || Infinity));
  const start = [Number.isFinite(comment) && { at: comment, text: 'Первый комментарий' }, joined && { at: joined, text: source?.signup ? `Регистрация со страницы «${stats.pageLabel(source.signup)}»` : 'Регистрация' },
    source?.first_seen && source.first_seen <= (joined || Infinity) && { at: source.first_seen, text: `Первый заход${['unknown', 'direct'].includes(source.source) ? '' : `, источник: ${SOURCES[source.source] || source.source}`}` }].filter(Boolean);
  return [...lines, ...start.map((line) => ({ group: '', note: '', ...line }))].sort((a, b) => b.at - a.at);
}
