import { useEffect, useRef, useState } from 'react';
import { t } from '../scripts/i18n.mjs';
import { track } from './site-stats.js';
import { Icon } from './Icon.jsx';
import './spot.css';

// The advertising places (asked for on 2026-10-04): a banner on the landing page, in the workshop's grids and
// backgrounds and in the guides — after the first row of cards, without a panel of its own, so that it is seen at
// once (2026-12-26) — and under it the offer to advertise here. The admin panel's «Реклама» (server/site-spot.mjs)
// keeps the banners with their pages and days; the pages read the ones that run from GET /api/catalog/spot, once per
// page. Several on one page take turns: the next one at every opening. The names say «spot», not «ad»:
// generic ad-blocker lists (EasyList `##.ad-slot`) hid the first version of this first-party banner even from the
// site's owner. The last answer is remembered, so the page does not jump when the banner arrives.
const KEPT = 'gridstudio.spot', TURNS = 'gridstudio.spot.turns';
const saved = (key) => { try { return JSON.parse(localStorage.getItem(key)) || undefined; } catch { return undefined; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* No storage: asked every time. */ } return value; };
const kept = () => { const value = saved(KEPT); return Array.isArray(value?.items) ? value : undefined; };
let pending = null;
function loadSpot() {
  pending ||= fetch('/api/catalog/spot', { credentials: 'omit' }).then((response) => (response.ok ? response.json() : null)).then((value) => value && save(KEPT, value)).catch(() => null);
  return pending;
}
// undefined until the answer, null without one (no API), else { items, contact }.
export function useSpot() {
  const [spot, setSpot] = useState(kept);
  useEffect(() => { let active = true; loadSpot().then((value) => { if (active) setSpot(value); }); return () => { active = false; }; }, []);
  return spot;
}
const itemsOf = (spot, place) => spot?.items?.filter((item) => item.places.includes(place)) || [];
export const hasSpot = (spot, place) => itemsOf(spot, place).length > 0;
// This opening's turn on a page; a browser new here begins anywhere, so the first in the list gets no more than the rest.
function takeTurn(place) {
  const turns = saved(TURNS) || {}, turn = Number.isInteger(turns[place]) ? turns[place] + 1 : Math.floor(Math.random() * 1000);
  save(TURNS, { ...turns, [place]: turn % 1_000_000 });
  return turn;
}

// `place`: landing, grids, backgrounds or guides. `className` places it: 'is-in-grid' takes a whole
// row of a card grid (the grid needs grid-auto-flow: dense, so the cards after it fill the first row).
export function Spot({ place, className = '' }) {
  const spot = useSpot(), [turn] = useState(() => takeTurn(place)), shown = useRef(null), items = itemsOf(spot, place);
  if (!items.length) return null;
  // The banner of the remembered answer stays when the fresh one still has it.
  const item = items.find(({ id }) => id === shown.current) || items[turn % items.length];
  shown.current = item.id;
  return <SpotView key={item.id} spot={item} contact={spot.contact} className={className} place={place}/>;
}

// `spot`: one banner. Counted (server/site-spot.mjs): spot.view once half of it is in view, spot.click on the banner and the offer.
function SpotView({ spot, contact, className, place }) {
  const box = useRef(null);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect(); track('spot.view', { place, item: spot.id });
    }, { threshold: 0.5 });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [place, spot.id]);
  const clicked = (target) => () => track('spot.click', { place, item: spot.id, target });
  const picture = <img src={spot.image} srcSet={`${spot.small} 960w, ${spot.image} ${spot.width}w`} sizes="(max-width: 760px) 100vw, 860px"
    alt={spot.alt} width={spot.width} height={spot.height} decoding="async"/>;
  return <aside ref={box} className={`gs-spot ${className}`.trim()} aria-labelledby="gsSpotMark" style={{ '--spot-ratio': spot.width / spot.height }}>
    <div className="gs-spot-frame">
      <img className="gs-spot-glow" src={spot.small} alt="" aria-hidden="true" loading="lazy" decoding="async"/>
      {spot.href ? <a className="gs-spot-picture" href={spot.href} target="_blank" rel="noopener sponsored" onClick={clicked('banner')}>{picture}</a> : <div className="gs-spot-picture">{picture}</div>}
    </div>
    {/* The mark under the banner, not on it: on a phone it covered the banner's own text. */}
    <p className="gs-spot-caption"><span id="gsSpotMark" className="gs-spot-mark">{t('Реклама')}</span>
      {contact && <a className="gs-spot-offer" href={contact} target="_blank" rel="noopener noreferrer" onClick={clicked('offer')}>{t('Здесь может быть ваша реклама')}</a>}</p>
  </aside>;
}

// The advertising line of the site's menu, under «Гайды» on every page with the menu (src/shell/SiteShell.jsx); on phones,
// which have no menu, an icon beside the account (`top`). The place N1 of the offer to advertisers: an icon and up to 20
// characters with the mark «Реклама». One turn for both, and the same line until the site is opened again.
const MENU_SEEN = 'gridstudio.spot.seen';
let menuTurn = null;
export function MenuSpot({ top = false }) {
  const spot = useSpot(), box = useRef(null), items = itemsOf(spot, 'menu').filter((one) => one.kind === 'menu'), item = items.length ? items[(menuTurn ??= takeTurn('menu')) % items.length] : null;
  useEffect(() => {
    if (!item || !box.current || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      // Already counted on a page for search in this tab (server/seo-shell.mjs).
      let seen = []; try { seen = JSON.parse(sessionStorage.getItem(MENU_SEEN)) || []; } catch { /* Counted. */ }
      if (!seen.includes(item.id)) track('spot.view', { place: 'menu', item: item.id });
    }, { threshold: 0.5 });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [item?.id]);
  if (!item) return null;
  const mark = t('Реклама'), link = { ref: box, href: item.href, target: '_blank', rel: 'noopener sponsored', 'aria-label': `${item.name}, ${mark}`, onClick: () => track('spot.click', { place: 'menu', item: item.id, target: 'banner' }) };
  if (top) return <a {...link} className="gs-spot-top"><Icon name={item.icon}/><span>{mark}</span></a>;
  return <a {...link} className="shell-item is-spot" data-name={`${item.name}, ${mark}`}><Icon name={item.icon}/>
    <span className="shell-label">{item.name}<i>{mark}</i></span><span className="shell-short" aria-hidden="true">{item.short}<i>{mark}</i></span><i className="is-spot-mark" aria-hidden="true">{mark}</i></a>;
}
