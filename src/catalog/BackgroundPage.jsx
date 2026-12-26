import { useEffect, useRef, useState } from 'react';
import { Icon } from './Common.jsx';
import { LoadError, StateBlock } from '../StateBlock.jsx';
import WorkSkeleton from './WorkSkeleton.jsx';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH } from './api.js';
import { backgroundMedia } from './BackgroundGallery.jsx';
import { HideAdultButton, SensitiveArt, isAdultWork, useAdultConfirmed } from './Sensitive.jsx';
import { CreatorFace, CreatorName } from './Creator.jsx';
import { LikeButton, SubscribeButton, useAccount } from './Account.jsx';
import { ShareButton, WorkAround, dayOf, number } from './WorkPage.jsx';
import ReportDialog from './ReportDialog.jsx';
import SendToPC from '../SendToPC.jsx';
import { ShellTop } from '../shell/SiteShell.jsx';
import { locale, t } from '../../scripts/i18n.mjs';
import { track } from '../site-stats.js';
import './work.css';

// A menu background's page (/workshop?backgrounds&id=<number>, 2026-12-26), laid out as a grid's (WorkPage.jsx): the video
// as wide as fits, its author, what one does with it, the numbers, the comments. The bot's older links name the
// background in ?comments= (CatalogApp).
const list = `${CATALOG_PATH}?backgrounds`;
export default function BackgroundPage({ id }) {
  const auth = useAccount(), [item, setItem] = useState(null), [error, setError] = useState(''), [gone, setGone] = useState(false), [retry, setRetry] = useState(0), [report, setReport] = useState(false), opened = useRef(0);
  useEffect(() => {
    const c = new AbortController(); setItem(null); setError('');
    catalogAPI(`/backgrounds/${id}`, { signal: c.signal }).then((value) => {
      if (opened.current !== id) { opened.current = id; track('workshop.open', { kind: 'background', id: String(id) }); }
      setItem(value);
    }, (problem) => { if (!c.signal.aborted) { setError(problem.message); setGone(problem.status === 404); } });
    return () => c.abort();
  }, [id, retry, auth.user?.id]);
  useEffect(() => { if (item) document.title = `${item.title} — GridStudio`; }, [item?.title]);
  const others = <a className="catalog-button" href={list}><Icon name="image"/>{t('Все фоны')}</a>;
  if (!item && error) return gone ? <StateBlock icon="image" level="h1" title={t('Фон не найден')} text={t('Его удалили или ещё не опубликовали.')}>{others}</StateBlock>
    : <LoadError error={error} level="h1" onRetry={() => { setError(''); setRetry(retry + 1); }}>{others}</LoadError>;
  if (!item) return <WorkSkeleton label={t('Загружаем фон…')} back={list} all={t('Все фоны')} ratio={16 / 9}/>;
  const change = (value) => setItem((current) => ({ ...current, ...value })), [wide, high] = item.aspect.split(':').map(Number);
  const facts = [[item.downloads > 0 && number(item.downloads), t('Скачиваний')], [item.aspect, t('Экран')],
    [item.seconds > 0 && t('{seconds} с', { seconds: (Math.round(item.seconds * 10) / 10).toLocaleString(locale) }), t('Длина')],
    [t('{size} МБ', { size: (Math.round(item.bytes / 104857.6) / 10).toLocaleString(locale) }), t('Размер')], [dayOf(item.updated), t('Опубликован')]].filter(([value]) => value);
  return <>
    <ShellTop><a className="catalog-back" href={list}><Icon name="back"/>{t('Все фоны')}</a><span className="work-top"><HideAdultButton/><ShareButton title={item.title}/></span></ShellTop>
    <div className="work-stage" style={{ '--ratio': wide / high }}><img className="work-ground" src={backgroundMedia(item.id, 'poster.jpg')} alt=""/>
      <SensitiveArt item={item} kind="background"><Video item={item}/></SensitiveArt></div>
    <div className="work-page">
      <header className="work-head"><CreatorFace item={item} size={120}/>
        <div className="work-name"><h1>{item.title}</h1><div className="work-author"><CreatorName item={item} avatar={false}/><SubscribeButton item={item} compact onChange={change}/></div></div>
        <div className="work-actions"><a className="catalog-button primary" href={`${CUSTOMIZE_PATH}?background=${item.id}`} title={t('Фон откроется в конструкторе, там его можно поставить в Dota.')}
          onClick={() => track('workshop.download', { kind: 'background', way: 'builder', id: String(item.id) })}><Icon name="download"/>{t('Поставить в Dota')}</a>
          <ShareButton title={item.title}/><LikeButton item={item} path={`/backgrounds/${item.id}/like`} onChange={change}/></div>
      </header>
      <SendToPC text={t('Фон ставится в Dota с компьютера. Пришлём ссылку в Telegram — открой её на ПК.')}/>
      <section className="work-facts" aria-label={t('О фоне')}><dl>{facts.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {item.tags.length > 0 && <p className="work-tags">{item.tags.map((tag) => <span key={tag}>{t(tag)}</span>)}</p>}
        <span className="work-own">{item.mine ? <a className="catalog-link" href={`${list}&mine=1`}>{t('Мои публикации')}</a>
          : <button className="catalog-link" onClick={() => (auth.user ? setReport(true) : auth.requestLogin(t('Войди, чтобы пожаловаться.')))}><Icon name="flag" size={16}/>{t('Пожаловаться')}</button>}</span></section>
      <WorkAround item={item} kind="backgrounds"/>
    </div>
    {report && <ReportDialog kind="background" onClose={() => setReport(false)} title={t('Пожаловаться на фон')} question={t('Что не так с фоном «{title}»?', { title: item.title })}
      send={(reason) => catalogAPI(`/backgrounds/${item.id}/report`, { method: 'POST', body: { reason } })}/>}
  </>;
}
// The background itself moves; for those who asked for less motion it waits for a press.
function Video({ item }) {
  const covered = isAdultWork(item) && !useAdultConfirmed(), still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return covered ? <img className="work-video" src={backgroundMedia(item.id, 'poster.jpg')} alt=""/>
    : <video className="work-video" src={backgroundMedia(item.id, 'video.webm')} poster={backgroundMedia(item.id, 'poster.jpg')} aria-label={item.title} autoPlay={!still} controls={still} muted loop playsInline/>;
}
