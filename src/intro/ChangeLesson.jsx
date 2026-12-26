import { useMemo } from 'react';
import Intro, { IntroStart } from './Intro.jsx';
import { DotPicture, faceOf, Group, Pointer, Stage, useBeats } from './scene.jsx';
import { Icon } from '../Icon.jsx';
import { t } from '../../scripts/i18n.mjs';
import ground from '../../assets/backgrounds/dota-grid-1x.webp';
import './change-lesson.css';

// The lesson of a grid's page (asked for on 2026-12-26: people wrote to the chat to have the heroes changed for them):
// someone else's grid is opened in the editor, a hero goes, others come, and it goes into Dota. Shown at the first
// visit to a grid's page and from its button «Как поменять героев» (src/catalog/ChangeHeroes.jsx).
const fingers = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const SIZE = [1193, 640], W = 78, STEP = W + 5, TALL = W * 1.32, ART = 22, ROW = { x: 44, y: 112 };
const STILL = [{ title: 'МИД', heroes: [74, 106, 35, 126], x: 420, y: 86 }, { title: 'ОФФЛЕЙН', heroes: [129, 137, 14, 18], x: 44, y: 280 }, { title: 'ПОДДЕРЖКА', heroes: [119, 86, 25, 26], x: 420, y: 280 }];
// The first group before and after: the second and the third are taken out, two others come in at the end.
const OUT = [44, 41], NEW = [8, 95], KEPT = [1, 93];
const TIMES = [[900, 900], [700, 700, 350, 700], [600, 700, 350, 500, 350, 700, 350, 450], [700, 250, 700, 900], []];

function Scene({ step }) {
  const beat = useBeats(TIMES[step] || [], step), editor = step === 2 || (step === 1 && beat >= 3) || (step === 3 && beat < 2), sent = step === 3 && beat >= 2;
  // How far the change of the heroes has come: the lesson opens with it done once, as a promise.
  const done = step > 2, gone = done ? 2 : step === 0 ? Math.min(2, beat * 2) : step === 2 ? (beat >= 5 ? 2 : beat >= 3 ? 1 : 0) : 0;
  const came = done || (step === 0 && beat >= 2) || (step === 2 && beat >= 8) ? 2 : 0;
  const kept = [1, 44, 41, 93].filter((id) => !OUT.slice(0, gone).includes(id)), line = [...kept, ...NEW.slice(0, came)];
  const place = (id) => (line.includes(id) ? line.indexOf(id) : NEW.includes(id) ? KEPT.length + NEW.indexOf(id) : [1, 44, 41, 93].indexOf(id));
  const picked = step === 2 && beat >= 2, cross = (i) => ({ x: ROW.x + i * STEP + W - 13, y: ROW.y + 14 });
  const pointer = step === 1 ? { x: beat < 1 ? 900 : 470, y: beat < 1 ? 300 : 588, down: beat === 2, hidden: beat > 3 }
    : step === 2 ? beat < 1 ? { x: 560, y: 470 } : beat < 2 ? { x: ROW.x + 34, y: ROW.y + 70, down: true } : beat < 6 ? { ...cross(1), down: beat === 3 || beat === 5, ms: 450 } : { x: ROW.x + 2 * STEP + W / 2, y: ROW.y + TALL / 2, down: beat === 7 }
    : step === 3 && beat < 2 ? { x: beat < 1 ? 800 : 1090, y: beat < 1 ? 330 : 34, down: beat === 1 } : { x: 1250, y: 680, hidden: true };
  return <Stage size={SIZE} className={`cl${editor ? ' is-editor' : ''}${sent ? ' is-sent' : ''}${step === 1 && !editor ? ' is-page' : ''}`}>
    <div className="cl-sheet"><img className="cl-ground" src={ground} alt=""/><i className="cl-lines"/>
      <div className={`cl-row sc-group${picked ? ' is-framed' : ''}`} style={{ transform: `translate(${ROW.x}px, ${ROW.y - 26}px)`, width: 4 * STEP - 5, height: TALL + 26 }}><b>{t('КЕРРИ')}</b>
        {[1, 44, 41, 93, ...NEW].map((id) => <span key={id} className={line.includes(id) ? 'is-in' : ''} style={{ width: W, height: TALL, transform: `translate(${place(id) * STEP}px, 26px)` }}><img src={faceOf(id)} alt="" draggable={false}/><i className={picked ? 'is-on' : ''}><Icon name="close" size={16}/></i></span>)}
        <i className="sc-plus" style={{ width: W, height: TALL, transform: `translate(${Math.min(3, line.length) * STEP}px, 26px)`, opacity: picked && line.length < 4 ? 1 : 0 }}>+</i>
        <span className="sc-frame"><i/><i/><i/><i/></span></div>
      {STILL.map((group) => <Group key={group.title} title={t(group.title)} heroes={group.heroes} x={group.x} y={group.y} w={W}/>)}
      <DotPicture src={faceOf(ART)} className="cl-art"/></div>
    <div className="cl-under"><span><Icon name="edit" size={30}/>{t('Открыть в редакторе')}</span><span className="is-primary"><Icon name="download" size={30}/>{t('Скачать сетку')}</span></div>
    <span className={`cl-save${step === 3 && beat < 2 ? ' is-on' : ''}`}><Icon name="download" size={28}/>{t('Скачать')}</span>
    <div className="cl-send"><span><Icon name="grid" size={34}/>{t('Твоя сетка')}</span><i><b/></i><span className={step === 3 && beat >= 4 ? 'is-on' : ''}><Icon name={step === 3 && beat >= 4 ? 'check' : 'gamepad'} size={34}/>Dota 2</span></div>
    {step > 0 && step < 4 && <Pointer {...pointer}/>}
  </Stage>;
}

// `onEdit`, `onInstall`: the page's own two ways to take the grid.
export default function ChangeLesson({ onClose, onEdit, onInstall }) {
  const steps = useMemo(() => [
    { title: t('Эту сетку можно поменять под себя'), text: t('Герои, подписи и рисунок меняются в редакторе прямо в браузере. Ставить программы не нужно.') },
    { title: t('Открой её в редакторе'), text: t('Кнопка «Открыть в редакторе» стоит под сеткой. У тебя появится своя копия, а у автора ничего не изменится.') },
    { title: t('Поменяй героев'), text: fingers ? t('Коснись группы. Крестик на портрете убирает героя, а «+» в конце открывает список всех героев.') : t('Нажми на группу. Крестик на портрете убирает героя, а «+» в конце открывает список всех героев.') },
    { title: t('Поставь её в Dota'), text: fingers ? t('Dota стоит на компьютере: войди в аккаунт, открой там «Студию» и нажми «Скачать». Сайт покажет, как поставить сетку в игру.') : t('Нажми «Скачать» наверху редактора. Сайт покажет, как поставить сетку в игру: командой или файлом.') },
    { title: t('Что делаем дальше?'), text: t('Открыть это обучение снова можно кнопкой «Как поменять героев» под сеткой.'), body: (leave) => <div className="intro-starts">
      <IntroStart primary icon="edit" title={t('Поменять героев')} hint={t('Откроем сетку в редакторе')} onClick={() => leave(onEdit)}/>
      <IntroStart icon="download" title={t('Скачать как есть')} hint={t('Сразу поставить в Dota')} onClick={() => leave(onInstall)}/>
      <IntroStart icon="eye" title={t('Рассмотреть сетку')} hint={t('Вернуться на её страницу')} onClick={() => leave()}/></div> }
  ], []);
  return <Intro label={t('Как поменять героев')} steps={steps} Scene={Scene} onClose={onClose}/>;
}
