import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';

// «Студия» files of accounts (workspaces.document) were 7.5 of the database's 10 GB as plain JSON (2026-12-25); zstd makes
// them ~15 times smaller for 2 ms a file. A packed document is a BLOB in the same column, a plain one stays TEXT, and both
// are read. New saves are packed only after scripts/pack-workspaces.mjs has turned it on (settings.workspace_packing):
// until then the site can go back to a version that reads plain JSON only.
const KEY = 'workspace_packing';
export const packing = (store) => store.get('SELECT value FROM settings WHERE key=?', KEY)?.value === '1';
export const setPacking = (store, on) => store.run('INSERT OR REPLACE INTO settings VALUES(?,?)', KEY, on ? '1' : '0');
export const packDocument = (raw) => zstdCompressSync(raw);
export const unpackDocument = (value) => typeof value === 'string' ? value : zstdDecompressSync(value).toString('utf8');
// The bytes of a document as JSON: the account's limit counts those, packed or not. `size` belongs to packed rows only.
export const DOCUMENT_BYTES = "CASE typeof(document) WHEN 'blob' THEN size ELSE octet_length(document) END";

const chunkIds = (store, type) => store.all('SELECT id FROM workspaces WHERE typeof(document)=?', type).map(({ id }) => id);
// Packs (or, with `undo`, unpacks) every stored document one by one while the site works: each row is read back before it
// is written, and a file saved in between is left alone (its revision changed). → counts and bytes.
export async function repackWorkspaces(store, { undo = false, dryRun = false, pause = 20, limit = Infinity, onProgress = () => {} } = {}) {
  const from = undo ? 'blob' : 'text', result = { files: 0, skipped: 0, before: 0, after: 0 };
  if (!dryRun) setPacking(store, !undo);
  for (const id of chunkIds(store, from).slice(0, limit)) {
    const row = store.get('SELECT document,revision FROM workspaces WHERE id=? AND typeof(document)=?', id, from);
    if (!row) { result.skipped++; continue; }
    const raw = unpackDocument(row.document), bytes = Buffer.byteLength(raw), packed = packDocument(raw);
    if (unpackDocument(packed) !== raw) throw new Error(`Файл ${id} после сжатия читается иначе; остановлено, он не изменён.`);
    if (!dryRun && !store.run('UPDATE workspaces SET document=?,size=? WHERE id=? AND revision=? AND typeof(document)=?',
      undo ? raw : packed, undo ? null : bytes, id, row.revision, from).changes) { result.skipped++; continue; }
    result.files++; result.before += undo ? packed.length : bytes; result.after += undo ? bytes : packed.length;
    if (result.files % 250 === 0) onProgress(result);
    if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
  }
  return result;
}
