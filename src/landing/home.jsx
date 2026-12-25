import { createRoot } from 'react-dom/client';
import Home from './Home.jsx';
import { languageReady } from '../../scripts/i18n.mjs';
import './landing.css';
import '../catalog/catalog.css';
import './home.css';
import '../site-kit.css';
import '../season/season.css';
import './winter.css';
import { startSeason } from '../../scripts/season.mjs';
import { watchErrors } from '../../scripts/community.mjs';
import { watchUpdates } from '../update-notice.js';
import { countVisit } from '../site-stats.js';
import { loadYandexAds } from '../yandex-ads.js';

countVisit('home');

// The home page (src/landing/Home.jsx); drawn once the language is settled (scripts/i18n.mjs).
languageReady(() => import('../i18n/en/common.js'), () => import('../i18n/en/catalog.js'), () => import('../i18n/en/landing.js'))
  .then(() => createRoot(document.getElementById('landing-root')).render(<Home />));
// Errors nothing caught go into the note «Сообщить о баге» copies (scripts/community.mjs).
watchErrors();
// «Вышла новая версия GridStudio», if the site was updated while the page is open.
watchUpdates();
// The New Year season (scripts/season.mjs); the page has its own big string of lights.
startSeason({ garland: false });
// Yandex's ads (src/yandex-ads.js): not in the editor or the admin panel, only on gridstudio.me.
loadYandexAds();
