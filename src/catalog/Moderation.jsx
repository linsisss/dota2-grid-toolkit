import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { CATALOG_TAGS } from '../../scripts/catalog-document.mjs';
import { catalogAPI, CATALOG_PATH } from './api.js';
import { Icon, Notice, useCatalogConfig } from './Common.jsx';
import { ShellGroup, ShellItem } from '../shell/SiteShell.jsx';
import { useAccount } from './Account.jsx';
import GridPreview from './GridPreview.jsx';
import ArtModeration from './ArtModeration.jsx';
import BackgroundModeration from './BackgroundModeration.jsx';
import { PageSkeleton, PanelTools, recall, keep, Switch, Toasts, useToast } from './AdminParts.jsx';
import { Arrivals, doneNote, Queue, QueueRow, reasonNote, StaffRole, useQueue } from './ModerationQueue.jsx';
import { CompareStage, MetaFields, metaBy, ReportsAlert, ReviewLayout, SimilarAlert } from './AdminReview.jsx';
import { creatorText } from './Creator.jsx';
import AdminJournal from './AdminJournal.jsx';
// The sections load apart, and all of them once the panel is quiet: a click on one shows it at once.
const PARTS = { stats: () => import('./AdminAnalytics.jsx'), users: () => import('./AdminUsers.jsx'), spot: () => import('./AdminSpot.jsx'), guides: () => import('./GuideModeration.jsx'),
  widgets: () => import('./WidgetModeration.jsx'), inbox: () => import('./AdminInbox.jsx') };
const AdminAnalytics = lazy(PARTS.stats), AdminUsers = lazy(PARTS.users), AdminSpot = lazy(PARTS.spot);
import './admin.css';
// Guides bring their reader and styles: loaded with their section and «Входящие».
const GuideModeration = lazy(PARTS.guides);
// «Виджеты» draw each widget with the constructor's drawing: loaded with their section and «Входящие».
const WidgetModeration = lazy(PARTS.widgets);
const AdminInbox = lazy(PARTS.inbox);

// The admin panel (redone on 2026-10-02 to be quicker to use; in the site's new look since 2026-12-25): its
// sections take the place of the site's in the menu at the left, with what waits in each — «Входящие» — everything waiting for a decision in one list, oldest first — and «Журнал» of who
// decided what. A review keeps its decision on top (src/catalog/AdminReview.jsx), keys do the usual:
// ↑ ↓ the list, A approve, R turn down, H hide. The server checks the Telegram account on every
// /admin request; these screens only spare everyone else from an empty page. A moderator
// (server/moderators.mjs, 2026-10-04) gets only «Сетки», «Готовые арты», «Фоны» and «Гайды» waiting for a decision.
export default function Moderation() {
  const auth = useAccount();
  if (auth.loading) return <PageSkeleton/>;
  if (!auth.user) return <section className="catalog-empty"><h1>Админка</h1><p>Доступна только администраторам и модераторам GridStudio. Войди.</p>
    <button className="catalog-button primary" onClick={() => auth.requestLogin('Войди, чтобы открыть админку.')}><Icon name="user"/>Войти</button></section>;
  if (!auth.admin && !auth.moderator) return <section className="catalog-empty"><h1>Нет доступа</h1><p>Админка доступна только администраторам и модераторам GridStudio.</p>
    <a className="catalog-button" href={CATALOG_PATH}>В мастерскую</a></section>;
  return <StaffRole.Provider value={auth.admin ? 'admin' : 'moderator'}><Toasts><AdminPanel auth={auth}/></Toasts></StaffRole.Provider>;
}

// [id, name, icon, name on the phone's tab]
const CHECKS = [['inbox', 'Входящие', 'bell'], ['works', 'Сетки', 'grid'], ['arts', 'Готовые арты', 'sparkle'], ['backgrounds', 'Фоны', 'image'], ['widgets', 'Виджеты', 'groupPlus'], ['guides', 'Гайды', 'guideBook']];
const SITE = [['stats', 'Аналитика', 'gauge'], ['users', 'Пользователи', 'user', 'Люди'], ['spot', 'Реклама', 'news'], ['journal', 'Журнал', 'history']];
const LOOK_EVERY = 60_000;
const MODERATOR_VIEWS = ['works', 'arts', 'backgrounds', 'widgets', 'guides'];

function AdminPanel({ auth }) {
  const { config } = useCatalogConfig();
  const moderator = !auth.admin, checks = moderator ? CHECKS.filter(([id]) => MODERATOR_VIEWS.includes(id)) : CHECKS, site = moderator ? [] : SITE, views = [...checks, ...site];
  const [view, setView] = useState(() => { const value = new URLSearchParams(location.search).get('moderate'); return views.some(([id]) => id === value) ? value : views[0][0]; });
  const [summary, setSummary] = useState(() => recall('summary')), [tick, setTick] = useState(0), [busy, setBusy] = useState(false), [widgetsWaiting, setWidgetsWaiting] = useState(0);
  const denied = error => { if (error.status === 401 || error.status === 403) auth.refresh().catch(() => {}); };
  const say = useToast(), [arrivals, setArrivals] = useState(0), known = useRef(null);
  useEffect(() => { catalogAPI('/admin/summary').then((value) => setSummary(keep('summary', value)), denied); }, [tick]);
  // A minute with the panel in sight, or a return to its tab: what waits is asked about again.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') setTick((x) => x + 1); };
    const timer = setInterval(look, LOOK_EVERY);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, []);
  useEffect(() => {
    const load = () => Object.entries(PARTS).forEach(([id, part]) => { if (!moderator || MODERATOR_VIEWS.includes(id)) part().catch(() => {}); });
    if (typeof requestIdleCallback !== 'function') { const timer = setTimeout(load, 1500); return () => clearTimeout(timer); }
    const idle = requestIdleCallback(load, { timeout: 4000 });
    return () => cancelIdleCallback(idle);
  }, []);
  // The widgets waiting (server/menu-widgets.mjs): the summary's count when it has one, else their own list's.
  const widgetCount = summary?.counts?.widgets?.pending ?? summary?.widgetsPending;
  useEffect(() => {
    if (!summary || widgetCount !== undefined) return;
    catalogAPI('/admin/widgets?filter=pending').then((data) => setWidgetsWaiting(data.counts?.pending || 0), () => {});
  }, [summary]);
  const changed = () => setTick(x => x + 1);
  const show = value => { const url = new URL(location.href); url.searchParams.set('moderate', value === 'inbox' ? '' : value); for (const key of ['filter', 'tab', 'days', 'from', 'to', 'device', 'source', 'compare']) url.searchParams.delete(key); history.replaceState(history.state, '', url); setView(value); };
  // A moderator's counts are what waits for their decision; reports are the admins'.
  const c = summary?.counts, waiting = c ? (moderator ? { works: c.works.pending, arts: c.arts.pending, backgrounds: c.backgrounds.pending, guides: c.guides.pending }
    : { works: c.works.pending + c.works.reports, arts: c.arts.pending, backgrounds: c.backgrounds.pending + c.backgrounds.reports, guides: c.guides.pending + c.guides.reports }) : {};
  if (c) waiting.widgets = widgetCount ?? widgetsWaiting;
  waiting.inbox = c ? waiting.works + waiting.arts + waiting.backgrounds + waiting.guides + waiting.widgets : 0;
  // More waits than a minute ago: the open list takes it in, a line at the bottom says so; the tab's name keeps the count.
  const total = c ? ['works', 'arts', 'backgrounds', 'guides', 'widgets'].reduce((sum, id) => sum + (waiting[id] || 0), 0) : null;
  useEffect(() => {
    if (total === null) return;
    if (known.current !== null && total > known.current) {
      setArrivals((x) => x + 1);
      say(total - known.current === 1 ? 'Пришло новое на проверку' : `Новых на проверку: ${total - known.current}`, { tone: 'news', action: view === 'inbox' ? null : { label: 'Открыть', run: () => show(views[0][0]) } });
    }
    known.current = total;
  }, [total]);
  const name = useRef('');
  useEffect(() => { name.current ||= document.title; document.title = `${total ? `(${total}) ` : ''}Админка GridStudio`; }, [total]);
  useEffect(() => () => { if (name.current) document.title = name.current; }, []);
  async function pause() {
    setBusy(true);
    try { setSummary({ ...summary, ...(await catalogAPI('/admin/settings', { method: 'PATCH', body: { paused: !summary.paused } })) }); say(summary.paused ? 'Приём открыт' : 'Приём закрыт: новые заявки не принимаются'); } catch (error) { denied(error); } finally { setBusy(false); }
  }
  const checking = checks.some(([id]) => id === view);
  const item = ([id, label, icon]) => <ShellItem key={id} icon={icon} label={label} count={waiting[id] || undefined} active={view === id} onClick={() => show(id)}/>;
  const intake = <Switch on={!summary?.paused} disabled={busy || !summary} onChange={pause} label={summary?.paused ? 'Приём закрыт' : 'Приём открыт'}
    title={summary?.paused ? 'Новые заявки не принимаются. Нажми, чтобы открыть приём.' : 'Нажми, чтобы временно не принимать новые заявки.'}/>;
  const topic = (className, inner) => config?.moderationUrl && <a className={className} href={config.moderationUrl} target="_blank" rel="noreferrer" title="Топик модерации в Telegram">{inner}</a>;
  const section = checks.concat(site).find(([id]) => id === view)?.[1], waitFor = (part) => <Suspense fallback={<PageSkeleton title={section} tiles={view === 'stats' || view === 'spot' ? 4 : 0}/>}>{part}</Suspense>;
  return <PanelTools.Provider value={moderator ? null : <>{topic('admin-phone-back', <Icon name="telegram"/>)}{intake}</>}>
    <ShellGroup title="Проверка" className="admin-menu">{checks.map(item)}</ShellGroup>
    {site.length > 0 && <ShellGroup title="Сайт" className="admin-menu">{site.map(item)}</ShellGroup>}
    <ShellGroup title="Панель" className="admin-menu admin-end">
      {!moderator && topic('shell-item', <><Icon name="telegram"/><span className="shell-label">Топик в Telegram</span></>)}
      {!moderator && intake}
      <ShellItem icon="back" label="В мастерскую" href={CATALOG_PATH}/>
    </ShellGroup>
    <div className={`admin${checking ? ' is-checking' : ''}`}>
      {summary?.paused && <Notice>Новые заявки, обновления, арты, фоны и гайды временно не принимаются. Просмотр и скачивание работают.</Notice>}
      {checking && <nav className="admin-kinds" aria-label="Что проверять">{checks.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => show(id)}>{label}{waiting[id] ? <b>{waiting[id]}</b> : null}</button>)}</nav>}
      <Arrivals.Provider value={arrivals}><div className="admin-main" key={view}>
        {view === 'inbox' ? waitFor(<AdminInbox denied={denied} onChanged={changed} counts={c}/>)
          : view === 'works' ? <WorkModeration denied={denied} onChanged={changed}/>
          : view === 'arts' ? <ArtModeration denied={denied} onChanged={changed}/>
          : view === 'backgrounds' ? <BackgroundModeration denied={denied} onChanged={changed}/>
          : view === 'widgets' ? waitFor(<WidgetModeration denied={denied} onChanged={changed}/>)
          : view === 'guides' ? waitFor(<GuideModeration denied={denied} onChanged={changed}/>)
          : view === 'stats' ? waitFor(<AdminAnalytics denied={denied}/>)
          : view === 'users' ? waitFor(<AdminUsers denied={denied} onJournal={(name) => { keep('journal:find', name); show('journal'); }}/>)
          : view === 'spot' ? waitFor(<AdminSpot denied={denied}/>)
          : <AdminJournal denied={denied}/>}
      </div></Arrivals.Provider>
    </div>
    {!moderator && <nav className="admin-tabs" aria-label="Разделы админки">{[CHECKS[0], SITE[0], SITE[1], SITE[3], SITE[2]].map(([id, label, icon, short]) =>
      <button key={id} type="button" aria-current={view === id || (id === 'inbox' && checking) ? 'page' : undefined} onClick={() => show(id)}><Icon name={icon} size={22}/><span>{short || label}</span></button>)}</nav>}
  </PanelTools.Provider>;
}

const TABS = [['pending', 'На проверке'], ['reports', 'Жалобы'], ['published', 'В мастерской'], ['blocked', 'Заблокированы']];

export const workEntry = (work, kind = '') => <QueueRow kind={kind} thumb={<GridPreview grid={work.grid}/>} title={work.title} who={creatorText(work, 'Без подписи')} at={work.updated || work.created}
  notes={[work.reports.length && [work.reports.length > 1 ? `Жалоб: ${work.reports.length}` : 'Жалоба', 'bad'], work.similar?.length && [`Похожа на ${Math.round(work.similar[0].score * 100)}%`, 'wait'],
    work.status === 'pending' && (work.published ? ['Обновление', 'accent'] : ['Новая заявка']), work.featured && ['В подборке', 'accent'], work.offHome && ['Не на главной'], work.status !== 'pending' && [work.tags.join(', ') || 'Без тегов']]}/>;

function WorkModeration({ denied, onChanged }) {
  const asked = new URLSearchParams(location.search).get('filter');
  const queue = useQueue('works', TABS.some(([id]) => id === asked) ? asked : 'pending', denied, onChanged), { item } = queue;
  return <Queue queue={queue} tabs={TABS} title="Сетки" entry={workEntry}>
    {/* A fresh form per version and after its title, author or tags were saved. */}
    {item && <WorkReview key={[item.id, item.revision, item.title, item.author, item.credit, item.tags.join(), item.status, item.blocked, item.featured, item.reports.length].join('\n')} item={item} queue={queue}/>}
  </Queue>;
}

// A grid on one screen: the title, author and tags to correct on top with the decision, the numbers in
// one line, the grid fitted below. An update compares «Было» with «Стало», a near copy (server/similarity.mjs)
// the published work it looks like with this one — both by a line dragged across the grid.
export function WorkReview({ item, queue: { busy, run } }) {
  const tags = item.tags.filter(tag => CATALOG_TAGS.includes(tag));
  const by = metaBy(item);
  const [blockIP, setBlockIP] = useState(false), [meta, setMeta] = useState({ title: item.title, [by]: item[by] || '', tags }), [compare, setCompare] = useState(item.published && item.status === 'pending' ? 'published' : '');
  const send = (action, extra = {}) => catalogAPI(`/admin/works/${item.id}`, { method: 'POST', body: { action, revision: item.revision, ...extra } });
  const changed = meta.title !== item.title || meta[by] !== (item[by] || '') || [...meta.tags].sort().join() !== [...tags].sort().join();
  const note = (action, extra) => (action === 'feature' ? (extra.featured ? 'Теперь в подборке' : 'Больше не в подборке') : action === 'home' ? (extra.home ? 'Снова на главной' : 'На главной больше не показывается') : doneNote(action, meta.title));
  const decide = (action, extra = {}) => run(async () => { if (changed && action === 'approve') await send('edit', meta); await send(action, extra); }, note(action, extra));
  const pending = item.status === 'pending', reports = item.reports.length > 0;
  const match = item.similar?.find(other => other.work === compare);
  const status = item.blocked ? ['Скрыта и ограничена', 'bad'] : pending ? ['На проверке', 'wait'] : [item.featured ? 'В мастерской, в подборке' : 'В мастерской', 'ok'];
  const actions = item.blocked ? [{ id: 'unblock', label: 'Разблокировать', icon: 'unlock', tone: 'primary', key: 'a', run: () => decide('unblock') }] : [
    ...(pending ? [
      { id: 'approve', label: changed ? 'Сохранить и одобрить' : 'Одобрить', icon: 'check', tone: 'primary', key: 'a', run: () => decide('approve') },
      { id: 'reject', label: 'Отклонить', icon: 'close', key: 'r', reason: { kind: 'works', required: true, original: item.similar?.[0] ? new URL(`${CATALOG_PATH}?id=${item.similar[0].work}`, location.href).href : '' }, run: reason => decide('reject', { reason }) }] : []),
    ...(reports ? [{ id: 'resolve', label: 'Оставить, жалобы проверены', icon: 'check', tone: pending ? '' : 'primary', key: pending ? '' : 'a', run: () => decide('resolve') }] : []),
    ...(item.published && !pending ? [{ id: 'feature', label: item.featured ? 'Убрать из подборки' : 'В подборку', icon: 'sparkle', run: () => decide('feature', { featured: !item.featured }) },
      { id: 'home', label: item.offHome ? 'Вернуть на главную' : 'Не показывать на главной', icon: item.offHome ? 'home' : 'eyeOff', run: () => decide('home', { home: !!item.offHome }) }] : []),
    ...(item.published || reports ? [{ id: 'block', label: 'Скрыть', icon: 'eyeOff', tone: 'danger', key: 'h', hint: 'Скрыть из мастерской и на 7 дней ограничить отправку из этого браузера',
      reason: { required: true, confirm: 'Скрыть и ограничить', placeholder: 'Причина — автор увидит её в «Моих публикациях»' },
      extra: <><label className="catalog-check"><input type="checkbox" checked={blockIP} onChange={e => setBlockIP(e.target.checked)}/>Также ограничить IP на 7 дней</label>
        <p className="catalog-muted">Работа пропадёт из мастерской, браузер автора 7 дней не сможет отправлять сетки. Одним IP могут пользоваться разные люди — IP ограничивай только при массовом спаме.</p></>,
      run: reason => decide('block', { reason, blockIP }) }] : [])];
  const fields = item.blocked ? null : <MetaFields title={meta.title} author={meta[by]} credit={by === 'credit'} onTitle={title => setMeta({ ...meta, title })} onAuthor={value => setMeta({ ...meta, [by]: value })}
    changed={changed} busy={busy} onSave={() => run(() => send('edit', meta), doneNote('edit', meta.title))}
    tags={<div className="catalog-tags admin-tags" role="group" aria-label="Теги, до трёх">{CATALOG_TAGS.map(tag =>
      <button type="button" key={tag} aria-pressed={meta.tags.includes(tag)} disabled={!meta.tags.includes(tag) && meta.tags.length >= 3}
        onClick={() => setMeta({ ...meta, tags: meta.tags.includes(tag) ? meta.tags.filter(value => value !== tag) : [...meta.tags, tag] })}>{tag}</button>)}</div>}/>;
  return <ReviewLayout badge={item.published && pending ? 'Сетка, обновление' : 'Сетка'} title={item.title} fields={fields} busy={busy} actions={actions}
    status={{ text: status[0] + reasonNote(item.reason), tone: status[1] }}
    tools={item.published && pending ? <button type="button" className="catalog-button" aria-pressed={compare === 'published'} onClick={() => setCompare(value => (value === 'published' ? '' : 'published'))}>
      <Icon name="replace"/>{compare === 'published' ? 'Скрыть сравнение' : 'Было / стало'}</button> : null}
    meta={<><span>{item.stats.heroes} героев, {item.stats.categories.toLocaleString('ru-RU')} категорий, {(item.stats.symbols || 0).toLocaleString('ru-RU')} символов</span><span>работ этого автора: {item.related}</span>
      {item.linked && <span>в Telegram: {creatorText(item)}, бот сообщит о решении</span>}
      {item.published && !item.blocked ? <a href={`${CATALOG_PATH}?id=${item.id}`} target="_blank" rel="noreferrer">открыть в мастерской<Icon name="external" size={13}/></a> : null}</>}
    alert={<><SimilarAlert items={item.similar} active={compare} onCompare={setCompare} link={match => `${CATALOG_PATH}?id=${match.work}`}/><ReportsAlert reports={item.reports}/></>}>
    {compare === 'published' ? <CompareStage left={<GridPreview grid={item.published.grid} title="Опубликованная версия" large/>} right={<GridPreview grid={item.grid} title={item.title} large/>}
      labels={['Было', 'Стало']}/>
      : match ? <CompareStage left={<GridPreview id={match.work} revision={match.revision} title={match.title} large/>} right={<GridPreview grid={item.grid} title={item.title} large/>}
        labels={[`${match.published < item.created ? 'Оригинал' : 'Похожая'}: «${match.title}»`, pending ? 'На проверке' : 'Эта сетка']}/>
      : <GridPreview grid={item.grid} title={item.title} large/>}
  </ReviewLayout>;
}
