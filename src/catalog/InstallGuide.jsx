import { useEffect, useRef, useState } from 'react';
import { STEAM_DIRECTORIES, steamConfigFolder } from '../../scripts/steam-profile.mjs';
import { BY_HAND, SYSTEM, SYSTEM_NAMES } from '../system.js';
import { findSteamAccount } from '../../scripts/steam-folder.mjs';
import { Icon, Modal, rich } from './Common.jsx';
import { EDITOR_PATH, countDownload, downloadGrid, gridInstallCommand, gridRestoreCommand } from './api.js';
import { t, translateMessage } from '../../scripts/i18n.mjs';
import VideoGuide from '../VideoGuide.jsx';
import { packOf, track } from '../site-stats.js';

// Kept while the page is open, so reopening the guide shows the same folder. Never stored. On macOS and
// Linux the folders are theirs (src/system.js).
const FOLDERS = BY_HAND ? SYSTEM : 'windows', DEFAULT_DIRECTORY = STEAM_DIRECTORIES[FOLDERS];
const remembered = { profile: '', directory: DEFAULT_DIRECTORY, account: null };

function SteamFolder() {
  const [profile, setProfile] = useState(remembered.profile), [directory, setDirectory] = useState(remembered.directory);
  const [account, setAccount] = useState(remembered.account), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const [status, setStatus] = useState(() => remembered.account ? { text: t('Код друга: {id}', { id: remembered.account.accountId }), state: 'ready' } : null);
  const request = useRef(null), [custom] = useState(() => remembered.directory !== DEFAULT_DIRECTORY);
  useEffect(() => () => request.current?.abort(), []);
  // The Steam helpers (scripts/steam-*.mjs, the server's lookup) explain in Russian: translated where a dictionary has it.
  let path = '', pathError = '';
  try { path = steamConfigFolder(account?.accountId, directory, FOLDERS); } catch (error) { pathError = translateMessage(error.message); }
  const reset = () => { request.current?.abort(); request.current = null; setBusy(false); setAccount(remembered.account = null); setCopied(false); };
  async function find(event) {
    event.preventDefault(); reset(); setStatus(null);
    const current = new AbortController(); request.current = current;
    try {
      const result = await findSteamAccount(profile, { signal: current.signal, onLookup: () => { setBusy(true); setStatus({ text: t('Ищем профиль Steam…') }); } });
      if (current.signal.aborted) return;
      remembered.account = result; remembered.profile = profile;
      setAccount(result); setStatus({ text: t('Код друга: {id}', { id: result.accountId }), state: 'ready' });
    } catch (error) { if (!current.signal.aborted) setStatus({ text: translateMessage(error.message), state: 'error' }); }
    finally { if (request.current === current) { request.current = null; setBusy(false); } }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(path); setCopied(true); }
    catch { setStatus({ text: t('Не удалось скопировать. Выдели путь и скопируй вручную.'), state: 'error' }); }
  }
  return <div className="catalog-steam">
    <form onSubmit={find} noValidate aria-busy={busy || undefined}>
      <label htmlFor="installSteamProfile">{t('Ссылка на Steam или код друга')}</label>
      <div className="catalog-steam-input"><input id="installSteamProfile" value={profile} maxLength={256} autoComplete="off" spellCheck={false}
        placeholder={t('steamcommunity.com/id/… или код друга')} aria-invalid={status?.state === 'error' || undefined} aria-describedby="installSteamStatus"
        onChange={event => { reset(); setStatus(null); setProfile(remembered.profile = event.target.value); }}/>
        <button className="catalog-button" disabled={busy || !profile.trim()}>{busy ? t('Ищем…') : t('Найти папку')}</button></div>
    </form>
    <p id="installSteamStatus" className="catalog-steam-status" data-state={status?.state} role={status?.state === 'error' ? 'alert' : 'status'} hidden={!status}>{status?.text}</p>
    <details className="catalog-steam-location" open={custom || undefined}><summary>{t('Steam установлен в другой папке')}</summary>
      <label>{t('Папка Steam')}<input value={directory} maxLength={260} spellCheck={false} placeholder={BY_HAND ? '~/Steam' : 'D:\\Steam'} aria-invalid={!!pathError || undefined}
        onChange={event => { setCopied(false); setDirectory(remembered.directory = event.target.value); }}/></label>
      {SYSTEM === 'linux' && <p className="catalog-muted">{rich(t('Steam из Flatpak: {path}'), { path: <code>~/.var/app/com.valvesoftware.Steam/.local/share/Steam</code> })}</p>}</details>
    <div className="catalog-steam-path"><code>{pathError || path}</code>
      <button type="button" className="catalog-button" disabled={!account || !!pathError} onClick={copy}><Icon name={copied ? 'check' : 'copy'}/>{copied ? t('Скопировано') : t('Скопировать')}</button></div>
    <p className="catalog-muted">{SYSTEM === 'mac' ? rich(t('В Finder: «Переход» → «Переход к папке» ({keys}) — вставь путь. Код друга — это ID аккаунта в Dota 2.'), { keys: <kbd>⇧⌘G</kbd> })
      : SYSTEM === 'linux' ? rich(t('Вставь путь в адресную строку файлового менеджера ({keys}). Код друга — это ID аккаунта в Dota 2.'), { keys: <kbd>Ctrl + L</kbd> })
      : t('Путь можно вставить в адресную строку Проводника. Код друга — это ID аккаунта в Dota 2.')}</p>
  </div>;
}

// Dota reads only hero_grid_config.json. People lose the grid to «hero_grid_config (1).json»
// (a second download) and «hero_grid_config.json.json» (renaming with hidden extensions).
export function FileNameNote() {
  return <div className="catalog-install-name">
    <p><strong>{rich(t('Имя файла должно быть ровно {file}'), { file: <code>hero_grid_config.json</code> })}</strong> {t('— Dota 2 читает только его.')}</p>
    <ul>
      <li>{rich(t('Если в «Загрузках» уже был такой файл, браузер назовёт новый {file}. Переименуй его: убери « (1)».'), { file: <code>hero_grid_config (1).json</code> })}</li>
      <li>{rich(t('Если Windows не показывает «.json» в именах, впиши при переименовании только {name}, иначе получится {file}.'), { name: <code>hero_grid_config</code>, file: <code>hero_grid_config.json.json</code> })}</li>
    </ul>
  </div>;
}

// How the grid gets into Dota: a PowerShell command (Windows, first there since the redesign of 2026-12-25) that
// puts the grid into the folder of the account signed in to Steam (server/grid-installs.mjs, scripts/installer.mjs),
// or the file with the video and the steps. The command keeps the grid on the site for a week; a download is
// counted when it is copied.
const openedInEditor = (item) => track('workshop.download', { kind: 'grid', way: 'editor', id: item.id });
const WINDOWS = /win/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || '');

function Methods({ method, onChange }) {
  const tab = (value, title, note = '', disabled = false) => <button type="button" aria-pressed={method === value} disabled={disabled} title={note || undefined} onClick={() => onChange(value)}>{title}</button>;
  return <div className="catalog-tabs install-methods" role="group" aria-label={t('Как поставить в Dota')}>
    {tab('command', t('Командой PowerShell'), WINDOWS ? '' : t('Только для Windows'), !WINDOWS)}{tab('file', t('Файлом'))}</div>;
}

function CommandSteps({ item, command }) {
  const [status, setStatus] = useState(null);
  const copy = async (text, done) => {
    try { await navigator.clipboard.writeText(text); setStatus({ text: done }); return true; }
    catch { setStatus({ text: t('Не удалось скопировать. Выдели команду и скопируй вручную.'), error: true }); return false; }
  };
  const ready = command?.text;
  return <><ol className="catalog-install is-command"><li>{t('Закрой Dota 2')}</li><li>{t('Скопируй команду, открой PowerShell, вставь и нажми Enter')}</li><li>{t('В Dota открой «Герои» и выбери сетку в «Сортировке»')}</li></ol>
    <code className="catalog-install-command" data-state={command?.error ? 'error' : ready ? 'ready' : 'busy'}>{command?.error || ready || t('Готовим команду…')}</code>
    <div className="catalog-install-copy"><button className="catalog-button primary" disabled={!ready} onClick={() => copy(ready, t('Команда скопирована: вставь её в PowerShell')).then((ok) => { if (ok) { countDownload('work', item.id); track('workshop.download', { kind: 'grid', way: 'command', id: item.id }); track('workshop.command-copy', { kind: 'grid', pack: packOf(ready) }); } })}><Icon name="copy"/>{t('Скопировать команду')}</button>
      {status && <span className="catalog-muted" role={status.error ? 'alert' : 'status'} data-state={status.error ? 'error' : 'ready'}>{status.text}</span>}</div>
    <div className="catalog-install-notes"><p>{t('Прежние сетки сохранятся копией. Команда работает 7 дней.')}</p>
      <p>{rich(t('Хочешь оставить свои сетки? {open} — она добавится к твоему файлу, и ты скачаешь всё одним JSON.'), { open: <a href={`${EDITOR_PATH}?catalog=${item.id}`} onClick={() => openedInEditor(item)}>{t('Открой эту сетку в редакторе')}</a> })}</p>
      <p>{t('Вернуть прежние сетки:')} <code className="catalog-install-command is-small">{gridRestoreCommand()}</code>
        <button type="button" className="catalog-icon" aria-label={t('Скопировать команду возврата')} onClick={() => copy(gridRestoreCommand(), t('Команда возврата скопирована'))}><Icon name="copy"/></button></p></div></>;
}

function FileSteps({ item }) {
  const file = <code>hero_grid_config.json</code>;
  return <>{item && <div className="catalog-install-get"><button className="catalog-button primary" onClick={() => { downloadGrid(item.grid); countDownload('work', item.id); track('workshop.download', { kind: 'grid', way: 'file', id: item.id }); }}><Icon name="download"/>{t('Скачать файл')}</button></div>}
    <div className="catalog-install-video"><VideoGuide/></div><ol className="catalog-install">
    <li><strong>{t('Скачай сетку.')}</strong> {rich(t('Браузер сохранит файл {file} в «Загрузки».'), { file })}
      <FileNameNote/></li>
    <li><strong>{t('Закрой Dota 2.')}</strong> {rich(t('Если в папке ниже уже есть {file}, сохрани его копию: новый файл заменит все твои сетки.'), { file })}
      <p className="catalog-muted">{rich(t('Хочешь оставить свои сетки? {open} — она добавится к твоему файлу, и ты скачаешь всё одним JSON.'), { open: item ? <a href={`${EDITOR_PATH}?catalog=${item.id}`} onClick={() => openedInEditor(item)}>{t('Открой эту сетку в редакторе')}</a> : t('Открой сетку в редакторе') })}</p></li>
    <li><strong>{t('Найди папку с настройками Dota 2.')}</strong><SteamFolder/></li>
    <li><strong>{t('Замени старый файл новым.')}</strong> {BY_HAND ? rich(t('Скопируй {file} в эту папку с заменой. Если папки cfg нет, создай её.'), { file }) : rich(t('Скопируй {file} в эту папку. Если Windows спросит про файл с таким же именем, выбери «Заменить файл в папке назначения».'), { file })}
      <p className="catalog-muted">{rich(t('В папке должен остаться один {file}. Файлы с другими именами Dota 2 не читает.'), { file })}</p></li>
    <li>{rich(t('{start}, открой «Герои» и выбери сетку в списке «Сортировка» внизу слева.'), { start: <strong>{t('Запусти Dota 2')}</strong> })}</li>
  </ol></>;
}

// Without a grid (the workshop's header) only the steps by hand.
export function InstallGuide({ item }) {
  const [method, setMethod] = useState(() => (item && WINDOWS && !BY_HAND ? 'command' : 'file')), [command, setCommand] = useState(null), asked = useRef(false);
  // Asked once, on the first choice of the command (again after a failure); switching back and forth keeps it.
  useEffect(() => {
    if (method !== 'command' || asked.current || !item) return;
    asked.current = true;
    setCommand(null);
    gridInstallCommand(item.grid).then(text => { setCommand({ text }); }, error => { asked.current = false; setCommand({ error: error.message }); });
  }, [method]);
  const system = BY_HAND && <p className="catalog-install-system">{t('У тебя {system}: команда PowerShell работает только в Windows, поэтому ставь файлом — путь к папке ниже уже для {system}.', { system: SYSTEM_NAMES[SYSTEM] })}</p>;
  if (!item) return <>{system}<FileSteps/></>;
  return <div className="catalog-install-guide">{system}<Methods method={method} onChange={setMethod}/>
    {method === 'command' ? <CommandSteps item={item} command={command}/> : <FileSteps item={item}/>}</div>;
}

// «Как установить» in the workshop's header, and a grid's «Скачать сетку» (`item`): both open the window, nothing
// is downloaded before the way is chosen there (asked for on 2026-12-26).
export function InstallButton({ item, className = 'catalog-button', icon = '' }) {
  const [open, setOpen] = useState(false), title = item ? t('Скачать сетку') : t('Как установить сетку');
  return <><button type="button" className={className} onClick={() => { setOpen(true); if (!item) track('workshop.install-help', { kind: 'grid' }); }}>{icon && <Icon name={icon}/>}{item ? title : t('Как установить')}</button>
    {open && <Modal title={title} icon="book" size="md" onClose={() => setOpen(false)}><InstallGuide item={item}/></Modal>}</>;
}
