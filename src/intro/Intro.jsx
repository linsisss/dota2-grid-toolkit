import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../Icon.jsx';
import { t } from '../../scripts/i18n.mjs';
import { still } from './scene.jsx';
import './intro.css';

// The lesson at the first visit to an editor (asked for on 2026-12-26): a full window that is scrolled. At the left
// go the steps, one per screen; at the right the scene stays and acts out the step in view. The wheel, the arrows,
// Space, «Дальше» and the marks at the top all move it; Escape and «Пропустить» leave. The last screen holds the
// ways to start. `Scene` gets the step in view; `steps`: { title, text, keys, body }.
// Once per browser: lessons.js.
export default function Intro({ label, steps, Scene, onClose }) {
  const [step, setStep] = useState(0), [leaving, setLeaving] = useState(false);
  const root = useRef(null), scroller = useRef(null), sections = useRef([]), at = useRef(0), closing = useRef(false), before = useRef(null);
  const leave = useCallback((then) => {
    if (closing.current) return;
    closing.current = true; setLeaving(true);
    setTimeout(() => { onClose(); then?.(); }, still() ? 0 : 260);
  }, [onClose]);
  const go = useCallback((next) => {
    const node = sections.current[Math.max(0, Math.min(steps.length - 1, next))];
    node?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'end' });
  }, [steps.length]);
  // The step in view: the one whose middle is nearest to the middle of the part that scrolls.
  useEffect(() => {
    const node = scroller.current;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = node.getBoundingClientRect().bottom;
      let best = 0, far = Infinity;
      sections.current.forEach((section, i) => { const gap = Math.abs(section.getBoundingClientRect().bottom - line); if (gap < far) { far = gap; best = i; } });
      if (best !== at.current) { at.current = best; setStep(best); }
    };
    const scroll = () => { if (!frame) frame = requestAnimationFrame(read); };
    node.addEventListener('scroll', scroll, { passive: true });
    return () => { node.removeEventListener('scroll', scroll); cancelAnimationFrame(frame); };
  }, []);
  // The page under it takes no keys, no Tab and does not scroll; the focus goes back where it was.
  useEffect(() => {
    before.current = document.activeElement;
    const page = [...document.body.children].filter((node) => !node.contains(root.current) && node.nodeName !== 'SCRIPT' && !node.inert);
    page.forEach((node) => { node.inert = true; });
    root.current.focus({ preventScroll: true });
    const keys = (event) => {
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape') { event.preventDefault(); leave(); return; }
      const onButton = event.target.closest?.('button, a');
      if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(event.key) || (event.key === ' ' && !onButton)) { event.preventDefault(); go(at.current + 1); }
      else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(event.key)) { event.preventDefault(); go(at.current - 1); }
    };
    addEventListener('keydown', keys, true);
    return () => { removeEventListener('keydown', keys, true); page.forEach((node) => { node.inert = false; }); before.current?.focus?.({ preventScroll: true }); };
  }, [go, leave]);
  const last = step === steps.length - 1;
  return createPortal(<div ref={root} className={`intro${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
    <header className="intro-top">
      <b>{label}</b>
      <nav aria-label={t('Шаги обучения')}>{steps.map((item, i) => <button key={i} type="button" className={i <= step ? 'is-past' : undefined} aria-current={i === step ? 'step' : undefined} aria-label={item.title} title={item.title} onClick={() => go(i)}><i/></button>)}</nav>
      <button type="button" className="intro-skip" onClick={() => leave()}>{last ? t('Закрыть') : t('Пропустить')}</button>
    </header>
    <div className="intro-scroll" ref={scroller}>
      <div className="intro-scene"><Scene step={step}/></div>
      <div className="intro-steps">{steps.map((item, i) => <section key={i} ref={(node) => { sections.current[i] = node; }} className={i === step ? 'is-on' : undefined} aria-hidden={i === step ? undefined : true} inert={i !== step}>
        <div><h2>{item.title}</h2><p>{item.text}</p>
          {item.keys && <span className="intro-keys">{item.keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>}
          {item.body?.(leave)}</div></section>)}</div>
    </div>
    {!last && <button type="button" className="intro-next" onClick={() => go(step + 1)}>{t('Дальше')}<Icon name="chevron" size={20}/></button>}
  </div>, document.body);
}

// A way to start on the last screen.
export function IntroStart({ icon, title, hint, primary = false, ...props }) {
  const Tag = props.href ? 'a' : 'button';
  return <Tag {...(props.href ? {} : { type: 'button' })} className={`intro-start${primary ? ' is-primary' : ''}`} {...props}><Icon name={icon} size={22}/><span><b>{title}</b><small>{hint}</small></span><Icon name="chevronRight" size={18}/></Tag>;
}
