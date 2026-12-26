import { Suspense, useEffect, useMemo, useState } from 'react';
import Intro, { IntroStart } from './Intro.jsx';
import { lessonDone, lessonSeen } from './lessons.js';
import { Pointer, Stage, useBeats } from './scene.jsx';
import DotaMenu from '../customize/DotaMenu.jsx';
import DotaGridPage from '../customize/DotaGridPage.jsx';
import DotaLoadingPage from '../customize/DotaLoadingPage.jsx';
import { MatchScreen } from '../customize/InterfaceBuilder.jsx';
import WidgetView, { freshWidget } from '../constructor/WidgetView.jsx';
import { Icon } from '../Icon.jsx';
import { isCompact } from '../constructor/compact.js';
import { catalogAPI } from '../catalog/api.js';
import { t } from '../../scripts/i18n.mjs';
import fallback from '../../assets/backgrounds/dota-screen.webp';
import './menu-lesson.css';

// The lesson of «Оформление Dota» (src/constructor/ConstructorPage.jsx): Dota's own menu, drawn by the page's own
// parts, takes a background, widgets, the match's look, and goes into Dota. The backgrounds are the workshop's most
// loved ones, so what is shown can be taken. Shown at the first visit to a page with nothing chosen yet, and from
// the page's «?» button (MENU_LESSON_EVENT).
export const MENU_LESSON_EVENT = 'gridstudio:lesson-menu';
const SIZE = [1920, 1080];
const PLACES = [['clock', 760, 150, 1], ['timer', 700, 640, 1], ['shortcut', 1010, 860, 1]];
const TIMES = [[1500, 2200, 2200], [600, 700, 450, 1500, 700, 450], [500, 900, 300, 800, 300, 800], [900, 900, 900], [500], [600, 500, 500, 500, 900], []];
const grid = () => ({ configs: [{ config_name: '', categories: [['КЕРРИ', [1, 44, 41, 93, 8]], ['МИД', [74, 106, 126, 35, 22]], ['ОФФЛЕЙН', [129, 137, 14, 18, 2]], ['ПОДДЕРЖКА', [119, 86, 25, 26, 5]]].map(([name, heroes], i) => ({ category_name: t(name), x_position: 60 + (i % 2) * 570, y_position: 60 + Math.floor(i / 2) * 260, width: 500, height: 170, hero_ids: heroes })) }] });
let covers = null;
const loadCovers = () => { covers ||= catalogAPI('/backgrounds?sort=popular').then((data) => data.items.filter((item) => !item.nsfw).slice(0, 4).map((item) => ({ title: item.title, src: `/api/catalog/backgrounds/${item.id}/poster.jpg` })), () => []); return covers; };

function makeScene(ui) {
  return function Scene({ step }) {
    const beat = useBeats(TIMES[step] || [], step), [list, setList] = useState([]);
    useEffect(() => { let live = true; loadCovers().then((items) => live && setList(items)); return () => { live = false; }; }, []);
    const heroes = useMemo(grid, []);
    const widgets = useMemo(() => PLACES.map(([type, x, y]) => { const widget = { ...freshWidget(type), id: type, x, y }; if (type === 'timer') widget.props = { ...widget.props, until: new Date(Date.now() + 26e7).toISOString().slice(0, 16) }; return widget; }), []);
    // Which cover lies in the menu: they go by at the start, two are picked on the shelf, the last one stays.
    const cover = step === 0 ? beat - 1 : step === 1 ? beat >= 6 ? 1 : beat >= 3 ? 0 : -1 : 1;
    const shelf = step === 1, tools = step === 2, build = step === 5, screens = step === 4, match = step === 3;
    const placed = step > 2 ? 3 : step === 2 ? beat >= 6 ? 3 : beat >= 4 ? 2 : beat >= 2 ? 1 : 0 : 0;
    const pointer = shelf ? { x: 200, y: beat < 2 ? 700 : beat < 5 ? 250 : 480, down: beat === 2 || beat === 5, ms: 600 }
      : tools ? (() => { const at = Math.min(2, Math.floor((beat - 1) / 2)), carrying = beat % 2 === 0 && beat > 0, i = carrying ? beat / 2 - 1 : Math.max(0, at); return carrying ? { x: PLACES[i][1] + 90, y: PLACES[i][2] + 60, down: true, ms: 800 } : { x: 190, y: 250 + Math.max(0, i) * 210, down: beat > 0, ms: 500 }; })()
      : { x: 1500, y: 1200, hidden: true };
    const menu = <div className="ml-screen custom-screen" style={{ '--ratio': 16 / 9 }}>
      <img className="ml-cover is-on" src={fallback} alt=""/>{list.map((item, i) => <img key={item.src} className={`ml-cover${i === cover ? ' is-on' : ''}`} src={item.src} alt=""/>)}
      <DotaMenu/>
    </div>;
    const extra = widgets.map((widget, i) => <div key={widget.id} className={`ml-widget kz-wfont${i < placed ? ' is-in' : ''}`} style={{ width: widget.w, height: widget.h, transform: i < placed ? `translate(${widget.x}px, ${widget.y}px)` : `translate(40px, ${200 + i * 210}px) scale(.55)` }}><WidgetView widget={widget}/></div>);
    return <Stage size={SIZE} className={`ml${build ? ' is-build' : ''}${screens ? ' is-screens' : ''}`}>
      <div className="ml-main">{menu}{!match && extra}</div>
      {(match || screens) && <div className={`ml-match${match ? ' is-full' : ''}`}><Suspense fallback={null}><MatchScreen ui={ui}/></Suspense></div>}
      {screens && <><div className="ml-tile is-grid"><div className="ml-screen custom-screen is-grid" style={{ '--ratio': 16 / 9 }}>{list[2] && <img className="ml-cover is-on" src={list[2].src} alt=""/>}<i className="ml-dim"/><DotaGridPage grid={heroes}/></div></div>
        <div className="ml-tile is-loading"><div className="ml-screen custom-screen is-loading" style={{ '--ratio': 16 / 9 }}>{list[3] && <img className="ml-cover is-on" src={list[3].src} alt=""/>}<DotaLoadingPage/></div></div>
        {[['Меню', 0, 0], ['Сетка героев', 1, 0], ['Загрузка', 0, 1], ['Матч', 1, 1]].map(([label, x, y]) => <b key={label} className="ml-label" style={{ left: 60 + x * 920, top: 486 + y * 530 }}>{t(label)}</b>)}</>}
      <div className={`ml-shelf${shelf ? ' is-on' : ''}`}>{(list.length ? list : [{ src: fallback, title: '' }]).slice(0, 4).map((item, i) => <span key={item.src} className={cover === i ? 'is-picked' : ''}><img src={item.src} alt=""/></span>)}</div>
      <div className={`ml-shelf is-tools${tools ? ' is-on' : ''}`}>{[['clock', 'Часы'], ['timer', 'Таймер'], ['link', 'Кнопка']].map(([icon, label], i) => <span key={icon} className={i < placed ? 'is-taken' : ''}><Icon name={icon} size={60}/><b>{t(label)}</b></span>)}</div>
      {match && <div className="ml-cursors">{['attack_enemy', 'spell_default', 'default'].map((name, i) => <span key={name} className={beat > i ? 'is-in' : ''}><img src={cursorPictures[`cursor_${name}`]} alt=""/></span>)}</div>}
      <div className={`ml-build${build ? ' is-on' : ''}`}>{[['image', 'Фон меню'], ['groupPlus', 'Виджеты'], ['cursor', 'Курсор и HUD']].map(([icon, label], i) => <span key={icon} className={build && beat > i ? 'is-in' : ''}><Icon name={icon} size={46}/><b>{t(label)}</b><Icon name="check" size={46}/></span>)}
        <i className={build && beat >= 4 ? 'is-full' : ''}/><strong className={build && beat >= 5 ? 'is-in' : ''}>{t('Сборка в Dota')}</strong></div>
      {(shelf || tools) && <Pointer {...pointer}/>}
    </Stage>;
  };
}
const cursorPictures = Object.fromEntries(Object.entries(import.meta.glob('../../assets/dota-cursors/{cursor_attack_enemy,cursor_spell_default,cursor_default}.png', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.match(/(cursor_\w+)\.png/)[1], url]));

// `fresh`: nothing on the page is chosen yet. `onStart(what)`: 'backgrounds' or 'widgets', the shelf to open.
export default function MenuLesson({ ui, fresh, onStart }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    addEventListener(MENU_LESSON_EVENT, show);
    let timer = 0;
    if (fresh && !lessonSeen('menu')) { const later = () => { timer = setTimeout(() => (document.querySelector('dialog[open]') ? later() : show()), 600); }; later(); }
    return () => { removeEventListener(MENU_LESSON_EVENT, show); clearTimeout(timer); };
  }, []);
  const Scene = useMemo(() => makeScene(ui), [open]);
  const steps = useMemo(() => { const phone = isCompact(); return [
    { title: t('Меню Dota может быть твоим'), text: t('Фон, часы, кнопки, курсор, интерфейс матча. Всё собирается здесь и ставится в игру одним разом. Листай вниз.') },
    { title: t('Выбери фон'), text: phone ? t('Возьми готовый из мастерской или загрузи свою картинку, GIF или видео. Экран Dota сразу покажет, как это выглядит.') : t('Возьми готовый из мастерской или перетащи свою картинку, GIF или видео прямо на экран.') },
    { title: t('Добавь виджеты'), text: phone ? t('Нажми на часы, таймер или кнопку, и они встанут на меню. Двигай их пальцем, а двумя приближай экран.') : t('Часы, таймер до события, кнопка быстрого доступа. Тащи на меню, двигай и меняй размер, как в редакторе сеток.') },
    { title: t('Настрой матч'), text: t('Размер и прозрачность HUD, место чата, свой курсор, шрифт и портреты героев. Превью снято в самой Dota.') },
    { title: t('У каждого экрана свой вид'), text: t('Вкладки наверху переключают меню, сетку героев, экран за героем, загрузку и матч. Фон можно задать каждому.') },
    { title: t('Собери и установи'), text: phone ? t('Dota стоит на компьютере, поэтому сохрани оформление в Студию, открой его там и нажми «Собрать и установить».') : t('Кнопка наверху соберёт всё одним файлом. Команда PowerShell сама положит его в папку Dota, перед этим закрой игру.') },
    { title: t('Вернуть всё как было'), text: t('«Убрать из Dota» уберёт сборку целиком или по частям. Обучение можно открыть снова: знак вопроса наверху.'), body: (leave) => <div className="intro-starts">
      <IntroStart primary icon="image" title={t('Выбрать фон')} hint={t('Готовые из мастерской или свой')} onClick={() => leave(() => onStart('backgrounds'))}/>
      <IntroStart icon="groupPlus" title={t('Посмотреть виджеты')} hint={t('Часы, таймер, кнопки, картинки')} onClick={() => leave(() => onStart('widgets'))}/>
      <IntroStart icon="cursor" title={t('Осмотрюсь сам')} hint={t('Сразу к экрану Dota')} onClick={() => leave()}/>
    </div> }
  ]; }, [open]);
  return open ? <Intro label={t('Оформление Dota')} steps={steps} Scene={Scene} onClose={() => { lessonDone('menu'); setOpen(false); }}/> : null;
}
