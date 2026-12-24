// «Мои герои» (src/MyHeroesDialog.jsx, 2026-12-24): the heroes one account plays on each position, with
// matches and wins, from STRATZ (the same key as the meta, server/hero-meta.mjs; never sent to browsers).
// The account comes from a Steam profile link or a friend code (server/steam-profile.mjs). Answers are kept
// in memory for an hour; nothing is written to the database.
import { MY_PERIODS } from '../scripts/hero-meta.mjs';
import { CatalogError } from './catalog-store.mjs';

const TTL = 3_600_000, KEEP = 500, ENDPOINT = 'https://api.stratz.com/graphql', DAYS = { quarter: 92, year: 365 };
const down = () => new CatalogError(502, 'STRATZ не отвечает. Попробуй позже.');
// Numbers only: the account id is checked before, so no text of the user's gets into the query. STRATZ
// counts ten matches unless `take` asks for more.
const query = (account, since) => `{ player(steamAccountId: ${account}) { steamAccount { isAnonymous } ${[1, 2, 3, 4, 5].map((n) =>
  `p${n}: heroesPerformance(take: 200, request: { positionIds: [POSITION_${n}], take: 20000${since ? `, startDateTime: ${since}` : ''} }) { heroId matchCount winCount }`).join(' ')} } }`;

export class MyHeroes {
  constructor({ token = '', fetch = globalThis.fetch, now = Date.now } = {}) {
    Object.assign(this, { token, fetch, now });
    this.cache = new Map();  // `account:period` → { at, value } or { pending }
  }
  // → { accountId, period, open: the match history is public, positions: [[{ id, wins, matches }] × 5] }
  async get(accountId, period) {
    if (!MY_PERIODS.includes(period)) throw new CatalogError(400, 'Неверный запрос.');
    if (!/^[1-9]\d{0,9}$/.test(String(accountId))) throw new CatalogError(400, 'Неверный запрос.');
    if (!this.token) throw new CatalogError(503, 'Герои по профилю пока недоступны.');
    const key = `${accountId}:${period}`, kept = this.cache.get(key);
    if (kept?.value && this.now() - kept.at < TTL) return kept.value;
    if (kept?.pending) return kept.pending;
    const pending = this.load(String(accountId), period).then((value) => { this.cache.delete(key); this.cache.set(key, { at: this.now(), value }); return value; },
      (error) => { this.cache.delete(key); throw error; });
    if (this.cache.size >= KEEP) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(key, { pending });
    return pending;
  }
  async load(accountId, period) {
    const since = DAYS[period] ? Math.floor(this.now() / 1000) - DAYS[period] * 86_400 : 0;
    let answer;
    try {
      const response = await this.fetch(ENDPOINT, { method: 'POST', signal: AbortSignal.timeout(20_000),
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', 'User-Agent': 'STRATZ_API' }, body: JSON.stringify({ query: query(accountId, since) }) });
      if (!response.ok) throw new Error(String(response.status));
      answer = await response.json();
    } catch { throw down(); }
    const player = answer?.data?.player;
    if (!player) throw down();
    if (!player.steamAccount) throw new CatalogError(404, 'STRATZ не знает этот аккаунт. Проверь, что с него играли в Dota 2.');
    const positions = [1, 2, 3, 4, 5].map((n) => (Array.isArray(player[`p${n}`]) ? player[`p${n}`] : []).filter((row) =>
      Number.isSafeInteger(row?.heroId) && row.heroId > 0 && Number.isSafeInteger(row.matchCount) && row.matchCount > 0 && Number.isSafeInteger(row.winCount) && row.winCount >= 0 && row.winCount <= row.matchCount)
      .map((row) => ({ id: row.heroId, wins: row.winCount, matches: row.matchCount })));
    return { accountId, period, open: player.steamAccount.isAnonymous !== true, positions };
  }
}
