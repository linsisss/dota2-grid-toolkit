// Makes the list of d2pfx mods the customization page offers (scripts/d2pfx-mods.mjs says which and why):
//   node scripts/make-d2pfx-catalog.mjs [--commit <sha>] [--mirror <sha>] [--cache <dir>]
// It reads d2pfx's index (assets/data/mods.json, constants.json) at one commit of h6rd/Dota2PornFxWeb
// (main's latest when none is given), downloads every listed mod at that commit, opens its VPK and writes
// the two files below. Since late November 2026 d2pfx puts new mods only on Hugging Face (D2PFX_MIRROR, the
// same paths), so a file GitHub does not have is taken from there, at one revision too (--mirror):
//   src/customize/d2pfx-mods.json — for the page: each mod's names, d2pfx's picture and video, its credits
//     (scripts/d2pfx.mjs d2pfxCredits), the file's address at that commit, sizes, and the paths two slots'
//     mods share (for the «one file, one winner» notes);
//   server/d2pfx-files.json — for the server: every game file's path and SHA-256 (and of our few fixed
//     files, D2PFX_FIXES in scripts/d2pfx-mods.mjs), so the PowerShell command's pack carries only d2pfx's
//     own files, byte for byte, or our fixed ones (server/install-packs.mjs).
// A mod whose Panorama files call out to the web or run scripts is left out (none did on 2026-10-17).
// Run it again to take d2pfx's newer mods; the page then fetches them at the new commit.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { D2PFX, D2PFX_MIRROR, d2pfxCredits, d2pfxPath, d2pfxPreview } from './d2pfx.mjs';
import { D2PFX_FILE, D2PFX_SECTIONS, d2pfxFixed, d2pfxSlug } from './d2pfx-mods.mjs';
import { crc32, readVPK } from './vpk.mjs';
import { readZip } from './zip.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : null; };
const cache = arg('--cache') || join(root, 'node_modules/.cache/d2pfx');
const get = async (url, type = 'buffer') => {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': 'GridStudio d2pfx catalog' } });
    if (response.ok) return type === 'json' ? response.json() : new Uint8Array(await response.arrayBuffer());
    if (attempt >= 3 || response.status === 404) throw Object.assign(new Error(`${url}: HTTP ${response.status}`), { status: response.status });
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
};
const commit = arg('--commit') || (await get('https://api.github.com/repos/h6rd/Dota2PornFxWeb/commits/main', 'json')).sha;
const mirror = arg('--mirror') || (await get(D2PFX_MIRROR.api, 'json')).sha;
for (const sha of [commit, mirror]) if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`Bad commit ${sha}`);
const raw = `https://raw.githubusercontent.com/h6rd/Dota2PornFxWeb/${commit}`;
const [index, constants] = await Promise.all([get(`${raw}/assets/data/mods.json`, 'json'), get(`${raw}/assets/data/constants.json`, 'json')]);

// A file of d2pfx at the commit, kept in the cache by its address.
async function download(url) {
  const file = join(cache, commit, createHash('sha1').update(url).digest('hex'));
  if (existsSync(file)) return new Uint8Array(readFileSync(file));
  const bytes = await get(url);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return bytes;
}
// A mod's file: from GitHub, or from d2pfx's Hugging Face when GitHub does not have it → { url, bytes }.
const found = new Map();
async function modFile(path) {
  if (!found.has(path)) {
    const main = `${raw}/${path}`, other = `${D2PFX_MIRROR.files}${mirror}/${path}`;
    found.set(path, existsSync(join(cache, commit, createHash('sha1').update(other).digest('hex'))) ? other
      : await download(main).then(() => main, (problem) => { if (problem.status !== 404) throw problem; return download(other).then(() => other); }));
  }
  return { url: found.get(path), bytes: await download(found.get(path)) };
}
// Text Panorama files must not reach out: no web address, no inline script, no web request.
function unsafe(path, data) {
  if (!/\.(?:vcss_c|vxml_c)$/.test(path)) return '';
  const text = new TextDecoder('latin1').decode(data);
  // `file://{…}` is the game's own folder; newer compiled layouts (LaCo, 2026-10) keep their strings packed,
  // so `{resources}` may come apart in the bytes («file://{re…») — still not the web.
  const url = (text.match(/[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]*/gi) || []).find((value) => !/^(?:s2r:\/\/(?:panorama|materials)\/|file:\/\/\{)/i.test(value));
  if (url) return `address ${url}`;
  if (/AsyncWebRequest|XMLHttpRequest|WebSocket|<script(?!s\s*>)|javascript:/i.test(text)) return 'script';
  return '';
}

// A section's mods in d2pfx's index: a category is a list or, since late October 2026, { groups: [{ id, name, mods }] }.
function modsOf(def) {
  const category = index.modsData[def.category];
  return def.group ? category.groups.find((group) => group.id === def.group).mods : Array.isArray(category) ? category : category.groups.flatMap((group) => group.mods);
}
const variantOf = (mod, style) => (mod.styles ? mod.styles.find((item) => (item.label || 'I') === (style || 'I')) : mod);
// A slot's mods as «Name|Style»: the ones listed, or the category's every mod in its every style.
const wantedOf = (names, list) => names || list.flatMap((mod) => (mod.styles ? mod.styles.map((item) => `${mod.name}|${item.label || 'I'}`) : [mod.name]));
// Everything the list needs, six at a time, into the cache first (a missing file is told below, by name).
const queue = Object.values(D2PFX_SECTIONS).flatMap((def) => { const list = modsOf(def); return Object.values(def.slots).flatMap((names) => wantedOf(names, list).map((want) => {
  const [name, style = ''] = want.split('|'), mod = list.find((item) => item.name === name), file = mod && variantOf(mod, style)?.file;
  return file && `assets/files/${def.category}/${d2pfxPath(file)}`;
})); }).filter(Boolean);
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await modFile(queue.shift()).catch(() => {}); }));

const mods = {}, files = {}, slotsOf = new Map(), left = [];
for (const [section, def] of Object.entries(D2PFX_SECTIONS)) {
  const list = modsOf(def);
  for (const [slot, names] of Object.entries(def.slots)) {
    for (const want of wantedOf(names, list)) {
      const [name, style = ''] = want.split('|'), mod = list.find((item) => item.name === name);
      if (!mod) { left.push(`${section}/${slot}: ${want} — not in d2pfx`); continue; }
      const variant = variantOf(mod, style);
      if (!variant?.file) { left.push(`${want} — no file`); continue; }
      const { url, bytes } = await modFile(`assets/files/${def.category}/${d2pfxPath(variant.file)}`);
      let vpk = bytes, inner = '';
      if (/\.zip$/i.test(variant.file)) {
        // One pakNN_dir.vpk, or one VPK under another name («Nyash Items Revivedd.vpk»).
        const packs = (await readZip(bytes, { limit: 300_000_000 })).filter((entry) => /\.vpk$/i.test(entry.name)), named = packs.filter((entry) => /(?:^|\/)pak\d+_dir\.vpk$/i.test(entry.name));
        const entries = named.length ? named : packs;
        if (entries.length !== 1) { left.push(`${want} — ${entries.length} VPKs in its ZIP`); continue; }
        vpk = entries[0].data; inner = entries[0].name;
      }
      // `broken`: files d2pfx's own pack has damaged (their bytes are not the ones it was sealed with), left out by
      // name here and on the page; Dota keeps its own there. More than one or two would be a damaged mod.
      const all = readVPK(vpk).files, listed = all.filter((file) => D2PFX_FILE.test(file.path)), broken = listed.filter((file) => crc32(file.data) !== file.crc).map((file) => file.path);
      const game = listed.filter((file) => !broken.includes(file.path));
      // A mod with scripts of its own (panorama/scripts/*.vjs_c) would come apart without them: left out whole.
      const scripts = all.filter((file) => /\.vjs_c$/.test(file.path)).length;
      if (scripts) { left.push(`${want} — ${scripts} scripts (.vjs_c)`); continue; }
      const problem = broken.length > 2 ? `${broken.length} damaged files` : game.map((file) => unsafe(file.path, file.data)).find(Boolean);
      if (!game.length || problem) { left.push(`${want} — ${problem || 'no game files'}`); continue; }
      const id = d2pfxSlug(name, style), video = (mod.links || []).find((link) => link.type === 'preview')?.url || '';
      // d2pfx's files and our fixed ones (D2PFX_FIXES: the page builds those in their place).
      for (const file of [...game, ...d2pfxFixed(id, game).filter((fixed, i) => fixed !== game[i])]) {
        const sha = createHash('sha256').update(file.data).digest('hex');
        if (!(files[file.path] ||= []).includes(sha)) files[file.path].push(sha);
        if (!slotsOf.has(file.path)) slotsOf.set(file.path, new Set());
        slotsOf.get(file.path).add(`${section}/${slot}`);
      }
      mods[id] = {
        id, section, slot, name, style: mod.styles ? style || 'I' : '', category: def.category,
        preview: variant.preview ? d2pfxPreview(`assets/previews/${def.category}/${d2pfxPath(variant.preview)}`) : '',
        video: /^assets\/previews\/.+\.(?:mp4|webm)$/i.test(video) ? d2pfxPreview(d2pfxPath(video)) : '',
        youtube: /^https:\/\/(?:www\.)?(?:youtu\.be|youtube\.com)\//.test(video) ? video : '',
        page: `${D2PFX.site}?category=${def.category}&mod=${encodeURIComponent(name)}`,
        credits: d2pfxCredits(mod, constants), file: url, inner, ...(broken.length ? { broken } : {}),
        bytes: game.reduce((sum, file) => sum + file.data.length, 0), count: game.length,
        restyle: game.some((file) => /\.vcss_c$/.test(file.path)), layout: game.some((file) => /\.vxml_c$/.test(file.path)),
        paths: game.map((file) => file.path)
      };
      process.stdout.write(`${section}/${slot}: ${want} · ${game.length} files · ${(mods[id].bytes / 1e6).toFixed(2)} MB\n`);
    }
  }
}
// Paths that more than one slot's mods bring: only those can make two choices fight.
const shared = [...slotsOf].filter(([, slots]) => slots.size > 1).map(([path]) => path).sort();
const at = new Map(shared.map((path, i) => [path, i]));
for (const mod of Object.values(mods)) { mod.shared = mod.paths.filter((path) => at.has(path)).map((path) => at.get(path)); delete mod.paths; }
const made = new Date().toISOString().slice(0, 10);
writeFileSync(join(root, 'src/customize/d2pfx-mods.json'), `${JSON.stringify({ source: D2PFX.repo, commit, mirror, made, shared, mods })}\n`);
writeFileSync(join(root, 'server/d2pfx-files.json'), `${JSON.stringify({ source: D2PFX.repo, commit, made, files })}\n`);
console.log(`\n${Object.keys(mods).length} mods, ${Object.keys(files).length} paths, ${shared.length} shared, commit ${commit}, Hugging Face ${mirror}`);
if (left.length) console.log(`Left out:\n  ${left.join('\n  ')}`);
