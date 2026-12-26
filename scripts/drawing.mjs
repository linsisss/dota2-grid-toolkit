import C from './core.mjs';

// [id, its icon (scripts/icons.mjs), its name]
export const DRAWING_TOOLS = [
  ['pencil', 'edit', 'Перо'],
  ['smart', 'smartPen', 'Умная кисть'],
  ['gradient', 'gradient', 'Градиент'],
  ['line', 'line', 'Линия'],
  ['hline', 'lineAcross', 'Горизонталь'],
  ['vline', 'lineDown', 'Вертикаль'],
  ['rect', 'rect', 'Прямоугольник'],
  ['ellipse', 'ellipse', 'Эллипс'],
  ['triangle', 'triangle', 'Треугольник'],
  ['diamond', 'diamond', 'Ромб'],
  ['star', 'star', 'Звезда'],
  ['spiral', 'spiral', 'Спираль'],
  ['wave', 'wave', 'Волна'],
  ['frame', 'frame', 'Рамка'],
  ['scatter', 'spray', 'Распыление'],
  ['fill', 'bucket', 'Заливка'],
  ['eraser', 'eraser', 'Ластик'],
  ['lasso', 'lasso', 'Лассо'],
  ['eyedropper', 'eyedropper', 'Пипетка']
];
export const SHAPE_TOOLS = new Set(['line', 'hline', 'vline', 'rect', 'ellipse', 'triangle', 'diamond', 'star', 'spiral', 'wave', 'frame']);
// Tools that work on what is already drawn with a round brush (its size is shared).
export const BRUSH_TOOLS = new Set(['eraser', 'scatter']);
export const GRADIENT_CHARS = '.·:;+*#%@';
const POSITIONABLE_SHAPES = new Set(['line', 'hline', 'vline', 'rect', 'ellipse', 'triangle',
  'diamond', 'star', 'spiral', 'wave', 'frame', 'fill', 'rectfill']);

export function setDrawingShift(stroke, shift) {
  stroke.shift = shift;
  stroke.repositioning = shift && POSITIONABLE_SHAPES.has(stroke.tool);
}
// A draft remains one gesture/undo step. During translation both endpoints
// move together; releasing Shift resumes sizing from the translated origin.
export function advanceDrawingStroke(stroke, point, shift) {
  const previous = stroke.pointer || stroke.path.at(-1);
  setDrawingShift(stroke, shift);
  if (stroke.repositioning) {
    const minX = Math.min(...stroke.path.map(p => p.x));
    const minY = Math.min(...stroke.path.map(p => p.y));
    const dx = Math.max(-minX, point.x - previous.x);
    const dy = Math.max(-minY, point.y - previous.y);
    stroke.path = stroke.path.map(p => ({ x: p.x + dx, y: p.y + dy }));
  } else if (POSITIONABLE_SHAPES.has(stroke.tool)) {
    stroke.path = [stroke.path[0], { ...point }];
  } else stroke.path.push({ ...point });
  stroke.pointer = { ...point };
}
export const BRUSH_DEFAULTS = {
  chars: '★',
  order: 'sequence',
  step: 16,
  dynamics: 'constant',
  endStep: 40,
  length: 350,
  gradientLength: 350,
  mirrorH: false,
  mirrorV: false
};
export function constrainAxis(start, point) {
  return Math.abs(point.x - start.x) >= Math.abs(point.y - start.y)
    ? { x: point.x, y: start.y }
    : { x: start.x, y: point.y };
}
export function smartCharacter(dx, dy) {
  const angle = ((((Math.atan2(dy, dx) * 180) / Math.PI) % 180) + 180) % 180;
  return angle < 22.5 || angle >= 157.5 ? '-' : angle < 67.5 ? '\\' : angle < 112.5 ? '|' : '/';
}
export function brushCharacter(
  settings,
  index,
  seed = 1,
  dx = 1,
  dy = 0,
  smart = false,
  distance = 0
) {
  if (smart) return smartCharacter(dx, dy);
  const chars = Array.from(settings.chars || '·').filter((char) => !/\s/u.test(char));
  const hash = Math.imul(index + 1, 2654435761) ^ Math.imul(seed, 1597334677);
  const n =
    settings.order === 'gradient'
      ? Math.round(
          C.clamp(distance / Math.max(1, Number(settings.gradientLength) || 350), 0, 1) *
            (chars.length - 1)
        )
      : settings.order === 'random'
        ? (hash >>> 0) % Math.max(1, chars.length)
        : settings.order === 'sequence'
          ? index % Math.max(1, chars.length)
          : 0;
  return chars[n] || '·';
}
// «Шаг кисти» goes down to a tenth of a pixel (2026-11-27, the owner: «до 0.1 пксл»; it was 3 px at least). Its slider
// runs on a log scale over 0–1000: tenths below 3 px get half of it, whole pixels above keep theirs.
export const BRUSH_STEP_MIN = 0.1;
export const roundBrushStep = (value) =>
  value < 3 ? Math.max(BRUSH_STEP_MIN, Math.round(value * 10) / 10) : Math.round(value);
export const brushStepFromSlider = (position, max) =>
  roundBrushStep(BRUSH_STEP_MIN * (max / BRUSH_STEP_MIN) ** (C.clamp(Number(position) || 0, 0, 1000) / 1000));
export const brushStepSlider = (step, max) =>
  Math.round((1000 * Math.log(C.clamp(Number(step) || 16, BRUSH_STEP_MIN, max) / BRUSH_STEP_MIN)) / Math.log(max / BRUSH_STEP_MIN));
const stepOf = (value, fallback) => Math.max(BRUSH_STEP_MIN, Number(value) || fallback);
export function brushStep(settings, distance) {
  const first = stepOf(settings.step, 16);
  if (settings.dynamics === 'constant') return first;
  const end =
    settings.dynamics === 'denser'
      ? Math.min(first, stepOf(settings.endStep, 5))
      : Math.max(first, Number(settings.endStep) || 40);
  const progress = C.clamp(distance / Math.max(1, Number(settings.length) || 350), 0, 1);
  return first + (end - first) * progress;
}
// Sample by travelled distance, not pointer event rate. Replaying a stroke keeps
// random symbols stable and permits live Shift constraints without stray marks.
export function strokePoints(path, settings = BRUSH_DEFAULTS, seed = 1, smart = false) {
  if (!path.length) return [];
  const result = [];
  let travelled = 0,
    next = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy);
    if (!length) continue;
    while (next <= travelled + length && result.length < C.MAX_ENTITIES) {
      const t = Math.max(0, (next - travelled) / length);
      result.push({
        x: a.x + dx * t,
        y: a.y + dy * t,
        ch: brushCharacter(settings, result.length, seed, dx, dy, smart, next)
      });
      next += brushStep(settings, next);
    }
    travelled += length;
  }
  if (!result.length)
    result.push({ ...path[0], ch: brushCharacter(settings, 0, seed, 1, 0, smart) });
  return result;
}
export function drawingPoints(
  tool,
  path,
  settings,
  seed = 1,
  shift = false,
  frame = null,
  size = C.canvasSize()
) {
  if (!path.length || ['eyedropper', 'lasso', 'eraser', 'scatter'].includes(tool)) return [];
  const first = path[0],
    last = path.at(-1);
  const end = shift ? constrainAxis(first, last) : last;
  let points;
  if (tool === 'pencil' || tool === 'smart' || tool === 'gradient')
    points = strokePoints(shift ? [first, end] : path, settings, seed, tool === 'smart');
  else if (['line', 'hline', 'vline'].includes(tool))
    points = strokePoints(
      [
        first,
        tool === 'hline'
          ? { x: last.x, y: first.y }
          : tool === 'vline'
            ? { x: first.x, y: last.y }
            : end
      ],
      settings,
      seed
    );
  else if (['fill', 'rectfill'].includes(tool)) {
    points = [];
    const minX = Math.min(first.x, last.x),
      maxX = Math.max(first.x, last.x),
      minY = Math.min(first.y, last.y),
      maxY = Math.max(first.y, last.y);
    for (
      let y = minY;
      y <= maxY && points.length < C.MAX_ENTITIES;
      y += stepOf(settings.step, 16)
    )
      for (
        let x = minX;
        x <= maxX && points.length < C.MAX_ENTITIES;
        x += brushStep(settings, x - minX)
      )
        points.push({
          x,
          y,
          ch: brushCharacter(settings, points.length, seed, 1, 0, false, x - minX)
        });
  } else {
    points = C.shapePoints(
      tool === 'frame' ? 'rect' : tool,
      first,
      last,
      stepOf(settings.step, 16)
    );
    // Shape points have consistent contour order; dynamics controls their spacing too.
    if (!['fill', 'frame'].includes(tool) && settings.dynamics !== 'constant')
      points = strokePoints(points, settings, seed);
    let distance = 0;
    points = points.map((point, index) => {
      if (index)
        distance += Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y);
      return {
        ...point,
        ch: brushCharacter(settings, index, seed, 1, 0, false, distance)
      };
    });
    if (tool === 'frame' && frame) {
      const minX = Math.min(first.x, last.x),
        maxX = Math.max(first.x, last.x),
        minY = Math.min(first.y, last.y),
        maxY = Math.max(first.y, last.y);
      points = points.map((p) => ({
        ...p,
        ch:
          Math.abs(p.y - minY) < 1
            ? Math.abs(p.x - minX) < 1
              ? frame.tl
              : Math.abs(p.x - maxX) < 1
                ? frame.tr
                : frame.h
            : Math.abs(p.y - maxY) < 1
              ? Math.abs(p.x - minX) < 1
                ? frame.bl
                : Math.abs(p.x - maxX) < 1
                  ? frame.br
                  : frame.h
              : frame.v
      }));
    }
  }
  const seen = new Set();
  return points
    .flatMap((point) => {
      const positions = [point];
      if (settings.mirrorH) positions.push({ ...point, x: size.w - point.x });
      if (settings.mirrorV) positions.push({ ...point, y: size.h - point.y });
      if (settings.mirrorH && settings.mirrorV)
        positions.push({ ...point, x: size.w - point.x, y: size.h - point.y });
      return positions.filter((p) => {
        const key = `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    })
    .slice(0, C.MAX_ENTITIES);
}
export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
export function lassoContains(item, polygon, measure = null) {
  return (
    polygon.length >= 3 &&
    C.textGlyphs(item, true).some((glyph) => {
      const ink = measure && glyph.type !== 'heroes' ? measure(glyph.text) :
        { x: 0, y: 0, w: glyph.w, h: C.visualHeight(glyph) };
      return pointInPolygon({ x: glyph.x + ink.x + ink.w / 2, y: glyph.y + ink.y + ink.h / 2 }, polygon);
    })
  );
}

// «Изогнутая линия»: a drawn line bent by dragging its middle. The curve is the quadratic Bézier
// that passes through `through` halfway (its control point is 2·through − the chord's middle), as
// a polyline for strokePoints, so its glyphs keep the line's spacing along the curve.
export function bentLine(a, b, through, segments = 64) {
  const c = { x: 2 * through.x - (a.x + b.x) / 2, y: 2 * through.y - (a.y + b.y) / 2 };
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments, u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });
}
