import { CATALOG_PATH } from './api.js';
import { CreatorFace, CreatorName } from './Creator.jsx';
import { backgroundMedia } from './BackgroundGallery.jsx';
import GridPreview from './GridPreview.jsx';
import { SensitiveArt } from './Sensitive.jsx';
import { LikeButton } from './Account.jsx';
import { Icon } from './Common.jsx';
import { locale, t } from '../../scripts/i18n.mjs';

// A grid or a background in a row of four (2026-12-26): the picture, the author's face, the title with a line under it and
// a like. `kind`: 'grids' or 'backgrounds'; `note`: the line under the title (the author by default); `face` false: the
// author is known; `end`: a button in place of the like; `onChange`: a like.
export const workLink = (kind, id) => (kind === 'backgrounds' ? `${CATALOG_PATH}?backgrounds&id=${id}` : `${CATALOG_PATH}?id=${id}`);
export function WorkArt({ item, kind }) {
  return kind === 'backgrounds' ? <img src={backgroundMedia(item.id, 'poster.jpg')} alt="" loading="lazy" decoding="async"/> : <GridPreview id={item.id} revision={item.revision} title={item.title}/>;
}
export default function SmallCard({ item, kind = 'grids', note, face = true, end = null, onChange }) {
  const href = workLink(kind, item.id), under = note ?? <CreatorName item={item} avatar={false}/>;
  return <article className={`small-card${face && (item.creator || item.author) ? '' : ' is-faceless'}`}>
    <SensitiveArt item={item} kind={kind === 'backgrounds' ? 'background' : 'grid'}><a className="small-card-art" href={href} tabIndex={-1} aria-hidden="true"><WorkArt item={item} kind={kind}/></a></SensitiveArt>
    <div className="small-card-line">{face && (item.creator || item.author) && <CreatorFace item={item} size={36}/>}
      <div><a href={href} title={item.title}><b>{item.title}</b></a>{under && <p>{under}</p>}</div>
      {end || (onChange ? <LikeButton item={item} path={kind === 'backgrounds' ? `/backgrounds/${item.id}/like` : undefined} onChange={onChange}/>
        : <span className="small-card-likes" title={t('Лайки')}><Icon name="heart" size={16}/>{(item.likes || 0).toLocaleString(locale)}</span>)}</div>
  </article>;
}
export const SmallSkeletons = ({ count = 4 }) => Array.from({ length: count }, (_, i) => <span key={i} className="small-card" aria-hidden="true"><i className="small-card-art skeleton"/><span className="small-card-line"/></span>);
