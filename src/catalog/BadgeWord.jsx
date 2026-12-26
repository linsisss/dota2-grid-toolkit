import { t } from '../../scripts/i18n.mjs';
import './badges.css';

// One profile badge: its short word in its colour (`word`, `colour` in scripts/profile-badges.mjs). `size`: the height in px.
export function BadgeWord({ badge, size = 24, className = '' }) {
  return <span className={`badge-word${className && ` ${className}`}`} style={{ '--badge': badge.colour, '--badge-size': `${size}px` }}>{badge.heart ? badge.word : t(badge.word)}
    {badge.heart && <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 29C5.600 21.800 2 16.600 2 11C2 6.400 5.400 3 9.600 3C12.400 3 14.700 4.500 16 6.900C17.300 4.500 19.600 3 22.400 3C26.600 3 30 6.400 30 11C30 16.600 26.400 21.800 16 29Z"/></svg>}</span>;
}
