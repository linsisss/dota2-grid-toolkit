import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../Icon.jsx';
import { ADVERTISE_PATH, CATALOG_PATH, CUSTOMIZE_PATH, GUIDES_PATH, RULES_PATH, STUDIO_PATH } from '../catalog/api.js';
import { AccountButton, useAccount } from '../catalog/Account.jsx';
import SeasonSwitch from '../season/SeasonSwitch.jsx';
import LanguageSwitch from '../LanguageSwitch.jsx';
import { VersionButton } from '../ChangelogButton.jsx';
import { openCommunity } from '../Community.jsx';
import { COMMUNITY } from '../../scripts/community.mjs';
import { slideIndicator } from '../../scripts/slide-indicator.mjs';
import { locale, t } from '../../scripts/i18n.mjs';
import { keepShell } from './shell-snapshot.js';
import { MenuSpot } from '../Spot.jsx';
// The menu's styles come after the site's common ones: with equal weight the later rule wins, and without this line the
// bundler is free to put them first (2026-12-26: the menu's headings took the size of a page's h2).
import '../catalog/catalog.css';
import '../catalog/work.css';
import '../workspaces.css';
import '../window-kit.css';
import '../site-kit.css';
import './shell.css';

// The frame of every page of the site (the redesign of 2026-12-25): the menu at the left with the site's
// sections, the page's own row on top (search, buttons, the account), the footer, and on phones a bar of
// five tabs at the bottom. `here`: the section that is open; `rail`: the narrow menu with icons, for the
// pages of one thing (a work, a guide) and the editor-like ones. A page puts its own things into the
// frame from anywhere inside it: <ShellTop> into the top row, <ShellGroup> under the sections. `whole`: the page takes
// the window, without the menu, the top row and the footer (the constructor), only inside the site's one frame.
const DOTADLE_PATH = './dotadle', MINIGAMES_PATH = './minigames';
// The menu folded to icons or opened by the visitor, the same on every page of the site: 'folded', 'open' or
// '' (each page as it is made: full, and narrow with short names on the `rail` ones). scripts/shell-boot.mjs
// and server/seo-shell.mjs read it too.
const MENU_KEY = 'gridstudio.menu';
const keptMenu = () => { try { const kept = localStorage.getItem(MENU_KEY); return kept === 'folded' || kept === 'open' ? kept : ''; } catch { return ''; } };
const Slots = createContext({ top: null, side: null });
// Inside the site's one frame (ShellFrame): `tell` hands a page's own part of the frame to it, `live` is false while the
// page is still made out of sight.
const Framed = createContext(null);

// Published grids, backgrounds and guides (GET /counts), once a page.
let asked = null;
const counts = () => (asked ||= fetch('/api/catalog/counts', { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
export function useCounts() {
  const [value, setValue] = useState(null);
  useEffect(() => { let active = true; counts().then((data) => { if (active) setValue(data); }); return () => { active = false; }; }, []);
  return value;
}

export function ShellTop({ children }) { const { top } = useContext(Slots), framed = useContext(Framed); return top && framed?.live !== false ? createPortal(children, top) : null; }
export function ShellGroup({ title, className = '', children }) {
  const { side } = useContext(Slots), framed = useContext(Framed);
  return side && framed?.live !== false ? createPortal(<section className={`shell-group ${className}`.trim()}><h2>{title}</h2>{children}</section>, side) : null;
}
// A line of the menu: a link, or a button with `onClick`.
export function ShellItem({ icon, label, count, href, active = false, onClick, short = '', className = '' }) {
  const inner = <>{icon && <Icon name={icon}/>}<span className="shell-label">{label}</span>{short && <span className="shell-short" aria-hidden="true">{short}</span>}{count !== undefined && count !== null && <small>{typeof count === 'number' ? count.toLocaleString(locale) : count}</small>}</>;
  const props = { className: `shell-item ${className}`.trim(), 'aria-current': active ? 'page' : undefined, title: short ? label : undefined, 'aria-label': label, onClick };
  return href ? <a {...props} href={href}>{inner}</a> : <button type="button" {...props} aria-pressed={active}>{inner}</button>;
}

export function ShellMark() { return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="m5 4 23 24M5 18v10h10M18 4h10v10"/></svg>; }

// The name of an icon beside it, while the menu shows only icons: outside the menu, which cuts what sticks out.
function useNames(side) {
  const [name, setName] = useState(null);
  const show = ({ target }) => {
    const item = target.closest?.('.shell-item, .shell-brand'), label = item?.dataset.name || item?.querySelector('.shell-label')?.textContent;
    if (!label || side.current.clientWidth > 80) return setName(null);
    const box = item.getBoundingClientRect();
    setName({ label, top: box.top + box.height / 2, left: side.current.getBoundingClientRect().right + 8 });
  };
  const hide = () => setName(null);
  return [name && createPortal(<span key={name.label} className="shell-tip" aria-hidden="true" style={{ top: name.top, left: name.left }}>{name.label}</span>, document.body),
    { onPointerOver: (event) => { if (event.pointerType !== 'touch') show(event); }, onPointerLeave: hide, onFocus: (event) => { if (event.target.matches(':focus-visible')) show(event); }, onBlur: hide, onClick: hide, onScroll: hide }];
}

function Side({ here, rail, narrow, onFold, slot }) {
  const auth = useAccount(), total = useCounts(), nav = useRef(null), side = useRef(null), [tip, names] = useNames(side);
  // The lit background glides to the open item, as in the tabs.
  useEffect(() => slideIndicator(nav.current, '[aria-current="page"]'), []);
  useEffect(() => { const node = nav.current?.parentElement; return keepShell(node); }, []);
  const mine = auth.user ? `${CATALOG_PATH}?creator=${encodeURIComponent(auth.user.profile)}` : '';
  // Without an account «Моё» asks to sign in first; the page then opens.
  const own = (tab) => (mine ? { href: tab ? `${mine}&tab=${tab}` : mine } : { onClick: () => auth.requestLogin('', 'menu') });
  return <aside ref={side} className="shell-side" aria-label={t('Меню сайта')} {...names}>
    <a className="shell-brand catalog-brand" href="./" aria-label={t('GridStudio, главная')}><ShellMark/><span className="shell-label">GridStudio</span></a>
    <nav ref={nav} className="shell-nav" aria-label={t('Разделы')}>
      <ShellItem className="is-home" icon="home" label={t('Главная')} href="./" active={here === 'home'}/>
      <ShellItem icon="grid" label={t('Сетки')} short={rail ? t('Сетки') : ''} count={total?.grids} href={CATALOG_PATH} active={here === 'grids'}/>
      <ShellItem icon="image" label={t('Фоны')} short={rail ? t('Фоны') : ''} count={total?.backgrounds} href={`${CATALOG_PATH}?backgrounds`} active={here === 'backgrounds'}/>
      <ShellItem icon="guideBook" label={t('Гайды')} short={rail ? t('Гайды') : ''} count={total?.guides} href={GUIDES_PATH} active={here === 'guides'}/>
      <MenuSpot/>
      <div className="shell-slot" ref={slot}/>
      <h2>{t('Сделать своё')}</h2>
      <ShellItem icon="edit" label={t('Студия')} short={rail ? t('Студия') : ''} href={STUDIO_PATH} active={here === 'studio'}/>
      <ShellItem icon="palette" label={t('Оформление Dota')} short={rail ? t('Оформление') : ''} href={CUSTOMIZE_PATH} active={here === 'customize'}/>
      <h2>{t('Поиграть')}</h2>
      <ShellItem icon="gamepad" label={t('Мини-игры')} short={rail ? t('Мини-игры') : ''} href={MINIGAMES_PATH} active={here === 'minigames'}/>
      <ShellItem icon="target" label="Dotadle" short={rail ? 'Dotadle' : ''} href={DOTADLE_PATH} active={here === 'dotadle'}/>
      <h2>{t('Моё')}</h2>
      <ShellItem icon="user" label={t('Мой профиль')} short={rail ? t('Профиль') : ''} {...own('')} active={here === 'profile'}/>
      <ShellItem className="is-extra" icon="heart" label={t('Понравилось')} {...own('liked')} active={here === 'liked'}/>
      <ShellItem className="is-extra" icon="bell" label={t('Подписки')} {...own('follows')} active={here === 'follows'}/>
      {(auth.admin || auth.moderator) && <ShellItem icon="shield" label={auth.admin ? 'Админка' : 'Модерация'} short={rail ? (auth.admin ? 'Админка' : 'Модерация') : ''} href={`${CATALOG_PATH}?moderate`} active={here === 'admin'}/>}
    </nav>
    <div className="shell-foot"><button type="button" className="shell-item shell-fold" aria-expanded={!narrow} aria-label={narrow ? t('Развернуть меню') : t('Свернуть меню')} onClick={onFold}>
      <Icon name={narrow ? 'labelsShow' : 'labelsHide'}/><span className="shell-label">{narrow ? t('Развернуть меню') : t('Свернуть меню')}</span>{rail && <span className="shell-short">{t('Раскрыть')}</span>}</button></div>
    {tip}
  </aside>;
}

// The bar at the bottom of a phone. Its last tab opens a sheet with everything the menu of a computer has.
function Tabs({ here }) {
  const auth = useAccount(), sheet = useRef(null), [open, setOpen] = useState(false);
  const show = () => { setOpen(true); sheet.current.showModal(); }, hide = () => sheet.current.close();
  const mine = auth.user ? `${CATALOG_PATH}?creator=${encodeURIComponent(auth.user.profile)}` : '';
  const own = (tab) => (mine ? { href: tab ? `${mine}&tab=${tab}` : mine } : { onClick: () => auth.requestLogin('', 'menu') });
  const tab = (id, icon, label, href, active = here === id) => <a href={href} aria-current={active ? 'page' : undefined}><Icon name={icon} size={22}/><span>{label}</span></a>;
  const inBar = ['home', 'grids', 'backgrounds', 'guides', 'studio'].includes(here);
  return <>
    <nav className="shell-tabs" aria-label={t('Разделы')}>
      {tab('home', 'home', t('Главная'), './')}
      {tab('grids', 'grid', t('Мастерская'), CATALOG_PATH, here === 'grids' || here === 'backgrounds')}
      {tab('studio', 'edit', t('Студия'), STUDIO_PATH)}
      {tab('guides', 'guideBook', t('Гайды'), GUIDES_PATH)}
      <button type="button" aria-haspopup="dialog" aria-expanded={open} className={here && !inBar ? 'is-here' : undefined} onClick={show}><Icon name="menu" size={22}/><span>{t('Ещё')}</span></button>
    </nav>
    <dialog ref={sheet} className="shell-sheet" aria-label={t('Меню сайта')} onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === sheet.current || event.target.closest('a, button')) hide(); }}>
      <div>
        <ShellItem icon="palette" label={t('Оформление Dota')} href={CUSTOMIZE_PATH} active={here === 'customize'}/>
        <ShellItem icon="gamepad" label={t('Мини-игры')} href={MINIGAMES_PATH} active={here === 'minigames'}/>
        <ShellItem icon="target" label="Dotadle" href={DOTADLE_PATH} active={here === 'dotadle'}/>
        <hr/>
        <ShellItem icon="user" label={t('Мой профиль')} {...own('')} active={here === 'profile'}/>
        <ShellItem icon="heart" label={t('Понравилось')} {...own('liked')} active={here === 'liked'}/>
        <ShellItem icon="bell" label={t('Подписки')} {...own('follows')} active={here === 'follows'}/>
        {(auth.admin || auth.moderator) && <ShellItem icon="shield" label={auth.admin ? 'Админка' : 'Модерация'} href={`${CATALOG_PATH}?moderate`} active={here === 'admin'}/>}
      </div>
    </dialog>
  </>;
}

const SUPPORT_PATH = './?support', loadSupport = () => import('../SupportDialog.jsx');
export function SiteFooter({ children }) {
  const [Support, setSupport] = useState(null);
  // «Поддержать» always opens the window. When its code cannot be loaded (the site was updated since this page was opened) the
  // home page opens it: ?support, the address the pages for search use too (server/seo-shell.mjs).
  const support = () => loadSupport().then((module) => setSupport(() => module.default), () => location.assign(SUPPORT_PATH));
  useEffect(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has('support')) return;
    url.searchParams.delete('support'); history.replaceState(history.state, '', url); support();
  }, []);
  return <footer className="shell-footer">
    {children}
    <div className="shell-footer-row">
      <a href={COMMUNITY.chat} target="_blank" rel="noreferrer" aria-haspopup="dialog" onClick={(event) => { event.preventDefault(); openCommunity(); }}><Icon name="chat" size={16}/>{t('Чат и новости')}</a>
      <a href={SUPPORT_PATH} rel="nofollow" aria-haspopup="dialog" onPointerEnter={() => loadSupport().catch(() => {})} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); support(); }}><Icon name="heart" size={16}/>{t('Поддержать')}</a>
      <a href={ADVERTISE_PATH}><Icon name="news" size={16}/>{t('Реклама')}</a>
      <a href={RULES_PATH}><Icon name="shield" size={16}/>{t('Правила')}</a>
      <span className="shell-footer-end"><a href="https://github.com/linsisss/dota2-grid-toolkit" target="_blank" rel="noreferrer">GitHub</a><VersionButton/><LanguageSwitch/></span>
    </div>
    {Support && <Support onClose={() => setSupport(null)}/>}
  </footer>;
}

// The frame's own state: the menu folded or not, and the places a page fills from inside.
function useFrame(rail) {
  const [top, setTop] = useState(null), [side, setSide] = useState(null), [menu, setMenu] = useState(keptMenu);
  const short = rail && !menu, narrow = short || menu === 'folded';
  const fold = () => { const next = narrow ? 'open' : 'folded'; setMenu(next); try { localStorage.setItem(MENU_KEY, next); } catch { /* Only this page then. */ } };
  return { slots: useMemo(() => ({ top, side }), [top, side]), setTop, setSide, short, narrow, fold, look: short ? ' is-rail' : menu === 'folded' ? ' is-folded' : '' };
}
const Top = ({ slot }) => <div className="shell-top"><div className="shell-top-slot" ref={slot}/><div className="shell-account"><MenuSpot top/><SeasonSwitch/><AccountButton/></div></div>;

const PLAIN = { here: '', rail: false, whole: false, className: '', footer: true, footerExtra: null, after: null, inert: false };
const same = (a, b) => Object.keys(PLAIN).every((key) => a[key] === b[key]);
// The site's one frame around its pages (src/site/Site.jsx): `pages`, the one of the key `shown` in sight and, for a
// moment, the next one under it. Each page says through its <SiteShell> what the frame shows for it.
export function ShellFrame({ pages, shown, onNode }) {
  const [parts, setParts] = useState({}), tellers = useRef(new Map());
  const frame = { ...PLAIN, ...parts[shown] }, own = useFrame(frame.rail), next = pages.find((page) => page.key !== shown), first = useRef(shown);
  const teller = (key) => {
    if (!tellers.current.has(key)) tellers.current.set(key, (value) => setParts((all) => (value ? (all[key] && same(all[key], value) ? all : { ...all, [key]: value }) : Object.fromEntries(Object.entries(all).filter(([name]) => name !== key)))));
    return tellers.current.get(key);
  };
  // The menu lights the page asked for at once, before it is in sight.
  const here = (next && parts[next.key]?.here) || frame.here;
  return <Slots.Provider value={own.slots}>
    <div className={`catalog-page shell${own.look}${frame.whole ? ' is-whole' : ''}${shown === first.current ? '' : ' is-moved'} ${frame.className}`.trim()}>
      <Side here={here} rail={own.short} narrow={own.narrow} onFold={own.fold} slot={own.setSide}/>
      <div className="shell-body" inert={frame.inert}>
        <Top slot={own.setTop}/>
        <div className="shell-pages">{pages.map(({ key, element }) => <FramedPage key={key} live={key === shown} tell={teller(key)} onNode={(node) => onNode(key, node)}>{element}</FramedPage>)}</div>
        {frame.footer && <SiteFooter>{frame.footerExtra}</SiteFooter>}
      </div>
      <Tabs here={here}/>
      {frame.after}
    </div>
  </Slots.Provider>;
}
function FramedPage({ live, tell, onNode, children }) {
  const value = useMemo(() => ({ live, tell }), [live, tell]);
  useEffect(() => () => tell(null), [tell]);
  return <Framed.Provider value={value}><main ref={onNode} className="catalog-main shell-main" {...(live ? {} : { 'data-next': '', inert: true, 'aria-hidden': true })}>{children}</main></Framed.Provider>;
}

export default function SiteShell(props) { return useContext(Framed) ? <PagePart {...props}/> : <OwnShell {...props}/>; }
// A page inside the frame: its content alone, the rest told to the frame.
function PagePart({ children, ...part }) {
  const { tell } = useContext(Framed);
  useLayoutEffect(() => { tell({ ...PLAIN, ...part }); });
  return children;
}
// A page that is a document of its own (the Studio's list in the editor, «Оформление Dota» on a phone).
function OwnShell({ here = '', rail = false, className = '', footer = true, footerExtra = null, after = null, inert = false, children }) {
  const own = useFrame(rail);
  return <Slots.Provider value={own.slots}>
    <div className={`catalog-page shell${own.look} ${className}`.trim()}>
      <Side here={here} rail={own.short} narrow={own.narrow} onFold={own.fold} slot={own.setSide}/>
      <div className="shell-body" inert={inert}>
        <Top slot={own.setTop}/>
        <main className="catalog-main shell-main">{children}</main>
        {footer && <SiteFooter>{footerExtra}</SiteFooter>}
      </div>
      <Tabs here={here}/>
      {after}
    </div>
  </Slots.Provider>;
}
