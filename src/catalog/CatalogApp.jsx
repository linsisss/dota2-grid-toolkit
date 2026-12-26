import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Spot } from '../Spot.jsx';
import { CATALOG_TAGS, normalizeCatalogGrid } from '../../scripts/catalog-document.mjs';
import { BACKGROUND_TAGS } from '../../scripts/background-document.mjs';
import { Icon, Modal, Notice, SegmentSwitch, useSearchCount } from './Common.jsx';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH, EDITOR_PATH, STUDIO_PATH, forgetWork, managementLink, ownedWorks, rememberWork } from './api.js';
import GridPreview from './GridPreview.jsx';
import { foreignNoticeable, foreignSample, gridForeignGlyphs } from '../../scripts/dota-rendering.mjs';
import { HideAdultButton } from './Sensitive.jsx';
import { InstallButton } from './InstallGuide.jsx';
import SubmissionForm from './SubmissionForm.jsx';
import WorkCard, { CardSkeletons } from './WorkCard.jsx';
import WorkPage from './WorkPage.jsx';
import SiteShell, { ShellGroup, ShellItem, ShellTop, useCounts } from '../shell/SiteShell.jsx';
import { CreatorFace, CreatorName } from './Creator.jsx';
import CreatorProfile from './CreatorProfile.jsx';
import BackgroundPage from './BackgroundPage.jsx';
import WorkSkeleton from './WorkSkeleton.jsx';
import { LoadError, StateBlock } from '../StateBlock.jsx';
import ReportDialog from './ReportDialog.jsx';
import Moderation from './Moderation.jsx';
import Rules from './Rules.jsx';
import OwnedPublications from './OwnedPublications.jsx';
import OwnedBackgrounds from './OwnedBackgrounds.jsx';
import { AccountProvider, useAccount } from './Account.jsx';
import SendToPC from '../SendToPC.jsx';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { GridBackgroundSwitch } from './GridBackgroundSwitch.jsx';
import { BackgroundCard, BackgroundScreenFilter, BackgroundTagFilter, useBackgrounds } from './BackgroundGallery.jsx';
import { locale, t, translateMessage } from '../../scripts/i18n.mjs';
import { track } from '../site-stats.js';
// «Реклама» loads only when it is opened.
const Advertise = lazy(() => import('./Advertise.jsx'));
const BatchUpload = lazy(() => import('./BatchUpload.jsx'));

// The workshop's analytics (scripts/analytics-events.mjs): ids there are ASCII, so a tag goes as a slug.
const TAG_IDS = { 'Аниме': 'anime', 'Милота': 'cute', '18+': 'adult', 'Рамки': 'frames', 'С упором на героя': 'hero-focus', 'Мемы': 'memes', 'Dead inside': 'dead-inside',
  'Dota 2': 'dota-2', 'Игры': 'games', 'Природа': 'nature', 'Космос': 'space', 'Абстракция': 'abstract' };
const tagId = (tag) => (tag ? TAG_IDS[tag] || tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other' : 'all');
const filtered = (section, filter, value) => track('workshop.filter', { section, filter, value: value || 'all' });

// ?q=: a search from the pages for search engines (server/seo-shell.mjs).
const asked = () => (new URLSearchParams(location.search).get('q') || '').slice(0, 80);
// A report on a grid; signed-in only since 2026-10-07 (no captcha).
function Report({ item, onClose }) {
  return <ReportDialog kind="grid" onClose={onClose} title={t('Пожаловаться на сетку')} question={t('Что не так с работой «{title}»?', { title: item.title })}
    send={(reason) => catalogAPI(`/works/${item.id}/report`, { method: 'POST', body: { reason } })}/>;
}
function WorkDetail({ id, ownerToken, managing }) {
  const auth = useAccount();
  const [item, setItem] = useState(null), [error, setError] = useState(''), [gone, setGone] = useState(false), [editing, setEditing] = useState(false), [replacement, setReplacement] = useState(null);
  const [deleting, setDeleting] = useState(false), [deleted, setDeleted] = useState(false), [busy, setBusy] = useState(false), [report, setReport] = useState(false), [copied, setCopied] = useState(false);
  const foreign = useMemo(() => gridForeignGlyphs(item?.grid), [item?.grid]), opened = useRef('');
  async function reload() { setError(''); try { setItem(await catalogAPI(managing ? `/manage/${id}` : `/works/${id}`, { token: ownerToken })); } catch (e) { setError(e.message); setGone(e.status === 404); } }
  useEffect(() => { const c = new AbortController(); setItem(null); setError(''); catalogAPI(managing ? `/manage/${id}` : `/works/${id}`, { token: ownerToken, signal: c.signal }).then(value => {
    // A secret management link opened in this browser also lets the editor update the draft.
    if (managing && ownerToken) rememberWork({ id, token: ownerToken, title: value.title });
    if (!managing && opened.current !== id) { opened.current = id; track('workshop.open', { kind: 'grid', id }); }
    setItem(value);
  }).catch(e => { if (!c.signal.aborted) { setError(e.message); setGone(e.status === 404); } }); return () => c.abort(); }, [id, ownerToken, managing, auth.user?.id]);
  useEffect(() => { if (item) document.title = `${item.title} — GridStudio`; }, [item?.title]);
  if (deleted) return <StateBlock icon="trash" level="h1" title={t('Публикация удалена')} text={t('Она больше не доступна в мастерской. Файлы в редакторе не изменены.')}><a className="catalog-button primary" href={CATALOG_PATH}>{t('Вернуться в мастерскую')}</a></StateBlock>;
  const others = <a className="catalog-button" href={CATALOG_PATH}><Icon name="grid"/>{t('Все сетки')}</a>;
  // No such grid and nobody signed in: with a management page it may be the account that is missing.
  const signIn = managing && !auth.user && <button className="catalog-button primary" onClick={() => auth.requestLogin('', 'manage')}><Icon name="user"/>{t('Войти')}</button>;
  if (!item && error) return gone ? <StateBlock icon="grid" level="h1" title={t('Сетка не найдена')} text={t('Её удалили или ещё не опубликовали.')}>{signIn}{others}</StateBlock>
    : <LoadError error={error} level="h1" onRetry={reload}>{signIn}{others}</LoadError>;
  if (!item) return <WorkSkeleton label={t('Загружаем сетку…')} back={CATALOG_PATH} all={t('Все сетки')}/>;
  if (!managing) return <><WorkPage item={item} onChange={value => setItem(current => ({ ...current, ...value }))} onReport={() => setReport(true)}/>{report && <Report item={item} onClose={() => setReport(false)}/>}</>;
  return <>
    <ShellTop><a className="catalog-back" href={`${CATALOG_PATH}?mine=1`}><Icon name="back"/>{t('Мои публикации')}</a></ShellTop>
    <section className="catalog-detail"><div><GridPreview grid={item.grid} title={item.title} large/>
      <div className="catalog-preview-caption"><p className="catalog-muted">{t('Превью 1193 × 593. Шрифты и портреты в игре могут отличаться.')}</p><GridBackgroundSwitch/></div></div>
      <div className="catalog-detail-info"><h1>{item.title}</h1>
        <div className="detail-author"><CreatorFace item={item}/><p><CreatorName item={item} avatar={false}/><span>{new Date(item.updated).toLocaleDateString(locale)}</span></p></div>
        {item.stats.categories > 2000 && <Notice>{t('Более 2 000 категорий. На некоторых компьютерах сетка может заметно снизить FPS или вызвать вылет Dota.')}</Notice>}
        {foreignNoticeable(foreign) && <Notice>{t('{count} символов из {total} нет в шрифте Dota ({sample}). Игра рисует их шрифтом Windows, поэтому в Dota они выглядят иначе, чем на превью, и на разных компьютерах по-разному.', { count: foreign.count.toLocaleString(locale), total: foreign.total.toLocaleString(locale), sample: foreignSample(foreign) })}</Notice>}
          <Notice>{item.blocked ? t('Публикация заблокирована') : { pending: t('На проверке'), approved: t('Опубликована'), rejected: t('Нужны изменения') }[item.status]}{item.status === 'pending' && item.published && t('. В мастерской пока видна прежняя версия.')}{item.reason && <>. {translateMessage(item.reason)}</>}</Notice>
          <a className={`catalog-button primary${item.blocked || !item.canEdit ? ' is-disabled' : ''}`} aria-disabled={item.blocked || !item.canEdit} href={item.blocked || !item.canEdit ? undefined : `${EDITOR_PATH}?catalog=${id}&manage=1`}>{t('Редактировать в редакторе')}<Icon name="edit"/></a>
          <button className="catalog-button" disabled={item.blocked || !item.canEdit} onClick={() => { setReplacement(null); setEditing(true); }}>{t('Изменить название, теги или JSON')}</button>
          {!item.linked && <><p className="catalog-muted">{item.status === 'pending' ? t('Привяжи сетку к аккаунту: бот сообщит, когда её одобрят, а после публикации её можно будет менять.') : t('Для изменения опубликованной сетки привяжи её к аккаунту.')} {t('Ссылка подтверждает, что сетка твоя.')}</p><button className="catalog-button" onClick={async () => { if (!auth.user) return auth.requestLogin(t('Войди, чтобы привязать сетку и редактировать её после публикации.')); try { await catalogAPI(`/manage/${id}/claim`, { method: 'POST', token: ownerToken, body: {} }); await reload(); } catch(e) { setError(e.message); } }}>{auth.user ? t('Привязать к моему аккаунту') : t('Войти')}</button></>}
          <button className="catalog-button" onClick={async () => { try { await navigator.clipboard.writeText(item.linked ? new URL(`${CATALOG_PATH}?id=${id}&manage=1`, location.href).href : managementLink(id, ownerToken)); setCopied(true); } catch { setError(t('Скопируй секретную ссылку из адресной строки.')); } }}>{copied ? t('Ссылка скопирована') : item.linked ? t('Скопировать ссылку на публикацию') : t('Скопировать ссылку управления')}</button>
          {item.published && !item.blocked && <a className="catalog-button" href={`${CATALOG_PATH}?id=${id}`}>{t('Открыть публичную страницу')}</a>}
          <p className="catalog-muted">{item.linked ? t('Управление доступно только из твоего аккаунта.') : t('Секретная ссылка подтверждает владение сеткой. Сохрани её для привязки к аккаунту.')}</p>
          <button className="catalog-link danger" onClick={() => setDeleting(true)}>{t('Удалить публикацию')}</button>
        <dl className="detail-facts">{item.downloads > 0 && <div><dt>{t('Скачали')}</dt><dd>{item.downloads.toLocaleString(locale)}</dd></div>}<div><dt>{t('Героев')}</dt><dd>{item.stats.heroes}</dd></div><div><dt>{t('Символов')}</dt><dd>{(item.stats.symbols || 0).toLocaleString(locale)}</dd></div><div><dt>{t('Категорий')}</dt><dd>{item.stats.categories.toLocaleString(locale)}</dd></div>{item.tags.length > 0 && <div><dt>{t('Теги')}</dt><dd>{item.tags.map(tag => t(tag)).join(', ')}</dd></div>}</dl>
        {error && <Notice error>{error}</Notice>}
      </div></section>
    {editing && <Modal title={t('Изменить публикацию')} icon="edit" size="lg" onClose={() => { setEditing(false); reload(); }}>
      <div className="catalog-replace"><label className="catalog-button"><Icon name="plus"/>{t('Заменить сетку из JSON')}<input type="file" accept=".json,application/json" className="catalog-file" onChange={async event => {
        const file = event.target.files[0]; if (!file) return;
        try { if (file.size > 2_000_000) throw new Error(t('Файл больше 2 МБ.')); setReplacement(normalizeCatalogGrid(JSON.parse((await file.text()).replace(/^\uFEFF/, ''))).grid); setError(''); }
        // The check is the server's own (catalog-document.mjs): its Russian messages are in the server dictionary.
        catch (e) { setError(translateMessage(e.message)); } event.target.value = '';
      }}/></label><span className="catalog-muted">{t('Файл должен содержать ровно одну сетку.')}</span>{error && <Notice error>{error}</Notice>}</div>
      <SubmissionForm key={replacement ? 'replacement' : item.revision} grid={replacement || item.grid} existing={item} token={ownerToken}/>
    </Modal>}
    {deleting && <Modal title={t('Удалить публикацию?')} icon="trash" tone="danger" onClose={() => setDeleting(false)}><div className="catalog-confirm"><p>{t('«{title}» исчезнет из мастерской вместе с заявкой на обновление. Это действие нельзя отменить.', { title: item.title })}</p>{error && <Notice error>{error}</Notice>}
      <div className="catalog-actions"><button className="catalog-button" onClick={() => setDeleting(false)}>{t('Оставить')}</button><button className="catalog-button danger" disabled={busy} onClick={async () => {
        setBusy(true); try { await catalogAPI(`/manage/${id}`, { method: 'DELETE', token: ownerToken }); forgetWork(id); setDeleted(true); } catch (e) { setError(e.message); } finally { setBusy(false); }
      }}>{busy ? t('Удаляем…') : t('Удалить')}</button></div></div></Modal>}
  </>;
}
// On a phone, after the second card: grids and backgrounds go into Dota from a computer (src/SendToPC.jsx).
const PhoneStrip = () => <SendToPC compact from="workshop" text={t('Ставится с компьютера — пришлём ссылку в Telegram.')}/>;
// «Сетки» or «Фоны» next to the title; ?backgrounds keeps the choice in the address.
const KINDS = () => [['grids', t('Сетки')], ['backgrounds', t('Фоны')]];
// «Подборка»: likes, the week's likes, downloads, newest and, for grids, categories — «Категории» again
// turns the order round (asked for on 2026-10-16: by likes alone «Популярные» were always the same).
function SortTabs({ sort, mine, categories = false, onSort, onMine }) {
  const tab = (value, label) => <button aria-pressed={!mine && sort === value} onClick={() => onSort(value)}>{label}</button>;
  const byCategories = sort === 'categories' || sort === 'categories-asc';
  return <div className="catalog-tabs" aria-label={t('Подборка')}>{tab('popular', t('Популярные'))}{tab('week', t('За неделю'))}{tab('downloads', t('Скачивания'))}
    {categories && <button aria-pressed={!mine && byCategories} title={t('Нажми ещё раз, чтобы поменять порядок')} onClick={() => onSort(!mine && sort === 'categories' ? 'categories-asc' : 'categories')}>
      {t('Категории')}{byCategories && !mine && <span aria-label={sort === 'categories' ? t('больше сначала') : t('меньше сначала')}>{sort === 'categories' ? ' ↓' : ' ↑'}</span>}</button>}
    {tab('new', t('Новые'))}<button aria-pressed={mine} onClick={onMine}>{t('Мои публикации')}</button></div>;
}
const SORT_NOTES = { popular: 'По числу лайков', week: 'По лайкам за неделю', downloads: 'По числу скачиваний', categories: 'Сначала больше категорий', 'categories-asc': 'Сначала меньше категорий' };
const sortNote = (sort) => (SORT_NOTES[sort] ? <small>{t(SORT_NOTES[sort])}</small> : null);

// Menu backgrounds users shared (server/catalog-backgrounds.mjs): a card opens its page (BackgroundPage.jsx).
// «Мои публикации» (?backgrounds&mine=1) are the author's own, with statuses, as for grids.
function Backgrounds({ mine, onMine, auth }) {
  const [tag, setTag] = useState(''), [aspect, setAspect] = useState(''), [query, setQuery] = useState(asked), [sort, setSort] = useState('popular'), [filters, setFilters] = useState(false);
  const { items, total, aspects, error, retry, more, update } = useBackgrounds({ tag, query, sort, aspect, onSearch: useSearchCount('backgrounds') });
  const counts = useCounts(), chooseTag = (value) => { setTag(value); onMine(false); filtered('backgrounds', 'tag', tagId(value)); };
  const pick = (value) => { setSort(value); onMine(false); filtered('backgrounds', 'sort', value); };
  return <>
    <ShellTop>{!mine && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск фонов')} placeholder={t('Найти фон')} value={query} maxLength={80} onChange={e => setQuery(e.target.value)}/></label>}
      <div className="workshop-actions"><a className="catalog-button primary workshop-new" href={CUSTOMIZE_PATH} aria-label={t('Собрать фон')}><Icon name="plus"/><span>{t('Собрать фон')}</span></a></div></ShellTop>
    <ShellGroup title={t('Теги')}>{BACKGROUND_TAGS.map((value) => <ShellItem key={value} label={t(value)} count={counts ? counts.backgroundTags?.[value] || 0 : undefined} active={!mine && tag === value} onClick={() => chooseTag(tag === value ? '' : value)}/>)}</ShellGroup>
    <div className="catalog-toolbar workshop-toolbar"><h1>{mine ? t('Мои публикации') : tag ? t(tag) : t('Фоны для меню')}</h1><SortTabs sort={sort} mine={mine} onSort={pick} onMine={() => { onMine(true); filtered('backgrounds', 'tab', 'mine'); }}/>
    </div>
    {mine ? <OwnedBackgrounds auth={auth}/> : <>
    <button type="button" className="catalog-button background-filters-open" aria-expanded={filters} onClick={() => setFilters(!filters)}><Icon name="sliders"/>{t('Фильтры')}{(tag || aspect) && <small>{[tag && t(tag), aspect].filter(Boolean).join(', ')}</small>}</button>
    <div className={`background-filters${filters ? ' is-open' : ''}`}><BackgroundTagFilter value={tag} onChange={chooseTag}/><BackgroundScreenFilter value={aspect} onChange={(value) => { setAspect(value); filtered('backgrounds', 'aspect', value || 'any'); }} counts={aspects}/></div>
    {error && items && <Notice error report>{error}<button className="catalog-link" onClick={retry}>{t('Попробовать снова')}</button></Notice>}
    {!items ? error ? <LoadError error={error} onRetry={retry}/> : <CardSkeletons label={t('Загружаем фоны…')} className="background-grid"/> : items.length ? <>
      <div className="catalog-results"><span>{t('Фонов: {count}', { count: total })}{sortNote(sort)}</span><HideAdultButton/></div>
      <section className="background-grid" aria-label={t('Фоны пользователей')}>{items.map((item, i) => <Fragment key={item.id}><BackgroundCard item={item} onChange={value => update(item.id, value)}/>{i === 0 && <Spot place="backgrounds" className="is-in-grid"/>}{i === 1 && <PhoneStrip/>}</Fragment>)}</section>
      {items.length < total && <button className="catalog-button background-more" onClick={more}>{t('Показать ещё')}</button>}
    </> : query || tag || aspect ? <StateBlock title={t('Таких фонов пока нет')} text={t('Попробуй другое слово или посмотри все.')}><button type="button" className="catalog-button primary" onClick={() => { setQuery(''); setAspect(''); setTag(''); }}>{t('Показать все фоны')}</button></StateBlock>
      : <StateBlock icon="image" title={t('Здесь появятся фоны пользователей')} text={t('Собери фон из GIF или видео и нажми «Опубликовать в мастерскую».')}><a className="catalog-button primary" href={CUSTOMIZE_PATH}>{t('Собрать фон')}</a></StateBlock>}
    </>}
  </>;
}
function Gallery({ onKind }) {
  const auth = useAccount();
  const [kind, setKind] = useState(() => new URLSearchParams(location.search).has('backgrounds') ? 'backgrounds' : 'grids');
  const [query, setQuery] = useState(asked), [tag, setTag] = useState(''), [sort, setSort] = useState('popular'), [mine, setMine] = useState(() => new URLSearchParams(location.search).has('mine')), [page, setPage] = useState(0);
  const [data, setData] = useState(null), [privateItems, setPrivateItems] = useState([]), [error, setError] = useState(''), [retry, setRetry] = useState(0), [loading, setLoading] = useState(true);
  const [batch, setBatch] = useState(false);
  const owned = ownedWorks().filter(x => !privateItems.some(item => item.id === x.id)), searched = useSearchCount('grids');
  useEffect(() => {
    if (kind !== 'grids') return;
    const controller = new AbortController(); setLoading(true); setError('');
    const timer = setTimeout(async () => {
      try {
        if (mine) { setPrivateItems(auth.user ? (await catalogAPI('/mine', {signal:controller.signal})).items : []); }
        else { const found = await catalogAPI('/works?' + new URLSearchParams({q:query,tag,sort,page:String(page)}), {signal:controller.signal}); setData(found); searched(query, found?.total); }
      } catch(e) { if (!controller.signal.aborted) setError(e.message); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, query && !mine ? 220 : 0);
    return () => {clearTimeout(timer);controller.abort();};
  }, [kind,query,tag,sort,mine,page,retry,auth.user?.id]);
  function showMine(value) {
    const url = new URL(location.href);
    if (value) url.searchParams.set('mine', '1'); else url.searchParams.delete('mine');
    history.replaceState(history.state, '', url.href.replace(/backgrounds=(&|$)/, 'backgrounds$1')); setMine(value);
  }
  function showKind(value) {
    const url = new URL(location.href); url.searchParams.delete('mine');
    if (value === 'backgrounds') url.searchParams.set('backgrounds', ''); else url.searchParams.delete('backgrounds');
    history.replaceState(history.state, '', url.href.replace(/backgrounds=(&|$)/, 'backgrounds$1')); setMine(false); setKind(value); onKind(value);
    if (value !== kind) filtered(value, 'tab', value);
  }
  const backgrounds = kind === 'backgrounds';
  // The next twelve start from the top of the list, not from where the button was.
  const turn = (value) => { setPage(value); document.querySelector('.workshop-toolbar')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  const filter = (fn,value) => {fn(value);setPage(0);showMine(false);};
  // Preserve the mounted previews and the reader's position after a like.
  // Popularity order is fetched again on the next filter/page visit.
  const updateLike = (id, value) => setData(current => current && ({
    ...current, items: current.items.map(item => item.id === id ? { ...item, ...value } : item)
  }));
  const chooseTag = (value) => { filter(setTag, tag === value ? '' : value); filtered('grids', 'tag', tagId(tag === value ? '' : value)); };
  const total = useCounts();
  return <>
    {!backgrounds && <ShellTop>
      {!mine && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск сеток')} placeholder={t('Найти сетку')} value={query} maxLength={80} onChange={e=>filter(setQuery,e.target.value)}/></label>}
      <div className="workshop-actions">{!mine && <InstallButton/>}
        <button type="button" className="catalog-button" title={t('Загрузить пачкой')} aria-label={t('Загрузить пачкой')} onClick={() => (auth.user ? setBatch(true) : auth.requestLogin(t('Войди, чтобы отправить несколько сеток сразу.'), 'batch'))}><Icon name="upload"/></button>
        <a className="catalog-button primary workshop-new" href={`${EDITOR_PATH}?new=1`} aria-label={t('Создать сетку')}><Icon name="plus"/><span>{t('Создать сетку')}</span></a></div></ShellTop>}
    {!backgrounds && <ShellGroup title={t('Теги')}>{CATALOG_TAGS.map((value) => <ShellItem key={value} label={t(value)} count={total ? total.gridTags?.[value] || 0 : undefined} active={!mine && tag === value} onClick={() => chooseTag(value)}/>)}</ShellGroup>}
    {batch && <Suspense fallback={null}><BatchUpload onClose={() => { setBatch(false); if (mine) setRetry(x => x + 1); }}/></Suspense>}
    <div className="workshop-kinds"><SegmentSwitch label={t('Что показать')} value={kind} options={KINDS()} onChange={showKind}/></div>
    <div key={kind} className="workshop-switch-view">{backgrounds ? <Backgrounds key={auth.user?.id || 'guest'} mine={mine} onMine={showMine} auth={auth}/> : <>
    <div className="catalog-toolbar workshop-toolbar"><h1>{mine ? t('Мои публикации') : tag ? t(tag) : t('Сетки героев')}</h1><SortTabs sort={sort} mine={mine} categories onSort={value=>{filter(setSort,value);filtered('grids','sort',value);}} onMine={()=>{showMine(true);filtered('grids','tab','mine');}}/></div>
    {!mine && <div className="catalog-tags catalog-filters workshop-tags"><button aria-pressed={!tag} onClick={()=>{filter(setTag,'');filtered('grids','tag','all');}}>{t('Все теги')}</button>{CATALOG_TAGS.map(value=><button key={value} aria-pressed={tag===value} onClick={()=>chooseTag(value)}>{t(value)}</button>)}</div>}
    {error && !mine && data && <Notice error report>{error}<button className="catalog-link" onClick={()=>setRetry(x=>x+1)}>{t('Попробовать снова')}</button></Notice>}
    {loading && !(data && !mine) ? <CardSkeletons label={t('Загружаем сетки…')}/> : error && (mine || !data) ? <LoadError error={error} onRetry={()=>setRetry(x=>x+1)}/> : mine ? <OwnedPublications items={privateItems} guestItems={owned} auth={auth}/> : data?.items.length ? <>
      <div className="catalog-results"><span>{t('Сеток: {count}', { count: data.total })}{sortNote(sort)}</span><HideAdultButton/><GridBackgroundSwitch/></div>
      <section key={`${sort}:${tag}:${page}`} className={`catalog-grid${loading ? ' is-loading' : ''}`} aria-label={t('Работы пользователей')}>{data.items.map((item,i)=><Fragment key={item.id}><WorkCard item={item} onChange={value=>updateLike(item.id,value)}/>{i===0 && <Spot place="grids" className="is-in-grid"/>}{i===1 && <PhoneStrip/>}</Fragment>)}</section>
      {data.total>12 && <nav className="catalog-pagination" aria-label={t('Страницы мастерской')}><button className="catalog-button" disabled={!page} onClick={()=>turn(page-1)}>{t('Назад')}</button><span>{page+1} / {Math.ceil(data.total/12)}</span><button className="catalog-button" disabled={(page+1)*12>=data.total} onClick={()=>turn(page+1)}>{t('Дальше')}</button></nav>}
    </> : !error && (query || tag ? <StateBlock title={t('Таких сеток пока нет')} text={t('Попробуй другое слово или посмотри все.')}><button type="button" className="catalog-button primary" onClick={() => { setQuery(''); filter(setTag, ''); }}>{t('Показать все сетки')}</button></StateBlock>
      : <StateBlock icon="grid" title={t('Мастерская начинается с твоей сетки')} text={t('Создай сетку в редакторе и отправь её на проверку.')}><a className="catalog-button primary" href={STUDIO_PATH}>{t('Открыть студию')}</a></StateBlock>)}
    </>}</div>
  </>;
}
// useLanguage: RU / EN redraws the whole workshop in place.
export default function CatalogApp() { useAppMotion(); useLanguage(); return <AccountProvider><CatalogShell/></AccountProvider>; }
function CatalogShell() {
  const auth = useAccount();
  const params = new URLSearchParams(location.search), id = params.get('id'), moderation = params.has('moderate'), rules = params.has('rules'), advertise = params.has('advertise'), creator = params.get('creator');
  const ownerToken = new URLSearchParams(location.hash.slice(1)).get('manage');
  const managing = !!ownerToken || params.has('manage');
  // ?creator=me: the menu of the search pages (server/seo-shell.mjs) does not know whose browser it is.
  const me = creator === 'me';
  // A background's page; the bot's messages before 2026-12-26 name it in ?comments=.
  const background = params.has('backgrounds') ? Number(id || params.get('comments')) || 0 : 0;
  useEffect(() => {
    if (!me || auth.loading) return;
    if (!auth.user) { auth.requestLogin('', 'menu'); return; }
    const url = new URL(location.href); url.searchParams.set('creator', auth.user.profile); location.replace(url.href);
  }, [me, auth.loading, auth.user?.id]);
  const tab = params.get('tab'), own = !!creator && creator === auth.user?.profile;
  // The gallery changes between grids and backgrounds in place: the menu follows (`onKind`).
  const [kind, setKind] = useState(() => (params.has('backgrounds') ? 'backgrounds' : 'grids')), [ownTab, setOwnTab] = useState(null);
  const here = moderation ? 'admin' : rules || advertise ? '' : creator ? ownTab ?? (own ? (['liked', 'follows'].includes(tab) ? tab : 'profile') : '') : background ? 'backgrounds' : id ? 'grids' : kind;
  return <SiteShell here={here} rail={(!!id || !!background) && !moderation} className={moderation ? 'is-admin' : ''}>
    {moderation ? <Moderation/> : rules ? <Rules/> : advertise ? <Suspense fallback={<p role="status">{t('Загружаем…')}</p>}><Advertise/></Suspense>
      : me ? <section className="catalog-empty">{auth.loading || auth.user ? <p role="status">{t('Загружаем профиль…')}</p> : <><Icon name="user"/><h2>{t('Здесь будет твой профиль')}</h2><p>{t('Войди, чтобы увидеть свои работы, лайки и подписки.')}</p><button type="button" className="catalog-button primary" onClick={() => auth.requestLogin('', 'menu')}>{t('Войти')}</button></>}</section>
      : creator ? <CreatorProfile id={creator} onTab={setOwnTab}/> : background ? <BackgroundPage id={background}/> : id ? <WorkDetail id={id} ownerToken={ownerToken} managing={managing}/> : <Gallery onKind={setKind}/>}
  </SiteShell>;
}
