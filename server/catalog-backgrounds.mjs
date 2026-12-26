import { spawn } from 'node:child_process';
import { setPriority } from 'node:os';
import { mkdirSync, renameSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { digest, equal, fail } from './catalog-store.mjs';
import { BACKGROUND_LIMITS, COVER_FRAME, backgroundMeta } from '../scripts/background-document.mjs';
import { MENU_SIZES } from '../scripts/menu-background.mjs';
import { videoFingerprint } from './similarity.mjs';
import { COPY } from '../scripts/similarity.mjs';

// Shared menu backgrounds (the workshop's «Фоны»). Like player arts: anyone may send one (ALTCHA, daily
// limits), a moderator approves it on the site or in the Telegram topic, only approved ones are
// listed. The files live next to the database (not in a release folder): <id>.webm as uploaded
// after ffprobe confirms a VP8/VP9 WebM of the stated screen size, <id>.jpg re-encoded here.
export const backgroundKey = (id) => `bg:${id}`;
const FILTERS = { pending: "status='pending'", reports: "status='approved' AND EXISTS(SELECT 1 FROM background_reports WHERE background=backgrounds.id AND resolved=0)",
  approved: "status='approved'", hidden: "status IN ('hidden','rejected')" };
const LIKES = '(SELECT count(*) FROM background_likes WHERE background=backgrounds.id)';

function ffprobe(args, path) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'matroska', ...args, path], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = ''; const timer = setTimeout(() => child.kill('SIGKILL'), 20_000);
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve(out) : reject(new Error('ffprobe')); });
  });
}
// Streams and duration; a WebM written without seeking has no duration in its header, then the
// last frame's end tells it.
async function probe(path) {
  const info = JSON.parse(await ffprobe(['-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json'], path));
  if (!(Number(info.format?.duration) > 0)) {
    const ends = (await ffprobe(['-select_streams', 'v:0', '-show_entries', 'packet=pts_time,duration_time', '-of', 'csv=p=0'], path))
      .trim().split('\n').map((line) => line.split(',').map(Number)).map(([pts, duration]) => pts + (duration || 0)).filter(Number.isFinite);
    info.format = { ...info.format, duration: ends.length ? Math.max(...ends) : 0 };
  }
  return info;
}

// A still picture made into a video (2026-10-16: «запретить в мастерскую публиковать картинки для
// фонов»): the builder turns a picture into 10 s of one frame. Every quarter of a second is compared,
// at 640×360 in colour, with the first frame. Measured on the gallery on 2026-10-16: a picture differs
// from itself by 2–4 levels at most (the encoder's noise); rain, hair in the wind or one small sprite
// change hundreds of pixels by more than 8 levels in some colour. So: fewer than 0.01% of the pixels (23) past 8
// levels in every frame — a still. If ffmpeg fails, it is not a no.
export const STILL = Object.freeze({ width: 640, height: 360, fps: 4, level: 8, share: 0.0001 });
export function stillVideo(path) {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-protocol_whitelist', 'file', '-i', path, '-an',
      '-vf', `scale=${STILL.width}:${STILL.height},fps=${STILL.fps},format=rgb24`, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
    try { setPriority(child.pid, 10); } catch { /* As it is. */ }
    const pixels = STILL.width * STILL.height, size = pixels * 3, limit = Math.ceil(pixels * STILL.share);
    let first = null, buffered = Buffer.alloc(0), moving = false;
    child.stdout.on('data', (chunk) => {
      if (moving) return;
      buffered = Buffer.concat([buffered, chunk]);
      while (buffered.length >= size && !moving) {
        const frame = buffered.subarray(0, size);
        if (!first) first = Buffer.from(frame);
        else {
          let changed = 0;
          for (let i = 0; i < size && changed <= limit; i += 3)
            if (Math.abs(frame[i] - first[i]) > STILL.level || Math.abs(frame[i + 1] - first[i + 1]) > STILL.level || Math.abs(frame[i + 2] - first[i + 2]) > STILL.level) changed++;
          moving = changed > limit;
        }
        buffered = buffered.subarray(size);
      }
      if (moving) child.kill('SIGKILL');
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 60_000);
    child.on('error', () => { clearTimeout(timer); resolve(false); });
    child.on('close', (code) => { clearTimeout(timer); resolve(!moving && code === 0 && !!first); });
  });
}

// A light copy for the workshop card's hover (asked for on 2026-10-04: the full 1080p video was
// downloaded on every hover, 95% of the site's traffic): 640 px wide, 24 fps, its first 15 seconds,
// VP9 at a low quality — about 0.3–0.7 MB instead of 2–14 MB, enough for a 320 px card on a 2× screen.
// <id>.preview.webm, made after a submission and, for the ones sent before, by previewMissing at the
// API's start, one at a time and at a low priority; until it exists the card plays the full video
// (`preview` in the list, view()).
export const PREVIEW = Object.freeze({ width: 640, fps: 24, seconds: 15, crf: 40, speed: 4 });
// Behind a profile's head (2026-12-26, server/profiles.mjs `cover`) plays the uploaded video itself, so it moves and is
// sharp at once. One over `over` bytes gets a lighter copy of the same size (1080p, about 0.2 MB a second), made once it stands in
// a profile and played when ready. The first frame at the full size comes before the video: the poster is only 640 px wide.
export const COVER = Object.freeze({ width: 1920, fps: 30, seconds: BACKGROUND_LIMITS.seconds, crf: 34, speed: 6, over: 6_000_000 });
const ffmpeg = (args, limit = 180_000) => new Promise((resolve, reject) => {
  const child = spawn('ffmpeg', ['-v', 'error', '-y', '-protocol_whitelist', 'file', ...args], { stdio: 'ignore' });
  try { setPriority(child.pid, 15); } catch { /* As it is. */ }
  const timer = setTimeout(() => child.kill('SIGKILL'), limit);
  child.on('error', (error) => { clearTimeout(timer); reject(error); });
  child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error('ffmpeg')); });
});
const encodeCopy = (source, target, copy) => ffmpeg(['-i', source, '-an', '-t', String(copy.seconds),
  '-vf', `scale=${copy.width}:-2:flags=lanczos,fps=${copy.fps}`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(copy.crf),
  '-deadline', 'good', '-cpu-used', String(copy.speed), '-row-mt', '1', '-tile-columns', '2', '-threads', '3', '-g', String(copy.fps * 2), '-f', 'webm', target], 400_000);

export class CatalogBackgrounds {
  constructor(store, { dir, origin = 'https://gridstudio.me' }) {
    this.store = store; this.dir = dir; this.origin = origin;
    store.similarity.onMatched = (id) => this.refuseCopy(id);
    mkdirSync(dir, { recursive: true });
    store.db.exec(`CREATE TABLE IF NOT EXISTS backgrounds(
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, author TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]',
      aspect TEXT NOT NULL, seconds REAL NOT NULL, bytes INTEGER NOT NULL, hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', reason TEXT NOT NULL DEFAULT '',
      account TEXT, browser TEXT NOT NULL, ip TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS backgrounds_status ON backgrounds(status, updated);
      -- Likes from Telegram accounts and reports from browsers, as for grids (catalog-store.mjs).
      CREATE TABLE IF NOT EXISTS background_likes(background INTEGER NOT NULL, account TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(background, account));
      CREATE TABLE IF NOT EXISTS background_reports(id INTEGER PRIMARY KEY AUTOINCREMENT, background INTEGER NOT NULL, browser TEXT NOT NULL, reason TEXT NOT NULL,
        created INTEGER NOT NULL, resolved INTEGER NOT NULL DEFAULT 0);
      CREATE UNIQUE INDEX IF NOT EXISTS one_background_report ON background_reports(background, browser) WHERE resolved=0;`);
    // Before 1.6 a background had one category; it becomes its only tag («Другое» — none). The API
    // and the bot may start together: the check is repeated under the write lock.
    const tagged = () => store.all('PRAGMA table_info(backgrounds)').some((column) => column.name === 'tags');
    if (!tagged()) store.tx(() => { if (!tagged()) store.db.exec(`
      ALTER TABLE backgrounds ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
      UPDATE backgrounds SET tags=json_array(category) WHERE category<>'Другое';
      ALTER TABLE backgrounds DROP COLUMN category;`); });
    // «Оригинал / по мотивам» of a signed-in author's background (scripts/background-document.mjs).
    if (!store.all('PRAGMA table_info(backgrounds)').some((column) => column.name === 'credit')) store.run("ALTER TABLE backgrounds ADD COLUMN credit TEXT NOT NULL DEFAULT ''");
    // Own backgrounds cannot be liked any more (like()); earlier self-likes go, as for grids.
    store.removeSelfLikes('background_likes', 'background', 'backgrounds', backgroundKey('*'));
  }
  get(id) { return this.store.get('SELECT * FROM backgrounds WHERE id=?', id); }
  card(id, account = null) { return this.view(this.get(id), account); }
  // Backgrounds without a fingerprint — sent before them (2026-10-02) or before the second kind
  // (2026-10-03) — get theirs, one by one: a few seconds of ffmpeg each, then the comparison with the rest.
  async fingerprintMissing(limit = 500) {
    const rows = this.store.all(`SELECT id, seconds FROM backgrounds WHERE status IN ('pending','approved')
      AND NOT EXISTS(SELECT 1 FROM fingerprints f WHERE f.kind='background' AND f.id=backgrounds.id) ORDER BY id LIMIT ?`, limit);
    for (const row of rows) {
      const video = this.file(row.id, 'video');
      if (!existsSync(video)) continue;
      try { await this.store.similarity.saveBackground(row.id, await videoFingerprint(video)); } catch { /* Tried again on the next start. */ }
    }
    return rows.length;
  }
  // A background just compared with the others (server/similarity.mjs matchBackground): a copy of somebody else's does not
  // reach the moderators. Its author hears why, as from a moderator; a moderator can return it from «Отклонённые».
  refuseCopy(id) {
    const row = this.get(id);
    if (row?.status !== 'pending') return false;
    const near = this.store.similarity.similarBackgrounds(row, 5);
    if (!near.length || near[0].score < COPY || near.some((one) => one.same)) return false;
    this.moderate(id, { action: 'reject', reason: `Такой фон уже есть в мастерской — ${this.origin}/customize?background=${near[0].id}` }, { actor: JSON.stringify({ id: '', name: 'Автооценка' }) });
    return true;
  }
  file(id, kind) { return join(this.dir, `${id}.${{ poster: 'jpg', preview: 'preview.webm', cover: 'wide.webm', still: 'wide.jpg' }[kind] || 'webm'}`); }
  // The hover copy (PREVIEW), queued: one ffmpeg at a time. true when made.
  preview(id) {
    const job = (this.previews || Promise.resolve()).then(() => this.makePreview(id));
    this.previews = job.catch(() => false);
    return this.previews;
  }
  async makePreview(id) {
    const source = this.file(id, 'video'), target = this.file(id, 'preview');
    if (!existsSync(source) || existsSync(target)) return false;
    const temp = join(this.dir, `preview-${id}-${process.pid}.webm`);
    try { await encodeCopy(source, temp, PREVIEW); renameSync(temp, target); return true; } catch { rmSync(temp, { force: true }); return false; }
  }
  // The two files behind a profile's head (COVER): the still at once, the video in the hover copies' queue. One that
  // could not be made is not tried again until the next start.
  cover(id) {
    this.covers ||= new Map();
    if (!this.covers.has(id)) this.covers.set(id, this.makeStill(id).then((still) => {
      this.previews = (this.previews || Promise.resolve()).then(() => this.makeCover(id)).catch(() => false);
      return still;
    }));
    return this.covers.get(id);
  }
  async makeStill(id) {
    const source = this.file(id, 'video'), target = this.file(id, 'still'), temp = join(this.dir, `still-${id}-${process.pid}.jpg`);
    if (!existsSync(source) || existsSync(target)) return existsSync(target);
    try { await ffmpeg(['-i', source, '-frames:v', '1', '-q:v', '2', '-f', 'image2', '-update', '1', temp], 20_000); renameSync(temp, target); return true; } catch { rmSync(temp, { force: true }); return false; }
  }
  async makeCover(id) {
    const source = this.file(id, 'video'), target = this.file(id, 'cover'), temp = join(this.dir, `wide-${id}-${process.pid}.webm`);
    if (!existsSync(source) || existsSync(target) || statSync(source).size <= COVER.over) return existsSync(target);
    try { await encodeCopy(source, temp, COVER); renameSync(temp, target); return true; } catch { rmSync(temp, { force: true }); return false; }
  }
  // What stands behind an account's profile: the background its owner chose; without a choice their own most liked one;
  // null — a plain strip. Only an approved one and none 18+: hidden later, it leaves the profile by itself.
  // `frame`: how its owner placed it — { x, y } in % as CSS object-position, `zoom` from 1.
  coverRow({ account, cover }) {
    return cover === null || cover === undefined
      ? this.store.get(`SELECT * FROM backgrounds WHERE account=? AND status='approved' AND tags NOT LIKE '%"18+"%' ORDER BY ${LIKES} DESC, id DESC LIMIT 1`, account)
      : this.store.get(`SELECT * FROM backgrounds WHERE id=? AND status='approved' AND tags NOT LIKE '%"18+"%'`, cover);
  }
  // Its first picture and place alone, for a card of the author («Подписки»): nothing is made for it.
  coverPicture(profile) {
    const row = this.coverRow(profile), [placed, ...at] = String(profile.cover_frame || '').split(' ').map(Number);
    if (!row) return null;
    const still = this.version(row.id, 'still');
    return { id: row.id, file: still ? `cover.jpg?v=${still}` : 'poster.jpg', frame: placed === row.id ? { x: at[0], y: at[1], zoom: at[2] } : { ...COVER_FRAME } };
  }
  profileCover(profile) {
    const row = this.coverRow(profile), frame = profile.cover_frame;
    if (!row) return null;
    const still = this.version(row.id, 'still'), light = this.version(row.id, 'cover'), heavy = row.bytes > COVER.over, [placed, ...at] = String(frame || '').split(' ').map(Number);
    if (!still || (heavy && !light)) this.cover(row.id);
    const creator = row.account ? this.store.profiles.creator(row.account) : null;
    return { id: row.id, title: row.title, author: creator?.name || row.author, creator: creator?.key || '', still: still && `cover.jpg?v=${still}`,
      video: light ? `cover.webm?v=${light}` : this.version(row.id, 'video') && 'video.webm', frame: placed === row.id ? { x: at[0], y: at[1], zoom: at[2] } : { ...COVER_FRAME } };
  }
  // The hover copies of the backgrounds sent before them (2026-10-04), approved ones first.
  async previewMissing(limit = 2000) {
    const rows = this.store.all("SELECT id FROM backgrounds WHERE status IN ('approved','pending') ORDER BY status='approved' DESC, id DESC LIMIT ?", limit)
      .filter((row) => !existsSync(this.file(row.id, 'preview')));
    let made = 0;
    for (const row of rows) if (await this.preview(row.id)) made++;
    return made;
  }
  // Checks and quotas before anything is written; files first, then the row, so a row always has files.
  async submit(input, poster, video, identity, account = null) {
    const meta = backgroundMeta(input), store = this.store, limits = BACKGROUND_LIMITS;
    if (video.length > limits.video) fail(413, `Видео больше ${limits.video / 1_000_000} МБ.`);
    if (poster.length > limits.poster) fail(413, 'Обложка слишком большая.');
    if (!(video[0] === 0x1a && video[1] === 0x45 && video[2] === 0xdf && video[3] === 0xa3)) fail(415, 'Нужен WebM, собранный на этой странице.');
    const hash = digest(Buffer.from(video.buffer, video.byteOffset, video.byteLength));
    const guard = () => {
      if (store.paused()) fail(503, 'Приём временно приостановлен. Мастерская и редактор доступны.');
      for (const key of [identity.browser, identity.ip]) if (store.get('SELECT key FROM blocks WHERE key=? AND until_at>?', key, store.now())) fail(403, 'Отправка с этого источника временно ограничена.');
      store.allowed(account);
      const same = store.get("SELECT status FROM backgrounds WHERE hash=? AND status IN ('pending','approved')", hash);
      if (same) fail(409, same.status === 'approved' ? 'Этот фон уже есть в галерее.' : 'Такой фон уже ждёт проверки.');
      if (store.get("SELECT count(*) n FROM backgrounds WHERE status='pending'").n >= limits.pending) fail(503, 'Очередь проверки фонов заполнена. Попробуй позже.');
      if (store.get("SELECT coalesce(sum(bytes),0) n FROM backgrounds WHERE status IN ('pending','approved')").n + video.length > limits.storage) fail(503, 'Галерея фонов заполнена. Попробуй позже.');
    };
    guard();
    // The upload must be what this page makes: one VP8/VP9 video track of the stated size, no sound.
    const temp = join(this.dir, `upload-${hash.slice(0, 16)}.webm`);
    writeFileSync(temp, video);
    let info;
    try { info = await probe(temp); } catch { rmSync(temp, { force: true }); fail(415, 'Видео не читается. Собери фон на этой странице заново.'); }
    const streams = info.streams || [], picture = streams.find((stream) => stream.codec_type === 'video'), [width, height] = MENU_SIZES[meta.aspect];
    const seconds = Number(info.format?.duration) || 0;
    const problem = !picture || streams.length !== 1 ? 'В файле должен быть один видеопоток без звука.'
      : !['vp8', 'vp9'].includes(picture.codec_name) ? 'Нужен WebM VP8 или VP9.'
      : picture.width !== width || picture.height !== height ? `Размер видео ${picture.width}×${picture.height}, а для ${meta.aspect} нужен ${width}×${height}.`
      : !(seconds > 0 && seconds <= limits.seconds) ? `Длина видео ${seconds.toFixed(1)} с, можно до ${limits.seconds - 1} с.` : '';
    if (problem) { rmSync(temp, { force: true }); fail(415, problem); }
    if (await stillVideo(temp)) { rmSync(temp, { force: true }); fail(415, 'Картинки в мастерскую не публикуем: нужен движущийся фон — GIF или видео.'); }
    // The poster is redrawn, so only pixels are kept.
    let jpeg;
    try {
      const image = await loadImage(Buffer.from(poster.buffer, poster.byteOffset, poster.byteLength));
      const w = 640, h = Math.round(640 * height / width), canvas = createCanvas(w, h);
      canvas.getContext('2d').drawImage(image, 0, 0, w, h);
      jpeg = await canvas.encode('jpeg', 82);
    } catch { rmSync(temp, { force: true }); fail(415, 'Обложка не читается.'); }
    // Its fingerprint for near copies (server/similarity.mjs); a background without one is only not compared.
    const prints = await videoFingerprint(temp).catch(() => null);
    const now = store.now();
    return store.tx(() => {
      guard();
      if (store.trusted(account)) { /* No account budget; the network cap below still applies. */ }
      else if (account) store.rate(`bg-account:${account}`, limits.accountDaily, 86_400_000, { message: `После входа можно отправить ${limits.accountDaily} фонов за 24 часа.`, code: 'background_account_limit' });
      else store.rate(`bg:${identity.browser}`, limits.daily, 86_400_000, { message: `Без входа можно отправить ${limits.daily} фона за 24 часа. После входа — до ${limits.accountDaily}.`, code: 'background_guest_limit' });
      store.rate(`bg-ip:${identity.ip}`, limits.networkDaily, 86_400_000, { message: 'Достигнут общий лимит отправки фонов из этой сети за 24 часа.', code: 'background_network_limit' });
      // A signed-in author is their profile (server/profiles.mjs): no signature, only «по мотивам».
      const { lastInsertRowid } = store.run('INSERT INTO backgrounds(title,author,credit,tags,aspect,seconds,bytes,hash,account,browser,ip,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        meta.title, account ? '' : meta.author, meta.credit, JSON.stringify(meta.tags), meta.aspect, Math.round(seconds * 10) / 10, video.length, hash, account, identity.browser, identity.ip, now, now);
      const id = Number(lastInsertRowid);
      writeFileSync(this.file(id, 'poster'), jpeg);
      renameSync(temp, this.file(id, 'video'));  // the very bytes ffprobe checked
      // Compared with the other backgrounds after this answer (server/similarity.mjs queueMatches).
      if (prints) store.similarity.saveBackground(id, prints).catch(() => {});
      // Its hover copy, after this answer.
      setImmediate(() => this.preview(id));
      store.audit(backgroundKey(id), 'background-submit');
      return { id, status: 'pending', token: this.token(id) };
    });
  }
  // liked and mine are the viewer's (the like button is off on their own background); the answers are never cached.
  view(row, account = null) {
    // A signed-in author's background shows their profile; an old signature of theirs stays private.
    return { id: row.id, title: row.title, author: row.account ? '' : row.author, credit: row.credit || '', ...(row.account ? { creator: this.store.profiles.creator(row.account) } : {}),
      tags: JSON.parse(row.tags), aspect: row.aspect, seconds: row.seconds, bytes: row.bytes, updated: row.updated,
      likes: this.store.get('SELECT count(*) n FROM background_likes WHERE background=?', row.id).n, downloads: this.store.downloads('background', row.id), comments: this.store.commentCount('background', row.id),
      liked: !!(account && this.store.get('SELECT 1 FROM background_likes WHERE background=? AND account=?', row.id, account)), mine: !!(account && row.account === account),
      preview: this.previewVersion(row.id) };
  }
  // The hover copy's version for its address (preview.webm?v=…), null until it is made: the card plays the
  // full video until then, and no cache keeps a stand-in under the copy's address.
  previewVersion(id) { return this.version(id, 'preview'); }
  version(id, kind) { try { return Math.floor(statSync(this.file(id, kind)).mtimeMs).toString(36); } catch { return null; } }
  // The author's key to the moderation result of one submission (no account needed): derived from
  // the id, so nothing more is stored. The studio card keeps it (docs/customize.md).
  token(id) { return this.store.identity('background-status', String(id)).slice(0, 32); }
  status(id, token) {
    const row = this.get(id);
    if (!row || typeof token !== 'string' || !equal(token, this.token(id))) fail(404, 'Фон не найден.');
    return { id, status: row.status, reason: row.status === 'rejected' || row.status === 'hidden' ? row.reason : '' };
  }
  item(id, account = null) {
    const row = this.get(id);
    if (!row || row.status !== 'approved') fail(404, 'Фон не найден.');
    return this.view(row, account);
  }
  like(id, account, liked) {
    if (!account) fail(401, 'Войди, чтобы поставить лайк.');
    return this.store.tx(() => {
      if (this.item(id, account).mine && liked) fail(403, 'Свою работу лайкнуть нельзя.');
      if (liked) this.store.run('INSERT OR IGNORE INTO background_likes VALUES(?,?,?)', id, account, this.store.now());
      else this.store.run('DELETE FROM background_likes WHERE background=? AND account=?', id, account);
      return { likes: this.store.get('SELECT count(*) n FROM background_likes WHERE background=?', id).n, liked };
    });
  }
  // One open report per browser and background; moderators see them in the Telegram topic and on the site.
  report(id, identity, reason) {
    this.item(id);
    return this.store.tx(() => {
      this.store.rate(`report:${identity.browser}`, 5, 86_400_000); this.store.rate(`report-ip:${identity.ip}`, 100, 86_400_000);
      this.store.run('INSERT OR IGNORE INTO background_reports(background,browser,reason,created) VALUES(?,?,?,?)', id, identity.browser, reason, this.store.now());
      return { reported: true };
    });
  }
  // The public gallery: approved only, newest or most liked first; search and tags as for grids
  // (CatalogStore.list), and the screen a background is made for (MENU_SIZES). `aspects`: how many
  // there are for every screen with this search and tag, for the filter.
  list({ query = '', tag = '', aspect = '', page = 0, popular = false, account = null } = {}) {
    const clauses = ["status='approved'"], args = [];
    if (query) {
      // The title, a guest's signature or a signed-in author's nickname.
      const q = `%${query.toLowerCase().replace(/[!%_]/g, (c) => `!${c}`)}%`, accounts = this.store.profiles.matching(query);
      clauses.push(`(unicode_lower(title) LIKE ? ESCAPE '!' OR (account IS NULL AND unicode_lower(author) LIKE ? ESCAPE '!')${accounts.length ? ` OR account IN (${accounts.map(() => '?').join(',')})` : ''})`);
      args.push(q, q, ...accounts);
    }
    if (tag) { clauses.push('EXISTS (SELECT 1 FROM json_each(tags) WHERE value=?)'); args.push(tag); }
    const aspects = Object.fromEntries(this.store.all(`SELECT aspect, count(*) n FROM backgrounds WHERE ${clauses.join(' AND ')} GROUP BY aspect`, ...args).map((row) => [row.aspect, row.n]));
    if (aspect) { clauses.push('aspect=?'); args.push(aspect); }
    const where = clauses.join(' AND ');
    const total = this.store.get(`SELECT count(*) n FROM backgrounds WHERE ${where}`, ...args).n;
    // 'week': by the likes of the last seven days first, as the grids (server/catalog-store.mjs list).
    // 'downloads': all-time downloads (2026-10-16). Symbols mean nothing for a background: likes.
    const order = {
      week: `(SELECT count(*) FROM background_likes WHERE background=backgrounds.id AND created>=${Math.floor(this.store.now() - 7 * 86_400_000)}) DESC, ${LIKES} DESC, `,
      downloads: "(SELECT count(*) FROM downloads WHERE kind='background' AND item=CAST(backgrounds.id AS TEXT)) DESC, "
    }[popular] ?? (popular ? `${LIKES} DESC, ` : '');
    const items = this.store.all(`SELECT * FROM backgrounds WHERE ${where} ORDER BY ${order}updated DESC, id DESC LIMIT 24 OFFSET ?`, ...args, page * 24).map((row) => this.view(row, account));
    return { items, total, aspects };
  }
  // Under a background's page, as under a grid's (CatalogStore.around): the author's four most liked others and four similar
  // ones by tags, none 18+; `total`: how many the author has.
  around(id, account = null) {
    const row = this.get(id);
    if (row?.status !== 'approved') fail(404, 'Фон не найден.');
    const clean = `status='approved' AND id<>? AND tags NOT LIKE '%"18+"%'`, tags = JSON.parse(row.tags).filter((tag) => tag !== '18+');
    const same = tags.length ? `(SELECT count(*) FROM json_each(tags) WHERE value IN (${tags.map(() => '?').join(',')}))` : '(SELECT 0)'; // Not a bare 0: SQLite takes it for a column's number and fails.
    const own = row.account ? this.store.all(`SELECT * FROM backgrounds WHERE ${clean} AND account=? ORDER BY ${LIKES} DESC, id DESC LIMIT 4`, id, row.account) : [];
    const near = this.store.all(`SELECT * FROM backgrounds WHERE ${clean} AND account IS NOT ? ORDER BY ${same} DESC, ${LIKES} DESC, id LIMIT 24`, id, row.account || '', ...tags);
    const start = near.length ? (id * 7) % near.length : 0, similar = [...near.slice(start), ...near.slice(0, start)].slice(0, 4);
    return { own: own.map((one) => this.view(one, account)), similar: similar.map((one) => this.view(one, account)),
      total: row.account ? this.store.get("SELECT count(*) n FROM backgrounds WHERE account=? AND status='approved'", row.account).n : 0 };
  }
  // The newest approved backgrounds of these authors («Подписки»).
  newestOf(authors, limit) {
    return authors.length ? this.store.all(`SELECT id, title, tags, created FROM backgrounds WHERE account IN (${authors.map(() => '?').join(',')}) AND status='approved' ORDER BY created DESC, id DESC LIMIT ?`, ...authors, limit)
      .map((row) => ({ ...row, kind: 'backgrounds', tags: JSON.parse(row.tags) })) : [];
  }
  // The approved backgrounds an account liked, the latest like first.
  liked(account, limit = 200) {
    return this.store.all(`SELECT b.* FROM background_likes l JOIN backgrounds b ON b.id=l.background WHERE l.account=? AND b.status='approved'
      ORDER BY l.created DESC, b.id DESC LIMIT ?`, account, limit).map((row) => this.view(row, account));
  }
  // A file may be read when it is approved, or by an admin.
  // Approved files are public; the others only for admins and the author's Telegram account.
  media(id, kind, admin = false, account = null) {
    const row = this.get(id);
    if (!row || (row.status !== 'approved' && !admin && !(account && row.account === account))) fail(404, 'Фон не найден.');
    const path = this.file(id, kind);
    if (!existsSync(path)) fail(404, 'Файл фона не найден.');
    const stat = statSync(path);
    return { path, size: stat.size, mtime: stat.mtimeMs, public: row.status === 'approved' };
  }
  // The author's own backgrounds on their Telegram account, every status (the workshop's «Мои публикации»).
  mine(account) {
    return this.store.all("SELECT * FROM backgrounds WHERE account=? AND status IN ('pending','approved','rejected','hidden') ORDER BY created DESC, id DESC LIMIT 200", account)
      .map((row) => ({ ...this.view(row, account), status: row.status, reason: row.status === 'rejected' || row.status === 'hidden' ? row.reason : '', created: row.created }));
  }
  // The admin queue; `search` finds a title or an author in it, as the gallery's search does (tab counts stay whole).
  moderation(filter = 'pending', page = 0, search = '') {
    const store = this.store, creators = search ? store.profiles.matching(search) : [];
    const match = search ? ` AND (unicode_lower(title) LIKE ? ESCAPE '!' OR unicode_lower(author) LIKE ? ESCAPE '!'${creators.length ? ` OR account IN (${creators.map(() => '?').join(',')})` : ''})` : '';
    const args = search ? [...Array(2).fill(`%${search.toLowerCase().replace(/[!%_]/g, (c) => `!${c}`)}%`), ...creators] : [];
    const where = (FILTERS[filter] || FILTERS.pending) + match;
    const counts = Object.fromEntries(Object.entries(FILTERS).map(([key, sql]) => [key, store.get(`SELECT count(*) n FROM backgrounds WHERE ${sql}`).n]));
    const total = search ? store.get(`SELECT count(*) n FROM backgrounds WHERE ${where}`, ...args).n : counts[filter in FILTERS ? filter : 'pending'];
    const items = store.all(`SELECT * FROM backgrounds WHERE ${where} ORDER BY ${filter === 'pending' ? 'id' : 'updated DESC, id DESC'} LIMIT 20 OFFSET ?`, ...args, page * 20)
      .map((row) => {
        const reports = store.all('SELECT id,reason,created FROM background_reports WHERE background=? AND resolved=0 ORDER BY id', row.id);
        return { ...this.view(row), status: row.status, reason: row.reason, created: row.created, linked: !!row.account, related: store.get('SELECT count(*) n FROM backgrounds WHERE browser=?', row.browser).n,
          reports, similar: row.status === 'pending' || reports.length ? store.similarity.similarBackgrounds(row) : [] };
      });
    return { items, total, counts, paused: store.paused() };
  }
  moderate(id, { action, reason = '', quiet = false, title, author, credit, tags }, { transaction = true, actor = null } = {}) {
    const store = this.store;
    const apply = () => {
      const row = this.get(id);
      if (!row) fail(404, 'Фон не найден.');
      const need = (...states) => { if (!states.includes(row.status)) fail(409, 'Фон уже проверен или изменён. Обнови список.'); };
      const set = (status, why = '') => store.run('UPDATE backgrounds SET status=?,reason=?,updated=? WHERE id=?', status, why, store.now(), id);
      if (action === 'approve') { need('pending'); set('approved'); store.notifyFollowers(row.account, `bg:${id}`); }
      else if (action === 'reject') { need('pending'); if (!reason) fail(400, 'Укажи причину отказа.'); set('rejected', reason); store.rejectNotice('background', id, row.account, quiet); }
      else if (action === 'recheck') {
        need('rejected');
        if (store.get("SELECT id FROM backgrounds WHERE hash=? AND status IN ('pending','approved') AND id<>?", row.hash, id)) fail(409, 'Такой же фон уже есть или ждёт проверки.');
        set('pending'); store.checkAgain('background', id, 'background', id);
      }
      else if (action === 'hide') { need('approved'); set('hidden', reason); store.run('UPDATE background_reports SET resolved=1 WHERE background=?', id); }
      else if (action === 'resolve') { need('approved'); store.run('UPDATE background_reports SET resolved=1 WHERE background=?', id); }
      else if (action === 'restore') {
        need('hidden', 'rejected');
        if (store.get("SELECT id FROM backgrounds WHERE hash=? AND status IN ('pending','approved') AND id<>?", row.hash, id)) fail(409, 'Такой же фон уже есть в галерее или ждёт проверки.');
        set('approved');
      } else if (action === 'edit') {
        need('pending', 'approved');
        const meta = backgroundMeta({ title, author: row.account ? '' : author ?? row.author, credit: credit ?? row.credit, tags, aspect: row.aspect });
        store.run('UPDATE backgrounds SET title=?,author=?,credit=?,tags=?,updated=? WHERE id=?', meta.title, meta.author, meta.credit, JSON.stringify(meta.tags), store.now(), id);
        store.audit(backgroundKey(id), action, actor);
        return { title: meta.title, author: meta.author, credit: meta.credit, tags: meta.tags };
      } else fail(400, 'Неизвестное действие.');
      store.audit(backgroundKey(id), action, actor, reason);
      return { id, status: this.get(id).status };
    };
    return transaction ? store.tx(apply) : apply();
  }
}
