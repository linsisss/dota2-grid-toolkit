import { useEffect, useRef, useState } from 'react';
import { Icon, Modal, Notice } from './Common.jsx';
import { useCreatorWorks } from './creator-works.js';
import { BackgroundTagFilter, backgroundMedia, useBackgrounds } from './BackgroundGallery.jsx';
import { profilePath } from './Creator.jsx';
import { catalogAPI, CUSTOMIZE_PATH } from './api.js';
import { ZoomSlider } from './AvatarCrop.jsx';
import { frameStyle, useFraming } from './framing.js';
import { COVER_ZOOM } from '../../scripts/background-document.mjs';
import { track } from '../site-stats.js';
import { t } from '../../scripts/i18n.mjs';

// The workshop background behind a profile's head (2026-12-26, the owner picked it out of three sketches): a menu
// background its owner chose, from anyone; without a choice their own most liked one, without any a plain strip
// (server/catalog-backgrounds.mjs profileCover). It moves: the first frame comes first, the video over it, not out of sight.
// The button stops it, and that is remembered; with reduced motion or saved traffic it stands until it is started. The owner
// chooses it and places it in one window («Сменить фон», CoverPicker below; framing.js).
const fileOf = (cover, name) => backgroundMedia(cover.id, name);
const PLAY = 'gridstudio.cover.play';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
const still = () => { try { const kept = localStorage.getItem(PLAY); if (kept) return kept === 'off'; } catch { /* Not remembered. */ } return calm(); };

function Moving({ cover, stopped, style }) {
  const video = useRef(null), [shown, setShown] = useState(false);
  useEffect(() => {
    const node = video.current;
    if (stopped) { node.pause(); return; }
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) node.play().catch(() => {}); else node.pause(); });
    watch.observe(node);
    return () => watch.disconnect();
  }, [stopped]);
  return <video ref={video} className={shown ? 'is-shown' : undefined} style={style} src={fileOf(cover, cover.video)} muted loop playsInline preload="auto" onPlaying={() => setShown(true)}/>;
}

export default function ProfileCover({ profile, liked, onChange }) {
  const { cover, mine } = profile, [picking, setPicking] = useState(false), [stopped, setStopped] = useState(still), [started, setStarted] = useState(!stopped);
  const sky = useRef(null);
  const toggle = () => { const next = !stopped; setStopped(next); setStarted(true); try { localStorage.setItem(PLAY, next ? 'off' : 'on'); } catch { /* For this page only. */ } };
  // The strip's own colour, always the same for a profile.
  const hue = [...profile.key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 360, 7), style = cover && frameStyle(cover.frame);
  return <div className={`creator-sky${cover ? '' : ' is-plain'}`} ref={sky} style={{ '--sky-hue': hue }}>
    {cover && <div className="creator-sky-art" key={cover.id} aria-hidden="true">
      <img src={fileOf(cover, cover.still || 'poster.jpg')} alt="" draggable={false} style={style}/>
      {cover.video && started && <Moving key={cover.video} cover={cover} stopped={stopped} style={style}/>}</div>}
    {(cover || mine) && <div className="creator-sky-bar">
      {cover && <p><a href={`${CUSTOMIZE_PATH}?background=${cover.id}`} title={t('Поставить этот фон в Dota')}>{t('Фон «{title}»', { title: cover.title })}</a>
        {cover.creator !== profile.key && cover.author && <small>{t('автор')} {cover.creator ? <a href={profilePath(cover.creator)}>{cover.author}</a> : cover.author}</small>}</p>}
      {cover?.video && <button type="button" className="catalog-button icon-button" aria-label={stopped ? t('Включить движение фона') : t('Остановить фон')} title={stopped ? t('Включить движение фона') : t('Остановить фон')} onClick={toggle}><Icon name={stopped ? 'play' : 'pause'}/></button>}
      {mine && <button type="button" className="catalog-button" onClick={() => setPicking(true)}><Icon name="image"/>{cover ? t('Сменить фон') : t('Поставить фон')}</button>}
    </div>}
    {picking && <CoverPicker cover={cover} sky={sky} owner={profile.key} own={profile.stats.backgrounds} liked={liked?.backgrounds || []} onClose={() => setPicking(false)} onChosen={(value) => { onChange(value); setPicking(false); }}/>}
  </div>;
}

// The background and how it stands behind the head: the chosen one at the top in the strip's own shape, dragged and zoomed there;
// under it the workshop's to choose from: popular and new ones, one's own and the liked ones. «Сохранить» saves both at once.
const fit = (list) => list.filter((item) => !item.tags.includes('18+'));
const CENTRE = { x: 50, y: 50, zoom: 1 };
function CoverPicker({ cover, sky, owner, own, liked, onClose, onChosen }) {
  const [list, setList] = useState('popular'), [tag, setTag] = useState(''), [query, setQuery] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [picked, setPicked] = useState(cover), [frame, setFrame] = useState(cover?.frame || CENTRE), [natural, setNatural] = useState(null);
  // The strip's shape on this screen (a profile without a background has a lower one: profile.css .creator-sky).
  const [shape] = useState(() => sky.current.clientWidth / (matchMedia('(max-width: 760px)').matches ? 236 : Math.min(400, Math.max(250, innerHeight * .38))));
  // The wheel scrolls the window: the zoom is the slider, two fingers or + and −.
  const box = useRef(null), stage = useRef(null), framing = useFraming({ box, natural, value: frame, onChange: setFrame, max: COVER_ZOOM, active: false });
  const all = useBackgrounds({ tag, query, sort: list === 'new' ? 'new' : 'popular' }), mine = useCreatorWorks(owner, { kind: 'backgrounds', active: list === 'own' }), likes = fit(liked);
  const whole = list === 'popular' || list === 'new', items = whole ? all.items && fit(all.items) : list === 'own' ? mine.items && fit(mine.items.map(({ item }) => item)) : likes;
  const other = picked?.id !== cover?.id, changed = !!picked && (other || ['x', 'y', 'zoom'].some((name) => frame[name] !== cover.frame[name]));
  function choose(item) {
    if (busy || item.id === picked?.id) return;
    const back = item.id === cover?.id;
    setNatural(null); setPicked(back ? cover : item); setFrame(back ? cover.frame : CENTRE); setError('');
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }));
  }
  async function save(what, body) {
    setBusy(what); setError('');
    try { const value = await catalogAPI('/profile', { method: 'PATCH', body }); if (body.cover !== undefined) track('profile.cover', { on: !!body.cover }); onChosen(value.cover); }
    catch (e) { setError(e.message); setBusy(''); }
  }
  return <Modal title={t('Фон профиля')} icon="image" size="covers" onClose={onClose}><div className="cover-picker">
    {picked && <div className="cover-stage" ref={stage}>
      <div className="cover-stage-art" key={picked.id} ref={box} style={{ aspectRatio: shape }} tabIndex={0} role="group" aria-label={t('Фон: двигай стрелками, приближай знаками + и −')} {...framing.props}>
        <img src={fileOf(picked, picked.still || 'poster.jpg')} alt="" draggable={false} style={frameStyle(frame)} onLoad={(event) => setNatural({ width: event.target.naturalWidth, height: event.target.naturalHeight })}/>
        {/* The poster is small (640 px): the video over it is sharp, and moves as it will on the profile. */}
        {!calm() && <Moving cover={{ id: picked.id, video: (picked === cover && cover.video) || 'video.webm' }} stopped={false} style={frameStyle(frame)}/>}</div>
      <div className="cover-stage-bar"><p>{t('Двигай фон, чтобы выбрать кадр')}</p><ZoomSlider value={frame.zoom} max={COVER_ZOOM} onChange={framing.zoomTo}/></div></div>}
    <div className="cover-picker-bar">
      <div className="catalog-tabs" role="group" aria-label={t('Подборка')}>{[['popular', t('Популярные')], ['new', t('Новые')], own > 0 && ['own', t('Мои')], likes.length && ['liked', t('Понравилось')]].filter(Boolean).map(([value, label]) =>
        <button key={value} type="button" aria-pressed={list === value} onClick={() => setList(value)}>{label}</button>)}</div>
      {whole && <label className="catalog-search"><Icon name="search"/><input aria-label={t('Поиск фонов')} placeholder={t('Название или автор')} value={query} maxLength={80} onChange={(event) => setQuery(event.target.value)}/></label>}
    </div>
    {whole && <BackgroundTagFilter value={tag} onChange={setTag} without="18+"/>}
    {whole && all.error && <Notice error>{all.error}</Notice>}
    {list === 'own' && mine.error && <Notice error>{mine.error}</Notice>}
    <div className="cover-picker-list" aria-busy={!items}>
      {!items ? !(whole ? all : mine).error && Array.from({ length: 9 }, (_, i) => <span key={i} className="cover-tile skeleton"/>)
        : items.map((item) => <CoverTile key={item.id} item={item} chosen={item.id === picked?.id} onChoose={() => choose(item)}/>)}
      {items && !items.length && <p className="catalog-muted">{t('Таких фонов пока нет')}</p>}
    </div>
    {whole && items && all.items.length < all.total && <button type="button" className="catalog-button cover-picker-more" onClick={all.more}>{t('Показать ещё')}</button>}
    {list === 'own' && (mine.more || mine.error) && <button type="button" ref={mine.end} className="catalog-button cover-picker-more" onClick={mine.next}>{mine.error ? t('Попробовать ещё раз') : t('Показать ещё')}</button>}
  </div>
  <footer className="cover-picker-foot">{error && <Notice error>{error}</Notice>}
    {cover && <button type="button" className="catalog-button cover-picker-off" disabled={!!busy} onClick={() => save('off', { cover: 0 })}>{busy === 'off' ? t('Сохраняем…') : t('Убрать фон')}</button>}
    <button type="button" className="catalog-button" disabled={!!busy} onClick={onClose}>{t('Отмена')}</button>
    <button type="button" className="catalog-button primary" disabled={!!busy || !changed || !natural} onClick={() => save('save', { ...(other ? { cover: picked.id } : {}), coverFrame: { id: picked.id, ...frame } })}>{busy === 'save' ? t('Сохраняем…') : t('Сохранить')}</button></footer></Modal>;
}
function CoverTile({ item, chosen, onChoose }) {
  const video = useRef(null);
  const play = () => { const node = video.current; if (!item.preview || calm()) return; if (!node.src) node.src = `${backgroundMedia(item.id, 'preview.webm')}?v=${item.preview}`; node.play().catch(() => {}); };
  return <button type="button" className="cover-tile" aria-pressed={chosen} onClick={onChoose} onPointerEnter={play} onFocus={play} onPointerLeave={() => video.current?.pause()} onBlur={() => video.current?.pause()}>
    <span><img src={backgroundMedia(item.id, 'poster.jpg')} alt="" loading="lazy"/><video ref={video} muted loop playsInline preload="none"/>{chosen && <i><Icon name="check" size={18}/></i>}</span>
    <b>{item.title}</b></button>;
}
