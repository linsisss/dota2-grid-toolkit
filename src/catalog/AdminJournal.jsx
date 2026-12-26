import { useEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';
import { Icon, Notice } from './Common.jsx';
import { AdminHead, keep, recall, RowsSkeleton, useMedia, useToast } from './AdminParts.jsx';
import { AdminPicture, AdminStory, clock, dayName, hasPicture, moment, plural } from './AdminThumb.jsx';

// «Журнал» (server/admin-journal.mjs): who decided what, on the site or by a button in the Telegram topic, newest first, by
// day. Redone on 2026-12-26 («переделай журнал и пользователи»): every decision with its picture, the author and the reason;
// approvals in a row by one person are one line that opens; the search and the filters ask the server, so they look
// through the whole log. The chosen one is beside the list with the story of its work and what can be done about it.
const SHOWS = [['', 'Все', 'all'], ['ok', 'Одобрено', 'ok'], ['bad', 'Отклонено и скрыто', 'bad'], ['set', 'Настройки и роли', 'set']];
const MARKS = { ok: 'check', bad: 'close', set: 'sliders' };
const MANY = { work: ['сетка', 'сетки', 'сеток'], bg: ['фон', 'фона', 'фонов'], art: ['арт', 'арта', 'артов'], guide: ['гайд', 'гайда', 'гайдов'], widget: ['виджет', 'виджета', 'виджетов'] };
const STATES = { pending: 'Сейчас ждёт проверки.', deleted: 'Работы уже нет на сайте.', hidden: 'Сейчас скрыта от всех.' };
const RUN = 3;

function Mark({ item }) { return <span className={`admin-mark is-${item.group}`}><Icon name={MARKS[item.group]} size={16}/>{item.label}</span>; }
function Face({ person, size = 22 }) {
  return person.avatar ? <img className="admin-face" src={person.avatar} alt="" width={size} height={size} loading="lazy"/> : <span className="admin-face" style={{ width: size, height: size }} aria-hidden="true"><Icon name={person.auto ? 'shield' : 'user'} size={14}/></span>;
}
function Who({ item }) {
  return <span className="admin-who"><Face person={item.actor}/><span>{item.actor.name}</span>{item.via === 'telegram' && <span className="admin-via" title="Кнопкой в Telegram" role="img" aria-label="Кнопкой в Telegram"><Icon name="telegram" size={14}/></span>}</span>;
}
const under = (item) => (item.by ? `${item.kindLabel}, автор ${item.by.name}` : item.kindLabel);
const named = (item) => item.title || (item.kind === 'spot' ? 'Удалённый баннер' : 'Удалено');

function Row({ item, chosen, onOpen }) {
  return <button type="button" className={`admin-log-row${chosen ? ' is-chosen' : ''}`} aria-pressed={chosen} onClick={() => onOpen(item)}>
    <time>{clock(item.at)}</time><span className="admin-log-art"><AdminPicture item={item}/></span>
    <span className="admin-log-what"><b>{named(item)}</b><small>{under(item)}</small>{item.reason && <em>{item.reason}</em>}</span>
    <span className="admin-log-end"><Mark item={item}/>{item.actor && <Who item={item}/>}</span></button>;
}
// Approvals in a row by one person: one line with the first pictures.
function Run({ items, chosen, onOpen }) {
  const [open, setOpen] = useState(false), narrow = useMedia('(max-width: 760px)'), first = items[0], shown = items.slice(0, narrow ? 3 : 5);
  return <div className={`admin-log-run${open ? ' is-open' : ''}`}><div className="admin-log-row">
    <time>{clock(first.at)}</time>
    <div className="admin-log-many"><p><b>Одобрено: {plural(items.length, MANY[first.kind])}</b><small>с {clock(items.at(-1).at)} до {clock(first.at)}</small>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Свернуть' : 'Показать все'}</button></p>
      {!open && <div className="admin-log-strip">{shown.map((item) => <button key={item.id} type="button" className={chosen === item.id ? 'is-chosen' : ''} title={named(item)} aria-label={named(item)} onClick={() => onOpen(item)}><AdminPicture item={item}/></button>)}
        {items.length > shown.length && <span>+{items.length - shown.length}</span>}</div>}</div>
    <span className="admin-log-end"><Mark item={first}/><Who item={{ ...first, via: items.every((item) => item.via === 'telegram') ? 'telegram' : 'site' }}/></span></div>
    {open && items.map((item) => <Row key={item.id} item={item} chosen={chosen === item.id} onOpen={onOpen}/>)}</div>;
}
// By day, and inside a day the runs of approvals.
function daysOf(items) {
  const days = [];
  for (const item of items) {
    const label = dayName(item.at);
    if (days.at(-1)?.label !== label) days.push({ label, runs: [], count: 0 });
    const day = days.at(-1), run = day.runs.at(-1), last = run?.at(-1);
    day.count += 1;
    if (last && item.action === 'approve' && last.action === 'approve' && item.kind === last.kind && item.actor?.id === last.actor?.id && item.title) run.push(item); else day.runs.push([item]);
  }
  return days;
}

const DOES = { recheck: ['На проверку', 'undo', 'снова ждёт проверки'], hide: ['Скрыть', 'eyeOff', 'скрыто с сайта'], restore: ['Вернуть на сайт', 'undo', 'снова на сайте'] };
const BACK = { recheck: 'reject', hide: 'restore', restore: 'hide' };
function Entry({ item, denied, onDone, onClose, onStory }) {
  const [full, setFull] = useState(() => recall(`journal:${item.id}`)), [busy, setBusy] = useState(false), [error, setError] = useState(''), say = useToast();
  useEffect(() => {
    let active = true;
    catalogAPI(`/admin/journal/${item.id}`).then((data) => { keep(`journal:${item.id}`, data); if (active) setFull(data); }, (problem) => { if (active) { denied(problem); setError(problem.message); } });
    return () => { active = false; };
  }, [item.id]);
  const name = named(item);
  async function act(action, undo = '') {
    setBusy(true); setError('');
    const reason = full?.state === 'rejected' ? full.reason || full.story.find((line) => line.group === 'bad')?.reason || '' : '';
    try {
      const data = await catalogAPI(`/admin/journal/${item.id}`, { method: 'POST', body: { action, reason: undo } });
      keep(`journal:${item.id}`, data); setFull(data); onDone();
      const back = BACK[action];
      say(action === 'reject' ? `«${name}»: снова отклонено` : `«${name}»: ${DOES[action][2]}`, undo || action === 'reject' ? {} : { action: { label: 'Отменить', run: () => undoing(back, reason) } });
    } catch (problem) { denied(problem); setError(problem.message); } finally { setBusy(false); }
  }
  // «Отменить» lives in the toast, which outlasts this panel: it acts on its own.
  function undoing(action, reason) {
    catalogAPI(`/admin/journal/${item.id}`, { method: 'POST', body: { action, reason } })
      .then((data) => { keep(`journal:${item.id}`, data); setFull(data); onDone(); say(`«${name}»: отменено`); }, (problem) => { denied(problem); say(problem.message, { tone: 'bad' }); });
  }
  const story = full?.story.map((line) => ({ ...line, text: line.actor ? `${line.label}, ${line.actor.name}${line.via === 'telegram' ? ' в Telegram' : ''}` : line.label, note: line.id === item.id ? '' : line.reason, when: moment(line.at) }));
  return <>
    {hasPicture(item) && <div className={`admin-entry-art is-${item.kind}`}><AdminPicture item={item}/></div>}
    <div className="admin-entry-body"><button type="button" className="catalog-icon admin-entry-close" aria-label="Закрыть" onClick={onClose}><Icon name="close"/></button>
      <div className="admin-entry-name"><Mark item={item}/><h2>{name}</h2><p>{under(item)}</p></div>
      {item.reason && <p className="admin-entry-why" title={item.reason}>{item.reason}</p>}
      {error && <Notice error>{error}</Notice>}
      <div className="admin-entry-past"><h3>Как было{full?.story.length > 4 && item.title && <button type="button" onClick={() => onStory(item.title)}>Вся история</button>}</h3>{story ? <AdminStory items={story}/> : !error && <div className="admin-story-wait" role="status" aria-label="Загружаем"><i className="skeleton"/><i className="skeleton"/></div>}
        {full && STATES[full.state] && !full.can.includes('hide') && <p className="admin-entry-now">{full.state === 'hidden' && ['bg', 'art', 'widget', 'guide'].includes(item.kind) ? 'Сейчас скрыт от всех.' : STATES[full.state]}</p>}</div>
      {(item.link || full?.can.length > 0) && <div className="admin-entry-do">{item.link && <a className="catalog-button" href={`./${item.link}`} target="_blank" rel="noreferrer"><Icon name="external" size={18}/>{item.kind === 'profile' ? 'Профиль' : 'Открыть'}</a>}
        {full?.can.map((action) => <button key={action} type="button" className="catalog-button" disabled={busy} onClick={() => act(action)}><Icon name={DOES[action][1]} size={18}/>{DOES[action][0]}</button>)}</div>}
    </div></>;
}

export default function AdminJournal({ denied }) {
  const [show, setShow] = useState(''), [who, setWho] = useState(''), [q, setQ] = useState(() => { const find = recall('journal:find') || ''; keep('journal:find', ''); return find; }), [data, setData] = useState(() => recall('journal')), [error, setError] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState(0), list = useRef(null);
  // Beside the list there is always one; over it (narrow screens) only the one you opened.
  const wide = useMedia('(min-width: 1201px)'), request = useRef(0), plain = !show && !who && !q.trim();
  const load = ({ before = 0, merge = false } = {}) => {
    const id = ++request.current; setBusy(true);
    return catalogAPI(`/admin/journal?${new URLSearchParams({ show, who, q: q.trim(), ...(before ? { before } : {}) })}`).then((value) => {
      if (id !== request.current) return;
      setError('');
      setData((current) => {
        if (before) return { ...current, items: [...current.items, ...value.items], more: value.more };
        const older = merge && current ? current.items.filter((item) => value.items.length && item.id < value.items.at(-1).id) : [];
        const next = older.length ? { ...value, items: [...value.items, ...older], more: current.more } : value;
        if (plain) keep('journal', value);
        return next;
      });
    }, (problem) => { if (id === request.current) { denied(problem); setError(problem.message); } }).finally(() => { if (id === request.current) setBusy(false); });
  };
  // Another list starts from its top.
  useEffect(() => { const timer = setTimeout(() => load().then(() => { if (list.current) list.current.scrollTop = 0; }), q ? 250 : 0); return () => clearTimeout(timer); }, [show, who, q]);
  const items = data?.items || [], chosen = items.find((item) => item.id === open) || (wide ? items[0] : null) || null, sheet = !wide && !!chosen;
  useEffect(() => {
    if (!sheet) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(0); };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, [sheet]);
  const reset = () => { setShow(''); setWho(''); setQ(''); };
  return <section className="admin-page admin-journal">
    <AdminHead title="Журнал" hint="Кто что решил на сайте и кнопками в Telegram"/>
    <div className="admin-log-tools">
      <label className="catalog-search"><Icon name="search"/><input aria-label="Поиск в журнале" placeholder="Название, автор или причина" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)}/>
        {q && <button type="button" aria-label="Очистить поиск" onClick={() => setQ('')}><Icon name="close" size={16}/></button>}</label>
      <div className="catalog-tabs" role="group" aria-label="Какие решения">{SHOWS.map(([id, label, count]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}{data?.counts && <span className="admin-count">{(data.counts[count] || 0).toLocaleString('ru-RU')}</span>}</button>)}</div></div>
    {data?.people?.length > 1 && <div className="admin-log-people" role="group" aria-label="Кто решил"><button type="button" aria-pressed={!who} onClick={() => setWho('')}>Все</button>
      {data.people.map((person) => <button key={person.id} type="button" aria-pressed={who === person.id} onClick={() => setWho(who === person.id ? '' : person.id)}><Face person={person} size={24}/>{person.name}</button>)}</div>}
    {error && <Notice error>{error}</Notice>}
    {!data ? !error && <RowsSkeleton rows={9}/>
      : !items.length ? (plain ? <section className="catalog-empty admin-empty"><Icon name="history"/><h2>Решений пока нет</h2><p>Здесь появится, кто что одобрил, отклонил или скрыл.</p></section>
        : <section className="catalog-empty admin-empty"><Icon name="search"/><h2>Таких решений нет</h2><p>Попробуй другое название или убери фильтры.</p><button type="button" className="catalog-button" onClick={reset}>Показать все</button></section>)
      : <div className="admin-log" aria-busy={busy}><div className="admin-log-list" ref={list} onScroll={(event) => { const box = event.currentTarget; if (data.more && !busy && box.scrollTop + box.clientHeight > box.scrollHeight - 600) load({ before: items.at(-1).id }); }}>
        {daysOf(items).map((day) => <section key={day.label}><h2>{day.label}<small>{plural(day.count, ['решение', 'решения', 'решений'])}</small></h2>
          <div>{day.runs.flatMap((run) => (run.length >= RUN && MANY[run[0].kind] ? [<Run key={`run:${run.at(-1).id}`} items={run} chosen={chosen?.id} onOpen={(item) => setOpen(item.id)}/>] : run.map((item) => <Row key={item.id} item={item} chosen={chosen?.id === item.id} onOpen={() => setOpen(item.id)}/>)))}</div></section>)}
        {data.more && <button type="button" className="catalog-button admin-more" disabled={busy} onClick={() => load({ before: items.at(-1).id })}>{busy ? 'Загружаем…' : 'Показать ещё'}</button>}</div>
        {chosen && <>{sheet && <div className="admin-shade" onClick={() => setOpen(0)}/>}<aside className="admin-entry" key={chosen.id} aria-label={`Решение: ${named(chosen)}`} {...(sheet ? { role: 'dialog', 'aria-modal': true } : {})}>
          <Entry item={chosen} denied={denied} onDone={() => load({ merge: true })} onClose={() => setOpen(0)} onStory={(name) => { setShow(''); setWho(''); setQ(name); if (sheet) setOpen(0); }}/></aside></>}</div>}
  </section>;
}
