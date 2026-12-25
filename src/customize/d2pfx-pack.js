// The d2pfx mods in the browser (scripts/d2pfx-mods.mjs says what and why): the list made by
// scripts/make-d2pfx-catalog.mjs, each chosen mod downloaded from d2pfx's GitHub at the list's commit
// or its Hugging Face (both answer other sites with CORS), its VPK opened, its game files
// checked against their CRC, our few fixes applied (D2PFX_FIXES), and all chosen mods put into one
// pak04_dir.vpk — the first choice in D2PFX_PRIORITY keeps a file two of them bring.
import catalog from './d2pfx-mods.json';
import valvePlay from '../../assets/dota-menu/play.xml?raw';
import { D2PFX_MIRROR } from '../../scripts/d2pfx.mjs';
import { D2PFX_FILE, d2pfxFiles, d2pfxFixed, d2pfxLayouts, d2pfxPlan } from '../../scripts/d2pfx-mods.mjs';
import { buildVPK, crc32, readVPK } from '../../scripts/vpk.mjs';
import { readZip } from '../../scripts/zip.mjs';
import { md5 } from '../../scripts/md5.mjs';
import { t } from '../../scripts/i18n.mjs';

export { catalog };
const loads = new Map();
// A mod's file at the list's commit on GitHub; when GitHub does not answer, the same file on d2pfx's Hugging
// Face (scripts/d2pfx.mjs D2PFX_MIRROR). The newest mods are only there: their address is that one already.
const GITHUB = `https://raw.githubusercontent.com/h6rd/Dota2PornFxWeb/${catalog.commit}/`;
async function download(url) {
  const answer = await fetch(url).catch((problem) => problem);
  if (answer.ok) return answer;
  const second = url.startsWith(GITHUB) ? await fetch(`${D2PFX_MIRROR.files}${catalog.mirror}/${url.slice(GITHUB.length)}`).catch((problem) => problem) : answer;
  if (second.ok) return second;
  throw second instanceof Error ? second : new Error(`HTTP ${second.status}`);
}
// A mod's game files: [{ path, data }], once a visit.
export function loadMod(mod) {
  if (!loads.has(mod.id)) {
    loads.set(mod.id, (async () => {
      const response = await download(mod.file);
      let bytes = new Uint8Array(await response.arrayBuffer());
      if (mod.inner) bytes = (await readZip(bytes, { want: (name) => name === mod.inner, limit: 200_000_000 })).find((entry) => entry.name === mod.inner)?.data;
      if (!bytes) throw new Error(t('в архиве нет VPK'));
      // `broken`: files damaged in d2pfx's own pack (scripts/make-d2pfx-catalog.mjs), Dota's stay in their place.
      const files = readVPK(bytes).files.filter((file) => D2PFX_FILE.test(file.path) && !mod.broken?.includes(file.path));
      if (!files.length || files.some((file) => crc32(file.data) !== file.crc)) throw new Error(t('файл мода повреждён'));
      // Our fixes (D2PFX_FIXES: Fluttershy Hud's portrait) — the server knows the fixed files too.
      // Its old copies of Valve's layouts stay out (d2pfxLayouts): Dota closes at the start on them.
      return d2pfxLayouts(d2pfxFixed(mod.id, files.map((file) => ({ path: file.path, data: file.data }))), valvePlay);
    })().catch((problem) => { loads.delete(mod.id); throw new Error(t('Не удалось скачать мод «{name}» с Dota2PornFX: {error}', { name: mod.label || mod.name, error: problem.message })); }));
  }
  return loads.get(mod.id);
}

// The pack of the chosen mods → Uint8Array (pak04_dir.vpk), or null with nothing chosen. `onProgress(share)`.
// `skip`: game paths another pack of ours must own (pak04 is read before pak05: «Fluttershy Hud»'s copy of
// Valve's HUD portrait layout would hide the heroes' HUD portraits, scripts/hero-portraits.mjs).
export async function d2pfxPack(choice, onProgress = () => {}, { skip = [] } = {}) {
  const { picks } = d2pfxPlan(choice, catalog);
  if (!picks.length) return null;
  let done = 0;
  const picked = await Promise.all(picks.map(async (mod) => { const files = await loadMod(mod); onProgress(++done / picks.length); return { mod, files }; }));
  const files = d2pfxFiles(picked).filter((file) => !skip.includes(file.path));
  return files.length ? buildVPK(files, { md5 }) : null;
}
