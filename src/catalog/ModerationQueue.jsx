import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';
import { Icon, Notice } from './Common.jsx';
import { keep, PhoneBack, PhoneTools, recall, useToast } from './AdminParts.jsx';
import { rejectReasons } from '../../scripts/reject-reasons.mjs';

// What the admin queues (grids, arts, backgrounds, guides) share, so they look and work alike: tabs
// with counts and a search, the list on the left with a scroll of its own and its pages under it
// (↑ ↓ walk it), and the rejection reason's quick answers. The server checks the Telegram admin on
// every request.

// Who works in the panel (src/catalog/Moderation.jsx): 'admin', or 'moderator' — who only approves or turns
// down what waits for a decision (server/moderators.mjs, asked for on 2026-10-04): their queues have only
// «На проверке», their reviews only «Одобрить» and «Отклонить» (AdminReview.jsx). The server checks it too.
export const StaffRole = createContext('admin');
export const useStaffRole = () => useContext(StaffRole);
// Grows when something new came to be checked (Moderation.jsx looks every minute): the open list asks again, quietly.
export const Arrivals = createContext(0);

// What a decision did, for the line at the bottom.
const DONE = { approve: 'Одобрено', reject: 'Отклонено', hide: 'Скрыто', block: 'Скрыто, отправка ограничена', unblock: 'Разблокировано', restore: 'Возвращено', resolve: 'Жалобы проверены', keep: 'Жалоба отклонена', edit: 'Сохранено', home: 'Сохранено', feature: 'Сохранено' };
export const doneNote = (action, title = '') => `${DONE[action] || 'Готово'}${title ? `: «${title}»` : ''}`;

const PAGE = 20;
// A key typed into a field is not a command (the list's ↑ ↓, a review's A / R / H); the comparison's slider is not a field.
export const typing = (event) => !!event.target.closest?.('input:not([type=range]), textarea, select, [contenteditable="true"]') || event.ctrlKey || event.metaKey || event.altKey;
const NOUNS = {
  works: { many: 'сеток', loading: 'Загружаем сетки…' },
  arts: { many: 'артов', loading: 'Загружаем арты…' },
  backgrounds: { many: 'фонов', loading: 'Загружаем фоны…' },
  guides: { many: 'гайдов', loading: 'Загружаем гайды…' },
  widgets: { many: 'виджетов', loading: 'Загружаем виджеты…' }
};

// The rejection's quick reasons (scripts/reject-reasons.mjs, the same as on the Telegram card): [name, text].
export const quickReasons = (kind, context) => rejectReasons(kind, context).map(({ name, text }) => [name, text]);

// «…. Причина: …» after a status, without a doubled full stop.
export const reasonNote = reason => reason ? `. Причина: ${reason.replace(/\.+$/, '')}` : '';

// One queue: `kind` is works, arts, backgrounds or guides (/api/catalog/admin/<kind>); `first` is the tab
// to open; `onChanged` hears about every decision (the panel's counts follow).
export function useQueue(kind, first, denied, onChanged = () => {}) {
  const [filter, setFilter] = useState(first), [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState(''), [query, setQuery] = useState(''), arrivals = useContext(Arrivals), say = useToast();
  const place = (inside = filter, at = page, words = query) => `queue:${kind}:${inside}:${at}:${words}`;
  const [data, setData] = useState(() => recall(place())), [selected, setSelected] = useState(() => data?.items[0]?.id ?? null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  // Searching by title or author waits for a pause in typing, then starts from the first page.
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(0); }, 250); return () => clearTimeout(timer); }, [search]);
  useEffect(() => {
    const c = new AbortController(); setError('');
    catalogAPI(`/admin/${kind}?${new URLSearchParams({ filter, page: String(page), q: query })}`, { signal: c.signal })
      .then(next => {
        setData(keep(place(), next));
        // After a decision the next one in the list is selected (the decided one left it).
        setSelected(current => next.items.some(item => item.id === current) ? current : next.items[Math.min(position.current, next.items.length - 1)]?.id ?? null);
      })
      .catch(problem => { if (c.signal.aborted) return; denied(problem); setError(problem.message); });
    return () => c.abort();
  }, [kind, filter, page, refresh, query, arrivals]);
  const position = useRef(0);
  useEffect(() => { if (data) position.current = Math.max(0, data.items.findIndex(item => item.id === selected)); }, [selected, data]);
  async function run(request, note = 'Готово') {
    setBusy(true); setError('');
    try { await request(); setRefresh(x => x + 1); say(note); onChanged(); } catch (problem) { denied(problem); setError(problem.message); } finally { setBusy(false); }
  }
  return { kind, filter, showFilter: value => { const known = recall(place(value, 0)); setFilter(value); setPage(0); setData(known); setSelected(known?.items[0]?.id ?? null); }, page, setPage, data, selected, setSelected,
    item: data?.items.find(item => item.id === selected), error, busy, run, search, setSearch, query };
}

// ↑ ↓ (or J K) walk the list when no field has the keys.
export function useListKeys(items, selected, select) {
  useEffect(() => {
    const onKey = (event) => {
      if (typing(event) || !items?.length) return;
      const step = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const at = items.findIndex((item) => item === selected);
      const next = items[Math.max(0, Math.min(items.length - 1, (at < 0 ? 0 : at + step)))];
      if (next !== undefined) { select(next); document.querySelector(`[data-queue-key="${CSS.escape(String(next))}"]`)?.scrollIntoView({ block: 'nearest' }); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
}

// A row: a picture (or an icon), the title with the time, what and whose it is, and one note — the first of `notes`
// ([text, tone]) that applies. On phones the list is a strip of pictures with one word under each.
const when = (at) => { const date = new Date(at); return date.toDateString() === new Date().toDateString() ? date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', ''); };
export function QueueRow({ kind = '', thumb = null, icon = 'image', title, who, at, notes = [] }) {
  const [text, tone = ''] = notes.find(Boolean) || [''];
  return <><span className="queue-thumb" aria-hidden="true">{thumb || <Icon name={icon} size={20}/>}</span>
    <span className="queue-text"><span className="queue-line"><strong>{title}</strong>{at ? <time>{when(at)}</time> : null}</span>
      <span className="queue-who">{kind ? `${kind}, ${who}` : who}</span><span className={`queue-note${tone ? ` is-${tone}` : ''}`}>{text}</span></span>
    <span className={`queue-short${tone === 'bad' ? ' is-bad' : ''}`} aria-hidden="true">{kind || title}</span></>;
}

// Rows that were decided stay for a moment to fold away; a new page or search replaces the list at once.
function useLeaving(items, keyOf) {
  const last = useRef(items), [gone, setGone] = useState([]), keys = items.map(keyOf).join('|');
  useLayoutEffect(() => {
    const now = new Set(items.map(keyOf)), left = last.current.map((item, index) => ({ item, index })).filter(({ item }) => !now.has(keyOf(item)));
    last.current = items;
    if (!left.length || left.length > 2) { setGone([]); return undefined; }
    setGone(left);
    const timer = setTimeout(() => setGone([]), 340);
    return () => clearTimeout(timer);
  }, [keys]);
  return gone;
}

// The list of a queue: `entry` draws one row; `keyOf` gives its key (the item's id by default).
export function QueueList({ items, selected, onSelect, entry, label, keyOf = (item) => item.id }) {
  useListKeys(items.map(keyOf), selected, onSelect);
  const gone = useLeaving(items, keyOf);
  const rows = items.map((item) => { const key = keyOf(item);
    return <button key={key} type="button" className="queue-row" data-queue-key={key} aria-current={selected === key ? 'true' : undefined} onClick={() => onSelect(key)}>{entry(item)}</button>; });
  for (const { item, index } of gone) rows.splice(Math.min(index, rows.length), 0, <div key={`gone:${keyOf(item)}`} className="queue-leaving" aria-hidden="true" inert><div><div className="queue-row">{entry(item)}</div></div></div>);
  return <nav className="admin-list" aria-label={label}>{rows}</nav>;
}

// The two columns of a queue: its name, tabs (`tabs`: [value, name, count]), search and list; then the review.
export function QueueFrame({ title, tabs, active, onTab, search = null, error, list, foot = null, children }) {
  return <div className="admin-queue">
    <aside className="admin-side">
      <header className="admin-side-head"><PhoneBack/><h1>{title}</h1><PhoneTools/></header>
      {tabs.length > 1 && <div className="catalog-tabs admin-side-tabs">{tabs.map(([value, name, count]) => <button key={value} type="button" aria-pressed={active === value} onClick={() => onTab(value)}>{name}{count ? <span>{count}</span> : null}</button>)}</div>}
      {search}
      {error && <Notice error>{error}</Notice>}
      {list}{foot}
      <p className="admin-keys"><kbd>↑</kbd><kbd>↓</kbd> по списку <kbd>Esc</kbd> отмена</p>
    </aside>
    <div className="admin-pane">{children}</div>
  </div>;
}

// A moderator (server/moderators.mjs) has only the first tab, «На проверке». `search`: false where the
// server's list has no search (the widgets).
export function Queue({ queue, tabs: all, title, entry, search = true, children }) {
  const { kind, data, query, page, setPage } = queue, noun = NOUNS[kind], tabs = useStaffRole() === 'moderator' ? all.slice(0, 1) : all;
  // Nothing here: the next tab that has something.
  const next = tabs.find(([value]) => value !== queue.filter && data?.counts?.[value]);
  return <QueueFrame title={title} active={queue.filter} onTab={queue.showFilter} error={queue.error} tabs={tabs.map(([value, name]) => [value, name, data?.counts?.[value]])}
    search={search && <label className="catalog-search"><Icon name="search"/><input aria-label={`Поиск ${noun.many} в админке`} placeholder="Название или автор" value={queue.search} maxLength={80} onChange={e => queue.setSearch(e.target.value)}/></label>}
    list={data?.items.length ? <QueueList items={data.items} selected={queue.selected} onSelect={queue.setSelected} entry={entry} label={title}/> : !data && !queue.error ? <QueueSkeleton/> : null}
    foot={data?.total > PAGE && <nav className="catalog-pagination" aria-label="Страницы"><button type="button" className="catalog-button" disabled={!page} onClick={() => setPage(x => x - 1)}>Назад</button><span>{page + 1} / {Math.ceil(data.total / PAGE)}</span><button type="button" className="catalog-button" disabled={(page + 1) * PAGE >= data.total} onClick={() => setPage(x => x + 1)}>Дальше</button></nav>}>
    {!data ? !queue.error && <ReviewSkeleton label={noun.loading}/> : data.items.length ? children
      : <section className="catalog-empty admin-empty"><Icon name={query ? 'search' : 'check'}/>{query ? <><h2>Ничего не нашлось</h2><p>Нет {noun.many} с «{query}» в названии или авторе.</p></> : <><h2>Здесь всё разобрано</h2><p>В этой подборке пусто.</p>{next && <button type="button" className="catalog-button" onClick={() => queue.showFilter(next[0])}>{next[1]}: {data.counts[next[0]]}</button>}</>}{page > 0 && <button type="button" className="catalog-button" onClick={() => setPage(x => x - 1)}>Предыдущая страница</button>}</section>}
  </QueueFrame>;
}
// The review's place before the first answer: the title, the buttons, the picture.
export function ReviewSkeleton({ label = 'Загружаем' }) { return <div className="admin-review admin-review-skeleton" role="status" aria-label={label}><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></div>; }
export function QueueSkeleton() { return <div className="admin-list" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="queue-row"><span className="queue-thumb skeleton"/><span className="queue-text"><i className="skeleton"/><i className="skeleton"/></span></div>)}</div>; }
