import { Fragment, Suspense, lazy, useEffect, useState } from 'react';
import { Spot } from '../Spot.jsx';
import { Icon, Notice, useSearchCount } from '../catalog/Common.jsx';
import { AccountProvider, useAccount } from '../catalog/Account.jsx';
import SiteShell, { ShellGroup, ShellItem, ShellTop } from '../shell/SiteShell.jsx';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { GUIDE_CATEGORIES } from '../../scripts/guide-document.mjs';
import { t } from '../../scripts/i18n.mjs';
import { track } from '../site-stats.js';
import { GUIDES_PATH, guidesAPI } from './api.js';
import { openPage } from '../site/go.js';
import GuidePage from './GuidePage.jsx';
import { GuideCard } from './GuideParts.jsx';
import { LoadError, StateBlock } from '../StateBlock.jsx';
// The editor (TipTap) loads only for writing, not for reading.
const GuideWrite = lazy(() => import('./GuideWrite.jsx'));

// «Гайды» (asked for on 2026-10-02): the community's guides — the list (/guides, ?category=, ?mine),
// a guide (?id=), writing one (?write, ?write=<id>). Reading is open to all; writing, likes and
// comments need Telegram. The rules and the moderation are server/guides.mjs.
function GuideList({ mine: startMine }) {
  const auth = useAccount();
  const params = new URLSearchParams(location.search);
  const [category, setCategory] = useState(() => params.get('category') || ''), [mine, setMine] = useState(startMine);
  const [sort, setSort] = useState('new'), [query, setQuery] = useState(''), [data, setData] = useState(null), [error, setError] = useState(''), [retry, setRetry] = useState(0), [extra, setExtra] = useState({ page: 0, items: [] });
  const searched = useSearchCount('guides'), filtered = (filter, value) => track('workshop.filter', { section: 'guides', filter, value });
  useEffect(() => { document.title = t('Гайды по оформлению Dota 2 — GridStudio'); });
  useEffect(() => {
    const controller = new AbortController();
    setError(''); setExtra({ page: 0, items: [] });
    const timer = setTimeout(async () => {
      try {
        if (mine) setData(auth.user ? await guidesAPI('/mine', { signal: controller.signal }) : { items: [] });
        else { const found = await guidesAPI(`?${new URLSearchParams({ category, q: query, sort })}`, { signal: controller.signal }); setData(found); searched(query, found?.total); }
      } catch (e) { if (!controller.signal.aborted) { setError(e.message); setData(null); } }
    }, query ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [category, sort, query, mine, retry, auth.user?.id]);
  const choose = (next, own = false) => {
    const url = new URL(location.href);
    url.searchParams.delete('category'); url.searchParams.delete('mine');
    if (own) url.searchParams.set('mine', '1'); else if (next) url.searchParams.set('category', next);
    history.replaceState(history.state, '', url);
    setData(null); setMine(own); setCategory(next);
    if (own) filtered('tab', 'mine'); else filtered('category', next || 'all');
  };
  async function more() {
    try { const next = await guidesAPI(`?${new URLSearchParams({ category, q: query, sort, page: String(extra.page + 1) })}`); setExtra((current) => ({ page: current.page + 1, items: [...current.items, ...next.items] })); }
    catch (e) { setError(e.message); }
  }
  const write = () => (auth.user ? openPage(`${GUIDES_PATH}?write`) : auth.requestLogin(t('Войди, чтобы написать гайд.')));
  const items = data ? [...data.items, ...extra.items] : null;
  const all = data?.categories ? Object.values(data.categories).reduce((sum, count) => sum + count, 0) : undefined;
  const sections = [['', t('Все'), all], ...GUIDE_CATEGORIES.map((item) => [item.id, t(item.title), data?.categories ? data.categories[item.id] || 0 : undefined])];
  // The sections nobody has written for yet.
  const missing = data?.categories ? GUIDE_CATEGORIES.filter((item) => !data.categories[item.id]).map((item) => `«${t(item.title)}»`) : [];
  return <>
    <ShellTop>{!mine && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск гайдов')} placeholder={t('Найти гайд')} value={query} maxLength={80} onChange={(e) => setQuery(e.target.value)}/></label>}
      <button className="catalog-button primary guide-new" onClick={write}><Icon name="penLine"/><span>{t('Написать гайд')}</span></button></ShellTop>
    <ShellGroup title={t('Разделы гайдов')}>{sections.map(([id, name, count]) => <ShellItem key={id} label={name} count={count} active={!mine && category === id} onClick={() => choose(id)}/>)}
      <ShellItem label={t('Мои гайды')} active={mine} onClick={() => choose('', true)}/></ShellGroup>
    <div className="catalog-toolbar workshop-toolbar"><h1>{mine ? t('Мои гайды') : category ? sections.find(([id]) => id === category)?.[1] : t('Гайды')}</h1>
      {!mine && <div className="catalog-tabs" aria-label={t('Порядок')}><button aria-pressed={sort === 'new'} onClick={() => { setSort('new'); filtered('sort', 'new'); }}>{t('Новые')}</button><button aria-pressed={sort === 'popular'} onClick={() => { setSort('popular'); filtered('sort', 'popular'); }}>{t('Популярные')}</button></div>}</div>
    <div className="catalog-tags workshop-tags" aria-label={t('Разделы')}>{sections.map(([id, name]) => <button key={id} aria-pressed={!mine && category === id} onClick={() => choose(id)}>{name}</button>)}<button aria-pressed={mine} onClick={() => choose('', true)}>{t('Мои гайды')}</button></div>
    {error && items && <Notice error report>{error}<button className="catalog-link" onClick={() => setRetry((x) => x + 1)}>{t('Попробовать снова')}</button></Notice>}
    {mine && !auth.user && !auth.loading ? <StateBlock icon="guideBook" title={t('Войди, чтобы увидеть свои гайды')} text={t('Гайды привязаны к аккаунту: так их можно писать и править с любого устройства.')}>
      <button className="catalog-button primary" onClick={() => auth.requestLogin('', 'mine')}><Icon name="user"/>{t('Войти')}</button></StateBlock>
    : !items && error ? <LoadError error={error} onRetry={() => setRetry((x) => x + 1)}/>
    : !items ? <div className="guide-grid" role="status" aria-label={t('Загружаем гайды…')}>{[0, 1, 2, 3].map((i) => <span key={i} className={`guide-card is-loading skeleton${i || mine ? '' : ' is-lead'}`}/>)}</div>
    : items.length ? <>
      <section className="guide-grid" aria-label={mine ? t('Мои гайды') : t('Гайды')}>{items.map((item, i) => <Fragment key={item.id}><GuideCard item={item} mine={mine} lead={i === 0 && !mine}/>{i === 0 && !mine && <Spot place="guides" className="is-in-grid"/>}</Fragment>)}</section>
      {!mine && items.length < data.total && <button className="catalog-button guide-more" onClick={more}>{t('Показать ещё')}</button>}
      {!mine && !query && missing.length > 0 && <section className="guide-wanted"><div><h2>{t('Чего не хватает?')}</h2><p>{missing.length > 1 ? t('Пока нет гайдов в разделах {names}. Знаешь, как сделать, напиши первый.', { names: missing.join(', ') }) : t('Пока нет гайдов в разделе {names}. Знаешь, как сделать, напиши первый.', { names: missing[0] })}</p></div>
        <button className="catalog-button" onClick={write}><Icon name="penLine"/>{t('Написать гайд')}</button></section>}
    </> : query && !mine ? <StateBlock title={t('Ничего не нашлось')} text={t('Попробуй другое слово или посмотри все.')}><button type="button" className="catalog-button primary" onClick={() => { setQuery(''); choose(''); }}>{t('Показать все гайды')}</button></StateBlock>
    : <StateBlock icon="guideBook" title={mine ? t('Ты ещё не писал гайдов') : t('Здесь пока пусто')}
      text={mine ? t('Расскажи, как ты оформил профиль или минипрофиль: с картинками, видео и файлами.') : t('Стань первым: напиши гайд, и после проверки его увидят все.')}>
      <button className="catalog-button primary" onClick={write}><Icon name="penLine"/>{t('Написать гайд')}</button></StateBlock>}
  </>;
}

const WriteHold = () => <div className="guide-write is-holding" role="status" aria-label={t('Открываем редактор…')}><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></div>;
function GuidesShell() {
  const params = new URLSearchParams(location.search);
  const id = params.get('id'), write = params.has('write');
  return <SiteShell here="guides" rail={write || !!id} className="guides-page">
    {write ? <Suspense fallback={<WriteHold/>}><GuideWrite id={params.get('write') || ''}/></Suspense> : id ? <GuidePage id={id} review={params.get('review') || ''}/> : <GuideList mine={params.has('mine')}/>}
  </SiteShell>;
}
// useLanguage: RU / EN redraws the page in place.
export default function GuidesApp() { useAppMotion(); useLanguage(); return <AccountProvider><GuidesShell/></AccountProvider>; }
