import { useEffect, useRef } from 'react';

// Placing a picture in a box by hand (2026-12-26): the background behind a profile's head (ProfileCover.jsx) and the avatar
// (AvatarCrop.jsx). A frame is { x, y, zoom }: x and y in % as CSS object-position over object-fit: cover, zoom from 1 —
// so it never leaves a gap and fits a box of any shape, on a phone too.
export const frameStyle = ({ x, y, zoom }) => ({ objectPosition: `${x}% ${y}%`, transformOrigin: `${x}% ${y}%`, transform: zoom > 1 ? `scale(${zoom})` : undefined });
const clamp = (value, from = 0, to = 100) => Math.min(to, Math.max(from, value));
// How the picture (`natural`: its size) lies in a box: the scale, and how much of it is over the box's edges.
export function frameGeometry(box, natural, zoom) {
  const scale = Math.max(box.width / natural.width, box.height / natural.height) * zoom;
  return { scale, overX: natural.width * scale - box.width, overY: natural.height * scale - box.height };
}

// Dragging with the mouse or a finger, two fingers or the wheel to zoom, the arrows and + − on the keyboard.
// → props for the box; `zoomTo` for a slider. `active`: false leaves the wheel to the page.
export function useFraming({ box, natural, value, onChange, max, active = true }) {
  const live = useRef(null); live.current = { value, natural, onChange };
  const points = useRef(new Map());
  const set = (next) => { live.current.value = next; live.current.onChange(next); };
  const move = (dx, dy) => {
    const { value: now, natural: size } = live.current; if (!size) return;
    const { overX, overY } = frameGeometry(box.current.getBoundingClientRect(), size, now.zoom);
    set({ ...now, x: overX > 1 ? clamp(now.x - dx / overX * 100) : now.x, y: overY > 1 ? clamp(now.y - dy / overY * 100) : now.y });
  };
  // `at`: the point of the box that stays under the finger or the pointer, from 0 to 1.
  const zoomTo = (zoom, at = { x: .5, y: .5 }) => {
    const { value: now, natural: size } = live.current; if (!size) return;
    const area = box.current.getBoundingClientRect(), next = clamp(zoom, 1, max), a = frameGeometry(area, size, now.zoom), b = frameGeometry(area, size, next);
    const keep = (from, to, length, place, point) => to > 1 ? clamp(((from * place / 100 + length * point) / (from + length) * (to + length) - length * point) / to * 100) : place;
    set({ x: keep(a.overX, b.overX, area.width, now.x, at.x), y: keep(a.overY, b.overY, area.height, now.y, at.y), zoom: next });
  };
  const pointOf = (x, y) => { const area = box.current.getBoundingClientRect(); return { x: (x - area.left) / area.width, y: (y - area.top) / area.height }; };
  // React listens to the wheel passively: the page would scroll as well.
  useEffect(() => {
    const node = box.current; if (!active || !node) return;
    const wheel = (event) => { event.preventDefault(); zoomTo(live.current.value.zoom * Math.exp(-event.deltaY / 600), pointOf(event.clientX, event.clientY)); };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [active]);
  const up = (event) => { points.current.delete(event.pointerId); };
  return { zoomTo, props: {
    onPointerDown(event) { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); points.current.set(event.pointerId, [event.clientX, event.clientY]); },
    onPointerMove(event) {
      const all = points.current, was = all.get(event.pointerId); if (!was) return;
      const other = [...all].find(([id]) => id !== event.pointerId)?.[1], now = [event.clientX, event.clientY];
      all.set(event.pointerId, now);
      const share = other ? .5 : 1; move((now[0] - was[0]) * share, (now[1] - was[1]) * share);
      if (other) {
        const far = (point) => Math.hypot(point[0] - other[0], point[1] - other[1]);
        if (far(was) > 10) zoomTo(live.current.value.zoom * far(now) / far(was), pointOf((now[0] + other[0]) / 2, (now[1] + other[1]) / 2));
      }
    },
    onPointerUp: up, onPointerCancel: up,
    onKeyDown(event) {
      const step = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[event.key];
      if (step) move(...step); else if (event.key === '+' || event.key === '=') zoomTo(live.current.value.zoom * 1.08); else if (event.key === '-') zoomTo(live.current.value.zoom / 1.08); else return;
      event.preventDefault();
    }
  } };
}
