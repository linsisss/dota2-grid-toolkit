import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { catalogAPI, CATALOG_PATH } from './api.js';
import { Icon, Modal, Notice } from './Common.jsx';
import { profilePath } from './Creator.jsx';
import ProfileSettings from './ProfileSettings.jsx';
import { attachGuestWorkspaces, openWorkspaceRegistry } from '../../scripts/workspaces.mjs';
import { t } from '../../scripts/i18n.mjs';
import { signupSource, track } from '../site-stats.js';

const Context = createContext(null);
// One's own profile was changed in «Настройки»: an open profile page reads itself again (CreatorProfile.jsx).
export const PROFILE_CHANGED = 'gridstudio:profile';
const AUTH_RECHECK = 5 * 60_000;
// Where a sign-in began (auth.login-start): requestLogin(text, from), else the reason's words (compared in
// the page's language), else the header's «Войти».
const LOGIN_FROM = [['Войди, чтобы поставить лайк.', 'like'], ['Войди, чтобы подписаться на автора. О новых работах напишет бот.', 'follow'],
  ['Войди, чтобы пожаловаться.', 'report'], ['Войди, чтобы комментировать.', 'comment'], ['Войди, чтобы отвечать.', 'comment'], ['Войди, чтобы написать гайд.', 'guide'],
  ['Войди, чтобы играть в Dotadle.', 'dotadle'], ['Войди, чтобы попасть в таблицу рекордов мини-игр.', 'minigames'],
  ['Войди, чтобы привязать сетку и редактировать её после публикации.', 'publish'], ['Войди, чтобы бот сообщил, когда арт одобрят.', 'publish'],
  ['Войди, чтобы фон сохранился в аккаунте: его настройки не пропадут вместе с браузером и откроются на другом компьютере.', 'customize'], ['Войди, чтобы открыть админку.', 'admin']];
const loginFrom = (text) => { try { return (text && LOGIN_FROM.find(([words]) => text === words || text === t(words))?.[1]) || 'header'; } catch { return 'header'; } };
// The like's kind (workshop.like) from its endpoint.
const likeKind = (path) => (/^\/backgrounds\//.test(path) ? 'background' : /^\/guides\//.test(path) ? 'guide' : 'grid');
// One account for the whole document: a page inside the site's frame (src/site/Site.jsx) uses the frame's.
export function AccountProvider({ children }) { return useContext(Context) ? children : <OwnAccount>{children}</OwnAccount>; }
function OwnAccount({ children }) {
  const [user, setUser] = useState(null), [admin, setAdmin] = useState(false), [moderator, setModerator] = useState(false), [loading, setLoading] = useState(true), [login, setLogin] = useState(false), [reason, setReason] = useState(''), [from, setFrom] = useState('header');
  const userRef = useRef(null), transferQueue = useRef(Promise.resolve()), checked = useRef(0), channel = useRef(null);
  const [fileSync, setFileSync] = useState({ busy: false, error: '', revision: 0 });
  async function refresh() { try { const result = await catalogAPI('/auth/me'); checked.current = Date.now(); userRef.current = result.user; setUser(result.user); setAdmin(!!result.admin); setModerator(!!result.moderator); return result.user; } finally { setLoading(false); } }
  const announce = () => { try { channel.current?.postMessage('auth'); } catch { /* The other tabs catch up on their next recheck. */ } };
  function syncFiles() {
    const account = userRef.current;
    if (!account) return Promise.resolve();
    const current = () => userRef.current?.id === account.id;
    transferQueue.current = transferQueue.current.catch(() => {}).then(async () => {
      if (!current()) return;
      setFileSync(state => ({ ...state, busy: true, error: '' }));
      let registry, error = '';
      try { registry = await openWorkspaceRegistry(); error = (await attachGuestWorkspaces(registry, catalogAPI, account, current)).join('\n'); }
      catch (e) { error = e.message; }
      finally { registry?.database?.close(); if (current()) setFileSync(state => ({ busy: false, error, revision: state.revision + 1 })); }
    });
    return transferQueue.current;
  }
  useEffect(() => {
    // «Вернуться на сайт» in the bot: ?login=<id> finishes a sign-in approved there, when this browser began it
    // (the window may be closed by now). Else the mark just goes away.
    const back = new URLSearchParams(location.search).get('login');
    if (back !== null) {
      const url = new URL(location.href); url.searchParams.delete('login');
      history.replaceState(history.state, '', `${url.pathname}${url.search.replace(/=(?=&|$)/g, '')}${url.hash}`);
    }
    if (back && /^[\w-]{32}$/.test(back)) {
      (async () => {
        try {
          const state = await catalogAPI(`/auth/status?id=${back}`);
          if (state.state !== 'approved') return refresh();
          await catalogAPI('/auth/finish', { method: 'POST', body: { id: back, userId: state.user.id, source: signupSource(), back: true } });
          track('auth.login-done'); await refresh(); announce();
        } catch { refresh().catch(() => {}); }
      })();
    } else refresh().catch(() => {});
    // Login and logout in another tab arrive at once. Switching back from Dota
    // only rechecks a session that is a few minutes old, not on every Alt+Tab.
    const recheck = () => refresh().then(() => syncFiles()).catch(() => {});
    const focus = () => { if (Date.now() - checked.current >= AUTH_RECHECK) recheck(); };
    channel.current = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gridstudio-auth') : null;
    if (channel.current) channel.current.onmessage = recheck;
    window.addEventListener('focus', focus); window.addEventListener('online', recheck);
    return () => { channel.current?.close(); channel.current = null; window.removeEventListener('focus', focus); window.removeEventListener('online', recheck); };
  }, []);
  // Signed in another way (the bot's «Вернуться на сайт», another tab): an open window has nothing left to do.
  useEffect(() => { if (user) setLogin(false); }, [user?.id]);
  useEffect(() => { if (user) syncFiles(); else setFileSync(state => ({ ...state, busy: false, error: '' })); }, [user?.id]);
  return <Context.Provider value={{ user, admin, moderator, loading, refresh, fileSync, syncFiles, requestLogin: (text, place) => { const origin = place || loginFrom(text); track('auth.login-start', { from: origin }); setFrom(origin); setReason(text || ''); setLogin(true); }, logout: async () => { await catalogAPI('/auth/logout', { method: 'POST', body: {} }); track('auth.logout'); userRef.current = null; setUser(null); setAdmin(false); setModerator(false); announce(); } }}>
    {children}{login && <LoginDialog reason={reason} from={from} onClose={() => setLogin(false)} onSuccess={async () => { track('auth.login-done'); await refresh(); announce(); setLogin(false); }}/>}</Context.Provider>;
}
export const useAccount = () => useContext(Context);
// The account's creator profile nickname (server/profiles.mjs) — the name the site shows for it.
export const accountLabel = user => user?.nickname || (user?.username ? `@${user.username}` : 'Telegram');
export function AccountAvatar({ user }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [user?.id, user?.avatar]);
  const name = accountLabel(user);
  return <span className="account-avatar" aria-hidden="true">{user?.avatar && !failed ? <img src={user.avatar} alt="" width="32" height="32" onError={() => setFailed(true)}/> : user ? name[0].toUpperCase() : <Icon name="user"/>}</span>;
}
// Signing in (redone on 2026-10-07: Telegram no longer opens by itself — the window explains first, then
// «Перейти в бота» opens it). Below, for when the t.me page does not load or there is no Telegram app on
// this computer: the app directly (tg://) and the code to send to the bot by hand.
// Which way the window led to the bot (the sign-in funnel, server/analytics.mjs an_logins). Never in the way.
const opened = (id, way) => catalogAPI('/auth/opened', { method: 'POST', body: { id, way } }).catch(() => {});
function LoginHelp({ url, id }) {
  const [copied, setCopied] = useState(false), [open, setOpen] = useState(false);
  const link = new URL(url), bot = link.pathname.slice(1), start = link.searchParams.get('start'), command = `/start ${start}`;
  const copy = async () => { opened(id, 'code'); try { await navigator.clipboard.writeText(command); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Selectable below. */ } };
  // A button, not <details>: the site animates every <details> (scripts/disclosure-motion.mjs) and kept this one shut.
  return <div className="login-help"><button type="button" className="catalog-link login-help-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{t('Бот не открылся?')}<Icon name="chevron" size={15}/></button>
    {open && <div className="login-help-ways">
      <a className="catalog-button" href={`tg://resolve?domain=${bot}&start=${start}`} onClick={() => opened(id, 'app')}><Icon name="telegram"/>{t('Открыть в приложении Telegram')}</a>
      <p className="catalog-muted">{t('Или найди в Telegram бота @{bot} и отправь ему:', { bot })}</p>
      <div className="login-help-code"><code>{command}</code><button type="button" className="catalog-button" onClick={copy}><Icon name={copied ? 'check' : 'copy'}/>{copied ? t('Скопировано') : t('Скопировать')}</button></div>
    </div>}</div>;
}
function LoginDialog({ reason, from, onClose, onSuccess }) {
  const [request, setRequest] = useState(null), [error, setError] = useState(''), [finishing, setFinishing] = useState(false), [attempt, setAttempt] = useState(0), [went, setWent] = useState(false);
  useEffect(() => {
    let active = true, timer, polling = false; const controller = new AbortController(); setError(''); setRequest(null); setFinishing(false);
    let poll = () => {};
    const focus = () => { clearTimeout(timer); poll(); };
    catalogAPI('/auth/start', { method: 'POST', body: { from, back: `${location.pathname}${location.search}` }, signal: controller.signal }).then(value => {
      if (!active) return; setRequest(value);
      poll = async () => {
        if (polling || !active) return; polling = true;
        try { const result = await catalogAPI(`/auth/status?id=${value.id}`, { signal: controller.signal }); if (!active) return;
          if (result.state === 'approved') {
            setFinishing(true);
            await catalogAPI('/auth/finish', { method: 'POST', body: { id: value.id, userId: result.user.id, source: signupSource() }, signal: controller.signal });
            if (active) await onSuccess(); return;
          }
          timer = setTimeout(poll, 2000);
        } catch (e) { if (active) { setError(e.message); setFinishing(false); } }
        finally { polling = false; }
      }; timer = setTimeout(poll, 1500); window.addEventListener('focus', focus);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; clearTimeout(timer); controller.abort(); window.removeEventListener('focus', focus); };
  }, [attempt]);
  return <Modal title={t('Вход')} onClose={onClose}><div className="catalog-login-flow">
    {reason && <p className="login-reason">{reason}</p>}
    <ol className="login-steps"><li>{t('Нажми «Перейти в бота»')}</li><li>{t('Нажми в нём «Войти» и вернись сюда')}</li></ol>
    {request ? <a className="catalog-button primary login-go" href={request.url} target="_blank" rel="noreferrer" onClick={() => { setWent(true); opened(request.id, 'link'); }}><Icon name="telegram"/>{t('Перейти в бота')}</a>
      : !error && <button type="button" className="catalog-button primary login-go" disabled><Icon name="loader"/>{t('Готовим вход…')}</button>}
    {request && went && <p className="login-wait" role="status">{finishing ? t('Входим…') : t('Ждём, пока нажмёшь «Войти» в боте…')}</p>}
    {error && <><Notice error>{error}</Notice><button className="catalog-button" onClick={() => setAttempt(x => x + 1)}>{t('Начать заново')}</button></>}
    <p className="catalog-muted">{t('Пароль, почта и номер не нужны. Сайт увидит имя, ник и аватар.')}</p>
    <div className="login-foot">{request && <LoginHelp url={request.url} id={request.id}/>}<button className="catalog-link login-skip" onClick={onClose}>{t('Без входа')}</button></div>
  </div></Modal>;
}
// The signed-in account's menu drops down under the button (asked for on 2026-10-02 instead of a window):
// the profile, its settings, the admin panel, the files' sync state, signing out. Closes on a click
// outside, Escape or a choice; ↑ ↓ move between the items.
export function AccountButton() {
  const auth = useAccount(); const [open, setOpen] = useState(false), [settings, setSettings] = useState(false), [error, setError] = useState(''), [leaving, setLeaving] = useState(false);
  const box = useRef(null), button = useRef(null), menu = useRef(null);
  const close = (focus = false) => { setOpen(false); setError(''); if (focus) button.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector('[role=menuitem]')?.focus({ preventScroll: true });
    const away = (event) => { if (!box.current?.contains(event.target)) close(); };
    const keys = (event) => {
      if (event.key === 'Escape') return close(true);
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const items = [...(menu.current?.querySelectorAll('[role=menuitem]:not(:disabled)') || [])], at = items.indexOf(document.activeElement);
      if (!items.length) return;
      event.preventDefault();
      items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', keys);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', keys); };
  }, [open]);
  useEffect(() => { if (!auth.user) setOpen(false); }, [auth.user]);
  async function logout() {
    setLeaving(true); setError('');
    try { await auth.logout(); close(true); } catch (e) { setError(e.message); } finally { setLeaving(false); }
  }
  return <div className="account-wrap" ref={box}>
    <button ref={button} className="catalog-button account-button" aria-label={auth.user ? accountLabel(auth.user) : t('Войти')} disabled={auth.loading} aria-haspopup={auth.user ? 'menu' : undefined} aria-expanded={auth.user ? open : undefined}
      onClick={() => auth.user ? setOpen((value) => !value) : auth.requestLogin()}>
      {auth.user ? <AccountAvatar user={auth.user}/> : <Icon name="user"/>}<span className="account-label">{auth.user ? accountLabel(auth.user) : t('Войти')}</span>
      {auth.user && <Icon name="chevron" size={15} className="account-chevron"/>}</button>
    {open && auth.user && <div className="account-menu" role="menu" ref={menu} aria-label={t('Аккаунт')}>
      <a role="menuitem" className="account-menu-head" href={profilePath(auth.user.profile)} onClick={() => close()}><AccountAvatar user={auth.user}/><span><b>{accountLabel(auth.user)}</b><small>{t('Мой профиль')}</small></span></a>
      <a role="menuitem" href={`${profilePath(auth.user.profile)}&tab=liked`}><Icon name="heart"/>{t('Понравилось')}</a>
      <a role="menuitem" href={`${profilePath(auth.user.profile)}&tab=follows`}><Icon name="bell"/>{t('Подписки')}</a>
      <button role="menuitem" onClick={() => { close(); setSettings(true); }}><Icon name="settings"/>{t('Настройки')}</button>
      {(auth.admin || auth.moderator) && <a role="menuitem" href={`${CATALOG_PATH}?moderate`}><Icon name="shield"/>{auth.admin ? 'Админка' : 'Модерация'}</a>}
      <hr/>
      {!auth.fileSync.error && <p className={`account-menu-note${auth.fileSync.busy ? ' is-busy' : ''}`} title={t('Файлы автоматически сохраняются в аккаунте и доступны на других устройствах.')}><Icon name={auth.fileSync.busy ? 'loader' : 'check'} size={15}/>{auth.fileSync.busy ? t('Сохраняем файлы…') : t('Файлы сохранены в аккаунте')}</p>}
      {auth.fileSync.error && <div className="account-menu-error" role="alert">{auth.fileSync.error}<button role="menuitem" className="catalog-link" onClick={() => auth.syncFiles()}>{t('Повторить сохранение')}</button></div>}
      <button role="menuitem" className="account-menu-out" disabled={leaving} onClick={logout}><Icon name="signOut"/>{leaving ? t('Выходим…') : t('Выйти')}</button>
      {error && <div className="account-menu-error" role="alert">{error}</div>}
    </div>}
    {settings && <ProfileSettings onClose={() => setSettings(false)} onSaved={() => { auth.refresh().catch(() => {}); dispatchEvent(new Event(PROFILE_CHANGED)); }}/>}
  </div>;
}
// `path`: the like endpoint — a grid's by default, `/backgrounds/:id/like` for a menu background,
// `/guides/:id/like` for a guide (with its own `ownLabel`).
// `item.mine` (the viewer's own grid or background): the server refuses the like, so the button
// stays in place with the count but is switched off.
export function LikeButton({ item, onChange, path = `/works/${item.id}/like`, ownLabel = '' }) {
  const auth = useAccount(); const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const own = item.mine ? ownLabel || t('Свою работу лайкнуть нельзя') : '';
  return <span className="catalog-like-wrap"><button className={`catalog-like${item.liked ? ' is-liked' : ''}${own ? ' is-own' : ''}`} aria-label={own || (item.liked ? t('Убрать лайк') : t('Поставить лайк'))} title={own || undefined} aria-pressed={!!item.liked} disabled={busy || !!own} onClick={async () => {
    if (!auth.user) return auth.requestLogin(t('Войди, чтобы поставить лайк.'));
    setBusy(true); setError(''); try { const result = await catalogAPI(path, { method: 'PUT', body: { liked: !item.liked } }); track('workshop.like', { kind: likeKind(path), on: !item.liked }); onChange(result); }
    catch (e) { setError(e.message); if (e.status === 401) auth.requestLogin('', 'like'); } finally { setBusy(false); }
  }}><Icon name="heart"/>{item.likes || 0}</button>{error && <span className="catalog-like-error" role="alert">{error}</span>}</span>;
}
// Followers get a Telegram message from the bot when this author publishes a new grid. `path`: a grid's
// by default, `/profiles/<key>/subscribe` on a creator's profile.
// `compact`: a short button without the line under it (a work's page).
// `bell`: the bell alone (a list of authors).
export function SubscribeButton({ item, onChange, path = `/works/${item.id}/subscribe`, compact = false, bell = false }) {
  const auth = useAccount(); const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!item.followable) return null;
  const label = item.subscribed ? t('Подписка есть. Отписаться') : t('Подписаться');
  return <div className={`catalog-subscribe${compact || bell ? ' is-compact' : ''}${bell ? ' is-bell' : ''}`}>
    <button className={`catalog-button${item.subscribed ? ' is-subscribed' : ''}`} aria-pressed={!!item.subscribed} disabled={busy} {...(bell ? { 'aria-label': label } : {})} title={bell ? label : compact ? t('Новые сетки, фоны и гайды автора — сообщением от бота в Telegram.') : undefined} onClick={async () => {
      if (!auth.user) return auth.requestLogin(t('Войди, чтобы подписаться на автора. О новых работах напишет бот.'));
      setBusy(true); setError('');
      try { onChange(await catalogAPI(path, { method: 'PUT', body: { subscribed: !item.subscribed } })); track('profile.follow', { on: !item.subscribed }); }
      catch (e) { setError(e.message); if (e.status === 401) auth.requestLogin('', 'follow'); } finally { setBusy(false); }
    }}>{bell ? <Icon name="bell"/> : <>{!compact && <Icon name={item.subscribed ? 'check' : 'bell'}/>}{item.subscribed ? t('Подписка есть') : t('Подписаться')}</>}</button>
    {!compact && !bell && <p className="catalog-muted">{item.subscribed ? t('Бот пришлёт ссылку, когда автор выложит новую сетку, фон или гайд.') : t('Новые сетки, фоны и гайды автора — сообщением от бота в Telegram.')}</p>}
    {error && <Notice error>{error}</Notice>}
  </div>;
}
