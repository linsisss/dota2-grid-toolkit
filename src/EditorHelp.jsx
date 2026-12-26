import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from './catalog/Common.jsx';
import { Icon } from './Icon.jsx';
import { useBeats, DotPicture, faceOf, Group, groupSize, Pointer, Stage, Symbols } from './intro/scene.jsx';
import { GRID_LESSON_EVENT } from './intro/GridLesson.jsx';
import { TOUR_EVENT } from './EditorTour.jsx';
import { COMMUNITY, COMMUNITY_EVENT } from '../scripts/community.mjs';
import { APP_VERSION } from '../scripts/version.mjs';
import { t } from '../scripts/i18n.mjs';
import './editor-help.css';

// «Работа с холстом» (made anew on 2026-12-26: it was a wall of text): the tricks, each acted out on a small canvas;
// the keys on a drawn keyboard that answers to the real one (hold Ctrl for its keys); saving and help. Opened by the
// «?» button and key (scripts/app.mjs sends HELP_EVENT). The keys are those of the editor's keydown handler there.
export const HELP_EVENT = 'gridstudio:help';
const SIZE = [900, 470], TEAM = [1, 44, 41, 93], OTHER = [74, 106, 126];

// A trick: name, words, keys, the beats' times and what the canvas shows on a beat.
const TRICKS = [
  { id: 'move', title: 'Двигать и менять размер', text: 'Тяни за любое место группы. Угол рамки меняет размер, с Shift сохраняются пропорции.', keys: ['Shift'], times: [600, 350, 900, 600, 350, 900],
    draw: (b) => { const at = b >= 3 ? [330, 120] : [110, 200], w = b >= 6 ? 104 : 74, box = groupSize(4, w); return <><Group title={t('КЕРРИ')} heroes={TEAM} x={at[0]} y={at[1]} w={w} framed={b >= 1}/>
      <Pointer {...(b < 4 ? { x: at[0] + 150, y: at[1] + 80, down: b >= 2 && b < 4 } : { x: at[0] + box.w + 9, y: at[1] + box.h + 34, down: b >= 5 })}/></>; } },
  { id: 'heroes', title: 'Добавить героев', text: 'Выбери группу и нажми «+» после последнего портрета. В окне выбора есть поиск и фильтр по атрибуту.', keys: ['/'], times: [500, 500, 450, 450, 450, 900],
    draw: (b) => <><Group title={t('КЕРРИ')} heroes={TEAM} shown={Math.max(1, Math.min(4, b))} x={230} y={150} w={100} framed plus/><Pointer x={280 + Math.min(3, Math.max(1, b)) * 105} y={250} down={b >= 1 && b < 5} ms={320}/></> },
  { id: 'order', title: 'Поменять порядок', text: 'Перетащи портрет внутри группы: соседи расступятся. Esc отменяет перестановку, пока держишь кнопку.', keys: ['Esc'], times: [600, 400, 800, 500],
    draw: (b) => <><Group title={t('КЕРРИ')} heroes={TEAM} x={230} y={150} w={100} framed lift={b === 1 || b === 2 ? 93 : null} order={b >= 2 ? [93, 1, 44, 41] : TEAM}/><Pointer x={b >= 2 ? 285 : 600} y={250} down={b === 1 || b === 2}/></> },
  { id: 'many', title: 'Выделить несколько', text: 'Обведи объекты рамкой с пустого места. Shift + клик добавляет ещё один, Ctrl + G собирает выделенное в группу.', keys: ['Shift', 'Ctrl + G'], times: [600, 300, 900, 500, 900],
    draw: (b) => { const dy = b >= 5 ? -30 : 0; return <><Group title={t('КЕРРИ')} heroes={TEAM} x={90} y={150 + dy} w={78} framed={b >= 3}/><Group title={t('МИД')} heroes={OTHER} x={500} y={150 + dy} w={78} framed={b >= 3}/>
      <i className="eh-marquee" style={{ width: b >= 2 ? 740 : 0, height: b >= 2 ? 220 : 0, opacity: b >= 1 && b < 3 ? 1 : 0 }}/><Pointer x={b < 2 ? 60 : b < 4 ? 800 : 300} y={b < 2 ? 115 : b < 4 ? 335 : 240 + dy} down={(b >= 1 && b < 3) || b >= 5} ms={850}/></>; } },
  { id: 'turn', title: 'Повернуть', text: 'Тяни снаружи угла рамки. Shift поворачивает шагами по 15°, точный угол можно ввести в свойствах.', keys: ['Shift'], times: [600, 400, 1000, 500],
    draw: (b) => <><i className="eh-word" style={{ rotate: b >= 2 ? '-15deg' : '0deg' }}>GG WP<span className="sc-frame"><i/><i/><i/><i/></span></i><Pointer x={b >= 2 ? 672 : 690} y={b >= 2 ? 120 : 300} down={b === 1 || b === 2} ms={900}/></> },
  { id: 'brush', title: 'Рисовать символами', text: 'Выбери кисть и символ. С Shift линия идёт прямо, скобки [ и ] меняют размер кисти и ластика.', keys: ['B', 'E', '[', ']'], times: [500, 1300, 700],
    draw: (b) => { const line = Array.from({ length: 24 }, (_, i) => [130 + i * 28, 235 + Math.sin(i / 1.9) * 70]); return <><Symbols points={line} glyphs={['★', '☆']} on={b >= 1} each={42}/><Pointer x={b >= 1 ? 790 : 130} y={b >= 1 ? 235 + Math.sin(23 / 1.9) * 70 : 240} down={b === 1} ms={1100}/></>; } },
  { id: 'part', title: 'Взять часть рисунка', text: 'Alt + клик или двойной клик берёт один символ из арта. Alt + рамка или лассо вырезает кусок, его можно двигать отдельно.', keys: ['Alt', 'L'], times: [600, 350, 900, 500, 900],
    draw: (b) => <><DotPicture src={faceOf(22)} className="eh-art"/><span className="eh-cut" style={{ translate: b >= 5 ? '230px 40px' : '0 0', opacity: b >= 3 ? 1 : 0 }}><DotPicture src={faceOf(22)} className="eh-art"/></span>
      <i className="eh-marquee" style={{ left: 300, top: 52, width: b >= 2 ? 180 : 0, height: b >= 2 ? 150 : 0, opacity: b >= 1 && b < 5 ? 1 : 0 }}/><Pointer x={b < 2 ? 300 : b < 4 ? 480 : b < 5 ? 400 : 630} y={b < 2 ? 56 : b < 4 ? 205 : b < 5 ? 140 : 180} down={(b >= 1 && b < 3) || b >= 4} ms={850}/></> },
  { id: 'canvas', title: 'Двигать сам холст', text: 'Удерживай пробел и тяни. Колесо мыши приближает к курсору, 0 вписывает холст в окно.', keys: ['Пробел', '0'], times: [600, 350, 900, 700, 900],
    draw: (b) => <><div className="eh-view" style={{ transform: b >= 5 ? 'none' : b >= 4 ? 'translate(-150px, -110px) scale(1.55)' : b >= 2 ? 'translate(-150px, -50px)' : 'none' }}><Group title={t('КЕРРИ')} heroes={TEAM} x={90} y={150} w={78}/><Group title={t('МИД')} heroes={OTHER} x={500} y={150} w={78}/></div>
      <Pointer x={b >= 2 && b < 5 ? 360 : 510} y={b >= 2 && b < 5 ? 340 : 390} down={b === 1 || b === 2} ms={850} hand/></> },
  { id: 'picture', title: 'Картинка в символы', text: 'Перетащи картинку на холст или открой «ASCII-арты». Готовый рисунок остаётся правкой: его можно стирать и дорисовывать.', keys: [], times: [500, 900, 1500, 900],
    draw: (b) => <div className={`gl-art eh-picture${b >= 1 ? ' is-in' : ''}${b >= 2 ? ' is-dots' : ''}`}><img src={faceOf(35)} alt=""/><DotPicture src={faceOf(35)}/><i/></div> }
];
// On a phone: the same tricks by finger, without the keys (and without the one only a keyboard can do).
const FINGERS = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const TOUCH = {
  move: 'Тяни за любое место группы. Угол рамки меняет размер.',
  order: 'Перетащи портрет внутри группы: соседи расступятся.',
  many: 'Обведи объекты рамкой с пустого места или возьми «Лассо».',
  turn: 'Тяни снаружи угла рамки. Точный угол можно ввести в свойствах.',
  brush: 'Выбери кисть и символ, закрой панель и веди пальцем по холсту.',
  canvas: 'Двигай холст двумя пальцами и ими же приближай. Кнопка с уголками внизу вписывает его в окно.',
  picture: 'Открой «ASCII-арты» и выбери картинку. Готовый рисунок остаётся правкой: его можно стирать и дорисовывать.'
};
const SHOWN = FINGERS ? TRICKS.filter((trick) => trick.id !== 'part').map((trick) => ({ ...trick, text: TOUCH[trick.id] || trick.text, keys: [] })) : TRICKS;
function Trick({ trick }) {
  const beat = useBeats(trick.times, trick.id, 1500);
  return <Stage size={SIZE} className="eh-stage"><i className="gl-lines"/>{trick.draw(beat)}</Stage>;
}
function Tricks() {
  const [at, setAt] = useState(0), trick = SHOWN[at];
  return <div className="eh-tricks">
    <nav aria-label={t('Приёмы')}>{SHOWN.map((item, i) => <button key={item.id} type="button" aria-current={i === at ? 'true' : undefined} onClick={() => setAt(i)}>{t(item.title)}</button>)}</nav>
    <section aria-live="polite"><Trick key={trick.id} trick={trick}/><h3>{t(trick.title)}</h3><p>{t(trick.text)}</p>
      {trick.keys.length > 0 && <span className="eh-keys">{trick.keys.map((key) => <kbd key={key}>{t(key)}</kbd>)}</span>}</section>
  </div>;
}

// The keyboard: [code, what is written on it, its width in keys].
const ROWS = [
  [['Escape', 'Esc', 1], ...'1234567890'.split('').map((d) => [`Digit${d}`, d, 1]), ['Minus', '−', 1], ['Equal', '+', 1], ['Backspace', 'Backspace', 2]],
  [['Tab', 'Tab', 1.5], ...'QWERTYUIOP'.split('').map((c) => [`Key${c}`, c, 1]), ['BracketLeft', '[', 1], ['BracketRight', ']', 1], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'Caps', 1.75], ...'ASDFGHJKL'.split('').map((c) => [`Key${c}`, c, 1]), ['Semicolon', ';', 1], ['Quote', '\'', 1], ['Enter', 'Enter', 2.25]],
  [['ShiftLeft', 'Shift', 2.25], ...'ZXCVBNM'.split('').map((c) => [`Key${c}`, c, 1]), ['Comma', ',', 1], ['Period', '.', 1], ['Slash', '/', 1], ['ShiftRight', 'Shift', 2.75]],
  [['ControlLeft', 'Ctrl', 1.5], ['AltLeft', 'Alt', 1.5], ['Space', 'Пробел', 6.5], ['Delete', 'Del', 1.5], ['ArrowLeft', '←', 1], ['ArrowUp', '↑', 1], ['ArrowDown', '↓', 1], ['ArrowRight', '→', 1]]
];
// [group, [what it does, how it is written, codes, with Ctrl]].
const KEYS = [
  ['Инструменты', [['Выделение', 'V', ['KeyV']], ['Кисть', 'B', ['KeyB']], ['Ластик', 'E', ['KeyE']], ['Размер кисти и ластика', '[ ]', ['BracketLeft', 'BracketRight']], ['Текст', 'T', ['KeyT']], ['Фигура', 'R', ['KeyR']], ['Лассо', 'L', ['KeyL']], ['Взять символ', 'I', ['KeyI']], ['Выбор героев', '/', ['Slash']]]],
  ['Холст', [['Двигать холст', 'Пробел', ['Space']], ['Крупнее и мельче', '+ −', ['Equal', 'Minus']], ['Вписать в окно', '0', ['Digit0']], ['Линии сетки', 'G', ['KeyG']], ['Превью как в игре', 'P', ['KeyP']], ['Панель настроек', 'F', ['KeyF']], ['Сохранить', 'Ctrl + S', ['KeyS'], true], ['Открыть файл', 'Ctrl + O', ['KeyO'], true]]],
  ['Правка', [['Отменить', 'Ctrl + Z', ['KeyZ'], true], ['Вернуть отменённое', 'Ctrl + Y', ['KeyY'], true], ['Выделить всё', 'Ctrl + A', ['KeyA'], true], ['Копировать', 'Ctrl + C', ['KeyC'], true], ['Вставить', 'Ctrl + V', ['KeyV'], true], ['Дублировать', 'Ctrl + D', ['KeyD'], true], ['Объединить', 'Ctrl + G', ['KeyG'], true], ['Разъединить', 'Ctrl + Shift + G', [], true], ['Сдвинуть на 1 px', '← ↑ ↓ →', ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']], ['Сдвинуть на 10 px', 'Shift + ← ↑ ↓ →', []], ['Удалить', 'Delete', ['Delete', 'Backspace']], ['Снять выделение', 'Esc', ['Escape']]]],
  ['С мышкой', [['Сохранить пропорции', 'Shift + угол'], ['Поворот шагом 15°', 'Shift + поворот'], ['Добавить к выделению', 'Shift + клик'], ['Один символ из арта', 'Alt + клик'], ['Часть арта', 'Alt + рамка'], ['Без прилипания', 'Ctrl + перетаскивание']]]
];
const ALL = KEYS.flatMap(([, list]) => list).filter((item) => item[2]?.length);
const forKey = (code, ctrl) => ALL.find((item) => !!item[3] === ctrl && item[2].includes(code)) || null;
function Keys() {
  const [ctrl, setCtrl] = useState(false), [held, setHeld] = useState(''), [over, setOver] = useState('');
  const hold = useRef(0);
  useEffect(() => {
    const down = (event) => {
      if (['Control', 'Meta'].includes(event.key)) setCtrl(true);
      const mod = event.ctrlKey || event.metaKey, found = forKey(event.code, mod);
      // Tab, Enter, Escape and the arrows on the window's own controls keep their work; the browser's Ctrl + S does not come.
      if (!['Tab', 'Enter', 'Escape'].includes(event.code) && found) event.preventDefault();
      if (event.code !== 'Escape') { clearTimeout(hold.current); setHeld(event.code); }
    };
    const up = (event) => { if (['Control', 'Meta'].includes(event.key)) setCtrl(false); clearTimeout(hold.current); hold.current = setTimeout(() => setHeld(''), 700); };
    const blur = () => { setCtrl(false); setHeld(''); };
    addEventListener('keydown', down, true); addEventListener('keyup', up, true); addEventListener('blur', blur);
    return () => { clearTimeout(hold.current); removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); removeEventListener('blur', blur); };
  }, []);
  const shown = over || held, active = shown ? forKey(shown, ctrl) : null;
  return <div className="eh-shortcuts">
    <div className="eh-board" role="img" aria-label={t('Клавиатура с горячими клавишами')}>{ROWS.map((row, i) => <div key={i}>{row.map(([code, label, w]) => {
      const is = forKey(code, ctrl), mod = code === 'ControlLeft';
      return <span key={code} style={{ flexGrow: w }} className={`${is ? 'is-used' : ''}${mod && ctrl ? ' is-mod' : ''}${mod ? ' is-ctrl' : ''}${shown === code ? ' is-down' : ''}`} onPointerEnter={() => setOver(is ? code : '')} onPointerLeave={() => setOver('')} onClick={mod ? () => setCtrl((value) => !value) : undefined}>{t(label)}</span>; })}</div>)}</div>
    <p className="eh-now" role="status">{active ? <><kbd>{t(active[1])}</kbd>{t(active[0])}</> : ctrl ? t('Это клавиши вместе с Ctrl') : t('Нажми любую клавишу. Удерживай Ctrl, чтобы увидеть сочетания.')}</p>
    <div className="eh-lists">{KEYS.map(([title, list]) => <section key={title}><h3>{t(title)}</h3><dl>{list.map((item) => <div key={item[0]} className={active === item ? 'is-now' : undefined}><dt>{t(item[0])}</dt><dd>{t(item[1])}</dd></div>)}</dl></section>)}</div>
  </div>;
}

function Project({ editor, leave }) {
  const row = (icon, title, hint, props) => { const Tag = props.href ? 'a' : 'button'; return <Tag key={title} {...(props.href ? { target: '_blank', rel: 'noreferrer' } : { type: 'button' })} className="eh-row" {...props}><Icon name={icon} size={22}/><span><b>{title}</b><small>{hint}</small></span><Icon name={props.href ? 'external' : 'chevronRight'} size={18}/></Tag>; };
  const send = (name, detail) => () => leave(() => dispatchEvent(new CustomEvent(name, { detail })));
  return <div className="eh-project">
    <section><h3>{t('Сохранение')}</h3><p>{t('Правки сохраняются сами: в этом браузере, а после входа и в аккаунте. Редактор хранит прошлые версии, любую можно вернуть.')}</p>
      {row('history', t('Версии проекта'), t('Скачать или восстановить прошлую'), { onClick: () => leave(() => editor.openRecovery()) })}</section>
    <section><h3>{t('Обучение')}</h3>
      {row('play', t('Пройти обучение'), t('Минута о том, как собрать сетку'), { onClick: send(GRID_LESSON_EVENT) })}
      {row('cursor', t('Показать кнопки'), t('Что где лежит в редакторе'), { onClick: send(TOUR_EVENT) })}</section>
    <section><h3>{t('Помощь')}</h3>
      {row('bug', t('Сообщить о баге'), t('Опиши, что пошло не так'), { onClick: send(COMMUNITY_EVENT, { report: true }) })}
      {row('chat', t('Чат пользователей'), t('Вопросы и идеи'), { href: COMMUNITY.chat })}</section>
    <small className="eh-version">GridStudio {APP_VERSION}</small>
  </div>;
}

const TABS = [['tricks', 'Приёмы'], ['keys', 'Клавиши'], ['project', 'Проект и помощь']];
export default function EditorHelp({ editor }) {
  const [open, setOpen] = useState(false), [tab, setTab] = useState('tricks');
  useEffect(() => { const show = () => setOpen(true); addEventListener(HELP_EVENT, show); return () => removeEventListener(HELP_EVENT, show); }, []);
  const parts = useMemo(() => ({ tricks: () => <Tricks/>, keys: () => <Keys/>, project: () => <Project editor={editor} leave={(then) => { setOpen(false); setTimeout(then, 0); }}/> }), [editor]);
  if (!open) return null;
  return <Modal title={t('Работа с холстом')} size="help" onClose={() => setOpen(false)}>
    <nav className="eh-tabs" aria-label={t('Разделы')}>{TABS.filter(([id]) => !FINGERS || id !== 'keys').map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{t(label)}</button>)}</nav>
    <div className="eh-body" key={tab}>{parts[tab]()}</div>
  </Modal>;
}
