import { useEffect, useRef, useState } from 'react';
import { listBackgrounds } from '../../scripts/background-library.mjs';
import { openWorkspaceRegistry, rememberWorkspace } from '../../scripts/workspaces.mjs';
import { BADGES } from '../../scripts/profile-badges.mjs';
import { useGridGround } from '../grid-ground.js';
import { useGridPictures } from '../WorkspacePreview.jsx';
import { ago } from '../guides/GuideParts.jsx';
import { SHARE_FLAG } from '../publish-flag.js';
import { BadgeWord } from './BadgeWord.jsx';
import { Icon } from './Common.jsx';
import { CUSTOMIZE_PATH, EDITOR_PATH, STUDIO_PATH } from './api.js';
import { t } from '../../scripts/i18n.mjs';
import './work.css';

// «Мои публикации» before the first one: what is ready in «Студия», each a click away from being sent, and what the likes
// bring. `kind`: which list it stands in, so its own files go first.
function GridPicture({ item }) {
  const box = useRef(null), ground = useGridGround(), { grids, start } = useGridPictures(item, box), url = grids[Math.min(start, grids.length - 1)]?.url;
  return <span className="ready-picture" ref={box} style={{ background: ground || undefined }}>{url && <img src={url} alt="" decoding="async"/>}</span>;
}
function Poster({ blob }) {
  const [url, setURL] = useState('');
  useEffect(() => { if (!(blob instanceof Blob)) return undefined; const made = URL.createObjectURL(blob); setURL(made); return () => URL.revokeObjectURL(made); }, [blob]);
  return <span className="ready-picture">{url && <img src={url} alt=""/>}</span>;
}
function publishGrid(item) {
  rememberWorkspace({ id: item.id });
  try { sessionStorage.setItem(SHARE_FLAG, item.id); } catch { /* The file opens without its publishing window. */ }
  location.assign(EDITOR_PATH);
}
export default function FirstPublication({ kind, auth }) {
  const [files, setFiles] = useState(null), account = auth.user?.id || null;
  useEffect(() => {
    let active = true;
    (async () => {
      const mine = (item) => !item.account || item.account === account, registry = await openWorkspaceRegistry().catch(() => null);
      const grids = registry ? (await registry.list().catch(() => [])).filter((item) => mine(item) && !item.archived && !item.gone).map((item) => ({ kind: 'grids', item })) : [];
      registry?.database?.close();
      const backgrounds = (await listBackgrounds().catch(() => [])).filter((item) => mine(item) && !item.published && item.video instanceof Blob).map((item) => ({ kind: 'backgrounds', item }));
      const newest = (list) => list.sort((a, b) => b.item.updated - a.item.updated), own = kind === 'backgrounds' ? backgrounds : grids, other = kind === 'backgrounds' ? grids : backgrounds;
      if (active) setFiles([...newest(own).slice(0, 3), ...newest(other).slice(0, 2)].slice(0, 4));
    })();
    return () => { active = false; };
  }, [account, kind]);
  if (!files) return null;
  return <div className="follows">
    <p className="first-lead">{files.length ? t('Ты ещё ничего не публиковал. Выбери файл из Студии, и после проверки его увидят все.') : t('Ты ещё ничего не публиковал. Сделай сетку или фон, и после проверки их увидят все.')}</p>
    {files.length ? <section><div className="row-head"><h2>{t('Готово в Студии')}</h2><a href={STUDIO_PATH}>{t('Открыть Студию')}</a></div>
      <ul className="ready-list">{files.map(({ kind: type, item }, i) => <li key={`${type}:${item.id}`}>{type === 'grids' ? <GridPicture item={item}/> : <Poster blob={item.poster}/>}
        <p><b>{item.name}</b><small>{t(type === 'grids' ? 'Сетка, изменена {when}' : 'Фон, изменён {when}', { when: ago(item.updated) })}</small></p>
        {type === 'grids' ? <button type="button" className={`catalog-button${i ? '' : ' primary'}`} onClick={() => publishGrid(item)}><Icon name="upload"/>{t('Опубликовать')}</button>
          : <a className={`catalog-button${i ? '' : ' primary'}`} href={`${CUSTOMIZE_PATH}?item=${item.id}`}><Icon name="upload"/>{t('Опубликовать')}</a>}</li>)}</ul></section>
      : <div className="catalog-actions"><a className={`catalog-button${kind === 'backgrounds' ? '' : ' primary'}`} href={`${EDITOR_PATH}?new=1`}><Icon name="grid"/>{t('Создать сетку')}</a>
        <a className={`catalog-button${kind === 'backgrounds' ? ' primary' : ''}`} href={CUSTOMIZE_PATH}><Icon name="image"/>{t('Собрать фон')}</a></div>}
    <aside className="first-badges"><span>{BADGES.filter((badge) => badge.likes && badge.likes <= 500).map((badge) => <BadgeWord key={badge.id} badge={badge} size={30}/>)}</span><p>{t('Когда работы соберут 100 и 500 лайков, у ника появятся такие значки.')}</p></aside>
  </div>;
}
