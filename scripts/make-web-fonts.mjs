// The site's own fonts as WOFF2 for its CSS: node scripts/make-web-fonts.mjs → assets/fonts/web/*.woff2.
// A quarter to a half smaller than the .otf/.ttf over the network; those stay for the packs, the pictures drawn on the server
// and FontFace. Outlines are not touched: the tables go as they are into one Brotli stream (WOFF2 «null transform»), so no
// encoder package is needed. https://www.w3.org/TR/WOFF2/
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';

export const WEB_FONTS = ['fonts/radiance-light.otf', 'fonts/radiance-regular.otf', 'fonts/radiance-semibold.otf', 'fonts/radiance-bold.otf',
  'fonts/reaver-semibold.otf', 'fonts/reaver-bold.otf', 'fonts/ydygo540.ttf', 'dota-fonts/playfair-display/playfair-display-400.ttf',
  'dota-fonts/monocraft/monocraft-400.ttf', 'dota-fonts/comic-relief/comic-relief-700.ttf'];
const KNOWN = ('cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix '
  + 'acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill').match(/.{4} ?/g).map((tag) => tag.slice(0, 4));
const base128 = (value) => { const out = [value & 127]; while ((value >>>= 7)) out.unshift((value & 127) | 128); return out; };

export function toWoff2(font) {
  const count = font.readUInt16BE(4), tables = [];
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16, offset = font.readUInt32BE(at + 8), length = font.readUInt32BE(at + 12), tag = font.toString('latin1', at, at + 4);
    if (tag !== 'DSIG') tables.push({ tag, data: font.subarray(offset, offset + length) }); // a signature does not survive repacking
  }
  // loca goes right after glyf.
  const loca = tables.findIndex(({ tag }) => tag === 'loca');
  if (loca >= 0) { const [table] = tables.splice(loca, 1); tables.splice(tables.findIndex(({ tag }) => tag === 'glyf') + 1, 0, table); }
  const directory = Buffer.from(tables.flatMap(({ tag, data }) => {
    const known = KNOWN.indexOf(tag), version = tag === 'glyf' || tag === 'loca' ? 3 : 0; // both mean «as it is»
    return [(known < 0 ? 63 : known) | version << 6, ...(known < 0 ? Buffer.from(tag, 'latin1') : []), ...base128(data.length)];
  }));
  const raw = Buffer.concat(tables.map(({ data }) => data));
  const body = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  const header = Buffer.alloc(48), length = Math.ceil((48 + directory.length + body.length) / 4) * 4;
  header.write('wOF2', 0, 'latin1'); font.copy(header, 4, 0, 4); header.writeUInt32BE(length, 8); header.writeUInt16BE(tables.length, 12);
  header.writeUInt32BE(12 + 16 * tables.length + tables.reduce((sum, { data }) => sum + Math.ceil(data.length / 4) * 4, 0), 16);
  header.writeUInt32BE(body.length, 20); header.writeUInt16BE(1, 24);
  return Buffer.concat([header, directory, body], length);
}
export const webFontName = (path) => path.split('/').pop().replace(/\.(otf|ttf)$/, '.woff2');

if (import.meta.url === `file://${process.argv[1]}`) {
  const assets = new URL('../assets/', import.meta.url); mkdirSync(new URL('fonts/web/', assets), { recursive: true });
  for (const path of WEB_FONTS) {
    const font = readFileSync(new URL(path, assets)), web = toWoff2(font);
    writeFileSync(new URL(`fonts/web/${webFontName(path)}`, assets), web);
    console.log(`${path}: ${Math.round(font.length / 1024)} → ${Math.round(web.length / 1024)} КБ`);
  }
}
