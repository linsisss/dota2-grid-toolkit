import { useEffect, useRef, useState } from 'react';
import StudioStart from './StudioStart.jsx';
import { normalizeCatalogGrid } from '../scripts/catalog-document.mjs';
import SiteShell, { ShellGroup, ShellItem, ShellTop } from './shell/SiteShell.jsx';
import { useAccount } from './catalog/Account.jsx';
import { Icon, Modal, Notice, rich } from './catalog/Common.jsx';
import WorkspacePreview, { LastGridPicture } from './WorkspacePreview.jsx';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH } from './catalog/api.js';
import { createProjectStorage } from '../scripts/project-storage.mjs';
import { readGridFiles } from '../scripts/grid-import.mjs';
import C from '../scripts/core.mjs';
import { APP_VERSION } from '../scripts/version.mjs';
import { cloudWorkspaceId, SPACE_REQUEST_BYTES } from '../scripts/workspaces.mjs';
import { deleteBackground, listBackgrounds, staleBuilt, updateBackground } from '../scripts/background-library.mjs';
import { OLD_VIDEO, refreshBackground } from './studio-rebuild.js';
import { dropRecipe, publicationStatus, pullRecipes, pushRecipe, remotePoster } from './studio-backgrounds.js';
import { duplicateLookItem, lookFromBackground, lookPosterURL, removeLookItem, renameLookItem, syncLooks } from './studio-looks.js';
import { LOOK_PARTS } from '../scripts/customize-look.mjs';
import { t, tn, locale, translateMessage } from '../scripts/i18n.mjs';
import { BackgroundSteps } from './customize/BackgroundSteps.jsx';
import { packOf, track } from './site-stats.js';

// What the studio lists: everything, hero grids (files), menu backgrounds or «Оформление» (the whole of
// /background, 2026-10-22). ?show=backgrounds / ?show=looks opens on them (the page links there after saving).
const SHOWS = [['all', 'Все файлы', 'files'], ['grids', 'Мои сетки', 'grid'], ['backgrounds', 'Мои фоны', 'image'], ['looks', 'Моё оформление', 'palette']];
const initialShow = () => { const value = new URLSearchParams(location.search).get('show'); return SHOWS.some(([id]) => id === value) ? value : 'all'; };
const seconds = (value) => t('{value} с', { value: (Math.round(value * 10) / 10).toLocaleString(locale) });
// Rebuilt with no file to choose: every video in it (the menu's and the pages' own) is from the workshop.
const fromWorkshop = (recipe) => [recipe.source, recipe.hero?.mode === 'own' && recipe.hero.source, recipe.grid?.mode === 'own' && recipe.grid.source, recipe.loading?.mode === 'own' && recipe.loading.source].filter(Boolean).every((source) => source.kind === 'workshop');
// «5 минут назад» for the last week, then the date.
function ago(time) {
  const minutes = Math.round((Date.now() - time) / 60000), hours = Math.round(minutes / 60), days = Math.round(hours / 24);
  if (minutes < 1) return t('только что');
  if (days > 7) return new Date(time).toLocaleDateString(locale);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  return minutes < 60 ? relative.format(-minutes, 'minute') : hours < 24 ? relative.format(-hours, 'hour') : relative.format(-days, 'day');
}
const When = ({ time }) => <time dateTime={new Date(time).toISOString()} title={new Date(time).toLocaleString(locale)}>{ago(time)}</time>;

// The rest of what can be done with a file: `items` [icon, words, action (a function), tone].
function FileMenu({ name, items, disabled }) {
  const [open, setOpen] = useState(false), box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    box.current.querySelector('[role=menuitem]')?.focus({ preventScroll: true });
    const away = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const keys = (event) => {
    if (!open) return;
    if (event.key === 'Escape') { setOpen(false); box.current.querySelector('button').focus(); return; }
    const all = [...box.current.querySelectorAll('[role=menuitem]')], at = all.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); all[(next + all.length) % all.length].focus();
  };
  return <div className="file-menu" ref={box} onKeyDown={keys}>
    <button className="catalog-icon" aria-label={t('Действия с файлом {name}', { name })} title={t('Ещё')} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen((value) => !value)}><Icon name="more"/></button>
    {open && <div className="file-menu-list" role="menu">{items.filter(Boolean).map(([icon, label, act, tone]) =>
      <button key={label} role="menuitem" className={tone ? `is-${tone}` : undefined} onClick={() => { setOpen(false); act(); }}><Icon name={icon}/>{label}</button>)}</div>}
  </div>;
}

// A menu background in the studio (docs/customize.md «Фоны в студии»): its poster, the video
// while the pointer is on it (when this browser has it), a download in one click. Without the
// video here (built on another device) it can be built again in the builder.
// The workshop submission's status on the card; a rejection shows its reason.
const PUBLICATION = { pending: ['На проверке', 'is-pending'], approved: ['В мастерской', 'is-approved'], rejected: ['Отклонён', 'is-rejected'], hidden: ['Скрыт модератором', 'is-rejected'] };
function Publication({ status }) {
  const [key, tone] = PUBLICATION[status?.status] || [];
  if (!key) return null;
  const label = t(key), text = status.reason ? `${label}: ${status.reason}` : label;
  return status.status === 'approved' ? <a className={`workspace-publication ${tone}`} href={`${CATALOG_PATH}?backgrounds`} title={t('Открыть мастерскую')}>{text}</a>
    : <span className={`workspace-publication ${tone}`} title={text}>{text}</span>;
}
// A PowerShell command to copy (a background saved «Командой PowerShell», customize/background-pack.js).
function CommandCopy({ text, small = false }) {
  const [copied, setCopied] = useState(false);
  return <div className="workspace-command"><code className={`catalog-install-command${small ? ' is-small' : ''}`}>{text}</code>
    <button type="button" className="catalog-icon" aria-label={t('Скопировать команду')} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* It stays visible to copy by hand. */ }
    }}><Icon name={copied ? 'check' : 'copy'}/></button></div>;
}
function BackgroundFile({ item, status, disabled, onDownload, onRename, onDelete, onLook }) {
  const [poster, setPoster] = useState(''), video = useRef(null), clip = useRef('');
  useEffect(() => {
    if (item.cloud || !(item.poster instanceof Blob)) { setPoster(item.cloud && item.poster ? remotePoster(item.id) : ''); return; }
    const url = URL.createObjectURL(item.poster); setPoster(url);
    return () => URL.revokeObjectURL(url);
  }, [item.id, item.updated, item.cloud]);
  useEffect(() => () => { if (clip.current) URL.revokeObjectURL(clip.current); }, [item.id]);
  const play = () => { const node = video.current; if (!node || !(item.video instanceof Blob)) return; if (!clip.current) { clip.current = URL.createObjectURL(item.video); node.src = clip.current; } node.play().catch(() => {}); };
  const stop = () => video.current?.pause();
  const href = `${CUSTOMIZE_PATH}?item=${item.id}`, here = item.video instanceof Blob;
  return <article className="workspace-file workspace-background" onPointerEnter={play} onPointerLeave={stop}>
    <a className="workspace-background-picture" href={href} aria-label={t('Изменить фон {name}', { name: item.name })}>{poster ? <img src={poster} alt=""/> : <span className="workspace-file-empty"><Icon name="brush"/></span>}<video ref={video} muted loop playsInline onPlaying={(event) => event.currentTarget.classList.add('is-playing')}/></a>
    <span className="file-kind">{t('Фон')}</span>
    <div className="workspace-file-row"><div className="workspace-file-info"><a href={href}><h2>{item.name}</h2></a>
      <p>{t('Фон меню')}, {item.recipe.aspect}{item.seconds ? `, ${seconds(item.seconds)}` : ''}, <When time={item.updated}/></p>
      <Publication status={status}/>
      {!here && <p>{item.cloud ? t('Настройки в аккаунте, видео нет в этом браузере') : t('Видео нет в этом браузере')}</p>}
      {here && staleBuilt(item) && <p title={t('Видео собрано до исправления плавности: при скачивании фон соберётся заново')}>{t('При скачивании соберётся заново')}</p>}
      {item.gone && <p className="workspace-file-gone" title={t('Копия из этого браузера не сохраняется в аккаунт. Создай из неё копию, если она нужна, или убери файл в архив.')}><Icon name="alert" size={14}/>{t('Удалён в аккаунте на другом устройстве')}</p>}</div>
      <div className="workspace-file-actions">
        {here ? <button className="catalog-icon" aria-label={t('Скачать {name}', { name: item.name })} title={t('Скачать для Dota')} disabled={disabled} onClick={onDownload}><Icon name="download"/></button>
          : <a className="catalog-icon" href={href} aria-label={fromWorkshop(item.recipe) ? t('Собрать заново') : t('Выбрать файл и собрать')} title={fromWorkshop(item.recipe) ? t('Собрать заново') : t('Выбрать файл и собрать')}><Icon name="replay"/></a>}
        <FileMenu name={item.name} disabled={disabled} items={[['palette', t('Открыть как оформление'), onLook], ['edit', t('Переименовать'), onRename], ['trash', t('Удалить'), onDelete, 'danger']]}/>
      </div></div>
  </article>;
}

// An «Оформление» in the studio (src/studio-looks.js): the menu as it will look (the poster) and what it changes.
const PART_NAMES = Object.fromEntries(LOOK_PARTS);
function LookFile({ item, disabled, onRename, onCopy, onDelete }) {
  const [poster, setPoster] = useState('');
  useEffect(() => {
    if (item.cloud || !(item.poster instanceof Blob)) { setPoster(item.cloud && item.poster ? lookPosterURL(item.id) : ''); return undefined; }
    const url = URL.createObjectURL(item.poster); setPoster(url);
    return () => URL.revokeObjectURL(url);
  }, [item.id, item.updated, item.cloud]);
  const href = `${CUSTOMIZE_PATH}?look=${item.id}`, parts = item.parts || [];
  return <article className="workspace-file workspace-background workspace-look">
    <a className="workspace-background-picture" href={href} aria-label={t('Открыть оформление {name}', { name: item.name })}>{poster ? <img src={poster} alt=""/> : <span className="workspace-file-empty"><Icon name="template"/></span>}</a>
    <span className="file-kind">{t('Оформление')}</span>
    <div className="workspace-file-row"><div className="workspace-file-info"><a href={href}><h2>{item.name}</h2></a>
      <p title={parts.map((id) => t(PART_NAMES[id] || id)).join(', ')}>{parts.length ? t('Изменений: {count}', { count: parts.length }) : t('Как в Dota')}, <When time={item.updated}/></p></div>
      <div className="workspace-file-actions">
        <a className="catalog-icon" href={href} aria-label={t('Открыть оформление {name}', { name: item.name })} title={t('Открыть')}><Icon name="edit"/></a>
        <FileMenu name={item.name} disabled={disabled} items={[['text', t('Переименовать'), onRename], ['copy', t('Создать копию'), onCopy], ['trash', t('Удалить'), onDelete, 'danger']]}/>
      </div></div>
  </article>;
}

// What can be made: the row of tiles, and on phones the menu of the round button.
const CREATE = (onGrid) => [
  ['grid', t('Сетка героев'), t('Пустая, начни с нуля'), { onClick: onGrid }],
  ['shuffle', t('Готовая сетка'), t('Возьми из Мастерской'), { href: CATALOG_PATH }],
  ['image', t('Фон меню'), t('Картинка, GIF или видео'), { href: CUSTOMIZE_PATH }],
  ['palette', t('Оформление Dota'), t('Кнопки, HUD, курсор'), { href: CUSTOMIZE_PATH }]
];
function CreateItem({ item: [icon, name, note, { href, onClick }], disabled = false, ...rest }) {
  const inner = <><i><Icon name={icon}/></i><span><b>{name}</b><small>{note}</small></span></>;
  return href ? <a {...rest} href={href}>{inner}</a> : <button type="button" {...rest} disabled={disabled} onClick={onClick}>{inner}</button>;
}
function CreateMenu({ disabled, onGrid }) {
  const [open, setOpen] = useState(false), box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className="workspace-create" ref={box}>
    <button className="workspace-create-button" disabled={disabled} aria-label={t('Создать')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Icon name="plus"/></button>
    {open && <div className="workspace-create-menu" role="menu">{CREATE(() => { setOpen(false); onGrid(); }).map((item) => <CreateItem key={item[1]} item={item} role="menuitem"/>)}</div>}
  </div>;
}

// The Studio while its files are being read: the menu and the empty places.
export const StudioHold = () => <SiteShell here="studio" className="workspace-page"><ShellTop><h1 className="workspace-hold-title">{t('Студия')}</h1></ShellTop>
  <div className="workspace-files is-loading" role="status" aria-label={t('Открываем файлы…')}>{[0, 1, 2].map((i) => <div className="file-skeleton" key={i} aria-hidden="true"><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></div>)}</div></SiteShell>;

export default function Workspaces({ registry, onOpen }) {
  const auth = useAccount();
  const [items, setItems] = useState([]), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [settled, setSettled] = useState(false), [error, setError] = useState('');
  // How to install a background just downloaded: its command («Командой PowerShell») or, for the file, its folder.
  const [handed, setHanded] = useState(null), [sending, setSending] = useState(null);
  // A background built again before its download (src/studio-rebuild.js): { stage, share }; `oldVideo` — it went out as it was.
  const [rebuilding, setRebuilding] = useState(null), [oldVideo, setOldVideo] = useState(false);
  const [query, setQuery] = useState(''), [archive, setArchive] = useState(false), [rename, setRename] = useState(null), [name, setName] = useState('');
  const [backgrounds, setBackgrounds] = useState([]), [show, setShow] = useState(initialShow), [removing, setRemoving] = useState(null), [statuses, setStatuses] = useState({});
  const [looks, setLooks] = useState([]);
  // «Оформление» items: this browser's and the account's, synced the way backgrounds are (src/studio-looks.js).
  async function loadLooks() {
    const { items: list, error: problem } = await syncLooks(auth.user?.id || null);
    setLooks(list);
    if (problem) setError((now) => now || t('{message} Оформление из этого браузера доступно.', { message: translateMessage(problem) }));
  }
  // Backgrounds: this browser's (the account's or a guest's), merged with the account's recipes. A
  // guest's backgrounds join the account that signs in here; one synced before and gone from the
  // server was deleted on another device; a newer recipe from elsewhere replaces this one and, if
  // the settings changed, drops the stale video.
  async function loadBackgrounds() {
    const mine = (record) => !record.account || record.account === auth.user?.id;
    let local = (await listBackgrounds().catch(() => [])).filter(mine), cloud = [];
    setBackgrounds(local);
    if (auth.user) {
      try {
        const remote = await pullRecipes();
        for (const record of local) {
          const copy = remote.find((row) => row.id === record.id);
          if (copy?.published && !record.published) await updateBackground(record.id, { published: copy.published });
          if (!record.synced) { const saved = await pushRecipe(record); await updateBackground(record.id, { account: auth.user.id, synced: true, updated: saved.updated }); }
          else if (!copy) await deleteBackground(record.id);
          else if (copy.updated > record.updated) {
            const same = JSON.stringify(copy.recipe) === JSON.stringify(record.recipe);
            await updateBackground(record.id, { name: copy.name, recipe: copy.recipe, updated: copy.updated, ...(same ? {} : { video: null, seconds: 0 }) });
          }
        }
        local = (await listBackgrounds()).filter(mine);
        cloud = remote.filter((row) => !local.some((record) => record.id === row.id)).map((row) => ({ ...row, account: auth.user.id, cloud: true }));
      } catch (e) { setError(t('{message} Фоны из этого браузера доступны.', { message: translateMessage(e.message) })); }
    }
    const all = [...local, ...cloud];
    setBackgrounds(all);
    // Moderation results of published backgrounds (a few requests; a missing one shows nothing).
    const published = all.filter((item) => item.published);
    const results = await Promise.allSettled(published.map((item) => publicationStatus(item.published)));
    setStatuses(Object.fromEntries(published.map((item, index) => [item.id, results[index].status === 'fulfilled' ? results[index].value : null])));
  }
  // The list shows this browser's files at once; the account's list and backgrounds join after.
  // A row is written only when the account copy changed something, so cards keep their pictures.
  async function refresh() {
    setError('');
    setItems(await registry.list());
    setLoading(false);
    if (auth.user) {
      try {
        const result = await catalogAPI(`/spaces?archived=${archive ? '1' : '0'}`);
        const local = await registry.list();
        let changed = false;
        for (const row of result.items) {
          const old = local.find(item => cloudWorkspaceId(item) === row.id && item.account === row.account);
          const next = { ...row, ...(old || {}), id: old?.id || row.id, cloudId: row.id, account: row.account,
            name: old?.dirty ? old.name : row.name, preview: old?.dirty ? old.preview : row.preview,
            gridNames: row.gridNames ?? old?.gridNames, configIndex: row.configIndex ?? old?.configIndex,
            updated: Math.max(row.updated, old?.updated || 0), archived: !!row.archived, cloudRevision: old?.cloudRevision || 0, remoteRevision: row.revision, gone: false };
          if (old && ['name', 'updated', 'archived', 'remoteRevision', 'configIndex'].every((key) => old[key] === next[key]) && !old.gone && JSON.stringify(old.gridNames) === JSON.stringify(next.gridNames)) continue;
          await registry.put(next); changed = true;
        }
        if (changed) setItems(await registry.list());
      } catch (e) { setError(t('{message} Локальные файлы доступны.', { message: translateMessage(e.message) })); }
    }
    await loadBackgrounds();
    await loadLooks();
    setSettled(true);
  }
  useEffect(() => { if (!auth.loading) refresh().catch(e => { setError(translateMessage(e.message)); setLoading(false); setSettled(true); }); }, [auth.user?.id, auth.loading, auth.fileSync.revision, archive]);
  async function run(action) { setBusy(true); setError(''); try { await action(); if (auth.user) await auth.syncFiles(); await refresh(); } catch (e) { setError(translateMessage(e.message)); } finally { setBusy(false); } }
  async function read(meta) {
    const storage = await createProjectStorage(C.importProject, APP_VERSION, meta.id);
    try {
      const initial = await storage.load();
      // A file deleted in the account on another device (gone): this browser's copy is all there is.
      const remote = async () => {
        try { return (await catalogAPI(`/spaces/${cloudWorkspaceId(meta)}`)).document; }
        catch (e) {
          if (e.status !== 404) throw e;
          await registry.update(meta.id, { gone: true }).catch(() => {});
          if (initial.doc) return initial.doc;
          throw new Error(t('Этот файл удалён в аккаунте на другом устройстве, а в этом браузере его копии нет.'));
        }
      };
      if (meta.account && !meta.dirty && !meta.gone) return await remote();
      if (initial.doc) return initial.doc;
      if (meta.account && !meta.gone) return await remote();
      throw new Error(initial.issue || t('В файле нет сохранённого проекта.'));
    }
    finally { storage.database?.close(); }
  }
  async function copy(meta) {
    const doc = await read(meta), account = auth.user?.id || null;
    const created = await registry.create(t('{name} — копия', { name: meta.name.slice(0, 88) }), doc, account);
    if (account) {
      const saved = await catalogAPI(`/spaces/${created.id}`, { method: 'PUT', body: { account, name: created.name, revision: 0, document: doc }, maxBytes: SPACE_REQUEST_BYTES });
      await registry.update(created.id, { cloudRevision: saved.revision, dirty: false, pendingUpload: false });
    }
    track('editor.file', { action: 'duplicate' });
    onOpen(await registry.get(created.id));
  }
  async function changeName(event) {
    event.preventDefault(); if (!name.trim()) return;
    if (rename.look || rename.parts) return run(async () => { await renameLookItem(rename, name.trim(), auth.user?.id || null); setRename(null); });
    if (rename.recipe) return run(async () => {
      const next = { ...rename, name: name.trim().slice(0, 100), updated: Date.now() };
      if (!rename.cloud) await updateBackground(rename.id, { name: next.name, updated: next.updated, synced: false });
      if (auth.user && next.account === auth.user.id) { const saved = await pushRecipe(next); if (!rename.cloud) await updateBackground(rename.id, { synced: true, updated: saved.updated }); }
      setRename(null);
    });
    await run(async () => {
      if (rename.account) {
        const remote = rename.dirty ? null : await catalogAPI(`/spaces/${cloudWorkspaceId(rename)}`);
        const doc = remote?.document || await read(rename);
        const result = await catalogAPI(`/spaces/${cloudWorkspaceId(rename)}`, { method: 'PUT', body: { account: rename.account, revision: remote?.revision || rename.cloudRevision || 0, name: name.trim(), document: doc }, maxBytes: SPACE_REQUEST_BYTES });
        // Keep the local content revision unchanged until the server copy is hydrated.
        await registry.update(rename.id, { name: name.trim(), cloudRevision: rename.dirty ? result.revision : rename.cloudRevision, dirty: false });
      } else await registry.update(rename.id, { name: name.trim() });
      setRename(null);
    });
  }
  // Account sync runs in the background (the sidebar says so); only a file being uploaded right
  // now keeps its buttons until the upload ends.
  const working = busy;
  const uploading = (item) => auth.fileSync.busy && !!item.pendingUpload;
  const matches = (value) => value.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  const visible = items.filter(item => (!item.account || item.account === auth.user?.id) && !!item.archived === archive && matches(item.name));
  const incoming = new URLSearchParams(location.search).has('catalog');
  const newGrid = () => run(async () => { const item = await registry.create(t('Без названия'), C.demoDocument('blank'), auth.user?.id || null); track('editor.file', { action: 'create' }); onOpen(item); });
  // A grid of the workshop as a file of one's own.
  const copyWork = (work) => run(async () => { const { grid, title } = await catalogAPI(`/works/${work.id}`); const item = await registry.create(title.slice(0, 100), C.importDota(normalizeCatalogGrid(grid).grid), auth.user?.id || null);
    track('editor.file', { action: 'create' }); track('editor.import', { kind: 'workshop' }); onOpen(item); });
  const openFile = (item) => { track('editor.file', { action: 'open' }); onOpen(item); };
  // The archive holds grid files only; the studio mixes both, newest first.
  const entries = [...(archive || !['backgrounds', 'looks'].includes(show) ? visible : []).map(item => ({ kind: 'grid', item })),
    ...(!archive && ['all', 'backgrounds'].includes(show) ? backgrounds.filter(item => matches(item.name)) : []).map(item => ({ kind: 'background', item })),
    ...(!archive && ['all', 'looks'].includes(show) ? looks.filter(item => matches(item.name)) : []).map(item => ({ kind: 'look', item }))]
    .sort((a, b) => b.item.updated - a.item.updated);
  const choose = (value) => { const url = new URL(location.href); if (value === 'all') url.searchParams.delete('show'); else url.searchParams.set('show', value); history.replaceState(history.state, '', url); setShow(value); };
  async function download(item) {
    const { downloadPack, packBackground, folderOf } = await import('./customize/background-pack.js');
    const bytes = async (blob) => (blob instanceof Blob ? new Uint8Array(await blob.arrayBuffer()) : null);
    // Videos built before the fix of 22.10.2026 are jerky in Dota: built again from their source first, when it is here.
    setOldVideo(false);
    if (staleBuilt(item)) {
      try { const fresh = await refreshBackground(item, { onProgress: (stage, share) => setRebuilding({ stage, share }) }); item = fresh.record; setOldVideo(fresh.old); }
      finally { setRebuilding(null); }
    }
    let given;
    // «Тема меню» of the recipe (2026-11-01): made again from Dota's current styles.
    try {
      const themed = item.recipe.theme ? (await import('./customize/menu-theme-pack.js').then(({ menuTheme }) => menuTheme(item.recipe.theme))).files : null;
      given = await downloadPack(packBackground(await bytes(item.video), { ...item.recipe, themed }, await bytes(item.heroVideo), await bytes(item.gridVideo), await bytes(item.loadingVideo)), { ...item.recipe, onProgress: setSending });
    }
    finally { setSending(null); }
    // A «Студия» background built again: a file saved, or a command made (its pack id links the installer's report).
    if (given?.command) track('customize.build-done', { delivery: 'command', parts: ['bg'], pack: packOf(given.command) });
    else track('customize.download', {});
    // The install window after every download: the command, or the steps by hand for the file.
    setHanded(given || { target: folderOf(item.recipe.folder) });
  }
  const toArchive = (item) => run(async () => {
    let revision = item.cloudRevision;
    if (item.account && !item.gone) { if (item.dirty) throw new Error(t('Сначала открой файл для синхронизации или создай его копию.')); const base = item.remoteRevision || item.cloudRevision; const result = await catalogAPI(`/spaces/${cloudWorkspaceId(item)}`, { method: 'PATCH', body: { revision: base, archived: !archive } }); if (item.cloudRevision === base) revision = result.revision; }
    await registry.update(item.id, { archived: !archive, cloudRevision: revision });
  });
  const gridsOf = (item) => item.gridNames?.length || item.grids || 1;
  // The download window of the editor (its steps, the command for Windows): the file opens on it.
  const exportGrid = (item, index) => openFile({ ...item, openConfigIndex: index, openExport: true });
  const importFiles = (event) => {
    const files = Array.from(event.target.files || []); event.target.value = ''; if (!files.length) return;
    run(async () => { const imported = await readGridFiles(files); for (const file of imported) await registry.create(file.name.replace(/\.json$/i, '').slice(0, 100), file.doc, auth.user?.id || null);
      for (const kind of new Set(imported.map(file => (file.project ? 'project' : 'json')))) track('editor.import', { kind }); });
  };
  // Where the files are: the account keeps them, or this browser alone does.
  const kept = auth.user ? auth.fileSync.error ? null : auth.fileSync.busy ? <span className="files-saved is-busy" role="status"><Icon name="loader"/>{t('Сохраняем в аккаунт…')}</span> : <span className="files-saved" role="status"><Icon name="check"/>{t('Сохранено в аккаунте')}</span>
    : <span className="files-saved is-local">{t('Файлы только в этом браузере')}<button className="catalog-link" onClick={() => auth.requestLogin()}>{t('Привязать к аккаунту')}</button></span>;
  const own = items.filter((item) => !item.account || item.account === auth.user?.id), active = own.filter((item) => !item.archived);
  const totals = { grids: active.length, backgrounds: backgrounds.length, looks: looks.length, all: active.length + backgrounds.length + looks.length };
  // Nothing made yet, here or in the account: what can be made in place of an empty list.
  const none = !archive && !query && show === 'all' && !totals.all && !own.length, starting = none && settled;
  // «Открыть в редакторе» of the workshop with no file to add the grid to: it becomes the first one, nothing is asked.
  const taken = useRef(false);
  useEffect(() => {
    const url = new URL(location.href), id = url.searchParams.get('catalog');
    if (!starting || !id || url.searchParams.has('manage') || taken.current) return;
    taken.current = true; url.searchParams.delete('catalog'); history.replaceState(history.state, '', url); copyWork({ id });
  }, [starting]);
  // The grid file worked on last, on top of the list it belongs to.
  const last = !archive && !query && ['all', 'grids'].includes(show) && !loading ? [...active].sort((a, b) => b.updated - a.updated)[0] : null;
  const pick = (value) => { setArchive(false); choose(value); };
  const title = archive ? t('Архив') : t(SHOWS.find(([id]) => id === show)[1]);
  const note = archive ? t('Файлы, убранные из студии. Их можно вернуть.')
    : show === 'backgrounds' ? (auth.user ? t('Готовое видео хранится в этом браузере, настройки — в аккаунте: на другом устройстве фон собирается заново.') : t('Фоны хранятся в этом браузере. Войди, чтобы настройки фонов были и на других устройствах.'))
    : show === 'looks' ? (auth.user ? t('Всё оформление Dota целиком. Настройки и картинки курсора — в аккаунте; свои видео и шрифты остаются в этом браузере.') : t('Всё оформление Dota целиком. Хранится в этом браузере — войди, чтобы оно было и на других устройствах.')) : '';
  const gridCard = (item) => { const locked = working || uploading(item); return <article className="workspace-file" key={item.id}>
    <WorkspacePreview item={item} disabled={archive || locked} onOpen={index => openFile({ ...item, openConfigIndex: index })}/>
    <div className="workspace-file-row"><div className="workspace-file-info"><button disabled={archive || locked} onClick={() => openFile(item)}><h2>{item.name}</h2></button>
      <p>{gridsOf(item) > 1 && `${t('{count} в файле', { count: tn(gridsOf(item), ['сетка', 'сетки', 'сеток'], ['grid', 'grids']) })}, `}<When time={item.updated}/></p>
      {item.gone && <p className="workspace-file-gone" title={t('Копия из этого браузера не сохраняется в аккаунт. Создай из неё копию, если она нужна, или убери файл в архив.')}><Icon name="alert" size={14}/>{t('Удалён в аккаунте на другом устройстве')}</p>}</div>
      <div className="workspace-file-actions">{archive
        ? <button className="catalog-icon" aria-label={t('Восстановить {name}', { name: item.name })} title={t('Вернуть из архива')} disabled={locked} onClick={() => toArchive(item)}><Icon name="replay"/></button>
        : <><button className="catalog-icon" aria-label={t('Скачать {name}', { name: item.name })} title={t('Скачать для Dota')} disabled={locked} onClick={() => exportGrid(item)}><Icon name="download"/></button>
          <FileMenu name={item.name} disabled={locked} items={[['edit', t('Переименовать'), () => { setRename(item); setName(item.name); }], ['copy', t('Создать копию'), () => run(() => copy(item))], ['archive', t('В архив'), () => toArchive(item)]]}/></>}</div></div>
  </article>; };
  const empty = (query ? ['Ничего не найдено', 'Попробуй другое название.'] : archive ? ['В архиве пока пусто', 'Здесь можно восстановить файлы, убранные из рабочего списка.']
    : show === 'backgrounds' ? ['Здесь будут твои фоны', 'Собери фон главного меню — после сборки он сохранится здесь, и скачать его снова можно будет в один клик.']
    : show === 'looks' ? ['Здесь будет твоё оформление', 'Настрой фоны, кнопки, HUD, курсор и шрифт на странице «Оформление Dota» и нажми «Сохранить в Студию».']
    : show === 'grids' ? ['Создай первую сетку', 'Начни с пустой сетки или импортируй свой JSON. Вход не обязателен.']
    : ['Создай первый файл', 'Начни с пустой сетки, импортируй свой JSON или собери фон главного меню. Вход не обязателен.']).map((text) => t(text));
  return <SiteShell here="studio" className="workspace-page">
    <ShellTop>
      <h1 className="workspace-phone-title">{t('Студия')}</h1>
      <label className="catalog-search workspace-search"><Icon name="search"/><input type="search" placeholder={t('Название файла')} aria-label={t('Поиск файлов')} value={query} onChange={e => setQuery(e.target.value)}/></label>
      <label className="catalog-button workspace-import"><Icon name="upload"/><span>{t('Импорт файла')}</span><input type="file" accept=".json,application/json" multiple className="catalog-file" disabled={working} onChange={importFiles}/></label>
      <CreateMenu disabled={working} onGrid={newGrid}/>
    </ShellTop>
    <ShellGroup title={t('Файлы')}>
      {SHOWS.map(([id, label, icon]) => <ShellItem key={id} icon={icon} label={t(label)} count={totals[id]} active={!archive && show === id} onClick={() => pick(id)}/>)}
      <ShellItem icon="archive" label={t('Архив')} active={archive} onClick={() => setArchive(true)}/>
    </ShellGroup>
      <div className="catalog-tabs workspace-chips" role="group" aria-label={t('Что показать')}>{SHOWS.map(([id, label]) => <button key={id} aria-pressed={!archive && show === id} onClick={() => pick(id)}>{t(label)}{totals[id] > 0 && <small>{totals[id]}</small>}</button>)}<button aria-pressed={archive} onClick={() => setArchive(true)}>{t('Архив')}</button></div>
      {!archive && !query && !none && <div className="create-tiles">{CREATE(newGrid).map((item) => <CreateItem key={item[1]} item={item} disabled={working}/>)}</div>}
      {incoming && (!starting || !taken.current) && <Notice>{t('Выбери файл, в который добавить сетку из мастерской, или создай новый.')}</Notice>}
      {rebuilding && <p className="catalog-muted workspace-sending" role="status">{rebuilding.stage === 'build' ? t('Пересобираем фон, чтобы он не дёргался в Dota… {percent}%', { percent: Math.round(rebuilding.share * 100) }) : t('Загружаем исходный файл фона…')}</p>}
      {oldVideo && <Notice>{t(OLD_VIDEO)}.</Notice>}
      {sending !== null && <p className="catalog-muted workspace-sending" role="status">{t('Отправляем фон на GridStudio… {percent}%', { percent: Math.round(sending * 100) })}</p>}
      {error && <Notice error report>{error}</Notice>}
      {auth.fileSync.error && <Notice error report>{auth.fileSync.error}<button className="catalog-link" disabled={working} onClick={() => auth.syncFiles()}>{t('Повторить сохранение')}</button></Notice>}
      {last && <section className="last-file" aria-label={t('Последний файл')}>
        <div className="last-file-text"><p>{t('Последний файл')}</p><h2>{last.name}</h2>
          <p>{gridsOf(last) > 1 && `${t('{count} в файле', { count: tn(gridsOf(last), ['сетка', 'сетки', 'сеток'], ['grid', 'grids']) })}, `}<When time={last.updated}/></p>
          <div><button className="catalog-button primary" disabled={working || uploading(last)} onClick={() => openFile(last)}><Icon name="edit"/>{t('Продолжить')}</button>
            <button className="catalog-button" disabled={working || uploading(last)} onClick={() => exportGrid(last)}><Icon name="download"/>{t('Скачать для Dota')}</button></div></div>
        <LastGridPicture key={last.id} item={last}/>
      </section>}
      {starting ? <><h1 className="start-title">{t('Что сделаем?')}</h1><StudioStart disabled={working} onGrid={newGrid} onCopy={copyWork}/></> : <>
      <header className="files-heading"><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{kept}</header>
      {loading || none ? <div className="workspace-files" role="status" aria-label={t('Открываем файлы…')}>{[0, 1, 2].map((i) => <div className="file-skeleton" key={i} aria-hidden="true"><i className="skeleton"/><i className="skeleton"/><i className="skeleton"/></div>)}</div> : entries.length ? <section className="workspace-files" key={archive ? 'archive' : show} aria-label={title}>{entries.map(({ kind, item }) => kind === 'grid' ? gridCard(item)
        : kind === 'look' ? <LookFile key={item.id} item={item} disabled={working} onRename={() => { setRename(item); setName(item.name); }} onDelete={() => setRemoving(item)}
          onCopy={() => run(async () => { await duplicateLookItem(item, t('{name} — копия', { name: item.name.slice(0, 88) }), auth.user?.id || null); track('customize.look', { action: 'duplicate' }); })}/>
        : <BackgroundFile key={item.id} item={item} status={statuses[item.id]} disabled={working} onDownload={() => run(() => download(item))} onRename={() => { setRename(item); setName(item.name); }} onDelete={() => setRemoving(item)}
          onLook={() => run(async () => { const record = await lookFromBackground(item, auth.user?.id || null); track('customize.look', { action: 'from-background' }); location.href = `${CUSTOMIZE_PATH}?look=${record.id}&from=background`; })}/>)}</section>
        : <section className="workspace-empty"><Icon name={archive ? 'archive' : show === 'backgrounds' ? 'image' : show === 'looks' ? 'palette' : 'grid'}/><h2>{empty[0]}</h2><p>{empty[1]}</p></section>}</>}
    {handed && <Modal title={t('Как установить фон')} icon="download" onClose={() => setHanded(null)}><div className="catalog-confirm workspace-install">
      {handed.command ? <><p>{t('Фон сохранён на GridStudio на 7 дней — команда скачает именно его, ничего искать не нужно.')} {rich(t('Открой PowerShell ({key}, набери PowerShell, {enter}), вставь команду и нажми {enter}.'), { key: <kbd>Win</kbd>, enter: <kbd>Enter</kbd> })}</p>
        <CommandCopy text={handed.command}/>
        <p className="catalog-muted">{t('Убрать фон — вставь в PowerShell:')}</p><CommandCopy text={handed.remove} small/></>
        : <BackgroundSteps target={handed.target}/>}
    </div></Modal>}{rename && <Modal title={rename.parts ? t('Название оформления') : rename.recipe ? t('Название фона') : t('Имя файла')} icon="edit" onClose={() => setRename(null)}><form className="catalog-login-flow" onSubmit={changeName}><label>{t('Название')}<input value={name} maxLength={100} autoFocus onChange={e => setName(e.target.value)} required/></label><button className="catalog-button primary" disabled={working || !name.trim()}>{t('Сохранить')}</button>{error && <Notice error>{error}</Notice>}</form></Modal>}
    {removing && <Modal title={removing.parts ? t('Удалить оформление?') : t('Удалить фон?')} icon="trash" tone="danger" onClose={() => setRemoving(null)}><div className="catalog-confirm"><p>{t(removing.account ? '«{name}» исчезнет из студии на всех устройствах.' : '«{name}» исчезнет из студии.', { name: removing.name })} {t('Файлы, которые ты уже скачал, останутся.')}</p>
      <div className="catalog-actions"><button className="catalog-button" onClick={() => setRemoving(null)}>{t('Оставить')}</button><button className="catalog-button danger" disabled={working} onClick={() => run(async () => {
        if (removing.parts) { await removeLookItem(removing, auth.user?.id || null); setRemoving(null); return; }
        if (!removing.cloud) await deleteBackground(removing.id);
        if (auth.user && removing.account === auth.user.id && (removing.synced || removing.cloud)) await dropRecipe(removing.id);
        setRemoving(null);
      })}>{t('Удалить')}</button></div></div></Modal>}
  </SiteShell>;
}
