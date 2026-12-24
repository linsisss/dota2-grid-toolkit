import { GRID_DIM, menuBackgroundPack, menuEvent } from '../../scripts/menu-background.mjs';
import { md5 } from '../../scripts/md5.mjs';
import { installCommand } from '../../scripts/installer.mjs';
import { uploadInstallPack } from '../install-pack.js';
import { lang } from '../../scripts/i18n.mjs';
import dashboard from '../../assets/dota-menu/dashboard.xml?raw';
import backgroundManager from '../../assets/dota-menu/dashboard_background_manager.xml?raw';
import lastMatchBackground from '../../assets/dota-menu/dashboard_background_last_match.xml?raw';
import home from '../../assets/dota-menu/dashboard_page_home.xml?raw';
import frontpage from '../../assets/dota-menu/frontpage_contents.css?raw';
import contents from '../../assets/dota-menu/frontpage_contents.xml?raw';
import lastmatch from '../../assets/dota-menu/frontpage_lastmatch.css?raw';
import carnivalBanner from '../../assets/dota-menu/front_page_cell_dark_carnival.xml?raw';
import seasonBanner from '../../assets/dota-menu/front_page_trove_of_terror_cell.xml?raw';
import seasonBannerStyle from '../../assets/dota-menu/front_page_trove_of_terror_cell.css?raw';
import heroPage from '../../assets/dota-menu/dashboard_page_hero_new_v2.xml?raw';
import season from '../../assets/dota-menu/event.json';
import showcase from '../../assets/dota-menu/dashboard_page_showcase.xml?raw';
import heroesPage from '../../assets/dota-menu/dashboard_page_heroes.xml?raw';
import loadingPage from '../../assets/dota-menu/loading_screen_background_image.xml?raw';
import friendMenu from '../../assets/dota-menu/friend_menu.xml?raw';
import miniShowcase from '../../assets/dota-menu/mini_showcase.xml?raw';
import pregame from '../../assets/dota-menu/dota_hud_pregame.js?raw';
import stratz from '../../assets/dota-menu/icons/stratz.svg?raw';
import dotabuff from '../../assets/dota-menu/icons/dotabuff.svg?raw';

// From a built WebM to the file the user saves: the pack (scripts/menu-background.mjs) for the
// chosen Dota folder, alone or with a PowerShell command that installs it. Shared by the builder and «Студия»
// (which keeps the WebM and packs it again in a moment instead of building).
// Dota reads pak*_dir.vpk only from the folder of a real language, the one of its audio language
// (game/dota_<language>): dota_english is never read, and invented ones (-language 123, the old
// guides' dota_123) are not since the update of 23.07.2026 (docs/customize.md). So the pack always
// goes to dota_russian, beside the Russian voice-over (pak01_dir.vpk), and the installer makes
// Russian the audio language (scripts/installer.mjs). `client` is the language of the user's Dota:
// only the steps differ — an English Dota keeps its interface, and without the Russian voice pack
// its heroes keep English voices. A key from before 1.7 ('custom', dota_123) reads as Russian.
export const FOLDERS = {
  russian: { file: 'pak02_dir.vpk', folder: 'dota_russian', client: 'russian' },
  english: { file: 'pak02_dir.vpk', folder: 'dota_russian', client: 'english' }
};
export const folderOf = (key) => FOLDERS[key] || FOLDERS.russian;
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// recipe.hero: the menu video behind the hero (default), `heroVideo` (mode 'own'; without it, the
// menu video again), or Valve's picture ('off'). recipe.event: the button to the season event
// (1.6.4; on for recipes before it), when Valve's menu still has the event of event.json.
// recipe.profile: Stratz and Dotabuff buttons in players' profiles (1.6.4; on for recipes before it).
// recipe.profileBg: the background under a profile (2026-10-29, PROFILE_BG_MODES): 'menu' (default), 'dim', 'hide'.
// widgets (2026-10-31): the main menu's widgets as widget-pack.js made them ({ made, media }), or null.
// themed (2026-11-01): «Тема меню»'s stylesheets as menu-theme-pack.js made them ({ [path]: text }), or null.
// recipe.friendsClosed (2026-11-02): the friends list closed on the home page (Dota opens it there).
// recipe.meta (2026-11-03): «Мета героев» ({ heroes, pick, bracket }, scripts/meta-widget.mjs), asking the site the page is on.
// recipe.valve (2026-11-02): Valve's panels set by hand — the chat's place, the tabs' order, the news cards' sizes and icons (menuValve).
// recipe.grid: the «Герои» page under the hero grid (1.6.4): the menu's background (default), darker
// (dim, a percent of GRID_DIM.max), or `gridVideo` (mode 'own'; without it, as in the menu).
export const SEASON_EVENT = menuEvent(dashboard, season);
const gridOption = (grid, gridVideo) => grid?.mode === 'dim' ? { page: heroesPage, dim: (grid.dim / 100) * GRID_DIM.max }
  : grid?.mode === 'own' && gridVideo ? { page: heroesPage, video: gridVideo } : null;
// news: { carnival, season } — the home page's news cards that stay (2026-10-08); `clean` (before it)
// hides both. recipe.loading (2026-10-16): Valve's loading screen ('off', the default and for recipes
// before it), the menu video ('menu') or `loadingVideo` ('own'; without it, the menu video).
// recipe.hide: top bar buttons to hide (MENU_HIDE). recipe.glass (2026-10-22): { bar, friends, news, header, showcase, party },
// how much of each panel stays, in percent (MENU_GLASS; 100, as in Dota, for recipes before it and keys they lack).
const loadingOption = (loading, loadingVideo) => loading?.mode === 'menu' || loading?.mode === 'own' ? { page: loadingPage, video: loading.mode === 'own' ? loadingVideo : null } : null;
// `video` null: no menu background of ours (the one-page customization); the pack is then null when
// nothing else in it differs from Dota.
export const packBackground = (video, { clean, news = null, hero = { mode: 'menu' }, event = true, profile = true, profileBg = 'menu', friendsClosed = false, valve = null, meta = null, widgets = null, themed = null, grid = { mode: 'menu' }, loading = { mode: 'off' }, hide = [], glass = null }, heroVideo = null, gridVideo = null, loadingVideo = null) => blobOf(menuBackgroundPack({ video, dashboard, backdrop: { manager: backgroundManager, lastMatch: lastMatchBackground }, home, frontpage, widgets, theme: themed, glass, friends: friendMenu, miniProfile: miniShowcase,
  news: clean ? { carnival: false, season: false } : { carnival: news?.carnival !== false, season: news?.season !== false },
  hero: hero?.mode === 'off' ? null : { page: heroPage, video: hero?.mode === 'own' ? heroVideo : null }, event: event ? season : null,
  profile: profile || profileBg !== 'menu' ? { page: showcase, icons: { stratz, dotabuff }, links: !!profile, bg: profileBg } : null, grid: gridOption(grid, gridVideo), loading: loadingOption(loading, loadingVideo), hide, friendsClosed: !!friendsClosed, valve, contents, banners: { carnival: carnivalBanner, season: seasonBanner, seasonStyle: seasonBannerStyle }, lastmatch,
  meta: meta ? { ...meta, origin: location.origin, page: heroesPage, pregame, logo: stratz } : null, md5 }));
const blobOf = (bytes) => bytes && new Blob([bytes], { type: 'application/octet-stream' });
// «Командой PowerShell» (and the .bat installer's 'installer' of before): the pack goes to the site and
// the command downloads exactly it (src/install-pack.js, scripts/installer.mjs backgroundScript) →
// { command, remove }; `onProgress`: the share sent. The bare pack is saved as a file → null.
export const removeCommand = () => installCommand(`${location.origin}/api/catalog/install/bg-remove${lang === 'en' ? '-en' : ''}`);
export async function downloadPack(pack, { folder, delivery, onProgress }) {
  const target = folderOf(folder);
  if (delivery !== 'command' && delivery !== 'installer') { saveFile(pack, target.file); return null; }
  return { command: await uploadInstallPack('bg', new Uint8Array(await pack.arrayBuffer()), onProgress), remove: removeCommand() };
}
