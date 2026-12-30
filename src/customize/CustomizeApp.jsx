import { Suspense, lazy, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import SiteShell, { ShellTop } from '../shell/SiteShell.jsx';
import { CATALOG_PATH } from '../catalog/api.js';
import { useLanguage } from '../useLanguage.js';
import { useAppMotion } from '../useAppMotion.js';
import { t } from '../../scripts/i18n.mjs';
import { useAccount } from '../catalog/Account.jsx';
import SendToPC from '../SendToPC.jsx';
import CustomizePage from './CustomizePage.jsx';
import { lookMedia } from '../../scripts/customize-look.mjs';
import { applyLook, keepPrevious, lookFiles, namedMedia, openClean, readLink, storedLook, writeLink } from './look-state.js';
import { pruneMedia } from './look-store.js';
import { freshenLookItem, openLookItem, saveLookItem } from '../studio-looks.js';
import './customize.css';
import './look.css';

// The constructor (src/constructor/, the owner's variant B, 2026-10-31), the default since 2026-11-02, on phones and in
// narrow windows too since 2026-12-26 (the owner: «сделай совместимость с телефонами»); ?app=a gets the page before it.
const loadConstructor = () => import('../constructor/ConstructorPage.jsx'), ConstructorPage = lazy(loadConstructor);

// /background: «Твоя Dota», one page for everything about Dota but grids and guides (CustomizePage.jsx,
// 2026-10-17). It was three tools on one entry — the menu background, ?tab=font the font, ?tab=interface the
// interface — and their addresses open their sections now. Ready backgrounds are in the workshop («Фоны»),
// where an old ?tab=gallery link goes.
// What the address asked for as the page was opened (in the site's one frame, src/site/, that happens many times):
// ?background=<id>: the workshop's «Использовать» opens that background in «Фон меню»; the parameter is
// dropped once read, so a reload starts clean.
// ?item=<id>: a «Студия» background opened for changes (the address keeps it, so a reload reopens it).
// ?look=<id>: a «Студия» «Оформление» opened (2026-10-22): it replaces the page's state (the one before is
// kept for «Вернуть как было»), the page saves into it from then on, and the parameter is dropped.
// ?only: from a page made for search: just what the address names, the earlier build is put aside (openClean).
const itemId = (id) => (/^[a-f0-9-]{36}$/.test(id || '') ? id : null);
function asked() {
  const query = new URLSearchParams(location.search), id = Number(query.get('background'));
  return { item: itemId(query.get('item')), look: itemId(query.get('look')), linked: Number.isInteger(id) && id > 0 ? id : 0,
    from: query.get('from'), gallery: query.get('tab') === 'gallery', wanted: query.get('app') !== 'a', only: query.has('only') };
}

export { rich, Segmented, Field, CopyField, InstallWindow } from './ui.jsx';

export default function CustomizeApp() {
  useAppMotion();
  // RU / EN redraws the page in place (its files and settings stay).
  const [{ item: ITEM, look: LOOK, linked: LINKED, from: FROM, gallery: GALLERY, wanted, only }] = useState(asked);
  const lang = useLanguage(), constructor = wanted, ONLY = only && !LOOK && !ITEM;
  // A «Студия» background opened by itself is not saved into the «Оформление» the page was saving into.
  useState(() => { if (ITEM && !LOOK) writeLink(null); });
  useEffect(() => { if (GALLERY) location.replace(`${CATALOG_PATH}?backgrounds`); }, []);
  const [preset, setPreset] = useState(() => LINKED ? { id: LINKED } : null);
  // A document in place of the page's state (look-state.js applyLook): the page is taken away, the sections'
  // keys are written, and it is mounted again (`generation`), so each section reads them its usual way.
  const auth = useAccount(), [generation, setGeneration] = useState(0), [hold, setHold] = useState(!!LOOK || ONLY), [notice, setNotice] = useState(null), [openError, setOpenError] = useState('');
  const missingFiles = async (look) => Object.keys(lookMedia(look)).length > Object.keys(await lookFiles(look)).length;
  async function replace(look, { files = {}, link = null, name = '', from = 'item', before = null, beforeLink = null } = {}) {
    if (before) await keepPrevious(before, beforeLink);
    flushSync(() => { setHold(true); setPreset(null); });
    let applied = look;
    try { applied = await applyLook(look, { files }); writeLink(link); }
    finally { setGeneration((value) => value + 1); setHold(false); }
    setNotice({ from, name, undo: !!before, missing: await missingFiles(applied).catch(() => false) });
  }
  // The user's files nothing names any more leave this browser (a minute in, once a visit; look-store.js).
  useEffect(() => { const timer = setTimeout(() => pruneMedia(namedMedia()), 60_000); return () => clearTimeout(timer); }, []);
  useEffect(() => {
    if (!LOOK || auth?.loading) return;
    (async () => {
      try {
        // A background video built before 22.10.2026 in it gives way to its source (src/studio-rebuild.js), or is
        // kept with a note when this browser has no source.
        const opened = await openLookItem(LOOK, auth?.user?.id || null);
        const { record, old } = await freshenLookItem(opened, auth?.user?.id || null).catch(() => ({ record: opened, old: false }));
        await keepPrevious(await storedLook(), readLink());
        await applyLook(record.look);
        writeLink({ id: record.id, name: record.name });
        setNotice({ from: FROM === 'background' ? 'background' : 'item', name: record.name, undo: true, missing: await missingFiles(record.look).catch(() => false), old });
      } catch (problem) { setOpenError(problem.message); }
      const url = new URL(location.href); url.searchParams.delete('look'); url.searchParams.delete('from'); history.replaceState(history.state, '', url);
      setGeneration((value) => value + 1); setHold(false);
    })();
  }, [auth?.loading]);
  useEffect(() => {
    if (!ONLY) return;
    (async () => {
      const aside = await openClean(saveLookItem).catch(() => false);
      // Dropped once done: a reload must not clear what was made here since.
      const url = new URL(location.href); url.searchParams.delete('only'); history.replaceState(history.state, '', url);
      if (aside) setNotice({ from: 'search', name: '', undo: true, missing: false });
      setHold(false);
    })();
  }, []);
  useEffect(() => { document.title = t('Кастомизация Dota 2: свой фон, HUD, курсор и шрифт — GridStudio'); }, [lang, constructor]);
  useEffect(() => {
    if (!LINKED) return;
    const url = new URL(location.href); url.searchParams.delete('background'); history.replaceState(history.state, '', url);
  }, []);
  if (GALLERY) return null;
  if (constructor) return <SiteShell here="customize" whole><div className="catalog-page custom-app cz-app kz-app">
    {hold ? <main className="kz-holding"><p className="custom-hint" role="status">{ONLY ? t('Открываем конструктор…') : t('Открываем оформление…')}</p></main>
      : <Suspense fallback={<main className="kz-holding"><p className="custom-hint" role="status">{t('Открываем конструктор…')}</p></main>}>
        <ConstructorPage key={generation} preset={preset} studioItem={generation ? null : ITEM} onRemove={() => setPreset(null)} replace={replace} notice={notice} onNotice={setNotice} openError={openError}/>
      </Suspense>}
  </div></SiteShell>;
  return <SiteShell here="customize" rail className="cz-page">
    <ShellTop><h1 className="cz-title">{t('Оформление Dota')}</h1></ShellTop>
    <div className="custom-app cz-app">
      <SendToPC code={LINKED ? `b${LINKED}` : undefined} text={t('Всё собирается и ставится на компьютере. Пришлём ссылку в Telegram — открой её на ПК.')}/>
      {hold ? <div className="cz-work cz-holding"><p className="custom-hint" role="status">{t('Открываем оформление…')}</p></div>
        : <CustomizePage key={generation} preset={preset} studioItem={generation ? null : ITEM} onRemove={() => setPreset(null)} replace={replace} notice={notice} onNotice={setNotice} openError={openError}/>}
    </div>
  </SiteShell>;
}
// Before the page is drawn inside the frame: the constructor's own code with it (src/site/routes.js).
export const prepare = () => loadConstructor();
