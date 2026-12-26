import { lazy, Suspense, useState } from 'react';
import { Icon } from './Common.jsx';
import { lessonDone } from '../intro/lessons.js';
import { t } from '../../scripts/i18n.mjs';

// «Как поменять героев» under a grid: how to change it for oneself (src/intro/ChangeLesson.jsx). Only from its button: a
// visitor who came by a link sees the grid itself (the owner's word of 2026-12-26).
const ChangeLesson = lazy(() => import('../intro/ChangeLesson.jsx'));
const NAME = 'change';
export default function ChangeHeroes({ onEdit, onInstall }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="catalog-button work-how" onClick={() => setOpen(true)}><Icon name="help"/>{t('Как поменять героев')}</button>
    {open && <Suspense fallback={null}><ChangeLesson onEdit={onEdit} onInstall={onInstall} onClose={() => { lessonDone(NAME); setOpen(false); }}/></Suspense>}</>;
}
