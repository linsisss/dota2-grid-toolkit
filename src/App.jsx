import EditorTour from './EditorTour.jsx';
import GridLesson from './intro/GridLesson.jsx';
import EditorHelp from './EditorHelp.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StudioLayout } from './StudioLayout.jsx';
import { StudioControls } from './StudioControls.jsx';
import { createStudio } from '../scripts/app.mjs';
import { interfaceFontsReady, gameFontsReady } from './typography.js';
import { openWorkspaceRegistry, openWorkspace, registerActiveWorkspace, workspaceRemembered, rememberWorkspace, enterWorkspace } from '../scripts/workspaces.mjs';
import { takeShareFlag } from './publish-flag.js';
import Workspaces, { StudioHold } from './Workspaces.jsx';
import { LoadError } from './StateBlock.jsx';
import { Icon } from './Icon.jsx';
import { AccountProvider, useAccount } from './catalog/Account.jsx';
import { catalogAPI } from './catalog/api.js';
import { countVisit, track } from './site-stats.js';
import './catalog/catalog.css';
import './workspaces.css';
import C from '../scripts/core.mjs';
import { useAppMotion } from './useAppMotion.js';
import { beforeLanguage, lang as currentLanguage, t, translateMessage } from '../scripts/i18n.mjs';
import { useLanguage } from './useLanguage.js';

// Dota's Korean fallback (1.2 MB) is no longer requested here: dota-rendering asks for it the
// first time a line with Hangul is measured and announces `gridstudio:fonts` when it has loaded.
const editorFontsReady = gameFontsReady;

// useLanguage: RU / EN redraws the Studio in place; the editor is made again in the other language.
export default function App() { useAppMotion(); useLanguage(); return <AccountProvider><WorkspaceApp/></AccountProvider>; }
function WorkspaceApp() {
  useLanguage();
  const [registry, setRegistry] = useState(null), [selected, setSelected] = useState(null), [error, setError] = useState('');
  const [resumed, setResumed] = useState(false);
  const entry = useRef(null), ahead = useRef(workspaceRemembered());
  const auth = useAccount();
  useEffect(() => { let active = true; openWorkspaceRegistry().then(value => { if (active) setRegistry(value); else value.database?.close(); }).catch(e => setError(translateMessage(e.message))); return () => { active = false; }; }, []);
  useEffect(() => {
    if (!registry || auth.loading || resumed) return;
    let active = true;
    if (!entry.current) {
      const isNew = new URLSearchParams(location.search).get('new') === '1';
      entry.current = enterWorkspace(registry, auth.user).then(meta => {
        if (isNew && meta) track('editor.file', { action: 'create' }); // a blank file from the landing (?new=1)
        if (isNew && auth.user) auth.syncFiles();
        return meta;
      });
    }
    entry.current.then(meta => { if (active) setSelected(meta); })
      .catch(error => { if (active) setError(translateMessage(error.message) || t('Не удалось открыть файл.')); })
      .finally(() => { if (active) setResumed(true); });
    return () => { active = false; };
  }, [registry, auth.loading, auth.user?.id, resumed]);
  // The page view once the first screen is known — «Студия» (the file list) or a file — and again on
  // each switch between them, which happens without a reload.
  const shown = error ? 'editor' : registry && resumed ? (selected ? 'editor' : 'studio') : '';
  useEffect(() => { if (shown) countVisit(shown); }, [shown]);
  function open(meta) { rememberWorkspace({ id: meta.id, configIndex: meta.openConfigIndex }); setSelected(meta); }
  function back() { rememberWorkspace(null); setSelected(null); }
  if (error) return <main className="catalog-page page-guard"><LoadError error={error} level="h1" onRetry={() => location.reload()}><a className="catalog-button" href="./">{t('На главную')}</a></LoadError></main>;
  // The list of files keeps its menu while it loads; a file takes the whole window.
  if (!registry || !resumed) return ahead.current ? <div className="workspace-loading" role="status"><Icon name="loader" size={26}/>{t('Открываем редактор…')}</div> : <StudioHold/>;
  return selected ? <StudioFile key={selected.id} meta={selected} registry={registry} user={auth.user} onBack={back}/> : <Workspaces registry={registry} onOpen={open}/>;
}
const takeExportFlag = (id) => { try { const asked = sessionStorage.getItem('gridstudio.openExport') === id; sessionStorage.removeItem('gridstudio.openExport'); return asked; } catch { return false; } };
function StudioFile({ meta, registry, user, onBack }) {
  const lang = useLanguage();
  // { instance, lang, view }: the editor and the language it was made in. Much of its interface is
  // built once, so RU / EN makes it again over the same open file (no reading, no network): the
  // beforeLanguage hook saves and keeps the document and the view, then `reopen` (a layout effect on
  // `lang`) makes the new one in the fresh StudioLayout before the browser paints.
  const [editor, setEditor] = useState(null);
  const studio = editor?.lang === lang ? editor.instance : null;
  const reopen = useRef(null);
  const [loadingError, setLoadingError] = useState('');
  const [syncStatus, setSyncStatus] = useState(meta.account ? 'Файл в аккаунте' : 'Файл на устройстве');
  useEffect(() => { studio?.setSyncStatus(syncStatus); }, [studio, syncStatus]);
  // Read both storage copies before mounting an editable document.
  useLayoutEffect(() => {
    let instance, unregister, unsubscribe, refreshFonts, stopLanguage, kept = null;
    let active = true;
    (async () => {
      const { storage, initial } = await openWorkspace(meta, registry, catalogAPI, user, text => { if (active) setSyncStatus(text); });
      if (!active) { storage.database?.close(); return; }
      if (initial.doc && Number.isInteger(meta.openConfigIndex) && meta.openConfigIndex >= 0 && meta.openConfigIndex < initial.doc.source.configs.length && meta.openConfigIndex !== initial.doc.configIndex)
        initial.doc = C.switchConfig(initial.doc, meta.openConfigIndex);
      let lastIndex;
      const rememberLocation = () => {
        const configIndex = instance.getSnapshot().configIndex;
        if (configIndex !== lastIndex) {
          rememberWorkspace({ id: meta.id, configIndex });
          lastIndex = configIndex;
        }
      };
      const open = (start, view = null) => {
        unsubscribe?.();
        instance?.dispose();
        instance = createStudio(storage, start);
        if (view) instance.setView(view);
        rememberLocation();
        unsubscribe = instance.subscribe(rememberLocation);
        setEditor({ instance, lang: currentLanguage, view });
      };
      open(initial);
      stopLanguage = beforeLanguage(async () => {
        try { await instance.flush(); } finally {
          kept = { doc: instance.getDocument(), view: { ...instance.getView(), panel: document.body.classList.contains('show-library') ? 'library' : null } };
        }
      });
      reopen.current = () => { if (kept && active) { const { doc, view } = kept; kept = null; open({ doc, hasData: true, issue: '' }, view); } };
      unregister = registerActiveWorkspace(meta.id, { flush: () => instance.flush(), attach: user => storage.attachAccount(user) });
      const refresh = () => { if (active) instance.refresh(); };
      interfaceFontsReady.then(refresh);
      editorFontsReady.then(refresh);
      refreshFonts = refresh;
      addEventListener('gridstudio:fonts', refreshFonts);
    })().catch(() => { if (active) setLoadingError(t('Не удалось открыть редактор. Сохранённые данные не изменены. Обнови страницу.')); });
    return () => {
      active = false;
      reopen.current = null;
      if (refreshFonts) removeEventListener('gridstudio:fonts', refreshFonts);
      unsubscribe?.();
      stopLanguage?.();
      unregister?.();
      instance?.dispose();
    };
  }, []);
  useLayoutEffect(() => { reopen.current?.(); }, [lang]);
  // The kept view again once the controls are up: their first layout fits the canvas.
  useLayoutEffect(() => { if (editor?.view) editor.instance.setView(editor.view); }, [editor]);
  // /editor?new=1&grid=mine («Мои герои») or grid=meta («По мете»): the window opens with the file, once.
  useEffect(() => {
    const url = new URL(location.href), wanted = url.searchParams.get('grid');
    if (!studio || !['mine', 'meta'].includes(wanted)) return;
    url.searchParams.delete('grid'); history.replaceState(history.state, '', url);
    studio.openMeta(wanted === 'mine' ? 'mine' : null);
  }, [studio]);
  // «Скачать для Dota» on a file in the Studio: the editor's download window opens with the file, once.
  // «Скачать для Dota» in the list of files, the list being another document (src/site/StudioPage.jsx).
  const wantsExport = useRef(!!meta.openExport || takeExportFlag(meta.id));
  useEffect(() => { if (studio && wantsExport.current) { wantsExport.current = false; document.getElementById('exportButton')?.click(); } }, [studio]);
  // «Опубликовать» in «Мои публикации» (src/catalog/FirstPublication.jsx): the publishing window; a file of several grids
  // stops at the download window, where the grid is chosen.
  const wantsShare = useRef(takeShareFlag(meta.id));
  useEffect(() => {
    if (!studio || !wantsShare.current) return;
    wantsShare.current = false; document.getElementById('exportButton')?.click();
    if ((meta.gridNames?.length || meta.grids || 1) === 1) document.getElementById('shareCatalogGrid')?.click();
  }, [studio]);
  return (
    <>
      <StudioLayout key={lang} name={meta.name} onBack={async () => { try { if (studio) await studio.flush(); onBack(); } catch (error) { setSyncStatus(error.message); } }} />
      {!editor && <div className="studio-loading" role="status">{loadingError || t('Открываем проект…')}{loadingError && <button onClick={onBack}>{t('Вернуться в студию')}</button>}</div>}
      {studio && <StudioControls editor={studio} panel={editor.view?.panel} />}
      {studio && <EditorTour/>}
      {studio && <GridLesson editor={studio}/>}
      {studio && <EditorHelp editor={studio}/>}
    </>
  );
}
