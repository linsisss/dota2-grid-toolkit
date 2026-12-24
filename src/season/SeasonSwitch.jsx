import { useSyncExternalStore } from 'react';
import { isNewYear, lightsOn, onLights, setLights } from '../../scripts/season.mjs';
import { t } from '../../scripts/i18n.mjs';

export const useLights = () => useSyncExternalStore(onLights, lightsOn);

// The bulb in the pages' headers: puts the New Year lights and the snow out on the whole site, or lights them
// again (scripts/season.mjs). Nothing outside the season.
export default function SeasonSwitch({ className = '' }) {
  const on = useLights();
  if (!isNewYear()) return null;
  const label = on ? t('Погасить гирлянду') : t('Зажечь гирлянду');
  return <button type="button" className={`season-switch ${className}`.trim()} aria-label={label} title={label} onClick={() => setLights(!on)}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path className="season-switch-cap" d="M9.4 2.6h5.2v4H9.4z"/><path className="season-switch-bulb" d="M12 6.6c-3.4 0-5.3 2.4-5.3 5.5 0 4 3.1 9 5.3 9s5.3-5 5.3-9c0-3.1-1.9-5.5-5.3-5.5z"/></svg>
  </button>;
}
