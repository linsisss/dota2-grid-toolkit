import { Icon } from './Icon.jsx';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StudioPortal } from './StudioPortal.jsx';
import D from '../scripts/data.mjs';
import C from '../scripts/core.mjs';
import { editLayout, heroAddSlot } from '../scripts/hero-chrome.mjs';
import { LayersPanel } from './LayersPanel.jsx';
import { GridFilePanel } from './GridFilePanel.jsx';
import { DrawingDialog } from './DrawingDialog.jsx';
import { ReferencePanel } from './ReferencePanel.jsx';
import { RecentSymbols, FontWarning } from './SymbolControls.jsx';

import { AsciiLibrary } from './AsciiLibrary.jsx';
import { TextArtButton } from './TextArtDialog.jsx';
import { CanvasContextMenu, DockLabels, Tooltips } from './EditorActions.jsx';
import { ArtworkOptimizer } from './ArtworkOptimizer.jsx';
import { MetaDialog } from './MetaDialog.jsx';
import { MyHeroesDialog } from './MyHeroesDialog.jsx';
import metaMedal from '../assets/ranks/rank8.webp?url';
import { ZoomFields } from './ZoomFields.jsx';
import EditorCatalog from './catalog/EditorCatalog.jsx';
import { t, tn, plural, locale, translateMessage } from '../scripts/i18n.mjs';

const attributes = [
  ['any', 'Все герои'],
  ['str', 'Сила'],
  ['agi', 'Ловкость'],
  ['int', 'Интеллект'],
  ['all', 'Универсалы']
];
const knownHeroes = new Set(D.heroes.map((hero) => hero.id));
// Hero names come from scripts/data.mjs; the one Russian name there (the Target Dummy) has an entry.
const heroName = (hero) => translateMessage(hero.name);
const attributeIcons = { str: 'strength', agi: 'agility', int: 'intelligence', all: 'universal' };
function AttributeIcon({ attribute }) {
  return (
    <img
      className="attribute-icon"
      src={`assets/attributes/${attributeIcons[attribute]}.png`}
      alt=""
      width="22"
      height="22"
    />
  );
}
function Plus() {
  return <Icon name="plus" />;
}

// The mode panel's header, as the windows' (styles/editor-panels.css): a tile, the title and a line.
const LIBRARY_HEADINGS = {
  heroes: ['grid', 'Сетка героев', 'Группы, шаблоны и мета'],
  draw: ['brush', 'Рисование', 'Кисть, фигуры и рамки'],
  image: ['image', 'ASCII-арты', 'Картинки, текст и готовые арты']
};
function LibraryHeading({ mode }) {
  const [icon, title, lead] = LIBRARY_HEADINGS[mode] || LIBRARY_HEADINGS.heroes;
  return <>
    <span className="win-icon" key={mode} aria-hidden="true"><Icon name={icon} /></span>
    <div className="win-heading"><h1>{t(title)}</h1><p className="panel-lead">{t(lead)}</p></div>
  </>;
}

function ProjectPanel({ editor, state }) {
  const [before, after] = t('Нажми {plus} на группе, чтобы выбрать героев.').split('{plus}');
  return (
    <div className="project-panel">
      <div className="project-overview">
        <span className="eyebrow">{t('Сетка')}</span>
        <div>
          <strong>{state.groups}</strong>
          <span>{plural(state.groups, ['группа', 'группы', 'групп'], ['group', 'groups'])}</span>
          <i />
          <strong>{state.heroes}</strong>
          <span>{plural(state.heroes, ['герой', 'героя', 'героев'], ['hero', 'heroes'])}</span>
        </div>
      </div>
      <button className="create-group-card" onClick={(event) => editor.chooseGroup(event.currentTarget)}>
        <span className="create-group-icon">
          <Plus />
        </span>
        <strong>{t('Новая группа')}</strong>
        <span>{t('Герои и название')}</span>
      </button>
      <div className="canvas-guide">
        <p>
          {before}<b>+</b>{after}
        </p>
      </div>
      <div className="project-templates">
        <span className="eyebrow">{t('Шаблоны')}</span>
        <button onClick={editor.templateRoles}>
          <span className="template-icon"><Icon name="layers" /></span>
          <span>
            <strong>{t('По ролям')}</strong>
            <small>{t('Пять групп по позициям')}</small>
          </span>
          <Icon name="chevronRight" />
        </button>
        <button className="is-meta" onClick={() => editor.openMeta()}>
          <span className="template-icon"><Icon name="gauge" /></span>
          <span>
            <strong>{t('По мете')}</strong>
            <small>{t('Сильные герои позиций, STRATZ')}</small>
          </span>
          <Icon name="chevronRight" />
        </button>
        <button className="is-meta" onClick={() => editor.openMeta('mine')}>
          <span className="template-icon"><Icon name="user" /></span>
          <span>
            <strong>{t('Мои герои')}</strong>
            <small>{t('Из профиля Steam, STRATZ')}</small>
          </span>
          <Icon name="chevronRight" />
        </button>
        <button onClick={editor.templateMinimal}>
          <span className="template-icon"><Icon name="grid" /></span>
          <span>
            <strong>{t('Мой пул')}</strong>
            <small>{t('Две группы героев')}</small>
          </span>
          <Icon name="chevronRight" />
        </button>
        <button onClick={editor.quickImage}>
          <span className="template-icon"><Icon name="image" /></span>
          <span>
            <strong>{t('Из изображения')}</strong>
            <small>{t('Конвертация в ASCII')}</small>
          </span>
          <Icon name="chevronRight" />
        </button>
      </div>
      <div className="project-note">
        <kbd>Shift</kbd>
        <span>
          {t('Сохраняет пропорции')}
          <br />
          {t('при изменении размера')}
        </span>
      </div>
    </div>
  );
}

function GroupControl({ editor, state }) {
  const group = state.group;
  if (!group || state.preview || state.tool !== 'select' || state.reorderingHeroes) return null;
  // A selected group is in Dota's edit mode: the «+» is one more item of the hero list.
  const first = editLayout(group),
    empty = !group.heroIds.length,
    slot = heroAddSlot(group, first);
  return (
    <>
      {!empty && !state.resizing && group.heroIds.map((id, index) => {
        const hero = D.heroes.find((item) => item.id === id), name = hero ? heroName(hero) : t('Герой {id}', { id });
        return (
          <button
            key={`${group.id}:${index}:${id}`}
            type="button"
            className="group-remove-hero"
            aria-label={t('Удалить {hero} из группы {group}', { hero: name, group: group.name })}
            data-tooltip={t('Удалить {name}', { name })}
            style={{
              left: (group.x + first.left + (index % first.cols) * first.stepX + first.cardW) * state.zoom,
              top: (group.y + first.top + Math.floor(index / first.cols) * first.stepY) * state.zoom
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              const overlay = event.currentTarget.parentElement;
              const keyboard = event.detail === 0;
              editor.removeHero(group.id, index, id);
              if (keyboard) requestAnimationFrame(() => {
                const remaining = overlay.querySelectorAll('.group-remove-hero');
                (remaining[Math.min(index, remaining.length - 1)] || overlay.querySelector('.hero-slot-add'))?.focus({ preventScroll: true });
              });
            }}
          >
            <Icon name="close" />
          </button>
        );
      })}
      {(
        // The «+» card of Dota's edit mode, in the next hero slot; it follows the group
        // while it is resized.
        <button
          key={group.id}
          className="hero-slot-add"
          aria-label={t('Выбрать героев: {group}', { group: group.name })}
          title={t('Выбрать героев (/)')}
          style={{ left: slot.x * state.zoom, top: slot.y * state.zoom, width: slot.w * state.zoom, height: slot.h * state.zoom }}
          onClick={() => editor.openHeroPicker(group.id)}
        >
          <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 19v62M19 50h62" /></svg>
        </button>
      )}
      {state.resizing && (
        <div
          className={`resize-hint ${state.proportional ? 'locked' : ''}`}
          style={{
            left: (group.x + group.w / 2) * state.zoom,
            top: (group.y + C.visualHeight(group)) * state.zoom + 15
          }}
        >
          <kbd>Shift</kbd>
          {state.proportional ? t('Пропорции сохранены') : t('Сохранить пропорции')}
        </div>
      )}
    </>
  );
}

function RotationControl({ editor, state }) {
  const frame = state.rotationFrame;
  if (!frame || state.preview || state.tool !== 'select') return null;
  const anchor = C.rotatePoint(
    { x: frame.x + frame.w + 18 / state.zoom, y: frame.y - 18 / state.zoom },
    C.frameCenter(frame),
    frame.rotation
  );
  const left = anchor.x * state.zoom,
    top = anchor.y * state.zoom;
  const angle = Math.round(C.normalizeAngle(frame.rotation) * 10) / 10;
  return (
    <>
      <button
        className="rotation-handle"
        aria-label={t('Повернуть выделение')}
        title={t('Тяни для поворота; Shift — шаг 15°; ← → — 1°')}
        style={{ left, top }}
        onPointerDown={editor.startRotation}
        onKeyDown={(event) => {
          const delta = { ArrowLeft: -1, ArrowRight: 1, Enter: 1, ' ': 1 }[event.key];
          if (delta === undefined) return;
          event.preventDefault();
          event.stopPropagation();
          editor.rotateSelection(delta * (event.shiftKey ? 15 : 1));
        }}
      >
        <Icon name="rotateHandle" />
      </button>
      {state.rotating && (
        <output
          className={`rotation-angle ${state.rotationSnapped ? 'snapped' : ''}`}
          aria-label={t('Угол поворота')}
          style={{ left, top: top + 23 }}
        >
          {angle}°<span>{state.rotationSnapped ? t('Шаг 15°') : t('Shift — шаг 15°')}</span>
        </output>
      )}
    </>
  );
}

// The layer the eraser and «Распыление» work on (asked for on 2026-10-16): every layer, or one; picking a
// layer in the layers list while they are on chooses it too (app.mjs selectLayer).
function EraserLayer({ editor, state }) {
  const chosen = state.layers.find((layer) => layer.id === state.eraserLayer);
  return (
    <>
      <label className="field-label" htmlFor="eraserLayer">{t('Слой')}</label>
      <select id="eraserLayer" value={state.eraserLayer} onChange={(event) => editor.setEraserLayer(event.currentTarget.value)}>
        <option value="all">{t('Все слои')}</option>
        {state.layers.map((layer) => (
          <option key={layer.id} value={layer.id}>{layer.name}</option>
        ))}
      </select>
      {chosen && (!chosen.visible || chosen.locked) ? (
        <p className="hint">{t('Слой скрыт или заблокирован: его символы не стираются.')}</p>
      ) : null}
    </>
  );
}
function HeroPicker({ editor, group }) {
  const dialog = useRef(null),
    search = useRef(null),
    grid = useRef(null),
    closeTimer = useRef(null);
  const [query, setQuery] = useState(''),
    [attribute, setAttribute] = useState('any'),
    [closing, setClosing] = useState(false);
  const chosen = new Set(group.heroIds);
  const normalized = query.trim().toLowerCase();
  const heroes = D.heroes.filter(
    (hero) =>
      (attribute === 'any' || hero.attr === attribute) &&
      (`${hero.name} ${hero.aliases || ''}`.toLowerCase().includes(normalized) || String(hero.id) === normalized)
  );
  useLayoutEffect(() => {
    const trigger = document.activeElement,
      node = dialog.current;
    node.showModal();
    search.current.focus({ preventScroll: true });
    return () => {
      clearTimeout(closeTimer.current);
      node.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    grid.current.scrollTop = 0;
  }, [attribute, query]);
  function close() {
    if (closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(
      editor.closeHeroPicker,
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150
    );
  }
  return (
    <dialog
      ref={dialog}
      className={`hero-picker ${closing ? 'leaving' : ''}`}
      aria-labelledby="heroPickerTitle"
      aria-describedby="heroPickerDescription"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) {
          const b = dialog.current.getBoundingClientRect();
          if (
            event.clientX < b.left ||
            event.clientX > b.right ||
            event.clientY < b.top ||
            event.clientY > b.bottom
          )
            close();
        }
      }}
    >
      <div className="picker-heading">
        <div>
          <h2 id="heroPickerTitle">{t('Герои группы')}</h2>
          <p id="heroPickerDescription">
            <strong>{group.name}</strong><span role="status" aria-live="polite">{tn(group.heroIds.length, ['герой', 'героя', 'героев'], ['hero', 'heroes'])}</span>
          </p>
        </div>
        <button className="picker-close" aria-label={t('Закрыть выбор героев')} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <div className="picker-tools">
        <div className="picker-search">
          <Icon name="search" />
          <input
            ref={search}
            type="search"
            aria-label={t('Поиск героев')}
            placeholder={t('Имя героя или ID…')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="picker-filters" role="group" aria-label={t('Атрибут героя')}>
          {attributes.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={attribute === key}
              className={attribute === key ? 'active' : ''}
              onClick={() => setAttribute(key)}
            >
              {key !== 'any' && <AttributeIcon attribute={key} />}
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      <div className="picker-results-heading">
        <span>{normalized ? t('Результаты поиска') : t('Герои Dota 2')}</span>
        <span>{t('{count} найдено', { count: heroes.length })}</span>
        <button
          className="button secondary compact"
          disabled={!heroes.length || heroes.every((hero) => chosen.has(hero.id))}
          onClick={() => editor.selectAllHeroes(heroes.map((hero) => hero.id))}
        >
          {t('Выбрать всех героев')}
        </button>
      </div>
      <div ref={grid} className="picker-grid" tabIndex="0" aria-label={t('Герои по выбранному фильтру')}>
        {heroes.map((hero) => (
          <button
            key={hero.id}
            className={`picker-hero ${chosen.has(hero.id) ? 'chosen' : ''}`}
            aria-label={heroName(hero)}
            aria-pressed={chosen.has(hero.id)}
            onClick={() => editor.toggleHero(hero.id)}
          >
            <div className="picker-portrait">
              <img
                src={hero.thumbnail || `assets/heroes/${hero.id}.webp`}
                style={{ objectPosition: hero.thumbnailPosition }}
                alt=""
                loading="lazy"
                width="256"
                height="144"
              />
              <span className="picker-check"><Icon name={chosen.has(hero.id) ? 'check' : 'plus'} /></span>
            </div>
            <span className="picker-name">
              <AttributeIcon attribute={hero.attr} />
              <span>{heroName(hero)}</span>
            </span>
          </button>
        ))}
        {!heroes.length && (
          <div className="picker-empty">
            <Icon name="search" />
            <strong>{t('Герой не найден')}</strong>
            <p>{t('Попробуй другое имя или выбери все атрибуты.')}</p>
            <button
              className="button secondary"
              onClick={() => {
                setQuery('');
                setAttribute('any');
                search.current.focus();
              }}
            >
              {t('Сбросить фильтры')}
            </button>
          </div>
        )}
      </div>
      <div className="picker-footer">
        <button className="button secondary" disabled={!group.heroIds.length} onClick={() => { editor.closeHeroPicker(); editor.openMeta(group.id); }}>{t('По мете')}</button>
        <button className="button secondary" disabled={!group.heroIds.length} onClick={editor.clearHeroes}>{t('Очистить')}</button>
        <button className="button primary picker-done" onClick={close}>
          {t('Готово')}
        </button>
      </div>
    </dialog>
  );
}

// «Обычная или по мете?» when a group is added (scripts/app.mjs chooseGroup): beside the button that
// asked, two ways — an empty group, or the meta window for one position (MetaDialog, «group»). It grows
// out of the button with a pointer at it, its options come in one after another, it fades away when
// left (outside click, Esc); ↑ / ↓ move between the options. No motion with prefers-reduced-motion.
function GroupChoice({ editor, anchor }) {
  const menu = useRef(null), [closing, setClosing] = useState(false), [place, setPlace] = useState(null);
  const close = () => { setClosing(true); setTimeout(() => editor.closeGroupChoice(), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 140); };
  useLayoutEffect(() => {
    // Its own size: while it grows in, the box on the screen is smaller.
    const node = menu.current, box = { width: node.offsetWidth, height: node.offsetHeight };
    // Right of a button in the canvas's tool dock, else under it; inside the window.
    // On a phone the dock is a bar under the canvas: the menu stands over it.
    const dock = anchor.side && document.querySelector('.editor-toolbar')?.getBoundingClientRect();
    const side = anchor.side && !(dock?.width > dock?.height), over = anchor.side && !side;
    const left = Math.max(8, Math.min(window.innerWidth - box.width - 8, side ? anchor.right + 12 : anchor.left));
    const top = Math.max(8, Math.min(window.innerHeight - box.height - 8, side ? anchor.top - 6 : over ? anchor.top - box.height - 12 : anchor.bottom + 10));
    const middle = side ? (anchor.top + anchor.bottom) / 2 - top : (anchor.left + anchor.right) / 2 - left;
    setPlace({ left, top, side, over, middle: Math.max(18, Math.min((side ? box.height : box.width) - 18, middle)) });
    const outside = (event) => { if (!node.contains(event.target)) close(); };
    const escape = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true); };
  }, [anchor]);
  // The first option takes the focus once the menu is placed (a hidden element cannot have it).
  useEffect(() => { if (place) menu.current.querySelector('[role=menuitem]')?.focus({ preventScroll: true }); }, [!!place]);
  const move = (event) => {
    const items = [...menu.current.querySelectorAll('[role=menuitem]')], at = items.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[(next + items.length) % items.length].focus();
  };
  return <div ref={menu} className={`group-choice${place?.side ? ' is-side' : place?.over ? ' is-over' : ''}${closing ? ' is-closing' : ''}`} role="menu" aria-label={t('Какую группу добавить')} onKeyDown={move}
    style={place ? { left: place.left, top: place.top, '--pointer': `${place.middle}px` } : { visibility: 'hidden' }}>
    <span className="group-choice-pointer" aria-hidden="true"/>
    <p className="group-choice-title">{t('Новая группа героев')}</p>
    <button type="button" role="menuitem" className="group-choice-item" style={{ '--i': 0 }} onClick={() => { editor.closeGroupChoice(); editor.addGroup(); }}>
      <span className="group-choice-icon"><Icon name="groupPlus"/></span>
      <span className="group-choice-text"><strong>{t('Обычная группа')}</strong><small>{t('Пустая — героев выбираешь сам')}</small></span>
      <Icon name="chevronRight"/></button>
    <button type="button" role="menuitem" className="group-choice-item is-meta" style={{ '--i': 1 }} onClick={() => editor.openMeta('group')}>
      <span className="group-choice-icon"><img src={metaMedal} alt=""/></span>
      <span className="group-choice-text"><strong>{t('Группа по мете')}<em>STRATZ</em></strong><small>{t('Сильные герои позиции с пикрейтом и винрейтом')}</small></span>
      <Icon name="chevronRight"/></button>
  </div>;
}

export function StudioControls({ editor, panel: openPanel = null }) {
  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot);
  const [panel, setPanel] = useState(openPanel);
  // The mode panel stands beside the canvas unless it was unpinned (then it opens over it).
  const [pinned, setPinned] = useState(() => {
    try { return localStorage.getItem('gridstudio.library-docked') !== '0'; } catch { return true; }
  });
  const [optimization, setOptimization] = useState(null);
  const panelTrigger = useRef(null);
  const panelMode = useRef(null);
  const closeLibrary = () => {
    setPanel(null);
    panelTrigger.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const openModeSettings = (event) => {
      if (event.target.closest('#dockAddGroup')) {
        if (!pinned) setPanel(null);
        return;
      }
      const trigger = event.target.closest('[data-mode]');
      if (trigger) {
        panelTrigger.current = trigger;
        const sameMode = panelMode.current === trigger.dataset.mode;
        panelMode.current = trigger.dataset.mode;
        setPanel((current) => (current === 'library' && sameMode ? null : 'library'));
        if (window.matchMedia('(max-width: 900px)').matches) editor.closeSettings();
      }
    };
    document.addEventListener('click', openModeSettings);
    return () => document.removeEventListener('click', openModeSettings);
  }, [editor, pinned]);
  useLayoutEffect(() => {
    document.body.classList.toggle('library-pinned', pinned);
    try { localStorage.setItem('gridstudio.library-docked', pinned ? '1' : '0'); } catch {}
    if (window.matchMedia('(min-width: 901px)').matches) editor.fitCanvas();
    return () => document.body.classList.remove('library-pinned');
  }, [editor, pinned, panel]);
  useEffect(() => {
    if (!state.focused && window.matchMedia('(max-width: 900px)').matches) {
      setPanel(null);
      document.querySelector('#inspectorDismiss button')?.focus({ preventScroll: true });
    }
  }, [state.focused]);
  useEffect(() => {
    const closeSettingsOnEscape = (event) => {
      if (
        event.key === 'Escape' &&
        !panel &&
        !state.focused &&
        !document.querySelector('dialog[open]')
      ) {
        editor.closeSettings();
        document.getElementById('focusButton').focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', closeSettingsOnEscape);
    return () => document.removeEventListener('keydown', closeSettingsOnEscape);
  }, [editor, panel, state.focused]);
  useEffect(() => {
    document.body.classList.toggle('show-library', panel === 'library');
    const library = document.getElementById('libraryPanel');
    library.inert = panel !== 'library';
    if (panel) {
      panelTrigger.current = document.activeElement;
      const target = document.getElementById('libraryDismiss');
      target.querySelector('button')?.focus({ preventScroll: true });
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && panel && !document.querySelector('dialog[open]')) {
        setPanel(null);
        panelTrigger.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.classList.remove('show-library');
      library.inert = false;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [panel]);
  return (
    <>
      <StudioPortal targetId="libraryTitle">
        <LibraryHeading mode={state.mode} />
      </StudioPortal>
      <StudioPortal targetId="gridFilePanel">
        <GridFilePanel editor={editor} state={state} />
      </StudioPortal>
      <StudioPortal targetId="recentSymbols">
        {/* The brush's last symbols. */}
        {!!state.recentSymbols?.length && <RecentSymbols symbols={state.recentSymbols} onPick={editor.useBrushSymbol} />}
      </StudioPortal>
      <StudioPortal targetId="canvasTopTools">
        <FontWarning foreign={state.foreign} onSelect={editor.selectGlyphs} />
        {(state.canvas.w !== C.WIDTH || state.canvas.h !== C.HEIGHT) && (
          <p className="canvas-size-note canvas-size-persistent">
            {t('При изменении размеров холста в Доте появятся ползунки.')}
            {(state.canvas.w > C.WIDTH || state.canvas.h > C.HEIGHT) && (
              <span className="default-area-legend">{t('Пунктир — стандартная область 1193 × 593')}</span>
            )}
          </p>
        )}
      </StudioPortal>
      <StudioPortal targetId="zoomFields">
        <ZoomFields zoom={state.zoom} onChange={editor.setZoom} />
      </StudioPortal>
      <StudioPortal targetId="textArtHost">
        <TextArtButton editor={editor} canvas={state.canvas} />
      </StudioPortal>
      <StudioPortal targetId="asciiLibrary">
        <AsciiLibrary editor={editor} canvas={state.canvas} />
      </StudioPortal>
      <CanvasContextMenu editor={editor} state={state} />
      <StudioPortal targetId="dockLabels">
        <DockLabels />
      </StudioPortal>
      <Tooltips />
      <StudioPortal targetId="layerList">
        <LayersPanel editor={editor} layers={state.layers} />
      </StudioPortal>
      <StudioPortal targetId="libraryDismiss">
        <button className="panel-pin" aria-pressed={pinned} aria-label={pinned ? t('Открепить панель') : t('Закрепить панель')}
          data-tooltip={pinned ? t('Открепить панель') : t('Закрепить панель')} onClick={() => setPinned(value => !value)}>
          <Icon name="pin" />
        </button>
        <button className="panel-dismiss" onClick={closeLibrary} aria-label={t('Закрыть панель')}>
          <Icon name="close" />
        </button>
      </StudioPortal>
      <StudioPortal targetId="inspectorDismiss">
        <button
          className="panel-dismiss"
          onClick={() => {
            editor.closeSettings();
            document.getElementById('focusButton').focus();
          }}
        >
          {t('Закрыть')} ×
        </button>
      </StudioPortal>
      <StudioPortal targetId="projectPanel">
        <ProjectPanel editor={editor} state={state} />
      </StudioPortal>
      <StudioPortal targetId="eraserLayerField">
        <EraserLayer editor={editor} state={state} />
      </StudioPortal>
      <StudioPortal targetId="referencePanel">
        <ReferencePanel
          key={`${state.fileName}:${state.configIndex}`}
          value={state.reference}
          canvasSize={state.canvas}
          onChange={editor.setReference}
          onPreview={editor.previewReference}
          onEdit={editor.editReference}
          editing={state.referenceEditing}
        />
      </StudioPortal>
      <StudioPortal targetId="canvasNotices">
        {/* Past the frame (2026-10-16): what is outside stays in the project, dimmed on the canvas, and every
            download or publication crops it by itself; «Обрезать» deletes it from the project as well. */}
        {state.overflow.count > 0 ? (
          <div className="canvas-warning" role="status">
            <span>
              {t('За границами {w} × {h}:', { w: state.canvas.w, h: state.canvas.h })}{' '}
              <strong>{tn(state.overflow.count, ['символ', 'символа', 'символов'], ['symbol', 'symbols'])}</strong>{' '}
              {t('— в Dota их не видно, при скачивании они обрезаются сами.')}
            </span>
            <button
              onClick={editor.cropOverflow}
              disabled={!state.overflow.editable}
              title={
                state.overflow.editable
                  ? t('Удалить их и из проекта')
                  : t('Разблокируй слой для обрезки')
              }
            >
              {t('Обрезать')}
            </button>
          </div>
        ) : null}
      </StudioPortal>
      <StudioPortal targetId="canvasReactOverlay">
        <>
          <GroupControl editor={editor} state={state} />
          <RotationControl editor={editor} state={state} />
        </>
      </StudioPortal>
      <StudioPortal targetId="symbolCounter">
        <>
          {/* Past 2,000 categories Dota may lag or crash: the counter says so and offers to cut them. */}
          <span className={`category-counter${state.categories > 2000 ? ' is-heavy' : ''}`} title={state.categories > 2000 ? t('Больше 2000 категорий могут вызывать лаги и вылет Dota 2.') : undefined}>
            <Icon name={state.categories > 2000 ? 'alert' : 'check'} />
            <span>{state.categories > 2000 ? t('{count}, может лагать', { count: tn(state.categories, ['категория', 'категории', 'категорий'], ['category', 'categories']) })
              : tn(state.categories, ['категория', 'категории', 'категорий'], ['category', 'categories'])}</span>
          </span>
          <button className={`button ghost compact optimize-trigger${state.categories > 2000 ? ' is-heavy' : ''}`} disabled={!state.categories}
            onClick={() => setOptimization(editor.getDocument())}>{state.categories > 2000 ? t('Сократить') : t('Оптимизация')}</button>
        </>
      </StudioPortal>
      <EditorCatalog editor={editor}/>
      {state.picker && <HeroPicker key={state.picker.id} editor={editor} group={state.picker} />}
      {optimization && <ArtworkOptimizer editor={editor} source={optimization} onClose={() => setOptimization(null)} />}
      {state.metaDialog?.mode === 'mine' && <MyHeroesDialog editor={editor}/>}
      {state.metaDialog && state.metaDialog.mode !== 'mine' && <MetaDialog editor={editor} request={state.metaDialog}/>}
      {state.groupChoice && <GroupChoice editor={editor} anchor={state.groupChoice}/>}
      {state.drawingOpen && (
        <DrawingDialog
          editor={editor}
          reference={state.reference}
          canvasSize={state.canvas}
          recentSymbols={state.recentSymbols}
        />
      )}
    </>
  );
}
