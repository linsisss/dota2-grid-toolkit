import { useEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';

// A creator's published works in parts (GET /profiles/:key/works): the server orders all of them, the next part comes as
// the list is scrolled to its end (`end` goes on the button under it). `first`: the part that came with the profile,
// all kinds with the new ones first. What was there stays until the new order arrives (`busy`).
const FIRST = 'all|new';
export function useCreatorWorks(key, { kind = 'all', sort = 'new', first = null, active = true } = {}) {
  const [list, setList] = useState(null), [error, setError] = useState(''), [retry, setRetry] = useState(0), [end, setEnd] = useState(null);
  const asked = `${key}|${kind}|${sort}`, loading = useRef(null);
  const load = (offset) => {
    const controller = new AbortController(); loading.current?.abort(); loading.current = controller; setError('');
    catalogAPI(`/profiles/${encodeURIComponent(key)}/works?${new URLSearchParams({ kind, sort, offset: String(offset) })}`, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      loading.current = null;
      setList((now) => {
        if (!offset) return { asked, ...data, next: data.items.length };
        // Something published meanwhile moves the parts: what is already here does not come twice.
        const seen = new Set(now.items.map((one) => `${one.kind}${one.item.id}`));
        return { asked, total: data.items.length ? data.total : now.next, next: offset + data.items.length, items: [...now.items, ...data.items.filter((one) => !seen.has(`${one.kind}${one.item.id}`))] };
      });
    }, (problem) => { if (!controller.signal.aborted) { loading.current = null; setError(problem.message); } });
  };
  useEffect(() => {
    if (!active || !key) return undefined;
    if (first && `${kind}|${sort}` === FIRST) { loading.current?.abort(); loading.current = null; setError(''); setList({ asked, ...first, next: first.items.length }); } else load(0);
    return () => { loading.current?.abort(); loading.current = null; };
  }, [asked, first, active, retry]);
  const now = list?.asked === asked, more = now && list.next < list.total;
  const next = () => { if (more && !loading.current) load(list.next); };
  useEffect(() => {
    if (!end || !more || error || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) next(); }, { rootMargin: '0px 0px 900px' });
    observer.observe(end);
    return () => observer.disconnect();
  }, [end, more, list?.next, error]);
  const update = (name, id, value) => setList((current) => current && { ...current, items: current.items.map((one) => (one.kind === name && one.item.id === id ? { ...one, item: { ...one.item, ...value } } : one)) });
  // Another kind: at once what is already here of it. A profile just opened: its own first part, without a moment of nothing.
  const here = now ? list.items : (list?.items || first?.items || []).filter((one) => kind === 'all' || one.kind === kind);
  return { items: now || here.length ? here : null, busy: !now && !error, more, next: () => (now ? next() : setRetry((x) => x + 1)), end: setEnd, error, update };
}
