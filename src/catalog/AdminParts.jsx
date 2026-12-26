import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CATALOG_PATH } from './api.js';
import { Icon } from './Common.jsx';

// What the admin panel's sections share (the redesign of 2026-12-25): a section's head and a switch.
// PanelTools: the panel's own controls (the intake switch, the topic) for phones, where the menu that holds
// them is not shown; a head puts them at its right end.
export const PanelTools = createContext(null);

export function PhoneTools() { const tools = useContext(PanelTools); return tools ? <div className="admin-phone-tools">{tools}</div> : null; }
export function PhoneBack() { return <a className="admin-phone-back" href={CATALOG_PATH} aria-label="В мастерскую" title="В мастерскую"><Icon name="back"/></a>; }

export function AdminHead({ title, hint, children }) {
  return <header className="admin-head"><PhoneBack/><div className="admin-head-name"><h1>{title}</h1>{hint && <p>{hint}</p>}</div>{children && <div className="admin-head-end">{children}</div>}</header>;
}

// A green switch with its name; `hint` goes under the name.
export function Switch({ on, disabled, label, hint, onChange, className = '', title }) {
  return <button type="button" className={`admin-switch ${className}`.trim()} role="switch" aria-checked={on} disabled={disabled} title={title} onClick={onChange}><i aria-hidden="true"/><span>{label}{hint && <small>{hint}</small>}</span></button>;
}

// What an action did, in a line at the bottom for a few seconds («Одобрено: „Pudge“»), with one button when there is
// something to do about it («Вернуть»). A new line takes the place of the last; the pointer over it holds it.
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
export function Toasts({ children }) {
  const [toast, setToast] = useState(null), [leaving, setLeaving] = useState(false), timer = useRef(0), count = useRef(0);
  const hold = () => clearTimeout(timer.current);
  const leave = useCallback((wait) => { clearTimeout(timer.current); timer.current = setTimeout(() => { setLeaving(true); timer.current = setTimeout(() => setToast(null), 200); }, wait); }, []);
  const say = useCallback((text, { action = null, tone = 'ok' } = {}) => { count.current += 1; setLeaving(false); setToast({ id: count.current, text, action, tone }); leave(action ? 7000 : 3200); }, [leave]);
  useEffect(() => hold, []);
  return <ToastContext.Provider value={say}>{children}
    <div className="admin-toasts" role="status" aria-live="polite">{toast && <div key={toast.id} className={`admin-toast is-${toast.tone}${leaving ? ' is-leaving' : ''}`} onPointerEnter={hold} onPointerLeave={() => leave(1600)}>
      <Icon name={toast.tone === 'bad' ? 'alert' : toast.tone === 'news' ? 'bell' : 'check'} size={18}/><span>{toast.text}</span>
      {toast.action && <button type="button" onClick={() => { leave(0); toast.action.run(); }}>{toast.action.label}</button>}</div>}</div></ToastContext.Provider>;
}

// A section opens with what it showed last and asks for the fresh answer behind it: no «Загружаем…» on the way
// back. Lives as long as the page.
const shown = new Map();
export const recall = (key) => shown.get(key) ?? null;
export function keep(key, value) { shown.delete(key); shown.set(key, value); if (shown.size > 60) shown.delete(shown.keys().next().value); return value; }

// The shape of a section before its first answer: `rows` lines in a panel, `tiles` above them.
export function PageSkeleton({ title = '', tiles = 0, rows = 6 }) {
  return <section className="admin-page" aria-busy="true">{title && <AdminHead title={title}/>}<RowsSkeleton tiles={tiles} rows={rows}/></section>;
}
export function RowsSkeleton({ tiles = 0, rows = 6 }) {
  return <div className="admin-skeleton" role="status" aria-label="Загружаем">{tiles > 0 && <div className="admin-skeleton-tiles">{Array.from({ length: tiles }, (_, i) => <i key={i} className="skeleton"/>)}</div>}
    <div className="admin-skeleton-rows">{Array.from({ length: rows }, (_, i) => <i key={i} className="skeleton"/>)}</div></div>;
}

export function useMedia(query) {
  const [value, setValue] = useState(() => matchMedia(query).matches);
  useEffect(() => { const list = matchMedia(query), change = () => setValue(list.matches); list.addEventListener('change', change); return () => list.removeEventListener('change', change); }, [query]);
  return value;
}
