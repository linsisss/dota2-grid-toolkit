// «Загрузить пачкой» (2026-12-24, asked for by the workshop's most active authors): a signed-in author sends
// many grids in one go. The check for people is passed once for the batch: it gives a ticket for `count`
// submissions, good for half an hour and for that account only; each POST /works then names the ticket in
// place of a captcha. Every grid is still its own submission with its own moderation and daily limit.
//
// «Проверенный автор» (table trusted_authors): an admin gives it in «Пользователи»; the only thing it
// changes is the daily number of submitted grids (CATALOG_LIMITS.trustedDaily).
import { randomUUID } from 'node:crypto';
import { CATALOG_LIMITS } from '../scripts/catalog-document.mjs';
import { fail } from './catalog-store.mjs';

const DAY = 86_400_000, TICKET_TTL = 30 * 60_000;

export class TrustedAuthors {
  constructor(store) {
    this.store = store;
    store.db.exec('CREATE TABLE IF NOT EXISTS trusted_authors(account TEXT PRIMARY KEY, created INTEGER NOT NULL)');
  }
  has(account) { return !!account && !!this.store.get('SELECT 1 x FROM trusted_authors WHERE account=?', String(account)); }
  // true when it changed.
  set(account, on) {
    const id = String(account);
    if (!this.store.get('SELECT 1 x FROM accounts WHERE id=?', id)) fail(404, 'Такого пользователя нет.');
    return on ? this.store.run('INSERT OR IGNORE INTO trusted_authors(account, created) VALUES(?,?)', id, this.store.now()).changes > 0
      : this.store.run('DELETE FROM trusted_authors WHERE account=?', id).changes > 0;
  }
  // How many grids an account may submit in 24 hours (updates count too); Infinity for the env list.
  daily(account) { return this.store.trusted(account) ? Infinity : this.has(account) ? CATALOG_LIMITS.trustedDaily : CATALOG_LIMITS.accountDaily; }
}

export class WorkBatches {
  constructor(store) {
    this.store = store;
    store.db.exec('CREATE TABLE IF NOT EXISTS work_batches(id TEXT PRIMARY KEY, account TEXT NOT NULL, left INTEGER NOT NULL, expires INTEGER NOT NULL)');
  }
  // What the account may still send today: { limit, used, left }; limit null — no limit.
  allowance(account) {
    const limit = this.store.authors.daily(account);
    const used = this.store.get("SELECT count(*) n FROM audit a JOIN works w ON w.id=a.work WHERE w.account=? AND a.action='submit' AND a.at>?", String(account), this.store.now() - DAY).n;
    return Number.isFinite(limit) ? { limit, used, left: Math.max(0, limit - used) } : { limit: null, used, left: CATALOG_LIMITS.batch };
  }
  start(account, count) {
    if (!Number.isInteger(count) || count < 1 || count > CATALOG_LIMITS.batch) fail(400, `За раз можно отправить до ${CATALOG_LIMITS.batch} сеток.`);
    const allowance = this.allowance(account);
    if (!allowance.left) fail(429, `Лимит аккаунта — ${allowance.limit} отправок за 24 часа, включая обновления сеток.`, { code: 'submission_account_limit' });
    const id = randomUUID(), now = this.store.now();
    this.store.run('DELETE FROM work_batches WHERE expires<=? OR left<=0', now);
    this.store.run('INSERT INTO work_batches(id,account,left,expires) VALUES(?,?,?,?)', id, String(account), Math.min(count, allowance.left), now + TICKET_TTL);
    return { ticket: id, ...allowance };
  }
  // One submission of the batch, in place of a captcha.
  spend(ticket, account) {
    const spent = typeof ticket === 'string' && account && this.store.run('UPDATE work_batches SET left=left-1 WHERE id=? AND account=? AND left>0 AND expires>?', ticket, String(account), this.store.now()).changes === 1;
    if (!spent) fail(400, 'Проверка не пройдена или истекла. Повтори её.');
  }
}
