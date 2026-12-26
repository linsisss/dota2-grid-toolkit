import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import D from '../../scripts/data.mjs';
import { portraitSource } from '../../scripts/portraits.mjs';
import './scene.css';

// A small acted canvas for the first-visit lessons (Intro.jsx) and the tricks of «Работа с холстом»
// (src/EditorHelp.jsx): groups of heroes, a drawing of dots, a pointer that does the thing being told. A scene is
// a plain function of (step, beat): what stands where; CSS moves things to their places, so any step can follow
// any other.
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Counts the beats of a scene: `times` are the milliseconds before each next beat. It starts again with every
// `key`; `loop`: after so many milliseconds on the last beat it plays again. Without motion it is the last beat.
export function useBeats(times, key, loop = 0) {
  const [state, setState] = useState({ key, beat: 0 });
  useEffect(() => {
    if (still()) return setState({ key, beat: times.length });
    let beat = 0, timer = 0;
    const wait = () => {
      const last = beat === times.length;
      if (last && !loop) return;
      timer = setTimeout(() => { beat = last ? 0 : beat + 1; setState({ key, beat }); wait(); }, last ? loop : times[beat]);
    };
    setState({ key, beat: 0 }); wait();
    return () => clearTimeout(timer);
  }, [key]);
  return state.key === key ? state.beat : 0;
}

// The scene in its own pixels (`size`), scaled to the box it is given.
export function Stage({ size, className = '', children }) {
  const box = useRef(null), [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const read = () => setScale(box.current ? box.current.clientWidth / size[0] : 0);
    read();
    const observer = new ResizeObserver(read); observer.observe(box.current);
    return () => observer.disconnect();
  }, [size[0]]);
  return <div ref={box} className={`sc-stage ${className}`} style={{ aspectRatio: `${size[0]} / ${size[1]}` }} aria-hidden="true">
    <div className="sc-in" style={{ width: size[0], height: size[1], transform: `scale(${scale})`, visibility: scale ? undefined : 'hidden' }}>{children}</div></div>;
}

const FACES = new Map(D.heroes.map((hero) => [hero.id, portraitSource(hero)]));
const CARD = 1.32, GAP = 5;
export const groupSize = (count, w) => ({ w: count * w + (count - 1) * GAP, h: w * CARD });
// A group: its name over a row of portraits. `shown` — how many are in; `framed` — picked, with its frame and
// handles; `plus` — the «+» after the last one; `lift` — the portrait being carried, `order` — places by hero.
export function Group({ x, y, w = 78, title = '', heroes, shown = heroes.length, framed = false, plus = false, hidden = false, lift = null, order = null, turn = 0 }) {
  const size = groupSize(heroes.length, w);
  return <div className={`sc-group${framed ? ' is-framed' : ''}${hidden ? ' is-hidden' : ''}`} style={{ transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`, width: size.w, height: size.h + 26 }}>
    <b>{title}</b>
    {heroes.map((id, i) => <img key={id} src={FACES.get(id)} alt="" draggable={false} className={`${i < shown ? 'is-in' : ''}${lift === id ? ' is-lifted' : ''}`}
      style={{ width: w, height: w * CARD, transform: `translate(${(order ? order.indexOf(id) : i) * (w + GAP)}px, 26px) scale(${i < shown ? 1 : 0.6})` }}/>)}
    {plus && <i className="sc-plus" style={{ width: w, height: w * CARD, transform: `translate(${Math.min(shown, heroes.length - 1) * (w + GAP)}px, 26px)`, opacity: shown < heroes.length ? 1 : 0 }}>+</i>}
    <span className="sc-frame"><i/><i/><i/><i/></span>
  </div>;
}

// The pointer. `ms` — how long it goes; `down` — the button is held.
export function Pointer({ x, y, down = false, ms = 700, hidden = false, hand = false }) {
  return <svg className={`sc-pointer${down ? ' is-down' : ''}${hidden ? ' is-hidden' : ''}`} viewBox="0 0 24 24" style={{ transform: `translate(${x}px, ${y}px)`, transitionDuration: `${ms}ms` }}>
    {hand ? <path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V10V4.5a1.5 1.5 0 0 1 3 0V10V5.5a1.5 1.5 0 0 1 3 0V11V8a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.500 7-3 0-4.700-1.300-6.200-4L4.300 13.200a1.500 1.500 0 0 1 2.600-1.500z"/>
      : <path d="M4 2.500 19.500 14l-6.700.9L9 20.800z"/>}</svg>;
}

// A picture as dots: the way pictures lie in a grid. Dithered once per picture; drawn on a canvas.
const pictures = new Map();
async function dotsOf(src, columns, crop) {
  const image = new Image(); image.src = src; await image.decode();
  const [cx, cy, cw, ch] = crop || [0, 0, 1, 1], sw = image.naturalWidth * cw, sh = image.naturalHeight * ch, rows = Math.round(columns * sh / sw);
  const small = Object.assign(document.createElement('canvas'), { width: columns, height: rows }), pen = small.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, image.naturalWidth * cx, image.naturalHeight * cy, sw, sh, 0, 0, columns, rows);
  const { data } = pen.getImageData(0, 0, columns, rows), light = new Float32Array(columns * rows);
  for (let i = 0; i < light.length; i++) light[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
  const sorted = [...light].sort((a, b) => a - b), low = sorted[Math.floor(sorted.length * 0.12)], high = sorted[Math.floor(sorted.length * 0.97)];
  const points = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const level = Math.max(-0.4, Math.min(1.4, (light[y * columns + x] - low) / (high - low))), on = level > 0.5, error = level - (on ? 1 : 0), put = (dx, dy, k) => { if (x + dx >= 0 && x + dx < columns && y + dy < rows) light[(y + dy) * columns + x + dx] += error * k * (high - low); };
    if (on) points.push([x, y]);
    put(1, 0, 7 / 16); put(-1, 1, 3 / 16); put(0, 1, 5 / 16); put(1, 1, 1 / 16);
  }
  return { points, columns, rows };
}
export function DotPicture({ src, columns = 92, crop = null, className = '', style }) {
  const canvas = useRef(null);
  useEffect(() => {
    let live = true;
    const key = `${src}|${columns}|${crop}`;
    if (!pictures.has(key)) pictures.set(key, dotsOf(src, columns, crop));
    pictures.get(key).then(({ points, rows }) => {
      if (!live || !canvas.current) return;
      const cell = 9, pen = canvas.current.getContext('2d');
      canvas.current.width = columns * cell; canvas.current.height = rows * cell;
      pen.fillStyle = '#dcebe5'; pen.beginPath();
      for (const [x, y] of points) { pen.moveTo(x * cell + 7.8, y * cell + 4.5); pen.arc(x * cell + 4.5, y * cell + 4.5, 3.3, 0, 7); }
      pen.fill();
    }, () => {});
    return () => { live = false; };
  }, [src, columns, String(crop)]);
  return <canvas ref={canvas} className={className} style={style}/>;
}
export const faceOf = (id) => FACES.get(id);

// Symbols along a line, put in one after another. `points` — [x, y][].
export function Symbols({ points, glyphs, on, from = 0, each = 26, className = '' }) {
  return <div className={`sc-symbols ${on ? 'is-on' : ''} ${className}`}>{points.map(([x, y], i) => <i key={i} style={{ left: x, top: y, transitionDelay: on ? `${from + i * each}ms` : '0ms' }}>{glyphs[i % glyphs.length]}</i>)}</div>;
}
