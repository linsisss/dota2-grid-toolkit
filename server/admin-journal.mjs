import { badgeOf } from '../scripts/profile-badges.mjs';
import { fail } from './catalog-store.mjs';
import { MINIGAME_NAMES } from './minigames.mjs';
// The admin panel's «Журнал» (src/catalog/AdminJournal.jsx): the latest decisions with who took them,
// on the site or by a button in the Telegram topic, across grids, arts, backgrounds, widgets, guides, profile badges, roles and
// restrictions, and the advertising. Read from the audit log; only entries with an actor (people's decisions and the
// refusals of copies, «Автооценка»). Since 2026-12-26 each comes with its picture, its author and the reason, the list is
// searched and filtered here, and an entry opens the whole story of its item (journalEntry) with what can still be done
// about it (journalAct): «На проверку», «Скрыть», «Вернуть».
const ACTIONS = {
  approve: ['Одобрено', 'ok'], reject: ['Отклонено', 'bad'], edit: ['Исправлено', 'set'], block: ['Скрыто и ограничено', 'bad'], unblock: ['Возвращено', 'ok'],
  feature: ['Подборка', 'set'], home: ['Показ на главной', 'set'], resolve: ['Жалобы проверены', 'ok'], hide: ['Скрыто', 'bad'], restore: ['Возвращено', 'ok'], keep: ['Жалоба отклонена', 'ok'],
  'report-keep': ['Жалоба отклонена', 'ok'], 'report-hide': ['Скрыто по жалобе', 'bad'], recheck: ['Возвращено на проверку', 'set'],
  // server/moderators.mjs, given and taken back in «Пользователи».
  'moderator-on': ['Выдана роль модератора', 'set'], 'moderator-off': ['Снята роль модератора', 'set'],
  // server/work-batches.mjs, there too.
  'trusted-on': ['Стал проверенным автором', 'set'], 'trusted-off': ['Больше не проверенный автор', 'set'],
  'restrict-off': ['Ограничение снято', 'set'],
  // server/site-spot.mjs, «Реклама».
  'spot-on': ['Реклама включена', 'set'], 'spot-off': ['Реклама скрыта', 'set'], 'spot-settings': ['Настройки изменены', 'set'], 'spot-banner': ['Новая картинка', 'set'], 'spot-add': ['Баннер добавлен', 'set'],
  'spot-edit': ['Баннер изменён', 'set'], 'spot-start': ['Баннер включён', 'set'], 'spot-stop': ['Баннер выключен', 'set'], 'spot-remove': ['Баннер удалён', 'set'], 'spot-restore': ['Баннер возвращён', 'set']
};
export const KINDS = Object.freeze({ work: 'Сетка', art: 'Арт', bg: 'Фон', widget: 'Виджет', guide: 'Гайд', profile: 'Пользователь', spot: 'Реклама' });
export const JOURNAL_SHOWS = ['ok', 'bad', 'set'];
export const JOURNAL_PAGE = 60;
const AUTO = 'auto';

// What an entry of the log says: { action, label, group ('ok' | 'bad' | 'set'), via }; null for what the journal does not show.
export function parseAction(text) {
  const telegram = /^telegram:(\w+):revision:\d+:user:\d+$/.exec(text);
  if (/^comment-delete:\d+$/.test(text)) return { action: 'comment', label: 'Комментарий удалён', group: 'bad', via: 'site' };
  // A profile badge (scripts/profile-badges.mjs): «Значок выдан: Разработчик».
  const badge = /^badge-(on|off):(\w+)$/.exec(text);
  if (badge) return { action: `badge-${badge[1]}`, label: `${badge[1] === 'on' ? 'Значок выдан' : 'Значок снят'}: ${badgeOf(badge[2])?.label || badge[2]}`, group: 'set', via: 'site' };
  // Off a minigame's tables of records (server/minigames.mjs remove): «Убран из таблиц: Рыбалка».
  const minigame = /^minigame-(remove|ban):(\w+)$/.exec(text);
  if (minigame) return { action: `minigame-${minigame[1]}`, label: `${minigame[1] === 'ban' ? 'Убран из таблиц рекордов и закрыт доступ' : 'Убран из таблиц рекордов'}: ${MINIGAME_NAMES[minigame[2]] || minigame[2]}`, group: 'bad', via: 'site' };
  // «Ограничить» in «Пользователи» (restrict below).
  const restricted = /^restrict:(\d+)$/.exec(text);
  if (restricted) return { action: 'restrict', label: `Ограничение: ${restricted[1] === '1' ? '1 день' : `${restricted[1]} дней`}`, group: 'bad', via: 'site' };
  const action = telegram ? telegram[1] : text, known = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  return known ? { action, label: known[0], group: known[1], via: telegram ? 'telegram' : 'site' } : null;
}
const split = (work) => (work.includes(':') ? work.split(/:(.*)/s).slice(0, 2) : ['work', work]);
const kindOf = (work) => { const [prefix] = split(work); return Object.hasOwn(KINDS, prefix) ? prefix : ''; };

const ready = new WeakSet();
function prepare(store) {
  if (ready.has(store)) return;
  ready.add(store);
  // The log is filtered by the same words it is shown in.
  store.db.function('journal_group', { deterministic: true }, (work, action) => (work && kindOf(work) && parseAction(action)?.group) || '');
}
const table = (store, name) => !!store.get('SELECT 1 x FROM sqlite_master WHERE name=?', name);
const like = (text) => `%${text.toLowerCase().replace(/[!%_]/g, (c) => `!${c}`)}%`;

// The people of one answer: an account's nickname and avatar, asked for once each.
function peopleOf(store) {
  const known = new Map(), signedIn = table(store, 'accounts');
  return (id) => {
    if (!id) return null;
    if (!known.has(id)) known.set(id, signedIn && store.get('SELECT 1 x FROM accounts WHERE id=?', id) ? store.profiles.creator(id) : null);
    return known.get(id);
  };
}
function actorOf(text, people) {
  let actor = null;
  try { actor = JSON.parse(text); } catch { /* An old entry without a name. */ }
  if (!actor) return null;
  const id = String(actor.id ?? ''), person = people(id);
  return { id: id || AUTO, name: person?.name || String(actor.name ?? '').replace(/ · (сайт|Telegram)$/, '') || 'Администратор', avatar: person?.avatar || '', auto: !id };
}

// The item an entry is about, as it is now: its name, author, picture and page; `state` ('pending', 'approved', 'rejected',
// 'hidden', 'deleted') and `can`: what an admin may do about it. `revision`: which version of a grid the picture shows.
function subject(store, work, people) {
  const [kind, key] = split(work), base = { kind, kindLabel: KINDS[kind], key, title: null, link: null, by: null, state: '', reason: '', can: [] };
  const by = (account, signature = '') => { const person = people(account); return person ? { name: person.name, key: person.key, avatar: person.avatar } : signature ? { name: signature } : null; };
  const simple = (row, extra) => ({ ...base, state: row.status, reason: row.status === 'rejected' || row.status === 'hidden' ? row.reason : '',
    can: { approved: ['hide'], rejected: ['recheck'], hidden: ['restore'] }[row.status] || [], ...extra });
  const gone = { ...base, state: 'deleted' };
  if (kind === 'work') {
    const row = store.get('SELECT id, state, account, public_revision, draft_revision FROM works WHERE id=?', key);
    const now = row && row.state !== 'deleted' && store.cardRevision(row.draft_revision || row.public_revision);
    if (!now) return gone;
    const state = row.state === 'blocked' ? 'hidden' : now.status, open = row.state === 'active' && !!row.public_revision;
    return { ...base, title: now.title, by: by(row.account, now.author), link: open ? `workshop?id=${key}` : null, revision: now.id, state, reason: state === 'rejected' || state === 'hidden' ? now.reason : '',
      can: row.state === 'blocked' ? ['restore'] : [...(now.status === 'rejected' ? ['recheck'] : []), ...(open ? ['hide'] : [])] };
  }
  if (kind === 'bg') {
    const row = table(store, 'backgrounds') && store.get('SELECT id, title, author, account, status, reason FROM backgrounds WHERE id=?', Number(key));
    return row ? simple(row, { title: row.title, by: by(row.account, row.author), link: row.status === 'approved' ? `workshop?backgrounds&id=${row.id}` : null, image: `/api/catalog/backgrounds/${row.id}/poster.jpg` }) : gone;
  }
  if (kind === 'art') {
    const row = store.get('SELECT id, name, author, account, status, reason, text, rows FROM arts WHERE id=?', Number(key));
    return row ? simple(row, { title: row.name, by: by(row.account, row.author), art: { text: row.text, ...(row.rows ? { rows: JSON.parse(row.rows) } : {}) } }) : gone;
  }
  if (kind === 'widget') {
    const row = table(store, 'menu_widgets') && store.get('SELECT id, name, account, status, reason FROM menu_widgets WHERE id=?', Number(key));
    return row ? simple(row, { title: row.name, by: by(row.account) }) : gone;
  }
  if (kind === 'guide') {
    const row = table(store, 'guide_revisions') && store.get(`SELECT g.id, g.account, g.status gstatus, g.reason greason, g.public_revision, r.id revision, r.title, r.status, r.reason, m.id media, m.ext
      FROM guides g JOIN guide_revisions r ON r.id=coalesce(g.draft_revision, g.public_revision) LEFT JOIN guide_media m ON m.id=r.cover AND m.state='ready' WHERE g.id=?`, key);
    if (!row) return gone;
    const open = row.gstatus === 'approved' && !!row.public_revision, hidden = row.gstatus === 'hidden';
    return { ...base, title: row.title, by: by(row.account), link: open ? `guides?id=${row.id}` : null, state: hidden ? 'hidden' : row.status, reason: hidden ? row.greason : row.status === 'rejected' ? row.reason : '',
      revision: row.revision, published: row.public_revision, ...(row.media ? { image: `/api/catalog/guides/media/${row.media}.${row.ext}` } : {}),
      can: hidden ? ['restore'] : [...(row.status === 'rejected' ? ['recheck'] : []), ...(open ? ['hide'] : [])] };
  }
  if (kind === 'profile') {
    const row = store.get('SELECT account, nickname FROM profiles WHERE key=?', key);
    return row ? { ...base, title: row.nickname, link: `workshop?creator=${key}`, avatar: people(row.account)?.avatar || '', account: row.account } : gone;
  }
  if (kind === 'spot') {
    const row = key === 'site' ? null : store.get('SELECT name, kind, version FROM spot_items WHERE id=?', Number(key));
    return { ...base, title: key === 'site' ? 'Вся реклама' : row?.name || null, menu: row?.kind === 'menu', ...(row?.version && row.kind !== 'menu' ? { image: `/api/catalog/spot/${row.version}-960.webp`, whole: true } : {}) };
  }
  return base;
}
// The advertising's lines of the menu are not banners.
const labelOf = (what, item) => (item.menu ? what.label.replace('Баннер', 'Пункт меню') : what.label);

// The reason of an entry: its own; for the ones from before 26.12.2026 the item's, when this was its latest refusal.
function reasonOf(store, row, what, item) {
  if (row.reason || what.group !== 'bad' || !item.reason) return row.reason || '';
  return store.get("SELECT 1 x FROM audit WHERE work=? AND id>? AND actor IS NOT NULL AND journal_group(work, action)='bad'", row.work, row.id) ? '' : item.reason;
}
function entry(store, row, people, items) {
  if (!items.has(row.work)) items.set(row.work, subject(store, row.work, people));
  const item = items.get(row.work), what = parseAction(row.action), { can, reason, state, account, menu, published, ...shown } = item;
  return { id: row.id, at: row.at, ...shown, ...what, label: labelOf(what, item), actor: actorOf(row.actor, people), reason: reasonOf(store, row, what, item) };
}

// `show`: one of JOURNAL_SHOWS; `who`: an account's id or 'auto'; `q`: a name, an author or words of a reason; `before`: an entry's id.
export function adminJournal(store, { limit = JOURNAL_PAGE, before = 0, show = '', who = '', q = '' } = {}) {
  prepare(store);
  const words = String(q).trim().slice(0, 80), some = ['actor IS NOT NULL', "journal_group(work, action)<>''"], args = [];
  if (who === AUTO) some.push("coalesce(json_extract(actor, '$.id'), '')=''");
  else if (who) { some.push("CAST(json_extract(actor, '$.id') AS TEXT)=?"); args.push(String(who)); }
  if (words) {
    const text = like(words), creators = store.profiles.matching(words), parts = [];
    const find = (sql, columns, account = '') => {
      parts.push(`${sql} WHERE ${columns.map((column) => `unicode_lower(${column}) LIKE ? ESCAPE '!'`).join(' OR ')}${account && creators.length ? ` OR ${account} IN (${creators.map(() => '?').join(',')})` : ''}`);
      args.push(...columns.map(() => text), ...(account ? creators : []));
    };
    find('SELECT r.work FROM revisions r JOIN works w ON w.id=r.work', ['r.title', 'r.author', 'r.reason'], 'w.account');
    find("SELECT 'art:' || id FROM arts", ['name', 'author', 'reason'], 'account');
    if (table(store, 'backgrounds')) find("SELECT 'bg:' || id FROM backgrounds", ['title', 'author', 'reason'], 'account');
    if (table(store, 'menu_widgets')) find("SELECT 'widget:' || id FROM menu_widgets", ['name', 'reason'], 'account');
    if (table(store, 'guide_revisions')) find("SELECT 'guide:' || g.id FROM guide_revisions r JOIN guides g ON g.id=r.guide", ['r.title', 'r.reason'], 'g.account');
    if (table(store, 'spot_items')) find("SELECT 'spot:' || id FROM spot_items", ['name']);
    find("SELECT 'profile:' || key FROM profiles", ['nickname']);
    some.push(`(work IN (${parts.join(' UNION ALL ')}) OR unicode_lower(reason) LIKE ? ESCAPE '!')`); args.push(text);
  }
  const where = some.join(' AND '), group = JOURNAL_SHOWS.includes(show) ? show : '', size = Math.max(1, Math.min(200, limit));
  const rows = store.all(`SELECT id, work, action, at, actor, reason FROM audit WHERE ${where}${group ? ' AND journal_group(work, action)=?' : ''}${before ? ' AND id<?' : ''} ORDER BY id DESC LIMIT ?`,
    ...args, ...(group ? [group] : []), ...(before ? [before] : []), size + 1);
  const people = peopleOf(store), items = new Map(), result = { items: rows.slice(0, size).map((row) => entry(store, row, people, items)), more: rows.length > size };
  if (before) return result;
  // With the first part: how many of each, and everyone who decided anything, the busiest first.
  const counts = Object.fromEntries(store.all(`SELECT journal_group(work, action) name, count(*) n FROM audit WHERE ${where} GROUP BY 1`, ...args).map((row) => [row.name, row.n]));
  const actors = store.all("SELECT actor, max(id) last, count(*) n FROM audit WHERE actor IS NOT NULL AND journal_group(work, action)<>'' GROUP BY coalesce(json_extract(actor, '$.id'), '') ORDER BY n DESC LIMIT 12");
  return { ...result, counts: { all: JOURNAL_SHOWS.reduce((sum, name) => sum + (counts[name] || 0), 0), ...counts }, people: actors.map((row) => ({ ...actorOf(row.actor, people), n: row.n })) };
}

const SENT = new Set(['submit', 'submit:unlimited', 'background-submit', 'art-submit', 'guide-submit', 'widget-submit']);
const REMOVED = new Set(['owner-delete', 'widget-delete', 'guide-delete']);
// The whole story of an item, newest first. A decision taken in Telegram is written twice (what it did, then who pressed the
// button): here it is one line.
function storyOf(store, work, item, people) {
  const story = [];
  let sent = false;
  for (const row of store.all('SELECT id, work, action, at, actor, reason FROM audit WHERE work=? ORDER BY id DESC LIMIT 200', work).reverse()) {
    if (SENT.has(row.action)) { story.push({ id: row.id, at: row.at, label: sent ? 'Прислано ещё раз' : 'Прислано на проверку', group: '' }); sent = true; continue; }
    if (REMOVED.has(row.action)) { story.push({ id: row.id, at: row.at, label: 'Удалено автором', group: '' }); continue; }
    const what = parseAction(row.action), last = story.at(-1);
    if (!what) continue;
    const actor = row.actor ? actorOf(row.actor, people) : null;
    if (what.via === 'telegram' && last?.group && !last.actor && row.at - last.at < 2000) { Object.assign(last, { actor, via: 'telegram', reason: last.reason || row.reason }); continue; }
    story.push({ id: row.id, at: row.at, label: labelOf(what, item), group: what.group, via: what.via, actor, reason: row.reason || '' });
  }
  const refused = story.findLast((one) => one.group === 'bad');
  if (refused && !refused.reason) refused.reason = item.reason;
  return story.reverse().slice(0, 40);
}
export function journalEntry(store, id) {
  prepare(store);
  const row = store.get("SELECT id, work, action, at, actor, reason FROM audit WHERE id=? AND actor IS NOT NULL AND journal_group(work, action)<>''", id);
  if (!row) fail(404, 'Такой записи нет.');
  const people = peopleOf(store), item = subject(store, row.work, people);
  return { ...entry(store, row, people, new Map([[row.work, item]])), state: item.state, can: item.can, account: item.account || null, story: storyOf(store, row.work, item, people) };
}

// «На проверку», «Скрыть», «Вернуть» on an entry's item, and «Отменить» after «На проверку» (`reject` with the reason it had:
// the author is not told again). `sections`: the parts of the site that keep the items, each with moderate().
export function journalAct(store, id, { action, reason = '' }, { sections, actor }) {
  prepare(store);
  const row = store.get('SELECT work FROM audit WHERE id=? AND actor IS NOT NULL', id);
  if (!row?.work || !kindOf(row.work)) fail(404, 'Такой записи нет.');
  const item = subject(store, row.work, peopleOf(store)), back = action === 'reject';
  if (back) {
    const last = store.get('SELECT action FROM audit WHERE work=? ORDER BY id DESC LIMIT 1', row.work);
    if (last?.action !== 'recheck' || item.state !== 'pending') fail(409, 'Отменить уже нельзя: работу успели проверить.');
  } else if (!item.can.includes(action)) fail(409, 'Работа уже проверена или изменена. Обнови журнал.');
  const input = { action, reason: back ? reason || 'Отклонено участником команды.' : reason, quiet: back };
  if (item.kind === 'work') store.moderate(item.key, { ...input, action: action === 'restore' ? 'unblock' : action, revision: item.revision }, { actor });
  else if (item.kind === 'guide') sections.guides().moderate(['hide', 'restore'].includes(action) ? item.published : item.revision, input, { actor });
  else sections[{ bg: 'backgrounds', art: 'arts', widget: 'widgets' }[item.kind]]().moderate(Number(item.key), input, { actor });
  return journalEntry(store, id);
}

// «Ограничить» in «Пользователи»: for 1, 7 or 30 days the account publishes and comments nothing (CatalogStore.allowed);
// 0 takes it back. What it published stays. Answers until when.
export const RESTRICT_DAYS = [1, 7, 30];
export function restrict(store, account, days, actor) {
  if (days !== 0 && !RESTRICT_DAYS.includes(days)) fail(400, 'Неверный срок.');
  if (!store.get('SELECT 1 x FROM accounts WHERE id=?', account)) fail(404, 'Такого пользователя нет.');
  const { key } = store.profiles.creator(account);
  return store.tx(() => {
    const was = store.restrictedUntil(account), until = days ? store.now() + days * 86_400_000 : 0;
    if (days) store.run('INSERT OR REPLACE INTO blocks VALUES(?,?,?)', `account:${account}`, '', until);
    else store.run('DELETE FROM blocks WHERE key=?', `account:${account}`);
    if (days || was) store.audit(`profile:${key}`, days ? `restrict:${days}` : 'restrict-off', actor);
    return until;
  });
}
