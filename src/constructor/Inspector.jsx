import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Icon } from '../catalog/Common.jsx';
import { t } from '../../scripts/i18n.mjs';
import { sizeText } from '../customize/ui.jsx';
import { ButtonsFields, MenuUnder } from '../customize/MenuBackground.jsx';
import { MatchUnder } from '../customize/InterfaceBuilder.jsx';
import { fontCaption } from '../customize/FontPicker.jsx';
import { StateChip } from '../customize/CustomizePage.jsx';

// The panel at the right of the constructor: the selected widget, one of Dota's panels, a section opened from
// the shelf, or «Изменено» with the scene while nothing is.
export const SLOTS = () => ({
  topbar: { title: t('Верхняя панель'), icon: 'template', modules: ['menuparts', 'buttons'], focus: { menuparts: t('Верхняя панель') } },
  friends: { title: t('Друзья и группа'), icon: 'user', modules: ['buttons'] },
  news: { title: t('Новости'), icon: 'news', modules: ['buttons'] },
  chat: { title: t('Чат'), icon: 'chat', modules: ['buttons'] },
  play: { title: t('Кнопка «Играть»'), icon: 'play', modules: ['menuparts'], focus: { menuparts: t('Кнопка «Играть»') } }
});

// `at`: what it shows now; its content comes in anew with each. Dimmed while a widget is dragged.
export function InspectorShell({ kind, at, live, children, head, foot = null }) {
  const dragging = useSyncExternalStore(live.subscribe, live.get), body = useRef(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [at]);
  return <aside className={`kz-insp is-${kind}${dragging ? ' is-away' : ''}`} aria-label={t('Свойства')}>
    <header className="kz-insp-head">{head}</header>
    <div className="kz-insp-body" ref={body}><div className="kz-insp-in" key={at}>{children}</div></div>
    {foot && <footer className="kz-insp-end">{foot}</footer>}
  </aside>;
}
export function Head({ icon, title, sub, tone = '' }) {
  return <div className="kz-head"><span className={`kz-tile-ico${tone ? ` is-${tone}` : ''}`}><Icon name={icon} size={18}/></span><div><b>{title}</b>{sub && <small>{sub}</small>}</div></div>;
}

// What a module's foot says: in the file and its size, or why not.
function Foot({ page, id }) {
  const state = page.states[id], size = page.partSize(id);
  return <footer className="kz-insp-foot"><span>{state === 'changed' ? `${t('В сборке')}, ${size?.bytes ? sizeText(size.bytes, size.estimate) : id === 'chat' ? t('в HUD') : t('считаем…')}`
    : state === 'follow' ? t('Собирается вместе с фоном меню') : t('Не меняется — Dota как есть')}</span>
    {state === 'changed' && <button type="button" className="catalog-link" onClick={() => page.reset(id)}>{t('Сбросить')}</button>}</footer>;
}
// Above a module's settings: what lives under the old page's preview (the video's piece, the chat's places, the font's line).
function Under({ page, id }) {
  const { bg, ui, menuPage, scene } = page;
  // The piece of a video (and what the preview is) once there is a background to show.
  const own = id === 'bg' ? bg.file : bg.view(id)?.mode === 'own' ? bg.view(id).own.file : bg.file && bg.view(id)?.mode !== 'off';
  if (['bg', 'grid', 'hero', 'loading'].includes(id) && page.find(id).scene === scene && own) return <div className="kz-under"><MenuUnder bg={bg} page={menuPage}/></div>;
  if (id === 'chat' && scene === 'match') return <div className="kz-under"><MatchUnder ui={ui} chat/></div>;
  if (id === 'font') return <div className="kz-under"><p className="custom-caption">{fontCaption()}</p></div>;
  return null;
}
// `part`: of «Кнопки меню», only what is about one of Valve's panels (MenuBackground.jsx ButtonsFields).
export function ModuleBody({ page, id, part = null }) {
  const unseen = page.unseen.filter((mod) => mod.section === id);
  return <>
    <Under page={page} id={id}/>
    <div className="kz-sec kz-fields cz-mod-fields">{id === 'buttons' && part ? <ButtonsFields bg={page.bg} part={part}/> : page.fields[id]}</div>
    {unseen.length > 0 && <p className="custom-caption kz-unseen"><Icon name="help" size={13}/>{t('В этом превью не рисуется — смотри картинку и видео мода выше.')}</p>}
    <Foot page={page} id={id}/>
  </>;
}
export const moduleSub = (page, id) => {
  const state = page.states[id], size = page.partSize(id);
  const label = { changed: t('Своё'), follow: t('Как в меню'), default: t('Как в Dota') }[state];
  return state === 'changed' && size?.bytes ? `${label}, ${sizeText(size.bytes, size.estimate)}` : label;
};

// One of Valve's panels: its sections (a tab each), scrolled to the part about this panel.
export function SlotBody({ page, slot, tab, onTab, onModule }) {
  const def = SLOTS()[slot], body = useRef(null);
  useEffect(() => {
    const want = def.focus?.[tab];
    if (!want) return undefined;
    const timer = setTimeout(() => {
      const found = [...(body.current?.querySelectorAll('.custom-label, .custom-toggle b') || [])].find((node) => node.textContent.trim() === want);
      const row = found?.closest('.custom-field, .custom-toggle');
      if (!row) return;
      row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      row.classList.remove('kz-flash'); void row.offsetWidth; row.classList.add('kz-flash');
    }, 120);
    return () => clearTimeout(timer);
  }, [slot, tab]);
  return <div ref={body}>
    {def.modules.length > 1 && <div className="kz-tabs" role="tablist">{def.modules.map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}>
      {page.find(id).title}{page.states[id] === 'changed' && <i className="kz-dot"/>}</button>)}</div>}
    <ModuleBody page={page} id={tab} part={tab === 'buttons' ? slot : null}/>
    {slot === 'chat' && <div className="kz-sec"><p className="kz-note"><Icon name="chat" size={15}/><span>{t('Здесь — чат главного меню. Место и ширину чата в матче меняй в разделе «Чат».')}</span></p>
      <button type="button" className="catalog-button" onClick={() => onModule('chat')}><Icon name="chat"/>{t('Открыть «Чат» матча')}</button></div>}
  </div>;
}

// Nothing selected: the scene, its sections, Valve's panels (on the main menu), the canvas' switches.
export function SceneBody({ page, onModule, onSlot, zones, onZones, snap, onSnap }) {
  const { scene, MODS, states, summary } = page, list = MODS.filter((module) => module.scene === scene);
  return <>
    <div className="kz-sec"><span className="custom-label">{t('Что можно поменять')}</span>
      <ul className="kz-rows">{list.map((module) => <li key={module.id}><button type="button" onClick={() => onModule(module.id)}><span className="kz-row-ico"><Icon name={module.icon} size={15}/></span>
        <span className="kz-row-text">{module.title}<small>{states[module.id] === 'default' ? module.text : summary[module.id] || module.text}</small></span>{states[module.id] !== 'default' && <StateChip state={states[module.id]}/>}<Icon name="chevronRight" size={16}/></button></li>)}</ul></div>
    {scene === 'menu' && <div className="kz-sec"><span className="custom-label">{t('Панели Dota')}</span>
      <ul className="kz-rows">{Object.entries(SLOTS()).map(([id, def]) => <li key={id}><button type="button" onClick={() => onSlot(id)}><span className="kz-row-ico is-zone"><Icon name={def.icon} size={15}/></span>
        <span className="kz-row-text">{def.title}</span><Icon name="chevronRight" size={15}/></button></li>)}</ul></div>}
    {page.unseen.length > 0 && <p className="custom-caption kz-sec kz-unseen"><Icon name="help" size={13}/>{t('Моды d2pfx ({list}) в этом превью не рисуются — их картинки и видео в их разделах.', { list: page.unseen.map((mod) => mod.label).join(', ') })}</p>}
    <div className="kz-sec custom-switches">
      <label className="custom-toggle"><input type="checkbox" role="switch" checked={zones} onChange={(event) => onZones(event.target.checked)}/><span><b>{t('Зоны Valve')}</b><small>{t('Где лежат панели самой Dota')}</small></span></label>
      <label className="custom-toggle"><input type="checkbox" role="switch" checked={snap} onChange={(event) => onSnap(event.target.checked)}/><span><b>{t('Прилипание')}</b><small>{t('К краям, центру и колонкам Valve. Alt — временно без него')}</small></span></label>
    </div>
  </>;
}
