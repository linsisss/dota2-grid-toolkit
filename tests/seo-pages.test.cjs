const { test } = require('node:test');
const assert = require('node:assert/strict');
const pages = import('../server/seo-pages.mjs');

const item = (id, title, tags = [], extra = {}) => ({ id, title, tags, likes: 3, downloads: 10, revision: 1, creator: { name: 'Автор <b>' }, ...extra });
test('a search page is plain HTML with the items, never the 18+ ones', async () => {
  const { seoPage } = await pages;
  const asked = [];
  const list = (section, tag, page) => { asked.push([section, tag, page]); return page ? { items: [] } : { items: [item(1, 'Космос <script>'), item(2, 'Взрослое', ['18+']), item(3, 'Звёзды')] }; };
  const html = seoPage('backgrounds', 'space', { list, origin: 'https://gridstudio.me', image: 'https://gridstudio.me/assets/og/x.jpg' });
  assert.deepEqual(asked[0], ['backgrounds', 'Космос', 0]);
  assert.match(html, /<h1>Космические фоны для Dota 2<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/gridstudio.me\/backgrounds\/space">/);
  assert.match(html, /href="\/customize\?background=1"/);
  assert.match(html, /href="\/customize\?background=3"/);
  assert.doesNotMatch(html, /background=2"/);
  assert.doesNotMatch(html, /Космос <script>|Автор <b>/);
  assert.match(html, /"seo:backgrounds\/space"/);
  assert.equal(seoPage('backgrounds', 'nope', { list, origin: '', image: '' }), null);
  assert.equal(seoPage('adult', '', { list, origin: '', image: '' }), null);
  const grids = seoPage('grids', '', { list: (s, tag, page) => ({ total: 1, items: page ? [] : [item('0650e14f-4e08-4bab-acc2-ae2ce4b53146', 'rize', [], { revision: 9 })] }), origin: 'https://gridstudio.me', image: '' });
  assert.match(grids, /\/api\/catalog\/preview\/work\/0650e14f-4e08-4bab-acc2-ae2ce4b53146\.jpg\?revision=9/);
});

test('robots.txt points at the sitemap, and the sitemap lists the search pages', async () => {
  const { robotsText, sitemapXML, seoPaths } = await pages;
  assert.match(robotsText('https://gridstudio.me'), /Sitemap: https:\/\/gridstudio.me\/sitemap.xml/);
  const xml = sitemapXML('https://gridstudio.me', [{ path: '/workshop?id=a&b', updated: Date.UTC(2026, 9, 5) }]);
  for (const path of seoPaths()) assert.ok(xml.includes(`<loc>https://gridstudio.me${path}</loc>`), path);
  assert.match(xml, /<loc>https:\/\/gridstudio.me\/workshop\?id=a&amp;b<\/loc><lastmod>2026-10-05<\/lastmod>/);
});

test('the answer pages: plain HTML with the steps, FAQ and HowTo data, a button into the tool', async () => {
  const { seoGuide, seoGuidePaths, SEO_GUIDES } = await import('../server/seo-guides.mjs');
  // nginx lists these addresses (docs/catalog.md): a new page needs its location there too.
  assert.deepEqual(seoGuidePaths(), ['/sozdat-setku-geroev', '/kak-postavit-setku-geroev', '/fon-glavnogo-menyu-dota-2', '/shrift-dota-2',
    '/kastomizaciya-dota-2', '/animirovannyj-fon-dota-2', '/konstruktor-menyu-dota-2', '/hud-dota-2', '/kursor-dota-2', '/portrety-geroev-dota-2', '/ekran-zagruzki-dota-2',
    '/setka-geroev-po-rolyam', '/arty-dlya-setki-geroev', '/dota-2-hero-grid', '/dota-2-custom-menu-background', '/dota-2-customization']);
  const titles = new Set(), leads = new Set();
  for (const slug of Object.keys(SEO_GUIDES)) {
    const html = seoGuide(slug, { origin: 'https://gridstudio.me' });
    assert.match(html, new RegExp(`<link rel="canonical" href="https://gridstudio.me/${slug}">`));
    assert.match(html, /"@type":"FAQPage"/); assert.match(html, /"@type":"HowTo"/);
    const page = SEO_GUIDES[slug], english = page.lang === 'en';
    assert.ok(html.includes(`<html lang="${english ? 'en' : 'ru'}">`) && html.includes(english ? '<h2>Questions</h2>' : '<h2>Частые вопросы</h2>'), slug);
    if (english) assert.doesNotMatch(JSON.stringify(page), /[А-Яа-яЁё]/, slug);
    // No page repeats another's title or description, and both fit a search result.
    titles.add(page.title); leads.add(page.lead);
    assert.ok(page.title.length <= 75 && page.lead.length >= 100 && page.lead.length <= 260, `${slug}: ${page.title.length}, ${page.lead.length}`);
    // Its buttons and its other language lead somewhere.
    for (const { href } of [page.cta, page.more]) assert.match(href, /^\/(?:customize|editor|workshop|grids|backgrounds|guides|[a-z0-9-]+-dota-2|sozdat-setku-geroev|kak-postavit-setku-geroev)(?:\?|$)/, slug);
    if (page.pair) { assert.ok(SEO_GUIDES[page.pair], slug); assert.match(html, new RegExp(`hreflang="ru" href="https://gridstudio.me/${page.pair}"`)); }
    assert.match(html, new RegExp(`"seo:guide/${slug}"`));
  }
  assert.match(seoGuide('sozdat-setku-geroev', { origin: '' }), /<a href="\/editor">Открыть редактор<\/a>/);
  assert.deepEqual([titles.size, leads.size], [seoGuidePaths().length, seoGuidePaths().length]);
  assert.match(seoGuide('kastomizaciya-dota-2', { origin: '' }), /hreflang="en" href="\/dota-2-customization"/);
  for (const slug of ['nope', 'constructor', '__proto__']) assert.equal(seoGuide(slug, { origin: '' }), null);
  // Live works on a page that shows them, never the 18+ ones.
  const html = seoGuide('animirovannyj-fon-dota-2', { origin: '', list: (section, tag, page) => ({ items: page ? [] : [item(1, 'Космос'), item(2, 'Взрослое', ['18+'])] }) });
  assert.match(html, /href="\/customize\?background=1"/); assert.doesNotMatch(html, /background=2"/);
});

test('Yandex Metrika: in the site\'s own pages on production only', async () => {
  const [{ seoGuide }, { seoPage }, { withMetrika, METRIKA_ID }] = await Promise.all([import('../server/seo-guides.mjs'), import('../server/seo-pages.mjs'), import('../scripts/metrika.mjs')]);
  const tag = `mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}`, list = () => ({ items: [] });
  assert.ok(seoGuide('shrift-dota-2', { origin: 'https://gridstudio.me' }).includes(tag));
  assert.ok(!seoGuide('shrift-dota-2', { origin: 'https://dev.gridstudio.me' }).includes(tag));
  assert.ok(seoPage('grids', '', { list, origin: 'https://gridstudio.me', image: '' }).includes(tag));
  assert.ok(!seoPage('grids', '', { list, origin: 'https://dev.gridstudio.me', image: '' }).includes(tag));
  assert.match(withMetrika('<html><head><title>x</title></head></html>'), /<head>\n<!-- Yandex\.Metrika counter -->/);
});
