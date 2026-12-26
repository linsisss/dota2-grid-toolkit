import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

// The constructor on a phone (and in any window under 1100 px, 2026-12-26): Dota's screen on top, one panel under it, the
// library at the bottom (phone.css draws it). What the pages need to know of it, and how fingers work on the boards.
const QUERY = '(max-width: 1099px)';
export const isCompact = () => typeof matchMedia === 'function' && matchMedia(QUERY).matches;
export function useCompact() {
  const [on, setOn] = useState(isCompact);
  useEffect(() => { const list = matchMedia(QUERY), change = () => setOn(list.matches); list.addEventListener('change', change); return () => list.removeEventListener('change', change); }, []);
  return on;
}

// A press of the mouse acts at once; a finger's only when it is let go where it was: it may be scrolling.
export function onTap(event, act) {
  if (event.pointerType !== 'touch') { act(); return; }
  const { clientX: x, clientY: y, pointerId: id } = event;
  const end = (ev) => {
    if (ev.pointerId !== id) return;
    removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x, ev.clientY - y) < 10) act();
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

// Two fingers on a board: closer and further, around the point between them. `PINCH` tells the drags to let go.
export const PINCH = 'kz-pinch';
export function pinchZoom(node, { scale, fit, canvas, onZoom, max = 3 }) {
  let from = null;
  const spread = ([a, b]) => ({ d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
  const start = (event) => {
    if (event.touches.length !== 2) { from = null; return; }
    const at = spread(event.touches), box = canvas().getBoundingClientRect(), s = scale();
    from = { d: at.d, s, x: (at.x - box.left) / s, y: (at.y - box.top) / s };
    dispatchEvent(new CustomEvent(PINCH));
  };
  const move = (event) => {
    if (!from || event.touches.length !== 2) return;
    event.preventDefault();
    const at = spread(event.touches), next = Math.min(max, from.s * at.d / from.d);
    // Drawn at once, so the point that was between the fingers can be brought back there.
    flushSync(() => onZoom(next <= fit() * 1.04 ? 0 : next));
    const box = canvas().getBoundingClientRect(), s = scale();
    node.scrollLeft += box.left + from.x * s - at.x; node.scrollTop += box.top + from.y * s - at.y;
  };
  const end = (event) => { if (event.touches.length < 2) from = null; };
  node.addEventListener('touchstart', start, { passive: true }); node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchend', end); node.addEventListener('touchcancel', end);
  return () => { node.removeEventListener('touchstart', start); node.removeEventListener('touchmove', move); node.removeEventListener('touchend', end); node.removeEventListener('touchcancel', end); };
}
