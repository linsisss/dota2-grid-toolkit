import { CATALOG_PATH } from './api.js';
import { Icon } from './Common.jsx';
import GridPreview from './GridPreview.jsx';
import { SensitiveArt } from './Sensitive.jsx';
import { AdminEditButton } from './AdminEdit.jsx';
import { LikeButton } from './Account.jsx';
import { Credit, CreatorFace, CreatorName, Downloads } from './Creator.jsx';
import { locale, t } from '../../scripts/i18n.mjs';

// A published grid's card: the workshop's list and a creator's profile. Two lines under the picture beside the author's
// face (2026-12-26: the card's lower half was mostly empty); the tags and the sizes are in the tooltip.
// `onChange`: a like or an admin's correction of this card. `bare`: on the author's own profile, one line without the author.
export default function WorkCard({ item, onChange, bare = false }) {
  const href = `${CATALOG_PATH}?id=${item.id}`;
  const about = [item.title, item.tags.map((tag) => t(tag)).join(', '), t('Символов: {symbols}, категорий: {categories}', { symbols: (item.stats.symbols || 0).toLocaleString(locale), categories: item.stats.categories.toLocaleString(locale) })].filter(Boolean).join('\n');
  const comments = item.comments > 0 && <a className="catalog-downloads" href={`${href}#comments`} title={t('Комментарии')} aria-label={t('Комментарии: {count}', { count: item.comments })}><Icon name="comment" size={16}/>{item.comments}</a>;
  if (bare) return <article className="catalog-card work-card"><SensitiveArt item={item}><a className="catalog-card-art" href={href}><GridPreview id={item.id} revision={item.revision} title={item.title}/></a></SensitiveArt>
    <div className="work-card-body is-bare"><a className="work-card-title" href={href} title={about}><h2>{item.title}</h2></a>
      <span className="work-card-counts"><AdminEditButton item={item} compact onSaved={onChange}/>{comments}<Downloads count={item.downloads}/><LikeButton item={item} onChange={onChange}/></span><Credit item={item}/></div></article>;
  return <article className="catalog-card work-card"><SensitiveArt item={item}><a className="catalog-card-art" href={href}><GridPreview id={item.id} revision={item.revision} title={item.title}/></a></SensitiveArt>
    <div className="work-card-body"><CreatorFace item={item}/>
      <a className="work-card-title" href={href} title={about}><h2>{item.title}</h2></a>
      <span className="work-card-end"><AdminEditButton item={item} compact onSaved={onChange}/><LikeButton item={item} onChange={onChange}/></span>
      <div className="work-card-line"><p><CreatorName item={item} avatar={false}/></p><span className="work-card-counts"><Downloads count={item.downloads}/>{comments}</span></div>
    </div></article>;
}

// A grid in a row of small cards (the home page, «Ещё сетки» on a work's page): the picture, the title, the downloads.
export const TileSkeletons = ({ count = 4 }) => Array.from({ length: count }, (_, i) => <span key={i} className="work-tile" aria-hidden="true"><span className="work-tile-art skeleton"/><span className="work-tile-line"><i className="skeleton"/></span></span>);

// Grey cards while a list is on its way.
export const CardSkeletons = ({ label, count = 6, className = 'catalog-grid' }) => <div className={className} role="status" aria-label={label}>{Array.from({ length: count }, (_, i) => <span key={i} className="card-skeleton" aria-hidden="true"><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></span>)}</div>;
