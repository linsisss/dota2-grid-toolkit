import { useEffect, useState } from 'react';
import Workspaces, { StudioHold } from '../Workspaces.jsx';
import { openWorkspaceRegistry, rememberWorkspace } from '../../scripts/workspaces.mjs';
import { EDITOR_PATH } from '../catalog/api.js';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { LoadError } from '../StateBlock.jsx';
import SiteShell from '../shell/SiteShell.jsx';
import { translateMessage } from '../../scripts/i18n.mjs';
import '../workspaces.css';

// «Студия» among the site's pages: the list of files. A file opens the editor, a document of its own (src/App.jsx),
// which finds it by what this tab remembers.
export const EXPORT_FLAG = 'gridstudio.openExport';
export default function StudioPage() {
  useAppMotion(); useLanguage();
  const [registry, setRegistry] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    let active = true, opened = null;
    rememberWorkspace(null);
    openWorkspaceRegistry().then((value) => { opened = value; if (active) setRegistry(value); else value.database?.close(); }, (e) => { if (active) setError(translateMessage(e.message)); });
    return () => { active = false; opened?.database?.close(); };
  }, []);
  function open(meta) {
    rememberWorkspace({ id: meta.id, configIndex: meta.openConfigIndex });
    try { if (meta.openExport) sessionStorage.setItem(EXPORT_FLAG, meta.id); } catch { /* The file opens without its download window. */ }
    location.assign(EDITOR_PATH);
  }
  if (!registry) return error ? <SiteShell here="studio" className="workspace-page"><LoadError error={error} onRetry={() => location.reload()}/></SiteShell> : <StudioHold/>;
  return <Workspaces registry={registry} onOpen={open}/>;
}
