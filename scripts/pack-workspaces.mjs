// Packs the «Студия» files in the catalog database (server/workspace-packing.mjs, docs/accounts-workspaces.md):
//   node scripts/pack-workspaces.mjs <catalog.sqlite> [--dry-run] [--undo] [--limit=N] [--pause=ms]
// Run it as the API's user, after a backup and only when the running version reads packed files. Safe to stop and start again.
// --undo makes everything plain JSON again: needed before going back to a version without packing.
import { DatabaseSync } from 'node:sqlite';
import { repackWorkspaces } from '../server/workspace-packing.mjs';

const [path, ...flags] = process.argv.slice(2), number = (name) => { const flag = flags.find((item) => item.startsWith(`--${name}=`)); return flag ? Number(flag.split('=')[1]) : undefined; };
if (!path || path.startsWith('--')) { console.error('Нужен путь к catalog.sqlite.'); process.exit(1); }
const dryRun = flags.includes('--dry-run'), db = new DatabaseSync(path, { readOnly: dryRun });
db.exec('PRAGMA busy_timeout=5000');
const store = { get: (sql, ...args) => db.prepare(sql).get(...args), all: (sql, ...args) => db.prepare(sql).all(...args), run: (sql, ...args) => db.prepare(sql).run(...args) };
const say = ({ files, skipped, before, after }) => console.log(`${files} файлов: ${(before / 1e6).toFixed(1)} → ${(after / 1e6).toFixed(1)} МБ${skipped ? `, пропущено ${skipped}` : ''}`);
if (!dryRun && !store.all('PRAGMA table_info(workspaces)').some((column) => column.name === 'size')) { console.error('Эта база ещё не открывалась версией со сжатием.'); process.exit(1); }
say(await repackWorkspaces(store, { dryRun, undo: flags.includes('--undo'), limit: number('limit'), pause: number('pause'), onProgress: say }));
db.close();
