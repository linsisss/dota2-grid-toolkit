import { createRoot } from 'react-dom/client';
import CustomizeApp from './CustomizeApp.jsx';
import { AccountProvider } from '../catalog/Account.jsx';
import { languageReady } from '../../scripts/i18n.mjs';
import '../../styles/site.css';
import '../../styles/game-fonts.css';
import '../catalog/catalog.css';
import './customize.css';
import '../site-kit.css';
import { SITE_SLIDES, autoSlides } from '../../scripts/slide-indicator.mjs';
import '../season/season.css';
import { startSeason } from '../../scripts/season.mjs';
import { watchErrors } from '../../scripts/community.mjs';
import { watchUpdates } from '../update-notice.js';
import { countVisit } from '../site-stats.js';
import { loadYandexAds } from '../yandex-ads.js';

countVisit(new URLSearchParams(location.search).get('tab') === 'font' ? 'font' : 'customize');
// Drawn once the language is settled (for English, with its dictionaries; scripts/i18n.mjs).
languageReady(() => import('../i18n/en/common.js'), () => import('../i18n/en/server.js'), () => import('../i18n/en/catalog.js'),
  () => import('../i18n/en/customize.js'), () => import('../i18n/en/portraits.js')).then(() => createRoot(document.getElementById('catalog-root')).render(<AccountProvider><CustomizeApp/></AccountProvider>));
autoSlides(document.body, SITE_SLIDES);
// Errors nothing caught go into the note «Сообщить о баге» copies (scripts/community.mjs).
watchErrors();
// «Вышла новая версия GridStudio», if the site was updated while the page is open.
watchUpdates();
// The New Year lights (scripts/season.mjs), December 1 – January 14.
// The constructor takes the whole window: no string of lights over it.
startSeason({ garland: false });
// Yandex's ads (src/yandex-ads.js): not in the editor or the admin panel, only on gridstudio.me.
loadYandexAds();
