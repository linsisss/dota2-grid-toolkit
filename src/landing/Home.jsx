import { useEffect, useState } from 'react';
import { Icon } from '../Icon.jsx';
import { Spot, hasSpot, useSpot } from '../Spot.jsx';
import editorImage from '../../assets/design/editor-landing-reference.webp';
import linsissya from '../../assets/design/linsissya.webp';
import dissonance from '../../assets/design/dissonance.webp';
import { useLandingGrid } from './useLandingGrid.js';
import { StageScreen, WinterScene } from './Winter.jsx';
import { isNewYear } from '../../scripts/season.mjs';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH, GUIDES_PATH, STUDIO_PATH } from '../catalog/api.js';
import { AccountProvider } from '../catalog/Account.jsx';
import GridPreview from '../catalog/GridPreview.jsx';
import { creatorText } from '../catalog/Creator.jsx';
import { TileSkeletons } from '../catalog/WorkCard.jsx';
import SiteShell, { ShellMark, ShellTop } from '../shell/SiteShell.jsx';
import { lang, locale, t } from '../../scripts/i18n.mjs';
import { useLanguage } from '../useLanguage.js';

// The home page (the redesign of 2026-12-25, its calm version picked the same day: people found the first one
// crowded): one thing to look at — a random grid of the workshop on a big monitor, with whose it is — two
// buttons, and the week's works in one row. Everything else is in the menu at the left; phones have no such
// menu, so the games, the guides and «Оформление Dota» follow the row there.
const DOTADLE_PATH = './dotadle', MINIGAMES_PATH = './minigames';
const poster = (item) => `/api/catalog/backgrounds/${item.id}/poster.jpg?v=${item.updated}`;

// The popular backgrounds and grids: undefined while loading, none without the API.
function useList(path) {
  const [items, setItems] = useState(undefined);
  useEffect(() => { const c = new AbortController(); catalogAPI(path, { signal: c.signal }).then((data) => setItems(data.items.filter((row) => !row.tags?.includes('18+'))), () => { if (!c.signal.aborted) setItems([]); }); return () => c.abort(); }, []);
  return items;
}

function Tiles() {
  const tile = (href, art, title, text) => <a className="home-tile" href={href}><span className="home-tile-art" aria-hidden="true">{art}</span><span><b>{title}</b><small>{text}</small></span></a>;
  return <nav className="home-tiles" aria-label={t('Ещё на сайте')}>
    {tile(CUSTOMIZE_PATH, <Icon name="palette" size={24}/>, t('Оформление Dota'), t('Меню, HUD, курсор и шрифт'))}
    {tile(DOTADLE_PATH, <i>{'.:+\n=#@\n-*%'}</i>, 'Dotadle', t('Угадай героя дня'))}
    {tile(MINIGAMES_PATH, <img src="./assets/minigames/hub/race-480.webp" alt="" loading="lazy" decoding="async"/>, t('Мини-игры'), t('Девять игр Crownfall'))}
    {tile(GUIDES_PATH, <Icon name="guideBook" size={24}/>, t('Гайды'), t('Моды и советы'))}
  </nav>;
}

// The first screen. The grid is another on every visit and with the button; December 1 – January 14 its monitor
// stands in the snowy yard (the owner's «Снежная поляна», src/landing/Winter.jsx). With the banner
// shown (its place is sold as a part of the first screen) the words, the buttons and the banner are a column at the
// left and the monitor is at the right (the owner's pick of 2026-12-26); without it nothing changes.
// The canvas alone is shown, so the whole picture is 1.67 times as wide as the monitor.
const SCREEN_SIZES = '(max-width: 760px) 160vw, 84vw';
function Hero() {
  const { item, done, next, busy } = useLandingGrid(SCREEN_SIZES), winter = isNewYear(), place = useSpot(), spot = hasSpot(place, 'landing'), [swaps, setSwaps] = useState(0);
  const actions = <div className="home-hero-actions"><a className="catalog-button primary" href={STUDIO_PATH}>{t('Собрать сетку')}</a><a className="catalog-button" href={CUSTOMIZE_PATH}>{t('Поставить фон')}</a></div>;
  return <section className={`home-hero${winter ? ' is-winter' : ''}${spot ? ' has-spot' : ''}${place === undefined ? ' is-waiting' : ''}`}>
    {winter ? <WinterScene grid={item} done={done} fallback={editorImage}/> : <div className="home-screen"><StageScreen item={item} done={done} fallback={editorImage} sizes={SCREEN_SIZES}/></div>}
    <div className="home-hero-head"><h1>{t('Настрой Dota 2 под себя').replace('Dota 2', 'Dota\u00a02')}</h1><p>{t('Свой фон в главном меню и герои, расставленные по-твоему.')}</p>{spot && actions}</div>
    <Spot place="landing" className="is-landing"/>
    <div className="home-hero-foot">
      <div className="home-whose">{item && <><a key={item.id} href={`${CATALOG_PATH}?id=${item.id}`} title={t('случайная сетка из мастерской')}>
        <span className="home-whose-likes" aria-label={t('Лайков: {count}', { count: item.likes })}><Icon name="heart" size={16}/>{item.likes}</span>
        <span className="home-whose-name"><b>{item.title}</b>{item.author && <span>{t('автор {name}', { name: item.author })}</span>}</span></a>
        <button type="button" className={swaps ? 'is-swapping' : undefined} disabled={busy} onClick={() => { setSwaps(swaps + 1); next(); }} aria-label={t('Другая сетка')} title={t('Другая сетка')}><svg key={swaps} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3 4 7l4 4M4 7h16"/><path d="m16 21 4-4-4-4m4 4H4"/></svg></button></>}</div>
      {!spot && actions}</div>
  </section>;
}

// The week's works: backgrounds and grids by turns.
function Week() {
  const grids = useList('/works?sort=week&home'), backgrounds = useList('/backgrounds?sort=week&home'), ready = grids && backgrounds;
  const works = ready ? Array.from({ length: 4 }, (_, i) => [backgrounds[i] && { ...backgrounds[i], background: true }, grids[i]]).flat().filter(Boolean).slice(0, 4) : [];
  if (ready && !works.length) return null;
  return <section className="home-row"><div className="row-head"><h2>{t('Популярное на неделе')}</h2><a href={CATALOG_PATH}>{t('Мастерская')}</a></div>
    <div className="tile-row">{ready ? works.map((item) => <a key={item.id} className="work-tile home-work" href={item.background ? `${CUSTOMIZE_PATH}?background=${item.id}` : `${CATALOG_PATH}?id=${item.id}`}>
      <span className={`work-tile-art${item.background ? ' is-video' : ''}`}>{item.background ? <img src={poster(item)} alt="" loading="lazy" decoding="async"/> : <GridPreview id={item.id} revision={item.revision} title={item.title}/>}</span>
      <b>{item.title}</b><small><span>{creatorText(item) || (item.background ? t('Фон меню') : t('Сетка героев'))}</span>{item.likes > 0 && <span className="home-work-likes" title={t('Лайки')}><Icon name="heart" size={14}/>{item.likes.toLocaleString(locale)}</span>}</small></a>) : <TileSkeletons/>}</div></section>;
}

// The answer pages (server/seo-guides.mjs, server/seo-topics.mjs): the site's own links to them.
const HOWTO = () => (lang === 'en' ? [['dota-2-customization', 'Dota 2 customization'], ['dota-2-custom-menu-background', 'Menu background'], ['dota-2-hero-grid', 'Hero grid']]
  : [['kastomizaciya-dota-2', 'Кастомизация Dota 2'], ['fon-glavnogo-menyu-dota-2', 'Свой фон'], ['animirovannyj-fon-dota-2', 'Анимированный фон'], ['fon-kak-u-kurseda', 'Фон как у Курседа'], ['fon-kak-u-merideya', 'Фон как у Меридея'], ['konstruktor-menyu-dota-2', 'Конструктор меню'], ['hud-dota-2', 'HUD'], ['kursor-dota-2', 'Курсор'],
    ['shrift-dota-2', 'Шрифт'], ['portrety-geroev-dota-2', 'Портреты героев'], ['ekran-zagruzki-dota-2', 'Экран загрузки'], ['sozdat-setku-geroev', 'Своя сетка героев'], ['setka-geroev-po-rolyam', 'Сетка по ролям'], ['arty-dlya-setki-geroev', 'Арты для сетки'], ['kak-postavit-setku-geroev', 'Как поставить сетку']]);
function FooterLinks() {
  const [team, setTeam] = useState({});
  useEffect(() => { const c = new AbortController(); fetch('/api/catalog/team', { signal: c.signal, credentials: 'omit' }).then((r) => (r.ok ? r.json() : {})).then(setTeam, () => {}); return () => c.abort(); }, []);
  return <div className="home-links"><nav className="home-howto" aria-label={t('Инструкции')}><b>{t('Инструкции')}</b>{HOWTO().map(([slug, name]) => <a key={slug} href={`/${slug}`}>{name}</a>)}</nav>
    <p className="home-authors"><b>{t('Авторы')}</b><a href="tg://resolve?domain=linsissya"><img src={team.linsissya || linsissya} alt="" width="22" height="22"/>@linsissya</a>
      <a href="https://rin.ms/" target="_blank" rel="noreferrer"><img src={team.dissonance || dissonance} alt="" width="22" height="22"/>@dissonance</a></p></div>;
}

function HomePage() {
  useLanguage();
  useEffect(() => { document.title = t('GridStudio — кастомизация Dota 2: сетки героев, фоны, HUD и шрифты'); });
  return <SiteShell here="home" className="home-page" footerExtra={<FooterLinks/>}>
    <ShellTop><a className="home-brand" href="./" aria-label={t('GridStudio, главная')}><ShellMark/>GridStudio</a></ShellTop>
    <Hero/>
    <Week/>
    <Tiles/>
  </SiteShell>;
}
export default function Home() { return <AccountProvider><HomePage/></AccountProvider>; }
