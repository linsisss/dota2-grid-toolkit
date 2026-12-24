/* Grid Studio: one canvas, one document, one history for all three workflows. */
import C from './core.mjs';
import { APP_VERSION } from './version.mjs';
import { t, plural, tn, locale, lang, translateMessage } from './i18n.mjs';
import { placeTextArt } from './text-art.mjs';
import { saveIndicator } from './save-status.mjs';
import { steamFolderMarkup, mountSteamFolder } from './steam-folder.mjs';
import { BY_HAND } from '../src/system.js';
import { selectedCatalogGrid, appendCatalogGrid } from './catalog-document.mjs';
import D from './data.mjs';
import DOTA_FONTS from '../data/dota-fonts.json';
import { readGridFiles } from './grid-import.mjs';
import { clampZoom, wheelZoom } from './zoom.mjs';
import { simplifyArtwork, simplifiableItems } from './artwork-optimization.mjs';
import { planOptimization, optimizeCategories } from './category-optimization.mjs';
import { canvasPoint, snapPoint, hitItem, hitSelectionFrame, inkFrame, intersectsInk, selectionOnClick, centerBrushPoints } from './canvas-input.mjs';
import { moveHero, heroAt, heroDropIndex, createHeroMotion, targetHeroMotion, advanceHeroMotion } from './hero-order.mjs';
import { editLayout } from './hero-chrome.mjs';
import { numberButtons, stepNumber } from './form-controls.mjs';
import { gamePreviewLayout } from './game-preview.mjs';
import { artLayout, placeAsciiArt } from './ascii-library.mjs';
import { BRUSH_TOOLS, DRAWING_TOOLS, GRADIENT_CHARS, bentLine, brushStepFromSlider, constrainAxis, drawingPoints, lassoContains, setDrawingShift, advanceDrawingStroke } from './drawing.mjs';
import { clampEraser, readEraserSize, stepEraserSize, storeEraserSize, wheelEraserSize, drawBrushRing } from './eraser-size.mjs';
import { guideLines, snapMove } from './smart-guides.mjs';
import { ALIGN_ACTIONS, DISTRIBUTE_ACTIONS, alignIconSVG } from './align-icons.mjs';
import { iconSVG } from './icons.mjs';
import { PORTRAIT_MD_HEIGHT, portraitSource } from './portraits.mjs';
import { applyMyBackground, hasMyBackground } from '../src/my-background.js';
import { track } from '../src/site-stats.js';
import { mountVideoGuide } from '../src/video-guide.js';
import { slideIndicator } from './slide-indicator.mjs';
import { wheelScrollsSideways } from './wheel-scroll.mjs';
import { installCommand } from './installer.mjs';
import { GRID_NOTE, withGridNote } from './grid-note.mjs';
import { COMMUNITY, COMMUNITY_EVENT, rememberError } from './community.mjs';
import {
  searchSymbols,
  categorySelection,
  toggleCategory,
  toggleSymbol,
  rememberSymbols as updateRecents,
  pickSymbol,
  MAX_BRUSH_CHARS
} from './symbol-tools.mjs';
import {
  overflow,
  cropSymbols,
  eraseSymbols,
  scatterSymbols,
  SCATTER_DEFAULTS,
  replaceGlyphs,
  glyphCounts,
  selectionUnits,
  alignUnits,
  distributeUnits,
  moveItems,
  reflectItems, referenceHit, transformReference, rotateReference, drawReference, drawReferenceFrame, REFERENCE_LIFT
} from './edit-operations.mjs';
import { convertWithStats } from './converter.mjs';
import { IMAGE_STYLES,
  IMAGE_DEFAULTS,
  IMAGE_RANGES,
  IMAGE_CHECKS,
  IMAGE_TEXT_FIELDS,
  ROW_RANGES,
  ROW_SELECTS,
  ROW_RECIPES,
  TRACE_RANGES,
  TRACE_SELECTS,
  TRACE_RECIPES
} from './image-settings.mjs';
import { ROW_DEFAULTS, ROW_FONT, ROW_GLYPH_SETS, rowAtlas, rowBandTop, rowDraftScale, rowGlyphs } from './ascii-rows.mjs';
import { TRACE_DEFAULTS, TRACE_MAX_DOTS } from './dot-trace.mjs';
import { packGlyphs, packSymbols } from './dot-packing.mjs';
import { gridBackground, gridBackgroundImage, gridScreenImage, onGridBackground, setGridBackground } from './grid-background.mjs';
import { GAME_LOOK, PNG_SCALES, drawHeroCard, drawText, lookOf, pictureArea, pictureFileName, pictureHeroes, pictureSize, renderPicture, scaleFits, sketchLook } from './grid-picture.mjs';
import { DOTA, TEXT_MODEL, foreignGlyphs, invisibleWarning, drawCategoryLabel, measureCategoryText, measureCategoryInk, measureCategoryWidth, glyphWidths, portraitSourceRect } from './dota-rendering.mjs';
const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M8 22a10 10 0 1 1 16-9M19 7l5 6 5-5" fill="none" stroke="#10151a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 22a10 10 0 1 1 16-9M19 7l5 6 5-5" fill="none" stroke="#efeaf5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>')}") 16 16, grab`;
// How much of the canvas stays on screen at least when it is moved away (updateZoom's room), px.
const PAN_EDGE = 96;
// Past the frame (asked for on 2026-10-16): the canvas element reaches BLEED workspace units past every
// edge of the grid, where what stands outside is drawn under a veil and can be picked, dragged and drawn
// on. The grid's own box (#stageWrap) and every overlay on it stay the workspace; pointer positions are
// read from it, so they go negative in the margin. None in the game preview.
const BLEED = 160;
// The editor's marks on the canvas: on the dark field, and on the white one of «Режим эскиза», where
// the lavender would vanish (selection, guides and boxes turn a deep violet).
const CANVAS_UI = Object.freeze({
  dark: { margin: null, field: '#191821', beyond: '#07060b4a', dots: '#3d4a583d', safe: '#435a633b', veil: '#0b0a108c', edge: '#8f84b0',
    accent: '#c4b5ed', accentFill: '#c4b5ed18', slotFill: '#c4b5ed14', handle: '#211e29', stroke: '#d6c8f7', textBox: '#c4b5edb0', listBox: '#0000004d', ghost: '#c4b5ed40' },
  sketch: { margin: '#e2e1e7', field: '#ffffff', beyond: '#00000008', dots: '#0000001f', safe: '#00000026', veil: '#ecebf0b8', edge: '#77708f',
    accent: '#5b3fc4', accentFill: '#5b3fc414', slotFill: '#5b3fc410', handle: '#ffffff', stroke: '#6e55cf', textBox: '#5b3fc4a0', listBox: '#0000000b', ghost: '#00000033' }
});
const IMAGE_METHOD_KEY = 'gridstudio.image-method';
const ERASER_LAYER_KEY = 'gridstudio.eraser-layer';
// «Контуры и точки» is the default again (1.6); a method the user picked is remembered.
function readImageMethod() {
  try {
    const method = localStorage.getItem(IMAGE_METHOD_KEY);
    return method === 'rows' || method === 'trace' ? method : 'points';
  } catch { return 'points'; }
}
// The picture at the art's size on the canvas; transparent parts count as white, as in the
// contour method.
function rowLuma(pixels, width, height) {
  const source = document.createElement('canvas');
  source.width = pixels.width; source.height = pixels.height;
  source.getContext('2d').putImageData(pixels, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data, luma = new Float32Array(width * height);
  for (let i = 0; i < luma.length; i++) luma[i] = (data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722) / 255;
  return luma;
}
export function createStudio(projectStorage, initial) {
  const $ = (id) => document.getElementById(id);
  const abort = new AbortController();
  let disposed = false;
  const listen = (target, type, handler, options = {}) =>
    target.addEventListener(type, handler, { ...options, signal: abort.signal });
  const subscribers = new Set();
  let snapshot = {},
    snapshotKey = '',
    pickerGroupId = null,
    drawingOpen = false,
    // The «Мета» window (src/MetaDialog.jsx): { mode: 'grid' | 'group' } or { mode: 'sort', id, name, heroIds }.
    metaDialog = null,
    // «Обычная или по мете?» when a group is added (src/StudioControls.jsx GroupChoice): the button's box.
    groupChoice = null,
    contextMenu = null;
  // The canvas font for this tab: null — Radiance; else { name, face } from a file or the «Шрифт» tab's list.
  let customCanvasFont = null, canvasFontName = '';
  const PRESETS_KEY = 'dota-grid-studio.presets.v1';
  // Lucide icons, shared with the React pages (scripts/icons.mjs).
  const icon = (name) => iconSVG(name);
  function hydrateIcons(scope = document) {
    scope.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = icon(el.dataset.icon);
    });
  }
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  // The Target Dummy is the one hero named in Russian in data.mjs.
  const heroById = new Map(D.heroes.map((h) => [h.id, h.name === 'Мишень' ? { ...h, name: t('Мишень') } : h]));
  let doc = initial.doc || C.createDocument();
  const history = new C.History(35);
  const workspace = () => C.canvasSize(doc);
  const bleed = () => (preview ? 0 : BLEED);
  // «Режим эскиза» (doc.sketch, core cleanSketch): the file's view. The game preview always shows the game.
  const editorLook = () => (preview ? GAME_LOOK : lookOf(doc));
  const canvasUI = () => (editorLook().sketch ? CANVAS_UI.sketch : CANVAS_UI.dark);
  // The grid on screen (the canvas element is larger by the margin, BLEED).
  const stageRect = () => $('stageWrap').getBoundingClientRect();
  // What the editor shows: a move keeps a selection in it (edit-operations moveItems).
  const shownArea = () => ({ x: -bleed(), y: -bleed(), w: workspace().w + bleed() * 2, h: workspace().h + bleed() * 2 });
  const inShownArea = (p) => { const a = shownArea(); return { ...p, x: C.clamp(p.x, a.x, a.x + a.w), y: C.clamp(p.y, a.y, a.y + a.h) }; };
  let canvasGeometryKey = '',
    fitBleed = false,
    recentSymbols = [];
  try {
    const stored = JSON.parse(localStorage.getItem('dota-grid-studio.recent-symbols.v1') || '[]');
    if (Array.isArray(stored))
      recentSymbols = updateRecents(
        [],
        stored
          .filter((ch) => typeof ch === 'string' && Array.from(ch).length === 1)
          .slice(0, 8)
          .reverse()
          .join('')
      );
  } catch {
    /* Optional preference. */
  }
  function remember(used) {
    recentSymbols = updateRecents(recentSymbols, used);
    try {
      localStorage.setItem('dota-grid-studio.recent-symbols.v1', JSON.stringify(recentSymbols));
    } catch {
      /* Optional preference. */
    }
    publishUI();
  }
  function useBrushSymbol(char) {
    $('brushInput').value = char;
    $('brushOrder').value = 'sequence';
    renderSymbols();
    remember(char);
    pickTool('pencil');
  }
  let selected = new Set(),
    mode = 'heroes',
    tool = 'select',
    zoom = 1,
    fit = true,
    preview = false,
    showGrid = true,
    snap = false,
    focused = true,
    // The empty room around the canvas on each side (updateZoom), px.
    panRoom = { x: 0, y: 0 };
  let clipboard = [],
    clipboardArtwork = [],
    imagePixels = null,
    conversionPoints = [],
    // The preview's conversion (requestConversion): the pending frame, the newest request,
    // the newest full-quality request, the result on screen and whether it is final.
    convertFrame = 0,
    convertRevision = 0,
    fullRevision = 0,
    shownRevision = 0,
    conversionFinal = false,
    // A slider is moving (drafts), by a held key; the drag's first frame is still to measure.
    sliding = false,
    slidingKey = false,
    liveProbe = false,
    pointsDraftPixels = null,
    imageMethod = readImageMethod(),
    rowsJobs = { worker: null, busy: false },
    traceJobs = { worker: null, busy: false },
    rowDrafts = { worker: null, busy: false, waiting: null },
    traceDrafts = { worker: null, busy: false, waiting: null },
    rowAtlases = new Map(),
    imageRequest = 0,
    sourceFilename = '',
    sourceImageURL = null;
  let imageSettings = { ...IMAGE_DEFAULTS };
  let customPresets = {},
    saveTimer,
    saveDeadline,
    saveRevision = 0,
    saveDirty = false,
    saveInFlight = false,
    saveWarning = '',
    cloudSaveStatus = '',
    localSaveStatus = { text: 'Изменения сохранены', warning: false },
    toastTimer,
    gesture = null,
    // The viewport changed size under a gesture: fitted again when it ends (the resize observer).
    zoomAfterGesture = false,
    spaceDown = false,
    lastPoint = { x: 60, y: 60 },
    drawFrame = null;
  let referenceEditing = false;
  let heroMotion = null;
  let eraserSize = readEraserSize(), eraserHover = null, eraserLabelUntil = 0, eraserLabelTimer;
  // The one layer the eraser and «Распыление» work on (asked for on 2026-10-16), null — every layer. Kept
  // for the browser session: the editor is made again on RU / EN and on another file.
  let eraserLayer = (() => { try { return sessionStorage.getItem(ERASER_LAYER_KEY) || null; } catch { return null; } })();
  const eraserTarget = () => (eraserLayer && doc.layers.some((l) => l.id === eraserLayer) ? eraserLayer : null);
  function setEraserLayer(id) {
    eraserLayer = id && id !== 'all' && doc.layers.some((l) => l.id === id) ? id : null;
    try { if (eraserLayer) sessionStorage.setItem(ERASER_LAYER_KEY, eraserLayer); else sessionStorage.removeItem(ERASER_LAYER_KEY); } catch { /* Optional preference. */ }
    publishUI();
  }
  // «Изогнутая линия»: the line just drawn keeps a handle in its middle; dragging it bends the line
  // through that point (drawing.mjs bentLine), a step of its own in the history. The handle stays
  // while those glyphs are untouched and the line tool is on.
  let bendable = null, bendHints = (() => { try { return Number(localStorage.getItem('gridstudio.bendHints')) || 0; } catch { return 0; } })();
  const bendSignature = (ids) => JSON.stringify(ids.map((id) => { const e = doc.entities.find((item) => item.id === id); return e ? [e.id, e.x, e.y, e.text] : null; }));
  const bendableNow = () => (tool === 'line' && bendable && !preview && bendable.ids.length && bendSignature(bendable.ids) === bendable.signature ? bendable : null);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frameStyle = { ...D.frames.simple },
    framePending = false;
  const collapsed = new Set(['background']);
  const canvas = $('stage'),
    ctx = canvas.getContext('2d'),
    viewport = $('canvasViewport'),
    modal = $('modal'),
    imageDialog = $('imageDialog');
  const portraits = new Map();
  let previewView = null,
    previewOwnsFullscreen = false;
  const previewInert = new Map();
  let referenceImage = null,
    referenceSource = '',
    uiReferenceSource = '',
    referenceRevision = 0,
    // The opacity slider while it moves: drawn only, committed on release (setReference). It
    // belongs to that reference object, so any commit, undo or redo leaves it behind.
    referencePreview = null;
  let inspectorSelection = '',
    inspectorDocument = null,
    liveEdit = null;
  let density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = 1;
  canvas.height = 1;
  canvas.style.width = workspace().w + 'px';
  canvas.style.height = workspace().h + 'px';
  try {
    customPresets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}');
    if (!customPresets || typeof customPresets !== 'object' || Array.isArray(customPresets))
      customPresets = {};
  } catch {
    customPresets = {};
  }
  // With `report` (the work did not save, a file did not open — not a wrong action) an error goes into
  // the note «Сообщить о баге» copies (scripts/community.mjs), offers to tell the chat and stays while
  // the pointer is on it.
  function toast(message, error = false, report = false) {
    clearTimeout(toastTimer);
    const node = $('toast');
    node.textContent = message;
    node.classList.toggle('error', error);
    node.hidden = false;
    node.classList.remove('leaving');
    if (error && report) {
      rememberError(message);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast-report';
      button.textContent = t('Сообщить в чат');
      button.onclick = () => { node.hidden = true; window.dispatchEvent(new CustomEvent(COMMUNITY_EVENT, { detail: { error: message } })); };
      node.append(button);
    }
    const hide = (delay) => {
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        node.classList.add('leaving');
        toastTimer = setTimeout(() => (node.hidden = true), 180);
      }, delay);
    };
    node.onpointerenter = report ? () => clearTimeout(toastTimer) : null;
    node.onpointerleave = report ? () => hide(2500) : null;
    hide(report ? 10000 : error ? 6500 : 3800);
  }
  function renderSaveIndicator() {
    if (disposed) return;
    const view = saveIndicator(localSaveStatus, cloudSaveStatus), button = $('saveState');
    // Status texts are Russian keys (save-status.mjs compares them); details come translated.
    $('saveStateLabel').textContent = t(view.text);
    button.classList.toggle('save-warning', view.warning);
    button.dataset.state = view.warning ? 'warning' : view.text === 'Изменения сохранены' ? 'saved' : 'saving';
    button.setAttribute('aria-label', t('{status}. Открыть версии проекта', { status: t(view.text) }));
    button.dataset.tooltip = view.detail ? t('{detail} Открыть версии проекта', { detail: view.detail }) : t('Открыть версии проекта');
  }
  function setLocalSaveStatus(text, warning = false, detail = '') {
    localSaveStatus = { text, warning, detail };
    renderSaveIndicator();
  }
  function save() {
    clearTimeout(saveTimer);
    saveDirty = true;
    saveRevision++;
    if (!localSaveStatus.warning) setLocalSaveStatus('Сохраняем…');
    saveTimer = setTimeout(flushSave, 250);
    saveDeadline ||= setTimeout(flushSave, 1000);
  }
  function flushSave() {
    clearTimeout(saveTimer);
    clearTimeout(saveDeadline);
    saveTimer = saveDeadline = null;
    if (!saveDirty) return;
    const revision = saveRevision;
    saveInFlight = true;
    return projectStorage.save(doc).then((result) => {
      if (disposed || revision !== saveRevision) return;
      saveInFlight = false;
      saveDirty = !result.saved;
      const warning = result.conflict
        ? t('Проект изменён в другой вкладке. Твоя работа сохраняется отдельной копией — нажми на статус сохранения.')
        : result.blocked ? t('Основное сохранение защищено. Текущая работа доступна в копиях проекта.')
        : result.recoveryOnly ? t('Работа сохранена в резервную копию. Скачай проект для надёжного хранения.')
        : !result.saved ? t('Не удалось сохранить работу в браузере. Скачай проект.') : '';
      setLocalSaveStatus(warning ? result.saved ? 'Сохранено в копии · открыть' : 'Не сохранено · скачать' : 'Изменения сохранены', Boolean(warning), warning);
      if (warning && warning !== saveWarning) toast(warning, true, true);
      saveWarning = warning;
    }).catch(() => {
      if (!disposed && revision === saveRevision) {
        saveInFlight = false;
        setLocalSaveStatus('Не сохранено · скачать', true, t('Не удалось сохранить работу. Скачай проект.'));
        toast(t('Не удалось сохранить работу. Скачай проект через меню сохранения.'), true, true);
      }
    });
  }
  listen(window, 'pagehide', flushSave);
  listen(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  listen(window, 'beforeunload', (event) => {
    if ((saveDirty || saveInFlight) && !projectStorage.checkpoint(doc).local) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  function editable(e) {
    const l = doc.layers.find((l) => l.id === e.layer);
    return !!l && !l.locked && l.visible;
  }
  function selection() {
    return doc.entities.filter((e) => selected.has(e.id));
  }
  function editableSelection() {
    return selection().filter(editable);
  }
  function commit(mutate, message) {
    finishLiveEdit();
    heroMotion = null;
    const before = C.clone(doc);
    try {
      mutate();
      if (doc.entities.length > C.MAX_ENTITIES)
        throw new Error(t('Лимит — 10 000 объектов. Уменьши плотность рисунка.'));
      C.assertCategoryLimit(doc);
      if (JSON.stringify(before) === JSON.stringify(doc)) return false;
      history.push(before);
      track('editor.edit'); // once per session: the first real change
      selected = new Set([...selected].filter((id) => doc.entities.some((e) => e.id === id)));
      save();
      render();
      if (message) toast(message);
      return true;
    } catch (error) {
      doc = before;
      render();
      toast(error.message, true);
      return false;
    }
  }
  let undoCount = 0; // undos this page load: 25 of them is editor.undo-heavy
  function undo() {
    finishLiveEdit();
    heroMotion = null;
    if (!history.past.length) return;
    if (++undoCount === 25) track('editor.undo-heavy');
    const previousIndex = doc.configIndex,
      previousFile = doc.fileName;
    doc = C.keepSketch(doc, history.undo(doc));
    if (previousIndex !== doc.configIndex || previousFile !== doc.fileName) resetGridView();
    selected = new Set([...selected].filter((id) => doc.entities.some((e) => e.id === id)));
    save();
    render();
  }
  function redo() {
    finishLiveEdit();
    heroMotion = null;
    if (!history.future.length) return;
    const previousIndex = doc.configIndex,
      previousFile = doc.fileName;
    doc = C.keepSketch(doc, history.redo(doc));
    if (previousIndex !== doc.configIndex || previousFile !== doc.fileName) resetGridView();
    selected = new Set([...selected].filter((id) => doc.entities.some((e) => e.id === id)));
    save();
    render();
  }
  function select(ids) {
    selected = new Set(ids);
    renderInspector();
    renderLayers();
    draw();
  }
  function render() {
    // Fitted, the view takes in the margin as well while symbols stand past the frame, so they are seen;
    // after a drag it changes when the gesture ends (render), never under the pointer.
    fitBleed = !preview && overflow(doc).count > 0;
    const key = `${workspace().w}:${workspace().h}:${fitBleed}`;
    if (canvasGeometryKey !== key) {
      canvasGeometryKey = key;
      updateZoom();
    }
    $('canvasName').textContent = doc.name;
    $('undoButton').disabled = !history.past.length;
    $('redoButton').disabled = !history.future.length;
    $('objectCount').textContent = doc.entities.length.toLocaleString(locale);
    $('emptyCanvas').hidden = doc.entities.length > 0 || mode === 'draw' || !!gesture;
    renderInspector();
    renderLayers();
    draw();
  }
  function setMode(next) {
    mode = next;
    document
      .querySelector('.mode-tabs')
      .style.setProperty('--tab-index', ['heroes', 'draw', 'image'].indexOf(next));
    document.querySelectorAll('[data-mode]').forEach((b) => {
      const active = b.dataset.mode === next;
      b.setAttribute('aria-selected', active);
      b.tabIndex = active ? 0 : -1;
    });
    for (const name of ['heroes', 'draw', 'image']) $('panel-' + name).hidden = name !== next;
    if (next === 'heroes' || next === 'image') setTool('select', false);
    if (next === 'draw' && ['select', 'hand'].includes(tool)) setTool('pencil', false);
    $('emptyCanvas').hidden = doc.entities.length > 0 || mode === 'draw';
    draw();
  }
  // The switches the user makes (tabs, tool buttons, keys, the context menu) — not the editor's own resets.
  function pickMode(next) {
    setMode(next);
    track('editor.mode', { mode: next });
  }
  function pickTool(next) {
    const was = mode;
    setTool(next);
    track('editor.tool', { tool: next });
    if (mode !== was) track('editor.mode', { mode });
  }
  function setTool(next, changeMode = true) {
    if (next === 'gradient') {
      $('brushInput').value = GRADIENT_CHARS;
      $('brushOrder').value = 'gradient';
      renderSymbols();
    }
    referenceEditing = false;
    tool = next;
    if (changeMode && !['select', 'hand', 'text'].includes(next) && mode !== 'draw')
      setMode('draw');
    document.querySelectorAll('[data-tool]').forEach((b) => {
      const active = b.dataset.tool === tool;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active);
    });
    viewport.classList.toggle('drawing', !['select', 'hand'].includes(tool));
    $('eraserSizeField').hidden = !BRUSH_TOOLS.has(tool);
    $('eraserSizeName').textContent = tool === 'scatter' ? t('Размер кисти') : t('Размер ластика');
    $('scatterField').hidden = tool !== 'scatter';
    if (!BRUSH_TOOLS.has(tool)) eraserHover = null;
    if (tool !== 'line') bendable = null;
    viewport.classList.toggle('panning', tool === 'hand');
    draw();
  }
  function updateZoom() {
    if (preview) {
      const frame = gamePreviewLayout(window.innerWidth, window.innerHeight);
      zoom = frame.scale;
      for (const [key, value] of Object.entries(frame))
        document.documentElement.style.setProperty(
          '--preview-' + key,
          value + (key === 'scale' ? '' : 'px')
        );
    } else if (fit) {
      const margin = fitBleed ? BLEED * 2 : 0;
      zoom = Math.min(
        (viewport.clientWidth - 18) / (workspace().w + margin),
        (viewport.clientHeight - 18) / (workspace().h + margin),
        1.5
      );
    }
    if (!preview) zoom = clampZoom(zoom);
    // Rasterize at the displayed size: CSS-only down/upscaling blurs game labels.
    const area = shownArea();
    density = Math.min(
      Math.min(window.devicePixelRatio || 1, 2) * zoom,
      Math.sqrt(16000000 / (area.w * area.h))
    );
    const pixelWidth = Math.round(area.w * density),
      pixelHeight = Math.round(area.h * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvas.style.width = area.w * zoom + 'px';
    canvas.style.height = area.h * zoom + 'px';
    canvas.style.left = canvas.style.top = -bleed() * zoom + 'px';
    $('stageWrap').style.width = workspace().w * zoom + 'px';
    $('stageWrap').style.height = workspace().h * zoom + 'px';
    // Room around the canvas to move it anywhere, as far as PAN_EDGE of it still on screen (asked for
    // on 2026-10-02: «двигать холст как угодно»). When the room changes (the window, a panel), the
    // canvas keeps its place on screen; fitted, it sits in the middle.
    const room = preview ? { x: 0, y: 0 } : { x: Math.max(0, viewport.clientWidth - PAN_EDGE), y: Math.max(0, viewport.clientHeight - PAN_EDGE) };
    if (room.x !== panRoom.x || room.y !== panRoom.y) {
      $('stageWrap').style.margin = preview ? '' : `${room.y}px ${room.x}px`;
      if (!fit && !preview) { viewport.scrollLeft += room.x - panRoom.x; viewport.scrollTop += room.y - panRoom.y; }
      panRoom = room;
    }
    if (fit && !preview) {
      viewport.scrollLeft = room.x + (workspace().w * zoom - viewport.clientWidth) / 2;
      viewport.scrollTop = room.y + (workspace().h * zoom - viewport.clientHeight) / 2;
    }
    draw();
  }
  function setZoom(value, anchor) {
    if (preview) return;
    const view = viewport.getBoundingClientRect();
    const fixed = anchor || { clientX: view.left + viewport.clientWidth / 2, clientY: view.top + viewport.clientHeight / 2 };
    const before = point(fixed);
    fit = false;
    zoom = clampZoom(value);
    updateZoom();
    const rect = stageRect();
    viewport.scrollLeft += rect.left + before.x / workspace().w * rect.width - fixed.clientX;
    viewport.scrollTop += rect.top + before.y / workspace().h * rect.height - fixed.clientY;
  }
  function zoomBy(factor) {
    setZoom(zoom * factor);
  }
  // The half-size portrait (scripts/portraits.mjs); `full` — the full one, for a card zoomed in past it.
  function loadPortrait(id, full = false) {
    if (!heroById.has(id)) return null;
    const key = full ? `${id}:full` : id;
    if (!portraits.has(key)) {
      const img = new Image();
      img.onload = draw;
      img.onerror = () => {
        portraits.set(key, null);
        draw();
      };
      img.src = portraitSource(heroById.get(id), full);
      portraits.set(key, img);
    }
    return portraits.get(key);
  }
  function roundRect(x, y, w, h, radius, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(radius, w / 2, h / 2));
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function draw() {
    publishUI();
    requestPaint();
  }
  function requestPaint() {
    if (disposed || framePending) return;
    framePending = true;
    requestAnimationFrame(() => {
      framePending = false;
      if (!disposed) paint();
    });
  }
  function paint() {
    let heroesMoving = false;
    if (heroMotion) {
      heroesMoving = advanceHeroMotion(heroMotion, performance.now(), reducedMotion.matches);
      if (!heroMotion.active && !heroesMoving) { heroMotion = null; publishUI(); }
    }
    const area = shownArea(), sx = canvas.width / area.w, sy = canvas.height / area.h;
    ctx.setTransform(sx, 0, 0, sy, -area.x * sx, -area.y * sy);
    ctx.clearRect(area.x, area.y, area.w, area.h);
    const ui = canvasUI(), look = editorLook();
    viewport.classList.toggle('sketch', look.sketch);
    if (!preview && ui.margin) {
      ctx.fillStyle = ui.margin;
      ctx.fillRect(area.x, area.y, area.w, area.h);
    }
    if (!preview) {
      ctx.fillStyle = ui.field;
      ctx.fillRect(0, 0, workspace().w, workspace().h);
    }
    if (!preview && (workspace().w > C.WIDTH || workspace().h > C.HEIGHT)) {
      ctx.fillStyle = ui.beyond;
      if (workspace().w > C.WIDTH) ctx.fillRect(C.WIDTH, 0, workspace().w - C.WIDTH, workspace().h);
      if (workspace().h > C.HEIGHT)
        ctx.fillRect(0, C.HEIGHT, Math.min(C.WIDTH, workspace().w), workspace().h - C.HEIGHT);
    }
    if (doc.reference?.src !== referenceSource) {
      if (referenceImage) referenceImage.onload = null;
      referenceSource = doc.reference?.src;
      referenceImage = referenceSource ? new Image() : null;
      if (referenceImage) {
        referenceImage.onload = draw;
        referenceImage.src = referenceSource;
      }
    }
    if (
      !preview &&
      doc.reference?.visible &&
      referenceImage?.complete &&
      referenceImage.naturalWidth
    ) {
      const r = doc.reference;
      ctx.save();
      ctx.globalAlpha = referencePreview?.reference === r ? referencePreview.opacity : r.opacity;
      drawReference(ctx, referenceImage, r);
      ctx.restore();
    }
    if (showGrid && !preview) {
      ctx.fillStyle = ui.dots;
      for (let y = 12; y < workspace().h; y += 16)
        for (let x = 12; x < workspace().w; x += 16) ctx.fillRect(x, y, 1.2, 1.2);
    }
    if (!preview) {
      ctx.strokeStyle = ui.safe;
      ctx.setLineDash([5, 7]);
      ctx.strokeRect(15.5, 15.5, workspace().w - 31, workspace().h - 31);
      ctx.setLineDash([]);
    }
    for (const layer of doc.layers)
      if (layer.visible) for (const e of doc.entities) if (e.layer === layer.id) drawEntity(e, look, ui);
    if (!preview) drawBleedVeil(ui);
    if (heroMotion?.active && !preview) {
      const { layout, positions, from, ids, valid } = heroMotion, position = positions[from];
      ctx.save();
      ctx.shadowColor = '#00000090'; ctx.shadowBlur = 12 * zoom * density; ctx.shadowOffsetY = 5 * zoom * density;
      ctx.globalAlpha = valid ? 1 : 0.6;
      drawHeroPortrait(ids[from], position.x, position.y, layout.cardW, layout.cardH, look.heroes === 'hidden' ? sketchLook('outline') : look);
      ctx.shadowColor = 'transparent'; ctx.strokeStyle = valid ? ui.accent : '#df9ba9'; ctx.lineWidth = 1.5 / zoom;
      ctx.strokeRect(position.x, position.y, layout.cardW, layout.cardH);
      ctx.restore();
    }
    if (!preview && (workspace().w > C.WIDTH || workspace().h > C.HEIGHT)) {
      ctx.save();
      ctx.strokeStyle = ui.accent;
      ctx.lineWidth = 1.3 / zoom;
      ctx.setLineDash([7 / zoom, 5 / zoom]);
      ctx.strokeRect(0, 0, C.WIDTH, C.HEIGHT);
      ctx.restore();
    }
    if (drawFrame) {
      ctx.save();
      for (const p of drawFrame)
        drawCategoryLabel(ctx, p.ch || brushChar(false), p.x, p.y, ui.stroke, !look.sketch);
      ctx.restore();
    }
    if (!preview && referenceEditing && doc.reference?.visible) drawReferenceFrame(ctx, doc.reference, 1 / zoom);
    if (!preview) {
      const items = selection().filter((e) => doc.layers.find((l) => l.id === e.layer)?.visible);
      if (items.length) {
        const b = activeSelectionFrame(items),
          center = C.frameCenter(b);
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(((b.rotation || 0) * Math.PI) / 180);
        ctx.translate(-center.x, -center.y);
        ctx.strokeStyle = ui.accent;
        ctx.lineWidth = 1.5 / zoom;
        // A hairline off the glyphs, so the frame never covers what it selects.
        const gap = 2 / zoom;
        ctx.strokeRect(b.x - gap, b.y - gap, b.w + gap * 2, b.h + gap * 2);
        const handle = 6 / zoom;
        for (const [x, y] of resizable(items) ? [
          [b.x, b.y],
          [b.x + b.w, b.y],
          [b.x, b.y + b.h],
          [b.x + b.w, b.y + b.h]
        ] : []) {
          ctx.fillStyle = ui.handle;
          ctx.fillRect(x - handle / 2, y - handle / 2, handle, handle);
          ctx.strokeRect(x - handle / 2, y - handle / 2, handle, handle);
        }
        if (gesture?.type === 'rotate') {
          ctx.beginPath();
          ctx.moveTo(center.x - 5 / zoom, center.y);
          ctx.lineTo(center.x + 5 / zoom, center.y);
          ctx.moveTo(center.x, center.y - 5 / zoom);
          ctx.lineTo(center.x, center.y + 5 / zoom);
          ctx.stroke();
        }
        ctx.restore();
      }
      // Boxes of selected texts in a box, and the box being drawn with the text tool.
      for (const e of items) if (e.box) drawTextBox(e.x, e.y, e.box.w, e.box.h, e.rotation ? C.frameCenter(C.entityFrame(e)) : null, e.rotation, ui);
      if (gesture?.type === 'textbox') {
        const b = box(gesture.start, gesture.current);
        drawTextBox(b.x, b.y, b.w, b.h, null, 0, ui);
      }
      if (gesture?.type === 'marquee') {
        const b = box(gesture.start, gesture.current);
        ctx.fillStyle = ui.accentFill;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = ui.accent;
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
      }
      if (gesture?.type === 'lasso') {
        ctx.beginPath();
        gesture.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = ui.accentFill;
        ctx.fill();
        ctx.strokeStyle = ui.accent;
        ctx.lineWidth = 1 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (BRUSH_TOOLS.has(tool) && eraserHover) drawEraserRing(eraserHover);
      if (!gesture || gesture.type === 'bend') drawBendHandle();
      if (guideFades.size || (gesture?.type === 'move' && gesture.guides?.length)) drawGuides(gesture?.type === 'move' ? gesture.guides || [] : [], ui);
    }
    if (heroesMoving) requestPaint();
  }
  function drawTextBox(x, y, w, h, center = null, rotation = 0, ui = canvasUI()) {
    ctx.save();
    if (center) { ctx.translate(center.x, center.y); ctx.rotate((rotation * Math.PI) / 180); ctx.translate(-center.x, -center.y); }
    ctx.strokeStyle = ui.textBox;
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([4 / zoom, 4 / zoom]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }
  // The margin past the canvas (BLEED): what stands there is dimmed under a veil — Dota will not show it,
  // every export crops it — and the canvas edge is drawn over it.
  function drawBleedVeil(ui = canvasUI()) {
    const area = shownArea(), { w, h } = workspace();
    ctx.save();
    ctx.fillStyle = ui.veil;
    ctx.fillRect(area.x, area.y, area.w, -area.y);
    ctx.fillRect(area.x, h, area.w, area.y + area.h - h);
    ctx.fillRect(area.x, 0, -area.x, h);
    ctx.fillRect(w, 0, area.x + area.w - w, h);
    ctx.strokeStyle = ui.edge;
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, w, h);
    ctx.restore();
  }
  // The handle in the middle of the line just drawn: pull it to bend the line.
  function drawBendHandle() {
    const line = bendableNow();
    if (!line) return;
    const { x, y } = line.through;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, 6 / zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#c4b5ed'; ctx.fill();
    ctx.lineWidth = 2 / zoom; ctx.strokeStyle = '#15141a'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 9 / zoom, 0, Math.PI * 2);
    ctx.lineWidth = 1 / zoom; ctx.strokeStyle = '#efeaf5aa'; ctx.stroke();
    ctx.restore();
  }
  const onBendHandle = (p) => { const line = bendableNow(); return !!line && Math.hypot(p.x - line.through.x, p.y - line.through.y) <= 11 / zoom; };
  function bendTo(p) {
    const line = bendable;
    const points = centerBrushPoints(drawingPoints('pencil', bentLine(line.a, line.b, p), line.settings, line.seed, false, frameStyle, workspace()), ink);
    doc.entities = doc.entities.filter((e) => !line.ids.includes(e.id));
    const made = points.map((q) => C.entity(doc, { type: 'symbol', text: q.ch, name: q.ch, x: q.x, y: q.y, w: 30, h: 30, layer: line.layer }));
    doc.entities.push(...made);
    line.ids = made.map((e) => e.id); line.through = { ...p }; line.signature = bendSignature(line.ids);
  }
  // «Распыление»: the brush throws what it touches along the stroke, a point every half radius.
  function scatterSettings() {
    return { distance: Number($('scatterDistance').value) / 10, spread: Number($('scatterSpread').value) };
  }
  function scatterAt(p, direction = null) {
    const radius = eraserSize / 2, from = gesture.last, dx = p.x - from.x, dy = p.y - from.y, length = Math.hypot(dx, dy);
    if (!direction) {
      if (length < 2 / zoom) return;
      const step = { x: dx / length, y: dy / length }, previous = gesture.direction;
      const mixed = previous ? { x: previous.x * 0.6 + step.x * 0.4, y: previous.y * 0.6 + step.y * 0.4 } : step, norm = Math.hypot(mixed.x, mixed.y) || 1;
      gesture.direction = { x: mixed.x / norm, y: mixed.y / norm };
    }
    const heading = direction || gesture.direction, settings = scatterSettings(), steps = Math.max(1, Math.ceil(length / Math.max(2, radius / 2)));
    for (let i = 1; i <= steps; i++)
      scatterSymbols(doc, { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }, radius, heading, { ...settings, seed: gesture.seed, thrown: gesture.thrown, ink, layer: eraserTarget() });
    gesture.last = { ...p }; gesture.moved = true;
  }
  // Photoshop-style brush outline: the ring is exactly the area eraseSymbols clears (eraser-size.mjs drawBrushRing).
  function drawEraserRing(p) {
    drawBrushRing(ctx, p, eraserSize / 2, 1 / zoom, performance.now() < eraserLabelUntil ? `${Math.round(eraserSize)} px` : '');
  }
  function setEraserSize(value) {
    eraserSize = clampEraser(value);
    $('eraserSize').value = Math.round(eraserSize);
    $('eraserSizeValue').textContent = `${Math.round(eraserSize)} px`;
    storeEraserSize(eraserSize);
    eraserLabelUntil = performance.now() + 900;
    clearTimeout(eraserLabelTimer);
    eraserLabelTimer = setTimeout(requestPaint, 950);
    requestPaint();
  }
  // A hero card in the look (grid-picture.mjs): the portrait, or in the sketch its outline.
  function drawHeroPortrait(id, x, y, width, height, look = editorLook()) {
    if (look.heroes !== 'portraits') return drawHeroCard(ctx, x, y, width, height, look);
    const ready = (image) => image?.complete && image.naturalWidth;
    let img = loadPortrait(id);
    // Taller on the screen than the half-size portrait: the full one, the half one drawn until it loads.
    if (height * density > PORTRAIT_MD_HEIGHT) { const full = loadPortrait(id, true); if (ready(full) || !ready(img)) img = full; }
    drawHeroCard(ctx, x, y, width, height, look, ready(img) ? img : null, heroById.get(id)?.portraitCrop);
  }
  function drawEntity(e, look = editorLook(), ui = canvasUI()) {
    if (e.rotation) prepareTextMetrics([e]);
    const b = C.bounds([e], true), area = shownArea();
    if (b.x + b.w < area.x || b.y + b.h < area.y || b.x > area.x + area.w || b.y > area.y + area.h) return;
    ctx.save();
    if (e.type === 'heroes') {
      // A selected group shows its list area, as in Dota's edit mode; otherwise the group
      // looks as in the game: its title and heroes only.
      if (!preview && selected.has(e.id)) {
        ctx.fillStyle = ui.listBox;
        ctx.fillRect(e.x, e.y + DOTA.header, e.w, e.h);
      }
      // A sketch without heroes: the group stays findable as a faint dashed box (never in the PNG).
      if (look.heroes === 'hidden') {
        ctx.strokeStyle = ui.ghost; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.strokeRect(e.x, e.y, e.w, C.visualHeight(e));
        ctx.restore();
        return;
      }
      // Titles may overflow their list width in Panorama. Do not squeeze them.
      drawText(ctx, e.name, e.x, e.y, look);
      const motion = heroMotion?.groupId === e.id ? heroMotion : null;
      const best = motion?.layout || heroLayoutFor(e);
      ctx.beginPath();
      ctx.rect(e.x, e.y + DOTA.header, e.w, e.h);
      ctx.clip();
      if (best)
        (motion?.ids || e.heroIds).forEach((id, i) => {
          if (motion?.active && i === motion.from) return;
          const x = motion ? motion.positions[i].x : e.x + best.left + (i % best.cols) * best.stepX,
            y = motion ? motion.positions[i].y : e.y + best.top + Math.floor(i / best.cols) * best.stepY;
          drawHeroPortrait(id, x, y, best.cardW, best.cardH, look);
        });
      if (motion?.active) {
        const slot = motion.slots[motion.to];
        ctx.fillStyle = ui.slotFill; ctx.fillRect(slot.x, slot.y, best.cardW, best.cardH);
        ctx.strokeStyle = ui.accent; ctx.lineWidth = 1 / zoom; ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.strokeRect(slot.x, slot.y, best.cardW, best.cardH); ctx.setLineDash([]);
      }
    } else {
      for (const glyph of C.textGlyphs(e)) drawText(ctx, glyph.text, glyph.x, glyph.y, look);
    }
    ctx.restore();
    // A meta group's numbers under its portraits and their captions (core metaLabels).
    if (e.meta) for (const label of C.metaLabels(e)) drawText(ctx, label.text, label.x, label.y, look);
  }
  // Figma-style: several objects align to each other, a single object to the canvas.
  function alignSection(items) {
    const count = selectionUnits(doc, items).length;
    const buttons = (actions) => actions.map(([action, label, icon]) => `<button data-action="${action}" title="${t(label)}" aria-label="${t(label)}">${alignIconSVG(icon)}</button>`).join('');
    return `<label class="field-label">${count > 1 ? t('Выровнять объекты') : t('Выровнять по холсту')}</label><div class="align-actions">${buttons(ALIGN_ACTIONS)}</div>${count > 2 ? `<div class="align-actions">${buttons(DISTRIBUTE_ACTIONS)}</div>` : ''}`;
  }
  // Replace one character (or all) across the selected symbols and text, e.g. dots to hearts.
  function openReplaceGlyphs() {
    const counts = glyphCounts(editableSelection());
    if (!counts.length) {
      toast(t('В выделении нет символов.'), true);
      return;
    }
    const total = counts.reduce((sum, [, n]) => sum + n, 0);
    const brush = Array.from($('brushInput')?.value || '').find((ch) => !/\s/u.test(ch)) || '♥';
    openModal(
      t('Заменить символы'),
      `<label class="field-label" for="replaceFrom">${t('Что заменить')}</label><select id="replaceFrom">${counts.length > 1 ? `<option value="">${t('Все символы · {total}', { total })}</option>` : ''}${counts
        .slice(0, 60)
        .map(([ch, n]) => `<option value="${esc(ch)}">${esc(ch)} · ${n}</option>`)
        .join('')}</select><label class="field-label" for="replaceTo">${t('На какой символ')}</label><input id="replaceTo" class="glyph-replace-to" value="${esc(brush)}" maxlength="8"><p class="hint">${t('Позиции символов не меняются. Отменить — Ctrl+Z.')}</p>`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="replaceGlyphs" class="button primary">${t('Заменить')}</button>`,
      '', { icon: 'replace', lead: t('Символов в выделении: {total}', { total }) }
    );
    const replace = () => {
      const to = $('replaceTo').value, from = $('replaceFrom').value;
      let count = 0, failed = true;
      // commit() restores the document and reports the error itself when replacing throws.
      const changed = commit(() => {
        const targets = editableSelection();
        count = replaceGlyphs(targets, from, to);
        failed = false;
        for (const item of targets)
          if (item.type !== 'heroes' && typeof item.text === 'string') {
            item.type = Array.from(item.text).length === 1 ? 'symbol' : 'text';
            if (item.type === 'text' && !C.normalizeAngle(item.rotation || 0))
              item.w = Math.max(30, measureCategoryText(ctx, item.text).advances.reduce((a, b) => a + b, 0) + 30);
          }
        prepareTextMetrics(targets);
      });
      if (failed) return;
      closeModal();
      toast(changed ? t('Заменено символов: {count}', { count }) : t('Нечего заменять: символы уже такие.'));
    };
    $('replaceGlyphs').onclick = replace;
    $('replaceTo').onkeydown = (event) => {
      if (event.key === 'Enter') replace();
    };
    $('replaceTo').focus();
    $('replaceTo').select();
  }
  // Whole artwork layers (groups or ASCII) inside a selection.
  function wholeArtworkLayers(items) {
    const chosen = new Set(items.map((e) => e.id));
    return [...new Set(items.map((e) => e.layer))].filter((id) =>
      doc.layers.find((l) => l.id === id)?.kind === 'artwork' && doc.entities.every((e) => e.layer !== id || chosen.has(e.id)));
  }
  // A rectangle takes whole groups and ASCII art, like Figma; Alt + rectangle and the lasso pick parts.
  function expandGroups(ids) {
    const groups = new Set(doc.layers.filter((l) => l.kind === 'artwork').map((l) => l.id));
    const touched = new Set(doc.entities.filter((e) => ids.has(e.id) && groups.has(e.layer)).map((e) => e.layer));
    if (!touched.size) return ids;
    return new Set([...ids, ...doc.entities.filter((e) => touched.has(e.layer) && editable(e)).map((e) => e.id)]);
  }
  // Other objects the dragged selection can snap to: groups and ASCII layers count as one frame.
  function guideFrames() {
    const moving = new Set(selected), frames = [], layers = new Map();
    const artwork = new Set(doc.layers.filter((l) => l.kind === 'artwork').map((l) => l.id));
    const visible = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
    for (const e of doc.entities) {
      if (moving.has(e.id) || !visible.has(e.layer)) continue;
      if (artwork.has(e.layer)) layers.set(e.layer, [...(layers.get(e.layer) || []), e]);
      else frames.push(frameOf([e]));
    }
    for (const items of layers.values()) frames.push(frameOf(items));
    return frames;
  }
  // Smart guides fade in and out (about 0.1 s) instead of blinking, in the selection's
  // lavender rather than a loud magenta. `current` are the guides of this frame.
  const guideFades = new Map();
  let guideClock = 0;
  function drawGuides(current, ui = canvasUI()) {
    // At most one frame's worth per paint: after an idle pause the fade still takes ~0.1 s.
    const now = performance.now(), step = reducedMotion.matches ? 1 : 1 - Math.exp(-Math.min(32, Math.max(0, now - (guideClock || now))) / 45);
    guideClock = now;
    for (const fade of guideFades.values()) fade.target = 0;
    for (const g of current) {
      const key = `${g.axis}:${g.v.toFixed(2)}`, fade = guideFades.get(key);
      if (fade) Object.assign(fade, { from: g.from, to: g.to, target: 1 });
      else guideFades.set(key, { ...g, alpha: reducedMotion.matches ? 1 : 0, target: 1 });
    }
    let moving = false;
    ctx.save();
    ctx.strokeStyle = ui.accent;
    ctx.lineCap = 'round';
    for (const [key, fade] of guideFades) {
      fade.alpha += (fade.target - fade.alpha) * step;
      if (Math.abs(fade.target - fade.alpha) < 0.02) fade.alpha = fade.target;
      else moving = true;
      if (!fade.alpha) { guideFades.delete(key); continue; }
      const tick = 3 / zoom;
      ctx.globalAlpha = fade.alpha * 0.85;
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      if (fade.axis === 'x') {
        ctx.moveTo(fade.v, fade.from); ctx.lineTo(fade.v, fade.to);
        ctx.moveTo(fade.v - tick, fade.from); ctx.lineTo(fade.v + tick, fade.from);
        ctx.moveTo(fade.v - tick, fade.to); ctx.lineTo(fade.v + tick, fade.to);
      } else {
        ctx.moveTo(fade.from, fade.v); ctx.lineTo(fade.to, fade.v);
        ctx.moveTo(fade.from, fade.v - tick); ctx.lineTo(fade.from, fade.v + tick);
        ctx.moveTo(fade.to, fade.v - tick); ctx.lineTo(fade.to, fade.v + tick);
      }
      ctx.stroke();
    }
    ctx.restore();
    if (moving) requestPaint();
    else if (!guideFades.size) guideClock = 0;
  }
  function arrangeState() {
    const items = editableSelection();
    if (!items.length) return { units: 0, canGroup: false, canUngroup: false, rotation: [], canReplace: false };
    const units = selectionUnits(doc, items).length, layers = wholeArtworkLayers(items);
    const heroes = items.some((e) => e.type === 'heroes');
    return {
      units,
      canGroup: units > 1,
      canUngroup: layers.length > 0,
      rotation: canRotateSelection() ? [-90, -45, 45, 90, 180] : heroes && (units > 1 || items.length === 1) ? [-90, 90, 180] : [],
      canReplace: glyphCounts(items).length > 0
    };
  }
  function numericField(key, label, value, disabled) {
    return `<label class="input-unit number-field"><span>${key === 'rotation' ? '∠' : label}</span><input data-property="${key}" aria-label="${label}" type="number" step="${key === 'rotation' ? '0.1' : '1'}" value="${Math.round(value * 100) / 100}" ${disabled ? 'disabled' : ''}>${numberButtons(label)}</label>`;
  }
  listen(document, 'pointerdown', (event) => {
    if (event.target.closest('[data-number-step]')) event.preventDefault();
  });
  listen(document, 'click', (event) => {
    const button = event.target.closest('[data-number-step]');
    if (!button) return;
    const input = button.closest('.number-field')?.querySelector('input');
    if (!input || input.disabled || input.readOnly) return;
    input.focus({ preventScroll: true });
    stepNumber(input, Number(button.dataset.numberStep), event.shiftKey ? 10 : 1);
    input.blur();
  });
  function finishLiveEdit() {
    if (!liveEdit) return;
    const { before } = liveEdit;
    liveEdit = null;
    if (JSON.stringify(before) !== JSON.stringify(doc)) { history.push(before); track('editor.edit'); }
    $('undoButton').disabled = !history.past.length;
    $('redoButton').disabled = !history.future.length;
  }
  function bindLiveText(input, apply) {
    if (!input) return;
    input.oninput = () => {
      if (!liveEdit) liveEdit = { input, before: C.clone(doc) };
      try {
        apply(input.value);
        prepareTextMetrics(selection());
        C.assertCategoryLimit(doc);
        // Keep the input node and caret intact while refreshing the artwork and layer names.
        save();
        renderLayers();
        draw();
        $('undoButton').disabled = false;
        $('redoButton').disabled = true;
        const items = selection(),
          b = C.bounds(items);
        $('inspectorContent')
          .querySelectorAll('[data-property]')
          .forEach((field) => {
            const key = field.dataset.property;
            const value = key === 'rotation' ? C.selectionFrame(items).rotation : b[key];
            field.value = Math.round(value * 100) / 100;
          });
      } catch (error) {
        doc = liveEdit.before;
        liveEdit = null;
        save();
        render();
        toast(error.message, true);
      }
    };
    input.onblur = finishLiveEdit;
    input.onkeydown = (event) => {
      if (event.key === 'Enter' && (input.tagName !== 'TEXTAREA' || event.ctrlKey || event.metaKey)) input.blur();
      if (event.key === 'Escape' && liveEdit) {
        doc = liveEdit.before;
        liveEdit = null;
        save();
        render();
      }
    };
  }
  // Parts arriving one after another, in the tour's look (styles/editor-motion.css): fields of a new
  // selection, a list just opened. Only opacity and translate; nothing with reduced motion.
  function staggerIn(nodes, { step = 30, distance = 8, max = 12 } = {}) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    [...nodes].slice(0, max).forEach((node, i) => node.animate?.(
      [{ opacity: 0, translate: `0 ${distance}px` }, { opacity: 1, translate: '0 0' }],
      { duration: 300, delay: i * step, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }
    ));
  }
  // «Режим эскиза» in the canvas settings: a white canvas with black glyphs, for a tattoo sketch or a print.
  // It is the file's view (doc.sketch), saved with it, never an undo step; the Dota export ignores it.
  function sketchSection() {
    const sketch = C.cleanSketch(doc.sketch);
    const heroes = sketch ? `<span class="field-label sketch-heroes-label" id="sketchHeroesLabel">${t('Герои в эскизе')}</span><div class="sketch-heroes" role="radiogroup" aria-labelledby="sketchHeroesLabel">${[['outline', t('Контуром')], ['hidden', t('Скрыть')]].map(([value, label]) => `<button type="button" role="radio" data-sketch-heroes="${value}" aria-checked="${sketch.heroes === value}">${label}</button>`).join('')}</div>` : '';
    return `<label class="field-label" for="sketchMode">${t('Вид холста')}</label><label class="sketch-toggle"><input id="sketchMode" type="checkbox" role="switch"${sketch ? ' checked' : ''}><span class="sketch-toggle-track" aria-hidden="true"></span><span class="sketch-toggle-text"><strong>${t('Режим эскиза')}</strong><small>${t('Белое поле и чёрные символы — для эскиза тату или печати. Сетку для Dota не меняет.')}</small></span></label>${heroes}`;
  }
  function bindSketchSection() {
    $('sketchMode').onchange = (event) => setSketch(event.currentTarget.checked ? { heroes: C.cleanSketch(doc.sketch)?.heroes || 'outline' } : null, 'sketchMode');
    $('inspectorContent').querySelectorAll('[data-sketch-heroes]').forEach((button) => {
      button.onclick = () => setSketch({ heroes: button.dataset.sketchHeroes }, `[data-sketch-heroes="${button.dataset.sketchHeroes}"]`);
    });
  }
  // Not a history step: undo and redo keep the view (undo, redo). Saved with the file like any change.
  function setSketch(value, focus = '') {
    finishLiveEdit();
    const next = C.cleanSketch(value);
    if (JSON.stringify(next ?? null) === JSON.stringify(C.cleanSketch(doc.sketch) ?? null)) return;
    if (next) doc.sketch = next; else delete doc.sketch;
    save();
    render();
    if (focus) $('inspectorContent').querySelector(focus.startsWith('[') ? focus : `#${focus}`)?.focus({ preventScroll: true });
    toast(next ? t('Режим эскиза: белое поле, чёрные символы') : t('Режим эскиза выключен'));
  }
  function renderInspector() {
    const signature = [...selected].join(',');
    const selectionChanged = signature !== inspectorSelection;
    if (!selectionChanged && inspectorDocument === doc && (liveEdit?.input === document.activeElement ||
        ['objectName', 'artworkName'].includes(document.activeElement?.id))) return;
    finishLiveEdit();
    if (selectionChanged) {
      $('inspectorContent').scrollTop = 0;
      // Once the new fields are in: they arrive one after another (styles/editor-motion.css).
      queueMicrotask(() => { if (!disposed) staggerIn($('inspectorContent').children); });
    }
    inspectorSelection = signature;
    inspectorDocument = doc;
    const items = selection(),
      e = items[0],
      locked = items.some((e) => !editable(e));
    $('selectionCount').textContent = items.length ? t('{count} выбрано', { count: items.length }) : t('Холст');
    if (!items.length) {
      $('inspectorContent').innerHTML =
        `<h3>${t('Настройки холста')}</h3><label class="field-label">${t('Размер рабочей области')}</label><div class="field-pair"><div class="input-unit number-field"><span>W</span><input data-canvas-axis="w" type="number" min="100" max="6000" step="1" aria-label="${t('Ширина холста')}" value="${workspace().w}">${numberButtons(t('ширину холста'))}<span class="unit">px</span></div><div class="input-unit number-field"><span>H</span><input data-canvas-axis="h" type="number" min="100" max="6000" step="1" aria-label="${t('Высота холста')}" value="${workspace().h}">${numberButtons(t('высоту холста'))}<span class="unit">px</span></div></div><p id="canvasSizeError" class="canvas-size-note" role="alert" hidden></p><button id="resetCanvasSize" class="button secondary full compact">${t('Вернуть 1193 × 593')}</button><button id="loadFont" class="button secondary full compact" style="margin-top:5px">${t('Сменить шрифт холста')}</button><p class="inspector-hint">${icon('shield')}<span>${canvasFontName ? t('{name} · шрифт холста в этой вкладке.', { name: esc(canvasFontName) }) : t('Radiance SemiBold · шрифт сетки Dota 2.')}</span></p>${sketchSection()}`;
      $('resetCanvasSize').onclick = () => resizeCanvas({ w: C.WIDTH, h: C.HEIGHT });
      $('inspectorContent')
        .querySelectorAll('[data-canvas-axis]')
        .forEach((input) => {
          input.onkeydown = (event) => {
            if (event.key === 'Enter') input.blur();
            if (event.key === 'Escape') input.value = workspace()[input.dataset.canvasAxis];
          };
          input.onblur = (event) => {
            const nextFocus = event.relatedTarget?.dataset.canvasAxis;
            try {
              const size = {
                w: Number(document.querySelector('[data-canvas-axis="w"]').value),
                h: Number(document.querySelector('[data-canvas-axis="h"]').value)
              };
              const changed = resizeCanvas(size);
              if (!changed) $('canvasSizeError').hidden = true;
              if (nextFocus)
                document
                  .querySelector(`[data-canvas-axis="${nextFocus}"]`)
                  ?.focus({ preventScroll: true });
            } catch (error) {
              $('canvasSizeError').hidden = false;
              $('canvasSizeError').textContent = error.message;
            }
          };
        });
      $('loadFont').onclick = openCanvasFont;
      bindSketchSection();
      return;
    }
    const b = C.bounds(items),
      rotatable =
        items.every((item) => item.type !== 'heroes') &&
        (items.length > 1 || Array.from(e.text || '').filter((ch) => !/\s/u.test(ch)).length > 1),
      artLayer = doc.layers.find((l) => l.id === e.layer && l.kind === 'artwork'),
      wholeArtwork =
        artLayer &&
        items.every((item) => item.layer === artLayer.id) &&
        doc.entities.filter((item) => item.layer === artLayer.id).length === items.length,
      // A text in a box (openText): its box instead of the size; changing it wraps the text again.
      boxed = items.length === 1 && e.type !== 'heroes' && !!e.box && !wholeArtwork,
      boxFit = boxed ? C.fitTextBox(C.boxSource(e), e.box, lineWidth) : null,
      boxField = (key, label, value, disabled) => `<label class="input-unit number-field"><span>${label}</span><input data-box="${key}" aria-label="${key === 'w' ? t('Ширина рамки') : t('Высота рамки')}" type="number" min="${C.BOX_MIN[key]}" max="6000" step="1" value="${Math.round(value)}" ${disabled ? 'disabled' : ''}>${numberButtons(key === 'w' ? t('Ширина рамки') : t('Высота рамки'))}</label>`;
    $('inspectorContent').innerHTML =
      `<h3>${wholeArtwork ? (artLayer.group ? t('Группа') : t('ASCII-слой')) : items.length === 1 ? (e.type === 'heroes' ? t('Группа героев') : e.type === 'symbol' ? t('Символ') : t('Текст')) : t('Выделение объектов')}</h3>${wholeArtwork ? `<label class="field-label" for="artworkName">${t('Название слоя')}</label><input id="artworkName" value="${esc(artLayer.name)}" maxlength="200" ${locked ? 'disabled' : ''}>` : items.length === 1 ? `<label class="field-label" for="objectName">${e.type === 'heroes' ? t('Название группы') : t('Текст / символ')}</label><textarea id="objectName" rows="3" maxlength="5000" ${locked ? 'disabled' : ''}>${esc(e.type === 'heroes' ? e.name : boxed ? C.boxSource(e) : e.text)}</textarea>` : `<p class="hint">${t('{count} объектов · перемещай и изменяй вместе', { count: items.length })}</p>`}<label class="field-label">${t('Позиция')}</label><div class="field-pair">${numericField('x', 'X', b.x, locked)}${numericField('y', 'Y', b.y, locked)}</div>${boxed ? `<label class="field-label">${t('Рамка текста')}</label><div class="field-pair">${boxField('w', 'W', e.box.w, locked)}${boxField('h', 'H', e.box.h, locked)}</div>${boxFit.dropped ? `<p class="hint text-box-note">${t('Не влезло: {lines}. Увеличь рамку или сократи текст.', { lines: tn(boxFit.dropped, ['строка', 'строки', 'строк'], ['line', 'lines']) })}</p>` : ''}` : `<label class="field-label">${t('Размер')}</label><div class="field-pair">${numericField('w', 'W', b.w, locked)}${numericField('h', 'H', b.h, locked)}</div>`}${rotatable ? `<label class="field-label">${t('Поворот расположения')}</label>${numericField('rotation', t('Угол, °'), C.selectionFrame(items).rotation, locked)}<p class="hint">${t('Символы остаются прямыми. Shift — шаг 15°. Быстрый поворот — правой кнопкой мыши.')}</p>` : ''}${alignSection(items)}<label class="field-label" for="objectLayer">${t('Слой')}</label><select id="objectLayer" ${locked ? 'disabled' : ''}>${doc.layers.map((l) => `<option value="${l.id}" ${l.id === e.layer ? 'selected' : ''}>${esc(C.layerName(l))}</option>`).join('')}</select><div class="selection-actions"><button class="icon-button" data-action="duplicate" title="${t('Дублировать (Ctrl+D)')}" aria-label="${t('Дублировать')}">${icon('copy')}</button><button class="icon-button" data-action="center" title="${t('По центру холста')}" aria-label="${t('По центру холста')}">${icon('align')}</button><button class="icon-button" data-action="flip" title="${t('Отразить позиции по горизонтали')}" aria-label="${t('Отразить позиции по горизонтали')}">${icon('flip')}</button><button class="icon-button" data-action="rotate" title="${rotatable ? t('Повернуть на 90°') : t('Повернуть расположение на 90°')}" aria-label="${rotatable ? t('Повернуть на 90 градусов') : t('Повернуть расположение на 90 градусов')}">${icon('rotate')}</button><button class="icon-button danger" data-action="delete" title="${t('Удалить (Delete)')}" aria-label="${t('Удалить')}">${icon('trash')}</button></div>${locked ? `<p class="hint">${t('Слой заблокирован или скрыт. Открой его в списке слоёв для редактирования.')}</p>` : ''}${items.length === 1 && e.type === 'heroes' ? `<div class="hero-chips">${e.heroIds.map((id, i) => `<span class="hero-chip" data-hero-order="${i}" tabindex="${locked ? -1 : 0}" role="group" aria-label="${esc(heroById.get(id)?.name || id)}: ${t('{n} из {total}', { n: i + 1, total: e.heroIds.length })}" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight">${heroById.has(id) ? `<img src="${heroById.get(id)?.thumbnail || `assets/heroes/${id}.webp`}" alt="">` : ''}${esc(heroById.get(id)?.name || '#' + id)}<button data-remove-hero="${i}" aria-label="${t('Убрать {hero}', { hero: esc(heroById.get(id)?.name || id) })}" ${locked ? 'disabled' : ''}>×</button></span>`).join('')}</div><button id="editGroupHeroes" class="button secondary full compact" ${locked ? 'disabled' : ''}>${t('+ Выбрать героев')}</button><button id="orderGroupMeta" class="button secondary full compact" ${locked || e.heroIds.length < 2 ? 'disabled' : ''}>${t('Упорядочить по мете')}</button><p class="hint">${t('Перетаскивай портреты, чтобы менять порядок. С клавиатуры: выбери героя в списке и нажми Alt + ← / →. Всю группу можно двигать за название или свободное место; Shift сохраняет пропорции при изменении размера.')}</p>` : ''}`;
    if (wholeArtwork && items.length === 1)
      $('artworkName').insertAdjacentHTML(
        'afterend',
        `<label class="field-label" for="objectName">${t('Текст / символ')}</label><input id="objectName" value="${esc(e.text)}" maxlength="5000" ${locked ? 'disabled' : ''}>`
      );
    bindLiveText($('artworkName'), (value) => {
      artLayer.name = value || t('Рисунок');
    });
    if ($('editGroupHeroes')) $('editGroupHeroes').onclick = () => openHeroPicker(e.id);
    if ($('orderGroupMeta')) $('orderGroupMeta').onclick = () => openMeta(e.id);
    bindLiveText($('objectName'), (value) => {
      if (e.type === 'heroes') e.name = value;
      else if (boxed) rewrapBox(e, value);
      else {
        e.text = value;
        e.name = value;
        e.type = Array.from(value).length === 1 ? 'symbol' : 'text';
        if (e.rowGlyphs) {
          const chars = Array.from(value);
          if (chars.length === e.rowGlyphs.length && chars.every((ch) => !/[\r\n]/.test(ch)))
            e.rowGlyphs.forEach((g, i) => (g.text = chars[i]));
          else {
            delete e.rowGlyphs;
            e.w = Math.max(
              30,
              measureCategoryText(ctx, value).advances.reduce((a, b) => a + b, 0) + 30
            );
          }
          delete e.rowText;
        }
        delete e.textMetrics;
      }
    });
    $('inspectorContent')
      .querySelectorAll('[data-property]')
      .forEach((input) => {
        input.onkeydown = (event) => {
          if (event.key === 'Enter') input.blur();
        };
        input.onchange = () => {
          const key = input.dataset.property,
            value = Number(input.value),
            b = C.bounds(items);
          if (
            !input.value.trim() ||
            !Number.isFinite(value) ||
            Math.abs(value) > 10000 ||
            ((key === 'w' || key === 'h') && value < 1)
          ) {
            toast(t('Введи допустимое число. Размер должен быть больше нуля.'), true);
            renderInspector();
            return;
          }
          const changed = commit(() => {
            if (key === 'rotation') {
              prepareTextMetrics(items);
              const frame = frameOf(items);
              const rotated = C.rotateItems(items, frame, value - frame.rotation);
              items.forEach((item, index) => Object.assign(item, rotated[index]));
              moveItems(items);
              return;
            }
            for (const item of items) {
              if (key === 'x' || key === 'y') item[key] += value - b[key];
              else {
                const position = key === 'w' ? 'x' : 'y',
                  ratio = value / Math.max(1, b[key]);
                item[position] = b[position] + (item[position] - b[position]) * ratio;
                item[key] = Math.max(1, item[key] * ratio);
                if (item.rowGlyphs) {
                  for (const g of item.rowGlyphs) {
                    if (key === 'w') {
                      g.x *= ratio;
                      g.w *= ratio;
                    } else g.h *= ratio;
                  }
                  delete item.rowText;
                }
                if (item.box && item.type !== 'heroes') rewrapBox(item, C.boxSource(item), { w: item.w, h: item.h });
              }
            }
            moveItems(items);
          });
          if (!changed) renderInspector();
        };
      });
    $('inspectorContent')
      .querySelectorAll('[data-box]')
      .forEach((input) => {
        input.onkeydown = (event) => {
          if (event.key === 'Enter') input.blur();
        };
        input.onchange = () => {
          const key = input.dataset.box, value = Number(input.value);
          if (!input.value.trim() || !Number.isFinite(value) || value < C.BOX_MIN[key] || value > 6000) {
            toast(t('Рамка: ширина от {w} и высота от {h} px.', C.BOX_MIN), true);
            renderInspector();
            return;
          }
          if (!commit(() => rewrapBox(e, C.boxSource(e), { ...e.box, [key]: Math.round(value) }))) renderInspector();
        };
      });
    $('objectLayer').onchange = (event) => {
      const layer = doc.layers.find((l) => l.id === event.target.value);
      if (layer.locked || !layer.visible) {
        toast(t('Сначала открой и разблокируй целевой слой.'), true);
        renderInspector();
        return;
      }
      commit(() => items.forEach((item) => (item.layer = layer.id)));
    };
    $('inspectorContent').querySelectorAll('[data-hero-order]').forEach(chip => {
      chip.onkeydown = event => {
        if (event.target !== chip || !event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const from = Number(chip.dataset.heroOrder), to = from + (event.key === 'ArrowLeft' ? -1 : 1);
        if (reorderGroupHero(e.id, from, to)) requestAnimationFrame(() => {
          $('inspectorContent').querySelector(`[data-hero-order="${to}"]`)?.focus({ preventScroll: true });
        });
      };
    });
    $('inspectorContent')
      .querySelectorAll('[data-action]')
      .forEach((button) => {
        button.disabled = locked;
        button.onclick = () => selectionAction(button.dataset.action);
      });
    $('inspectorContent')
      .querySelectorAll('[data-remove-hero]')
      .forEach(
        (button) =>
          (button.onclick = () =>
            commit(() => e.heroIds.splice(Number(button.dataset.removeHero), 1)))
      );
  }
  function renderLayers() {
    publishUI();
  }
  // A place for a new w × h group (and `left` more for a meta group's captions) that covers nothing:
  // down the canvas from the top, else the old cascade of 24 units.
  function freeSpot(w, h, left = 0) {
    const taken = doc.entities.map((e) => C.bounds([e], true));
    const gap = 16, free = (x, y) => taken.every((b) => x - left - gap > b.x + b.w || x + w + gap < b.x || y - gap > b.y + b.h || y + h + gap < b.y);
    for (const x of [Math.max(80, left), 640]) for (let y = 40; y + h <= workspace().h; y += 10) if (x + w <= workspace().w && free(x, y)) return { x, y };
    return { x: 80 + doc.entities.filter((e) => e.type === 'heroes').length * 24, y: 110 };
  }
  function addGroup(point = freeSpot(340, 195 + DOTA.header)) {
    const layer = doc.layers.find((l) => l.id === 'heroes');
    if (layer.locked || !layer.visible) {
      toast(t('Открой и разблокируй слой «Герои».'), true);
      return;
    }
    commit(() => {
      const e = C.entity(doc, {
        type: 'heroes',
        name: t('НОВАЯ КАТЕГОРИЯ'),
        x: C.clamp(point.x, 0, Math.max(0, workspace().w - 340)),
        y: C.clamp(point.y, 0, Math.max(0, workspace().h - 195)),
        w: 340,
        h: 195,
        layer: 'heroes'
      });
      doc.entities.push(e);
      selected = new Set([e.id]);
    });
    setTool('select');
  }
  function addHero(id, point) {
    let group = point ? hit(point) : selection().find((e) => e.type === 'heroes');
    if (group?.type !== 'heroes') group = null;
    const layer = doc.layers.find((l) => l.id === 'heroes');
    if ((group && !editable(group)) || (!group && (layer.locked || !layer.visible))) {
      toast(t('Эта группа заблокирована. Разблокируй слой.'), true);
      return;
    }
    if (group?.heroIds.includes(id)) {
      toast(t('Этот герой уже есть в выбранной группе'));
      return;
    }
    commit(() => {
      if (!group) {
        const p = point || { x: 80, y: 110 };
        group = C.entity(doc, {
          type: 'heroes',
          name: t('НОВАЯ КАТЕГОРИЯ'),
          x: C.clamp(p.x, 0, Math.max(0, workspace().w - 340)),
          y: C.clamp(p.y, 0, Math.max(0, workspace().h - 195)),
          w: 340,
          h: 195,
          layer: 'heroes'
        });
        doc.entities.push(group);
      }
      group.heroIds.push(id);
      selected = new Set([group.id]);
    });
    setTool('select');
  }
  function copySelection() {
    if (!selected.size) return;
    clipboard = C.clone(selection());
    clipboardArtwork = C.clone(
      doc.layers.filter(
        (layer) => layer.kind === 'artwork' && clipboard.some((e) => e.layer === layer.id)
      )
    );
    toast(t('Выделение скопировано'));
    publishUI();
  }

  function pasteSelection(anchor) {
    if (!clipboard.length) return;
    const bounds = C.bounds(clipboard, true),
      dx = anchor ? anchor.x - bounds.x : 20,
      dy = anchor ? anchor.y - bounds.y : 20;
    commit(() => {
      const copies = [];
      const artworkIds = new Set(clipboardArtwork.map((layer) => layer.id));
      for (const layer of clipboardArtwork) {
        const inputs = clipboard
          .filter((e) => e.layer === layer.id)
          .map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
        const pasted = C.addArtwork(doc, inputs, layer.name);
        if (layer.group) pasted.layer.group = true;
        copies.push(...pasted.items);
      }
      const ordinary = clipboard
        .filter((e) => !artworkIds.has(e.layer))
        .map((e) => {
          const copy = C.clone(e);
          delete copy.id;
          const layer = doc.layers.find((l) => l.id === copy.layer);
          if (layer.locked || !layer.visible)
            throw new Error(t('Слой вставки скрыт или заблокирован.'));
          return C.entity(doc, { ...copy, x: copy.x + dx, y: copy.y + dy });
        });
      doc.entities.push(...ordinary);
      copies.push(...ordinary);
      // Pasted at a point in the margin, hero groups still come inside (moveItems).
      moveItems(copies);
      selected = new Set(copies.map((e) => e.id));
    });
  }

  function selectionAction(action) {
    const items = editableSelection();
    if (!items.length) return;
    const b = C.bounds(items, true);
    const changed = commit(() => {
      if (action.startsWith('align-'))
        alignUnits(selectionUnits(doc, items), { center: 'hcenter' }[action.slice(6)] || action.slice(6), workspace(), frameOf);
      if (action.startsWith('distribute-')) distributeUnits(selectionUnits(doc, items), action.slice(11), frameOf);
      if (action === 'group') C.groupEntities(doc, items.map((e) => e.id));
      if (action === 'ungroup') C.ungroupLayers(doc, wholeArtworkLayers(items));
      if (action === 'delete') {
        const ids = new Set(items.map((e) => e.id));
        doc.entities = doc.entities.filter((e) => !ids.has(e.id));
        selected.clear();
      }
      if (action === 'duplicate') {
        const sourceLayer = doc.layers.find((l) => l.id === items[0].layer && l.kind === 'artwork');
        const wholeLayer =
          sourceLayer &&
          items.every((e) => e.layer === sourceLayer.id) &&
          doc.entities.filter((e) => e.layer === sourceLayer.id).length === items.length;
        const inputs = items.map((e) => ({ ...C.clone(e), x: e.x + 20, y: e.y + 20 }));
        const added = wholeLayer ? C.addArtwork(doc, inputs, sourceLayer.name) : null;
        if (added && sourceLayer.group) added.layer.group = true;
        const copies = added ? added.items : inputs.map((e) => C.entity(doc, e));
        if (!wholeLayer) doc.entities.push(...copies);
        selected = new Set(copies.map((e) => e.id));
      }
      if (action === 'center')
        for (const e of items) {
          e.x += (workspace().w - b.w) / 2 - b.x;
          e.y += (workspace().h - b.h) / 2 - b.y;
        }
      if (action === 'flip' || action.startsWith('flip-')) {
        prepareTextMetrics(items);
        const reflected = reflectItems(
          doc,
          new Set(items.map((e) => e.id)),
          action === 'flip-vertical' ? 'vertical' : 'horizontal'
        );
        selected = new Set(reflected.map((e) => e.id));
      }
      // "rotate" is the classic quarter turn; "rotate:-45" etc. come from the quick-turn buttons.
      const turn = action === 'rotate' ? 90 : /^rotate:-?\d+$/.test(action) ? Number(action.slice(7)) : null;
      if (turn !== null && items.every((item) => item.type !== 'heroes')) {
        prepareTextMetrics(items);
        const rotated = C.rotateItems(items, frameOf(items), turn);
        items.forEach((item, index) => Object.assign(item, rotated[index]));
      } else if (turn !== null && turn % 90 === 0)
        // Hero cards stay upright, so groups turn by whole quarters: positions rotate, boxes transpose.
        for (let n = (((turn / 90) % 4) + 4) % 4; n > 0; n--) {
          const frame = C.bounds(items, true);
          for (const e of items) {
            const x = e.x,
              y = e.y,
              w = e.w;
            e.x = frame.x + frame.w / 2 - (y - frame.y - frame.h / 2) - e.h;
            e.y = frame.y + frame.h / 2 + (x - frame.x - frame.w / 2);
            e.w = e.h;
            e.h = w;
          }
        }
      if (['center', 'flip'].includes(action) || turn !== null) moveItems(items);
    });
    if (changed && action === 'group') toast(t('Объединено в группу · Alt + клик — объект внутри'));
    if (changed && action === 'ungroup') toast(t('Группа разъединена'));
  }
  function point(event) {
    return canvasPoint(event, stageRect(), workspace());
  }
  function snapped(p) {
    return snapPoint(p, snap);
  }
  function box(a, b) {
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y)
    };
  }
  function hit(p) {
    return hitItem(doc, p, ink, 3 / zoom);
  }
  // A selected group is in Dota's edit mode: its «+» card is one more item of the list.
  function heroLayoutFor(group) {
    return !preview && selected.has(group.id) ? editLayout(group) : C.heroLayout(group);
  }

  const inkCache = new Map();
  function ink(text) {
    if (!inkCache.has(text)) inkCache.set(text, measureCategoryInk(ctx, text));
    return inkCache.get(text);
  }
  // What the user sees and grabs: glyph ink, not the 30px category boxes of text and symbols.
  function frameOf(items) {
    return inkFrame(items, ink);
  }
  // A lone symbol or text row has the game font's size: it moves and turns, but has nothing
  // to resize. Several glyphs spread apart; hero groups change their list size.
  function resizable(items) {
    return items.length > 1 || items.some((item) => item.type === 'heroes');
  }
  function selectionHandle(items, frame, p) {
    const handle = C.transformHandle(frame, p, zoom, canRotateSelection());
    return handle?.type === 'resize' && !resizable(items) ? null : handle;
  }
  function brushSettings() {
    return {
      chars: $('brushInput').value,
      order: $('brushOrder').value,
      step: brushStepFromSlider($('brushStep').value, 40),
      dynamics: $('brushDynamics').value,
      endStep: Number($('brushEndStep').value),
      length: Number($('brushLength').value),
      gradientLength: Number($('brushGradientLength').value),
      mirrorH: $('mirrorH').checked,
      mirrorV: $('mirrorV').checked
    };
  }
  function brushChar() {
    return Array.from($('brushInput').value || '·')[0] || '·';
  }
  function updateStroke(shift) {
    setDrawingShift(gesture, shift);
    canvas.style.cursor = gesture.repositioning ? 'move' : '';
    drawFrame = centerBrushPoints(drawingPoints(
      gesture.tool,
      gesture.path,
      gesture.settings,
      gesture.seed,
      shift && !gesture.repositioning,
      frameStyle,
      workspace()
    ), ink);
    draw();
  }
  listen(viewport, 'contextmenu', (event) => {
    if (preview) {
      event.preventDefault();
      return;
    }
    if (event.target.closest('button,input,select,textarea') || gesture) return;
    event.preventDefault();
    const rect = stageRect();
    const keyboard = event.clientX === 0 && event.clientY === 0;
    const p = keyboard ? { x: workspace().w / 2, y: workspace().h / 2 } : point(event);
    const target = hit(p);
    if (target && !selected.has(target.id)) select([target.id]);
    contextMenu = {
      x: keyboard ? rect.x + rect.width / 2 : event.clientX,
      y: keyboard ? rect.y + rect.height / 2 : event.clientY,
      point: inShownArea(p)
    };
    publishUI();
  });
  function closeContextMenu(restore = false) {
    contextMenu = null;
    publishUI();
    if (restore) canvas.focus({ preventScroll: true });
  }
  function resizeCanvas(size) {
    const next = C.validateCanvas(size);
    if (next.w === workspace().w && next.h === workspace().h) return false;
    fit = true;
    return commit(() => {
      doc.canvas = next;
    }, t('Размер холста изменён'));
  }
  listen(canvas, 'pointerdown', (event) => {
    if (preview) return;
    if ((event.button !== 0 && event.button !== 1) || gesture) return;
    heroMotion = null;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    const p = point(event);
    lastPoint = p;
    if (referenceEditing && !spaceDown && event.button === 0) {
      const handle = referenceHit(doc.reference, p, 8 / zoom, REFERENCE_LIFT / zoom);
      if (handle) {
        gesture = { type: 'reference', handle, start: p, before: C.clone(doc), pointerId: event.pointerId };
        canvas.setPointerCapture(event.pointerId);
      }
      return;
    }
    if (tool === 'hand' || spaceDown || event.button === 1) {
      // A canvas moved by hand stays where it was put; «Вписать» (0) brings it back.
      fit = false;
      gesture = {
        pointerId: event.pointerId,
        type: 'pan',
        clientX: event.clientX,
        clientY: event.clientY,
        scrollLeft: viewport.scrollLeft,
        scrollTop: viewport.scrollTop
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (preview) return;
    if (tool === 'eyedropper') {
      const char = pickSymbol(doc, p, (text) => measureCategoryText(ctx, text));
      if (char) useBrushSymbol(char);
      else toast(t('Нажми на существующий символ.'));
      return;
    }
    if (tool === 'text') {
      // A click opens the text window at the point; a drag draws the box the text stays in (finishGesture).
      gesture = { type: 'textbox', start: p, current: p, pointerId: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === 'select') {
      const items = editableSelection(),
        b = frameOf(items),
        handle = selectionHandle(items, b, p);
      if (handle?.type === 'rotate') {
        startRotation(event);
      } else if (handle) {
        gesture = {
          type: 'resize',
          corner: handle.corner,
          proportional: event.shiftKey,
          current: p,
          start: p,
          before: C.clone(doc),
          items: C.clone(items),
          bounds: b
        };
      } else {
        const target = hit(p);
        const selectedHero = target?.type === 'heroes' && selected.size === 1 && selected.has(target.id) && heroAt(target, p, heroLayoutFor(target)) >= 0;
        if (!event.shiftKey && !event.altKey && hitSelectionFrame(b, p) && !selectedHero) {
          gesture = { type: 'move', start: p, before: C.clone(doc), items: C.clone(items) };
          canvas.style.cursor = 'move';
        } else if (target) {
          const targetLayer = doc.layers.find((l) => l.id === target.layer);
          // Groups and ASCII art behave alike, as in Figma: a click takes the whole piece,
          // Alt+click (or a double click) one member, and a picked member stays picked.
          const deep = selected.has(target.id) && doc.entities.some((e) => e.layer === target.layer && !selected.has(e.id));
          const artwork = targetLayer?.kind === 'artwork' && !event.altKey && !deep;
          const ids = artwork
            ? doc.entities.filter((e) => e.layer === target.layer).map((e) => e.id)
            : [target.id];
          // The hero under the pointer, in the layout that was on screen before this click.
          const shown = target.type === 'heroes' ? heroLayoutFor(target) : null;
          if (event.shiftKey) {
            const remove = ids.every((id) => selected.has(id));
            for (const id of ids) remove ? selected.delete(id) : selected.add(id);
          } else if (artwork) selected = new Set(ids);
          else selected = selectionOnClick(selected, target.id);
          if (editable(target) && selected.has(target.id)) {
            const from = target.type === 'heroes' && selected.size === 1 && !event.shiftKey && !event.altKey
              ? heroAt(target, p, shown) : -1;
            gesture = from >= 0 ? {
              type: 'hero-reorder', groupId: target.id, from, start: p, current: p,
              clientX: event.clientX, clientY: event.clientY, before: C.clone(doc)
            } : { type: 'move', start: p, before: C.clone(doc), items: C.clone(editableSelection()) };
          }
          renderInspector();
          renderLayers();
          draw();
        } else {
          const previous = event.shiftKey ? [...selected] : [];
          if (!event.shiftKey) selected.clear();
          gesture = { type: 'marquee', start: p, current: p, previous, precise: event.altKey };
          draw();
        }
      }
    } else if (tool === 'lasso') {
      prepareTextMetrics(doc.entities);
      gesture = { type: 'lasso', path: [p], previous: event.shiftKey ? [...selected] : [] };
      if (!event.shiftKey) selected.clear();
      draw();
    } else {
      const layer = doc.layers.find((l) => l.id === $('drawLayer').value);
      if (tool === 'line' && onBendHandle(p)) {
        gesture = { type: 'bend', before: C.clone(doc), bendBefore: structuredClone(bendable) };
        canvas.style.cursor = 'grabbing';
        gesture.pointerId = event.pointerId; canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (!BRUSH_TOOLS.has(tool) && (layer.locked || !layer.visible)) {
        toast(t('Выбранный слой скрыт или заблокирован.'), true);
        return;
      }
      gesture = {
        type: tool === 'eraser' ? 'erase' : tool === 'scatter' ? 'scatter' : 'draw',
        tool,
        path: [snapped(p)],
        settings: brushSettings(),
        seed: Math.floor(Math.random() * 0x7fffffff),
        start: snapped(p),
        last: snapped(p),
        current: snapped(p),
        before: C.clone(doc),
        seen: new Set(),
        thrown: new Set()
      };
      if (gesture.type === 'scatter') gesture.last = { ...p };
      selected.clear();
      if (gesture.type === 'draw') updateStroke(event.shiftKey);
      if (gesture.type === 'erase') eraseAt(p);
      $('emptyCanvas').hidden = true;
      draw();
    }
    if (gesture) { gesture.pointerId = event.pointerId; canvas.setPointerCapture(event.pointerId); }
  });
  function eraseAt(p) {
    eraseSymbols(doc, p, eraserSize / 2, ink, eraserTarget());
  }
  function reorderGroupHero(groupId, from, to) {
    const group = doc.entities.find(e => e.id === groupId && e.type === 'heroes');
    if (!group || !editable(group) || preview || gesture || from === to ||
        ![from, to].every(index => Number.isInteger(index) && index >= 0 && index < group.heroIds.length)) return false;
    const motion = createHeroMotion(group, from, performance.now(), heroLayoutFor(group));
    if (!commit(() => { group.heroIds = moveHero(group.heroIds, from, to); })) return false;
    targetHeroMotion(motion, to); motion.active = false; heroMotion = motion; draw();
    return true;
  }
  function updateHeroDrag(event, p) {
    const group = doc.entities.find(e => e.id === gesture.groupId);
    if (!group || !editable(group)) return;
    if (!heroMotion) {
      if (Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) < 5) return;
      heroMotion = createHeroMotion(group, gesture.from, performance.now(), heroLayoutFor(group));
      const slot = heroMotion.slots[gesture.from];
      gesture.offset = { x: gesture.start.x - slot.x, y: gesture.start.y - slot.y };
    }
    const to = heroDropIndex(group, p, heroMotion.layout);
    heroMotion.valid = to >= 0;
    if (to >= 0 && to !== heroMotion.to) targetHeroMotion(heroMotion, to);
    heroMotion.positions[gesture.from] = { x: p.x - gesture.offset.x, y: p.y - gesture.offset.y };
    canvas.style.cursor = to >= 0 ? 'grabbing' : 'not-allowed';
  }
  listen(canvas, 'pointermove', (event) => {
    if (gesture && gesture.pointerId !== event.pointerId) return;
    const p = point(event);
    lastPoint = p;
    if (BRUSH_TOOLS.has(tool)) {
      eraserHover = p;
      requestPaint();
    }
    if (!gesture) {
      const frame = frameOf(editableSelection());
      const handle =
        tool === 'select' && !preview
          ? selectionHandle(editableSelection(), frame, p)
          : null;
      const resizeCursors = ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'];
      canvas.style.cursor =
        handle?.type === 'rotate'
          ? ROTATE_CURSOR
          : handle
            ? resizeCursors[
                (((Math.round((frame.rotation || 0) / 45) +
                  (handle.corner === 'nw' || handle.corner === 'se' ? 0 : 2)) %
                  4) +
                  4) %
                  4
              ]
            : tool === 'select' && !preview && !spaceDown ? (() => {
                const group = hit(p);
                const inside = hitSelectionFrame(frame, p);
                const reorder = group?.type === 'heroes' && (selected.size <= 1 || !selected.has(group.id)) &&
                  (!inside || selected.has(group.id)) && heroAt(group, p, heroLayoutFor(group)) >= 0;
                return reorder ? 'grab' : inside ? 'move' : '';
              })() : BRUSH_TOOLS.has(tool) && !preview ? 'none' : onBendHandle(p) ? 'grab' : '';
      return;
    }
    if (gesture.type === 'pan') {
      viewport.scrollLeft = gesture.scrollLeft - (event.clientX - gesture.clientX);
      viewport.scrollTop = gesture.scrollTop - (event.clientY - gesture.clientY);
      return;
    }
    gesture.current = p;
    if (gesture.type === 'hero-reorder') updateHeroDrag(event, p);
    if (gesture.type === 'reference') doc.reference = gesture.handle === 'rotate'
      ? rotateReference(gesture.before.reference, gesture.start, p, event.shiftKey)
      : transformReference(gesture.before.reference, { x: p.x - gesture.start.x, y: p.y - gesture.start.y }, gesture.handle, event.shiftKey);
    if (gesture.type === 'move') {
      let dx = p.x - gesture.start.x,
        dy = p.y - gesture.start.y;
      gesture.guides = [];
      if (snap) {
        dx = Math.round(dx / 8) * 8;
        dy = Math.round(dy / 8) * 8;
      } else if (!event.ctrlKey && !event.metaKey) {
        // Figma-style smart guides; Ctrl/Cmd while dragging ignores them.
        gesture.lines ||= guideLines(guideFrames(), workspace());
        gesture.frame ||= frameOf(gesture.items);
        const snapped = snapMove({ ...gesture.frame, x: gesture.frame.x + dx, y: gesture.frame.y + dy }, gesture.lines, 6 / zoom);
        dx += snapped.dx;
        dy += snapped.dy;
        gesture.guides = snapped.guides;
      }
      const moving = gesture.items.map((original) => {
        const e = doc.entities.find((e) => e.id === original.id);
        e.x = original.x;
        e.y = original.y;
        return e;
      });
      moveItems(moving, dx, dy, shownArea());
    }
    if (gesture.type === 'resize') updateResize(p, event.shiftKey);
    if (gesture.type === 'rotate') updateRotation(p, event.shiftKey);
    if (gesture.type === 'draw') {
      advanceDrawingStroke(gesture, snapped(inShownArea(p)), event.shiftKey);
      updateStroke(event.shiftKey);
    }
    if (gesture.type === 'lasso') gesture.path.push(p);
    if (gesture.type === 'erase') eraseAt(p);
    if (gesture.type === 'scatter') scatterAt(p);
    if (gesture.type === 'bend') bendTo(p);
    draw();
  });
  function finishGesture(event, cancel = false) {
    if (!gesture || (event && gesture.pointerId !== event.pointerId)) return;
    let openTextAt = null;
    if (!cancel && event && gesture.type === 'draw') {
      advanceDrawingStroke(gesture, snapped(inShownArea(point(event))), event.shiftKey);
      updateStroke(event.shiftKey);
    }
    if (gesture.type === 'hero-reorder') {
      if (!cancel && event) updateHeroDrag(event, point(event));
      if (heroMotion) {
        const group = doc.entities.find(e => e.id === gesture.groupId);
        cancel ||= !heroMotion.valid || !group || !editable(group);
        if (!cancel) group.heroIds = moveHero(heroMotion.ids, heroMotion.from, heroMotion.to);
        else targetHeroMotion(heroMotion, heroMotion.from);
        heroMotion.active = false;
      }
    }
    // A click without moving melts what is under the brush: it falls down.
    if (!cancel && gesture.type === 'scatter' && !gesture.moved) scatterAt(gesture.last, { x: 0, y: 1 });
    if (cancel && gesture.before) { doc = gesture.before; if (gesture.type === 'bend') bendable = gesture.bendBefore; }
    else if (!cancel && gesture.type === 'draw') {
      const made = (drawFrame || []).map((p) =>
        C.entity(doc, {
          type: 'symbol',
          text: p.ch,
          name: p.ch,
          x: p.x,
          y: p.y,
          w: 30,
          h: 30,
          layer: $('drawLayer').value
        }));
      doc.entities.push(...made);
      // A straight line can be bent afterwards by its middle.
      if (gesture.tool === 'line' && made.length > 1) {
        const a = gesture.path[0], last = gesture.path.at(-1), b = gesture.shift && !gesture.repositioning ? constrainAxis(a, last) : last;
        bendable = { ids: made.map((e) => e.id), a: { ...a }, b: { ...b }, through: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, settings: gesture.settings, seed: gesture.seed, layer: $('drawLayer').value };
        bendable.signature = bendSignature(bendable.ids);
        if (bendHints < 3) { bendHints++; try { localStorage.setItem('gridstudio.bendHints', String(bendHints)); } catch {} toast(t('Потяни за точку посередине, чтобы выгнуть линию дугой.')); }
      }
    }
    else if (!cancel && gesture.type === 'lasso')
      selected = new Set([
        ...gesture.previous,
        ...doc.entities
          .filter((e) => editable(e) && lassoContains(e, gesture.path, ink))
          .map((e) => e.id)
      ]);
    else if (!cancel && gesture.type === 'textbox') {
      const b = box(gesture.start, event ? point(event) : gesture.current);
      // A few screen pixels are still a click.
      openTextAt = b.w * zoom >= 6 && b.h * zoom >= 6
        ? [{ x: b.x, y: b.y }, { w: Math.max(C.BOX_MIN.w, Math.round(b.w)), h: Math.max(C.BOX_MIN.h, Math.round(b.h)) }]
        : [gesture.start];
    }
    else if (!cancel && gesture.type === 'marquee') {
      const b = box(gesture.start, gesture.current);
      const picked = new Set([
        ...gesture.previous,
        ...doc.entities
          .filter((e) => {
            return editable(e) && intersectsInk(e, b, ink);
          })
          .map((e) => e.id)
      ]);
      selected = gesture.precise ? picked : expandGroups(picked);
    }
    if (!cancel && gesture.before) {
      try {
        if (doc.entities.length > C.MAX_ENTITIES)
          throw new Error(t('Лимит — 10 000 объектов. Уменьши плотность рисунка.'));
        C.assertCategoryLimit(doc);
      } catch (error) {
        doc = gesture.before;
        cancel = true;
        toast(error.message, true);
      }
    }
    if (!cancel && gesture.before && JSON.stringify(gesture.before) !== JSON.stringify(doc)) {
      history.push(gesture.before);
      track('editor.edit');
      if (gesture.type === 'draw') remember((drawFrame || []).map((p) => p.ch).join(''));
      save();
    }
    const wasLasso = gesture.type === 'lasso', pointerId = gesture.pointerId;
    gesture = null;
    if (wasLasso && !cancel) setTool('select');
    canvas.style.cursor = '';
    drawFrame = null;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    render();
    if (zoomAfterGesture) {
      zoomAfterGesture = false;
      if (!preview) updateZoom();
    }
    if (openTextAt) openText(...openTextAt);
  }
  listen(canvas, 'pointerup', (event) => finishGesture(event));
  listen(canvas, 'pointercancel', (event) => finishGesture(event, true));
  listen(canvas, 'lostpointercapture', (event) => {
    if (gesture) finishGesture(event, true);
  });
  listen(
    canvas,
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setZoom(wheelZoom(zoom, event.deltaY, event.deltaMode, viewport.clientHeight), event);
      } else if (BRUSH_TOOLS.has(tool) && !preview) {
        // Plain wheel resizes the eraser; Ctrl/Cmd + wheel still zooms.
        event.preventDefault();
        eraserHover = point(event);
        setEraserSize(wheelEraserSize(eraserSize, event.deltaY, event.deltaMode));
      }
    },
    { passive: false }
  );
  listen(canvas, 'dblclick', (event) => {
    if (preview || tool !== 'select') return;
    const e = hit(point(event));
    if (e) {
      select([e.id]);
      setFocus(false);
      // A visibility transition still makes the first opening frame unfocusable.
      // Wait for the panel itself, then avoid stealing focus after another action.
      requestAnimationFrame(async () => {
        await Promise.allSettled($('propertiesPanel').getAnimations().map((animation) => animation.finished));
        if (disposed || focused || selected.size !== 1 || !selected.has(e.id)) return;
        if (document.activeElement !== canvas && !document.activeElement?.closest('#inspectorDismiss')) return;
        $('objectName')?.focus({ preventScroll: true });
        $('objectName')?.select();
      });
    }
  });

  let modalCloseTimer, exportGuideCleanup;
  listen(modal, 'close', () => { exportGuideCleanup?.(); exportGuideCleanup = null; });
  function closeModal() {
    if (!modal.open || modal.classList.contains('closing')) return;
    modal.classList.add('closing');
    modalCloseTimer = setTimeout(
      () => {
        modal.close();
        modal.classList.remove('closing');
      },
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150
    );
  }
  listen(modal, 'cancel', (event) => {
    event.preventDefault();
    closeModal();
  });
  // Every small window of the editor (src/window-kit.css, styles/editor-windows.css): an icon tile and a
  // line under the title in the header, the body, the buttons at the bottom; `tone: 'danger'` reddens
  // the tile (and a `.danger` main button).
  function openModal(title, body, footer = '', view = '', { icon: mark = 'sparkle', lead = '', tone = '' } = {}) {
    exportGuideCleanup?.(); exportGuideCleanup = null;
    clearTimeout(modalCloseTimer);
    modal.classList.remove('closing');
    modal.dataset.view = view;
    $('modalContent').innerHTML =
      `<div class="modal-header"><span class="win-icon"${tone ? ` data-tone="${tone}"` : ''} aria-hidden="true">${icon(mark)}</span><div class="win-heading"><h2>${esc(title)}</h2>${lead ? `<p>${lead}</p>` : ''}</div><button class="icon-button win-close" data-close aria-label="${t('Закрыть')}">${icon('close')}</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-footer">${footer}</div>` : ''}`;
    $('modalContent')
      .querySelectorAll('[data-close]')
      .forEach((b) => (b.onclick = closeModal));
    if (!modal.open) modal.showModal();
    // Start in the first field, or on the window itself: never with a focus ring on the close button.
    const field = [...modal.querySelectorAll('.modal-body :is(input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select)')]
      .find((element) => !element.disabled && element.getClientRects().length);
    (field || modal).focus({ preventScroll: true });
  }
  listen(modal, 'click', (event) => {
    if (event.target === modal) {
      const b = modal.getBoundingClientRect();
      if (
        event.clientX < b.left ||
        event.clientX > b.right ||
        event.clientY < b.top ||
        event.clientY > b.bottom
      )
        closeModal();
    }
  });
  function renameProject(index = doc.configIndex) {
    const config = C.configurations(doc).find(item => item.index === index);
    if (!config) return;
    openModal(
      t('Переименовать сетку'),
      `<label class="field-label" for="projectNameInput">${t('Название сетки')}</label><input id="projectNameInput" value="${esc(config.name)}" maxlength="200">`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmName" class="button primary">${t('Сохранить')}</button>`,
      '', { icon: 'edit', lead: t('Это имя видно в списке сеток в Dota.') }
    );
    const apply = () => {
      const name = $('projectNameInput').value.trim();
      if (!name) return;
      commit(() => (doc = C.renameConfig(doc, index, name)));
      closeModal();
    };
    $('confirmName').onclick = apply;
    $('projectNameInput').onkeydown = (e) => {
      if (e.key === 'Enter') apply();
    };
    $('projectNameInput').focus();
    $('projectNameInput').select();
  }
  // The width of a line as the game draws it (text in a box, core fitTextBox).
  function lineWidth(line) {
    return measureCategoryWidth(ctx, line).width;
  }
  // `frame`: the box drawn with the text tool, { w, h } from `p` (asked for on 2026-10-16). In the window
  // it can be set, changed or cleared; with a box the text wraps by words inside it, lines below it are
  // dropped (the note says how many), and «По строкам» makes one text that keeps its box: edited later,
  // it wraps again in the same box. «Каждый символ отдельно» places the glyphs as wrapped.
  function openText(p = { x: 100, y: 100 }, frame = null) {
    const boxField = (key, label, value) => `<label class="input-unit number-field"><span>${key.toUpperCase()}</span><input id="textBox${key.toUpperCase()}" type="number" min="${C.BOX_MIN[key]}" max="6000" step="1" placeholder="—" aria-label="${label}" value="${value ?? ''}">${numberButtons(label)}</label>`;
    openModal(
      t('Добавить текст или ASCII'),
      `<textarea id="asciiText" rows="7" placeholder="${t('Текст или ASCII-арт…')}" maxlength="30000" aria-label="${t('Текст или ASCII-арт')}"></textarea><div class="text-mode choice-cards" role="radiogroup" aria-label="${t('Как добавить')}"><label class="choice-card"><input type="radio" name="asciiMode" value="lines" checked><span class="choice-icon">${icon('text')}</span><span><strong>${t('По строкам')}</strong><small>${t('Строка — одна категория: файл легче')}</small></span></label><label class="choice-card"><input type="radio" name="asciiMode" value="symbols"><span class="choice-icon">${icon('sparkle')}</span><span><strong>${t('Каждый символ отдельно')}</strong><small>${t('Любой символ можно двигать и менять')}</small></span></label></div><label class="field-label">${t('Рамка текста')}</label><div class="field-pair text-box-fields">${boxField('w', t('Ширина рамки'), frame?.w)}${boxField('h', t('Высота рамки'), frame?.h)}</div><p class="hint">${t('Необязательно: текст переносится по словам и не выходит за рамку. Рамку можно нарисовать — протяни по холсту инструментом «Текст».')}</p><p id="textBoxNote" class="text-box-note" role="status" hidden></p>`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmText" class="button primary">${t('Добавить на холст')}</button>`,
      'text', { icon: 'text', lead: t('Многострочный ASCII добавляется отдельным слоем.') }
    );
    // The box in the fields: null while both are empty, false when it is not a valid one.
    const readBox = () => {
      const w = $('textBoxW').value.trim(), h = $('textBoxH').value.trim();
      if (!w && !h) return null;
      const box = { w: Number(w), h: Number(h) };
      return ['w', 'h'].every((key) => Number.isFinite(box[key]) && box[key] >= C.BOX_MIN[key] && box[key] <= 6000) ? box : false;
    };
    const showFit = () => {
      const box = readBox(), text = $('asciiText').value, note = $('textBoxNote');
      const dropped = box && text.trim() ? C.fitTextBox(text, box, lineWidth).dropped : 0;
      note.hidden = box !== false && !dropped;
      note.textContent = box === false ? t('Рамка: ширина от {w} и высота от {h} px.', C.BOX_MIN)
        : t('Не влезло: {lines}. Увеличь рамку или сократи текст.', { lines: tn(dropped, ['строка', 'строки', 'строк'], ['line', 'lines']) });
    };
    for (const id of ['asciiText', 'textBoxW', 'textBoxH']) $(id).addEventListener('input', showFit);
    $('confirmText').onclick = () => {
      const text = $('asciiText').value,
        separate = document.querySelector('input[name="asciiMode"]:checked').value === 'symbols',
        box = readBox();
      if (!text.trim()) return;
      if (box === false) {
        toast(t('Рамка: ширина от {w} и высота от {h} px.', C.BOX_MIN), true);
        return;
      }
      const rows = text.replace(/\r/g, '').split('\n');
      if (rows.length > 3000 || rows.some((line) => line.length > 5000)) {
        toast(t('ASCII слишком большой: максимум 3 000 строк и 5 000 символов в строке.'), true);
        return;
      }
      if (box && text.length > 5000) {
        toast(t('Текст в рамке — до 5 000 символов.'), true);
        return;
      }
      const layer = doc.layers.find((l) => l.id === $('drawLayer').value),
        newLayer = separate || (!box && rows.length > 1);
      if (!newLayer && (layer.locked || !layer.visible)) {
        toast(t('Открой и разблокируй слой для рисования.'), true);
        return;
      }
      const applied = commit(() => {
        let items;
        if (box && !separate) {
          // One text keeps its box (core fitTextBox); its size is the box.
          const fit = C.fitTextBox(text, box, lineWidth);
          if (!fit.text.trim()) throw new Error(t('В рамку не влезло ни одной строки.'));
          items = [C.entity(doc, { type: Array.from(fit.text).length === 1 ? 'symbol' : 'text', name: fit.text, text: fit.text,
            x: p.x, y: p.y, w: fit.box.w, h: fit.box.h, layer: layer.id, box: { ...fit.box, text } })];
          doc.entities.push(...items);
        } else {
          const inputs = [];
          if (box)
            // Glyphs where the game draws the wrapped lines: its advances, a line every DOTA.header.
            C.fitTextBox(text, box, lineWidth).lines.forEach((line, row) => {
              const advances = measureCategoryText(ctx, line).advances;
              let pen = 0;
              Array.from(line).forEach((ch, k) => {
                if (!/\s/u.test(ch)) inputs.push({ type: 'symbol', name: ch, text: ch, x: p.x + pen, y: p.y + row * DOTA.header, w: 30, h: 30, layer: layer.id });
                pen += advances[k] ?? 10.8;
              });
            });
          else
            rows.forEach((line, row) => {
              const chunks = separate
                ? Array.from(line).map((ch, i) => ({ text: ch, column: i }))
                : [{ text: line, column: 0 }];
              for (const chunk of chunks) {
                if (!chunk.text.trim()) continue;
                inputs.push({
                  type: separate ? 'symbol' : 'text',
                  name: chunk.text,
                  text: chunk.text,
                  x: p.x + chunk.column * 10.8,
                  y: p.y + row * 22,
                  w: separate ? 30 : Math.max(30, Array.from(chunk.text).length * 10.8),
                  h: 30,
                  layer: layer.id
                });
              }
            });
          items = newLayer
            ? C.addArtwork(doc, inputs).items
            : inputs.map((input) => C.entity(doc, input));
          if (!newLayer) doc.entities.push(...items);
        }
        selected = new Set(items.map((e) => e.id));
      });
      if (!applied) return;
      track('editor.import', { kind: 'ascii' }); // «Текст или ASCII-арт»: typed or pasted
      closeModal();
      setTool('select');
    };
    $('asciiText').focus();
  }
  // A text in a box wraps again: after its text or its box changed (core fitTextBox, boxSource).
  function rewrapBox(e, source = C.boxSource(e), box = e.box) {
    const fit = C.fitTextBox(source, box, lineWidth);
    Object.assign(e, { text: fit.text, name: fit.text, type: Array.from(fit.text).length === 1 ? 'symbol' : 'text', w: fit.box.w, h: fit.box.h, box: { ...fit.box, text: source } });
    delete e.rowGlyphs;
    delete e.rowText;
    delete e.textMetrics;
    return fit;
  }
  function resetGridView() {
    heroMotion = null;
    selected.clear();
    pickerGroupId = null;
    closeImageDialog();
    setMode('heroes');
    fit = true;
    updateZoom();
    render();
  }
  function switchGrid(index) {
    if (index === doc.configIndex) return;
    if (gesture) finishGesture(null, true);
    const changed = commit(() => {
      doc = C.switchConfig(doc, index);
      selected.clear();
      pickerGroupId = null;
    });
    if (changed) resetGridView();
  }
  function deleteGrid(index) {
    const config = C.configurations(doc).find((item) => item.index === index);
    if (!config || doc.source.configs.length < 2) return;
    openModal(
      t('Удалить сетку?'),
      `<p>${t('«{name}» исчезнет из этого файла. Остальные сетки не изменятся. Вернуть можно через Ctrl+Z.', { name: esc(config.name) })}</p>`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmDeleteGrid" class="button primary danger">${t('Удалить сетку')}</button>`,
      '', { icon: 'trash', tone: 'danger' }
    );
    $('confirmDeleteGrid').onclick = () => {
      if (gesture) finishGesture(null, true);
      const wasOpen = index === doc.configIndex;
      const removed = commit(() => {
        doc = C.removeConfig(doc, index);
        selected.clear();
        pickerGroupId = null;
      }, t('Сетка удалена · Ctrl+Z вернёт её'));
      closeModal();
      if (removed && wasOpen) resetGridView();
    };
    $('confirmDeleteGrid').focus();
  }
  // «Мета» (src/MetaDialog.jsx): a new grid of the strongest heroes per position, or a group's heroes
  // put in meta order (`groupId`); 'mine': the heroes of a Steam profile (src/MyHeroesDialog.jsx).
  function openMeta(request = null) {
    groupChoice = null;
    if (typeof request === 'number') {
      const group = doc.entities.find((e) => e.id === request && e.type === 'heroes');
      if (!group) return;
      metaDialog = { mode: 'sort', id: group.id, name: group.name, heroIds: [...group.heroIds] };
    } else metaDialog = { mode: request === 'group' || request === 'mine' ? request : 'grid' };
    publishUI();
  }
  // Every «add a group» button asks first: an ordinary group or a meta group (the user, 02.10.2026).
  function chooseGroup(button) {
    const box = button.getBoundingClientRect();
    // From the canvas's tool dock the menu opens to its right, from other buttons under them.
    groupChoice = { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom), side: !!button.closest('.tool-dock') };
    publishUI();
  }
  function chooseTemplate(kind = 'blank') {
    if (doc.source.configs.length >= C.MAX_CONFIGS) {
      toast(t('В одном файле допускается до 100 сеток.'), true);
      return;
    }
    const defaultName =
      kind === 'roles' ? t('Сетка по ролям') : kind === 'minimal' ? t('Мой пул героев') : t('Новая сетка');
    openModal(
      t('Новая сетка'),
      `<label class="field-label" for="newGridName">${t('Название сетки')}</label><input id="newGridName" maxlength="200" value="${esc(defaultName)}"><label class="field-label" for="newGridTemplate">${t('Начать с')}</label><select id="newGridTemplate"><option value="blank">${t('Пустая сетка')}</option><option value="roles">${t('Шаблон по ролям')}</option><option value="minimal">${t('Шаблон «Мой пул»')}</option></select>`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmNewGrid" class="button primary">${t('Создать сетку')}</button>`,
      '', { icon: 'files', lead: t('Добавится в {file} рядом с существующими сетками.', { file: esc(doc.fileName || 'hero_grid_config.json') }) }
    );
    $('newGridTemplate').value = kind;
    const create = () => {
      const name = $('newGridName').value.trim();
      if (!name) {
        $('newGridName').focus();
        return;
      }
      const template = $('newGridTemplate').value;
      const added = commit(() => {
        doc = C.addConfig(doc, name, template);
        selected.clear();
        pickerGroupId = null;
      }, t('Сетка добавлена в файл'));
      if (!added) return;
      if (template !== 'blank') track('editor.file', { action: 'template' });
      closeModal();
      resetGridView();
    };
    $('confirmNewGrid').onclick = create;
    $('newGridName').onkeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        create();
      }
    };
    $('newGridName').focus();
    $('newGridName').select();
  }
  function download(data, filename, type = 'application/json') {
    const url = URL.createObjectURL(new Blob([data], { type })),
      a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadProject() {
    download(
      JSON.stringify(doc, null, 2),
      (doc.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').slice(0, 80) || 'grid') + '.gridstudio.json'
    );
    track('editor.export', { type: 'project' });
    toast(t('Проект скачан: слои и настройки сохранены'));
  }
  async function openRecovery() {
    finishLiveEdit();
    openModal(t('Версии проекта'), `<p role="status" class="modal-loading">${t('Читаем сохранённые версии…')}</p>`, `<button id="downloadCurrentProject" class="button primary">${icon('download')}${t('Скачать текущий проект')}</button>`, 'versions',
      { icon: 'history', lead: t('Перед восстановлением текущая работа сохраняется отдельной копией. Файл проекта содержит все сетки, слои и подложку.') });
    $('downloadCurrentProject').onclick = downloadProject;
    const records = await projectStorage.records();
    if (disposed || !modal.open || !$('downloadCurrentProject')) return;
    const seen = new Set();
    const unique = records.filter((record) => { if (seen.has(record.raw)) return false; seen.add(record.raw); return true; });
    const warning = saveIndicator(localSaveStatus, cloudSaveStatus).detail || saveWarning || initial.issue;
    $('modalContent').querySelector('.modal-body').innerHTML =
      `${warning ? `<p class="recovery-warning" role="status">${esc(warning)}</p>` : ''}<div class="recovery-list">${unique.length ? unique.map((record, i) => `<div class="recovery-row"><span class="recovery-icon">${icon(i ? 'history' : 'check')}</span><div><strong>${esc(record.name)}</strong><small>${record.savedAt ? esc(new Date(record.savedAt).toLocaleString(locale)) : t('Сохранение старой версии')} · ${esc(t(record.reason))} · ${esc(record.version)}</small></div><div class="recovery-actions"><button class="button secondary compact" data-recovery-download="${i}">${t('Скачать')}</button>${record.valid ? `<button class="button secondary compact" data-recovery-restore="${i}">${t('Восстановить')}</button>` : `<span class="recovery-warning">${t('Не удалось прочитать')}</span>`}</div></div>`).join('') : `<p class="hint">${t('Пока нет копий. Они появятся после первого изменения.')}</p>`}</div>`;
    $('modalContent').querySelectorAll('[data-recovery-download]').forEach((button) => {
      button.onclick = () => download(unique[Number(button.dataset.recoveryDownload)].raw, `GridStudio-backup-${Date.now()}.gridstudio.json`);
    });
    $('modalContent').querySelectorAll('[data-recovery-restore]').forEach((button) => {
      button.onclick = async () => {
        button.disabled = true;
        try {
          const restored = await projectStorage.prepareRestore(unique[Number(button.dataset.recoveryRestore)].raw, doc);
          commit(() => { doc = restored; selected.clear(); }, t('Копия восстановлена. Отмена — Ctrl+Z'));
          closeModal();
        } catch (error) { toast(error.message, true, true); button.disabled = false; }
      };
    });
  }
  // Downloads hold on the hero-pick screen and at every resolution (core.mjs pickSafeCategories).
  const pickWidths = (line) => glyphWidths(ctx, line);
  const pickCount = (entries) => C.pickSafeCategories(entries.map((entry) => entry.category), pickWidths).length;
  function openExport() {
    finishLiveEdit();
    for (const state of [doc, ...Object.values(doc.configDrafts || {})])
      prepareTextMetrics(state.entities.filter((e) => e.rotation));
    let output;
    try {
      output = C.exportDota(doc, null, { widths: pickWidths });
    } catch (error) {
      toast(error.message, true);
      return;
    }
    // The load warning follows the row option below (exportWarnings), so it is not listed here.
    const categories = output.configs[doc.configIndex].categories,
      issues = C.warnings(doc, 0);
    const heroCount = categories.reduce((n, c) => n + c.hero_ids.length, 0);
    // How it gets into Dota: the file with the steps and the video (always first), or a PowerShell
    // command (Windows): the grid is stored on the site for a week (server/grid-installs.mjs) and the
    // command fetches a script that puts it into the folder of the account signed in to Steam.
    const windows = /win/i.test(navigator.userAgentData?.platform || navigator.platform || '');
    let method = 'file', command = null;
    const restoreCommand = installCommand(`${location.origin}/api/catalog/install/${lang === 'en' ? 'restore-en' : 'restore'}`);
    const grids = output.configs.length;
    openModal(
      t('Скачать для Dota 2'),
      `<div class="export-summary"><div>${icon('gauge')}<strong id="exportCategoryCount">${categories.length}</strong>${t('КАТЕГОРИЙ')}</div><div>${icon('heroes')}<strong>${heroCount}</strong>${t('ГЕРОЕВ')}</div><div>${icon('files')}<strong>${grids}</strong>${t('СЕТОК В ФАЙЛЕ')}</div></div>`
      + (grids > 1 ? `<p class="hint export-summary-note">${t('Категории и герои — у открытой сетки «{name}».', { name: esc(doc.name) })}</p>` : '')
      + `<div class="export-checks">${issues.length ? issues.map((w) => `<div class="export-warning">${esc(w)}</div>`).join('') : `<div class="export-ok">${icon('check')}${t('Объекты находятся внутри холста')}</div>`}<div id="exportWarnings"></div></div>`
      + `<fieldset class="choice-cards export-methods"><legend>${t('Как поставить в Dota')}</legend>`
      + `<label class="choice-card"><input type="radio" name="exportMethod" value="file"><span class="choice-icon">${icon('files')}</span><span><strong>${t('Файлом вручную')}</strong><small>${t('hero_grid_config.json и инструкция с видео')}</small></span></label>`
      + `<label class="choice-card"><input type="radio" name="exportMethod" value="command"${windows ? '' : ' disabled'}><span class="choice-icon">${icon('terminal')}</span><span><strong>${t('Командой PowerShell')}</strong><small>${windows ? t('Одна команда сама положит сетку в папку твоего аккаунта Steam') : t('Только для Windows')}</small></span></label></fieldset>`
      + `<section class="export-steps" data-method="command"><ol>`
      + `<li>${t('Скопируй команду:')}<div class="export-command" data-state="busy"><code id="exportCommand">${t('Готовим команду…')}</code><button type="button" class="icon-button" data-copy-command aria-label="${t('Скопировать команду')}" disabled>${icon('copy')}</button></div></li>`
      + `<li>${t('Открой PowerShell: нажми <kbd>Win</kbd>, набери <strong>PowerShell</strong> и нажми <kbd>Enter</kbd>.')}</li>`
      + `<li>${t('Вставь команду правым кликом или <kbd>Ctrl</kbd> + <kbd>V</kbd> и нажми <kbd>Enter</kbd>. Она сама найдёт папку аккаунта, открытого сейчас в Steam, попросит закрыть Dota 2 и заменит сетки, а прежние сохранит копией.')}</li>`
      + `<li>${t('Запусти Dota 2, открой «Герои» и выбери сетку в списке «Сортировка» внизу слева.')}</li></ol>`
      + `<p class="hint">${t('Команда работает 7 дней: сетка хранится на сайте только для неё. Чтобы оставить свои сетки из Dota, сначала добавь их сюда: «Добавить из файла».')}</p>`
      + `<p class="hint export-restore">${t('Вернуть прежние сетки:')} <code>${esc(restoreCommand)}</code><button type="button" class="icon-button" data-copy-restore aria-label="${t('Скопировать команду возврата')}">${icon('copy')}</button></p></section>`
      + `<section class="export-steps export-guide" data-method="file"><div id="exportVideoGuide"></div><ol><li>${t('Нажми «Скачать hero_grid_config.json» — браузер сохранит файл в «Загрузки».')}<div class="export-name-note"><p>${t('<strong>Имя файла должно быть ровно <code>hero_grid_config.json</code></strong> — Dota 2 читает только его.')}</p><ul><li>${t('Если в «Загрузках» уже был такой файл, браузер назовёт новый <code>hero_grid_config (1).json</code>. Переименуй его: убери « (1)».')}</li><li>${t('Если Windows не показывает «.json» в именах, впиши при переименовании только <code>hero_grid_config</code>, иначе получится <code>hero_grid_config.json.json</code>.')}</li></ul></div></li><li>${t('Закрой Dota 2 и сделай резервную копию существующего <strong>hero_grid_config.json</strong>.')}</li><li>${t('Найди папку своего аккаунта:')}${steamFolderMarkup()}<p class="steam-folder-note">${t('Код друга — это ID аккаунта в Dota 2. Если Steam установлен в другую папку, укажи её выше.')}</p></li><li>${BY_HAND ? t('<strong>Замени старый файл новым:</strong> скопируй <strong>hero_grid_config.json</strong> в эту папку с заменой; если папки cfg нет, создай её. В папке должен остаться один <strong>hero_grid_config.json</strong>.') : t('<strong>Замени старый файл новым:</strong> скопируй <strong>hero_grid_config.json</strong> в эту папку. Если Windows спросит про файл с таким же именем, выбери «Заменить файл в папке назначения». В папке должен остаться один <strong>hero_grid_config.json</strong>, файлы с другими именами Dota 2 не читает.')}</li><li>${t('Запусти Dota 2, открой «Герои» и выбери сетку в списке «Сортировка» внизу слева.')}</li></ol></section>`
      + `<details class="export-more"><summary>${t('Дополнительно')}</summary><label class="check-row export-row-option"><input id="compactExportRows" type="checkbox" checked>${t('Склеивать символы одной линии в строки')}</label><p class="hint">${t('Символы одной линии становятся одной категорией — файл в разы легче. Строки собраны так, что рисунок стоит на месте и на экране выбора героя, и при любом разрешении. Без склейки каждый символ — отдельная категория.')}</p>`
      + `<div class="export-project"><span><strong>${t('Файл проекта GridStudio')}</strong><small>${t('Слои, подложка и настройки — чтобы потом открыть в редакторе. Dota его не читает.')}</small></span><button id="downloadProject" class="button secondary compact">${icon('archive')}${t('Сохранить')}</button></div>`
      + `<p class="hint">${t('Отображение шрифта и портретов в игре может отличаться от превью.')}</p></details>`,
      `<div class="export-footer-side"><button id="shareCatalogGrid" class="button secondary">${icon('workshop')}${t('Опубликовать в мастерскую')}</button><button id="exportPng" class="button secondary">${icon('image')}${t('Экспортировать PNG')}</button></div><button id="downloadDota" class="button primary"></button>`,
      'export', { icon: 'download', lead: grids > 1 ? t('В Dota попадут все сетки файла: {count}', { count: grids }) : t('В Dota попадёт сетка «{name}»', { name: esc(doc.name) }) }
    );
    // The steps, with the video guide above them (src/video-guide.js); both go when the window closes.
    const stopSteamFolder = mountSteamFolder($('steamFolder'), icon), stopVideoGuide = mountVideoGuide($('exportVideoGuide'));
    exportGuideCleanup = () => { stopSteamFolder?.(); stopVideoGuide(); };
    const exportCurrent = () => C.exportDota(doc, null, { compactRows: $('compactExportRows').checked, widths: pickWidths });
    const exportWarnings = $('exportWarnings');
    // The count and the load warning follow the option (rows make fewer categories).
    const showCount = () => {
      let count;
      try { count = exportCurrent().configs[doc.configIndex].categories.length; } catch (error) { exportWarnings.innerHTML = `<div class="export-warning" role="alert">${esc(error.message)}</div>`; return; }
      $('exportCategoryCount').textContent = count;
      exportWarnings.innerHTML = count > 2000
        ? `<div class="export-warning" role="alert">${t('Более 2 000 категорий: возможны лаги и вылет Dota 2.')}</div>`
        : '';
    };
    $('compactExportRows').onchange = () => { showCount(); if (method === 'command') prepareCommand(); };
    exportWarnings.innerHTML = categories.length > 2000 ? `<div class="export-warning">${t('Более 2 000 категорий: возможны лаги и вылет Dota 2.')}</div>` : '';
    // The chosen way shows its steps and names the main button.
    const showMethod = (next) => {
      method = next;
      $('modalContent').querySelectorAll('[name="exportMethod"]').forEach((input) => { input.checked = input.value === method; });
      $('modalContent').querySelectorAll('.export-steps').forEach((section) => {
        section.hidden = section.dataset.method !== method;
        if (section.hidden) section.querySelector('video')?.pause();
      });
      $('downloadDota').innerHTML = method === 'command' ? `${icon('copy')}${t('Скопировать команду')}` : `${icon('download')}${t('Скачать hero_grid_config.json')}`;
      if (method === 'command') prepareCommand();
    };
    $('modalContent').querySelectorAll('[name="exportMethod"]').forEach((input) => { input.onchange = () => showMethod(input.value); });
    const copyText = async (text, done) => {
      try { await navigator.clipboard.writeText(text); toast(done); }
      catch { toast(t('Не удалось скопировать. Выдели команду и скопируй вручную.'), true); }
    };
    $('modalContent').querySelector('[data-copy-restore]').onclick = () => copyText(restoreCommand, t('Команда возврата скопирована'));
    $('modalContent').querySelector('[data-copy-command]').onclick = () => {
      if (!command) return;
      copyText(command.text, t('Команда скопирована: вставь её в PowerShell'));
      track('editor.export', { type: 'command' });
    };
    // The grid goes to the site once per content: the same file keeps its command.
    async function makeCommand(json) {
      if (command?.json === json) return command.text;
      const response = await fetch('/api/catalog/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grid: JSON.parse(json), lang }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 413 ? t('Сетка слишком большая для команды. Скачай её файлом.') : translateMessage(result.error) || t('Не удалось связаться с сервером. Попробуй ещё раз.'));
      command = { json, text: installCommand(result.address) };
      return command.text;
    }
    // The command is ready as soon as the way is chosen (and again when the file changes); the
    // newest request wins.
    const commandBox = $('exportCommand').closest('.export-command');
    let preparing = null;
    function showCommand(text, state) {
      commandBox.dataset.state = state;
      $('exportCommand').textContent = text;
      commandBox.querySelector('[data-copy-command]').disabled = state !== 'ready';
    }
    async function prepareCommand() {
      let json;
      try { json = JSON.stringify(withGridNote(exportCurrent(), t(GRID_NOTE))); } catch (error) { showCommand(error.message, 'error'); return null; }
      if (command?.json === json) { showCommand(command.text, 'ready'); return command.text; }
      showCommand(t('Готовим команду…'), 'busy');
      const request = preparing = makeCommand(json);
      try {
        const text = await request;
        if (preparing === request && modal.open) showCommand(text, 'ready');
        return text;
      } catch (error) {
        if (preparing === request && modal.open) showCommand(error.message, 'error');
        return null;
      }
    }
    showMethod(method);
    $('downloadProject').onclick = downloadProject;
    $('downloadDota').onclick = async (event) => {
      let output;
      try { output = exportCurrent(); } catch (error) { toast(error.message, true); return; }
      if (method !== 'command') {
        download(JSON.stringify(withGridNote(output, t(GRID_NOTE)), null, 2), 'hero_grid_config.json');
        track('editor.export', { type: 'dota' });
        closeModal();
        return toast(t('hero_grid_config.json скачан'));
      }
      const button = event.currentTarget;
      button.disabled = true; button.setAttribute('aria-busy', 'true');
      try {
        const text = await prepareCommand();
        if (text && modal.open) { await copyText(text, t('Команда скопирована: вставь её в PowerShell')); track('editor.export', { type: 'command' }); }
      } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
    };
    $('exportPng').onclick = openPngExport;
    $('shareCatalogGrid').onclick = () => {
      try {
        const grid = selectedCatalogGrid(doc, (text) => measureCategoryWidth(ctx, text));
        modal.close();
        window.dispatchEvent(new CustomEvent('gridstudio:share', { detail: grid }));
      } catch (error) { toast(error.message, true); }
    };
  }
  // «Экспортировать PNG» (asked for on 2026-10-18): the open grid as a picture, painted by grid-picture.mjs
  // with the editor's own layout and the canvas font. Looks: as in Dota (the hero page's backdrop), on a
  // transparent background, or the sketch — black glyphs on white. Cropped past the frame as the Dota
  // export is; the whole canvas or just the drawing; 1×, 2× or 4×.
  const imageReady = (image) => new Promise((resolve) => {
    if (!image || image.complete) return resolve();
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', resolve, { once: true });
  });
  async function paintPicture(options, scale = options.scale) {
    const look = options.look === 'sketch' ? sketchLook(options.heroes) : GAME_LOOK;
    const area = pictureArea(doc, { area: options.area, look, measure: ink });
    const background = options.look === 'transparent' ? 'transparent' : 'dota';
    await document.fonts?.ready;
    const backdrop = {};
    if (!look.sketch && background === 'dota') {
      const beyond = area.x < 0 || area.y < 0 || area.x + area.w > C.WIDTH || area.y + area.h > C.HEIGHT;
      [backdrop.grid, backdrop.screen] = await Promise.all([gridBackgroundImage(scale > 1), beyond ? gridScreenImage() : null]);
    }
    // Portraits sharp at the picture's size: the full one for cards taller than the half-size one.
    const full = new Set();
    for (const e of doc.entities)
      if (e.type === 'heroes' && (C.heroLayout(e)?.cardH || 0) * scale > PORTRAIT_MD_HEIGHT) for (const id of e.heroIds) full.add(id);
    const heroes = pictureHeroes(doc, look);
    await Promise.all(heroes.map((id) => imageReady(loadPortrait(id, full.has(id)))));
    const ready = (image) => (image?.complete && image.naturalWidth ? image : null);
    const portrait = (id, height) => {
      const image = (height > PORTRAIT_MD_HEIGHT && ready(portraits.get(`${id}:full`))) || ready(portraits.get(id)) || ready(portraits.get(`${id}:full`));
      return image ? { image, crop: heroById.get(id)?.portraitCrop } : null;
    };
    const size = pictureSize(area, scale), picture = document.createElement('canvas');
    picture.width = size.width; picture.height = size.height;
    renderPicture(picture.getContext('2d'), doc, { area, scale, look, background, backdrop, portrait });
    return { picture, area, size };
  }
  function openPngExport() {
    finishLiveEdit();
    prepareTextMetrics(doc.entities.filter((e) => e.rotation));
    const sketch = C.cleanSketch(doc.sketch);
    const options = { look: sketch ? 'sketch' : 'dota', heroes: sketch?.heroes || 'outline', scale: 2, area: 'canvas' };
    const hasHeroes = doc.entities.some((e) => e.type === 'heroes' && doc.layers.find((l) => l.id === e.layer)?.visible);
    const card = (value, mark, title, note) => `<label class="choice-card"><input type="radio" name="pngLook" value="${value}"${options.look === value ? ' checked' : ''}><span class="choice-icon">${icon(mark)}</span><span><strong>${title}</strong><small>${note}</small></span></label>`;
    const chips = (name, items) => `<div class="png-chips" role="radiogroup">${items.map(([value, label]) => `<label class="png-chip"><input type="radio" name="${name}" value="${value}"${String(options[name.replace('png', '').toLowerCase()]) === String(value) ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div>`;
    openModal(
      t('Экспортировать PNG'),
      `<div class="png-preview" id="pngPreviewBox"><canvas id="pngPreview" aria-label="${t('Превью картинки')}"></canvas></div>`
      + `<fieldset class="choice-cards png-looks"><legend>${t('Вид')}</legend>${card('dota', 'image', t('Как в Dota'), t('На фоне страницы «Герои»'))}${card('transparent', 'layers', t('Прозрачный фон'), t('Только символы и герои'))}${card('sketch', 'pen', t('Эскиз'), t('Белый фон, чёрные символы'))}</fieldset>`
      + `<div class="png-options">`
      + (hasHeroes ? `<div class="png-option" id="pngHeroesOption"><span class="field-label">${t('Герои в эскизе')}</span>${chips('pngHeroes', [['outline', t('Контуром')], ['hidden', t('Скрыть')]])}</div>` : '')
      + `<div class="png-option"><span class="field-label">${t('Масштаб')}</span>${chips('pngScale', PNG_SCALES.map((scale) => [scale, `${scale}×`]))}</div>`
      + `<div class="png-option"><span class="field-label">${t('Область')}</span>${chips('pngArea', [['canvas', t('Весь холст')], ['content', t('По рисунку')]])}</div></div>`
      + `<p class="hint png-size" id="pngSize" role="status"></p>`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="downloadPng" class="button primary">${icon('download')}${t('Скачать PNG')}</button>`,
      'png', { icon: 'image', lead: t('Картинка сетки «{name}»', { name: esc(doc.name) }) }
    );
    const body = $('modalContent');
    let job = 0;
    async function update() {
      const look = options.look === 'sketch' ? sketchLook(options.heroes) : GAME_LOOK;
      const area = pictureArea(doc, { area: options.area, look, measure: ink });
      // A scale the browser cannot hold is offered no more; the largest one left is taken instead.
      body.querySelectorAll('[name="pngScale"]').forEach((input) => { input.disabled = !scaleFits(area, Number(input.value)); });
      if (!scaleFits(area, options.scale)) {
        options.scale = [...PNG_SCALES].reverse().find((scale) => scaleFits(area, scale)) || 1;
        body.querySelectorAll('[name="pngScale"]').forEach((input) => { input.checked = Number(input.value) === options.scale; });
      }
      const option = $('pngHeroesOption');
      if (option) option.hidden = options.look !== 'sketch';
      const { width, height } = pictureSize(area, options.scale);
      $('pngSize').textContent = t('{width} × {height} px · {file}', { width, height, file: pngName() });
      $('pngPreviewBox').dataset.look = options.look;
      const request = ++job, box = $('pngPreviewBox').getBoundingClientRect();
      const scale = Math.min(2, Math.max(0.1, (Math.max(320, box.width) * Math.min(window.devicePixelRatio || 1, 2)) / area.w));
      const { picture } = await paintPicture(options, scale);
      if (request !== job || !modal.open || !$('pngPreview')) return;
      const view = $('pngPreview');
      view.width = picture.width; view.height = picture.height;
      view.style.aspectRatio = `${area.w} / ${area.h}`;
      view.getContext('2d').drawImage(picture, 0, 0);
    }
    const pngName = () => pictureFileName(doc.name, options.look === 'sketch' ? ` (${t('эскиз')})` : '');
    body.querySelectorAll('[name="pngLook"], [name="pngHeroes"], [name="pngScale"], [name="pngArea"]').forEach((input) => {
      input.onchange = () => {
        const key = input.name.replace('png', '').toLowerCase();
        options[key] = key === 'scale' ? Number(input.value) : input.value;
        update();
      };
    });
    update();
    $('downloadPng').onclick = async (event) => {
      const button = event.currentTarget;
      button.disabled = true; button.setAttribute('aria-busy', 'true');
      try {
        const { picture } = await paintPicture(options);
        const blob = await new Promise((resolve) => picture.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error(t('Браузер не смог собрать такую большую картинку. Выбери масштаб меньше.'));
        download(blob, pngName(), 'image/png');
        track('editor.export', { type: options.look === 'sketch' ? 'sketch' : 'png' });
        closeModal();
        toast(t('{file} скачан', { file: pngName() }));
      } catch (error) {
        toast(error.message || t('Не удалось собрать картинку.'), true, true);
      } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
    };
  }
  let importRequest = 0;
  async function importFiles(files) {
    if (!files.length) return;
    finishLiveEdit();
    const request = ++importRequest;
    $('importButton').disabled = true;
    $('importButton').setAttribute('aria-busy', 'true');
    try {
      const imported = await readGridFiles(files);
      if (disposed || request !== importRequest) return;
      const count = imported.reduce((n, file) => n + file.doc.source.configs.length, 0);
      const repairs = imported.flatMap((file) => file.doc.importRepairs || []);
      const repaired = repairs.filter((r) => !r.dropped).length, dropped = repairs.reduce((n, r) => n + (r.dropped || 0), 0);
      const current = doc.source.configs.length;
      const canAppend = current + count <= C.MAX_CONFIGS;
      openModal(
        t('Загрузить сетки'),
        `<ul class="grid-import-files">${imported.map(({ name, doc: incoming }) => `<li><strong>${esc(name)}</strong><span>${C.configurations(incoming).map((grid) => esc(grid.name || t('Без названия'))).join(' · ')}</span></li>`).join('')}</ul>${repaired ? `<div class="export-warning">${t('Исправлены нулевые или отрицательные размеры {count} категорий. Позиции символов и пропорции рисунка сохранены. Для текста восстановлен блок 30 × 30; для героев — положительные размеры.', { count: repaired })}</div>` : ''}${dropped ? `<div class="export-warning">${t('Убраны пустые места в списках героев ({count}): Dota записывает их как -1, когда героя убирают из категории.', { count: dropped })}</div>` : ''}<fieldset class="grid-import-modes choice-cards"><legend>${t('Как загрузить')}</legend><label class="grid-import-option choice-card"><input type="radio" name="gridImportMode" value="append" ${canAppend ? 'checked' : 'disabled'}><span class="choice-icon">${icon('plus')}</span><span><strong>${t('Добавить к текущим')}</strong><small>${canAppend ? t('Текущие {current} + выбранные {count} = {total} сеток. Текущая сетка останется открытой.', { current, count, total: current + count }) : t('Вместе получится больше 100 сеток. Открой выбранные файлы отдельно.')}</small></span></label><label class="grid-import-option choice-card"><input type="radio" name="gridImportMode" value="replace" ${canAppend ? '' : 'checked'}><span class="choice-icon">${icon('replace')}</span><span><strong>${t('Открыть вместо текущих')}</strong><small>${t('В файле будет {count} сеток. Замену можно отменить через Ctrl+Z.', { count })}</small></span></label></fieldset><p class="hint">${t('Сетки с одинаковыми именами сохранятся отдельно. Название и расширение файла не имеют значения.')}</p>`,
        `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmGridImport" class="button primary">${t('Добавить сетки')}</button>`,
        '', { icon: 'import', lead: t('Выбрано файлов: {files} · сеток: {grids}', { files: `<strong>${imported.length}</strong>`, grids: `<strong>${count}</strong>` }) }
      );
      const chosenMode = () => $('modalContent').querySelector('[name="gridImportMode"]:checked').value;
      const updateAction = () => {
        $('confirmGridImport').textContent = chosenMode() === 'append' ? t('Добавить сетки') : t('Открыть сетки');
      };
      $('modalContent').querySelectorAll('[name="gridImportMode"]').forEach((input) => {
        input.onchange = updateAction;
      });
      updateAction();
      $('confirmGridImport').onclick = () => {
        const append = chosenMode() === 'append';
        const opened = commit(() => {
          const incoming = imported.map((file) => file.doc);
          doc = append ? C.appendConfigs(doc, incoming) : C.keepSketch(doc, C.appendConfigs(incoming[0], incoming.slice(1)));
          if (!append) {
            selected.clear();
            pickerGroupId = null;
          }
        }, append ? t('Сетки добавлены · всего: {count}', { count: current + count }) : t('Сетки открыты · всего: {count}', { count }));
        if (opened) {
          for (const kind of new Set(imported.map((file) => (file.project ? 'project' : 'json')))) track('editor.import', { kind });
          if (!append) resetGridView();
          closeModal();
        }
      };
    } catch (error) {
      if (!disposed && request === importRequest) toast(error.message, true);
    } finally {
      if (!disposed && request === importRequest) {
        $('importButton').disabled = false;
        $('importButton').removeAttribute('aria-busy');
      }
    }
  }
  let imageCloseTimer;
  function releaseSourceImage() {
    $('imageOriginal').removeAttribute('src');
    $('sourcePreview').removeAttribute('src');
    if (sourceImageURL) URL.revokeObjectURL(sourceImageURL);
    sourceImageURL = null;
  }
  function clearImageDraft() {
    imageRequest++;
    shownRevision = fullRevision = ++convertRevision;
    styleRevision++;
    cancelAnimationFrame(convertFrame);
    dropDraft(rowDrafts);
    dropDraft(traceDrafts);
    sliding = false;
    conversionFinal = false;
    imagePixels = null;
    pointsDraftPixels = null;
    conversionPoints = [];
    sourceFilename = '';
    $('applyImage').disabled = true;
    $('imageCategoryWarning').replaceChildren();
  }
  function closeImageDialog() {
    clearImageDraft();
    if (!imageDialog.open || imageDialog.classList.contains('closing')) return;
    imageDialog.classList.add('closing');
    imageCloseTimer = setTimeout(
      () => {
        imageDialog.close();
        imageDialog.classList.remove('closing');
        releaseSourceImage();
        $('imageSource').hidden = true;
      },
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150
    );
  }
  function renderImagePreview() {
    $('imageCanvasDimensions').textContent = `${workspace().w} × ${workspace().h}`;
    if (disposed || !imageDialog.open) return;
    const host = $('imagePreviewViewport'),
      previewCanvas = $('imagePreview');
    if (!host.clientWidth || !host.clientHeight) return;
    const scale = Math.max(
      0.05,
      Math.min((host.clientWidth - 32) / workspace().w, (host.clientHeight - 32) / workspace().h)
    );
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    previewCanvas.width = Math.round(workspace().w * scale * dpr);
    previewCanvas.height = Math.round(workspace().h * scale * dpr);
    previewCanvas.style.width = workspace().w * scale + 'px';
    previewCanvas.style.height = workspace().h * scale + 'px';
    const context = previewCanvas.getContext('2d');
    context.setTransform(
      previewCanvas.width / workspace().w,
      0,
      0,
      previewCanvas.height / workspace().h,
      0,
      0
    );
    context.fillStyle = '#191821';
    context.fillRect(0, 0, workspace().w, workspace().h);
    for (const point of conversionPoints) drawCategoryLabel(context, point.ch, point.x, point.y);
  }
  document.querySelectorAll('[data-image-view]').forEach((button) => {
    button.onclick = () => {
      imageDialog.dataset.view = button.dataset.imageView;
      document.querySelectorAll('[data-image-view]').forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      renderImagePreview();
    };
  });
  $('closeImage').onclick = closeImageDialog;
  $('cancelImage').onclick = closeImageDialog;
  listen(imageDialog, 'cancel', (event) => {
    event.preventDefault();
    closeImageDialog();
  });
  listen(imageDialog, 'click', (event) => {
    if (event.target !== imageDialog) return;
    const bounds = imageDialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      closeImageDialog();
  });
  async function loadImage(file) {
    if (disposed || !file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast(t('Максимальный размер изображения — 20 МБ.'), true);
      return;
    }
    if (
      !/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type) &&
      !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)
    ) {
      toast(t('Поддерживаются PNG, JPG, WebP, GIF и BMP.'), true);
      return;
    }
    const request = ++imageRequest,
      url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      if (disposed || request !== imageRequest) {
        URL.revokeObjectURL(url);
        return;
      }
      if (img.naturalWidth * img.naturalHeight > 60000000) {
        URL.revokeObjectURL(url);
        toast(t('Изображение больше 60 мегапикселей. Уменьши его перед загрузкой.'), true);
        return;
      }
      const scale = Math.min(500 / img.naturalWidth, 500 / img.naturalHeight, 1),
        cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
      cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(img, 0, 0, cv.width, cv.height);
      imagePixels = c.getImageData(0, 0, cv.width, cv.height);
      releaseSourceImage();
      sourceImageURL = url;
      $('imageOriginal').src = url;
      $('sourceDimensions').textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
      $('sourcePreview').src = cv.toDataURL('image/png');
      $('sourceName').textContent = file.name;
      sourceFilename = file.name;
      track('editor.import', { kind: 'image' });
      $('imageSource').hidden = false;
      if (gesture) finishGesture(null, true);
      pickerGroupId = null;
      publishUI();
      clearTimeout(imageCloseTimer);
      imageDialog.classList.remove('closing');
      conversionPoints = [];
      $('imageCategoryWarning').replaceChildren();
      if (!imageDialog.open) imageDialog.showModal();
      renderImagePreview();
      scheduleConversion();
      buildStyleStrip();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (disposed || request !== imageRequest) return;
      toast(t('Не удалось прочитать изображение.'), true, true);
    };
    img.src = url;
  }
  function readImageSettings() {
    const settings = { ...imageSettings, maxCats: Number($('imageLimit').value) };
    for (const { id, key } of IMAGE_RANGES) settings[key] = Number($(id).value);
    for (const { id, key } of IMAGE_CHECKS) settings[key] = $(id).checked;
    for (const { id, key } of IMAGE_TEXT_FIELDS) settings[key] = $(id).value || IMAGE_DEFAULTS[key];
    return settings;
  }
  function readRowSettings() {
    const settings = { ...ROW_DEFAULTS };
    for (const { id, key } of ROW_RANGES) settings[key] = Number($(id).value);
    for (const { id, key } of ROW_SELECTS) settings[key] = $(id).value;
    settings.customGlyphs = $('rowCustomGlyphs').value;
    return settings;
  }
  function readTraceSettings() {
    const settings = { ...TRACE_DEFAULTS };
    for (const { id, key } of TRACE_RANGES) settings[key] = Number($(id).value);
    for (const { id, key } of TRACE_SELECTS) settings[key] = $(id).value;
    settings.pack = $('tracePack').checked;
    return settings;
  }
  // The style strip (IMAGE_STYLES): a card per look with a thumbnail of the loaded picture. The
  // thumbnails are computed one after another, rows and dots in workers of their own, so the main
  // preview is never cancelled; a newer picture drops them (styleRevision).
  let styleRevision = 0, styleSelected = null;
  const thumbJobs = { rows: { worker: null, busy: false }, trace: { worker: null, busy: false } };
  function styleSettings(style) {
    if (style.method === 'rows') return { ...ROW_DEFAULTS, ...style.rows };
    if (style.method === 'trace') return { ...TRACE_DEFAULTS, ...style.trace };
    const settings = { ...IMAGE_DEFAULTS, ...D.presets[style.preset], maxCats: style.maxCats || 1000 };
    for (const { key } of IMAGE_RANGES) settings[key] = Number(settings[key]);
    for (const { key } of IMAGE_CHECKS) settings[key] = !!settings[key];
    return settings;
  }
  async function stylePoints(style, settings) {
    const area = workspace();
    if (style.method === 'points') return convertWithStats(imagePixels, settings, area).points;
    const fill = settings.fill / 100;
    const scale = Math.min(((area.w - 30) * fill) / imagePixels.width, ((area.h - 30) * fill) / imagePixels.height);
    const width = Math.max(8, Math.round(imagePixels.width * scale)), height = Math.max(8, Math.round(imagePixels.height * scale));
    const luma = rowLuma(imagePixels, width, height), left = (area.w - width) / 2, top = (area.h - height) / 2;
    if (style.method === 'rows') {
      const atlas = await rowAtlasFor(ROW_GLYPH_SETS[settings.glyphs] || ROW_GLYPH_SETS.all, rowBandTop(settings));
      const result = await workerJob(thumbJobs.rows, () => new Worker(new URL('./ascii-rows.worker.mjs', import.meta.url), { type: 'module' }),
        { id: 0, luma, width, height, settings, glyphs: atlas.glyphs, pairs: atlas.pairs });
      return result.rows.map((row) => ({ ch: row.text, x: left + row.x - DOTA.listPadding, y: top + row.y - atlas.bandTop }));
    }
    const result = await workerJob(thumbJobs.trace, () => new Worker(new URL('./dot-trace.worker.mjs', import.meta.url), { type: 'module' }), { id: 0, luma, width, height, settings });
    const ink = measureCategoryInk(ctx, '.');
    return result.dots.map(([x, y]) => ({ ch: '.', x: left + x - ink.x - ink.w / 2, y: top + y - ink.y - ink.h / 2 }));
  }
  // A thumbnail: every label drawn small in the game font, on the editor's canvas colour.
  function drawStyleThumb(canvas, points) {
    const area = workspace(), ratio = Math.min(2, devicePixelRatio || 1), width = canvas.clientWidth || 132;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(width * ratio * area.h / area.w);
    const context = canvas.getContext('2d'), scale = canvas.width / area.w;
    context.fillStyle = '#191821'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#c3cad6'; context.font = `600 ${Math.max(3, DOTA.fontSize * scale * 1.3)}px StudioRadiance, sans-serif`;
    for (const point of points) context.fillText(String(point.ch).toUpperCase(), (point.x + DOTA.listPadding) * scale, (point.y + DOTA.fontSize * 0.857) * scale);
  }
  async function buildStyleStrip() {
    const revision = ++styleRevision, strip = $('imageStyles');
    strip.replaceChildren(...IMAGE_STYLES.map((style) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'image-style'; button.dataset.style = style.id;
      button.setAttribute('aria-pressed', String(style.id === styleSelected));
      button.innerHTML = `<canvas aria-hidden="true"></canvas><span>${esc(t(style.label))}</span>`;
      button.onclick = () => applyStyle(style);
      return button;
    }));
    await document.fonts.load(ROW_FONT).catch(() => {});
    for (const style of IMAGE_STYLES) {
      if (disposed || revision !== styleRevision || !imagePixels || !imageDialog.open) return;
      const button = strip.querySelector(`[data-style="${style.id}"]`);
      try {
        const points = await stylePoints(style, styleSettings(style));
        if (revision !== styleRevision) return;
        drawStyleThumb(button.querySelector('canvas'), points);
        button.classList.add('is-ready');
      } catch { button.classList.add('is-failed'); }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  function applyStyle(style) {
    styleSelected = style.id;
    $('imageStyles').querySelectorAll('[data-style]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.style === style.id)));
    const settings = styleSettings(style);
    if (imageMethod !== style.method) {
      imageMethod = style.method;
      try { localStorage.setItem(IMAGE_METHOD_KEY, imageMethod); } catch { /* Only the choice is forgotten. */ }
      showImageMethod(); conversionPoints = []; renderImagePreview();
    }
    if (style.method === 'points') { applyPreset(settings); $('imagePreset').value = style.preset; return; }
    const fields = style.method === 'rows' ? [...ROW_RANGES, ...ROW_SELECTS] : [...TRACE_RANGES, ...TRACE_SELECTS];
    for (const { id, key } of fields) if (key in settings) $(id).value = settings[key];
    if (style.method === 'trace') $('tracePack').checked = !!settings.pack;
    scheduleConversion();
  }
  // Rows and dots are computed in workers; a newer request replaces one that is still running.
  function workerJob(jobs, create, message) {
    if (jobs.worker && jobs.busy) { jobs.worker.terminate(); jobs.worker = null; }
    const worker = (jobs.worker ||= create());
    jobs.busy = true;
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => { jobs.busy = false; if (data.error) reject(new Error(data.error)); else resolve(data); };
      worker.onerror = (event) => { jobs.busy = false; event.preventDefault(); reject(new Error('Image worker failed')); };
      worker.postMessage(message, [message.luma.buffer]);
    });
  }
  // A full-quality job that a newer request made stale only takes a core: stop it.
  function stopJob(jobs) {
    if (jobs.worker && jobs.busy) { jobs.worker.terminate(); jobs.worker = null; jobs.busy = false; }
  }
  // Drafts while a slider moves are never cut short: replacing the running one every frame
  // would show nothing until the slider stopped. A busy draft worker keeps only the newest
  // request (an older waiting one resolves with null) and takes it when it is done; build()
  // makes the message then, so skipped requests cost nothing.
  function draftJob(jobs, create, build) {
    return new Promise((resolve, reject) => {
      jobs.waiting?.resolve(null);
      jobs.waiting = { build, resolve, reject };
      if (!jobs.busy) nextDraft(jobs, create);
    });
  }
  function dropDraft(jobs) {
    jobs.waiting?.resolve(null);
    jobs.waiting = null;
  }
  function nextDraft(jobs, create) {
    const job = jobs.waiting;
    jobs.waiting = null;
    if (!job || disposed) return;
    let message;
    try { message = job.build(); } catch (error) { job.reject(error); nextDraft(jobs, create); return; }
    const worker = (jobs.worker ||= create());
    jobs.busy = true;
    const settle = (finish) => { jobs.busy = false; finish(); nextDraft(jobs, create); };
    worker.onmessage = ({ data }) => settle(() => (data.error ? job.reject(new Error(data.error)) : job.resolve(data)));
    worker.onerror = (event) => {
      event.preventDefault(); worker.terminate(); jobs.worker = null;
      settle(() => job.reject(new Error('Image worker failed')));
    };
    worker.postMessage(message, [message.luma.buffer]);
  }
  const rowsWorker = () => new Worker(new URL('./ascii-rows.worker.mjs', import.meta.url), { type: 'module' });
  const traceWorker = () => new Worker(new URL('./dot-trace.worker.mjs', import.meta.url), { type: 'module' });
  function rowAtlasFor(glyphs, bandTop) {
    const key = `${bandTop}:${glyphs}`;
    if (!rowAtlases.has(key))
      rowAtlases.set(key, document.fonts.load(ROW_FONT).then(() =>
        rowAtlas(glyphs, (width, height) => Object.assign(document.createElement('canvas'), { width, height }), ROW_FONT, bandTop)));
    return rowAtlases.get(key);
  }
  // Live sliders, like the menu background's. While a slider moves the preview is converted
  // once a frame with the newest value. A method whose last full conversion took longer than
  // LIVE_MS is drafted from a smaller picture meanwhile, and the full result follows on
  // release. The draft's scale follows its timings: the cost grows about as scale^2.5 in all
  // three methods. Apply stays disabled until the preview shows a full result of the current
  // settings.
  const LIVE_MS = 50, DRAFT_MS = { points: 25, rows: 40, trace: 40 };
  const DRAFT_STATUS = t('Черновой предпросмотр — точный результат, когда отпустишь ползунок.');
  const liveCost = { points: 0, rows: 0, trace: 0 }, liveScale = { points: 1, rows: 1, trace: 1 };
  function noteCost(method, scale, spent) {
    if (!(spent > 0)) return;
    if (scale === 1) liveCost[method] = spent;
    liveScale[method] = scale * (DRAFT_MS[method] / spent) ** 0.4;
  }
  function draftScale(method) {
    // A drag's first frame measures the full conversion again when the last one was close:
    // the first conversion of a picture runs cold and slower.
    const probe = liveProbe && liveCost[method] <= LIVE_MS * 2;
    liveProbe = false;
    if (probe || liveCost[method] <= LIVE_MS) return 1;
    // Steps of 0.05 keep a scaled picture cached through a drag.
    return Math.round(Math.max(0.25, Math.min(0.9, liveScale[method])) * 20) / 20;
  }
  // What the preview shows: a newer result replaces an older one, and once a full result is
  // asked for, a draft asked for before it is not shown any more.
  const fresh = (revision) => !disposed && !!imagePixels && imageDialog.open && revision > shownRevision && revision >= fullRevision;
  function showDraft(revision, points) {
    shownRevision = revision;
    conversionPoints = points;
    $('conversionStatus').textContent = DRAFT_STATUS;
    renderImagePreview();
  }
  // A full result; Apply only if nothing newer was asked for since.
  function showFinal(revision, points) {
    shownRevision = revision;
    conversionPoints = points;
    conversionFinal = revision === convertRevision;
    $('applyImage').disabled = !points.length || !conversionFinal;
  }
  function showFailure(revision) {
    shownRevision = revision;
    conversionPoints = [];
    $('imageCategoryWarning').replaceChildren();
    $('conversionStatus').textContent = t('Не удалось обработать изображение. Попробуй другой файл.');
    renderImagePreview();
  }
  // The art box on the canvas: the picture fitted at `fill` percent.
  function artSize(percent) {
    const area = workspace(), fill = percent / 100;
    const scale = Math.min(((area.w - 30) * fill) / imagePixels.width, ((area.h - 30) * fill) / imagePixels.height);
    return { area, width: Math.max(8, Math.round(imagePixels.width * scale)), height: Math.max(8, Math.round(imagePixels.height * scale)) };
  }
  function prepareRows(draft) {
    const settings = readRowSettings();
    for (const { id } of ROW_RANGES) $(id + 'Number').value = $(id).value;
    const custom = settings.glyphs === 'custom';
    const { glyphs, skipped } = custom ? rowGlyphs(settings.customGlyphs) : { glyphs: ROW_GLYPH_SETS[settings.glyphs] || ROW_GLYPH_SETS.all, skipped: '' };
    $('rowCustomField').hidden = !custom;
    // Dots set their own row step.
    $('rowPitch').disabled = $('rowPitchNumber').disabled = settings.glyphs === 'dots';
    $('rowGlyphsHint').hidden = !custom;
    $('rowGlyphsHint').textContent = skipped
      ? t('Нет в шрифте Dota, пропущены: {glyphs}', { glyphs: skipped })
      : t('Пробел добавляется сам. Строчные буквы игра показывает заглавными.');
    if (!imagePixels || !imageDialog.open) return null;
    $('imageCategoryWarning').replaceChildren();
    $('applyImage').disabled = true;
    if (Array.from(glyphs).length < 2) {
      shownRevision = convertRevision;
      conversionPoints = [];
      $('conversionStatus').textContent = t('Добавь в набор хотя бы один символ, кроме пробела.');
      renderImagePreview();
      return null;
    }
    return (revision) => convertRows(revision, settings, glyphs, draft);
  }
  async function convertRows(revision, settings, glyphs, draft) {
    // The row step must stay whole pixels at a draft's size (rowDraftScale).
    const scale = draft ? rowDraftScale(settings, draftScale('rows')) : 1;
    // A live full-size conversion keeps the last result's line: no flicker every frame.
    if (scale < 1 || !draft) $('conversionStatus').textContent = scale < 1 ? DRAFT_STATUS : t('Подбираем символы…');
    try {
      const { area, width, height } = artSize(settings.fill);
      const atlas = await rowAtlasFor(glyphs, rowBandTop(settings));
      if (!fresh(revision)) return;
      let result;
      if (!draft) {
        dropDraft(rowDrafts);
        result = await workerJob(rowsJobs, rowsWorker, { id: revision, luma: rowLuma(imagePixels, width, height), width, height, settings, glyphs: atlas.glyphs, pairs: atlas.pairs });
      } else {
        stopJob(rowsJobs);
        result = await draftJob(rowDrafts, rowsWorker, () => {
          const w = Math.max(4, Math.round(width * scale)), h = Math.max(4, Math.round(height * scale));
          return { id: revision, luma: rowLuma(imagePixels, w, h), width: w, height: h, settings, glyphs: atlas.glyphs, pairs: atlas.pairs, scale };
        });
      }
      if (!result || !fresh(revision)) return;
      noteCost('rows', scale, result.spent);
      // Row positions are pen positions inside the art; a label draws its text 4px in.
      const left = (area.w - width) / 2, top = (area.h - height) / 2;
      const points = result.rows.map((row) => ({ ch: row.text, x: left + row.x / scale - DOTA.listPadding, y: top + row.y / scale - atlas.bandTop }));
      if (scale < 1) return showDraft(revision, points);
      showFinal(revision, points);
      const count = points.length, chars = result.rows.reduce((sum, row) => sum + Array.from(row.text.replace(/ /g, '')).length, 0);
      $('conversionStatus').textContent = count
        ? `${count} ${plural(count, ['строка', 'строки', 'строк'], ['row', 'rows'])} = ${count} ${plural(count, ['категория', 'категории', 'категорий'], ['category', 'categories'])} · ${tn(chars, ['символ', 'символа', 'символов'], ['symbol', 'symbols'])} · ${width} × ${height} px · ${result.ink === 'dark' ? t('символами тёмные места') : t('символами светлые места')}`
        : t('Рисунок получился пустым. Попробуй другой режим или «Рисовать символами».');
      renderImagePreview();
    } catch {
      if (fresh(revision)) showFailure(revision);
    }
  }
  function categoryAlert(count) {
    $('imageCategoryWarning').innerHTML = count > 2000
      ? `<div class="category-warning" role="alert"><span>!</span><div><strong>${t('{count} категорий в изображении', { count: count.toLocaleString(locale) })}</strong><p>${t('Больше 2000 категорий могут вызывать лаги и вылет Dota 2.')}</p></div></div>`
      : '';
  }
  function prepareTrace(draft) {
    const settings = readTraceSettings();
    for (const { id } of TRACE_RANGES) $(id + 'Number').value = $(id).value;
    if (!imagePixels || !imageDialog.open) return null;
    $('imageCategoryWarning').replaceChildren();
    $('applyImage').disabled = true;
    return (revision) => convertTrace(revision, settings, draft);
  }
  async function convertTrace(revision, settings, draft) {
    const scale = draft ? draftScale('trace') : 1;
    if (scale < 1 || !draft) $('conversionStatus').textContent = scale < 1 ? DRAFT_STATUS : t('Ищем линии…');
    try {
      const { area, width, height } = artSize(settings.fill);
      let result;
      if (!draft) {
        dropDraft(traceDrafts);
        result = await workerJob(traceJobs, traceWorker, { id: revision, luma: rowLuma(imagePixels, width, height), width, height, settings });
      } else {
        stopJob(traceJobs);
        // A draft traces a smaller picture; its dots come back in its own pixels.
        result = await draftJob(traceDrafts, traceWorker, () => {
          const w = scale < 1 ? Math.max(4, Math.round(width * scale)) : width, h = scale < 1 ? Math.max(4, Math.round(height * scale)) : height;
          return { id: revision, luma: rowLuma(imagePixels, w, h), width: w, height: h, settings: scale < 1 ? { ...settings, scale } : settings };
        });
      }
      if (!result || !fresh(revision)) return;
      noteCost('trace', scale, result.spent);
      await document.fonts.load(ROW_FONT);
      if (!fresh(revision)) return;
      // Dot centres in the picture → category positions: a label draws its dot this far in.
      const ink = measureCategoryInk(ctx, '.'), left = (area.w - width) / 2 - ink.x - ink.w / 2, top = (area.h - height) / 2 - ink.y - ink.h / 2;
      const dots = result.dots.map(([x, y]) => ({ ch: '.', x: +(left + x / scale).toFixed(2), y: +(top + y / scale).toFixed(2) }));
      // A draft is not packed: packing moves a dot by 1.5 px at most, invisible in the preview.
      if (scale < 1) return showDraft(revision, dots);
      const points = settings.pack
        ? packGlyphs(dots, (text) => measureCategoryWidth(ctx, text)).map((row) => ({ ch: row.text, x: +row.x.toFixed(2), y: +row.y.toFixed(2) }))
        : dots;
      showFinal(revision, points);
      const count = points.length, total = dots.length;
      categoryAlert(count);
      $('conversionStatus').textContent = count
        ? `${tn(total, ['точка', 'точки', 'точек'], ['dot', 'dots'])}${settings.pack ? ' →' : ' ='} ${tn(count, ['категория', 'категории', 'категорий'], ['category', 'categories'])} · ${result.source === 'lines' ? t('линии рисунка') : t('границы, как на фото')} · ${width} × ${height} px${result.limited ? ` · ${t('достигнут предел {count} точек', { count: TRACE_MAX_DOTS.toLocaleString(locale) })}` : ''}`
        : t('Линии не найдены. Увеличь детализацию или уменьши «Линии от».');
      renderImagePreview();
    } catch {
      if (fresh(revision)) showFailure(revision);
    }
  }
  function showImageMethod() {
    imageDialog.dataset.method = imageMethod;
    document.querySelectorAll('[data-image-method]').forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.imageMethod === imageMethod)));
  }
  // «Контуры и точки» runs on the main thread (a picture of 500 px at most, usually 15–45 ms).
  // A draft converts the picture at a smaller size; blur and grid step are picture pixels,
  // so they shrink with it and the symbols keep their spacing on the canvas.
  function scaledPixels(scale) {
    if (pointsDraftPixels?.source === imagePixels && pointsDraftPixels.scale === scale) return pointsDraftPixels.pixels;
    const source = document.createElement('canvas'), canvas = document.createElement('canvas');
    source.width = imagePixels.width; source.height = imagePixels.height;
    source.getContext('2d').putImageData(imagePixels, 0, 0);
    canvas.width = Math.max(8, Math.round(imagePixels.width * scale)); canvas.height = Math.max(8, Math.round(imagePixels.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    pointsDraftPixels = { source: imagePixels, scale, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
    return pointsDraftPixels.pixels;
  }
  function draftPointSettings(settings, scale) {
    const step = (settings.gridStep / (settings.density / 100)) * scale, gridStep = Math.min(20, Math.max(2, step));
    return { ...settings, blur: settings.blur * scale, gridStep, density: Math.min(200, (100 * gridStep) / step) };
  }
  function preparePoints(draft) {
    imageSettings = readImageSettings();
    for (const { id } of IMAGE_RANGES) $(id + 'Number').value = $(id).value;
    $('imageOrient').disabled = imageSettings.onlyDots;
    if (!imagePixels || !imageDialog.open) return null;
    $('applyImage').disabled = true;
    if (!$('imageLimit').value || !$('imageLimit').checkValidity()) {
      $('conversionStatus').textContent = t('Лимит: от 100 до 10 000 символов, с шагом 100.');
      return null;
    }
    const settings = imageSettings;
    $('conversionStatus').textContent = t('Ищем контуры…');
    return (revision) => convertPoints(revision, settings, draft);
  }
  function convertPoints(revision, settings, draft) {
    const scale = draft ? draftScale('points') : 1;
    try {
      const started = performance.now();
      const result = scale < 1
        ? convertWithStats(scaledPixels(scale), draftPointSettings(settings, scale), workspace())
        : convertWithStats(imagePixels, settings, workspace());
      noteCost('points', scale, performance.now() - started);
      if (scale < 1) return showDraft(revision, result.points);
      showFinal(revision, result.points);
      categoryAlert(result.points.length);
      const { contours, shading, limit, width, height } = result.stats;
      // A saved or imported style may still carry glyphs the game does not show.
      const hidden = invisibleWarning(settings.charset + (settings.shading ? settings.shadeCharset : ''));
      $('conversionStatus').textContent = (hidden ? hidden + ' ' : '') + (result.points.length
        ? t('{count} / {limit} символов · контуры {contours} · заливка {shading} · {width} × {height} px', { count: result.points.length, limit, contours, shading, width, height })
        : t('Контуры не найдены. Попробуй другой стиль или более контрастный арт.'));
      renderImagePreview();
    } catch {
      showFailure(revision);
    }
  }
  // Every change converts on the next frame; changes between two frames are one conversion.
  // draft: a slider is still moving (see LIVE_MS).
  function requestConversion(draft) {
    const revision = ++convertRevision;
    if (!draft) { fullRevision = revision; sliding = false; }
    conversionFinal = false;
    cancelAnimationFrame(convertFrame);
    const run = imageMethod === 'rows' ? prepareRows(draft) : imageMethod === 'trace' ? prepareTrace(draft) : preparePoints(draft);
    if (!run) return;
    convertFrame = requestAnimationFrame(() => {
      convertFrame = 0;
      if (!disposed && revision === convertRevision && imagePixels && imageDialog.open) run(revision);
    });
  }
  function scheduleConversion() {
    requestConversion(false);
  }
  // A slider's input is a draft frame; letting it go (change, pointerup, key up, blur) asks
  // for the full result once. A held arrow key repeats input and change: its release waits
  // for keyup. A drag back to the start value fires no change, hence pointerup.
  function slide() {
    if (!sliding) liveProbe = true;
    sliding = true;
    requestConversion(true);
  }
  function slideEnd() {
    if (sliding && !slidingKey) scheduleConversion();
  }
  function bindSlider(input, onInput) {
    // A new worker loads its modules before its first draft: start it as the slider is taken.
    listen(input, 'pointerdown', () => {
      if (imageMethod === 'rows') rowDrafts.worker ||= rowsWorker();
      if (imageMethod === 'trace') traceDrafts.worker ||= traceWorker();
    });
    listen(input, 'input', onInput);
    listen(input, 'change', slideEnd);
    listen(input, 'keydown', (event) => { if (/^(Arrow|Page|Home|End)/.test(event.key)) slidingKey = true; });
    for (const type of ['keyup', 'blur']) listen(input, type, () => { slidingKey = false; slideEnd(); });
  }
  // Released anywhere, the thumb may no longer be under the pointer.
  for (const type of ['pointerup', 'pointercancel']) listen(window, type, slideEnd, { capture: true });
  function applyPreset(settings) {
    imageSettings = { ...IMAGE_DEFAULTS, ...settings };
    for (const { id, key } of [...IMAGE_RANGES, ...IMAGE_TEXT_FIELDS])
      $(id).value = imageSettings[key];
    for (const { id, key } of IMAGE_CHECKS) $(id).checked = !!imageSettings[key];
    $('imageLimit').value = imageSettings.maxCats;
    scheduleConversion();
  }
  function renderPresets() {
    // Built-in presets are known by their Russian names (data.mjs); the user's keep theirs.
    $('imagePreset').innerHTML =
      `<option value="">${t('Свой стиль')}</option>` +
      Object.keys({ ...D.presets, ...customPresets })
        .map((name) => `<option value="${esc(name)}">${esc(name in customPresets ? name : t(name))}</option>`)
        .join('');
  }
  function openCharsetPicker({ id, label }) {
    const input = $(id);
    openModal(
      label,
      `<label class="field-label" for="charsetCategory">${t('Стиль символов')}</label><select id="charsetCategory">${Object.keys(
        D.symbols
      )
        .map((name) => `<option value="${esc(name)}">${esc(t(name))}</option>`)
        .join(
          ''
        )}</select><input id="charsetSearch" type="search" aria-label="${t('Поиск символов')}" placeholder="${t('Символ, название или U+…')}"><label class="check-row category-select-all"><input id="charsetSelectAll" type="checkbox">${t('Выбрать все символы')}</label><div id="charsetChoices" class="charset-choices" aria-label="${t('Символы выбранного стиля')}"></div><div class="charset-selection"><span>${t('Текущий набор')}</span><output id="charsetCurrent" dir="ltr"></output></div><p id="charsetStatus" class="hint" role="status">${t('Нажми на символ, чтобы выбрать его или снять выбор.')}</p>`,
      `<button class="button primary" data-close>${t('Готово')}</button>`,
      '', { icon: 'font', lead: t('Отметь символы, из которых будет собран рисунок.') }
    );
    const choices = () => searchSymbols(D.symbols, $('charsetSearch').value, $('charsetCategory').value);
    const render = () => {
      $('charsetChoices').innerHTML = choices()
        .map(
          (char) =>
            `<button class="charset-choice ${input.value.includes(char) ? 'active' : ''}" type="button" data-char="${esc(char)}" aria-pressed="${input.value.includes(char)}" aria-label="${t('Символ {char}', { char: esc(char) })}">${esc(char)}</button>`
        )
        .join('');
      $('charsetCurrent').textContent = input.value || '—';
      if (!choices().length) $('charsetChoices').innerHTML = `<p class="hint">${t('Символы не найдены.')}</p>`;
      $('charsetSelectAll').disabled = !choices().length;
      const chosen = categorySelection(input.value, choices());
      $('charsetSelectAll').checked = chosen.all;
      $('charsetSelectAll').indeterminate = chosen.partial;
    };
    $('charsetCategory').onchange = render;
    $('charsetSearch').oninput = render;
    $('charsetSelectAll').onchange = (e) => {
      const next = toggleCategory(
        input.value,
        choices(),
        e.target.checked
      );
      if (next.length > input.maxLength) {
        $('charsetStatus').textContent = t('Набор заполнен.');
        render();
        return;
      }
      input.value = next;
      $('imagePreset').value = '';
      scheduleConversion();
      render();
    };
    $('charsetChoices').onclick = (event) => {
      const button = event.target.closest('[data-char]');
      if (!button) return;
      const next = toggleSymbol(input.value, button.dataset.char);
      if (next.length > input.maxLength) {
        $('charsetStatus').textContent = t('Набор заполнен.');
        return;
      }
      input.value = next;
      $('charsetStatus').textContent = input.value.includes(button.dataset.char)
        ? t('Добавлен {char}', { char: button.dataset.char })
        : t('Убран {char}', { char: button.dataset.char });
      $('imagePreset').value = '';
      scheduleConversion();
      render();
    };
    render();
  }
  function renderSymbols() {
    const chars = searchSymbols(D.symbols, $('symbolSearch').value, $('symbolCategory').value);
    $('symbolLibrary').innerHTML = chars
      .map(
        (ch) =>
          `<button data-symbol="${esc(ch)}" title="${t('Символ {char}', { char: esc(ch) })}" aria-pressed="${$('brushInput').value.includes(ch)}" class="${$('brushInput').value.includes(ch) ? 'active' : ''}">${esc(ch)}</button>`
      )
      .join('');
    $('brushPreview').textContent = Array.from($('brushInput').value).slice(0, 6).join('') || '·';
    if (!chars.length) $('symbolLibrary').innerHTML = `<p class="hint">${t('Символы не найдены. Попробуй название категории или вставь сам символ.')}</p>`;
    $('brushSelectAll').disabled = !chars.length;
    const chosen = categorySelection($('brushInput').value, chars);
    $('brushSelectAll').checked = chosen.all;
    $('brushSelectAll').indeterminate = chosen.partial;
    $('brushGradientField').hidden = $('brushOrder').value !== 'gradient';
  }
  function renderFrame() {
    const fields = [
      ['tl', t('Левый верхний угол')],
      ['h', t('Горизонталь')],
      ['tr', t('Правый верхний угол')],
      ['v', t('Вертикаль')],
      ['', t('Центр')],
      ['v', t('Вертикаль')],
      ['bl', t('Левый нижний угол')],
      ['h', t('Горизонталь')],
      ['br', t('Правый нижний угол')]
    ];
    $('frameBuilder').innerHTML = fields
      .map(
        ([key, label]) =>
          `<input ${key ? `data-frame="${key}" value="${esc(frameStyle[key])}"` : 'value="·" disabled'} aria-label="${label}" maxlength="2">`
      )
      .join('');
    $('frameBuilder')
      .querySelectorAll('[data-frame]')
      .forEach(
        (input) =>
          (input.onchange = () => {
            frameStyle[input.dataset.frame] = Array.from(input.value)[0] || '·';
            renderFrame();
            pickTool('frame');
          })
      );
  }
  function openHelp() {
    const shortcuts = [
      [t('Выделение'), 'V'],
      [t('Кисть'), 'B'],
      [t('Взять символ'), 'I'],
      [t('Текст'), 'T'],
      [t('Ластик'), 'E'],
      [t('Прямоугольник'), 'R'],
      [t('Сетка'), 'G'],
      [t('Перемещение'), 'Space + drag'],
      [t('Вписать холст'), '0'],
      [t('Показать / скрыть настройки'), 'F'],
      [t('Отменить'), 'Ctrl + Z'],
      [t('Повторить'), 'Ctrl + Shift + Z'],
      [t('Выделить всё'), 'Ctrl + A'],
      [t('Дублировать'), 'Ctrl + D'],
      [t('Копировать / вставить'), 'Ctrl + C / V'],
      [t('Удалить'), 'Delete'],
      [t('Переместить на 1 / 10 px'), 'Shift + ↑↓←→'],
      [t('Выбор героев'), '/'],
      [t('Сохранить пропорции'), t('Shift + угол')],
      [t('Размер ластика'), t('[ ] или колесо')],
      [t('Объединить / разъединить'), 'Ctrl + G / Ctrl + Shift + G'],
      [t('Символ из ASCII-арта или группы'), t('Alt + клик или двойной клик')],
      [t('Часть арта рамкой'), t('Alt + рамка или лассо (L)')],
      [t('Перетащить без направляющих'), t('Ctrl + перетаскивание')],
      [t('Сдвинуть фигуру во время рисования'), t('Удерживать Shift')],
      [t('Поворот текста'), t('Снаружи угла')],
      [t('Поворот с шагом 15°'), t('Shift + поворот')]
    ];
    openModal(
      t('Работа с холстом'),
      `<p>${t('Выбери группу на холсте и нажми «+» после последнего героя. В попапе можно искать героев и выбирать атрибут. Перетаскивай портреты внутри группы, чтобы менять их порядок; за название или свободное место перемещается вся группа. Esc отменяет перетаскивание, Ctrl+Z — готовую перестановку. На вкладке «Рисование» можно рисовать символами, а «ASCII-арты» превращают картинку или текст в редактируемый рисунок.')}</p><p>${t('Тяни объекты для перемещения. Любой угол выделения меняет размер. Удерживай <kbd>Shift</kbd>, чтобы сохранить пропорции. Для поворота текста тяни снаружи угла рамки или за круглую ручку; <kbd>Shift</kbd> задаёт шаг 15°. Точный угол можно ввести в свойствах. <kbd>Shift</kbd> + клик добавляет объект к выделению. Протяни рамку на пустом месте, чтобы выделить несколько объектов. <kbd>Alt</kbd> + клик выбирает весь слой рисунка. Двойной клик открывает редактирование текста.')}</p><h3>${t('Горячие клавиши')}</h3><div class="shortcuts-grid">${shortcuts.map(([text, key]) => `<div><span>${text}</span><kbd>${key}</kbd></div>`).join('')}</div><h3>${t('О сохранении')}</h3><p class="hint">${t('Проект сохраняется в этом браузере вместе со всеми сетками, слоями и подложкой. Перед обновлением сохраняется резервная копия. Нажми «Изменения сохранены» в шапке или «Версии проекта» в этой справке, чтобы скачать или восстановить сохранение. Очистка данных браузера удаляет локальные копии — для независимого хранения скачай файл проекта. Картинка конвертера и рисунок в отдельном окне сохранятся в проект только после добавления на холст.')}</p><p class="hint">${t('Превью приблизительное: файл Dota не хранит цвета и произвольные размеры шрифта. Поворот меняет расположение символов и сохраняется в Dota JSON. Можно загрузить локальный Radiance для более близкого отображения текста.')}</p><div class="help-community"><span class="help-community-icon">${icon('telegramLogo')}</span><div><strong>${t('Нашёл баг или есть идея?')}</strong><p>${t('Пиши в чат пользователей — отвечаем там же. Новости проекта — в канале.')}</p></div><div class="help-community-actions"><a class="button secondary" href="${COMMUNITY.chat}" target="_blank" rel="noreferrer">${icon('chat')}${t('Чат пользователей')}</a><a class="button secondary" href="${COMMUNITY.channel}" target="_blank" rel="noreferrer">${icon('news')}${t('Канал')}</a><button id="helpReport" type="button" class="button secondary">${icon('bug')}${t('Сообщить о баге')}</button></div></div><p><a class="source-link" href="https://github.com/linsisss/dota2-grid-toolkit" target="_blank" rel="noreferrer">${t('Исходный репозиторий ↗')}</a></p>`,
      `<button id="helpTour" class="button secondary">${icon('sparkle')}${t('Обучение')}</button><button id="helpRecovery" class="button secondary">${icon('history')}${t('Версии проекта')}</button><button class="button primary" data-close>${t('Всё понятно')}</button>`,
      'help', { icon: 'help', lead: `GridStudio ${esc(APP_VERSION)} · ${t('горячие клавиши и приёмы')}` }
    );
    staggerIn(document.querySelectorAll('#modal .shortcuts-grid > div'), { step: 14, max: 40, distance: 6 });
    $('helpRecovery').onclick = openRecovery;
    // src/EditorTour.jsx listens for this and walks through the editor again.
    $('helpTour').onclick = () => { closeModal(); window.dispatchEvent(new CustomEvent('gridstudio:tour')); };
    // «Чат и новости» with the report first (src/Community.jsx listens).
    $('helpReport').onclick = () => { closeModal(); window.dispatchEvent(new CustomEvent(COMMUNITY_EVENT, { detail: { report: true } })); };
  }

  hydrateIcons();
  // The mode tabs' underline and the dock's active tool glide to the new one (styles/editor-motion.css).
  slideIndicator(document.querySelector('.mode-tabs'), '[aria-selected="true"]', { signal: abort.signal });
  slideIndicator(document.querySelector('.tool-dock'), '.tool-button.active', { signal: abort.signal });
  // The picture-to-ASCII styles scroll sideways; the mouse wheel moves them too.
  wheelScrollsSideways($('imageStyles'), { signal: abort.signal });
  const focusButton = $('focusButton');
  function setFocus(next) {
    focused = next;
    document.body.classList.toggle('focus-mode', focused);
    focusButton.classList.toggle('active', !focused);
    focusButton.setAttribute('aria-expanded', String(!focused));
    focusButton.title = focused ? t('Показать настройки (F)') : t('Скрыть настройки (F)');
    $('propertiesPanel').inert = focused;
    fit = true;
    updateZoom();
    publishUI();
  }
  focusButton.onclick = () => setFocus(!focused);
  setFocus(true);
  // Typed or pasted glyphs the game never shows (Braille, box drawing, blocks, a few emoji):
  // say once per field, and again after the field was cleared of them.
  const invisibleWarned = new WeakSet();
  listen(document, 'input', (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    const warning = invisibleWarning(field.value);
    if (!warning) return void invisibleWarned.delete(field);
    if (invisibleWarned.has(field)) return;
    invisibleWarned.add(field);
    toast(warning, true);
  });
  $('dockAddGroup').onclick = (event) => {
    setMode('heroes');
    chooseGroup(event.currentTarget);
  };
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.onclick = () => pickMode(button.dataset.mode);
    button.onkeydown = (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const modes = ['heroes', 'draw', 'image'],
          next = modes[(modes.indexOf(mode) + (event.key === 'ArrowRight' ? 1 : 2)) % 3];
        pickMode(next);
        $('tab-' + next).focus();
      }
    };
  });
  document
    .querySelectorAll('[data-tool]')
    .forEach((button) => (button.onclick = () => pickTool(button.dataset.tool)));
  const tools = DRAWING_TOOLS;
  $('drawingTools').innerHTML = tools
    .map(
      ([id, glyph, name]) =>
        `<button data-tool="${id}" title="${t(name)}" aria-label="${t(name)}" aria-pressed="false">${glyph}<small>${t(name)}</small></button>`
    )
    .join('');
  $('drawingTools')
    .querySelectorAll('[data-tool]')
    .forEach((button) => (button.onclick = () => pickTool(button.dataset.tool)));
  slideIndicator($('drawingTools'), 'button.active', { signal: abort.signal });
  // Category keys stay Russian (data.mjs); the names are shown in the page's language.
  $('symbolCategory').innerHTML = Object.keys(D.symbols)
    .map((name) => `<option value="${esc(name)}">${esc(t(name))}</option>`)
    .join('');
  $('symbolCategory').value = 'Геом';
  $('symbolCategory').onchange = renderSymbols;
  $('symbolSearch').oninput = renderSymbols;
  $('symbolLibrary').onclick = (event) => {
    const b = event.target.closest('[data-symbol]');
    if (b) {
      $('brushInput').value = toggleSymbol($('brushInput').value, b.dataset.symbol).slice(
        0,
        MAX_BRUSH_CHARS
      );
      if ($('brushInput').value.includes(b.dataset.symbol)) remember(b.dataset.symbol);
      renderSymbols();
    }
  };
  $('brushInput').oninput = renderSymbols;
  $('brushSelectAll').onchange = (e) => {
    $('brushInput').value = toggleCategory(
      $('brushInput').value,
      searchSymbols(D.symbols, $('symbolSearch').value, $('symbolCategory').value),
      e.target.checked
    ).slice(0, MAX_BRUSH_CHARS);
    renderSymbols();
  };
  $('brushOrder').onchange = () => {
    if (tool === 'gradient' && $('brushOrder').value !== 'gradient') setTool('pencil');
    renderSymbols();
  };
  $('clearBrush').onclick = () => {
    $('brushInput').value = '';
    renderSymbols();
    $('brushInput').focus();
  };
  $('openDrawing').onclick = () => {
    drawingOpen = true;
    publishUI();
  };
  $('brushDynamics').onchange = () => {
    const mode = $('brushDynamics').value;
    $('brushDynamicsFields').hidden = mode === 'constant';
    $('brushEndStep').value = mode === 'denser' ? '5' : '40';
  };
  $('brushStep').oninput = () => {
    const step = `${brushStepFromSlider($('brushStep').value, 40).toLocaleString(locale)} px`;
    $('brushStepValue').textContent = step;
    $('brushStep').setAttribute('aria-valuetext', step);
  };
  $('eraserSize').oninput = () => setEraserSize(Number($('eraserSize').value));
  $('eraserSize').value = Math.round(eraserSize);
  $('eraserSizeValue').textContent = `${Math.round(eraserSize)} px`;
  listen(canvas, 'pointerleave', () => {
    if (!eraserHover) return;
    eraserHover = null;
    requestPaint();
  });
  const frameNames = {
    simple: t('Простая'),
    heavy: t('Квадраты'),
    star: t('Звёздная'),
    heart: t('Сердечки'),
    music: t('Ноты'),
    spade: t('Пики'),
    dotdec: t('Точки'),
    geometric: t('Геометрия'), circles: t('Кольца'), diamonds: t('Ромбы'), stars: t('Созвездие'), arrows: t('Стрелки')
  };
  $('frameStyle').innerHTML = Object.keys(D.frames)
    .map((name) => `<option value="${name}">${frameNames[name] || name}</option>`)
    .join('');
  $('frameStyle').value = 'simple';
  $('frameStyle').onchange = () => {
    frameStyle = { ...D.frames[$('frameStyle').value] };
    renderFrame();
    pickTool('frame');
  };
  $('addGroup').onclick = (event) => chooseGroup(event.currentTarget);
  $('emptyAddGroup').onclick = (event) => chooseGroup(event.currentTarget);
  const templateRoles = () => chooseTemplate('roles');
  const templateMinimal = () => chooseTemplate('minimal');
  $('importButton').onclick = () => $('fileInput').click();
  $('exportButton').onclick = openExport;
  $('fileInput').onchange = async () => {
    await importFiles(Array.from($('fileInput').files));
    $('fileInput').value = '';
  };
  $('undoButton').onclick = undo;
  $('redoButton').onclick = redo;
  function setPreview(next, fullscreen = true) {
    if (preview === next) return;
    if (gesture?.type === 'hero-reorder') finishGesture(null, true);
    heroMotion = null;
    finishLiveEdit();
    if (next) {
      closeContextMenu();
      previewView = { zoom, fit, x: viewport.scrollLeft, y: viewport.scrollTop };
      for (const node of document.querySelectorAll(
        '.app-header, .studio-navigation, .library-panel, .inspector-panel, .editor-shell > :not(#canvasViewport):not(#closePreview):not(#previewBackground)'
      )) {
        previewInert.set(node, node.inert);
        node.inert = true;
      }
    }
    preview = next;
    $('previewButton').setAttribute('aria-pressed', preview);
    $('previewButton').classList.toggle('active', preview);
    document.querySelector('.editor-shell').classList.toggle('preview-mode', preview);
    document.body.classList.toggle('game-preview', preview);
    $('closePreview').hidden = !preview;
    $('previewBackground').hidden = !preview;
    if (preview) {
      viewport.scrollTo(0, 0);
      $('closePreview').focus({ preventScroll: true });
      if (fullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement
          .requestFullscreen()
          .then(() => {
            previewOwnsFullscreen = true;
            if (!preview) document.exitFullscreen().catch(() => {});
          })
          .catch(() => {}); // Embedded browsers can still show the viewport-wide preview.
      }
    } else {
      for (const [node, inert] of previewInert) node.inert = inert;
      previewInert.clear();
      if (previewView) {
        zoom = previewView.zoom;
        fit = previewView.fit;
      }
      if (previewOwnsFullscreen && document.fullscreenElement)
        document.exitFullscreen().catch(() => {});
      previewOwnsFullscreen = false;
      $('previewButton').focus({ preventScroll: true });
    }
    updateZoom();
    if (!preview && previewView) viewport.scrollTo(previewView.x, previewView.y);
  }
  $('previewButton').onclick = () => setPreview(!preview);
  $('closePreview').onclick = () => setPreview(false);
  // Preview backdrop: the game's hero screen, the old gradient or «Мой фон» (the user's menu
  // background from «Студия», when this browser has one), shared with the workshop.
  const PREVIEW_BACKGROUNDS = { dota: t('Фон: как в Dota'), gradient: t('Фон: градиент'), mine: t('Фон: мой') };
  const showPreviewBackground = (value) => {
    $('previewBackgroundLabel').textContent = PREVIEW_BACKGROUNDS[value] || PREVIEW_BACKGROUNDS.dota;
    if (value === 'mine') applyMyBackground();
  };
  showPreviewBackground(gridBackground());
  $('previewBackground').onclick = async () => {
    const order = ['dota', 'gradient', ...(await hasMyBackground() ? ['mine'] : [])];
    setGridBackground(order[(order.indexOf(gridBackground()) + 1) % order.length]);
  };
  const stopPreviewBackground = onGridBackground(showPreviewBackground);
  listen(document, 'fullscreenchange', () => {
    if (!document.fullscreenElement && previewOwnsFullscreen) setPreview(false, false);
    else updateZoom();
  });
  listen(window, 'resize', () => {
    if (preview) updateZoom();
  });
  $('gridToggle').onclick = () => {
    showGrid = !showGrid;
    $('gridToggle').classList.toggle('active', showGrid);
    $('gridToggle').setAttribute('aria-pressed', showGrid);
    draw();
  };
  $('snapToggle').onclick = () => {
    snap = !snap;
    $('snapToggle').classList.toggle('active', snap);
    $('snapToggle').setAttribute('aria-pressed', snap);
  };
  $('snapToggle').classList.toggle('active', snap);
  $('snapToggle').setAttribute('aria-pressed', String(snap));
  $('zoomIn').onclick = () => zoomBy(1.2);
  $('zoomOut').onclick = () => zoomBy(1 / 1.2);
  // Fitted and in the middle of the room again (updateZoom).
  $('fitButton').onclick = () => {
    fit = true;
    updateZoom();
  };
  $('helpButton').onclick = openHelp;
  $('saveState').onclick = openRecovery;
  $('addAscii').onclick = () => openText();
  $('imageUpload').onclick = () => $('imageInput').click();
  const quickImage = () => {
    setMode('image');
    $('imageInput').click();
  };
  $('imageInput').onchange = async () => {
    const file = $('imageInput').files[0];
    if (file) await loadImage(file);
    $('imageInput').value = '';
  };
  const customizeImage = () => {
    $('imagePreset').value = '';
    scheduleConversion();
  };
  for (const { id } of IMAGE_RANGES) {
    bindSlider($(id), () => {
      $('imagePreset').value = '';
      slide();
    });
    // A typed value applies at full quality.
    listen($(id + 'Number'), 'input', () => {
      const field = $(id + 'Number');
      if (field.value === '' || !Number.isFinite(field.valueAsNumber)) return;
      $(id).value = field.value;
      customizeImage();
    });
    listen($(id + 'Number'), 'blur', () => {
      $(id + 'Number').value = $(id).value;
    });
  }
  for (const { id } of [...IMAGE_CHECKS, ...IMAGE_TEXT_FIELDS, { id: 'imageLimit' }])
    listen($(id), 'input', customizeImage);
  for (const field of IMAGE_TEXT_FIELDS)
    $(field.id + 'Add').onclick = () => openCharsetPicker(field);
  showImageMethod();
  document.querySelectorAll('[data-image-method]').forEach((button) => {
    button.onclick = () => {
      if (imageMethod === button.dataset.imageMethod) return;
      imageMethod = button.dataset.imageMethod;
      try { localStorage.setItem(IMAGE_METHOD_KEY, imageMethod); } catch { /* Only the choice is forgotten. */ }
      showImageMethod();
      conversionPoints = [];
      renderImagePreview();
      scheduleConversion();
    };
  });
  for (const { id } of [...ROW_RANGES, ...TRACE_RANGES]) {
    bindSlider($(id), slide);
    listen($(id + 'Number'), 'input', () => {
      const field = $(id + 'Number');
      if (field.value === '' || !Number.isFinite(field.valueAsNumber)) return;
      $(id).value = field.value;
      scheduleConversion();
    });
    listen($(id + 'Number'), 'blur', () => {
      $(id + 'Number').value = $(id).value;
    });
  }
  for (const { id } of [...ROW_SELECTS, ...TRACE_SELECTS]) listen($(id), 'change', scheduleConversion);
  listen($('tracePack'), 'change', scheduleConversion);
  listen($('rowCustomGlyphs'), 'input', scheduleConversion);
  document.querySelectorAll('[data-image-recipe]').forEach((button) => {
    button.onclick = () => {
      if (imageMethod === 'rows') {
        // The chosen ink side stays; so do the glyphs, unless the recipe picks them
        // («Точки») or leaves the dot set.
        const own = ROW_RECIPES[button.dataset.imageRecipe], recipe = { ...ROW_DEFAULTS, ...own };
        if (!own.glyphs && $('rowGlyphs').value !== 'dots') delete recipe.glyphs;
        for (const { id, key } of [...ROW_RANGES, ...ROW_SELECTS]) if (key !== 'ink' && key in recipe) $(id).value = recipe[key];
        scheduleConversion();
        return;
      }
      if (imageMethod === 'trace') {
        const own = TRACE_RECIPES[button.dataset.imageRecipe], recipe = { ...TRACE_DEFAULTS, ...own };
        if (!own.source) delete recipe.source;
        for (const { id, key } of [...TRACE_RANGES, ...TRACE_SELECTS]) if (key in recipe) $(id).value = recipe[key];
        scheduleConversion();
        return;
      }
      const recipes = { line: 'Чистый line-art', photo: 'Портрет фото', light: 'Минимализм (мало символов)', dots: 'Аниме точки (базовый)' };
      const name = recipes[button.dataset.imageRecipe];
      applyPreset({ ...D.presets[name], maxCats: button.dataset.imageRecipe === 'light' ? 600 : 1000 });
      $('imagePreset').value = name;
    };
  });
  $('imagePreset').onchange = () => {
    const preset = { ...D.presets, ...customPresets }[$('imagePreset').value];
    if (preset) applyPreset(preset);
  };
  $('applyImage').onclick = () => {
    // Never a draft: Apply waits for the full result of the current settings.
    if (!imageDialog.open || $('applyImage').disabled || !conversionFinal || !conversionPoints.length) return;
    let artwork;
    // Rows and packed dots are text lines; a dot that joined no row stays a symbol.
    const rows = imageMethod !== 'points';
    const applied = commit(() => {
      artwork = C.addArtwork(
        doc,
        conversionPoints.map((p) => rows && !(imageMethod === 'trace' && Array.from(p.ch).length === 1)
          ? { type: 'text', name: p.ch, text: p.ch, x: p.x, y: p.y, h: 30,
              w: Math.max(30, measureCategoryText(ctx, p.ch).advances.reduce((a, b) => a + b, 0) + 8) }
          : { type: 'symbol', name: p.ch, text: p.ch, x: p.x, y: p.y, w: 30, h: 30 }),
        sourceFilename.replace(/\.[^.]+$/, '') || 'ASCII'
      );
      selected = new Set(artwork.items.map((e) => e.id));
    }, t('Создан отдельный ASCII-слой'));
    if (!applied) return;
    track('editor.ascii', { method: imageMethod });
    if (!rows) remember(conversionPoints.map((point) => point.ch).join(''));
    closeImageDialog();
    setMode('heroes');
    render();
  };
  $('importPresets').onclick = () => $('presetInput').click();
  $('presetInput').onchange = async () => {
    const file = $('presetInput').files[0];
    $('presetInput').value = '';
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error(t('Файл пресетов слишком большой.'));
      const parsed = JSON.parse(await file.text());
      if (
        !parsed.presets ||
        typeof parsed.presets !== 'object' ||
        Array.isArray(parsed.presets) ||
        Object.keys(parsed.presets).length > 100
      )
        throw new Error(t('Нужен файл пресетов Line-Art Converter.'));
      for (const [name, preset] of Object.entries(parsed.presets)) {
        if (
          !preset ||
          typeof preset !== 'object' ||
          name.length > 100 ||
          ['__proto__', 'constructor', 'prototype'].includes(name)
        )
          throw new Error(t('Некорректный пресет.'));
      }
      customPresets = { ...customPresets, ...parsed.presets };
      localStorage.setItem(PRESETS_KEY, JSON.stringify(customPresets));
      renderPresets();
      toast(t('Пресеты импортированы'));
    } catch (e) {
      toast(e.message, true);
    }
  };
  $('savePreset').onclick = () => {
    openModal(
      t('Сохранить стиль'),
      `<label class="field-label" for="presetName">${t('Имя пресета')}</label><input id="presetName" value="${esc(t('Мой стиль'))}" maxlength="100">`,
      `<button class="button secondary" data-close>${t('Отмена')}</button><button id="confirmPreset" class="button primary">${t('Сохранить')}</button>`,
      '', { icon: 'brush', lead: t('Настройки конвертации сохранятся как свой стиль.') }
    );
    $('confirmPreset').onclick = () => {
      const name = $('presetName').value.trim();
      if (!name || ['__proto__', 'constructor', 'prototype'].includes(name)) return;
      customPresets[name] = readImageSettings();
      try {
        localStorage.setItem(PRESETS_KEY, JSON.stringify(customPresets));
      } catch {
        toast(t('Стиль доступен в этой вкладке. Файл пресета будет скачан.'), true);
      }
      download(
        JSON.stringify(
          { version: 1, app: 'lineart-converter', presets: { [name]: customPresets[name] } },
          null,
          2
        ),
        'grid-style.json'
      );
      renderPresets();
      $('imagePreset').value = name;
      closeModal();
    };
  };
  // The canvas font (asked for on 2026-10-05): Radiance, one of the «Шрифт для Dota 2» tab's fonts
  // (data/dota-fonts.json, the face nearest SemiBold — as the grid's text would look with that font
  // installed in Dota) or the user's file. For this tab only, like the file before.
  async function useCanvasFont(source, name) {
    const font = source ? new FontFace('StudioRadiance', source, { weight: '600' }) : null;
    if (font) await font.load();
    if (disposed) return;
    if (customCanvasFont) document.fonts.delete(customCanvasFont);
    if (font) document.fonts.add(font);
    customCanvasFont = font; canvasFontName = font ? name : '';
    draw(); renderInspector();
  }
  function openCanvasFont() {
    const near = (files) => [...files].sort((a, b) => Math.abs(a.weight - 600) - Math.abs(b.weight - 600))[0];
    const url = (font) => `/assets/dota-fonts/${font.id}/${near(font.files).file}`;
    const card = (id, name, note, current) => `<button type="button" class="canvas-font-option" data-canvas-font="${id}" aria-pressed="${current}"><b data-font-sample="${id}">${esc(name)}</b><small>${esc(note)}</small></button>`;
    openModal(
      t('Шрифт холста'),
      `<div class="canvas-font-options">${card('', 'Radiance', t('Шрифт Dota 2'), !canvasFontName)}${DOTA_FONTS.fonts.map((font) => card(font.id, font.family, t(font.style), canvasFontName === font.family)).join('')}</div>`,
      `<button class="button secondary" id="canvasFontFile">${icon('upload')}${t('Из файла…')}</button><button class="button secondary" data-close>${t('Закрыть')}</button>`,
      'canvas-font', { icon: 'font', lead: t('Как будет выглядеть сетка, если поставить этот шрифт на вкладке «Шрифт для Dota 2». Только в этой вкладке.') }
    );
    // Each name in its own face, as on the «Шрифт» tab.
    for (const font of DOTA_FONTS.fonts) {
      const face = new FontFace(`GSCanvasFont-${font.id}`, `url(${url(font)})`, { weight: String(near(font.files).weight) });
      face.load().then(() => { document.fonts.add(face); const sample = $('modalContent').querySelector(`[data-font-sample="${font.id}"]`); if (sample) { sample.style.fontFamily = `'GSCanvasFont-${font.id}'`; sample.style.fontWeight = face.weight; } }).catch(() => {});
    }
    $('modalContent').querySelectorAll('[data-canvas-font]').forEach((button) => {
      button.onclick = async () => {
        const font = DOTA_FONTS.fonts.find((item) => item.id === button.dataset.canvasFont);
        $('modalContent').querySelectorAll('[data-canvas-font]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        try {
          await useCanvasFont(font ? `url(${url(font)})` : null, font?.family || '');
          toast(font ? t('Шрифт холста: {name}', { name: font.family }) : t('Шрифт холста: Radiance'));
        } catch { toast(t('Не удалось загрузить шрифт.'), true, true); }
      };
    });
    $('canvasFontFile').onclick = () => { closeModal(); $('fontInput').click(); };
  }
  $('fontInput').onchange = async () => {
    const file = $('fontInput').files[0];
    $('fontInput').value = '';
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error();
      await useCanvasFont(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''));
      toast(t('Шрифт загружен для этой вкладки'));
    } catch {
      toast(t('Не удалось загрузить шрифт.'), true, true);
    }
  };
  let dragDepth = 0;
  listen(document, 'dragover', (event) => event.preventDefault());
  listen(document, 'drop', (event) => event.preventDefault());
  // The wheel moves the canvas (over it or the room around): it stays where it was put, as after a drag.
  listen(viewport, 'wheel', (event) => {
    if (!preview && !event.ctrlKey && !event.metaKey && !(BRUSH_TOOLS.has(tool) && event.target === canvas)) fit = false;
  }, { passive: true });
  // A drag in the empty room around the canvas moves it, with any tool.
  listen(viewport, 'pointerdown', (event) => {
    if (preview || event.target !== viewport || event.button !== 0) return;
    const start = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    fit = false;
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('room-panning');
    const move = (next) => {
      viewport.scrollLeft = start.left - (next.clientX - start.x);
      viewport.scrollTop = start.top - (next.clientY - start.y);
    };
    const end = () => {
      viewport.classList.remove('room-panning');
      viewport.removeEventListener('pointermove', move);
      viewport.removeEventListener('pointerup', end);
      viewport.removeEventListener('pointercancel', end);
    };
    viewport.addEventListener('pointermove', move);
    viewport.addEventListener('pointerup', end);
    viewport.addEventListener('pointercancel', end);
  });
  listen(viewport, 'dragenter', (event) => {
    event.preventDefault();
    dragDepth++;
    if (!event.dataTransfer.types.includes('Files')) return;
    // Over the part of the room on screen, wherever it is scrolled.
    Object.assign($('dropOverlay').style, { inset: 'auto', left: viewport.scrollLeft + 'px', top: viewport.scrollTop + 'px', width: viewport.clientWidth + 'px', height: viewport.clientHeight + 'px' });
    $('dropOverlay').hidden = false;
  });
  listen(viewport, 'dragleave', () => {
    dragDepth--;
    if (dragDepth <= 0) $('dropOverlay').hidden = true;
  });
  listen(viewport, 'drop', async (event) => {
    event.preventDefault();
    dragDepth = 0;
    $('dropOverlay').hidden = true;
    const id = Number(event.dataTransfer.getData('application/x-grid-hero'));
    if (heroById.has(id)) addHero(id, point(event));
    else if (event.dataTransfer.files.length === 1 && event.dataTransfer.files[0].type.startsWith('image/'))
      await loadImage(event.dataTransfer.files[0]);
    else if (event.dataTransfer.files.length) await importFiles(Array.from(event.dataTransfer.files));
  });
  listen($('imageUpload'), 'drop', (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) loadImage(file);
  });
  listen(document, 'keydown', (event) => {
    if (preview) {
      if (event.key === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        setPreview(false);
      } else if (
        event.ctrlKey ||
        event.metaKey ||
        event.key === 'Delete' ||
        event.key === 'Backspace'
      )
        event.preventDefault();
      else if (event.key === 'Tab') {
        event.preventDefault();
        (document.activeElement === $('closePreview') ? $('previewBackground') : $('closePreview')).focus();
      }
      return;
    }
    const typing = event.target.closest('input,textarea,select,[contenteditable=true]');
    if (contextMenu || document.querySelector('dialog[open]') || drawingOpen) return;
    if (typing) {
      if (event.key === 'Escape') event.target.blur();
      return;
    }
    const key = /^Key[A-Z]$/.test(event.code)
        ? event.code.slice(3).toLowerCase()
        : event.key.toLowerCase(),
      mod = event.ctrlKey || event.metaKey;
    if (pickerGroupId) {
      if (mod && (key === 'z' || key === 'y')) {
        event.preventDefault();
        key === 'y' || event.shiftKey ? redo() : undo();
      }
      return;
    }
    if (gesture && event.key === 'Escape') {
      event.preventDefault();
      finishGesture(null, true);
      return;
    }
    if (gesture?.type === 'resize' && event.key === 'Shift') updateResize(gesture.current, true);
    if (gesture?.type === 'rotate' && event.key === 'Shift') updateRotation(gesture.current, true);
    if (gesture?.type === 'draw' && event.key === 'Shift') updateStroke(true);
    if (gesture) return;
    if (mod) {
      if (key === 'z') {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      }
      if (key === 'y') {
        event.preventDefault();
        redo();
      }
      if (key === 'a') {
        event.preventDefault();
        select(doc.entities.filter(editable).map((e) => e.id));
      }
      if (key === 'd') {
        event.preventDefault();
        selectionAction('duplicate');
      }
      if (key === 'g') {
        event.preventDefault();
        selectionAction(event.shiftKey ? 'ungroup' : 'group');
      }
      if (key === 'c' && selected.size) {
        event.preventDefault();
        copySelection();
      }
      if (key === 'v' && clipboard.length) {
        event.preventDefault();
        pasteSelection();
      }
      if (key === 's') {
        event.preventDefault();
        downloadProject();
      }
      if (key === 'o') {
        event.preventDefault();
        $('fileInput').click();
      }
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      spaceDown = true;
      viewport.classList.add('panning');
    }
    if (key === 'v') pickTool('select');
    if (key === 'b') pickTool('pencil');
    if (key === 'i') pickTool('eyedropper');
    if (key === 'l') pickTool('lasso');
    if (key === 't') pickTool('text');
    if (key === 'e') pickTool('eraser');
    if (key === 'r') pickTool('rect');
    if (key === 'g') $('gridToggle').click();
    if (key === 'p') $('previewButton').click();
    if (key === 'f') focusButton.click();
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      selectionAction('delete');
    }
    if (event.key === 'Escape') {
      if (preview) $('previewButton').click();
      else select([]);
    }
    if (event.key === '/') {
      event.preventDefault();
      setMode('heroes');
      const group = selection().find((e) => e.type === 'heroes');
      if (group) openHeroPicker(group.id);
      else {
        addGroup();
        openHeroPicker([...selected][0]);
      }
    }
    if (event.key === '?') openHelp();
    if (BRUSH_TOOLS.has(tool) && (event.code === 'BracketLeft' || event.code === 'BracketRight')) {
      event.preventDefault();
      setEraserSize(stepEraserSize(eraserSize, event.code === 'BracketRight' ? 1 : -1));
    }
    if (key === '0') $('fitButton').click();
    if (key === '+' || key === '=') zoomBy(1.2);
    if (key === '-') zoomBy(1 / 1.2);
    if (event.key.startsWith('Arrow') && selected.size) {
      event.preventDefault();
      const amount = event.shiftKey ? 10 : 1;
      const dx = event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0;
      const dy = event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0;
      commit(() => moveItems(editableSelection(), dx, dy, shownArea()));
    }
  });
  listen(document, 'keyup', (event) => {
    if (gesture?.type === 'resize' && event.key === 'Shift') updateResize(gesture.current, false);
    if (gesture?.type === 'rotate' && event.key === 'Shift') updateRotation(gesture.current, false);
    if (gesture?.type === 'draw' && event.key === 'Shift') updateStroke(false);
    if (event.key === ' ') {
      spaceDown = false;
      viewport.classList.toggle('panning', tool === 'hand');
    }
  });
  listen(window, 'blur', () => {
    spaceDown = false;
    if (gesture) finishGesture(null, true);
  });
  // A fitted canvas fits again; a moved one keeps its place while the room around it follows.
  // Not under a drag: the notice of symbols past the frame comes and goes as a selection crosses the edge
  // and changes the viewport's height, and a refit then would move the canvas under the pointer.
  const resizeObserver = new ResizeObserver(() => {
    if (gesture) zoomAfterGesture = true;
    else if (!preview) updateZoom();
  });
  resizeObserver.observe(viewport);
  const imageResizeObserver = new ResizeObserver(renderImagePreview);
  imageResizeObserver.observe($('imagePreviewViewport'));
  renderSymbols();
  renderFrame();
  renderPresets();
  render();
  requestAnimationFrame(() => {
    if (!disposed) updateZoom();
  });
  document.fonts.ready.then(() => {
    if (!disposed) draw();
  });
  if (initial.issue) {
    setLocalSaveStatus('Проверить версии проекта', true, initial.issue);
    toast(initial.issue, true, true);
  }
  function openHeroPicker(id) {
    const group = doc.entities.find((e) => e.id === id && e.type === 'heroes');
    if (!group || !editable(group)) return;
    pickerGroupId = id;
    publishUI();
  }
  function publishUI() {
    if (disposed) return;
    prepareTextMetrics(doc.entities);
    if (uiReferenceSource !== doc.reference?.src) {
      uiReferenceSource = doc.reference?.src;
      referenceRevision++;
    }
    const items = selection(),
      group =
        items.length === 1 && items[0].type === 'heroes' && editable(items[0]) ? items[0] : null;
    let picker = doc.entities.find(
      (e) => e.id === pickerGroupId && e.type === 'heroes' && editable(e)
    );
    if (!picker) pickerGroupId = null;
    const layerItems = new Map(doc.layers.map((layer) => [layer.id, []]));
    for (const entity of doc.entities) layerItems.get(entity.layer)?.push(entity);
    const next = {
      fileName: doc.fileName || 'hero_grid_config.json',
      drawingOpen,
      metaDialog,
      groupChoice,
      contextMenu,
      selectedCount: selected.size,
      editableCount: editableSelection().length,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      canPaste: clipboard.length > 0,
      arrange: arrangeState(),
      canvas: workspace(),
      recentSymbols,
      categories: C.categoryCount(doc),
      // Characters the game draws with a system font (dota-rendering inDotaFont), for the editor's notice.
      foreign: foreignGlyphs(doc.entities.filter((e) => e.type !== 'heroes' && doc.layers.find((l) => l.id === e.layer)?.visible).map((e) => e.text)),
      reference: doc.reference || null,
      referenceEditing,
      overflow: overflow(doc),
      eraserLayer: eraserTarget() || 'all',
      configIndex: doc.configIndex,
      configurations: C.configurations(doc),
      layers: [...doc.layers].reverse().map((layer) => {
        const entities = layerItems.get(layer.id),
          symbols = entities.filter((e) => e.type === 'symbol');
        return {
          ...layer,
          name: C.layerName(layer),
          expanded: !collapsed.has(layer.id),
          erasing: BRUSH_TOOLS.has(tool) && eraserTarget() === layer.id,
          count: entities.length,
          selected: entities.length > 0 && entities.every((e) => selected.has(e.id)),
          symbolCount: symbols.length,
          symbolsSelected: symbols.some((e) => selected.has(e.id)),
          entries: entities
            .filter((e) => e.type !== 'symbol')
            .slice(0, 80)
            .map((e) => ({
              id: e.id,
              name: e.name || e.text || t('Без названия'),
              type: e.type,
              count: e.heroIds.length,
              selected: selected.has(e.id)
            }))
        };
      }),
      group: group ? { ...group, heroIds: [...group.heroIds] } : null,
      picker: picker ? { id: picker.id, name: picker.name, heroIds: [...picker.heroIds] } : null,
      zoom,
      focused,
      preview,
      tool,
      mode,
      resizing: gesture?.type === 'resize',
      reorderingHeroes: !!heroMotion,
      proportional: !!gesture?.proportional,
      rotationFrame: canRotateSelection() ? activeSelectionFrame(items) : null,
      rotating: gesture?.type === 'rotate',
      rotationSnapped: !!gesture?.angleSnap,
      symbols: C.countSymbols(doc),
      optimizable: simplifiableItems(doc).length,
      groups: doc.entities.filter((e) => e.type === 'heroes').length,
      heroes: doc.entities.reduce((n, e) => n + e.heroIds.length, 0)
    };
    const key = JSON.stringify({
      ...next,
      reference: next.reference ? { ...next.reference, src: referenceRevision } : null
    });
    if (key === snapshotKey) return;
    snapshotKey = key;
    snapshot = next;
    subscribers.forEach((fn) => fn());
  }
  function updateResize(p, proportional) {
    const delta = { x: p.x - gesture.start.x, y: p.y - gesture.start.y };
    if (snap) {
      delta.x = Math.round(delta.x / 8) * 8;
      delta.y = Math.round(delta.y / 8) * 8;
    }
    const minSize = gesture.items.some((item) => item.type === 'heroes') ? DOTA.header + 10 : 10;
    const resized = C.resizeInFrame(
      gesture.items,
      gesture.bounds,
      delta,
      gesture.corner,
      proportional,
      minSize
    );
    const byId = new Map(doc.entities.map((item) => [item.id, item]));
    for (const [index, original] of gesture.items.entries()) {
      const e = Object.assign(byId.get(original.id), resized[index]);
      // A text in a box takes the stretched frame as its box and wraps again.
      if (e.box && e.type !== 'heroes') rewrapBox(e, C.boxSource(e), { w: e.w, h: e.h });
    }
    moveItems(gesture.items.map((item) => byId.get(item.id)));
    gesture.proportional = proportional;
    draw();
  }
  function canRotateSelection() {
    const items = selection();
    return (
      items.length > 0 &&
      items.every((item) => item.type !== 'heroes' && editable(item)) &&
      (items.length > 1 ||
        Array.from(items[0].text || '').filter((ch) => !/\s/u.test(ch)).length > 1)
    );
  }
  function prepareTextMetrics(items, force = false) {
    for (const item of items) {
      if (item.type === 'heroes' || item.rowGlyphs || Array.from(item.text).length < 2) continue;
      if (force || item.textMetrics?.text !== item.text.toUpperCase() || item.textMetrics.model !== TEXT_MODEL)
        item.textMetrics = measureCategoryText(ctx, item.text);
    }
  }
  function activeSelectionFrame(items = selection()) {
    if (gesture?.type === 'rotate')
      return {
        ...gesture.bounds,
        x: gesture.bounds.x + (gesture.originOffset?.x || 0),
        y: gesture.bounds.y + (gesture.originOffset?.y || 0),
        rotation: C.normalizeAngle(gesture.bounds.rotation + gesture.appliedAngle)
      };
    return frameOf(items);
  }
  function startRotation(event) {
    if (event.button !== 0 || gesture || preview || tool !== 'select' || !canRotateSelection())
      return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    const p = point(event),
      items = editableSelection();
    prepareTextMetrics(items);
    gesture = {
      type: 'rotate',
      pointerId: event.pointerId,
      start: p,
      current: p,
      previous: p,
      angle: 0,
      appliedAngle: 0,
      angleSnap: event.shiftKey,
      before: C.clone(doc),
      items: C.clone(items),
      bounds: frameOf(items)
    };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = ROTATE_CURSOR;
    draw();
  }
  function updateRotation(p, angleSnap) {
    const center = C.frameCenter(gesture.bounds);
    // Accumulate shortest deltas to cross ±180° continuously, including full turns.
    if (Math.hypot(p.x - center.x, p.y - center.y) > 2 / zoom) {
      gesture.angle += C.rotationDelta(center, gesture.previous, p);
      gesture.previous = p;
    }
    const absolute = gesture.bounds.rotation + gesture.angle;
    gesture.appliedAngle =
      (angleSnap ? Math.round(absolute / 15) * 15 : absolute) - gesture.bounds.rotation;
    gesture.angleSnap = angleSnap;
    const rotated = C.rotateItems(gesture.items, gesture.bounds, gesture.appliedAngle);
    const byId = new Map(doc.entities.map((item) => [item.id, item]));
    gesture.items.forEach((original, index) =>
      Object.assign(byId.get(original.id), rotated[index])
    );
    gesture.originOffset = moveItems(gesture.items.map((item) => byId.get(item.id)));
    draw();
  }
  publishUI();
  return {
    useBrushSymbol,
    rememberSymbols: remember,
    resizeCanvas,
    setZoom,
    getDocument: () => C.clone(doc),
    addCatalogGrid: (grid) => {
      const added = commit(() => {
        doc = appendCatalogGrid(doc, grid);
        selected.clear(); pickerGroupId = null;
      }, t('Сетка из мастерской добавлена'));
      if (added) {
        resetGridView();
        track('editor.file', { action: 'workshop' });
        track('editor.import', { kind: 'workshop' });
      }
      return added;
    },
    simplifyArt: (percent) => commit(() => { doc = simplifyArtwork(doc, percent).doc; }, t('Плотность уменьшена. Ctrl+Z — отменить')),
    // pack: «Упаковать точки» (dot-packing.mjs), exactly as the optimizer dialog previews it.
    optimizeArt: (target, pack = false) => commit(() => {
      doc = optimizeCategories(planOptimization(doc, (text) => measureCategoryWidth(ctx, text), { pack, count: pickCount }), target).doc;
    }, pack ? t('Точки упакованы в строки. Ctrl+Z — отменить') : t('Категории сокращены. Ctrl+Z — отменить')),
    downloadOptimized: (target, pack = false) => {
      try {
        const measure = (text) => measureCategoryWidth(ctx, text);
        const outputDoc = target === null ? (pack ? packSymbols(doc, measure).doc : doc)
          : optimizeCategories(planOptimization(doc, measure, { pack, count: pickCount }), target).doc;
        const output = C.exportDota(outputDoc, null, { widths: pickWidths });
        download(JSON.stringify(withGridNote(output, t(GRID_NOTE)), null, 2), 'hero_grid_config.json');
        track('editor.export', { type: 'optimized' });
        toast(t('Оптимизированный JSON скачан'));
        return true;
      } catch (error) { toast(error.message, true); return false; }
    },
    importGrids: () => $('fileInput').click(),
    setSyncStatus: text => { cloudSaveStatus = text || ''; renderSaveIndicator(); },
    closeContextMenu,
    runContextAction: (action) => {
      const anchor = contextMenu?.point;
      closeContextMenu(true);
      if (action.startsWith('tool:')) pickTool(action.slice(5));
      else if (action === 'undo') undo();
      else if (action === 'redo') redo();
      else if (action === 'copy') copySelection();
      else if (action === 'paste') pasteSelection(anchor);
      else if (action === 'add-meta-group') openMeta('group');
      else if (action === 'add-group') {
        setMode('heroes');
        addGroup(anchor);
      } else if (action === 'add-text') openText(anchor);
      else if (action === 'select-all') select(doc.entities.filter(editable).map((e) => e.id));
      else if (action === 'fit') $('fitButton').click();
      else if (action === 'replace-glyphs') openReplaceGlyphs();
      else selectionAction(action);
    },
    // «Текст в ASCII» (src/TextArtDialog.jsx): one symbol per glyph in its cell (scripts/text-art.mjs).
    addTextArt: (art, name) => {
      const done = commit(() => {
        const result = C.addArtwork(doc, placeTextArt(art, workspace(), ink), name ? t('Текст «{name}»', { name }) : t('Текст'));
        selected = new Set(result.items.map((item) => item.id));
      }, t('Надпись добавлена'));
      if (done) { setTool('select'); track('editor.import', { kind: 'text' }); }
      return done;
    },
    // «Предложить свой арт» from the editor (src/ArtSubmission.jsx): what can be offered — the selection,
    // each layer but «Герои», everything — and its rows (core artRows). Visible layers only.
    artSources: () => {
      const shown = new Set(doc.layers.filter((layer) => layer.visible).map((layer) => layer.id));
      const art = doc.entities.filter((e) => e.type !== 'heroes' && !e.meta && shown.has(e.layer));
      const chosen = art.filter((e) => selected.has(e.id));
      // The base layers' names say nothing of the drawing: the grid's name is offered instead.
      const layers = doc.layers.filter((layer) => layer.id !== 'heroes').map((layer) => ({ id: `layer:${layer.id}`, label: C.layerName(layer), name: ['decor', 'background'].includes(layer.id) ? doc.name : C.layerName(layer),
        count: art.filter((e) => e.layer === layer.id).length })).filter((source) => source.count);
      return [...(chosen.length ? [{ id: 'selection', label: t('Выделенное'), name: '', count: chosen.length }] : []), ...layers,
        ...(layers.length > 1 ? [{ id: 'all', label: t('Всё, кроме героев'), name: doc.name, count: art.length }] : [])];
    },
    artRows: (source) => {
      const shown = new Set(doc.layers.filter((layer) => layer.visible).map((layer) => layer.id));
      const ids = doc.entities.filter((e) => e.type !== 'heroes' && !e.meta && shown.has(e.layer) && (source === 'selection' ? selected.has(e.id)
        : source === 'all' || source === `layer:${e.layer}`)).map((e) => e.id);
      return C.artRows(doc, ids, (text) => measureCategoryWidth(ctx, text));
    },
    addAsciiArt: (art) => {
      const layout = artLayout(art, (text) =>
        measureCategoryText(ctx, text).advances.reduce((a, b) => a + b, 0)
      );
      const done = commit(() => {
        const result = C.addArtwork(doc, placeAsciiArt(layout, workspace()), art.name);
        selected = new Set(result.items.map((item) => item.id));
      }, t('Арт добавлен'));
      if (done) setTool('select');
      return done;
    },
    openMeta,
    closeMeta: () => { metaDialog = null; publishUI(); },
    chooseGroup,
    closeGroupChoice: () => { groupChoice = null; publishUI(); },
    // One meta group (core metaGroup) where there is room for it, its numbers and captions.
    addMetaGroup: (name, heroIds, labels) => {
      const layer = doc.layers.find((l) => l.id === 'heroes');
      if (layer.locked || !layer.visible) { toast(t('Открой и разблокируй слой «Герои».'), true); return false; }
      const measure = (text) => measureCategoryWidth(ctx, text).width;
      const size = C.metaGroupSize(heroIds.length, 1.08), caption = Math.max(...C.META_CAPTIONS.map(measure)) + 20;
      // The group, its title above and the two lines of numbers under it.
      const { x, y } = freeSpot(size.w, size.h + DOTA.header + 40, Math.round(caption));
      let added = null;
      const done = commit(() => {
        added = C.metaGroup(doc, { name, heroIds, labels, x, y, measure });
        doc.entities.push(added);
        selected = new Set([added.id]);
      }, t('Группа по мете добавлена'));
      if (done) { metaDialog = null; setMode('heroes'); setTool('select'); publishUI(); }
      return done;
    },
    // A new grid in the file from the meta (core addMetaConfig); false when the file is full.
    // `options`: the numbers under the portraits and the legend; their widths in the game's font.
    addMetaGrid: (name, heading, groups, options = {}) => {
      if (doc.source.configs.length >= C.MAX_CONFIGS) { toast(t('В одном файле допускается до 100 сеток.'), true); return false; }
      const added = commit(() => {
        doc = C.addMetaConfig(doc, name, heading, groups, { ...options, measure: (text) => measureCategoryWidth(ctx, text).width });
        selected.clear(); pickerGroupId = null;
      }, options.done || t('Сетка меты добавлена в файл'));
      if (added) { metaDialog = null; resetGridView(); track('editor.file', { action: 'template' }); }
      return added;
    },
    // The same heroes of a group in another order (scripts/hero-meta.mjs orderByMeta).
    orderGroup: (groupId, heroIds) => {
      const group = doc.entities.find((e) => e.id === groupId && e.type === 'heroes');
      if (!group || !editable(group) || heroIds.length !== group.heroIds.length || [...heroIds].sort().join() !== [...group.heroIds].sort().join()) return false;
      const done = commit(() => { group.heroIds = [...heroIds]; }, t('Герои упорядочены по мете'));
      if (done) { metaDialog = null; publishUI(); }
      return done;
    },
    closeDrawing: () => {
      drawingOpen = false;
      publishUI();
    },
    addDrawing: (items, reference) => {
      const fresh = reference && reference.src !== doc.reference?.src;
      const done = commit(() => {
        const result = C.addArtwork(doc, items, t('Рисунок'));
        selected = new Set(result.items.map((e) => e.id));
        if (reference) doc.reference = reference;
      }, t('Рисунок добавлен'));
      if (done) {
        drawingOpen = false;
        setTool('select');
        publishUI();
        if (fresh) track('editor.import', { kind: 'image' }); // the drawing's reference picture
      }
      return done;
    },
    editReference: () => {
      const next = !referenceEditing;
      setTool('select'); selected.clear(); referenceEditing = next; draw();
    },
    previewReference: (opacity) => {
      referencePreview = opacity == null || !doc.reference ? null : { reference: doc.reference, opacity };
      requestPaint();
    },
    setReference: (reference) => {
      const added = reference && reference.src !== doc.reference?.src;
      commit(() => { if (reference) doc.reference = reference; else delete doc.reference; });
      if (added) { setTool('select'); selected.clear(); referenceEditing = true; draw(); track('editor.import', { kind: 'image' }); }
      if (!reference) { referenceEditing = false; draw(); }
    },
    cropOverflow: () =>
      commit(() => {
        prepareTextMetrics(doc.entities);
        cropSymbols(doc);
      }, t('Символы за границами удалены')),
    // Selects the symbols and text holding any of `chars` (the font notice's «Выделить»), so they can
    // be replaced with «Заменить символы».
    selectGlyphs: (chars) => {
      const wanted = new Set(chars), found = doc.entities.filter((e) => editable(e) && e.type !== 'heroes' && Array.from(e.text || '').some((char) => wanted.has(char)));
      select(found.map((e) => e.id));
      toast(found.length ? t('Выделено: {count}. Заменить: правая кнопка мыши → «Заменить символы…».', { count: found.length }) : t('Таких символов на холсте нет (или они на закрытых слоях).'), !found.length);
    },
    setEraserLayer,
    selectAllHeroes: (ids) => {
      const group = doc.entities.find((e) => e.id === pickerGroupId);
      if (!group || !editable(group)) return;
      commit(() => {
        group.heroIds = [...new Set([...group.heroIds, ...ids.filter((id) => heroById.has(id))])];
        selected = new Set([group.id]);
      });
    },
    startRotation,
    rotateSelection: (delta) => {
      if (!canRotateSelection() || gesture) return;
      commit(() => {
        const items = editableSelection();
        prepareTextMetrics(items);
        const rotated = C.rotateItems(items, frameOf(items), delta);
        items.forEach((item, index) => Object.assign(item, rotated[index]));
        moveItems(items);
      });
    },
    refresh: () => {
      inkCache.clear();
      for (const state of [doc, ...Object.values(doc.configDrafts || {})])
        prepareTextMetrics(
          state.entities.filter((e) => e.rotation),
          true
        );
      draw();
      renderImagePreview();
    },
    subscribe: (callback) => {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    flush: async () => {
      finishLiveEdit();
      await flushSave();
      await projectStorage.queue;
      if (saveDirty || saveInFlight) throw new Error(t('Не удалось сохранить файл. Скачай проект перед выходом.'));
      // The local document is durable. A slow network must not trap the user in a file.
      projectStorage.syncPending?.();
    },
    getSnapshot: () => snapshot,
    // RU / EN makes the editor again (src/App.jsx): the tab, tool, selection, settings panel, zoom,
    // scroll, undo steps and copied objects come back.
    getView: () => ({ mode, tool, focused, selected: [...selected], zoom: fit ? null : zoom, scroll: [viewport.scrollLeft, viewport.scrollTop],
      history: { past: [...history.past], future: [...history.future] }, clipboard: [clipboard, clipboardArtwork] }),
    setView: (view) => {
      if (view.history) { history.past = [...view.history.past]; history.future = [...view.history.future]; }
      if (view.clipboard) [clipboard, clipboardArtwork] = view.clipboard;
      if (view.focused !== focused) setFocus(view.focused);
      setMode(view.mode);
      setTool(view.tool, false);
      const ids = new Set(doc.entities.map((entity) => entity.id));
      selected = new Set(view.selected.filter((id) => ids.has(id)));
      if (view.zoom) {
        fit = false; zoom = clampZoom(view.zoom); updateZoom();
        [viewport.scrollLeft, viewport.scrollTop] = view.scroll;
      }
      render();
      publishUI();
    },
    switchGrid,
    newGrid: () => chooseTemplate('blank'),
    renameGrid: renameProject,
    deleteGrid,
    fitCanvas: () => { if (!preview) { fit = true; updateZoom(); } },
    selectEntity: (id, additive = false) => {
      if (additive) {
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
        select(selected);
      } else select([id]);
      setTool('select');
    },
    // With the eraser or «Распыление» on, a layer picked in the list becomes theirs and the tool stays.
    selectLayer: (id, symbolsOnly = false) => {
      if (BRUSH_TOOLS.has(tool)) {
        setEraserLayer(id);
        const layer = doc.layers.find((l) => l.id === id);
        if (layer) toast(t(tool === 'scatter' ? 'Распыление — только на слое «{name}»' : 'Ластик стирает только на слое «{name}»', { name: C.layerName(layer) }));
        return;
      }
      select(
        doc.entities
          .filter((e) => e.layer === id && (!symbolsOnly || e.type === 'symbol'))
          .map((e) => e.id)
      );
      setTool('select');
    },
    collapseLayer: (id) => {
      if (collapsed.has(id)) collapsed.delete(id);
      else collapsed.add(id);
      publishUI();
    },
    toggleLayer: (id, property) => {
      if (!['visible', 'locked'].includes(property)) return;
      const layer = doc.layers.find((l) => l.id === id);
      if (!layer) return;
      commit(() => {
        layer[property] = !layer[property];
      });
    },
    deleteLayer: (id) => commit(() => C.deleteArtwork(doc, id), t('Слой удалён')),
    openHeroPicker,
    removeHero: (groupId, index, heroId) => {
      const group = doc.entities.find((e) => e.id === groupId && e.type === 'heroes');
      if (!group || !editable(group) || preview || gesture || group.heroIds[index] !== heroId) return;
      commit(() => {
        group.heroIds.splice(index, 1);
        selected = new Set([group.id]);
      });
    },
    closeHeroPicker: () => {
      pickerGroupId = null;
      publishUI();
    },
    toggleHero: (id) => {
      const group = doc.entities.find((e) => e.id === pickerGroupId);
      if (!group || !editable(group) || !heroById.has(id)) return;
      commit(() => {
        group.heroIds = group.heroIds.includes(id)
          ? group.heroIds.filter((h) => h !== id)
          : [...group.heroIds, id];
        selected = new Set([group.id]);
      });
    },
    addGroup: () => {
      setMode('heroes');
      addGroup();
    },
    setMode,
    closeSettings: () => setFocus(true),
    templateRoles,
    templateMinimal,
    quickImage,
    dispose: () => {
      if (disposed) return;
      if (gesture?.type === 'hero-reorder') finishGesture(null, true);
      heroMotion = null;
      if (preview) setPreview(false);
      flushSave();
      disposed = true;
      stopPreviewBackground();
      if (referenceImage) referenceImage.onload = null;
      if (customCanvasFont) document.fonts.delete(customCanvasFont);
      abort.abort();
      resizeObserver.disconnect();
      imageResizeObserver.disconnect();
      subscribers.clear();
      clearTimeout(saveTimer);
      clearTimeout(saveDeadline);
      clearTimeout(toastTimer);
      cancelAnimationFrame(convertFrame);
      for (const jobs of [rowsJobs, traceJobs, rowDrafts, traceDrafts]) jobs.worker?.terminate();
      clearTimeout(modalCloseTimer);
      exportGuideCleanup?.();
      clearTimeout(imageCloseTimer);
      imageRequest++;
      imageDialog.close();
      focusButton.onclick = null;
      releaseSourceImage();
      $('propertiesPanel').inert = false;
      document.body.classList.remove('focus-mode');
      for (const img of portraits.values())
        if (img) {
          img.onload = null;
          img.onerror = null;
        }
    }
  };
}
