import { Icon } from './catalog/Common.jsx';
import { Popular } from './catalog/LikeStart.jsx';
import { CUSTOMIZE_PATH } from './catalog/api.js';
import { t } from '../scripts/i18n.mjs';
import grid from '../assets/start/grid.webp';
import background from '../assets/start/background.webp';
import menu from '../assets/start/menu.webp';

// «Студия» with nothing made yet (2026-12-26): what can be made, shown, and a ready grid to change. `onGrid`: an empty grid;
// `onCopy(work)`: a new file with that grid of the workshop.
export default function StudioStart({ disabled, onGrid, onCopy }) {
  const cards = [[grid, 'grid', t('Сетка героев'), t('Расставь героев по группам и нарисуй вокруг что угодно.'), t('Создать сетку'), onGrid],
    [background, 'image', t('Фон меню'), t('Возьми картинку, GIF или видео, поставим за главным меню Dota.'), t('Создать фон')],
    [menu, 'palette', t('Оформление Dota'), t('Кнопки, HUD, курсор и шрифт в одной сборке.'), t('Открыть конструктор')]];
  return <>
    <div className="start-cards">{cards.map(([picture, icon, title, text, action, onClick]) => <article key={icon}><img src={picture} alt="" width="640" height="360"/>
      <div><h2>{title}</h2><p>{text}</p>{onClick ? <button type="button" className="catalog-button primary" disabled={disabled} onClick={onClick}><Icon name={icon}/>{action}</button>
        : <a className="catalog-button" href={CUSTOMIZE_PATH}><Icon name={icon}/>{action}</a>}</div></article>)}</div>
    <Popular title={t('Или переделай готовую сетку')} end={(item) => <button type="button" className="catalog-button" disabled={disabled} onClick={() => onCopy(item)}>{t('Открыть')}</button>}/>
  </>;
}
