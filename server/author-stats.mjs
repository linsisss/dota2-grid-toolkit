// «Статистика» on one's own creator profile (src/catalog/AuthorStats.jsx, 2026-12-24): how often each published
// grid, background and guide was downloaded and liked — in all, in the last 30 and 7 days — and the days of
// the last month together. Only for the account itself (GET /profile/stats). A download counts once a
// visitor a day and has been counted since 2026-10-03 (catalog-store.mjs downloads); a guide has none.
export const STATS_DAYS = 30;
const DAY = 86_400_000;

export function authorStats(store, account) {
  const id = String(account), today = Math.floor(store.now() / DAY), from = today - STATS_DAYS + 1, week = today - 6;
  const has = (name) => !!store.get('SELECT 1 x FROM sqlite_master WHERE name=?', name);
  const daily = Array.from({ length: STATS_DAYS }, (_, i) => ({ day: new Date((from + i) * DAY).toISOString().slice(0, 10), downloads: 0, likes: 0 }));
  const items = [];
  // rows: the works; downloads and likes: [{ item, day, n }] per day.
  const add = (kind, rows, downloads, likes) => {
    const made = new Map(rows.map((row) => [String(row.id), { kind, id: row.id, title: row.title, ...(row.revision ? { revision: row.revision } : {}), created: row.created,
      downloads: downloads ? { all: 0, month: 0, week: 0 } : null, likes: { all: 0, month: 0, week: 0 } }]));
    for (const [metric, list] of [['downloads', downloads || []], ['likes', likes]]) for (const row of list) {
      const item = made.get(String(row.item));
      if (!item) continue;
      item[metric].all += row.n;
      if (row.day >= from) { item[metric].month += row.n; if (daily[row.day - from]) daily[row.day - from][metric] += row.n; }
      if (row.day >= week) item[metric].week += row.n;
    }
    items.push(...made.values());
  };
  const likes = (table, item, works) => store.all(`SELECT ${item} item, CAST(created / ${DAY} AS INTEGER) day, count(*) n FROM ${table} WHERE ${item} IN (${works}) GROUP BY 1, 2`, id);
  const downloads = (kind, works) => store.all(`SELECT item, day, count(*) n FROM downloads WHERE kind='${kind}' AND item IN (${works}) GROUP BY item, day`, id);
  const grids = "SELECT id FROM works WHERE account=? AND state='active' AND public_revision IS NOT NULL";
  add('grid', store.all(`SELECT w.id, w.created, r.title, r.id revision FROM works w JOIN revisions r ON r.id=w.public_revision WHERE w.id IN (${grids})`, id), downloads('work', grids), likes('likes', 'work', grids));
  if (has('backgrounds') && has('background_likes')) {
    const own = "SELECT id FROM backgrounds WHERE account=? AND status='approved'";
    add('background', store.all(`SELECT id, title, created FROM backgrounds WHERE id IN (${own})`, id),
      downloads('background', "SELECT CAST(id AS TEXT) FROM backgrounds WHERE account=? AND status='approved'"), likes('background_likes', 'background', own));
  }
  if (has('guides') && has('guide_likes')) {
    const own = "SELECT id FROM guides WHERE account=? AND status='approved' AND public_revision IS NOT NULL";
    add('guide', store.all(`SELECT g.id, g.created, r.title FROM guides g JOIN guide_revisions r ON r.id=g.public_revision WHERE g.id IN (${own})`, id), null, likes('guide_likes', 'guide', own));
  }
  return { since: '2026-10-03', daily, items };
}
