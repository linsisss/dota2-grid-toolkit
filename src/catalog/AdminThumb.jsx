import { ArtPreview, DOTA_GRID } from '../ArtPreview.jsx';
import { Icon } from './Common.jsx';
import GridPreview from './GridPreview.jsx';

// The picture of an entry of «Журнал» (server/admin-journal.mjs subject): a grid drawn from its version, whatever its state,
// a background's or a guide's cover, an art, a person's avatar, a banner; an icon where there is nothing to show.
const ICONS = { work: 'grid', bg: 'image', art: 'sparkle', guide: 'guideBook', widget: 'groupPlus', profile: 'user', spot: 'news' };
export function AdminPicture({ item }) {
  if (item.kind === 'work' && item.revision) return <GridPreview id={item.key} revision={item.revision} section="admin/works" title={item.title}/>;
  if (item.image) return <img className={item.whole ? 'is-whole' : ''} src={item.image} alt="" loading="lazy" decoding="async"/>;
  if (item.art) return <ArtPreview art={item.art} canvas={DOTA_GRID}/>;
  if (item.avatar) return <img className="is-face" src={item.avatar} alt="" loading="lazy"/>;
  return <Icon name={ICONS[item.kind] || 'image'} size={20}/>;
}
export const hasPicture = (item) => !!((item.kind === 'work' && item.revision) || item.image || item.art || item.avatar);

// What happened, newest first: a dot in the colour of the decision, the words, the reason or the person under them.
export function AdminStory({ items }) {
  return <ol className="admin-story">{items.map((item, index) => <li key={item.id ?? index} className={item.group ? `is-${item.group}` : ''}><i aria-hidden="true"/><div><p>{item.text}</p>{item.note && <blockquote>{item.note}</blockquote>}<small>{item.when}</small></div></li>)}</ol>;
}

const START = (at) => new Date(at).setHours(0, 0, 0, 0);
export const clock = (at) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
// «Сегодня, 26 декабря», «Вчера, 25 декабря», «24 декабря, четверг»; `at` of another year says it.
export function dayName(at, { weekday = true } = {}) {
  const date = new Date(at), year = date.getFullYear() !== new Date().getFullYear();
  const text = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).replace(/ г\.$/, ''), ago = Math.round((START(Date.now()) - START(at)) / 86_400_000);
  return ago === 0 ? `Сегодня${weekday ? `, ${text}` : ''}` : ago === 1 ? `Вчера${weekday ? `, ${text}` : ''}` : weekday ? `${text}, ${date.toLocaleDateString('ru-RU', { weekday: 'long' })}` : text;
}
export const moment = (at) => `${dayName(at, { weekday: false })}, ${clock(at)}`;
export const plural = (n, [one, few, many]) => `${n.toLocaleString('ru-RU')} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
