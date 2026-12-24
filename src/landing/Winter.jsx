import { useEffect, useRef, useState } from 'react';
import emptyEditor from '../../assets/landing/editor-template.webp';
import { t } from '../../scripts/i18n.mjs';
import { useLights } from '../season/SeasonSwitch.jsx';
import { GridCaption, useLandingGrid } from './StageArtwork.jsx';

// The New Year home page's scene. The pictures (assets/season/yard-*.webp, our own 3D render, 2 : 1) are three
// lightings of one frame — the garland's two halves (a, b) and everything put out (off) — so the lights
// on the snow really change when they blend. The monitor's screen is cut out of them; the workshop's
// random grid lies behind the hole in the screen's own perspective (winter.css), under the render's snow.
const WIDTHS = [1100, 1600, 2400];
const FILES = import.meta.glob('../../assets/season/yard-*.webp', { eager: true, query: '?url', import: 'default' });
const file = (light, width) => FILES[`../../assets/season/yard-${light}-${width}.webp`];
const SCENE_SIZES = '(min-width: 1920px) 100vw, (min-width: 1440px) 1920px, (min-width: 1181px) 134vw, (min-width: 1067px) 1600px, (min-width: 600px) 150vw, 900px';
const SCREEN_SIZES = '(min-width: 1920px) 32vw, (min-width: 1181px) 612px, (min-width: 600px) 48vw, 288px';
const picture = (light) => ({ src: file(light, 1600), srcSet: WIDTHS.map((width) => `${file(light, width)} ${width}w`).join(', '), sizes: SCENE_SIZES, width: 1600, height: 800, alt: '', draggable: false });

export function WinterScene({ fallback }) {
  const { item, done } = useLandingGrid(SCREEN_SIZES), on = useLights();
  // The dark picture is fetched after the page's own, or at once if the lights are out.
  const [dark, setDark] = useState(!on);
  useEffect(() => { if (!on) { setDark(true); return undefined; } const timer = setTimeout(() => setDark(true), 3000); return () => clearTimeout(timer); }, [on]);
  return <div className="winter-scene">
    <div className="winter-picture">
      <div className="winter-space"><div className="winter-screen">
        <img src={emptyEditor} alt="" aria-hidden="true" width="1440" height="760" draggable="false" />
        {done && !item && <img className="stage-grid" src={fallback} alt={t('Сетка Dota 2 в GridStudio: портреты героев, рисунок из символов и панель редактирования')} width="1280" height="675" draggable="false" />}
        {item && <img className="stage-grid" src={item.image} srcSet={item.srcset} sizes={SCREEN_SIZES} alt={t('«{title}» из мастерской, открытая в редакторе', { title: item.title })} width="1440" height="760" draggable="false" />}
      </div></div>
      <img className="winter-light" {...picture('a')} fetchPriority="high" />
      <img className="winter-light is-second" {...picture('b')} />
      {dark && <img className="winter-light is-dark" {...picture('off')} />}
    </div>
    {on && <Snow />}
    {item && <GridCaption item={item} />}
  </div>;
}

const COLORS = ['#ffc25e', '#ff7f70', '#8fd4ff', '#93dfa0', '#c4a9ff'];
// The string of lights over the whole page: four swags of seven bulbs.
export function WinterGarland() {
  return <div className="winter-garland" aria-hidden="true">
    <svg viewBox="0 0 1000 76" preserveAspectRatio="none" fill="none"><path d="M0 2Q125 74 250 2Q375 74 500 2Q625 74 750 2Q875 74 1000 2" vectorEffect="non-scaling-stroke" /></svg>
    {Array.from({ length: 28 }, (_, i) => { const at = ((i % 7) + 0.5) / 7;
      return <i key={i} style={{ left: `${(Math.floor(i / 7) + at) * 25}%`, top: Math.round(6 + 144 * at * (1 - at)), '--bulb': COLORS[i % 5] }} />; })}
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
