import { useEffect, useRef, useState } from 'react';
import emptyEditor from '../../assets/landing/editor-template.webp';
import { t } from '../../scripts/i18n.mjs';
import { useLights } from '../season/SeasonSwitch.jsx';

// The New Year home page's scene. The pictures (assets/season/yard-*.webp, our own 3D render, 2 : 1) are three
// lightings of one frame — the garland's two halves (a, b) and everything put out (off) — so the lights
// on the snow really change when they blend. The monitor's screen is cut out of them; the workshop's
// random grid lies behind the hole in the screen's own perspective (home.css), under the render's snow.
const WIDTHS = [1100, 1600, 2400];
const FILES = import.meta.glob('../../assets/season/yard-*.webp', { eager: true, query: '?url', import: 'default' });
const file = (light, width) => FILES[`../../assets/season/yard-${light}-${width}.webp`];
const SCENE_SIZES = '(max-width: 760px) 204vw, 100vw';
const SCREEN_SIZES = '(max-width: 760px) 160vw, 84vw';
const picture = (light) => ({ src: file(light, 1600), srcSet: WIDTHS.map((width) => `${file(light, width)} ${width}w`).join(', '), sizes: SCENE_SIZES, width: 1600, height: 800, alt: '', draggable: false });

// The empty editor and over it the workshop's grid (or our own screenshot without one).
export function StageScreen({ item, done, fallback, sizes }) {
  return <>
    <img src={emptyEditor} alt="" aria-hidden="true" width="1440" height="760" draggable="false" />
    {done && !item && <img className="stage-grid is-whole" src={fallback} alt={t('Сетка Dota 2 в GridStudio: портреты героев, рисунок из символов и панель редактирования')} width="1280" height="675" draggable="false" />}
    {item && <img key={item.id} className="stage-grid" src={item.image} srcSet={item.srcset} sizes={sizes} alt={t('«{title}» из мастерской, открытая в редакторе', { title: item.title })} width="1440" height="760" draggable="false" />}
  </>;
}

export function WinterScene({ grid: item, done, fallback }) {
  const on = useLights();
  // The dark picture is fetched after the page's own, or at once if the lights are out.
  const [dark, setDark] = useState(!on);
  useEffect(() => { if (!on) { setDark(true); return undefined; } const timer = setTimeout(() => setDark(true), 3000); return () => clearTimeout(timer); }, [on]);
  return <div className="winter-scene">
    <div className="winter-picture">
      <div className="winter-space"><div className="winter-screen">
        <StageScreen item={item} done={done} fallback={fallback} sizes={SCREEN_SIZES}/>
      </div></div>
      <img className="winter-light" {...picture('a')} fetchPriority="high" />
      <img className="winter-light is-second" {...picture('b')} />
      {dark && <img className="winter-light is-dark" {...picture('off')} />}
    </div>
    {on && <Snow />}
  </div>;
}

// Light snow over the scene only, never over the cards; none with reduced motion or in a hidden tab.
function Snow() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current, still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ink = canvas?.getContext('2d');
    if (!ink) return undefined;
    let frame = 0, width = 0, height = 0, last = 0, seen = true;
    // An even spread at any size (the R2 sequence), each flake with its own size, speed and sway.
    const flakes = Array.from({ length: 110 }, (_, i) => ({ x: (i * 0.7548777) % 1, y: (i * 0.5698403) % 1, r: 0.7 + ((i * 7) % 10) / 6, v: 14 + ((i * 13) % 17), s: i * 1.7 }));
    const size = () => { const ratio = Math.min(2, window.devicePixelRatio || 1); width = canvas.clientWidth; height = canvas.clientHeight; canvas.width = width * ratio; canvas.height = height * ratio; ink.setTransform(ratio, 0, 0, ratio, 0, 0); };
    const draw = (time) => {
      const step = Math.min(0.05, (time - last) / 1000 || 0); last = time;
      ink.clearRect(0, 0, width, height); ink.fillStyle = '#ece8fa';
      for (const flake of flakes) {
        flake.y += (flake.v * step) / height; if (flake.y > 1.02) flake.y -= 1.05;
        ink.globalAlpha = (0.35 + flake.r / 4) * Math.max(0, Math.min(1, (1 - flake.y) * 6));
        ink.beginPath(); ink.arc(flake.x * width + Math.sin(time / 2600 + flake.s) * 14, flake.y * height, flake.r, 0, 7); ink.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    const run = () => { cancelAnimationFrame(frame); frame = 0; if (still.matches) { ink.clearRect(0, 0, width, height); return; } if (seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); } };
    const resized = new ResizeObserver(size), visible = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; run(); });
    size(); resized.observe(canvas); visible.observe(canvas);
    document.addEventListener('visibilitychange', run); still.addEventListener('change', run);
    return () => { cancelAnimationFrame(frame); resized.disconnect(); visible.disconnect(); document.removeEventListener('visibilitychange', run); still.removeEventListener('change', run); };
  }, []);
  return <canvas ref={ref} className="winter-snow" aria-hidden="true" />;
}
