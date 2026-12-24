import { useEffect } from 'react';
import { Icon, Modal } from '../catalog/Common.jsx';
import { t } from '../../scripts/i18n.mjs';
import { gridRestoreCommand } from '../catalog/api.js';
import { CUSTOMIZE_PAKS } from '../../scripts/customize-pack.mjs';
import { track } from '../site-stats.js';
import { BY_HAND, SYSTEM } from '../system.js';
import { CopyField, rich } from './ui.jsx';
import { customizeRemoveCommand } from './customize-pack.js';

// «Убрать из Dota» (2026-12-24: the most asked question of the chat — the command was only in the install
// window's last lines, and people made a new build to find it). One window for the constructor and the page,
// also at /customize?remove, so the chat can answer with a link. The command lists what is
// installed and takes away all of it or the picked parts (scripts/installer.mjs customizeRemoveScript).
export const REMOVE_LINK = new URLSearchParams(globalThis.location?.search || '').has('remove');

export function RemoveWindow({ from = 'page', onClose }) {
  useEffect(() => { track('customize.remove-help', { from }); }, []);
  const byHand = <ol>
    <li>{t('Закрой Dota 2.')}</li>
    <li>{rich(t('В Steam: Dota 2 → «Свойства» → «Установленные файлы» → «Обзор». Откроется папка {folder}.'), { folder: <code>dota 2 beta</code> })}</li>
    <li>{rich(t('В {folder} удали {files} и папку {cursor}. Файлы pak01 не трогай: это озвучка самой Dota.'), { folder: <code>{BY_HAND ? 'game/dota_russian' : 'game\\dota_russian'}</code>, files: <code>{Object.values(CUSTOMIZE_PAKS).join(', ')}</code>, cursor: <code>{BY_HAND ? 'resource/cursor' : 'resource\\cursor'}</code> })}</li>
    <li>{t('Менял шрифт — в «Установленных файлах» нажми «Проверить целостность файлов игры»: Steam вернёт шрифты Dota.')}</li>
  </ol>;
  return <Modal title={t('Убрать из Dota')} icon="trash" size="md" onClose={onClose} lead={t('Всё сразу или по частям: меню, HUD, курсор, портреты, шрифт. Собирать ничего не нужно.')}>
    <div className="custom-install cz-remove">
      {BY_HAND || SYSTEM === 'phone' ? <>{SYSTEM === 'phone' && <p className="cz-os-note">{t('Это делается на компьютере, где стоит Dota.')}</p>}{byHand}</> : <>
        <ol>
          <li>{t('Скопируй команду:')}<CopyField value={customizeRemoveCommand()} onCopy={() => track('customize.remove-copy', { what: 'all' })}/></li>
          <li>{rich(t('Открой PowerShell ({key}, набери PowerShell, {enter}), вставь команду и нажми {enter}.'), { key: <kbd>Win</kbd>, enter: <kbd>Enter</kbd> })}</li>
          <li>{rich(t('Она покажет, что стоит от GridStudio. Напиши номера того, что убрать, например 1 3, или нажми {enter}, чтобы убрать всё.'), { enter: <kbd>Enter</kbd> })}</li>
          <li>{t('Шрифты Dota вернутся сами, а язык озвучки — когда уберёшь всё. Моды с других сайтов останутся.')}</li>
        </ol>
        <details className="cz-remove-more"><summary><Icon name="chevronRight" size={14}/>{t('Убрать руками, без команды')}</summary>{byHand}</details>
        <details className="cz-remove-more"><summary><Icon name="chevronRight" size={14}/>{t('Вернуть прежнюю сетку героев')}</summary>
          <p className="catalog-muted">{t('Сетка ставится отдельно, и эта команда возвращает ту, что была до установки с сайта:')}</p>
          <CopyField value={gridRestoreCommand()} onCopy={() => track('customize.remove-copy', { what: 'grid' })}/></details>
      </>}
    </div>
  </Modal>;
}
