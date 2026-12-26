import { slideIndicator } from '../../scripts/slide-indicator.mjs';

// The highlight of the scenes, the rail and the shelf's tabs glides to the chosen button (look.css draws it): a ref for the
// container, followed while it is on the page.
const follow = (active) => (node) => {
  if (!node) return undefined;
  const leave = new AbortController();
  slideIndicator(node, active, { signal: leave.signal });
  return () => leave.abort();
};
export const slides = follow('[aria-pressed="true"]');
export const tabSlides = follow('[aria-selected="true"]');
