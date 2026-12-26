import { useEffect, useRef, useState } from 'react';
import { BACKGROUND_SCREENS, BACKGROUND_TAGS, deviceScreen } from '../../scripts/background-document.mjs';
import { isAdultWork, SensitiveArt, useAdultConfirmed } from './Sensitive.jsx';
import { catalogAPI, CATALOG_PATH } from './api.js';
import { Credit, CreatorFace, CreatorName, Downloads } from './Creator.jsx';
import { LikeButton } from './Account.jsx';
import { Icon } from './Common.jsx';
import { locale, t } from '../../scripts/i18n.mjs';

// Shared menu backgrounds (server/catalog-backgrounds.mjs): the workshop's «Фоны» lists them with
// these cards, the builder's publish window picks tags here. Kept apart from the builder, so the
// workshop does not load its video encoder.
export const backgroundMedia = (id, file) => `/api/catalog/backgrounds/${id}/${file}`;
const seconds = (value) => t('{seconds} с', { seconds: (Math.round(value * 10) / 10).toLocaleString(locale) });

// Approved backgrounds with a tag, a screen and a search (title or author), 24 a page; `more` appends
// the next page; `aspects`: how many there are for every screen (the filter). Typing waits a
// moment, like the grids' search. `onSearch(query, total)`: a search's answer (the workshop's analytics).
export function useBackgrounds({ tag = '', query = '', sort = 'new', aspect = '', onSearch = null } = {}) {
  const [items, setItems] = useState(null), [total, setTotal] = useState(0), [aspects, setAspects] = useState({}), [page, setPage] = useState(0), [error, setError] = useState(''), [tries, setTries] = useState(0);
  const searched = useRef(onSearch); searched.current = onSearch;
  useEffect(() => { setItems(null); setPage(0); }, [tag, query, sort, aspect]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => catalogAPI(`/backgrounds?${new URLSearchParams({ tag, aspect, q: query, sort, page: String(page) })}`, { signal: controller.signal })
      .then((data) => { setItems((current) => page ? [...(current || []), ...data.items] : data.items); setTotal(data.total); setAspects(data.aspects || {}); setError(''); if (!page) searched.current?.(query, data.total); })
      .catch((problem) => { if (!controller.signal.aborted) setError(problem.message); }), query && !page ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tag, query, sort, aspect, page, tries]);
  const update = (id, patch) => setItems((current) => current?.map((item) => item.id === id ? { ...item, ...patch } : item));
  return { items, total, aspects, error, retry: () => { setError(''); setTries((value) => value + 1); }, more: () => setPage((value) => value + 1), update };
}

// «Любой» and the screens, each with how many backgrounds it has (none: greyed out); this device's
// screen is marked.
export function BackgroundScreenFilter({ value, onChange, counts = {} }) {
  const mine = deviceScreen();
  return <div className="catalog-tags background-screens" role="group" aria-label={t('Экран')}>
    <span className="background-screens-label">{t('Экран')}</span>
    <button aria-pressed={!value} onClick={() => onChange('')}>{t('Любой')}</button>
    {BACKGROUND_SCREENS.map((aspect) => {
      const count = counts[aspect] || 0, own = aspect === mine;
      return <button key={aspect} aria-pressed={value === aspect} disabled={!count && value !== aspect} title={own ? t('Твой экран') : undefined}
        aria-label={`${aspect}${own ? `, ${t('твой экран')}` : ''}: ${t('фонов: {count}', { count })}`} onClick={() => onChange(value === aspect ? '' : aspect)}>
        {aspect}{own && <i className="background-screen-mine" aria-hidden="true"/>}<small aria-hidden="true">{count}</small></button>;
    })}
  </div>;
}

// «Все теги» and the tags, as above the grids. `without`: a tag not offered here.
export function BackgroundTagFilter({ value, onChange, without = '' }) {
  return <div className="catalog-tags catalog-filters"><button aria-pressed={!value} onClick={() => onChange('')}>{t('Все теги')}</button>{BACKGROUND_TAGS.filter((tag) => tag !== without).map((tag) =>
    <button key={tag} aria-pressed={value === tag} onClick={() => onChange(value === tag ? '' : tag)}>{t(tag)}</button>)}</div>;
}
// Choosing up to three tags when publishing or moderating.
export function BackgroundTagPicker({ value, onChange }) {
  return <fieldset><legend>{t('Теги')} <span className="catalog-muted">{t('до трёх, необязательно')}</span></legend><div className="catalog-tags">{BACKGROUND_TAGS.map((tag) =>
    <button type="button" key={tag} aria-pressed={value.includes(tag)} disabled={!value.includes(tag) && value.length === 3} onClick={() => onChange(value.includes(tag) ? value.filter((x) => x !== tag) : [...value, tag])}>{t(tag)}</button>)}</div></fieldset>;
}

// A card: the poster (the light hover copy of the video while the pointer is on it — server/catalog-
// backgrounds.mjs PREVIEW) with the tags, the screen and the length laid over it, then the same two lines as a grid's
// card (WorkCard.jsx, 2026-12-26) and the actions. `onChange`: a like or a comment of this card. Redone on 2026-10-07: the
// title and the nickname were cut to three letters beside the buttons; then «большие и пусто» — so compact.
// An 18+ background stays blurred (Sensitive.jsx) and does not play until the viewer confirms their age.
// «Мои публикации» give a poster of their own (a guest's submission kept in this browser, whose
// files the server does not show yet) and a status line (`footer`). `bare`: on the author's own profile, one line without
// the author. The picture and the title open the background's page; `link` false: they do not (a choice in a window, a
// background that is not published yet).
export function BackgroundCard({ item, children, poster = null, playable = true, footer = null, onChange = null, bare = false, link = true }) {
  const video = useRef(null), covered = isAdultWork(item) && !useAdultConfirmed();
  const play = () => { const node = video.current; if (!node || covered || !playable) return; if (!node.src) node.src = (item.preview ? `${backgroundMedia(item.id, 'preview.webm')}?v=${item.preview}` : backgroundMedia(item.id, 'video.webm')); node.play().catch(() => {}); };
  const stop = () => { video.current?.pause(); };
  const Picture = link ? 'a' : 'div', Title = link ? 'a' : 'span', href = `${CATALOG_PATH}?backgrounds&id=${item.id}`;
  const comments = item.comments > 0 && <a className="catalog-downloads" href={`${href}#comments`} title={t('Комментарии')} aria-label={t('Комментарии: {count}', { count: item.comments })}><Icon name="comment" size={16}/>{item.comments}</a>;
  return <article className="background-card" onPointerEnter={play} onPointerLeave={stop} onFocus={play} onBlur={stop}>
    <SensitiveArt item={item} kind="background" className="background-card-nsfw"><Picture className="background-card-picture" {...(link ? { href, tabIndex: -1, 'aria-hidden': true } : {})}>
      <img src={poster || backgroundMedia(item.id, 'poster.jpg')} alt="" loading="lazy"/>
      <video ref={video} muted loop playsInline preload="none"/>
      {item.tags.length > 0 && <span className="background-card-tags">{item.tags.slice(0, 2).map((tag) => <i key={tag}>{t(tag)}</i>)}{item.tags.length > 2 && <i>+{item.tags.length - 2}</i>}</span>}
      <span className="background-card-facts"><i>{item.aspect}</i>{item.seconds ? <i>{seconds(item.seconds)}</i> : null}</span>
    </Picture></SensitiveArt>
    {bare ? <div className="work-card-body is-bare"><a className="work-card-title" href={href} title={item.title}><h2>{item.title}</h2></a>
      <span className="work-card-counts">{comments}<Downloads count={item.downloads}/><LikeButton item={item} path={`/backgrounds/${item.id}/like`} onChange={onChange}/></span><Credit item={item}/></div>
    : <div className={`work-card-body${item.creator || item.author ? '' : ' is-faceless'}`}>{(item.creator || item.author) && <CreatorFace item={item}/>}
      <Title className="work-card-title" {...(link ? { href } : {})} title={item.title}><h2>{item.title}</h2></Title>
      <span className="work-card-end">{onChange && <LikeButton item={item} path={`/backgrounds/${item.id}/like`} onChange={onChange}/>}</span>
      <div className="work-card-line"><p><CreatorName item={item} avatar={false}/></p><span className="work-card-counts"><Downloads count={item.downloads}/>{link && comments}</span></div></div>}
    {children}
    {footer}
  </article>;
}
