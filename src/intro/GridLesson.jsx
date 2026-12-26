import { useEffect, useMemo, useState } from 'react';
import Intro, { IntroStart } from './Intro.jsx';
import { lessonDone, lessonSeen } from './lessons.js';
import { DotPicture, faceOf, Group, groupSize, Pointer, Stage, Symbols, useBeats } from './scene.jsx';
import { Icon } from '../Icon.jsx';
import { CATALOG_PATH } from '../catalog/api.js';
import { TOUR_EVENT } from '../EditorTour.jsx';
import { t } from '../../scripts/i18n.mjs';
import ground from '../../assets/backgrounds/dota-grid-1x.webp';
import './grid-lesson.css';

// The grid editor's lesson: one grid grows from an empty canvas to a file in Dota, on the canvas's own 1193 × 593.
// Shown at the first visit (lessonSeen('grid'); who took the tour before is not shown it) and from «Работа с
// холстом». «Показать кнопки» at its end starts the tour over the real editor (src/EditorTour.jsx).
const fingers = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// Who comes from a grid's page with its own lesson (ChangeLesson.jsx) has just been told what to do here: next time.
// Read at once: the page takes the grid out of its address before the editor is drawn.
const told = typeof location === 'object' && new URLSearchParams(location.search).has('catalog') && lessonSeen('change');
export const GRID_LESSON_EVENT = 'gridstudio:lesson';
const SIZE = [1193, 593], ART = 22;
const GROUPS = [
  { title: 'КЕРРИ', heroes: [1, 44, 41, 93], x: 44, y: 92 }, { title: 'МИД', heroes: [74, 106, 35, 126], x: 392, y: 92 },
  { title: 'ОФФЛЕЙН', heroes: [129, 137, 14, 18], x: 44, y: 262 }, { title: 'ПОДДЕРЖКА', heroes: [119, 86, 25, 26], x: 392, y: 262 }];
const W = 78, SMALL = 58, FIRST = { x: 470, y: 230 };
// A wave of stars under the groups.
const WAVE = Array.from({ length: 27 }, (_, i) => [54 + i * 25.4, 478 + Math.sin(i / 2.1) * 26]);
const TIMES = [[250], [500, 700, 350, 350, 350, 350], [600, 850, 600, 850, 500], [600, 250, 1000], [500, 800, 500, 1500], [700, 250, 700], [600, 500, 800]];

function Scene({ step }) {
  const beat = useBeats(TIMES[step] || [], step);
  const final = step === 0 || step >= 7, past = (s, b = 0) => step > s || (step === s && beat >= b) || final;
  // Where the first group is: born in the middle, carried to its place, made larger by its corner.
  const first = final || step > 2 || (step === 2 && beat >= 4) ? { x: GROUPS[0].x, y: GROUPS[0].y, w: W } : step === 2 && beat >= 2 ? { x: GROUPS[0].x, y: GROUPS[0].y, w: SMALL } : { ...FIRST, w: SMALL };
  const small = groupSize(4, SMALL), big = groupSize(4, W);
  const gather = step === 0 && beat < 1;
  const inDota = step >= 5 && past(5, 2), sent = step === 6;
  const art = { x: 772, y: 52, w: 372, h: 493 };
  const pointer = step === 1 ? { x: beat === 0 ? 700 : FIRST.x + Math.min(3, beat - 2) * (SMALL + 5) + 30, y: beat === 0 ? 480 : FIRST.y + 70, down: beat >= 2, ms: 330 }
    : step === 2 ? beat < 1 ? { x: FIRST.x + 120, y: FIRST.y + 60, down: false } : beat < 2 ? { x: FIRST.x + 120, y: FIRST.y + 60, down: true } : beat < 3 ? { x: 44 + 120, y: 92 + 60, down: true, ms: 750 } : beat < 4 ? { x: 44 + small.w + 8, y: 92 + small.h + 34, down: false } : { x: 44 + big.w + 8, y: 92 + big.h + 34, down: beat < 5, ms: 750 }
    : step === 3 ? beat < 1 ? { x: WAVE[0][0], y: WAVE[0][1] + 6 } : beat < 3 ? { x: WAVE.at(-1)[0] + 12, y: WAVE.at(-1)[1] + 6, down: beat < 3, ms: beat < 2 ? 200 : 950 } : { x: 730, y: 560 }
    : step === 4 ? beat < 1 ? { x: 1230, y: 420, down: true } : { x: beat < 2 ? 960 : 1120, y: beat < 2 ? 330 : 575, down: beat < 1, ms: 750 }
    : step === 5 ? { x: beat < 1 ? 700 : 1129, y: beat < 1 ? 400 : 38, down: beat === 1 } : { x: 1230, y: 640, hidden: true };
  return <Stage size={SIZE} className={`gl${inDota || final ? ' is-dota' : ''}${sent ? ' is-sent' : ''}`}>
    <div className="gl-sheet">
      <img className="gl-ground" src={ground} alt=""/><i className="gl-lines"/>
      {GROUPS.map((group, i) => <Group key={group.title} title={t(group.title)} heroes={group.heroes}
        {...(i === 0 ? first : { x: group.x, y: group.y, w: W })} {...(gather ? { x: [-420, 420, -420, 420][i], y: [-260, -260, 640, 640][i] } : {})}
        hidden={i === 0 ? step === 1 && beat < 1 : !past(2, 5)} shown={i === 0 ? step === 1 ? Math.max(0, beat - 2) : 4 : past(2, 5) ? 4 : 0}
        framed={i === 0 && ((step === 1 && beat >= 1) || (step === 2))} plus={i === 0 && step === 1 && beat >= 1}/>)}
      <Symbols points={WAVE} glyphs={['★', '☆']} on={past(3, 2) && !gather} each={step === 3 ? 32 : 0}/>
      <div className={`gl-art${past(4, 1) && !gather ? ' is-in' : ''}${past(4, 3) ? ' is-dots' : ''}`} style={{ left: art.x, top: art.y, width: art.w, height: art.h }}>
        <img src={faceOf(ART)} alt=""/><DotPicture src={faceOf(ART)}/><i/></div>
      {step === 5 && <span className={`gl-eye${beat >= 1 ? ' is-on' : ''}`}><Icon name="eye" size={30}/></span>}
      {step > 0 && step < 6 && <Pointer {...pointer}/>}
    </div>
    <div className={`gl-send${sent ? ' is-on' : ''}`}>
      <span className="gl-file"><Icon name="grid" size={34}/><b>hero_grid_config.json</b></span>
      <span className="gl-path"><i className={sent && beat >= 2 ? 'is-full' : ''}/></span>
      <span className={`gl-dota${sent && beat >= 3 ? ' is-on' : ''}`}><Icon name={sent && beat >= 3 ? 'check' : 'gamepad'} size={34}/><b>Dota 2</b></span>
    </div>
  </Stage>;
}

export default function GridLesson({ editor }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    addEventListener(GRID_LESSON_EVENT, show);
    let timer = 0;
    const seen = (() => { try { return localStorage.getItem('gridstudio.tour.v1') === 'done'; } catch { return true; } })() || lessonSeen('grid') || told;
    // Not over a window that came with the page (a download, «По мете»): after it is closed.
    if (!seen) { const later = () => { timer = setTimeout(() => (document.querySelector('dialog[open], .group-choice') ? later() : show()), 700); }; later(); }
    return () => { removeEventListener(GRID_LESSON_EVENT, show); clearTimeout(timer); };
  }, []);
  const steps = useMemo(() => [
    { title: t('Здесь собирают сетку героев'), text: t('Это экран «Герои» в Dota: кто где стоит, как подписан и что нарисовано вокруг, решаешь ты. Листай вниз, за минуту соберём одну.') },
    { title: t('Начни с группы'), text: t('Нажми «Герои», назови группу и добавь героев через «+». Групп может быть сколько угодно: по ролям, по друзьям, по настроению.') },
    { title: t('Поставь на место'), text: fingers ? t('Тяни группу пальцем, за угол меняй размер. Двумя пальцами приближай холст.') : t('Группу двигают мышкой, размер меняют за угол. Линии подскажут, когда края совпали с соседями.'), keys: ['V'] },
    { title: t('Рисуй символами'), text: t('Кисть ставит звёзды, рамки и линии из символов, которые Dota показывает в игре. Текст добавляется так же.'), keys: ['B', 'T'] },
    { title: t('Преврати картинку в точки'), text: fingers ? t('Открой «ASCII-арты» и выбери картинку. Редактор сам соберёт её из символов, а ты подберёшь размер, стиль и яркость.') : t('Перетащи картинку на холст. Редактор сам соберёт её из символов, а ты подберёшь размер, стиль и яркость.') },
    { title: t('Посмотри, как в игре'), text: t('Глаз наверху покажет сетку на фоне Dota, с её шрифтом и размерами. Правки сохраняются сами.'), keys: ['P'] },
    { title: t('Поставь в Dota'), text: fingers ? t('Dota стоит на компьютере. Войди в аккаунт, и сетка откроется там в «Студии», а кнопка «Скачать» поставит её в игру.') : t('Кнопка «Скачать» даст команду, которая сама положит сетку в папку Steam, или файл с видеоинструкцией. Перезапусти Dota и выбери сетку на экране «Герои».') },
    { title: t('С чего начнём?'), text: t('Обучение можно открыть снова: знак вопроса наверху.'), body: (leave) => <div className="intro-starts">
      {editor?.openMeta && <IntroStart primary icon="sparkle" title={t('Сетка по мете')} hint={t('Сильные герои каждой позиции за неделю')} onClick={() => leave(() => editor.openMeta())}/>}
      <IntroStart icon="edit" title={t('Пустой холст')} hint={t('Соберу свою с нуля')} onClick={() => leave()}/>
      <IntroStart icon="workshop" title={t('Готовые сетки')} hint={t('Взять чужую и поменять под себя')} href={CATALOG_PATH}/>
      <IntroStart icon="cursor" title={t('Показать кнопки')} hint={t('Что где лежит в редакторе')} onClick={() => leave(() => dispatchEvent(new CustomEvent(TOUR_EVENT)))}/>
    </div> }
  ], [editor]);
  return open ? <Intro label={t('Редактор сеток')} steps={steps} Scene={Scene} onClose={() => { lessonDone('grid'); setOpen(false); }}/> : null;
}
