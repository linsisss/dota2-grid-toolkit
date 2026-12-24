// The seventeenth in-game test (2026-11-27): users' black screen after the pick with «Мета героев». The pick screen's
// script (panorama/scripts/hud/dota_hud_pregame.vts_c) is Valve's and the widget after it; the 2.3.0 widget made a web
// panel (Steam's browser) as soon as the pick screen loaded — to read the user's settings — and kept it through the
// map's loading and the match, and it started again on a reconnect (the menu's «Герои» kept its own all the time too).
//   0-check     Valve's pick screen script and a green line «GRIDSTUDIO CHECK: OK» on the pick screen: is our file loaded?
//   1-release   the site's pack as 2.3.0 made it, «Мета героев» in «Герои» and at the pick (the reproduction);
//   2-fix       the same pack with the fix: a web panel only while it is asked (both places), the pick's not until the
//               window is opened, and the whole pick widget goes with the pick (nothing in the match, nor on a reconnect);
//   3-no-web    the pick screen's script only: the fixed widget without any web panel (if 2 is still black);
//   4-valve     the pick screen's script only: Valve's alone, written by our compiler (if 3 is still black too).
// (First take, the same day: 1 and 2 had the pick screen's script only — the owner looked for the tab in «Герои». Third
// take: the owner saw no tab at the pick with 2-fix either, so 0-check, and 2-fix and 3-no-web put an error of the widget
// on the screen in red. Fourth: 2-fix showed nothing at the pick, not even an error — the fix had asked Game.GetState() to
// know the pick was over; now only Valve's classes, as test 14, and 0-check shows the state and the classes.)
//   node scripts/make-widget-test-17.mjs <out.zip>
import { writeFileSync, readFileSync } from 'node:fs';
import { buildZip } from './zip.mjs';
import { md5 } from './md5.mjs';
import { buildVPK } from './vpk.mjs';
import { newScript } from './panorama-laco.mjs';
import { META_CATCH, META_SCRIPT, metaSettings, metaWidgetScript, pregameScript, PREGAME_SCRIPT } from './meta-widget.mjs';
import { readVPK } from './vpk.mjs';
import { readResource } from './panorama-laco.mjs';
import { menuBackgroundPack } from './menu-background.mjs';

const out = process.argv[2] || 'gridstudio-widget-test-17.zip';
const origin = 'https://gridstudio.me';
const valve = readFileSync(new URL('../assets/dota-menu/dota_hud_pregame.js', import.meta.url), 'utf8');
const old = await import(new URL('../../runtime-releases/2.3.0-2dd2b1f/scripts/meta-widget.mjs', import.meta.url));
const oldPack = await import(new URL('../../runtime-releases/2.3.0-2dd2b1f/scripts/menu-background.mjs', import.meta.url));
const read = (file) => readFileSync(new URL(`../assets/dota-menu/${file}`, import.meta.url), 'utf8');
// The site's pack: the menu as Valve's, «Мета героев» on both places with the defaults.
const sitePack = (build, settings) => build({ video: null, dashboard: read('dashboard.xml'), md5,
  meta: { ...settings({ heroes: true, pick: true }), origin, page: read('dashboard_page_heroes.xml'), pregame: valve, logo: read('icons/stratz.svg') } });

// The widget with its requests answered «no connection» at once, no web panel made.
const SET_URL = "netPanel().SetURL( C.api + '/w/' + current.kind + '?' + current.query + ( current.query ? '&' : '' ) + 't=' + mine );";
const noWeb = (script) => {
  if (!script.includes(SET_URL)) throw new Error('В скрипте меты не нашлось запроса веб-панели.');
  return script.replace(SET_URL, "later( 0.2, function () { if ( current && current.round === mine ) finish( null, 'off' ); } );");
};
const options = { origin, bracket: 'all', lang: 'ru' };
// A line on the screen, ASCII: green for 0-check, red with the error for the widget.
const line = (text, color) => `try { var gsLine = $.CreatePanel( 'Label', $.GetContextPanel(), 'GSTestLine' ); gsLine.text = ${text}; gsLine.style.color = '${color}'; gsLine.style.fontSize = '26px'; gsLine.style.horizontalAlign = 'center'; gsLine.style.marginTop = '130px'; } catch ( e2 ) { $.Msg( 'GridStudio test: ' + e2 ); }`;
const loud = (script) => {
  if (!script.includes(META_CATCH)) throw new Error('В скрипте меты нет catch.');
  return script.replace(META_CATCH, `catch ( e ) { $.Msg( 'GridStudio meta failed: ' + e ); ${line("'GridStudio meta failed: ' + e", '#ff5050')} }`);
};
const valveText = valve.replace(/\n\/\/# sourceMappingURL=.*$/m, '').trimEnd();
// 0-check: the line says what the pick screen's script sees, twice a second: the game's state and Valve's classes on the screen.
const CHECK = `${valveText}

$.Msg( 'GridStudio check: the pick screen script is ours' );
${line("'GRIDSTUDIO CHECK: OK'", '#50ff70')}
( function ()
{
	var ctx = $.GetContextPanel(), names = [ 'StrategyVersusTransition', 'VersusVisible', 'VersusOutro', 'MapLoading', 'MapLoadingOutro' ], last = '';
	var tick = function ()
	{
		var state = '?', strategy = '?', on = [];
		try { state = Game.GetState(); } catch ( e ) { state = 'error'; }
		try { strategy = DOTA_GameState.DOTA_GAMERULES_STATE_STRATEGY_TIME; } catch ( e ) { strategy = 'error'; }
		try { on = names.filter( function ( name ) { return ctx.BHasClass( name ); } ); } catch ( e ) {}
		var text = 'GRIDSTUDIO CHECK: OK | state ' + state + ' (strategy ' + strategy + ') | ' + ( on.length ? on.join( ' ' ) : 'no classes' );
		if ( text !== last ) { last = text; $.Msg( text ); var shown = ctx.FindChildTraverse( 'GSTestLine' ); if ( shown ) shown.text = text; }
		$.Schedule( 0.5, tick );
	};
	tick();
} )();
`;
// The site's pack with its two scripts made loud.
const loudPack = (bytes) => {
  const vpk = readVPK(bytes), list = Array.isArray(vpk) ? vpk : Array.isArray(vpk.files) ? vpk.files : Object.entries(vpk.files || vpk).map(([path, data]) => ({ path, data }));
  return buildVPK(list.map((file) => {
    if (file.path !== PREGAME_SCRIPT && file.path !== META_SCRIPT) return file;
    const text = new TextDecoder().decode(readResource(file.data).blocks.find(([name]) => name === 'DATA')[1]);
    return { path: file.path, data: newScript(file.path, loud(text)) };
  }), { version: 2, md5 });
};
const pack = (data) => buildVPK([{ path: PREGAME_SCRIPT, data }], { version: 2, md5 });
const parts = [
  ['0-check', pack(newScript(PREGAME_SCRIPT, CHECK))],
  ['1-release', sitePack(oldPack.menuBackgroundPack, old.metaSettings)],
  ['2-fix', loudPack(sitePack(menuBackgroundPack, (value) => metaSettings(value, { pick: true })))],
  ['3-no-web', pack(newScript(PREGAME_SCRIPT, `${valveText}\n\n${loud(noWeb(metaWidgetScript({ ...options, where: 'pick' })))}`))],
  ['4-valve', pack(newScript(PREGAME_SCRIPT, valve))]
];
const README = `Тест 17 GridStudio — ${new Date().toISOString().slice(0, 10)}: чёрный экран после пика с «Метой героев»

Ставь по одной: Dota закрыта, папку game из папки теста — в "dota 2 beta" с заменой, запусти Dota.
Сначала 0-check: на выборе героя (лобби с ботами) сверху по центру должна быть зелёная надпись GRIDSTUDIO CHECK: OK | state … | …
Сфоткай её на пике, на экране versus и на загрузке карты — там видно, что видит скрипт.
Её нет — значит, Dota не берёт наш файл экрана выбора: проверь, что pak02_dir.vpk лежит в game\dota_russian, и напиши, какие ещё моды стоят (d2pfx и др.).
1-release и 2-fix — полный пак с сайта с «Метой героев»: вкладка «МЕТА» у левого края на странице «Герои» (так видно, что пак встал) и на выборе героя.
Остальное меню — как в обычной Dota (фон, виджеты и прочее из твоего пака на время теста пропадут).
3-no-web и 4-valve — только экран выбора героя: в «Героях» вкладки у них нет, это нормально.
Проверка: лобби с ботами или обычная игра — выбрать героя и дождаться начала матча (экран versus, загрузка карты, сам матч).

1-release — как сейчас в релизе 2.3.0. Должен повториться чёрный экран (если он у тебя бывает).
2-fix — исправление. Открой «МЕТА» в «Героях», потом найди игру. На пике открой вкладку «МЕТА» и любого героя, дождись матча.
   Ещё раз — не открывая вкладку на пике. Если матч начался нормально — выйди из игры (disconnect) и переподключись.
   Если виджет на пике сломается — сверху будет красная надпись GridStudio meta failed: … — сфоткай её.
   В консоли (параметр запуска -console) 2-fix пишет «GridStudio meta: pick», «GridStudio meta: ready» и «…the pick is over…».
3-no-web — только если в 2-fix всё равно чёрный экран: виджет на пике без веб-панели (окно напишет «Нет связи с GridStudio»).
4-valve — только если и в 3-no-web чёрный экран: чистый скрипт Valve, собранный нами.

Напиши по каждой папке: чёрный экран или нормально (и в какой момент чернеет: versus, загрузка, сам матч).
После теста верни своё командой с сайта или удали game\\dota_russian\\pak02_dir.vpk.
`;
const readme = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(README.replace(/\n/g, '\r\n'))]);
const entries = parts.map(([dir, data]) => ({ name: `${dir}/game/dota_russian/pak02_dir.vpk`, data }));
const zip = await buildZip([...entries, { name: 'ПРОЧТИ.txt', data: readme }]);
writeFileSync(out, new Uint8Array(await zip.arrayBuffer()));
console.log(`${out}: ${entries.map((e) => `${e.name.split('/')[0]} ${(e.data.length / 1024).toFixed(1)} КБ`).join(', ')}`);
