import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, Notice } from './Common.jsx';
import { LoadError, StateBlock } from '../StateBlock.jsx';
import { useCreatorWorks } from './creator-works.js';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH, EDITOR_PATH, GUIDES_PATH } from './api.js';
import WorkCard, { CardSkeletons } from './WorkCard.jsx';
import { BackgroundCard } from './BackgroundGallery.jsx';
import { HideAdultButton } from './Sensitive.jsx';
import { PROFILE_CHANGED, SubscribeButton, useAccount } from './Account.jsx';
import Follows from './Follows.jsx';
import LikeStart from './LikeStart.jsx';
import ProfileSettings from './ProfileSettings.jsx';
import SendToPC from '../SendToPC.jsx';
import AuthorStats from './AuthorStats.jsx';
import ProfileCover from './ProfileCover.jsx';
import AvatarCrop, { PICTURES } from './AvatarCrop.jsx';
import { badgesAhead } from '../../scripts/profile-badges.mjs';
import { BadgeWord } from './BadgeWord.jsx';
import { BadgeEditor, BadgeRow } from './Badges.jsx';
import { GuideCard, GuideTile } from '../guides/GuideParts.jsx';
import '../guides/guides.css';
import './settings.css';
import './profile.css';
import { bioParts } from '../../scripts/profile-links.mjs';
import { locale, t, tn } from '../../scripts/i18n.mjs';
import { HUB } from '../minigames/hub.mjs';
import { track } from '../site-stats.js';

// A creator's public profile (asked for on 2026-10-02; /workshop?creator=<key>, server/profiles.mjs):
// a workshop background behind the head (ProfileCover.jsx), the nickname, avatar, a few lines about them, the
// Telegram @username if they chose to show it, the badges beside the nickname (src/catalog/Badges.jsx; admins give them here
// with «Значки»), one line of numbers and results in the games, and the works: all together or by kind. The owner
// changes the lines about them right here, and gets «Настройки» (ProfileSettings.jsx) and «Понравилось» — what they liked, seen only by them (asked for on
// 2026-10-02; GET /profile/likes, ?tab=liked opens it), «Подписки» (GET /profile/follows, ?tab=follows) and
// «Статистика» (AuthorStats.jsx, ?tab=stats). `onTab`: the open tab, for the site's menu.
const KINDS = ['grids', 'backgrounds', 'guides'];
const PRIVATE = ['liked', 'follows', 'stats'];
const askedTab = () => new URLSearchParams(location.search).get('tab') || '';
function rememberTab(tab) {
  const url = new URL(location.href);
  if (PRIVATE.includes(tab)) url.searchParams.set('tab', tab); else url.searchParams.delete('tab');
  history.replaceState(history.state, '', url.href);
}
const telegramLink = (name) => `https://t.me/${name.replace(/^@/, '')}`;
// The tab a profile opens on: all the works, or the only kind there is.
const start = (profile) => { const kinds = KINDS.filter((name) => profile.stats[name] > 0); return kinds.length === 1 ? kinds[0] : 'all'; };
export default function CreatorProfile({ id, onTab }) {
  const auth = useAccount();
  const [profile, setProfile] = useState(null), [error, setError] = useState(''), [gone, setGone] = useState(false), [retry, setRetry] = useState(0), [kind, setKind] = useState(''), [settings, setSettings] = useState(false), [badges, setBadges] = useState(false);
  const [liked, setLiked] = useState(null), [likedError, setLikedError] = useState(''), [sort, setSort] = useState('new'), opened = useRef('');
  useEffect(() => {
    const controller = new AbortController(); setError('');
    catalogAPI(`/profiles/${encodeURIComponent(id)}`, { signal: controller.signal }).then((value) => {
      if (opened.current !== id) { opened.current = id; track('workshop.open', { kind: 'profile', id }); }
      setProfile(value);
      setKind((current) => current && (!PRIVATE.includes(current) || value.mine) ? current : PRIVATE.includes(askedTab()) && value.mine ? askedTab() : start(value));
      if (!value.mine) { setLiked(null); return; }
      setLikedError('');
      catalogAPI('/profile/likes', { signal: controller.signal }).then(setLiked).catch((e) => { if (!controller.signal.aborted) setLikedError(e.message); });
    }).catch((e) => { if (!controller.signal.aborted) { setError(e.message); setGone(e.status === 404); } });
    return () => controller.abort();
  }, [id, retry, auth.user?.id]);
  useEffect(() => { const again = () => setRetry((x) => x + 1); addEventListener(PROFILE_CHANGED, again); return () => removeEventListener(PROFILE_CHANGED, again); }, []);
  // A like put on what an empty «Понравилось» suggests: the list has it the next time it is opened.
  const changed = useRef(false);
  useEffect(() => { if (changed.current) { changed.current = false; setRetry((x) => x + 1); } }, [kind]);
  useEffect(() => { onTab?.(profile?.mine ? (kind === 'liked' || kind === 'follows' ? kind : 'profile') : ''); }, [kind, profile?.mine]);
  useEffect(() => { if (profile) document.title = `${profile.nickname} — GridStudio`; }, [profile?.nickname]);
  // The badges dragged into another order or hidden: seen at once, saved a moment later (the arrow keys move one step by step).
  const [orderError, setOrderError] = useState(''), saving = useRef(null);
  const saveOrder = () => { const { body, timer } = saving.current; clearTimeout(timer); saving.current = null; return catalogAPI('/profile', { method: 'PATCH', body }); };
  const arrange = (body) => {
    setOrderError(''); setProfile((current) => ({ ...current, ...body })); clearTimeout(saving.current?.timer);
    saving.current = { body: { ...saving.current?.body, ...body }, timer: setTimeout(() => saveOrder().catch((e) => { setOrderError(e.message); setRetry((x) => x + 1); }), 500) };
  };
  useEffect(() => () => { if (saving.current) saveOrder().catch(() => {}); }, []);
  const works = kind === 'all' || KINDS.includes(kind), order = kind === 'guides' && sort === 'downloads' ? 'new' : sort;
  const list = useCreatorWorks(profile?.key, { kind: works ? kind : 'all', sort: order, first: profile?.works, active: works });
  if (!profile && error) { const others = <a className="catalog-button" href={CATALOG_PATH}><Icon name="workshop"/>{t('Вернуться в мастерскую')}</a>;
    return gone ? <StateBlock icon="user" level="h1" title={t('Профиль не найден')} text={t('Проверь ссылку: возможно, она скопирована не целиком.')}>{others}</StateBlock>
      : <LoadError error={error} level="h1" onRetry={() => setRetry(retry + 1)}>{others}</LoadError>; }
  if (!profile) return <section className="creator-sky skeleton is-loading"><span role="status" aria-label={t('Загружаем профиль…')}/></section>;
  const { stats } = profile;
  const hideBadge = (id, on) => { const { badges: seen, hiddenBadges: off = [] } = profile, without = (list) => list.filter((x) => x !== id); arrange(on ? { badges: without(seen), hiddenBadges: [...off, id] } : { badges: [...seen, id], hiddenBadges: without(off) }); };
  const tab = (value, label, count) => <button key={value} aria-pressed={kind === value} onClick={() => choose(value)}>{label}{count !== undefined && <span className="catalog-count">{count.toLocaleString(locale)}</span>}</button>;
  const choose = (value) => { setKind(value); rememberTab(value); };
  // «Понравилось» and «Подписки» are pages of their own in the site's menu: a title, without the profile over it.
  const compact = profile.mine && ['liked', 'follows'].includes(kind);
  const kinds = KINDS.filter((name) => stats[name] > 0), labels = { grids: t('Сетки'), backgrounds: t('Фоны'), guides: t('Гайды') };
  const all = stats.grids + stats.backgrounds + stats.guides;
  const shown = !works ? 0 : kind === 'all' ? all : stats[kind];
  if (compact) return <>
    <header className="creator-mini"><h1>{kind === 'follows' ? t('Подписки') : t('Понравилось')}</h1></header>
    <div key={kind} className="workshop-switch-view">{kind === 'follows' ? <Follows/> : <Liked onLike={() => { changed.current = true; }} liked={liked} error={likedError} onUpdate={(list, itemId, value) => setLiked((current) => ({ ...current, [list]: current[list].map((item) => item.id === itemId ? { ...item, ...value } : item) }))}/>}</div>
  </>;
  return <>
    <ProfileCover profile={profile} liked={liked} onChange={(cover) => setProfile((current) => ({ ...current, cover }))}/>
    <div className="creator-sheet">
      <header className="creator-head"><Avatar profile={profile} onSaved={async () => { await auth.refresh().catch(() => {}); setRetry((x) => x + 1); }}/>
        <div className="creator-about">
          <div className="creator-name-line"><h1>{profile.nickname}</h1><BadgeRow badges={profile.badges || []} hidden={profile.hiddenBadges} likes={stats.likes} best={profile.dotadle?.best} {...(profile.mine ? { onOrder: (ids) => arrange({ badges: ids }), onHide: hideBadge } : {})}/></div>
          {orderError && <Notice error>{orderError}</Notice>}
          {(profile.bio || profile.mine) && <Bio profile={profile} onSaved={(bio) => setProfile((current) => ({ ...current, bio }))}/>}
          <p className="creator-facts"><span>{t('На сайте с {date}', { date: new Date(profile.joined).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>
            {profile.telegram && <a href={telegramLink(profile.telegram)} target="_blank" rel="noreferrer"><Icon name="telegram" size={15}/>{profile.telegram}</a>}</p>
        </div>
        <div className="creator-side-actions">
          {!profile.mine && <SubscribeButton compact item={profile} path={`/profiles/${profile.key}/subscribe`} onChange={(value) => setProfile((current) => ({ ...current, ...value }))}/>}
          {profile.mine && <button className="catalog-button" onClick={() => setSettings(true)}><Icon name="settings"/>{t('Настройки')}</button>}
          {auth.admin && <button className="catalog-button" onClick={() => setBadges(true)}><Icon name="award"/>Значки</button>}
          <ShareProfile/></div>
      </header>
      <div className="creator-line">
        <dl className="creator-stats"><div><dt>{t('Лайки')}</dt><dd>{stats.likes.toLocaleString(locale)}</dd></div><div><dt>{t('Скачивания')}</dt><dd>{(stats.downloads || 0).toLocaleString(locale)}</dd></div><div><dt>{t('Работы')}</dt><dd>{all.toLocaleString(locale)}</dd></div></dl>
        <Games dotadle={profile.dotadle} places={profile.minigames || []} ahead={profile.mine ? badgesAhead({ likes: stats.likes, streak: profile.dotadle?.best || 0 }) : []}/>
      </div>
      {!profile.mine && all > 0 && <SendToPC text={t('Сетки и фоны ставятся в Dota с компьютера. Пришлём ссылку в Telegram — открой её на ПК.')}/>}
      {(kinds.length > 0 || profile.mine) && <div className="creator-toolbar"><div className="catalog-tabs" role="group" aria-label={t('Работы автора')}>
          {kinds.length !== 1 && tab('all', t('Все'), all)}{kinds.map((name) => tab(name, labels[name], stats[name]))}
          {profile.mine && tab('stats', t('Статистика'))}</div>
        <div className="creator-tools">{works && kind !== 'guides' && <HideAdultButton/>}
          {shown > 2 && <select className="creator-sort" aria-label={t('Порядок')} value={order} onChange={(event) => setSort(event.target.value)}>
            <option value="new">{t('Сначала новые')}</option><option value="likes">{t('По лайкам')}</option>{kind !== 'guides' && <option value="downloads">{t('По скачиваниям')}</option>}</select>}
          {profile.mine && works && kind !== 'guides' && <a className="catalog-link" href={`${CATALOG_PATH}?${kind === 'backgrounds' ? 'backgrounds&' : ''}mine=1`}>{t('Статусы проверки')}</a>}</div></div>}
      <div key={kind} className="workshop-switch-view">{kind === 'stats' ? <AuthorStats/>
        : !shown ? <section className="catalog-empty creator-empty"><Icon name="grid"/><h2>{t('Работ пока нет')}</h2>
          {profile.mine && <><p>{t('Сделай сетку или фон и отправь в мастерскую: после проверки работа появится здесь.')}</p>
            <div className="catalog-actions"><a className="catalog-button primary" href={`${EDITOR_PATH}?new=1`}>{t('Создать сетку')}</a><a className="catalog-button" href={CUSTOMIZE_PATH}>{t('Собрать фон')}</a></div></>}</section>
        : <>{list.items ? <section className={`creator-works${list.busy ? ' is-busy' : ''}`} aria-label={t('Работы автора')} aria-busy={list.busy}>{list.items.map(({ kind: name, item }) => name === 'grids' ? <WorkCard key={`g${item.id}`} bare item={item} onChange={(value) => list.update('grids', item.id, value)}/>
            : name === 'backgrounds' ? <BackgroundCard key={`b${item.id}`} bare item={item} onChange={(value) => list.update('backgrounds', item.id, value)}/> : <GuideTile key={`t${item.id}`} item={item}/>)}</section>
            : !list.error && <CardSkeletons className="creator-works" label={t('Загружаем работы…')} count={Math.min(6, shown)}/>}
          {list.error && <Notice error>{list.error}</Notice>}
          {(list.more || list.error) && <button type="button" ref={list.end} className="catalog-button creator-more" onClick={list.next}>{list.error ? t('Попробовать ещё раз') : t('Показать ещё')}</button>}</>}
      </div>
    </div>
    {badges && <BadgeEditor profile={profile} onChange={(value) => setProfile((current) => ({ ...current, ...value }))} onClose={() => setBadges(false)}/>}
    {settings && <ProfileSettings onClose={() => setSettings(false)} onSaved={async () => { await auth.refresh().catch(() => {}); setRetry((x) => x + 1); }}/>}
  </>;
}

// The avatar; the owner's is a button: a picture is picked and placed under a round window.
function Avatar({ profile, onSaved }) {
  const input = useRef(null), [file, setFile] = useState(null), image = <img className="creator-avatar" src={profile.avatar} alt="" width="148" height="148"/>;
  if (!profile.mine) return image;
  return <><button type="button" className="creator-avatar-edit" aria-label={t('Сменить аватарку')} title={t('Сменить аватарку')} onClick={() => input.current.click()}>{image}<span aria-hidden="true"><Icon name="camera" size={28}/></span></button>
    <input ref={input} type="file" accept={PICTURES} className="catalog-file" onChange={(event) => { setFile(event.target.files[0] || null); event.target.value = ''; }}/>
    {file && <AvatarCrop file={file} onClose={() => setFile(null)} onSave={async (blob) => { await catalogAPI('/profile/avatar', { method: 'PUT', raw: blob }); onSaved(); }}/>}</>;
}

// The lines about the author. The owner changes them in place: Ctrl + Enter saves, Escape leaves them as they were.
const BIO = 300;
// Between the text and the field nothing jumps: what was there fades out (its copy) over what comes in, while the
// box goes from one height to the other and the rest of the card moves with it.
function Bio({ profile, onSaved }) {
  const [text, setText] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const box = useRef(null), before = useRef(null), editing = text !== null;
  const turn = (value) => { const node = box.current; before.current = { height: node.offsetHeight, copy: node.firstElementChild.cloneNode(true) }; setText(value); };
  useLayoutEffect(() => {
    const was = before.current, node = box.current; before.current = null;
    if (!was || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { height, copy } = was, move = { duration: 320, easing: 'cubic-bezier(.3, .7, .2, 1)' };
    copy.inert = true; copy.setAttribute('aria-hidden', 'true'); copy.classList.add('creator-bio-was'); node.append(copy);
    const size = node.animate([{ height: `${height}px`, overflow: 'clip' }, { height: `${node.offsetHeight}px`, overflow: 'clip' }], move);
    node.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], move);
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => copy.remove();
    return () => { size.cancel(); copy.remove(); };
  }, [editing]);
  const edit = () => { setError(''); turn(profile.bio || ''); };
  return <div className="creator-bio-box" ref={box}>{editing ? form() : line()}</div>;
  function line() { return profile.bio ? <div className="creator-bio-line"><p className="creator-bio">{bioParts(profile.bio).map((part, i) => part.href ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow ugc">{part.text}</a> : part.text)}</p>
    {profile.mine && <button type="button" className="creator-bio-edit" aria-label={t('Изменить «О себе»')} title={t('Изменить «О себе»')} onClick={edit}><Icon name="edit" size={16}/></button>}</div>
    : profile.mine && <button type="button" className="creator-bio-edit" onClick={edit}><Icon name="edit" size={16}/>{t('Рассказать о себе')}</button>; }
  async function save(event) {
    event?.preventDefault(); setBusy(true); setError('');
    try { const value = await catalogAPI('/profile', { method: 'PATCH', body: { bio: text } }); turn(null); onSaved(value.bio); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  function form() { return <form className="creator-bio-form" onSubmit={save}>
    <textarea autoFocus maxLength={BIO} value={text} aria-label={t('О себе')} placeholder={t('Что делаешь, где тебя найти')} onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); turn(null); } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) save(event); }}/>
    {error && <Notice error>{error}</Notice>}
    <div><small>{text.length} / {BIO}</small><button type="button" className="catalog-button" onClick={() => turn(null)}>{t('Отмена')}</button>
      <button className="catalog-button primary" disabled={busy || text === (profile.bio || '')}>{busy ? t('Сохраняем…') : t('Сохранить')}</button></div>
  </form>; }
}

function ShareProfile() {
  const [copied, setCopied] = useState(false), label = copied ? t('Скопировано') : t('Скопировать ссылку на профиль');
  const share = async () => { const url = new URL(location.href); url.searchParams.delete('tab'); try { await navigator.clipboard.writeText(url.href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* The address is in the browser's own bar. */ } };
  return <button type="button" className="catalog-button" title={label} aria-label={label} onClick={share}><Icon name={copied ? 'check' : 'share'}/></button>;
}
// Beside the numbers: Dotadle's streak, the best places in the minigames' tables of records (server/minigames.mjs placements)
// and, to the owner only, how far the next badges are: the likes' one by itself, Dotadle's in the streak's line.
const gameName = (id) => t(HUB.find((game) => game.id === id)?.name || id);
function Games({ dotadle, places, ahead }) {
  const likes = ahead.find(({ badge }) => badge.likes), streak = dotadle && ahead.find(({ badge }) => badge.streak);
  if (!dotadle && !places.length && !likes) return null;
  return <ul className="creator-games">
    {dotadle && <li><a href="./dotadle" title={t('Побед {won} из {played}, лучшая серия {best}', dotadle)}><Icon name="target" size={26}/><span><b>Dotadle</b>
      <small>{dotadle.streak ? t('{days} подряд', { days: tn(dotadle.streak, ['день', 'дня', 'дней'], ['day', 'days']) }) : t('Побед {won} из {played}', dotadle)}{streak && t(', до значка ещё {left}', { left: streak.goal - dotadle.streak })}</small></span></a></li>}
    {places.slice(0, 2).map((place) => <li key={place.game}><a href={`./minigames?game=${place.game}`}><Icon name="trophy" size={26}/><span><b>{gameName(place.game)}</b><small>{t('{rank}-е место в рекордах', { rank: place.rank })}</small></span></a></li>)}
    {likes && <li className="is-ahead" title={t(likes.badge.hint)}><BadgeWord badge={likes.badge}/><span><b>{t('Значок «{name}»', { name: t(likes.badge.label) })}</b><small>{t('Осталось {left}', { left: (likes.goal - likes.now).toLocaleString(locale) })}</small></span></li>}
  </ul>;
}

// Grids, backgrounds or guides as the workshop shows them. `onUpdate(list, id, value)`: a like.
function Works({ kind, items, onUpdate }) {
  if (kind === 'grids') return <section className="catalog-grid" aria-label={t('Сетки')}>{items.map((item) => <WorkCard key={item.id} item={item} onChange={(value) => onUpdate('grids', item.id, value)}/>)}</section>;
  if (kind === 'backgrounds') return <section className="background-grid" aria-label={t('Фоны')}>{items.map((item) => <BackgroundCard key={item.id} item={item} onChange={(value) => onUpdate('backgrounds', item.id, value)}/>)}</section>;
  return <section className="guide-grid creator-guides" aria-label={t('Гайды')}>{items.map((item) => <GuideCard key={item.id} item={item}/>)}</section>;
}

// «Понравилось»: what the owner liked, the latest first, by kind. A like taken off here stays on the
// list until the page is opened again, so it can be put back.
function Liked({ liked, error, onUpdate, onLike }) {
  const [kind, setKind] = useState('');
  if (!liked) return error ? <Notice error>{error}</Notice> : <p role="status">{t('Загружаем…')}</p>;
  if (KINDS.every((name) => !liked[name].length)) return <><p className="first-lead">{t('Здесь собираются работы, которым ты поставил лайк. Начни с тех, что нравятся другим.')}</p><LikeStart onLike={onLike}/></>;
  const shown = kind || KINDS.find((name) => liked[name].length) || 'grids', items = liked[shown];
  const labels = { grids: t('Сетки'), backgrounds: t('Фоны'), guides: t('Гайды') };
  return <>
    <div className="creator-liked-head">
      <div className="catalog-tabs" role="group" aria-label={t('Понравилось')}>{KINDS.map((name) => <button key={name} aria-pressed={shown === name} onClick={() => setKind(name)}>
        {labels[name]}<span className="catalog-count">{liked[name].length}</span></button>)}</div>
      <p className="catalog-muted creator-private"><Icon name="lock" size={14}/>{t('Видно только тебе')}</p>
    </div>
    {items.length ? <Works kind={shown} items={items} onUpdate={onUpdate}/>
      : shown === 'guides' ? <section className="catalog-empty creator-empty"><Icon name="heart"/><h2>{t('Понравившихся гайдов пока нет')}</h2><p>{t('Поставь гайду лайк, и он появится здесь.')}</p><a className="catalog-button" href={GUIDES_PATH}>{t('Открыть гайды')}</a></section>
      : <><p className="first-lead">{shown === 'grids' ? t('Понравившихся сеток пока нет. Вот что нравится другим.') : t('Понравившихся фонов пока нет. Вот что нравится другим.')}</p><LikeStart kinds={[shown]} onLike={onLike}/></>}
  </>;
}
