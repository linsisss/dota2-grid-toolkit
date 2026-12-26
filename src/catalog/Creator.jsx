import { CATALOG_PATH, CUSTOMIZE_PATH } from './api.js';
import { locale, t } from '../../scripts/i18n.mjs';
import { Icon } from './Common.jsx';
import { BadgeIcons } from './Badges.jsx';

// Creator profiles (server/profiles.mjs): a signed-in author's work, background or guide carries
// `creator` — { key, name, avatar } — and is signed by it; a guest's by the `author` they typed.
// `credit`: whose work it is based on («по мотивам»).
export const profilePath = (key) => `${CATALOG_PATH}?creator=${encodeURIComponent(key)}`;
export const creatorText = (item, fallback = '') => item?.creator?.name || item?.author || fallback;

// «По мотивам» of the author's own nickname says nothing.
const plain = (name) => String(name || '').trim().replace(/^@/, '').toLowerCase();
const ownCredit = (item) => [item.creator?.name, item.author].filter(Boolean).some((name) => plain(name) === plain(item.credit));

// «По мотивам» alone, on a card without its author.
export const Credit = ({ item }) => item?.credit && !ownCredit(item) ? <p className="creator-credit">{t('по мотивам: {credit}', { credit: item.credit })}</p> : null;
export function CreatorName({ item, fallback = t('Без подписи'), avatar = true }) {
  const credit = item?.credit && !ownCredit(item) ? <span className="creator-credit">{t('по мотивам: {credit}', { credit: item.credit })}</span> : null;
  // An author without an account (a signature only): a letter in a circle in place of the avatar, so the row
  // looks like a signed-in author's (2026-10-07: «пусто почему то»).
  if (!item?.creator) {
    const name = item?.author || '';
    return <><span className={`creator-name is-guest${name ? '' : ' is-unsigned'}`}>{avatar && <i aria-hidden="true">{(name || '?').trim().charAt(0).toUpperCase()}</i>}<span>{name || fallback}</span></span>{credit}</>;
  }
  return <><a className="creator-name" href={profilePath(item.creator.key)} onClick={(event) => event.stopPropagation()}>
    {avatar && <img src={item.creator.avatar} alt="" width="20" height="20" loading="lazy"/>}<span>{item.creator.name}</span><BadgeIcons badges={item.creator.badges}/></a>{credit}</>;
}

// The author's picture alone, larger, over the edge of a card's preview; the name beside it is CreatorName.
export function CreatorFace({ item, size = 44 }) {
  const name = item?.creator?.name || item?.author || '?';
  return item?.creator ? <a className="creator-face" href={profilePath(item.creator.key)} tabIndex={-1} aria-hidden="true"><img src={item.creator.avatar} alt="" width={size} height={size} loading="lazy"/></a>
    : <span className="creator-face" aria-hidden="true"><i>{name.trim().charAt(0).toUpperCase()}</i></span>;
}

// «Оригинал / по мотивам» in place of «Автор» when a signed-in author sends a grid or a background.
export function CreditField({ value, onChange, nickname }) {
  return <label>{t('Оригинал / по мотивам')} <span className="catalog-muted">{t('необязательно')}</span>
    <input value={value} onChange={(event) => onChange(event.target.value)} maxLength={60} placeholder={t('Чья работа взята за основу')}/>
    {nickname !== undefined && <small className="catalog-muted creator-credit-note">{nickname ? t('Автором будет твой ник из профиля: {nickname}.', { nickname }) : t('Автором будет твой ник из профиля.')}</small>}</label>;
}

// How many people downloaded a workshop grid or background (server: one a visitor a day), beside its like.
export function Downloads({ count }) {
  if (!count) return null;
  const label = t('Скачали: {count}', { count: count.toLocaleString(locale) });
  return <span className="catalog-downloads" title={label} aria-label={label}><Icon name="download" size={16}/>{count.toLocaleString(locale)}</span>;
}

// Before sending a grid or a background: the published ones it looks like (server/similarity.mjs), with
// a link to each and a button that names the closest in «Оригинал / по мотивам».
export function SimilarWarning({ items, kind, credit, onCredit }) {
  const link = (item) => (kind === 'background' ? `${CUSTOMIZE_PATH}?background=${item.id}` : `${CATALOG_PATH}?id=${item.work}`);
  const named = (item) => (item.author ? `«${item.title}» — ${item.author}` : `«${item.title}»`);
  const first = items[0], text = named(first).slice(0, 60), copy = first.copy;
  return <div className="similar-warning" role="note">
    <strong>{copy ? (kind === 'background' ? t('Такой фон уже есть в мастерской') : t('Такая сетка уже есть в мастерской')) : kind === 'background' ? t('Похоже на фон из мастерской') : t('Похоже на работу из мастерской')}</strong>
    <ul>{items.map((item) => <li key={item.work || item.id}><a href={link(item)} target="_blank" rel="noreferrer">{named(item)}</a>, {t('сходство {percent}%', { percent: Math.round(item.score * 100) })}</li>)}</ul>
    <p>{copy ? t('Копии на проверку не отправляются. Если работа своя, измени её заметнее.') : t('Если это работа по мотивам — укажи это. Перезалив чужой работы модератор отклонит.')}</p>
    {!copy && credit !== text && <button type="button" className="catalog-button" onClick={() => onCredit(text)}>{t('Указать «по мотивам»')}</button>}
  </div>;
}
