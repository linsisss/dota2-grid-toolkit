import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './catalog/Common.jsx';
import { t } from '../scripts/i18n.mjs';

const gridName = (grid) => grid?.name || t('Без названия');

export function GridFilePanel({ editor, state }) {
  const id = useId(), trigger = useRef(null), popup = useRef(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const rect = trigger.current?.getBoundingClientRect(), menu = popup.current;
      if (!rect || !menu) return;
      const width = Math.min(300, window.innerWidth - 24), top = rect.bottom + 8;
      Object.assign(menu.style, { width: `${width}px`, left: `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`,
        top: `${top}px`, maxHeight: `${Math.max(120, Math.min(380, window.innerHeight - top - 16))}px` });
    };
    position();
    popup.current.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
    popup.current.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [open]);
  function close() { popup.current.hidePopover(); trigger.current?.focus({ preventScroll: true }); }
  // The open grid's tab stays in sight when there are more than fit.
  const strip = useRef(null);
  useLayoutEffect(() => { strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [state.configIndex, state.configurations.length]);
  // The file's grids as tabs: a click opens one, a click on the open one its menu (names, deleting, other files).
  return <div className="grid-file-panel" role="group" aria-label={t('Сетки в файле')}>
    <div className="grid-tabs" ref={strip}>
      {state.configurations.map(grid => grid.index === state.configIndex
        ? <button key={grid.index} ref={trigger} id="activeGrid" className="grid-tab is-active" popoverTarget={id} aria-current="true"
          aria-label={t('Сетка в файле: {name}', { name: gridName(grid) })} aria-haspopup="dialog" aria-expanded={open}>
          <span>{gridName(grid)}</span><Icon name="chevron"/></button>
        : <button key={grid.index} className="grid-tab" title={gridName(grid)} onClick={() => editor.switchGrid(grid.index)}><span>{gridName(grid)}</span></button>)}
    </div>
    <button className="icon-button grid-tab-new" aria-label={t('Новая сетка в этом файле')} title={t('Новая сетка в этом файле')}
      onClick={editor.newGrid} disabled={state.configurations.length >= 100}><Icon name="plus"/></button>
    <div ref={popup} id={id} className="grid-file-menu" popover="auto" role="dialog" aria-label={t('Сетки в файле')}
      onToggle={event => setOpen(event.newState === 'open')} onKeyDown={event => {
        if (event.key === 'Escape') { event.stopPropagation(); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const column = ['grid-row-rename', 'grid-row-delete'].find(name => event.target.classList.contains(name)) || 'grid-row-select';
        const buttons = [...popup.current.querySelectorAll(`.${column}`)];
        const current = buttons.indexOf(event.target);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        event.preventDefault(); buttons[next]?.focus();
      }}>
      {state.configurations.map(grid => <div className="grid-file-row" key={grid.index}>
        <button className="grid-row-select" aria-current={grid.index === state.configIndex ? 'true' : undefined}
          onClick={() => { close(); editor.switchGrid(grid.index); }}>
          <span className="grid-row-check">{grid.index === state.configIndex && <Icon name="check"/>}</span>
          <span>{gridName(grid)}</span>
        </button>
        <button className="grid-row-rename" aria-label={t('Переименовать {name}', { name: gridName(grid) })}
          data-tooltip={t('Переименовать сетку')} onClick={() => { close(); editor.renameGrid(grid.index); }}><Icon name="edit"/></button>
        {state.configurations.length > 1 && <button className="grid-row-delete" aria-label={t('Удалить {name}', { name: gridName(grid) })}
          data-tooltip={t('Удалить сетку')} onClick={() => { close(); editor.deleteGrid(grid.index); }}><Icon name="trash"/></button>}
      </div>)}
      <button className="grid-file-append" onClick={() => { close(); editor.importGrids(); }}
        title={t('Загрузить один или несколько файлов и добавить их сетки к текущим')}><Icon name="import"/>{t('Добавить из файла')}</button>
    </div>
  </div>;
}
