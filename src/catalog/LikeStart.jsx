import { useEffect, useState } from 'react';
import { catalogAPI, CATALOG_PATH } from './api.js';
import { isAdultWork } from './Sensitive.jsx';
import SmallCard, { SmallSkeletons } from './SmallCard.jsx';
import { t } from '../../scripts/i18n.mjs';
import './work.css';

// What others like most, four of a kind: in place of an empty «Понравилось» and for a new «Студия». `end(item)`: a button
// in place of the like; `onLike`: one was liked here.
export function Popular({ kind = 'grids', title, end, onLike }) {
  const [items, setItems] = useState(null), backgrounds = kind === 'backgrounds';
  useEffect(() => {
    const c = new AbortController(); setItems(null);
    catalogAPI(`${backgrounds ? '/backgrounds' : '/works'}?sort=popular`, { signal: c.signal }).then((data) => setItems(data.items.filter((item) => !isAdultWork(item) && !item.mine).slice(0, 4)), () => { if (!c.signal.aborted) setItems([]); });
    return () => c.abort();
  }, [kind]);
  if (items && !items.length) return null;
  return <section className="work-more"><div className="row-head"><h2>{title}</h2><a href={backgrounds ? `${CATALOG_PATH}?backgrounds` : CATALOG_PATH}>{backgrounds ? t('Все фоны') : t('Все сетки')}</a></div>
    <div className="small-row">{items ? items.map((item) => <SmallCard key={item.id} item={item} kind={kind} end={end?.(item)} onChange={(value) => { setItems((list) => list.map((row) => (row.id === item.id ? { ...row, ...value } : row))); onLike?.(); }}/>) : <SmallSkeletons/>}</div></section>;
}
// `kinds`: what has no likes yet.
export default function LikeStart({ kinds = ['grids', 'backgrounds'], onLike }) {
  return <div className="follows">{kinds.map((kind) => <Popular key={kind} kind={kind} title={kind === 'backgrounds' ? t('Фоны') : t('Сетки')} onLike={onLike}/>)}</div>;
}
