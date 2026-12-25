import { createRoot } from 'react-dom/client';
import DotadleApp from './DotadleApp.jsx';
import { languageReady } from '../../scripts/i18n.mjs';
import '../../styles/site.css';
import '../catalog/catalog.css';
import './dotadle.css';
import '../site-kit.css';
import '../season/season.css';
import { startSeason } from '../../scripts/season.mjs';
import { watchErrors } from '../../scripts/community.mjs';
import { watchUpdates } from '../update-notice.js';
import { countVisit } from '../site-stats.js';
import { loadYandexAds } from '../yandex-ads.js';

countVisit('dotadle');
// Dotadle (src/dotadle/DotadleApp.jsx). Drawn once the language is settled (scripts/i18n.mjs).
languageReady(() => import('../i18n/en/common.js'), () => import('../i18n/en/server.js'), () => import('../i18n/en/catalog.js'),
  () => import('../i18n/en/dotadle.js')).then(() => createRoot(document.getElementById('catalog-root')).render(<DotadleApp/>));
// Errors nothing caught go into the note «Сообщить о баге» copies (scripts/community.mjs).
watchErrors();
// «Вышла новая версия GridStudio», if the site was updated while the page is open.
watchUpdates();
// The New Year lights (scripts/season.mjs), December 1 – January 14.
startSeason();
// Yandex's ads (src/yandex-ads.js): not in the editor or the admin panel, only on gridstudio.me.
loadYandexAds();
