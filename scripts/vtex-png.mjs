// A compiled Panorama texture (vtex_c) as a PNG: the menu preview's mods (src/customize/d2pfx-menu-preview.js) and, in
// Node, the d2pfx previews (make-d2pfx-hud.mjs, make-d2pfx-minimap.mjs), where Source 2 Viewer's CLI cannot read a file. Its 20.0 stops at the edit info of resources compiled since
// autumn 2026 («Unknown KVType … 26»), and then gives no picture of the whole pack; the picture itself is simple.
// Formats d2pfx's mods have: a PNG inside (16, 18), DXT5 (2, from YCoCg when the edit info says so), RGBA (4), BGRA (28).
import { decodeDXT5, encodePNG, readVtex } from './dota-vtex.mjs';
import { kv3Decode, lz4Decompress, readResource } from './panorama-laco.mjs';

const METADATA = 3, COMPRESSED_MIP_SIZE = 4, PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// The largest mip's bytes: the last in the file; LZ4 when the extra data has its size (sizes: largest first).
function largest(v, size) {
  const extra = v.extra.find((one) => one.type === COMPRESSED_MIP_SIZE);
  if (extra) {
    const d = view(extra.data), packed = d.getUint32(0, true), at = 4 + d.getUint32(4, true), length = d.getUint32(at, true);
    if (packed && length < size) return lz4Decompress(v.payload.subarray(v.payload.length - length), size);
  }
  if (v.payload.length < size) throw new Error('Не текстура: мало данных');
  return v.payload.subarray(v.payload.length - size);
}

// Whether the compiler turned the colours into YCoCg: the edit info says «… YCoCg Conversion» (the sky play button's
// clouds came out orange without it). It is RED2, KV3 that LZ4 may squeeze: the words are not all in the file as they are.
export function isYCoCg(bytes) {
  const red2 = readResource(bytes).blocks.find(([name]) => name === 'RED2')?.[1];
  return !!red2 && JSON.stringify(kv3Decode(red2), (key, value) => (typeof value === 'bigint' ? String(value) : value)).includes('YCoCg Conversion');
}

// bytes of a vtex_c → PNG bytes, or null for a format not known here.
export async function vtexPNG(bytes) {
  const v = readVtex(bytes), { width, height } = v;
  if (v.format === 16 || v.format === 18) {
    let at = -1;
    for (let i = 0; i + 8 <= v.payload.length; i++) if (v.payload[i] === 0x89 && PNG.every((byte, k) => v.payload[i + k] === byte)) at = i;
    return at < 0 ? null : v.payload.slice(at);
  }
  let px;
  if (v.format === 4 || v.format === 28) {
    px = Uint8Array.from(largest(v, width * height * 4));
    if (v.format === 28) for (let i = 0; i < px.length; i += 4) { const b = px[i]; px[i] = px[i + 2]; px[i + 2] = b; }
  } else if (v.format === 2) {
    px = decodeDXT5(largest(v, Math.ceil(width / 4) * Math.ceil(height / 4) * 16), width, height);
    if (isYCoCg(bytes)) {
      const c = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
      for (let i = 0; i < px.length; i += 4) {
        const scale = px[i + 2] / 8 + 1, co = (px[i] / 255 - 0.5) / scale, cg = (px[i + 1] / 255 - 0.5) / scale, y = px[i + 3] / 255;
        px[i] = c(y + co - cg); px[i + 1] = c(y + cg); px[i + 2] = c(y - co - cg); px[i + 3] = 255;
      }
    }
  } else return null;
  // A picture whose side is not a power of two sits in a bigger texture: its own size is in the metadata.
  const meta = v.extra.find((one) => one.type === METADATA);
  if (meta?.data.length >= 6) {
    const d = view(meta.data), w = d.getUint16(2, true), h = d.getUint16(4, true);
    if (w && h && (w < width || h < height) && w <= width && h <= height) {
      const cut = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) cut.set(px.subarray(y * width * 4, (y * width + w) * 4), y * w * 4);
      return encodePNG(cut, w, h);
    }
  }
  return encodePNG(px, width, height);
}
