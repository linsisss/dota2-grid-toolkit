import { useEffect, useState } from 'react';

// A random workshop grid with at least 3 likes (never 18+), drawn again on every visit and
// rendered by the server as opened in the editor. The last one shown is skipped while there are
// others, so a reload always changes it.
const LAST_KEY = 'gridstudio.landing-grid';
export function useLandingGrid(sizes = '(max-width: 960px) 100vw, 60vw') {
  const [state, setState] = useState({ item: null, done: false }), [turn, setTurn] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true, last = '';
    const none = () => { if (active) { setBusy(false); setState((shown) => (shown.item ? shown : { item: null, done: true })); } };
    try { last = localStorage.getItem(LAST_KEY) || ''; } catch { /* No memory: any grid will do. */ }
    fetch(`/api/catalog/landing${/^[0-9a-f-]{36}$/.test(last) ? `?except=${last}` : ''}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const next = data?.item;
        if (!active) return;
        if (!next) return none();
        // Preload the same candidate the <img> will pick, then show it.
        const image = new Image();
        image.onerror = none;
        image.onload = () => {
          if (!active) return;
          setState({ item: next, done: true }); setBusy(false);
          try { localStorage.setItem(LAST_KEY, next.id); } catch { /* The next visit may repeat it. */ }
        };
        image.sizes = sizes; image.srcset = next.srcset || ''; image.src = next.image;
      })
      .catch(none);
    return () => { active = false; };
  }, [turn]);
  // `next()`: another grid; the one on the page stays until the new picture has loaded.
  return { ...state, busy, next: () => { setBusy(true); setTurn((value) => value + 1); } };
}
