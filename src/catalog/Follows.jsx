import { useEffect, useState } from 'react';
import { Icon, Notice } from './Common.jsx';
import { SubscribeButton } from './Account.jsx';
import { BadgeIcons } from './Badges.jsx';
import { CreatorFace, profilePath } from './Creator.jsx';
import { backgroundMedia } from './BackgroundGallery.jsx';
import { frameStyle } from './framing.js';
import { isAdultWork, useAdultConfirmed } from './Sensitive.jsx';
import SmallCard, { SmallSkeletons, WorkArt, workLink } from './SmallCard.jsx';
import { catalogAPI, CATALOG_PATH } from './api.js';
import { locale, t, tn } from '../../scripts/i18n.mjs';
import './work.css';

// «Подписки» (server/catalog-api.mjs /profile/follows): the newest works of everyone the owner follows, then the authors
// themselves with their background and last three works. One taken off stays on the list until the page is opened again.
const day = (time) => new Date(time).toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(new Date(time).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const made = (item) => [item.grids && tn(item.grids, ['сетка', 'сетки', 'сеток'], ['grid', 'grids']), item.backgrounds && tn(item.backgrounds, ['фон', 'фона', 'фонов'], ['background', 'backgrounds']),
  item.guides && tn(item.guides, ['гайд', 'гайда', 'гайдов'], ['guide', 'guides']), item.likes > 0 && tn(item.likes, ['лайк', 'лайка', 'лайков'], ['like', 'likes'])].filter(Boolean).join(', ');
function AuthorCard({ item, adult, onChange }) {
  const works = item.works.filter((work) => adult || !isAdultWork(work));
  return <article className="follow-card">
    <a className="follow-cover" href={profilePath(item.key)} tabIndex={-1} aria-hidden="true">{item.cover ? <img src={backgroundMedia(item.cover.id, item.cover.file)} style={frameStyle(item.cover.frame)} alt="" loading="lazy" decoding="async"/> : <img className="is-avatar" src={item.avatar} alt=""/>}</a>
    <div className="follow-body"><header><CreatorFace item={{ creator: item }} size={80}/>
      <div><p><a href={profilePath(item.key)}>{item.name}</a><BadgeIcons badges={item.badges}/></p><small>{made(item)}</small></div>
      <SubscribeButton bell item={item} path={`/profiles/${item.key}/subscribe`} onChange={onChange}/></header>
      {works.length > 0 && <div className="follow-works">{works.map((work) => <a key={`${work.kind}:${work.id}`} href={workLink(work.kind, work.id)} title={work.title} aria-label={work.title}><WorkArt item={work} kind={work.kind}/></a>)}</div>}</div>
  </article>;
}
export default function Follows() {
  const adult = useAdultConfirmed(), [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => { const c = new AbortController(); catalogAPI('/profile/follows', { signal: c.signal }).then(setData, (e) => { if (!c.signal.aborted) setError(e.message); }); return () => c.abort(); }, []);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <div className="small-row" role="status" aria-label={t('Загружаем…')}><SmallSkeletons/></div>;
  const { items, latest = [] } = data, patch = (list, match, value) => setData((now) => ({ ...now, [list]: now[list].map((row) => (match(row) ? { ...row, ...value } : row)) }));
  if (!items.length) return <section className="catalog-empty creator-empty"><Icon name="bell"/><h2>{t('Подписок пока нет')}</h2><p>{t('Подпишись на автора в его профиле: о новых работах напишет бот.')}</p><a className="catalog-button" href={CATALOG_PATH}>{t('Открыть мастерскую')}</a></section>;
  return <div className="follows">
    {latest.length > 1 && <section><div className="row-head"><h2>{t('Новые работы')}</h2></div><div className="small-row is-scroll">{latest.map((item) => <SmallCard key={`${item.kind}:${item.id}`} item={item} kind={item.kind} note={day(item.created)} onChange={(value) => patch('latest', (row) => row.kind === item.kind && row.id === item.id, value)}/>)}</div></section>}
    <section><div className="row-head"><h2>{t('Авторы')}</h2><span>{tn(items.length, ['подписка', 'подписки', 'подписок'], ['author followed', 'authors followed'])}</span></div>
      <div className="follow-cards">{items.map((item) => <AuthorCard key={item.key} item={item} adult={adult} onChange={(value) => patch('items', (row) => row.key === item.key, value)}/>)}</div></section>
  </div>;
}
