// Between the site's pages (they are separate documents) the menu must not blink: when a page is left, its menu's
// markup stays in this tab's sessionStorage, and the next page's HTML shows it at once, before the scripts
// have drawn the real one (the inline script vite.config.mjs puts after the root element, `shellBoot`).
const KEY = 'gridstudio.shell';
export function keepShell(node) {
  if (!node) return undefined;
  const keep = () => {
    try {
      const copy = node.cloneNode(true);
      for (const extra of copy.querySelectorAll('.shell-slot')) extra.replaceChildren();
      sessionStorage.setItem(KEY, copy.outerHTML);
    } catch { /* The next page draws its menu a moment later. */ }
  };
  addEventListener('pagehide', keep);
  return () => removeEventListener('pagehide', keep);
}
