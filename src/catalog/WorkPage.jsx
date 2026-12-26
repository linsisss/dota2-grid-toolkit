import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, Modal } from './Common.jsx';
import { catalogAPI, CATALOG_PATH, EDITOR_PATH } from './api.js';
import GridPreview from './GridPreview.jsx';
import { gridBackground, gridBackgroundImage, onGridBackground } from '../../scripts/grid-background.mjs';
import { foreignNoticeable, foreignSample, gridForeignGlyphs } from '../../scripts/dota-rendering.mjs';
import { HideAdultButton, SensitiveArt } from './Sensitive.jsx';
import { AdminEditButton } from './AdminEdit.jsx';
import ChangeHeroes from './ChangeHeroes.jsx';
import { openPage } from '../site/go.js';
import { InstallButton } from './InstallGuide.jsx';
import { CreatorFace, CreatorName, profilePath } from './Creator.jsx';
import SmallCard, { SmallSkeletons, WorkArt, workLink } from './SmallCard.jsx';
import ItemComments from './ItemComments.jsx';
import { LikeButton, SubscribeButton, useAccount } from './Account.jsx';
import { GridBackgroundSwitch } from './GridBackgroundSwitch.jsx';
import SendToPC from '../SendToPC.jsx';
import { ShellTop } from '../shell/SiteShell.jsx';
import { locale, t, tn } from '../../scripts/i18n.mjs';
import { track } from '../site-stats.js';
import './work.css';

// A published grid's page (the owner's choice of 2026-12-26 out of two sketches): the grid as wide as the page, its author
// on the edge of the picture, one row with everything one does with it, the numbers, then the author's other grids,
// the comments and similar ones (server/catalog-store.mjs around). `onChange`: a like, a subscription, an admin's correction.
export default function WorkPage({ item, onChange, onReport }) {
  const auth = useAccount(), foreign = useMemo(() => gridForeignGlyphs(item.grid), [item.grid]), [why, setWhy] = useState(false);
  const actions = useRef(null), editor = `${EDITOR_PATH}?catalog=${item.id}`;
  const edited = () => track('workshop.download', { kind: 'grid', way: 'editor', id: item.id });
  const { stats } = item, noticeable = foreignNoticeable(foreign), heavy = stats.categories > 2000;
  const facts = [[item.downloads > 0 && number(item.downloads), t('Скачиваний')], [number(stats.heroes), t('Героев')],
    [number(stats.symbols), t('Символов')], [number(stats.categories), t('Категорий')], [dayOf(item.updated), t('Опубликована')]].filter(([value]) => value);
  return <>
    <ShellTop><a className="catalog-back" href={CATALOG_PATH}><Icon name="back"/>{t('Все сетки')}</a>
      <span className="work-top"><HideAdultButton/><GridBackgroundSwitch/><ShareButton title={item.title}/></span></ShellTop>
    <div className={`work-stage${heavy || noticeable ? ' has-notes' : ''}`}><Ground/><SensitiveArt item={item}><GridPreview grid={item.grid} title={item.title} large/></SensitiveArt></div>
    <div className="work-page">
      <header className="work-head"><CreatorFace item={item} size={120}/>
        <div className="work-name"><h1>{item.title}</h1><div className="work-author"><CreatorName item={item} avatar={false}/><SubscribeButton item={item} compact onChange={onChange}/></div></div>
        <div className="work-actions" ref={actions}><InstallButton item={item} className="catalog-button primary" icon="download"/>
          <a className="catalog-button work-edit" href={editor} title={t('В редакторе сетка добавится к твоему файлу после подтверждения.')} onClick={edited}><Icon name="edit"/>{t('Открыть в редакторе')}</a>
          <ShareButton title={item.title}/><LikeButton item={item} onChange={onChange}/></div>
      </header>
      <SendToPC text={t('Сетка ставится в Dota с компьютера. Пришлём ссылку в Telegram — открой её на ПК.')}/>
      <section className="work-facts" aria-label={t('О сетке')}><dl>{facts.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {item.tags.length > 0 && <p className="work-tags">{item.tags.map((tag) => <span key={tag}>{t(tag)}</span>)}</p>}
        {stats.heroes > 0 && <ChangeHeroes onEdit={() => { edited(); openPage(editor); }} onInstall={() => actions.current.querySelector('.primary').click()}/>}
        <span className="work-own">{item.mine && <a className="catalog-link" href={`${CATALOG_PATH}?id=${item.id}&manage=1`}>{t('Управлять публикацией')}</a>}<AdminEditButton item={item} onSaved={onChange}/>
          {!item.mine && <button className="catalog-link" onClick={() => (auth.user ? onReport() : auth.requestLogin(t('Войди, чтобы пожаловаться.')))}><Icon name="flag" size={16}/>{t('Пожаловаться')}</button>}</span></section>
      {(heavy || noticeable) && <div className="work-notes">
        {heavy && <p><Icon name="alert" size={16}/>{t('Более 2 000 категорий. На некоторых компьютерах сетка может заметно снизить FPS или вызвать вылет Dota.')}</p>}
        {noticeable && <p><Icon name="alert" size={16}/><span>{t('Часть символов Dota рисует другим шрифтом.')} <button type="button" className="catalog-link" onClick={() => setWhy(true)}>{t('Что это значит')}</button></span></p>}
      </div>}
      <WorkAround item={item} kind="grids"/>
    </div>
    {why && <Modal title={t('Другой шрифт у части символов')} icon="alert" onClose={() => setWhy(false)}><div className="catalog-confirm">
      <p>{t('{count} символов из {total} нет в шрифте Dota ({sample}). Игра рисует их шрифтом Windows, поэтому в Dota они выглядят иначе, чем на превью, и на разных компьютерах по-разному.', { count: number(foreign.count), total: number(foreign.total), sample: foreignSample(foreign) })}</p>
      <div className="catalog-actions"><button className="catalog-button primary" onClick={() => setWhy(false)}>{t('Понятно')}</button></div></div></Modal>}
  </>;
}
export const number = (value) => (value || 0).toLocaleString(locale);
export function dayOf(time) {
  const date = new Date(time);
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
// Under a grid or a background (`kind`: 'grids' or 'backgrounds'): the author's other ones, the comments and similar ones.
export function WorkAround({ item, kind }) {
  const [near, setNear] = useState(null), grids = kind === 'grids', path = `/${grids ? 'works' : 'backgrounds'}/${item.id}/around`;
  useEffect(() => {
    const c = new AbortController(); setNear(null);
    catalogAPI(path, { signal: c.signal }).then(setNear, () => { if (!c.signal.aborted) setNear({ own: [], similar: [], total: 0 }); });
    return () => c.abort();
  }, [path]);
  const like = (id, value) => setNear((current) => ({ ...current, own: current.own.map((row) => (row.id === id ? { ...row, ...value } : row)) }));
  const own = near?.own || [], similar = near?.similar || [], row = own.length > (grids ? 1 : 0);
  return <>
    {(row || !near) && <section className="work-more"><div className="row-head"><h2>{item.creator ? t('Ещё от {name}', { name: item.creator.name }) : grids ? t('Ещё сетки') : t('Ещё фоны')}</h2>
      {near && item.creator && <a href={profilePath(item.creator.key)}>{grids ? t('Все {grids}', { grids: tn(near.total, ['сетка', 'сетки', 'сеток'], ['grid', 'grids']) }) : t('Все {backgrounds}', { backgrounds: tn(near.total, ['фон', 'фона', 'фонов'], ['background', 'backgrounds']) })}</a>}</div>
      <div className="small-row">{near ? own.map((one) => <SmallCard key={one.id} kind={kind} item={one} face={false} note="" onChange={(value) => like(one.id, value)}/>) : <SmallSkeletons/>}</div></section>}
    <div className={`work-talk${similar.length ? '' : ' is-alone'}`}>
      <div id="comments" className="catalog-comments"><ItemComments kind={grids ? 'work' : 'background'} id={item.id} total={item.comments || 0}/></div>
      {similar.length > 0 && <section className="work-similar"><h2>{t('Похожие')}</h2>{similar.map((one) => <a key={one.id} href={workLink(kind, one.id)}><span className={grids ? '' : 'is-picture'}><WorkArt item={one} kind={kind}/></span>
        <span><b>{one.title}</b><small>{one.creator?.name || one.author || t('Без подписи')}</small></span><span className="small-card-likes"><Icon name="heart" size={16}/>{number(one.likes)}</span></a>)}</section>}
    </div>
  </>;
}
// What the grid stands on goes on past its edges on a wide page: the same backdrop, blurred.
function Ground() {
  const [value, setValue] = useState(gridBackground), [url, setURL] = useState('');
  useEffect(() => onGridBackground(setValue), []);
  useEffect(() => { let active = true; if (value === 'gradient') { setURL(''); return undefined; } gridBackgroundImage(false).then((image) => { if (active) setURL(image?.src || ''); }, () => {}); return () => { active = false; }; }, [value]);
  return url ? <img className="work-ground" src={url} alt=""/> : null;
}
// The page's address: the phone's own share window, or copied.
export function ShareButton({ title }) {
  const [copied, setCopied] = useState(false), label = copied ? t('Скопировано') : t('Поделиться');
  const share = async () => {
    const url = location.href.split('#')[0];
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({ title, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* The address is in the browser's own bar. */ }
  };
  return <button type="button" className="catalog-button work-share" aria-label={label} title={label} onClick={share}><Icon name={copied ? 'check' : 'share'}/></button>;
}
