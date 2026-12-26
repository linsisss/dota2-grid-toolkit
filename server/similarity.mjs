import { spawn } from 'node:child_process';
import { setImmediate as breathe, setTimeout as pause } from 'node:timers/promises';
import { BACKGROUND_FRAMES, BACKGROUND_SIMILAR, COPY, COPY_PARTS, FRAME_H, FRAME_W, GRID_SIMILAR, backgroundFingerprint, backgroundFrame, backgroundSimilarity,
  GLYPHS_SIMILAR, MAP_SIMILAR, gridMap, gridPoints, gridSignature, gridSimilarity, glyphSimilarity, mapSimilarity, pointSimilarity, prepareBackground } from '../scripts/similarity.mjs';
import { DOTA } from '../scripts/dota-rendering.mjs';
import { lineAdvances } from './catalog-preview.mjs';

// Near copies for the moderators (scripts/similarity.mjs has the measures): the fingerprints of grid
// versions and of menu backgrounds, kept in the catalog database (made when a version or a background
// arrives; older ones are made when first needed — grids — or by fingerprintMissing — backgrounds),
// and the published works and backgrounds that look like the one being checked. Comparing backgrounds
// takes a few milliseconds a pair, so a new fingerprint is compared with all the others once, in the
// background, and the pairs that look alike are kept in background_matches.
export class Similarity {
  constructor(store) {
    this.store = store; this.grids = new Map(); this.maps = new Map(); this.scores = new Map();
    this.matching = Promise.resolve();
    store.db.exec(`CREATE TABLE IF NOT EXISTS fingerprints(kind TEXT NOT NULL, id INTEGER NOT NULL, sig TEXT NOT NULL, PRIMARY KEY(kind, id));
      CREATE TABLE IF NOT EXISTS background_matches(background INTEGER NOT NULL, other INTEGER NOT NULL, score REAL NOT NULL, PRIMARY KEY(background, other));`);
    // Versions replaced or deleted since: their fingerprints go. Background fingerprints of the first
    // kind (a JSON list of hashes, before 2026-10-03) too: fingerprintMissing makes them anew.
    store.run("DELETE FROM fingerprints WHERE kind IN ('grid','grid-marks') AND id NOT IN (SELECT id FROM revisions)");
    store.run("DELETE FROM fingerprints WHERE kind='grid-map'");  // without the glyphs, a few hours on dev
    store.run("DELETE FROM fingerprints WHERE kind='background' AND sig NOT LIKE '{%'");
  }
  save(kind, id, sig) { this.store.run('INSERT OR REPLACE INTO fingerprints(kind,id,sig) VALUES(?,?,?)', kind, id, sig); }
  // ——— Grids: a version's signature (cached; made from its stored grid the first time).
  rememberGrid(revision, grid) {
    const sig = gridSignature(grid);
    this.save('grid', revision, sig); this.grids.set(revision, sig);
    this.rememberMap(revision, pointsOf(grid));
    return sig;
  }
  rememberMap(revision, points) {
    const map = gridMap(points);
    this.save('grid-marks', revision, Buffer.from(map).toString('base64')); this.maps.set(revision, map);
    return map;
  }
  // Where the glyphs of a version stand (gridMap); null while an older one has none (mapMissing).
  map(revision) {
    if (this.maps.has(revision)) return this.maps.get(revision);
    const row = this.store.get("SELECT sig FROM fingerprints WHERE kind='grid-marks' AND id=?", revision);
    if (!row) return null;
    const map = new Uint8Array(Buffer.from(row.sig, 'base64')); this.maps.set(revision, map);
    return map;
  }
  points(revision) { const stored = this.store.get('SELECT grid FROM revisions WHERE id=?', revision); return stored ? pointsOf(JSON.parse(stored.grid)) : []; }
  // The maps of the grids published before them, one at a time with a rest after each: nobody waits for this.
  async mapMissing(rest = 30) {
    let made = 0;
    for (const { id } of this.store.all(`SELECT w.public_revision id FROM works w WHERE w.state='active' AND w.public_revision IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM fingerprints f WHERE f.kind='grid-marks' AND f.id=w.public_revision)`)) {
      const points = this.points(id);
      if (points.length) { this.rememberMap(id, points); made++; }
      await pause(rest);
    }
    return made;
  }
  // Every row with its score, those worth naming, closest first: by the categories, and glyph by glyph with the few whose
  // glyphs stand alike. `points()`: this grid's, made only when there is somebody to compare with; `revision`: it is stored.
  closest(rows, { sig, map, points, revision = 0 }, limit) {
    const scored = rows.map((row) => { const other = map && this.map(row.revision); return { row, score: gridSimilarity(sig, this.grid(row.revision)), alike: other ? mapSimilarity(map, other) : 0, glyphs: other ? glyphSimilarity(map, other) : 0 }; });
    const nearest = (kind, least) => scored.filter((one) => one[kind] >= least && one.score < 1).sort((a, b) => b[kind] - a[kind]).slice(0, COMPARED);
    let mine = null;
    for (const one of new Set([...nearest('alike', MAP_SIMILAR), ...nearest('glyphs', GLYPHS_SIMILAR)])) {
      const key = revision ? `${revision}:${one.row.revision}` : '';
      let score = key ? this.scores.get(key) : undefined;
      if (score === undefined) {
        score = pointSimilarity(mine ||= points(), this.points(one.row.revision));
        if (key) { if (this.scores.size > 5000) this.scores.clear(); this.scores.set(key, score); }
      }
      one.score = Math.max(one.score, score);
    }
    return scored.filter(({ score }) => score >= GRID_SIMILAR).sort((a, b) => b.score - a.score).slice(0, limit);
  }
  grid(revision) {
    if (this.grids.has(revision)) return this.grids.get(revision);
    const row = this.store.get("SELECT sig FROM fingerprints WHERE kind='grid' AND id=?", revision);
    if (row) { this.grids.set(revision, row.sig); return row.sig; }
    const stored = this.store.get('SELECT grid FROM revisions WHERE id=?', revision);
    return stored ? this.rememberGrid(revision, JSON.parse(stored.grid)) : '';
  }
  // The published works (other than `work`) that look like its version `revision`, closest first:
  // { work, revision, title, author, score, published, same } — `same`: the same browser or Telegram
  // account sent both (an author's own new version of an old grid, most likely).
  similarGrids(revision, work, limit = 3) {
    const mine = this.grid(revision);
    if (!mine) return [];
    const rows = this.store.all(`SELECT w.id work, w.browser, w.account, r.id revision, r.title, r.author, r.created FROM works w JOIN revisions r ON r.id=w.public_revision
      WHERE w.state='active' AND w.id<>?`, work.id);
    return this.closest(rows, { sig: mine, map: this.map(revision) || this.rememberMap(revision, this.points(revision)), points: () => this.points(revision), revision }, limit)
      .map(({ row, score }) => ({ work: row.work, revision: row.revision, title: row.title, author: row.account ? this.store.profiles.creator(row.account).name : row.author,
        score: Math.round(score * 100) / 100, published: row.created,
        same: row.browser === work.browser || (!!row.account && row.account === work.account) }));
  }
  // Before sending (src/catalog/SubmissionForm.jsx, asked for on 2026-10-03): the published works a grid
  // looks like, other than `work` (its own earlier version) and the sender's own — so an honest author
  // can say «по мотивам» before a moderator asks.
  // `copy`: so close that it is refused (COPY).
  similarToGrid(grid, { work = '', account = null, browser = '' } = {}, limit = 3) {
    const mine = gridSignature(grid), small = (grid.configs?.[0]?.categories.length || 0) < COPY_PARTS;
    if (!mine) return [];
    const rows = this.store.all(`SELECT w.id work, w.browser, w.account, r.id revision, r.title, r.author FROM works w JOIN revisions r ON r.id=w.public_revision
      WHERE w.state='active' AND w.id<>?`, work).filter((row) => !mineToo(row, account, browser));
    const points = pointsOf(grid);
    return this.closest(rows, { sig: mine, map: gridMap(points), points: () => points }, limit)
      .map(({ row, score }) => ({ work: row.work, title: row.title, author: row.account ? this.store.profiles.creator(row.account).name : row.author, ...scored(score), ...(small ? { copy: false } : {}) }));
  }
  // The same for a background before it is sent: `fingerprint` made by the page from its video
  // (scripts/similarity.mjs backgroundFingerprint), compared with the published backgrounds.
  async similarToBackground(fingerprint, { account = null, browser = '' } = {}, limit = 3) {
    const mine = prepareBackground(fingerprint);
    if (!mine) return [];
    const rows = this.store.all(`SELECT b.id, b.title, b.author, b.browser, b.account FROM backgrounds b JOIN fingerprints f ON f.kind='background' AND f.id=b.id WHERE b.status='approved'`)
      .filter((row) => !mineToo(row, account, browser)), found = [];
    for (const [n, row] of rows.entries()) {
      if (n % 4 === 3) await breathe();
      const score = backgroundSimilarity(mine, prepareBackground(this.background(row.id)));
      if (score >= BACKGROUND_SIMILAR) found.push({ id: row.id, title: row.title, author: row.account ? this.store.profiles.creator(row.account).name : row.author, ...scored(score) });
    }
    return found.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  // ——— Backgrounds: the frames (scripts/similarity.mjs backgroundFingerprint), stored as JSON with the
  // grey pixels in base64; saving one queues its comparison with every other background.
  saveBackground(id, fingerprint) {
    this.store.run("DELETE FROM fingerprints WHERE kind='background-matched' AND id=?", id);
    this.save('background', id, JSON.stringify({ v: 2, order: fingerprint.order, frames: fingerprint.frames.map((f) => ({ ...f, gray: Buffer.from(f.gray).toString('base64') })) }));
    return this.queueMatches(id);
  }
  background(id) {
    const row = this.store.get("SELECT sig FROM fingerprints WHERE kind='background' AND id=?", id);
    return row ? decode(row.sig) : null;
  }
  // The comparisons run one after another, never two at once; the promise resolves when this one is done.
  queueMatches(id) {
    this.matching = this.matching.catch(() => {}).then(() => this.matchBackground(id));
    return this.matching;
  }
  async matchBackground(id) {
    const mine = prepareBackground(this.background(id));
    if (!mine) return 0;
    const others = this.store.all("SELECT id FROM fingerprints WHERE kind='background' AND id<>?", id), found = [];
    for (const [n, { id: other }] of others.entries()) {
      if (n % 4 === 3) await breathe();  // other requests get their turn
      const score = backgroundSimilarity(mine, prepareBackground(this.background(other)));
      if (score >= MATCH_KEPT) found.push([other, Math.round(score * 100) / 100]);
    }
    this.store.tx(() => {
      this.store.run('DELETE FROM background_matches WHERE background=? OR other=?', id, id);
      for (const [other, score] of found) {
        this.store.run('INSERT OR REPLACE INTO background_matches(background,other,score) VALUES(?,?,?)', id, other, score);
        this.store.run('INSERT OR REPLACE INTO background_matches(background,other,score) VALUES(?,?,?)', other, id, score);
      }
      this.save('background-matched', id, '');
    });
    this.onMatched?.(id);
    return found.length;
  }
  // Whether a pending background's card may go to the moderators: its comparison is done (the card
  // names the near copies), it has no fingerprint at all, or two minutes have passed.
  backgroundReady(background) {
    const has = (kind) => !!this.store.get('SELECT 1 x FROM fingerprints WHERE kind=? AND id=?', kind, background.id);
    return !has('background') || has('background-matched') || this.store.now() - background.created > 120_000;
  }
  // The published backgrounds that look like this one, closest first: { id, title, author, score,
  // published, same } — `same`: the same browser or Telegram account sent both.
  similarBackgrounds(background, limit = 3) {
    return this.store.all(`SELECT b.id, b.title, b.author, b.browser, b.account, b.created, m.score FROM background_matches m JOIN backgrounds b ON b.id=m.other
      WHERE m.background=? AND m.score>=? AND b.status='approved' AND b.id<>? ORDER BY m.score DESC, b.id LIMIT ?`, background.id, BACKGROUND_SIMILAR, background.id, limit)
      .map((row) => ({ id: row.id, title: row.title, author: row.account ? this.store.profiles.creator(row.account).name : row.author,
        score: row.score, published: row.created, same: row.browser === background.browser || (!!row.account && row.account === background.account) }));
  }
}
const pointsOf = (grid) => gridPoints(grid, lineAdvances, DOTA.header);
// So many of the published grids are compared glyph by glyph at most.
const COMPARED = 3;
// The sender's own published work is no copy of somebody else's.
const mineToo = (row, account, browser) => (!!account && row.account === account) || (!!browser && row.browser === browser);
const scored = (score) => { const value = Math.round(score * 100) / 100; return { score: value, copy: value >= COPY }; };
// Pairs kept a little under the moderators' threshold, so a later change of it needs no new comparison.
const MATCH_KEPT = 0.3;
function decode(sig) {
  try {
    const value = JSON.parse(sig);
    if (value?.v !== 2) return null;
    return { order: value.order, frames: value.frames.map((f) => ({ ...f, gray: new Uint8Array(Buffer.from(f.gray, 'base64')) })) };
  } catch { return null; }
}

// A frame a second (at most BACKGROUND_FRAMES), FRAME_W × FRAME_H, read by ffmpeg → the fingerprint.
export function videoFingerprint(path) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-protocol_whitelist', 'file', '-i', path, '-vf', `fps=1,scale=${FRAME_W}:${FRAME_H}:flags=area,format=rgb24`,
      '-frames:v', String(BACKGROUND_FRAMES), '-f', 'rawvideo', 'pipe:1'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks = []; const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.on('error', (error) => { clearTimeout(timer); reject(error); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error('ffmpeg'));
      const raw = Buffer.concat(chunks), size = FRAME_W * FRAME_H * 3, frames = [];
      for (let at = 0; at + size <= raw.length; at += size) frames.push(backgroundFrame(raw.subarray(at, at + size)));
      if (!frames.length) return reject(new Error('ffmpeg: no frames'));
      resolve(backgroundFingerprint(frames));
    });
  });
}
