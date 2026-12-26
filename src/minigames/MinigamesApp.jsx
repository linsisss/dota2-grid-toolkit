// «Мини-игры» (/minigames): the hub of the nine Crownfall games — the chosen game in a big panel (its loop, how
// it is played, this browser's record), the kinds, a card per game with a loop on hover, and the credits.
// ?game=<id> opens a playable game over the page (a lazy chunk), Esc or × brings the hub back. The redesign of
// 2026-12-25; the owner, 2026-10-17: no «Как в Dota» here, a random game first on every load. What the hub says
// about the games: hub.mjs; the art: scripts/make-minigames-hub.mjs. The games and the shared core: docs/minigames.md.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../Icon.jsx';
import { AccountProvider } from '../catalog/Account.jsx';
import SiteShell, { ShellTop } from '../shell/SiteShell.jsx';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { countVisit, track } from '../site-stats.js';
import { locale, t } from '../../scripts/i18n.mjs';
import { GAMES } from './games/index.js';
import { HUB, KINDS, LAST_KEY, bestUnit, hubArt, inKind } from './hub.mjs';
import { bestScore } from './core/assets.js';
import { useRanks } from './core/leaderboard.jsx';

const lazyGames = new Map(GAMES.filter((game) => game.load).map((game) => [game.id, lazy(game.load)]));
const playable = (id) => lazyGames.has(id);
const gameFromURL = () => { const id = new URLSearchParams(location.search).get('game'); return playable(id) ? id : null; };
const hubGame = (id) => HUB.find((game) => game.id === id);
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* «Продолжить» just won't show. */ } };
// Loops only where they cost nothing to the reader: a pointer that hovers, motion allowed, no data saver.
const canLoop = () => matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;

// What a game is played with, in a line: the keyboard, the mouse, a gamepad (a finger is on the phone's line).
const CONTROLS = { keyboard: 'Клавиатура', mouse: 'Мышь', gamepad: 'Геймпад' };
const controlsOf = (game) => game.controls.filter((name) => CONTROLS[name]).map((name, i) => (i ? t(CONTROLS[name]).toLocaleLowerCase(locale) : t(CONTROLS[name]))).join(', ');
const phoneOf = (game) => (game.phone === 'any' ? t('На телефоне в любом положении') : t('На телефоне лучше горизонтально'));
const formatBest = (id, value) => (bestUnit(id) === 'stars' ? t('{count} ★', { count: value }) : value.toLocaleString(locale));

// Records of this browser (core/assets.js), read again when a game closes.
function useBests(version) {
  return useMemo(() => Object.fromEntries(HUB.map((game) => [game.id, bestScore(game.id)])), [version]); // eslint-disable-line react-hooks/exhaustive-deps
}

// The viewer's place in a game's tables of records (core/leaderboard.jsx): the best of its boards.
const placeOf = (ranks, id) => Object.values(ranks[id] || {}).map((place) => place.rank).filter(Boolean).sort((a, b) => a - b)[0] || 0;

// --- the chosen game -----------------------------------------------------------------------------------------

// A muted loop that starts once the page has settled and plays only while it is on screen.
function LoopVideo({ src, poster }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!src || !canLoop()) return undefined;
    let observer = null;
    const start = () => {
      observer = new IntersectionObserver(([entry]) => {
        const video = ref.current; if (!video) return;
        if (!entry.isIntersecting) { video.pause?.(); return; }
        if (!video.src) video.src = src; // set here, not by React: it must be there before play()
        video.play?.().catch(() => {});
      }, { threshold: 0.25 });
      if (ref.current) observer.observe(ref.current);
    };
    const idle = window.requestIdleCallback ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 1200);
    return () => { (window.cancelIdleCallback || clearTimeout)(idle); observer?.disconnect(); };
  }, [src]);
  return <video ref={ref} poster={poster} muted loop playsInline preload="none" aria-hidden="true" onPlaying={(event) => event.currentTarget.classList.add('is-playing')}/>;
}

// The picture of the chosen game; the one before stays under it until the new one has faded in.
function Shot({ game }) {
  const [layers, setLayers] = useState([game]);
  useEffect(() => {
    setLayers((now) => (now.at(-1) === game ? now : [...now.filter((item) => item !== game).slice(-1), game]));
    const timer = setTimeout(() => setLayers([game]), 700);
    return () => clearTimeout(timer);
  }, [game]);
  return <div className="mg-feature-shot">{layers.map((item) => {
    const art = hubArt(item.id);
    return <div key={item.id}><img src={art.poster} alt={item === game ? t('Кадр из игры «{name}»', { name: t(item.name) }) : ''} decoding="async" fetchPriority="high"/>{art.loop && <LoopVideo src={art.loop} poster={art.poster}/>}</div>;
  })}</div>;
}

function Feature({ game, best, rank, refTo, onOpen, onRandom }) {
  return <section className="mg-feature" ref={refTo} aria-label={t('Выбранная игра')}>
    <div className="mg-feature-text">
      <div key={game.id}>
        <p className="mg-feature-kind">{t(game.genre)}, {t(game.length)}</p>
        <h2>{t(game.name)}</h2>
        <p className="mg-feature-pitch">{t(game.pitch)}</p>
        <ul>
          <li className="is-controls"><Icon name={game.controls.includes('keyboard') ? 'keyboard' : 'mouse'}/>{controlsOf(game)}</li>
          <li><Icon name="phone"/>{phoneOf(game)}</li>
          <li className="is-best"><Icon name="trophy"/>{best > 0 ? t('Рекорд: {score}', { score: formatBest(game.id, best) }) : t('Рекорда пока нет')}{rank > 0 && <b title={t('Место в таблице рекордов')}>{t('#{rank} в таблице', { rank })}</b>}</li>
        </ul>
      </div>
      <div className="mg-feature-actions">
        <button type="button" className="catalog-button primary" onClick={() => onOpen(game.id)}><Icon name="play"/>{t('Играть')}</button>
        <button type="button" className="catalog-button mg-random" onClick={onRandom} title={t('Случайная игра')}><Icon name="shuffle"/><span>{t('Случайная')}</span></button>
      </div>
    </div>
    <Shot game={game}/>
  </section>;
}

// --- the games -----------------------------------------------------------------------------------------------

function GameCard({ game, best, rank, index, chosen, onPick, onOpen }) {
  const art = hubArt(game.id), video = useRef(null);
  const enter = (event) => {
    if (event.pointerType !== 'mouse' || !art.loop || !canLoop()) return;
    const node = video.current; if (!node) return;
    if (!node.src) node.src = art.loop;
    node.currentTime = 0; node.play?.().catch(() => {});
  };
  const leave = () => video.current?.pause?.();
  return <article className={`mg-card${chosen ? ' is-chosen' : ''}`} style={{ '--i': index }} onPointerEnter={enter} onPointerLeave={leave}>
    <button type="button" className="mg-card-pick" aria-pressed={chosen} onClick={() => onPick(game)}>
      <span className="mg-card-art">
        <img src={art.poster} srcSet={`${art.small} 480w, ${art.poster} 960w`} sizes="(max-width: 760px) 116px, (max-width: 1280px) 46vw, 31vw" alt="" loading="lazy" decoding="async"/>
        {art.loop && <video ref={video} muted loop playsInline preload="none" aria-hidden="true" onPlaying={(event) => event.currentTarget.classList.add('is-playing')} onPause={(event) => event.currentTarget.classList.remove('is-playing')}/>}
        {(best > 0 || rank > 0) && <span className="mg-card-badges">
          {rank > 0 && <span title={t('Место в таблице рекордов')}>{t('#{rank} в таблице', { rank })}</span>}
          {best > 0 && <span title={t('Рекорд в этом браузере')}><Icon name="trophy" size={14}/>{formatBest(game.id, best)}</span>}</span>}
      </span>
      <span className="mg-card-line"><b>{t(game.name)}</b><span>{t(game.genre)}</span></span>
    </button>
    <button type="button" className="mg-card-play" aria-label={t('Играть: {name}', { name: t(game.name) })} onClick={() => onOpen(game.id)}><Icon name="play"/><span>{t('Играть')}</span></button>
  </article>;
}

// --- the page ------------------------------------------------------------------------------------------------

function Shell() {
  const [game, setGame] = useState(gameFromURL), [version, setVersion] = useState(0);
  // The panel starts with the game played last, or with a random one (the owner, 2026-10-17).
  const [chosen, setChosen] = useState(() => hubGame(recall(LAST_KEY)) || HUB[Math.floor(Math.random() * HUB.length)]);
  const [kind, setKind] = useState('all'), panel = useRef(null);
  const bests = useBests(version), ranks = useRanks(version);
  useEffect(() => {
    const onPop = () => setGame(gameFromURL());
    window.addEventListener('popstate', onPop);
    const onStorage = (event) => { if (!event.key || event.key.startsWith('gridstudio.minigames')) setVersion((v) => v + 1); };
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('storage', onStorage); };
  }, []);
  // A closed game may have left a new record.
  useEffect(() => { if (!game) setVersion((v) => v + 1); }, [game]);
  // A game opened or closed without a reload is a page view of its own (main.jsx counts the first).
  const shown = useRef(game);
  useEffect(() => { if (shown.current === game) return; shown.current = game; countVisit(game ? `minigames:${game}` : 'minigames'); }, [game]);
  useEffect(() => { document.body.classList.toggle('mg-locked', !!game); return () => document.body.classList.remove('mg-locked'); }, [game]);
  const open = useCallback((id) => {
    if (!playable(id)) return;
    const url = new URL(location.href); url.searchParams.set('game', id);
    history.pushState({ ...history.state, minigame: id }, '', url);
    setGame(id); track('minigames.open', { game: id });
    remember(LAST_KEY, id); setChosen(hubGame(id));
  }, []);
  const close = () => {
    if (history.state?.minigame) history.back();
    else { const url = new URL(location.href); url.searchParams.delete('game'); history.replaceState({ ...history.state, minigame: undefined }, '', url); setGame(null); }
  };
  // A card chosen far below: the panel comes back into view.
  const pick = (item) => {
    setChosen(item);
    if (panel.current?.getBoundingClientRect().top < 0) panel.current.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  const random = () => { const pool = HUB.filter((item) => item !== chosen); setChosen(pool[Math.floor(Math.random() * pool.length)]); };
  const Game = game ? lazyGames.get(game) : null;
  const title = game ? `${t(hubGame(game)?.name || game)} — ${t('Мини-игры')} — GridStudio` : `${t('Мини-игры')} — GridStudio`;
  useEffect(() => { document.title = title; }, [title]);
  return <SiteShell here="minigames" className="mg-page mg-hub" inert={!!game}
    after={Game && <div className="mg-layer"><Suspense fallback={<div className="mg-loading" role="status">{t('Загружаем…')}</div>}><Game onExit={close}/></Suspense></div>}>
    <ShellTop><div className="mg-title"><h1>{t('Мини-игры')}</h1><p>{t('Девять игр из события Crownfall, прямо в браузере')}</p></div></ShellTop>
    <Feature game={chosen} best={bests[chosen.id]} rank={placeOf(ranks, chosen.id)} refTo={panel} onOpen={open} onRandom={random}/>
    <div className="catalog-tabs mg-kinds" role="group" aria-label={t('Разделы')}>
      {KINDS.map(([id, label]) => <button type="button" key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>{t(label)}<small>{HUB.filter((item) => inKind(item, id)).length}</small></button>)}
    </div>
    <section className="mg-grid" key={kind} aria-label={t('Все игры')}>{HUB.filter((item) => inKind(item, kind)).map((item, index) =>
      <GameCard key={item.id} game={item} best={bests[item.id]} rank={placeOf(ranks, item.id)} index={index} chosen={item === chosen} onPick={pick} onOpen={open}/>)}</section>
    <p className="mg-credits">{t('Фанатская версия игр Valve. С Valve не связана.')} {t('Рекорды хранятся в этом браузере, а с входом на сайт попадают в общую таблицу рекордов.')}</p>
  </SiteShell>;
}

export default function MinigamesApp() { useAppMotion(); useLanguage(); return <AccountProvider><Shell/></AccountProvider>; }
