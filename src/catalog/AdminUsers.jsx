import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';
import { Icon, Notice } from './Common.jsx';
import { AdminHead, keep, recall, RowsSkeleton, Switch, useMedia, useToast } from './AdminParts.jsx';
import { AdminStory, moment, plural } from './AdminThumb.jsx';
import { BadgeIcons } from './Badges.jsx';
import { profilePath } from './Creator.jsx';
import GridPreview from './GridPreview.jsx';
import { sourceColor } from './stat-sources.js';
import { CATALOG_LIMITS } from '../../scripts/catalog-document.mjs';

// «Пользователи» (server/admin-users.mjs; asked for on 2026-10-03, redone on 2026-12-26 as a messenger's list): everyone who
// signed in, with one line about each and when they were here last (a green dot while on the site); beside the list the chosen
// person — counts, the latest works, what happened to the account, the rights and where they came from. The groups, a search, the
// source and the order narrow the list on the server, 50 at a time; the first 50 refresh themselves every 30 s while the tab is
// shown. Without room for both the person takes the list's place. Admins only.
// The rights: a moderator (server/moderators.mjs), a trusted author (server/work-batches.mjs), «Ограничить» for some days
// (server/admin-journal.mjs restrict).
const SORTS = [['seen', 'Недавно заходили'], ['new', 'Сначала новые'], ['works', 'Больше работ'], ['old', 'Давно не были']];
const GROUPS = [['', 'Все'], ['authors', 'Авторы'], ['online', 'На сайте'], ['team', 'Команда'], ['often', 'Часто отклоняют'], ['stop', 'С ограничением']];
const TERMS = [[1, '1 день'], [7, '7 дней'], [30, '30 дней']];
const REFRESH = 30_000, OFTEN = 3;
const WORKS = [['grids', ['сетка', 'сетки', 'сеток']], ['backgrounds', ['фон', 'фона', 'фонов']], ['guides', ['гайд', 'гайда', 'гайдов']], ['arts', ['арт', 'арта', 'артов']]];
const day = (at) => new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).replace(/ г\.$/, '');
function ago(at) {
  const minutes = Math.max(1, (Date.now() - at) / 60_000);
  if (minutes < 60) return `${Math.round(minutes)} мин назад`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} ч назад`;
  return minutes < 30 * 24 * 60 ? `${Math.round(minutes / 60 / 24)} дн. назад` : day(at);
}
const nameOf = (user) => user.profile?.nickname || user.telegram.name || 'Без профиля';
const count = (value) => value.toLocaleString('ru-RU');
function about(user) {
  const works = WORKS.filter(([key]) => user.works[key]).map(([key, words]) => plural(user.works[key], words));
  return works.length ? works.join(', ') : user.comments ? plural(user.comments, ['комментарий', 'комментария', 'комментариев']) : 'пока только смотрит';
}
// The mark beside a name: a restriction first, then the role, then many refusals.
function markOf(user) {
  if (user.blocked) return ['Ограничение', 'wait'];
  if (user.role) return [user.role === 'admin' ? 'Админ' : 'Модератор', ''];
  return user.trusted ? ['Проверенный', ''] : user.refused >= OFTEN ? [`Отклонено ${user.refused}`, 'wait'] : null;
}

function Avatar({ user, size }) {
  return <span className={`admin-avatar${user.online ? ' is-online' : ''}`} style={size ? { width: size, height: size } : undefined}>{user.profile?.avatar ? <img src={user.profile.avatar} alt="" loading="lazy"/> : <i aria-hidden="true">{[...nameOf(user)][0].toUpperCase()}</i>}</span>;
}
function Copy({ text }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="admin-copy" onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {})} aria-label={`Скопировать ${text}`}><Icon name={done ? 'check' : 'copy'} size={14}/></button>;
}
function Pick({ label, icon, value, options, onChange }) {
  return <label className={`admin-pick${value !== options[0][0] ? ' is-set' : ''}`}><Icon name={icon} size={18}/><b>{options.find(([id]) => id === value)?.[1] || options[0][1]}</b>
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>;
}

function Work({ kind, item }) {
  const link = kind === 'grids' ? `./workshop?id=${item.id}` : kind === 'guides' ? `./guides?id=${item.id}` : `./workshop?backgrounds&id=${item.id}`;
  const cover = kind === 'backgrounds' ? item.poster || `/api/catalog/backgrounds/${item.id}/poster.jpg` : item.cover?.url || item.cover;
  return <a href={link} target="_blank" rel="noreferrer"><span className="admin-work-art">{kind === 'grids' ? <GridPreview id={item.id} revision={item.revision} title={item.title}/> : typeof cover === 'string' && cover ? <img src={cover} alt="" loading="lazy"/> : <Icon name="guideBook" size={22}/>}</span>
    <span className="admin-work-name"><span>{item.title}</span>{item.likes > 0 && <small><Icon name="heart" size={13}/>{count(item.likes)}</small>}</span></a>;
}

function Person({ user, onChange, denied, onJournal }) {
  const [full, setFull] = useState(() => recall(`user:${user.id}`)), [error, setError] = useState(''), [busy, setBusy] = useState(''), [asking, setAsking] = useState(false), [term, setTerm] = useState(7), say = useToast();
  const name = nameOf(user), came = user.came, utm = came.utm && Object.entries(came.utm).map(([key, value]) => `${key}: ${value}`).join(', ');
  const load = () => catalogAPI(`/admin/users/${user.id}`).then((data) => setFull(keep(`user:${user.id}`, data)), (problem) => { denied?.(problem); setError(problem.message); });
  useEffect(() => { load(); }, [user.id]);
  // `undo`: this is «Отменить» itself, which offers nothing more.
  function send(what, body, after, text, undo) {
    setBusy(what); setError('');
    return catalogAPI(`/admin/users/${user.id}/${what}`, { method: 'POST', body }).then((value) => { onChange(user.id, after(value)); say(text(value), undo ? { action: { label: 'Отменить', run: undo } } : {}); return load(); },
      (problem) => { denied?.(problem); setError(problem.message); }).finally(() => setBusy(''));
  }
  const moderator = (on, back = true) => send('moderator', { on }, (value) => ({ role: value.moderator ? 'moderator' : null }), () => (on ? `${name}: теперь модератор` : `${name}: больше не модератор`), back && (() => moderator(!on, false)));
  const trusted = (on, back = true) => send('trusted', { on }, (value) => ({ trusted: value.trusted }), () => (on ? `${name}: проверенный автор` : `${name}: обычный автор`), back && (() => trusted(!on, false)));
  const stop = (days, back = true) => send('restrict', { days }, (value) => ({ blocked: value.blocked }), (value) => (days ? `${name}: ограничение до ${day(value.blocked)}` : `${name}: ограничение снято`), days && back ? () => stop(0, false) : null).then(() => setAsking(false));
  const role = user.role === 'admin' ? 'Администратор' : user.role === 'moderator' ? 'Модератор' : user.trusted ? 'Проверенный автор' : 'Пользователь';
  const numbers = [['Сетки', user.works.grids], ['Фоны', user.works.backgrounds], ['Гайды', user.works.guides], ...(user.works.arts ? [['Арты', user.works.arts]] : []), ['Комментарии', user.comments], ['Отклонено', user.refused]];
  const facts = [
    ['Откуда', <span className="admin-source" style={{ '--source': sourceColor(came.source) }}><i/>{came.label}</span>, came.site],
    came.landing && ['Первая страница', came.landing], utm && ['Метки ссылки', utm], ['Регистрация', moment(user.joined)],
    ['Telegram', user.telegram.username ? `@${user.telegram.username}` : user.telegram.name || 'без имени', user.telegram.shown ? '' : 'скрыт'], ['id', <>{user.id}<Copy text={user.id}/></>]
  ].filter(Boolean);
  return <>
    <header><Avatar user={user} size={72}/><div className="admin-person-name"><h2>{name}{user.profile && <BadgeIcons badges={user.profile.badges}/>}</h2><p>{role}, {user.online ? 'сейчас на сайте' : `на сайте ${ago(user.seen)}`}</p></div>
      <div className="admin-person-links">{user.profile && <a className="catalog-button" href={profilePath(user.profile.key)} target="_blank" rel="noreferrer"><Icon name="user" size={18}/>Профиль</a>}
        {user.telegram.username && <a className="catalog-button" href={`https://t.me/${user.telegram.username}`} target="_blank" rel="noreferrer"><Icon name="telegram" size={18}/>Написать</a>}</div></header>
    {error && <Notice error>{error}</Notice>}
    <dl className="admin-person-numbers">{numbers.map(([label, value]) => <div key={label} className={!value ? 'is-none' : label === 'Отклонено' && value >= OFTEN ? 'is-wait' : ''}><dd>{count(value)}</dd><dt>{label}</dt></div>)}</dl>
    <section className="admin-person-works"><h3>Работы{full?.total > 4 && user.profile && <a href={profilePath(user.profile.key)} target="_blank" rel="noreferrer">Все {count(full.total)}</a>}</h3>
      {!full ? !error && <div className="admin-works" role="status" aria-label="Загружаем">{Array.from({ length: 4 }, (_, i) => <i key={i} className="skeleton"/>)}</div>
        : full.works.length ? <div className="admin-works">{full.works.map(({ kind, item }) => <Work key={`${kind}${item.id}`} kind={kind} item={item}/>)}</div> : <p className="admin-person-none">Ещё ничего не публиковалось</p>}</section>
    <div className="admin-person-two">
      <section className="admin-person-past"><h3>Что было{onJournal && user.profile && <button type="button" onClick={() => onJournal(user.profile.nickname)}>В журнале</button>}</h3><div>{full ? full.story.length ? <AdminStory items={full.story.map((line) => ({ ...line, when: moment(line.at) }))}/> : <p className="admin-person-none">Пока ничего</p> : !error && <div className="admin-story-wait" role="status" aria-label="Загружаем"><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></div>}</div></section>
      <section><h3>Права</h3>
        {!asking && <div className="admin-person-rights">{user.role === 'admin' ? <p>Администратор: все права. Список задаётся на сервере.</p>
          : <Switch className="is-row" on={user.role === 'moderator'} disabled={!!busy} label="Модератор" hint="Одобряет и отклоняет заявки" onChange={() => moderator(user.role !== 'moderator')}/>}
        <Switch className="is-row" on={!!user.trusted} disabled={!!busy} label="Проверенный автор" hint={`До ${CATALOG_LIMITS.trustedDaily} сеток за сутки вместо ${CATALOG_LIMITS.accountDaily}`} onChange={() => trusted(!user.trusted)}/></div>}
        {user.blocked > 0 && <div className="admin-person-stop" title="Нельзя публиковать и комментировать"><span>Ограничение до {day(user.blocked)}</span><button type="button" className="catalog-button" disabled={!!busy} onClick={() => stop(0)}>Снять</button></div>}
        {user.role !== 'admin' && !user.blocked && (asking ? <div className="admin-person-ask"><p>Нельзя публиковать и комментировать. Работы останутся на сайте.</p>
          <div role="group" aria-label="На сколько">{TERMS.map(([days, label]) => <button key={days} type="button" aria-pressed={term === days} onClick={() => setTerm(days)}>{label}</button>)}</div>
          <div><button type="button" className="catalog-button primary" disabled={!!busy} onClick={() => stop(term)}>Ограничить</button><button type="button" className="catalog-button" onClick={() => setAsking(false)}>Отмена</button></div></div>
          : <button type="button" className="catalog-button admin-person-limit" onClick={() => setAsking(true)}><Icon name="lock" size={18}/>Ограничить</button>)}
        <dl className="admin-person-facts">{facts.map(([label, value, small]) => <div key={label}><dt>{label}</dt><dd>{value}{small && <small>{small}</small>}</dd></div>)}</dl></section>
    </div></>;
}

export default function AdminUsers({ denied, onJournal }) {
  const [q, setQ] = useState(''), [sort, setSort] = useState('seen'), [group, setGroup] = useState(''), [source, setSource] = useState(''), [data, setData] = useState(() => recall('users')), [error, setError] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState('');
  const wide = useMedia('(min-width: 1261px)'), list = useRef(null);
  const request = useRef(0), loaded = useRef(0), place = useRef([0, 0]);
  const patch = (id, value) => setData((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? { ...item, ...value } : item)) }));
  const load = (offset = 0, quiet = false) => {
    const id = ++request.current; if (!quiet) setBusy(true);
    return catalogAPI(`/admin/users?${new URLSearchParams({ q, sort, source, group, offset: String(offset) })}`).then((value) => {
      if (id !== request.current) return;
      setData((current) => { const next = offset && current ? { ...value, items: [...current.items, ...value.items.filter((item) => !current.items.some((one) => one.id === item.id))] } : value; loaded.current = next.items.length; return next; });
      if (!offset && !q && !source && !group && sort === 'seen') keep('users', value);
      setError('');
    }, (problem) => { if (!quiet && id === request.current) { denied?.(problem); setError(problem.message); } }).finally(() => { if (id === request.current) setBusy(false); });
  };
  // Another list starts from its top.
  useEffect(() => { const timer = setTimeout(() => load(0).then(() => { if (list.current) list.current.scrollTop = 0; }), q ? 250 : 0); return () => clearTimeout(timer); }, [q, sort, source, group]);
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible' && loaded.current <= 50) load(0, true); }, REFRESH);
    return () => clearInterval(timer);
  }, [q, sort, source, group]);
  // The chosen one stays beside the list when a refresh or a filter takes them off it.
  const last = useRef(null), found = data?.items.find((user) => user.id === open), chosen = found || (open && last.current?.id === open ? last.current : null) || (wide ? data?.items[0] : null) || null;
  if (found) last.current = found;
  const change = (id, value) => { if (last.current?.id === id) last.current = { ...last.current, ...value }; patch(id, value); };
  const person = !wide && !!open && !!chosen;
  // On a phone the person takes the list's place and the list comes back where it was.
  useLayoutEffect(() => { if (wide) return; scrollTo(0, person ? 0 : place.current[0]); if (!person && list.current) list.current.scrollTop = place.current[1]; }, [person]);
  const choose = (id) => { if (!wide) place.current = [scrollY, list.current?.scrollTop || 0]; setOpen(id); };
  const reset = () => { setQ(''); setGroup(''); setSource(''); };
  const card = chosen && <article className="admin-person" key={chosen.id} aria-label={nameOf(chosen)}><Person user={chosen} onChange={change} denied={denied} onJournal={onJournal}/></article>;
  if (person) return <section className="admin-page admin-users"><button type="button" className="admin-users-back" onClick={() => setOpen('')}><Icon name="back" size={18}/>Все пользователи</button>{card}</section>;
  return <section className="admin-page admin-users">
    <AdminHead title="Пользователи" hint={data ? `Всего ${count(data.all)}, сейчас на сайте ${count(data.groups.online)}` : null}>
      <div className="catalog-tabs" role="group" aria-label="Кого показать">{GROUPS.map(([id, label]) => <button key={id} type="button" aria-pressed={group === id} onClick={() => setGroup(id)}>{label}{data && <span className="admin-count">{count(id ? data.groups[id] : data.all)}</span>}</button>)}</div></AdminHead>
    <div className="admin-users-layout"><div className="admin-users-side">
      <div className="admin-users-tools"><label className="catalog-search"><Icon name="search"/><input aria-label="Поиск пользователей" placeholder="Ник, @username или id" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)}/>
        {q && <button type="button" aria-label="Очистить поиск" onClick={() => setQ('')}><Icon name="close" size={16}/></button>}</label>
        <Pick label="Порядок" icon="sliders" value={sort} options={SORTS} onChange={setSort}/>
        <Pick label="Откуда пришли" icon="external" value={source} options={[['', 'Откуда угодно'], ...(data?.sources || []).map((row) => [row.source, `${row.label}, ${count(row.accounts)}`])]} onChange={setSource}/></div>
      {error && <Notice error>{error}</Notice>}
      {!data ? !error && <RowsSkeleton rows={9}/> : !data.items.length ? <div className="admin-users-none"><p>Никого не нашлось</p><button type="button" className="catalog-button" onClick={reset}>Показать всех</button></div>
        : <><div className="admin-users-list" ref={list} aria-busy={busy} onScroll={(event) => { const box = event.currentTarget; if (data.more && !busy && box.scrollTop + box.clientHeight > box.scrollHeight - 400) load(data.items.length); }}>{data.items.map((user) => { const mark = markOf(user), shown = chosen?.id === user.id;
          return <button key={user.id} type="button" className={`admin-users-row${shown ? ' is-chosen' : ''}`} aria-pressed={shown} onClick={() => choose(user.id)}><Avatar user={user}/>
            <span><span className="admin-users-name"><b>{nameOf(user)}</b>{mark && <em className={mark[1] ? `is-${mark[1]}` : ''}>{mark[0]}</em>}</span><small>{about(user)}</small></span>
            <time className={user.online ? 'is-online' : ''}>{user.online ? 'на сайте' : ago(user.seen)}</time></button>; })}</div>
          {data.more && <button type="button" className="catalog-button admin-more" disabled={busy} onClick={() => load(data.items.length)}>{busy ? 'Загружаем…' : 'Показать ещё'}</button>}</>}</div>
      {wide && card}</div>
  </section>;
}
