import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Spot } from '../Spot.jsx';
import { CATALOG_TAGS, normalizeCatalogGrid } from '../../scripts/catalog-document.mjs';
import { Brand, Icon, Modal, Notice, SegmentSwitch, Stats, useSearchCount } from './Common.jsx';
import { ADVERTISE_PATH, catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH, EDITOR_PATH, GUIDES_PATH, RULES_PATH, STUDIO_PATH, countDownload, downloadGrid, forgetWork, managementLink, ownedWorks, rememberWork } from './api.js';
import GridPreview from './GridPreview.jsx';
import { foreignNoticeable, foreignSample, gridForeignGlyphs } from '../../scripts/dota-rendering.mjs';
import { HideAdultButton, SensitiveArt } from './Sensitive.jsx';
import { AdminEditButton } from './AdminEdit.jsx';
import { InstallButton } from './InstallGuide.jsx';
import SubmissionForm from './SubmissionForm.jsx';
import WorkCard from './WorkCard.jsx';
import { CreatorName } from './Creator.jsx';
import CreatorProfile from './CreatorProfile.jsx';
import ItemComments from './ItemComments.jsx';
import { BackgroundCommentsButton, BackgroundCommentsWindow } from './BackgroundComments.jsx';
import ReportDialog from './ReportDialog.jsx';
import Moderation from './Moderation.jsx';
import Rules from './Rules.jsx';
import OwnedPublications from './OwnedPublications.jsx';
import OwnedBackgrounds from './OwnedBackgrounds.jsx';
import SeasonSwitch from '../season/SeasonSwitch.jsx';
import { AccountProvider, AccountButton, LikeButton, SubscribeButton, useAccount } from './Account.jsx';
import SendToPC from '../SendToPC.jsx';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { VersionButton } from '../ChangelogButton.jsx';
import { CommunityLink } from '../Community.jsx';
import { GridBackgroundSwitch } from './GridBackgroundSwitch.jsx';
import { BackgroundCard, BackgroundScreenFilter, BackgroundTagFilter, useBackgrounds } from './BackgroundGallery.jsx';
import LanguageSwitch from '../LanguageSwitch.jsx';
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
const usedBackground = (item) => track('workshop.download', { kind: 'background', way: 'builder', id: String(item.id) });

// A report on a grid or (kind 'background') a menu background; signed-in only since 2026-10-07 (no captcha).
function Report({ item, onClose, kind = 'grid' }) {
  const background = kind === 'background';
  return <ReportDialog kind={kind} onClose={onClose} title={background ? t('Пожаловаться на фон') : t('Пожаловаться на сетку')}
    question={background ? t('Что не так с фоном «{title}»?', { title: item.title }) : t('Что не так с работой «{title}»?', { title: item.title })}
    send={(reason) => catalogAPI(background ? `/backgrounds/${item.id}/report` : `/works/${item.id}/report`, { method: 'POST', body: { reason } })}/>;
}
function WorkDetail({ id, ownerToken, managing }) {
  const auth = useAccount();
  const [item, setItem] = useState(null), [error, setError] = useState(''), [editing, setEditing] = useState(false), [replacement, setReplacement] = useState(null);
  const [deleting, setDeleting] = useState(false), [deleted, setDeleted] = useState(false), [busy, setBusy] = useState(false), [report, setReport] = useState(false), [copied, setCopied] = useState(false);
  const foreign = useMemo(() => gridForeignGlyphs(item?.grid), [item?.grid]), opened = useRef('');
  async function reload() { setError(''); try { setItem(await catalogAPI(managing ? `/manage/${id}` : `/works/${id}`, { token: ownerToken })); } catch (e) { setError(e.message); } }
  useEffect(() => { const c = new AbortController(); setItem(null); setError(''); catalogAPI(managing ? `/manage/${id}` : `/works/${id}`, { token: ownerToken, signal: c.signal }).then(value => {
    // A secret management link opened in this browser also lets the editor update the draft.
    if (managing && ownerToken) rememberWork({ id, token: ownerToken, title: value.title });
    if (!managing && opened.current !== id) { opened.current = id; track('workshop.open', { kind: 'grid', id }); }
    setItem(value);
  }).catch(e => { if (!c.signal.aborted) setError(e.message); }); return () => c.abort(); }, [id, ownerToken, managing, auth.user?.id]);
  if (deleted) return <section className="catalog-empty"><h1>{t('Публикация удалена')}</h1><p>{t('Она больше не доступна в мастерской. Файлы в редакторе не изменены.')}</p><a className="catalog-button" href={CATALOG_PATH}>{t('Вернуться в мастерскую')}</a></section>;
  if (!item) return <section className="catalog-empty">{error ? <><Notice error report>{error}</Notice>{managing && !auth.user && <button className="catalog-button" onClick={() => auth.requestLogin('', 'manage')}>{t('Войти')}</button>}<button className="catalog-button" onClick={reload}>{t('Попробовать снова')}</button></> : <p role="status">{t('Загружаем сетку…')}</p>}</section>;
  return <>
    <a className="catalog-back" href={managing ? `${CATALOG_PATH}?mine=1` : CATALOG_PATH}><Icon name="back"/>{managing ? t('Мои публикации') : t('Все сетки')}</a>
    <section className="catalog-detail"><div>{managing ? <GridPreview grid={item.grid} title={item.title} large/> : <SensitiveArt item={item}><GridPreview grid={item.grid} title={item.title} large/></SensitiveArt>}
      <div className="catalog-preview-caption"><p className="catalog-muted">{t('Превью 1193 × 593. Шрифты и портреты в игре могут отличаться.')}</p>{!managing && <HideAdultButton/>}<GridBackgroundSwitch/></div></div>
      <div className="catalog-detail-info"><div className="catalog-tags">{item.tags.map(tag => <span key={tag}>{t(tag)}</span>)}</div><h1>{item.title}</h1>
        <p className="catalog-author"><CreatorName item={item}/><span>{new Date(item.updated).toLocaleDateString(locale)}{item.downloads ? ` · ${t('Скачали: {count}', { count: item.downloads.toLocaleString(locale) })}` : ''}</span></p><Stats stats={item.stats}/>
        {item.stats.categories > 2000 && <Notice>{t('Более 2 000 категорий. На некоторых компьютерах сетка может заметно снизить FPS или вызвать вылет Dota.')}</Notice>}
        {foreignNoticeable(foreign) && <Notice>{t('{count} символов из {total} нет в шрифте Dota ({sample}). Игра рисует их шрифтом Windows, поэтому в Dota они выглядят иначе, чем на превью, и на разных компьютерах по-разному.', { count: foreign.count.toLocaleString(locale), total: foreign.total.toLocaleString(locale), sample: foreignSample(foreign) })}</Notice>}
        {managing ? <>
          <Notice>{item.blocked ? t('Публикация заблокирована') : { pending: t('На проверке'), approved: t('Опубликована'), rejected: t('Нужны изменения') }[item.status]}{item.status === 'pending' && item.published && t('. В мастерской пока видна прежняя версия.')}{item.reason && <>. {translateMessage(item.reason)}</>}</Notice>
          <a className={`catalog-button primary${item.blocked || !item.canEdit ? ' is-disabled' : ''}`} aria-disabled={item.blocked || !item.canEdit} href={item.blocked || !item.canEdit ? undefined : `${EDITOR_PATH}?catalog=${id}&manage=1`}>{t('Редактировать в редакторе')}<Icon name="edit"/></a>
          <button className="catalog-button" disabled={item.blocked || !item.canEdit} onClick={() => { setReplacement(null); setEditing(true); }}>{t('Изменить название, теги или JSON')}</button>
          {!item.linked && <><p className="catalog-muted">{item.status === 'pending' ? t('Привяжи сетку к аккаунту: бот сообщит, когда её одобрят, а после публикации её можно будет менять.') : t('Для изменения опубликованной сетки привяжи её к аккаунту.')} {t('Ссылка подтверждает, что сетка твоя.')}</p><button className="catalog-button" onClick={async () => { if (!auth.user) return auth.requestLogin(t('Войди, чтобы привязать сетку и редактировать её после публикации.')); try { await catalogAPI(`/manage/${id}/claim`, { method: 'POST', token: ownerToken, body: {} }); await reload(); } catch(e) { setError(e.message); } }}>{auth.user ? t('Привязать к моему аккаунту') : t('Войти')}</button></>}
          <button className="catalog-button" onClick={async () => { try { await navigator.clipboard.writeText(item.linked ? new URL(`${CATALOG_PATH}?id=${id}&manage=1`, location.href).href : managementLink(id, ownerToken)); setCopied(true); } catch { setError(t('Скопируй секретную ссылку из адресной строки.')); } }}>{copied ? t('Ссылка скопирована') : item.linked ? t('Скопировать ссылку на публикацию') : t('Скопировать ссылку управления')}</button>
          {item.published && !item.blocked && <a className="catalog-button" href={`${CATALOG_PATH}?id=${id}`}>{t('Открыть публичную страницу')}</a>}
          <p className="catalog-muted">{item.linked ? t('Управление доступно только из твоего аккаунта.') : t('Секретная ссылка подтверждает владение сеткой. Сохрани её для привязки к аккаунту.')}</p>
          <button className="catalog-link danger" onClick={() => setDeleting(true)}>{t('Удалить публикацию')}</button>
        </> : <><LikeButton item={item} onChange={value => setItem(current => ({...current,...value}))}/><SubscribeButton item={item} onChange={value => setItem(current => ({...current,...value}))}/><AdminEditButton item={item} onSaved={value => setItem(current => ({...current,...value}))}/>{item.mine && <a className="catalog-button" href={`${CATALOG_PATH}?id=${id}&manage=1`}>{t('Управлять публикацией')}</a>}<button className="catalog-button primary" onClick={() => { downloadGrid(item.grid); countDownload('work', item.id); track('workshop.download', { kind: 'grid', way: 'file', id: item.id }); }}><Icon name="download"/>{t('Скачать грид')}</button><InstallButton item={item}/>
          <a className="catalog-button" href={`${EDITOR_PATH}?catalog=${id}`} onClick={() => track('workshop.download', { kind: 'grid', way: 'editor', id: item.id })}>{t('Открыть в редакторе')}<Icon name="arrow"/></a><p className="catalog-muted">{t('В редакторе сетка добавится к твоему файлу после подтверждения.')}</p>
          <button className="catalog-link" onClick={() => (auth.user ? setReport(true) : auth.requestLogin(t('Войди, чтобы пожаловаться.')))}>{t('Пожаловаться')}</button></>}
        {error && <Notice error>{error}</Notice>}
      </div></section>
    {!managing && <div id="comments" className="catalog-comments"><ItemComments kind="work" id={item.id} total={item.comments || 0}/></div>}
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
    {report && <Report item={item} onClose={() => setReport(false)}/>}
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
const sortNote = (sort) => (SORT_NOTES[sort] ? ` · ${t(SORT_NOTES[sort])}` : '');

// Menu backgrounds users shared (server/catalog-backgrounds.mjs); «Использовать» opens one in the builder.
// «Мои публикации» (?backgrounds&mine=1) are the author's own, with statuses, as for grids.
function Backgrounds({ mine, onMine, auth }) {
  const [tag, setTag] = useState(''), [aspect, setAspect] = useState(''), [query, setQuery] = useState(''), [sort, setSort] = useState('popular'), [report, setReport] = useState(null);
  const { items, total, aspects, error, more, update } = useBackgrounds({ tag, query, sort, aspect, onSearch: useSearchCount('backgrounds') });
  const pick = (value) => { setSort(value); onMine(false); filtered('backgrounds', 'sort', value); };
  // ?comments=<id> (the bot's message about a comment): that background's comments open at once.
  const [linked, setLinked] = useState(null);
  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get('comments'));
    if (Number.isInteger(id) && id > 0) catalogAPI(`/backgrounds/${id}`).then(setLinked, () => {});
  }, []);
  const closeLinked = () => { setLinked(null); const url = new URL(location.href); url.searchParams.delete('comments'); url.hash = ''; history.replaceState(history.state, '', url); };
  return <>
    {linked && <BackgroundCommentsWindow item={linked} onClose={closeLinked} onCount={(comments) => update(linked.id, { comments })}/>}
    <div className="catalog-toolbar"><SortTabs sort={sort} mine={mine} onSort={pick} onMine={() => { onMine(true); filtered('backgrounds', 'tab', 'mine'); }}/>
      {!mine && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск фонов')} placeholder={t('Название или автор')} value={query} maxLength={80} onChange={e => setQuery(e.target.value)}/></label>}</div>
    {mine ? <OwnedBackgrounds auth={auth}/> : <>
    <div className="background-filters"><BackgroundTagFilter value={tag} onChange={(value) => { setTag(value); filtered('backgrounds', 'tag', tagId(value)); }}/><BackgroundScreenFilter value={aspect} onChange={(value) => { setAspect(value); filtered('backgrounds', 'aspect', value || 'any'); }} counts={aspects}/></div>
    {error && <Notice error>{error}</Notice>}
    {!items ? !error && <p role="status">{t('Загружаем фоны…')}</p> : items.length ? <>
      <div className="catalog-results"><span>{t('Фонов: {count}', { count: total })}{sortNote(sort)}</span><HideAdultButton/></div>
      <section className="background-grid" aria-label={t('Фоны пользователей')}>{items.map((item, i) => <Fragment key={item.id}><BackgroundCard item={item}><div className="background-card-actions">
        <LikeButton item={item} path={`/backgrounds/${item.id}/like`} onChange={value => update(item.id, value)}/>
        <BackgroundCommentsButton item={item} onCount={(comments) => update(item.id, { comments })}/>
        <button className="catalog-icon" aria-label={t('Пожаловаться на фон {title}', { title: item.title })} title={t('Пожаловаться')} onClick={() => (auth.user ? setReport(item) : auth.requestLogin(t('Войди, чтобы пожаловаться.')))}><Icon name="flag"/></button>
        <a className="catalog-button" href={`${CUSTOMIZE_PATH}?background=${item.id}`} onClick={() => usedBackground(item)}>{t('Использовать')}</a></div></BackgroundCard>{i === 0 && <Spot place="backgrounds" className="is-in-grid"/>}{i === 1 && <PhoneStrip/>}</Fragment>)}</section>
      {items.length < total && <button className="catalog-button background-more" onClick={more}>{t('Показать ещё')}</button>}
    </> : <section className="catalog-empty"><h2>{query || tag || aspect ? t('Таких фонов пока нет') : t('Здесь появятся фоны пользователей')}</h2><p>{query || tag || aspect ? `${t('Попробуй другой запрос.')} ` : ''}{t('Собери фон из GIF или видео и нажми «Опубликовать в мастерскую».')}</p><a className="catalog-button" href={CUSTOMIZE_PATH}>{t('Собрать фон')}</a></section>}
    </>}
    {report && <Report kind="background" item={report} onClose={() => setReport(null)}/>}
  </>;
}
function Gallery() {
  const auth = useAccount();
  const [kind, setKind] = useState(() => new URLSearchParams(location.search).has('backgrounds') ? 'backgrounds' : 'grids');
  const [query, setQuery] = useState(''), [tag, setTag] = useState(''), [sort, setSort] = useState('popular'), [mine, setMine] = useState(() => new URLSearchParams(location.search).has('mine')), [page, setPage] = useState(0);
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
    history.replaceState(history.state, '', url.href.replace(/backgrounds=(&|$)/, 'backgrounds$1')); setMine(false); setKind(value);
    if (value !== kind) filtered(value, 'tab', value);
  }
  const backgrounds = kind === 'backgrounds';
  const filter = (fn,value) => {fn(value);setPage(0);showMine(false);};
  // Preserve the mounted previews and the reader's position after a like.
  // Popularity order is fetched again on the next filter/page visit.
  const updateLike = (id, value) => setData(current => current && ({
    ...current, items: current.items.map(item => item.id === id ? { ...item, ...value } : item)
  }));
  return <>
    <header className="catalog-heading is-gallery"><div><div className="catalog-title"><span className="win-icon page-icon" aria-hidden="true"><Icon name={mine ? 'heart' : 'workshop'}/></span><h1>{mine ? t('Мои публикации') : t('Мастерская')}</h1>{!mine && <SegmentSwitch label={t('Что показать')} value={kind} options={KINDS()} onChange={showKind}/>}</div>
      <p>{mine ? (backgrounds ? t('Опубликованные фоны и заявки на проверке.') : t('Опубликованные сетки и заявки на проверке.')) : backgrounds ? t('Фоны главного меню от пользователей. Возьми готовый или собери свой.') : t('Найди свой вариант. Открой в редакторе и сделай по-своему.')}</p></div>
      <div className="catalog-actions">{backgrounds ? <a className="catalog-button primary" href={CUSTOMIZE_PATH}><Icon name="plus"/>{t('Собрать фон')}</a> : <>{!mine && <InstallButton/>}<button type="button" className="catalog-button" onClick={() => (auth.user ? setBatch(true) : auth.requestLogin(t('Войди, чтобы отправить несколько сеток сразу.'), 'batch'))}><Icon name="layers"/>{t('Загрузить пачкой')}</button><a className="catalog-button primary" href={`${EDITOR_PATH}?new=1`}><Icon name="plus"/>{t('Создать сетку')}</a></>}</div></header>
    {batch && <Suspense fallback={null}><BatchUpload onClose={() => { setBatch(false); if (mine) setRetry(x => x + 1); }}/></Suspense>}
    <div key={kind} className="workshop-switch-view">{backgrounds ? <Backgrounds key={auth.user?.id || 'guest'} mine={mine} onMine={showMine} auth={auth}/> : <>
    <div className="catalog-toolbar"><SortTabs sort={sort} mine={mine} categories onSort={value=>{filter(setSort,value);filtered('grids','sort',value);}} onMine={()=>{showMine(true);filtered('grids','tab','mine');}}/>
      {!mine && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск сеток')} placeholder={t('Название или автор')} value={query} maxLength={80} onChange={e=>filter(setQuery,e.target.value)}/></label>}</div>
    {!mine && <div className="catalog-tags catalog-filters"><button aria-pressed={!tag} onClick={()=>{filter(setTag,'');filtered('grids','tag','all');}}>{t('Все теги')}</button>{CATALOG_TAGS.map(value=><button key={value} aria-pressed={tag===value} onClick={()=>{filter(setTag,tag===value?'':value);filtered('grids','tag',tagId(tag===value?'':value));}}>{t(value)}</button>)}</div>}
    {error && <Notice error report>{error}<button className="catalog-link" onClick={()=>setRetry(x=>x+1)}>{t('Попробовать снова')}</button></Notice>}
    {loading ? <p role="status">{t('Загружаем сетки…')}</p> : mine ? <OwnedPublications items={privateItems} guestItems={owned} auth={auth}/> : data?.items.length ? <>
      <div className="catalog-results"><span>{t('Сеток: {count}', { count: data.total })}{sortNote(sort)}</span><HideAdultButton/><GridBackgroundSwitch/></div>
      <section className="catalog-grid" aria-label={t('Работы пользователей')}>{data.items.map((item,i)=><Fragment key={item.id}><WorkCard item={item} onChange={value=>updateLike(item.id,value)}/>{i===0 && <Spot place="grids" className="is-in-grid"/>}{i===1 && <PhoneStrip/>}</Fragment>)}</section>
      {data.total>12 && <nav className="catalog-pagination" aria-label={t('Страницы мастерской')}><button className="catalog-button" disabled={!page} onClick={()=>setPage(x=>x-1)}>{t('Назад')}</button><span>{page+1} / {Math.ceil(data.total/12)}</span><button className="catalog-button" disabled={(page+1)*12>=data.total} onClick={()=>setPage(x=>x+1)}>{t('Дальше')}</button></nav>}
    </> : !error && <section className="catalog-empty"><h2>{query||tag?t('Таких сеток пока нет'):t('Мастерская начинается с твоей сетки')}</h2><p>{query||tag?t('Попробуй другой запрос.'):t('Создай сетку в редакторе и отправь её на проверку.')}</p><a className="catalog-button" href={STUDIO_PATH}>{t('Открыть студию')}</a></section>}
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
  return <div className="catalog-page"><header className="catalog-nav"><Brand/><nav>{(auth.admin || auth.moderator) && <a href={`${CATALOG_PATH}?moderate`}>{auth.admin ? 'Админка' : 'Модерация'}</a>}<a href={ADVERTISE_PATH} aria-current={advertise ? 'page' : undefined}>{t('Реклама')}</a><CommunityLink/><a href={GUIDES_PATH}>{t('Гайды')}</a><a href={STUDIO_PATH}>{t('Студия')}<Icon name="arrow"/></a><SeasonSwitch/><AccountButton/></nav></header><main className="catalog-main">{(id || creator) && !moderation && <SendToPC text={id ? t('Сетка ставится в Dota с компьютера. Пришлём ссылку в Telegram — открой её на ПК.') : t('Сетки и фоны ставятся в Dota с компьютера. Пришлём ссылку в Telegram — открой её на ПК.')}/>}{moderation ? <Moderation/> : rules ? <Rules/> : advertise ? <Suspense fallback={<p role="status">{t('Загружаем…')}</p>}><Advertise/></Suspense> : creator ? <CreatorProfile id={creator}/> : id ? <WorkDetail id={id} ownerToken={ownerToken} managing={managing}/> : <Gallery/>}</main><footer className="catalog-footer"><span>GridStudio</span><a href={RULES_PATH}>{t('Правила мастерской')}</a><span className="catalog-footer-source"><a href="https://github.com/linsisss/dota2-grid-toolkit">GitHub</a><VersionButton/><LanguageSwitch/></span></footer></div>;
}
