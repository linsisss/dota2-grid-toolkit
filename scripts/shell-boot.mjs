// The inline script after a page's root element (vite.config.mjs): puts the menu kept by the page before
// (src/shell/shell-snapshot.js) into the empty root and lights the section of this address, so going from page
// to page never shows an empty window. React replaces it with the real page. Nothing kept: nothing happens.
const boot = () => {
  // The browser skips the fade between two pages when it cannot make it in time: that is not an error.
  addEventListener('unhandledrejection', (event) => { if (/transition was skipped/i.test(event.reason?.message)) { event.preventDefault(); event.stopImmediatePropagation(); } });
  try {
    const kept = sessionStorage.getItem('gridstudio.shell'), root = document.getElementById('catalog-root') || document.getElementById('landing-root');
    if (!kept || !root || root.firstChild) return;
    const page = document.createElement('div'), here = location.pathname.replace(/^\/|\.html$/g, ''), query = new URLSearchParams(location.search);
    const rail = (here === 'workshop' || here === 'catalog' || here === 'guides') && query.has('id');
    let menu = ''; try { menu = localStorage.getItem('gridstudio.menu') || ''; } catch { /* As the page is made. */ }
    page.className = `catalog-page shell${menu === 'folded' ? ' is-folded' : rail && menu !== 'open' ? ' is-rail' : ''}`; page.innerHTML = kept;
    const nav = page.querySelector('.shell-nav'); nav?.removeAttribute('data-indicator');
    for (const item of page.querySelectorAll('.shell-item')) {
      const to = new URL(item.getAttribute('href') || '#', location.href), path = to.pathname.replace(/^\/|\.html$/g, '');
      const open = !!item.getAttribute('href') && to.origin === location.origin && path === here && !to.hash && (query.has('backgrounds') === to.searchParams.has('backgrounds')) && (query.get('creator') || '') === (to.searchParams.get('creator') || '') && (query.get('tab') || '') === (to.searchParams.get('tab') || '') && query.has('moderate') === to.searchParams.has('moderate');
      if (open) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
    }
    root.append(page);
  } catch { /* An empty page for a moment, as before. */ }
};
export const shellBoot = `<script>(${boot.toString()})()</script>`;
