import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { editorRoute } from './scripts/editor-route.mjs';
import { OG_PAGES, ogTags, pageMeta } from './scripts/og-pages.mjs';
import { withMetrika } from './scripts/metrika.mjs';
import { shellBoot } from './scripts/shell-boot.mjs';

// Each page's link preview tags (scripts/og-pages.mjs) by its HTML file.
const OG_ENTRIES = new Map(Object.entries(OG_PAGES).filter(([, page]) => page.entry).map(([key, page]) => [page.entry, key]));

// The pages with the site's menu; the editor and the Dota customization page have their own way in.
const SHELL_PAGES = new Set(['index.html', 'catalog.html', 'guides.html', 'dotadle.html', 'minigames.html']);

// The build's version, in the pages and in version.json.
const APP_VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version + (process.env.GRIDSTUDIO_BUILD_LABEL ? `-${process.env.GRIDSTUDIO_BUILD_LABEL}` : '');

export default defineConfig({
  // GRIDSTUDIO_BUILD_LABEL marks staging builds (e.g. "dev.c8dfc03") so they are never mistaken for a release.
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  base: './',
  build: {
    rollupOptions: { input: { home: 'index.html', studio: 'editor.html', catalog: 'catalog.html', customize: 'customize.html', guides: 'guides.html', dotadle: 'dotadle.html', minigames: 'minigames.html' } }
  },
  server: {
    proxy: { '/api/catalog': { target: `http://127.0.0.1:${process.env.CATALOG_PORT || 4174}` } },
    // Windows editors/formatters can emit a change while a file is truncated.
    // Wait for the completed write before caching a transformed module.
    watch: { awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 } }
  },
  plugins: [
    react(),
    {
      name: 'studio-editor-route',
      configureServer(server) { server.middlewares.use(editorRoute); },
      configurePreviewServer(server) { server.middlewares.use(editorRoute); }
    },
    {
      // The menu of the page before, shown at once until this page's own is drawn (src/shell/shell-snapshot.js).
      name: 'studio-shell',
      transformIndexHtml(html, { filename }) { return SHELL_PAGES.has(basename(filename)) ? html.replace(/(<div id="(?:catalog|landing)-root">)<\/div>/, `$1</div>${shellBoot}`) : html; }
    },
    {
      // Open Graph / Twitter tags and the canonical address of every page; the API replaces them for a
      // shared work and for the tabs that share a page (server/catalog-api.mjs, /page/…).
      name: 'studio-link-previews',
      transformIndexHtml(html, { filename }) { const key = OG_ENTRIES.get(basename(filename)); return key ? ogTags(html, pageMeta(key)) : html; }
    },
    {
      // Yandex Metrika in every page of a production build (scripts/metrika.mjs); staging builds are labelled.
      name: 'studio-metrika', apply: 'build',
      transformIndexHtml(html) { return withMetrika(html, !process.env.GRIDSTUDIO_BUILD_LABEL); }
    },
    {
      // What the site has now, for the pages opened before it (src/update-notice.js).
      name: 'studio-version', apply: 'build',
      generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: APP_VERSION }) }); }
    },
    {
      name: 'studio-static-assets',
      closeBundle() {
        cpSync('assets/heroes', 'dist/assets/heroes', { recursive: true });
        cpSync('assets/portraits', 'dist/assets/portraits', { recursive: true });
        cpSync('assets/attributes', 'dist/assets/attributes', { recursive: true });
        cpSync('assets/dota-fonts', 'dist/assets/dota-fonts', { recursive: true });
        // The font preview's scenes (src/customize/FontScene.jsx).
        cpSync('assets/font-scene', 'dist/assets/font-scene', { recursive: true });
        cpSync('assets/favicon.svg', 'dist/assets/favicon.svg');
        cpSync('assets/favicon-focus.svg', 'dist/assets/favicon-focus.svg');
        cpSync('tools', 'dist/tools', { recursive: true });
        // Link preview pictures (Open Graph) need a stable address.
        cpSync('assets/og', 'dist/assets/og', { recursive: true });
        // The lights and the snow of the search pages (server/seo-shell.mjs).
        cpSync('assets/season', 'dist/assets/season', { recursive: true });
        // Pictures of the bot's quick answers (server/telegram-faq.mjs).
        cpSync('assets/faq', 'dist/assets/faq', { recursive: true });
        // The minigames' Valve files (scripts/make-minigame-assets.mjs), loaded by the games at run time.
        cpSync('assets/minigames', 'dist/assets/minigames', { recursive: true });
      }
    }
  ]
});
