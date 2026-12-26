import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, Modal, Notice } from '../catalog/Common.jsx';
import { AccountProvider, useAccount } from '../catalog/Account.jsx';
import { catalogAPI } from '../catalog/api.js';
import SiteShell, { ShellTop } from '../shell/SiteShell.jsx';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { track } from '../site-stats.js';
import { t, tn } from '../../scripts/i18n.mjs';
import { SHARE_CODE, shareRow } from '../../scripts/dotadle-share.mjs';
import { BADGES } from '../../scripts/profile-badges.mjs';
import { BadgeWord } from '../catalog/BadgeWord.jsx';
import { known } from './known.mjs';
import { heroIndex, nearestHeroes, searchHeroes } from '../../scripts/hero-search.mjs';

// Dotadle (1.8.18): today's hero in symbols from its portrait, sharper after every miss, with hints
// like Wordle's. The server keeps each account's game (server/dotadle.mjs); since 2026-10-19 a guest plays
// too — today's guesses kept in this browser (GUEST_GAME) and carried to the account after signing in —
// with a note on what signing in gives. The guide and the training game (a known hero, every hint
// explained in words) are open to everyone.
// The picture and the tries on the left, the search, the result and the hints on the right (the redesign of 2026-12-25).
const GUIDE_SEEN = 'gridstudio.dotadle.guide';
const GUEST_GAME = 'gridstudio.dotadle.guest';
const readGuest = () => { try { const value = JSON.parse(localStorage.getItem(GUEST_GAME) || 'null'); return value && Number.isInteger(value.number) && Array.isArray(value.guesses) ? value : null; } catch { return null; } };
const writeGuest = (value) => { try { if (value) localStorage.setItem(GUEST_GAME, JSON.stringify(value)); else localStorage.removeItem(GUEST_GAME); } catch { /* This tab keeps it. */ } };
const ATTRS = { str: 'strength', agi: 'agility', int: 'intelligence', all: 'universal' };
const ATTR_NAMES = () => ({ str: t('Сила'), agi: t('Ловкость'), int: t('Интеллект'), all: t('Универсал') });
const ROLE_NAMES = () => ({ Carry: t('Керри'), Support: t('Саппорт'), Nuker: t('Нюкер'), Disabler: t('Дизейблер'), Durable: t('Танк'), Escape: t('Побег'), Pusher: t('Пушер'), Initiator: t('Инициатор') });
const SHARE_URL = 'https://gridstudio.me/dotadle';
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
const seen = () => { try { return !!localStorage.getItem(GUIDE_SEEN); } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(GUIDE_SEEN, '1'); } catch { /* Shown again next time. */ } };

// One guess's squares, in the table's order: attribute, attack, roles, speed, range.
const EMOJI = { 2: '🟩', 1: '🟨', 0: '🟥' };
const squares = (guess) => [...shareRow(guess)].map((mark) => EMOJI[mark]).join('');
// The same squares drawn on the page (a friend's result, one's own): rows of marks, 2 green, 1 yellow, 0 red.
const TONES = { 2: 'is-same', 1: 'is-near', 0: 'is-other' };
const Squares = ({ rows }) => <span className="dle-squares" aria-hidden="true">{rows.map((row, y) => <span key={y}>{[...row].map((mark, x) => <i key={x} className={TONES[mark]}/>)}</span>)}</span>;
// The result's link: a short code (server/dotadle.mjs shareFor); messengers show a picture of the score.
const resultUrl = (share) => share ? `${SHARE_URL}?r=${share}` : SHARE_URL;
// What is copied: the game and the score, the squares, the link (asked for short on 2026-10-06).
const shareText = (game) => [
  `Dotadle #${game.number} — ${game.solved ? `${game.guesses.length}/${game.tries} 🎯` : `X/${game.tries} 💀`}`,
  ...game.guesses.map(squares),
  t('Играть: {url}', { url: resultUrl(game.share) }),
].join('\n');
// A friend's result from the link this page was opened with (?r=).
function Friend({ number }) {
  const [FRIEND_CODE] = useState(() => new URLSearchParams(location.search).get('r'));
  const [friend, setFriend] = useState(null);
  useEffect(() => { if (SHARE_CODE.test(FRIEND_CODE || '')) catalogAPI(`/dotadle/share/${FRIEND_CODE}`).then(setFriend).catch(() => {}); }, []);
  if (!friend) return null;
  const score = friend.solved ? `${friend.tries}/6` : 'X/6';
  return <p className="dle-friend"><Squares rows={friend.rows}/>
    {friend.number === number ? (friend.solved ? t('Друг угадал этого героя за {score}. Сможешь быстрее?', { score }) : t('Друг не угадал этого героя. Попробуй ты!'))
      : t('Друг сыграл Dotadle #{number} на {score}. Сегодня новый герой — попробуй!', { number: friend.number, score })}</p>;
}

// The hints of a guess in words, for the training game.
function explain({ hero, hints, correct }) {
  if (correct) return [t('Это он! Все подсказки зелёные — герой угадан.')];
  const attrs = ATTR_NAMES(), melee = hero.attack === 'Melee';
  const number = (hint, value, what) => hint === 'same' ? t('{what} такая же — {value}.', { what, value }) : hint === 'higher' ? t('{what} у загаданного больше {value} (стрелка ↑).', { what, value }) : t('{what} у загаданного меньше {value} (стрелка ↓).', { what, value });
  return [
    hints.attr === 'same' ? t('Атрибут зелёный: загаданный тоже {attr}.', { attr: attrs[hero.attr] }) : t('Атрибут красный: загаданный не {attr}.', { attr: attrs[hero.attr] }),
    hints.attack === 'same' ? (melee ? t('Атака зелёная: загаданный тоже бьёт вблизи.') : t('Атака зелёная: загаданный тоже стреляет издалека.')) : (melee ? t('Атака красная: значит, загаданный бьёт издалека.') : t('Атака красная: значит, загаданный бьёт вблизи.')),
    hints.roles.same ? t('Роли зелёные: набор ролей тот же.') : hints.roles.common ? t('Роли жёлтые: у загаданного тоже есть {roles}, но набор не тот же.', { roles: (hints.roles.shared || []).map((role) => `«${ROLE_NAMES()[role] || role}»`).join(', ') }) : t('Роли красные: ни одной общей роли.'),
    number(hints.speed, hero.speed, t('Скорость')),
    number(hints.range, hero.range, t('Дальность атаки')),
  ];
}

const reported = new Set();
function reportMiss(text, hero = 0) {
  const key = `${text.toLowerCase()}\0${hero}`;
  if (reported.has(key)) return;
  reported.add(key);
  catalogAPI('/dotadle/miss', { method: 'POST', body: { text, hero } }).catch(() => {});
}
function HeroSearch({ heroes, used, disabled, onPick }) {
  const [text, setText] = useState(''), [at, setAt] = useState(0), [open, setOpen] = useState(false);
  const input = useRef(null);
  // English names typed in Russian, nicknames, typos (scripts/hero-search.mjs); the heroes already named are left out.
  const index = useMemo(() => heroIndex(heroes), [heroes]);
  const found = useMemo(() => searchHeroes(index, text, 7 + used.size), [index, text, used.size]);
  // Nothing found: the nearest heroes anyway, under «Может, ты имел в виду» (never a dead end).
  const near = useMemo(() => found.length ? [] : nearestHeroes(index, text).filter((hero) => !used.has(hero.id)), [found, index, text, used]);
  const matches = (found.length ? found.filter((hero) => !used.has(hero.id)) : near).slice(0, 7), guessing = !found.length && near.length > 0;
  // A search that found nothing goes to the admins' list (server/dotadle.mjs miss) once the typing stops,
  // and again with the hero picked from «Может, ты имел в виду» — so nicknames come from real searches.
  useEffect(() => {
    const words = text.trim();
    if (found.length || words.length < 2) return;
    const timer = setTimeout(() => reportMiss(words), 2000);
    return () => clearTimeout(timer);
  }, [text, found.length]);
  const pick = (hero) => { if (!hero) return; if (guessing) reportMiss(text.trim(), hero.id); onPick(hero); setText(''); setOpen(false); setAt(0); setTimeout(() => input.current?.focus()); };
  return <div className="dle-search">
    <Icon name="search" size={18}/>
    <input ref={input} value={text} disabled={disabled} placeholder={t('Имя героя: пудж, Invoker, сф')} aria-label={t('Герой')} autoComplete="off"
      role="combobox" aria-expanded={open && matches.length > 0} aria-controls="dle-options"
      onChange={(event) => { setText(event.target.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setAt((value) => (value + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % Math.max(1, matches.length)); }
        if (event.key === 'Enter') { event.preventDefault(); pick(matches[at]); }
        if (event.key === 'Escape') setOpen(false);
      }}/>
    {open && text.trim() && !matches.length && <p className="dle-search-none">{found.length ? t('Этого героя ты уже называл.') : t('Такого героя не нашли — попробуй английское имя или как его зовут в пабах.')}</p>}
    {open && matches.length > 0 && <ul id="dle-options" role="listbox">{guessing && <li className="dle-search-maybe" role="presentation">{t('Может, ты имел в виду:')}</li>}{matches.map((hero, i) => <li key={hero.id} role="option" aria-selected={i === at}
      onPointerDown={(event) => { event.preventDefault(); pick(hero); }} onPointerEnter={() => setAt(i)}><img src={`./assets/heroes/${hero.id}.webp`} alt="" width="40" height="22"/>{hero.name}</li>)}</ul>}
  </div>;
}

const tone = (ok, partial = false) => ok ? 'is-same' : partial ? 'is-near' : 'is-other';
const Line = ({ size, width = 2, children }) => <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
const Arrow = ({ hint }) => (hint === 'same' ? null : <Line size={15} width={3}><path d={hint === 'higher' ? 'M12 20V4M5 11l7-7 7 7' : 'M12 4v16M5 13l7 7 7-7'}/></Line>);
// A sword or a bow: near and far.
const AttackIcon = ({ melee, size = 25 }) => <Line size={size} width={1.9}>{melee ? <path d="M14.500 17.500 3 6V3h3l11.500 11.500M13 19l6-6M16 16l4 4M19 21l2-2"/> : <path d="M5 3c9 0 16 7 16 16M5 3l16 16M3 21 20 4M15.500 4H20v4.500"/>}</Line>;
const attackName = (melee) => (melee ? t('Ближний') : t('Дальний'));
const Attribute = ({ id, size }) => <img src={`./assets/attributes/${ATTRS[id]}.png`} alt="" width={size} height={size}/>;
const Portrait = ({ id }) => <img src={`./assets/portraits/md/${id}.webp`} alt="" width="52" height="52" loading="lazy"/>;

const span = ({ is, from, to }) => (is !== undefined ? is : from && to ? (from === to ? from : `${from}–${to}`) : from ? t('больше {value}', { value: from - 1 }) : t('меньше {value}', { value: to + 1 }));
const sure = ({ is, from, to }) => is !== undefined || (!!from && from === to);
// «Что уже известно» (the owner's choice of 2026-12-26 out of three): the guesses put together above them.
function Known({ guesses }) {
  // Before the first guess: what there is to find out.
  if (!guesses.length) return <section className="dle-known is-empty"><h2>{t('Что предстоит узнать')}</h2><dl>
    {[t('Атрибут'), t('Атака'), t('Скорость'), t('Дальность')].map((name) => <div key={name}><dt>{name}</dt><dd aria-hidden="true">?</dd></div>)}
    <div className="dle-known-roles"><dt>{t('Роли')}</dt><dd>{Object.entries(ROLE_NAMES()).map(([id, name]) => <span key={id}>{name}</span>)}</dd></div>
  </dl></section>;
  const { attr, notAttr, melee, speed, range, roles } = known(guesses), attrs = ATTR_NAMES(), names = ROLE_NAMES();
  const cell = (ok, name, value) => <div className={ok ? 'is-same' : ''}><dt>{name}</dt><dd key={String(ok)}>{value}</dd></div>;
  return <section className="dle-known" aria-live="polite"><h2>{t('Что уже известно')}</h2><dl>
    {cell(!!attr, t('Атрибут'), attr ? <><Attribute id={attr} size={28}/>{attrs[attr]}</> : <span className="dle-not">{notAttr.map((id) => <span key={id} role="img" aria-label={t('Не {attr}', { attr: attrs[id] })} title={t('Не {attr}', { attr: attrs[id] })}><Attribute id={id} size={28}/></span>)}</span>)}
    {cell(true, t('Атака'), <><AttackIcon melee={melee} size={24}/>{attackName(melee)}</>)}
    {cell(sure(speed), t('Скорость'), span(speed))}{cell(sure(range), t('Дальность'), span(range))}
    <div className={`dle-known-roles ${roles.all ? 'is-same' : roles.yes.length ? 'is-near' : ''}`}><dt>{t('Роли')}</dt><dd>{roles.yes.map((role) => <span key={role}><Line size={13} width={3}><path d="m5 12.500 4.500 4.500L19 7.500"/></Line>{names[role] || role}</span>)}
      {roles.no.map((role) => <s key={role}>{names[role] || role}</s>)}</dd></div>
  </dl></section>;
}

// The guesses: each cell green (the same), yellow (partly) or red, arrows for numbers. A new row's cells turn over one after
// another (dotadle.css). `slots`: how many tries are still ahead; `last`: the newest first, once the game is over.
function Hints({ guesses, slots = 0, last = false }) {
  const roles = ROLE_NAMES(), attrs = ATTR_NAMES();
  const word = (hint) => ({ same: t('так же'), higher: t('у загаданного больше'), lower: t('у загаданного меньше') })[hint];
  if (!guesses.length) return null;
  const rows = last ? [...guesses].reverse() : guesses, heads = [[t('Герой')], [t('Атрибут'), t('Атр.')], [t('Атака')], [t('Роли')], [t('Скорость'), t('Скор.')], [t('Дальность'), t('Дальн.')]];
  return <table className="dle-hints">
    <thead><tr>{heads.map(([name, short]) => <th key={name} scope="col" aria-label={name}>{short ? <><span className="is-long">{name}</span><span className="is-short">{short}</span></> : name}</th>)}</tr></thead>
    <tbody>{rows.map(({ hero, hints, correct }) => <tr key={hero.id} className={correct ? 'is-correct' : ''}>
      <th scope="row"><div className="dle-hero" title={hero.name}><Portrait id={hero.id}/><span>{hero.name}</span></div></th>
      <td className={tone(hints.attr === 'same')} title={attrs[hero.attr]} aria-label={attrs[hero.attr]}><Attribute id={hero.attr} size={32}/></td>
      <td className={tone(hints.attack === 'same')} title={attackName(hero.attack === 'Melee')} aria-label={attackName(hero.attack === 'Melee')}><AttackIcon melee={hero.attack === 'Melee'}/></td>
      <td className={tone(hints.roles.same, hints.roles.common > 0)} title={hero.roles.map((role) => roles[role] || role).join(', ')}>{t('{common} из {total}', { common: hints.roles.common, total: hero.roles.length })}</td>
      <td className={tone(hints.speed === 'same')} title={word(hints.speed)}><span>{hero.speed}<Arrow hint={hints.speed}/></span></td>
      <td className={tone(hints.range === 'same')} title={word(hints.range)}><span>{hero.range}<Arrow hint={hints.range}/></span></td>
    </tr>)}
    {Array.from({ length: slots }, (_, i) => <tr key={`slot${guesses.length + i}`} className="is-slot"><th scope="row"><span className="is-long">{t('Попытка {number}', { number: guesses.length + i + 1 })}</span><span className="is-short">{guesses.length + i + 1}</span></th>{[1, 2, 3, 4, 5].map((x) => <td key={x} aria-hidden="true"/>)}</tr>)}</tbody>
  </table>;
}

// The portrait in symbols. A sharper one comes into focus over the one before; the answer over both.
function Picture({ pictures, level, answer, children, after }) {
  const at = Math.min(level, pictures.length - 1), [layers, setLayers] = useState([at]);
  useEffect(() => {
    setLayers((now) => (now.at(-1) === at ? now : [...now.slice(-1), at]));
    const timer = setTimeout(() => setLayers([at]), 900);
    return () => clearTimeout(timer);
  }, [at]);
  return <figure className={`dle-picture${answer ? ' is-done' : ''}`}>
    <div className="dle-frame">{layers.map((index) => {
      const picture = pictures[index] || '';
      return <pre key={index} aria-hidden={index !== at} aria-label={index === at ? t('Портрет героя из символов') : undefined} style={{ '--columns': Math.max(1, ...picture.split('\n').map((line) => line.length)), '--rows': picture.split('\n').length }}>{picture}</pre>;
    })}
      {answer && <img key={answer.id} src={`./assets/portraits/${answer.id}.webp`} alt={answer.name}/>}</div>
    <figcaption>{children}</figcaption>
    {after}
  </figure>;
}
function Tries({ used, tries, solved = false }) {
  return <ol className="dle-tries" aria-label={t('Попыток использовано: {used} из {tries}', { used, tries })}>{Array.from({ length: tries }, (_, i) => <li key={i} className={i < used ? solved && i === used - 1 ? 'is-used is-right' : 'is-used' : ''}/>)}</ol>;
}

// «Как играть»: what to do, one guess read out loud, the colours.
function Guide({ onClose, onPractice }) {
  const sample = [['is-same', t('Атрибут'), t('Сила')], ['is-same', t('Атака'), t('Ближний')], ['is-near', t('Роли'), [t('Дизейблер'), t('Инициатор'), t('Танк'), t('Нюкер')].join(', ')], ['is-other', t('Скорость'), <>280<Arrow hint="higher"/></>], ['is-other', t('Дальность'), <>175<Arrow hint="lower"/></>]];
  return <Modal title={t('Как играть в Dotadle')} icon="target" size="md" onClose={onClose}><div className="dle-guide">
    <p>{t('Угадай героя по портрету из символов. У тебя 6 попыток, после каждой картинка становится чётче, а цвета показывают, что совпало.')}</p>
    <section className="dle-sample"><div><img src="./assets/heroes/14.webp" alt="" width="86" height="48"/><p><small>{t('Ты назвал')}</small><b>Pudge</b></p></div>
      <dl>{sample.map(([colour, name, value]) => <div key={name} className={colour}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></section>
    <ul className="dle-guide-read">
      <li><span className="is-same"/><p><b>{t('Зелёный.')}</b> {t('Совпадает с загаданным.')}</p></li>
      <li><span className="is-near"/><p><b>{t('Жёлтый.')}</b> {t('Совпала часть ролей.')}</p></li>
      <li><span className="is-other"/><p><b>{t('Красный.')}</b> {t('Не совпадает. Стрелка ведёт к нужному числу: ↑ больше, ↓ меньше.')}</p></li>
    </ul>
    <p className="catalog-muted">{t('Герой один на всех и меняется в полночь по Москве. Без входа играть можно, но серия побед и значки хранятся в аккаунте.')}</p>
    <div className="dle-actions"><button className="catalog-button primary" onClick={onClose}>{t('Понятно, играть')}</button><button className="catalog-button" onClick={onPractice}>{t('Потренироваться')}</button></div>
  </div></Modal>;
}

// One's own numbers under the game. `right`: with which try today's hero was guessed.
function Stats({ stats, right = 0 }) {
  const most = Math.max(1, ...stats.dist);
  // The next streak badge (7 and 21 days, scripts/profile-badges.mjs), while the best streak has not reached it.
  const next = BADGES.find((badge) => badge.streak && stats.best < badge.streak);
  return <div className="dle-numbers">
    <section><h2>{t('Твоя серия')}</h2>
      <dl><div><dd>{stats.streak}</dd><dt>{t('Дней подряд')}</dt></div><div><dd>{stats.played}</dd><dt>{t('Сыграно')}</dt></div><div><dd>{stats.played ? Math.round(stats.won / stats.played * 100) : 0}%</dd><dt>{t('Побед')}</dt></div></dl>
      {next ? <p className="dle-next"><BadgeWord badge={next} size={24}/>{t('ещё {count} подряд', { count: tn(next.streak - stats.streak, ['победа', 'победы', 'побед'], ['win', 'wins']) })}</p> : <p className="dle-next">{t('Лучшая серия: {count}', { count: stats.best })}</p>}</section>
    <section className="dle-dist-box"><h2>{t('С какой попытки')}</h2>
      <ol className="dle-dist" aria-label={t('С какой попытки угадано')}>{stats.dist.map((count, i) => <li key={i} className={i + 1 === right ? 'is-right' : ''} title={t('С {try}-й попытки: {count}', { try: i + 1, count })}><span>{count}</span><i style={{ height: `${8 + count / most * 62}px` }}/><span>{i + 1}</span></li>)}</ol></section>
  </div>;
}
// «Вчера был»: the hero everybody had yesterday.
function Yesterday({ hero }) {
  if (!hero) return null;
  return <section className="dle-yesterday"><img src={`./assets/portraits/md/${hero.id}.webp`} alt="" width="64" height="76"/><p><small>{t('Вчера был')}</small><b>{hero.name}</b>
    {hero.tries !== null && <span>{hero.tries ? t('Угадал с {try}-й попытки', { try: hero.tries }) : t('Не угадал')}</span>}</p></section>;
}

// The morning reminder from the bot (opt-in): at 10:00 Moscow time, unless today's game is over.
function Reminder({ on, onChange }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function toggle() {
    setBusy(true); setError('');
    try { onChange((await catalogAPI('/dotadle/reminder', { method: 'POST', body: { on: !on } })).reminder); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <div className={`dle-reminder${on ? ' is-on' : ''}`}><Icon name="bell"/>
    <p>{on ? t('Бот напомнит о новом герое в 10:00 по Москве.') : t('Напомним в Telegram, когда появится новый герой')}{error && <span role="alert"> {error}</span>}</p>
    <button type="button" className="catalog-button" disabled={busy} onClick={toggle}>{on ? t('Выключить') : t('Включить')}</button></div>;
}

// What signing in gives (2026-10-19: Dotadle opened to guests, «уведомляй о том что вход дает плюшки»).
function GuestPerks({ done }) {
  const auth = useAccount();
  return <div className="dle-perks">
    <h2>{done ? t('Войди, чтобы сохранить результат') : t('Играешь без входа')}</h2>
    <p>{t('После входа сегодняшняя игра перенесётся в аккаунт.')}</p>
    <ul>
      <li><Icon name="trophy" size={18}/>{t('Серия побед и статистика')}</li>
      <li><Icon name="award" size={18}/>{t('Значки за 7 и 21 победу подряд')}</li>
      <li><Icon name="bell" size={18}/>{t('Напоминание о новом герое')}</li>
      <li><Icon name="link" size={18}/>{t('Ссылка на результат для друзей')}</li>
    </ul>
    <button className="catalog-button primary" onClick={() => auth.requestLogin(t('Войди, чтобы сохранить серию побед в Dotadle.'), 'dotadle')}><Icon name="user"/>{t('Войти')}</button>
  </div>;
}

function Result({ game, onPractice }) {
  const [copied, setCopied] = useState(false), [error, setError] = useState('');
  const text = shareText(game);
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); track('dotadle.share'); } catch { setError(t('Не получилось скопировать. Выдели текст вручную.')); } }
  return <div className={`dle-result${game.solved ? '' : ' is-lost'}`}>
    <div className="dle-result-head"><div><p>{game.solved ? t('Угадал с {try}-й попытки', { try: game.guesses.length }) : t('Не угадал, это был')}</p><h2>{game.answer.name}</h2></div><Squares rows={game.guesses.map(shareRow)}/></div>
    <div className="dle-actions"><button className="catalog-button primary" onClick={copy}><Icon name={copied ? 'check' : 'share'}/>{copied ? t('Скопировано') : t('Поделиться результатом')}</button><button type="button" className="catalog-button" onClick={onPractice}>{t('Потренироваться')}</button></div>
    {/* Asked for on 2026-10-06: the hero is the same for everyone today. */}
    <p className="dle-spoiler">{t('Герой сегодня у всех один. Скопированный результат его не выдаёт.')}</p>
    {error && <Notice error>{error}</Notice>}
  </div>;
}

function useCountdown(ms) {
  const [left, setLeft] = useState(ms || 0);
  useEffect(() => {
    if (!ms) return;
    const end = Date.now() + ms; setLeft(ms);
    const timer = setInterval(() => setLeft(end - Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ms]);
  return left;
}

function Daily({ onGuide, onPractice }) {
  const auth = useAccount(), [game, setGame] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const left = useCountdown(game?.next);
  useEffect(() => {
    if (auth.loading) return;
    setError('');
    let active = true;
    (async () => {
      const kept = readGuest();
      if (auth.user) {
        // Today's game played before signing in goes to the account (server/dotadle.mjs adopt).
        const value = kept?.guesses.length ? await catalogAPI('/dotadle/adopt', { method: 'POST', body: kept }) : await catalogAPI('/dotadle');
        writeGuest(null); return value;
      }
      const fresh = await catalogAPI('/dotadle');
      if (!kept || kept.number !== fresh.number || !kept.guesses.length) { if (kept) writeGuest(null); return fresh; }
      return catalogAPI('/dotadle/guest', { method: 'POST', body: kept });
    })().then((value) => { if (active) setGame(value); }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [auth.loading, auth.user?.id]);
  const head = <Head title={game ? t('Герой дня #{number}', { number: game.number }) : t('Герой дня')} onGuide={onGuide} other={t('Тренировка')} onOther={onPractice}/>;
  if (!game) return <>{head}{error ? <Notice error>{error}</Notice> : <Loading/>}</>;
  async function guess(hero) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const next = game.guest
        ? await catalogAPI('/dotadle/guest', { method: 'POST', body: { number: game.number, guesses: [...game.kept, hero.id], guess: true } })
        : await catalogAPI('/dotadle/guess', { method: 'POST', body: { number: game.number, hero: hero.id } });
      if (next.guest) writeGuest({ number: next.number, guesses: next.kept });
      if (!game.guesses.length) track('dotadle.start', { mode: 'daily' });
      if (next.done) track('dotadle.finish', { mode: 'daily', solved: !!next.solved, attempts: next.guesses?.length });
      setGame(next);
    }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const used = new Set(game.guesses.map((item) => item.hero.id)), rest = game.tries - game.guesses.length;
  const remind = <Reminder on={game.reminder} onChange={(reminder) => setGame((current) => ({ ...current, reminder }))}/>;
  return <>{head}<div className="dle">
    <Picture pictures={game.pictures} level={game.guesses.length} answer={game.answer} after={!game.done && <Yesterday hero={game.yesterday}/>}>
      <b>{t('Герой дня #{number}', { number: game.number })}</b><Tries used={game.guesses.length} tries={game.tries} solved={game.solved}/>
      <span>{game.done ? t('Игра окончена') : t('Осталось попыток: {count}', { count: rest })}</span>
      <span className="dle-next-hero">{t('Новый герой через {time}', { time: clock(left) })}</span>
      <button type="button" className="catalog-button dle-mode" onClick={onPractice}>{t('Тренировка')}</button>
    </Picture>
    <section className="dle-side">
      {!game.done && !game.guesses.length && <Friend number={game.number}/>}
      {game.done ? <Result game={game} onPractice={onPractice}/> : <HeroSearch heroes={game.heroes} used={used} disabled={busy} onPick={guess}/>}
      {error && <Notice error>{error}</Notice>}
      {!game.done && !game.guesses.length && <p className="dle-first">{t('Назови любого героя. Подсказки покажут, чем он похож на загаданного, а портрет станет чётче.')}</p>}
      {!game.done && <Known guesses={game.guesses}/>}
      <Hints guesses={game.guesses} slots={game.done ? 0 : rest} last={game.done}/>
      {game.guest && !game.guesses.length && <GuestPerks done={false}/>}
      {!game.guest && remind}
    </section>
  </div>
  {game.guest ? game.guesses.length > 0 && <GuestPerks done={game.done}/> : <Stats stats={game.stats} right={game.solved ? game.guesses.length : 0}/>}</>;
}

// The training game: a known hero, every guess explained; nothing is kept.
function Practice({ onGuide, onDaily }) {
  const [data, setData] = useState(null), [guesses, setGuesses] = useState([]), [answer, setAnswer] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { catalogAPI('/dotadle/practice').then(setData).catch((e) => setError(e.message)); }, []);
  const head = <Head title={t('Тренировка')} onGuide={onGuide} other={t('Герой дня')} onOther={onDaily}/>;
  if (!data) return <>{head}{error ? <Notice error>{error}</Notice> : <Loading/>}</>;
  const solved = guesses.some((item) => item.correct), done = solved || guesses.length >= data.tries, last = guesses.at(-1);
  async function guess(hero) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await catalogAPI('/dotadle/practice', { method: 'POST', body: { hero: hero.id } });
      if (!guesses.length) track('dotadle.start', { mode: 'practice' });
      if (result.correct || guesses.length + 1 >= data.tries) track('dotadle.finish', { mode: 'practice', solved: !!result.correct, attempts: guesses.length + 1 });
      setGuesses((list) => [...list, result]); setAnswer(result.answer);
    }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const restart = () => { setGuesses([]); setAnswer(null); setError(''); };
  return <>{head}<div className="dle">
    <Picture pictures={data.pictures} level={guesses.length} answer={done ? answer : null}>
      <b>{t('Тренировка')}</b><Tries used={guesses.length} tries={data.tries} solved={solved}/>
      <span>{done ? t('Это был {name}', { name: answer?.name }) : t('Осталось попыток: {count}', { count: data.tries - guesses.length })}</span>
      <button type="button" className="catalog-button dle-mode" onClick={onDaily}>{t('Герой дня')}</button>
    </Picture>
    <section className="dle-side">
      {!done && <HeroSearch heroes={data.heroes} used={new Set(guesses.map((item) => item.hero.id))} disabled={busy} onPick={guess}/>}
      <div className="dle-coach" aria-live="polite"><h2>{last ? (last.correct ? t('Угадано!') : t('Что говорит попытка «{name}»', { name: last.hero.name })) : t('Здесь каждая подсказка объясняется')}</h2>
        {last ? <ul>{explain(last).map((line) => <li key={line}>{line}</li>)}</ul>
          : <p>{t('Герой не секрет, ничего не засчитывается. Назови любого и посмотри, что скажут подсказки.')}</p>}
        {last && !done && <p className="catalog-muted">{t('Ищи героя, который подходит под все зелёные подсказки и стрелки.')}</p>}
        {done && <div className="dle-actions"><button className="catalog-button primary" onClick={onDaily}>{t('Играть героя дня')}</button><button className="catalog-button" onClick={restart}>{t('Ещё раз')}</button></div>}
      </div>
      {error && <Notice error>{error}</Notice>}
      {!done && <Known guesses={guesses}/>}
      <Hints guesses={guesses} slots={done ? 0 : data.tries - guesses.length} last={done}/>
    </section>
  </div></>;
}

// The page's row on top: the name, the mode, the rules and the other mode.
function Head({ title, onGuide, other, onOther }) {
  return <ShellTop><h1 className="dle-title">Dotadle <span>{title}</span></h1>
    <button type="button" className="catalog-button dle-help" title={t('Как играть')} onClick={onGuide}><Icon name="help"/><span>{t('Как играть')}</span></button>
    <button type="button" className="catalog-button dle-top-mode" onClick={onOther}>{other}</button></ShellTop>;
}
function Loading() {
  return <div className="dle" role="status" aria-label={t('Загружаем героя дня…')}><div className="dle-picture"><i className="skeleton dle-frame"/></div><div className="dle-side"><i className="skeleton" style={{ height: 52 }}/><i className="skeleton" style={{ height: 180 }}/></div></div>;
}

function Shell() {
  const [mode, setMode] = useState(() => new URLSearchParams(location.search).has('practice') ? 'practice' : 'daily'), [guide, setGuide] = useState(() => !seen());
  const go = (next) => { setMode(next); setGuide(false); markSeen(); const url = new URL(location.href); if (next === 'practice') url.searchParams.set('practice', ''); else url.searchParams.delete('practice'); history.replaceState(history.state, '', url.toString().replace('practice=', 'practice')); };
  return <SiteShell here="dotadle" className="dle-page" after={guide && <Guide onClose={() => { setGuide(false); markSeen(); }} onPractice={() => go('practice')}/>}>
    {mode === 'practice' ? <Practice onGuide={() => setGuide(true)} onDaily={() => go('daily')}/> : <Daily onGuide={() => setGuide(true)} onPractice={() => go('practice')}/>}
  </SiteShell>;
}
export default function DotadleApp() { useAppMotion(); useLanguage(); return <AccountProvider><Shell/></AccountProvider>; }
