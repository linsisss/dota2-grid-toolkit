import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Icon, Modal, Notice } from './Common.jsx';
import { catalogAPI } from './api.js';
import { BadgeWord } from './BadgeWord.jsx';
import { BADGES, BADGES_BY_NAME, GRANTED_BADGES, badgeOf } from '../../scripts/profile-badges.mjs';
import { t, tn } from '../../scripts/i18n.mjs';

// Profile badges (scripts/profile-badges.mjs, drawn by BadgeWord.jsx): the row beside the nickname on a creator's
// profile, the small ones after a nickname everywhere else, and the admins' window that gives or takes them back (POST /admin/profiles/<key>/badges, recorded in «Журнал»).

// What a badge says under its name, with the numbers the profile knows: the likes
// now, the best Dotadle streak.
function badgeDetail(badge, { likes, best } = {}) {
  if (badge.likes && likes >= badge.likes) return t('{hint}. Сейчас — {count}', { hint: t(badge.hint), count: tn(likes, ['лайк', 'лайка', 'лайков'], ['like', 'likes']) });
  if (badge.streak && best >= badge.streak) return t('{hint}. Лучшая серия — {count}', { hint: t(badge.hint), count: tn(best, ['день', 'дня', 'дней'], ['day', 'days']) });
  return t(badge.hint);
}

// On the profile, right after the nickname: all of them, each with its name and what it is for. `onOrder(ids)`: their owner
// drags them into their own order (2026-12-26), or moves one with the arrow keys; the first two are the ones shown by the
// nickname everywhere else, so while one is dragged the rest are dim. `onHide(id, on)`: the owner takes one off («Скрыть» under
// it, or Delete), and then nobody sees it anywhere; `hidden` ones are counted at the end of the row, to be put back.
const EASE = 'cubic-bezier(.2,.8,.2,1)';
export function BadgeRow({ badges, hidden = [], likes, best, onOrder, onHide }) {
  const shown = badges.map(badgeOf).filter(Boolean), ids = shown.map((badge) => badge.id), movable = !!onOrder && ids.length > 1;
  const [drag, setDrag] = useState(null), row = useRef(null), stop = useRef(null), order = drag?.order || ids;
  useEffect(() => () => stop.current?.(), []);
  const off = onHide ? hidden.map(badgeOf).filter(Boolean) : [];
  if (!shown.length && !off.length) return null;
  // `change` puts the badges in new places: every one but `held` slides there from where it is seen now.
  const slide = (change, held) => {
    const nodes = [...row.current.children].filter((node) => node !== held), from = nodes.map((node) => node.getBoundingClientRect());
    flushSync(change);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    nodes.forEach((node, i) => {
      node.badgeSlide?.cancel();
      const now = node.getBoundingClientRect(), x = from[i].left - now.left, y = from[i].top - now.top;
      if (x || y) node.badgeSlide = node.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 240, easing: EASE });
    });
  };
  const moved = (list, id, to) => { const next = list.filter((x) => x !== id); next.splice(to, 0, id); return next; };
  function take(event, id) {
    if (!movable || event.button || stop.current) return;
    const node = event.currentTarget.parentNode, start = { x: event.clientX, y: event.clientY, left: node.offsetLeft, top: node.offsetTop }, pointer = event.pointerId;
    let now = ids, going = false;
    const follow = (e) => { node.style.translate = `${start.left + e.clientX - start.x - node.offsetLeft}px ${start.top + e.clientY - start.y - node.offsetTop}px`; };
    const move = (e) => {
      if (e.pointerId !== pointer) return;
      if (!going) { if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return; going = true; setDrag({ id, order: now }); }
      follow(e);
      const nodes = [...row.current.querySelectorAll('.badge-item')], x = start.left + e.clientX - start.x + node.offsetWidth / 2, y = start.top + e.clientY - start.y + node.offsetHeight / 2;
      // The nearest other badge; its place is taken once the middle of the held one is past its middle.
      const far = (other) => Math.max(0, other.offsetLeft - x, x - other.offsetLeft - other.offsetWidth) + 3 * Math.max(0, other.offsetTop - y, y - other.offsetTop - other.offsetHeight);
      const near = nodes.reduce((a, b) => far(b) < far(a) ? b : a), at = now.indexOf(id), to = now.indexOf(ids[nodes.indexOf(near)]);
      if (near === node || to === at) return;
      const middle = near.offsetLeft + near.offsetWidth / 2, line = near.offsetTop === node.offsetTop;
      if (line && (to > at ? x < middle : x > middle)) return;
      now = moved(now, id, to); slide(() => setDrag({ id, order: now }), node); follow(e);
    };
    const end = (e) => {
      if (e && e.pointerId !== pointer) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); stop.current = null;
      if (!e || !going) return;
      const from = node.style.translate, kept = e.type === 'pointerup' && now.join() !== ids.join();
      node.style.translate = '';
      flushSync(() => { setDrag(null); if (kept) onOrder(now); });
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) node.animate([{ translate: from }, { translate: '0 0' }], { duration: 220, easing: EASE });
    };
    stop.current = end;
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  // The focus goes to the counter of the hidden ones: it opens and shows where the badge went.
  const hide = (id) => { slide(() => onHide(id, true)); row.current?.querySelector('.badge-off > button')?.focus(); };
  const back = (id) => { slide(() => onHide(id, false)); [...row.current.querySelectorAll('.badge-item > button')].at(-1)?.focus(); };
  function key(event, id) {
    if (onHide && !drag && event.key === 'Delete') { event.preventDefault(); hide(id); return; }
    const to = ids.indexOf(id) + ({ ArrowLeft: -1, ArrowRight: 1 }[event.key] || 0);
    if (!movable || drag || to === ids.indexOf(id) || to < 0 || to >= ids.length) return;
    event.preventDefault();
    const node = event.currentTarget; slide(() => onOrder(moved(ids, id, to))); node.focus();
  }
  return <div ref={row} className={`badge-row${movable ? ' is-movable' : ''}${drag ? ' is-dragging' : ''}`} role="group" aria-label={movable ? t('Значки: порядок меняется стрелками влево и вправо') : t('Значки')}>{shown.map((badge) => {
    const at = order.indexOf(badge.id);
    return <span key={badge.id} className={`badge-item${drag?.id === badge.id ? ' is-held' : ''}${at >= BADGES_BY_NAME ? ' is-rest' : ''}`} style={{ order: at }}><button type="button" aria-label={`${t(badge.label)}. ${badgeDetail(badge, { likes, best })}`}
      onPointerDown={(event) => take(event, badge.id)} onKeyDown={(event) => key(event, badge.id)}>
      <BadgeWord badge={badge} size={28}/></button>
      <span className="badge-tip"><span aria-hidden="true">{t(badge.label)}<small>{badgeDetail(badge, { likes, best })}</small>
        {movable && <small className="badge-tip-move"><Icon name="move" size={16}/>{t('Перетащи, чтобы поменять местами. В комментариях и мастерской видны первые два.')}</small>}</span>
        {onHide && <button type="button" className="badge-tip-button" aria-label={t('Скрыть значок «{name}»', { name: t(badge.label) })} onClick={() => hide(badge.id)}><Icon name="eyeOff" size={17}/>{t('Скрыть значок')}</button>}</span></span>;
  })}
    {off.length > 0 && <span className="badge-off" style={{ order: 99 }}><button type="button" aria-label={t('Скрытые значки: {count}', { count: off.length })}><Icon name="eyeOff" size={16}/>{off.length}</button>
      <span className="badge-tip">{t('Скрытые значки')}<small>{t('Их не видит никто, кроме тебя.')}</small>
        <span className="badge-off-list">{off.map((badge) => <span key={badge.id}><BadgeWord badge={badge}/><button type="button" className="badge-tip-button" aria-label={t('Показать значок «{name}»', { name: t(badge.label) })} onClick={() => back(badge.id)}>{t('Показать')}</button></span>)}</span></span></span>}</div>;
}

// After a nickname (cards, a grid's page, guides, comments): the first two; all the names in the tooltip, so the rest are not lost.
export function BadgeIcons({ badges }) {
  const shown = (badges || []).map(badgeOf).filter(Boolean);
  if (!shown.length) return null;
  const names = shown.map((badge) => t(badge.label)).join(', ');
  return <span className="badge-icons" title={names} role="img" aria-label={t('Значки: {names}', { names })}>{shown.slice(0, BADGES_BY_NAME).map((badge) =>
    <BadgeWord key={badge.id} badge={badge} size={20}/>)}</span>;
}

export function BadgeEditor({ profile, onChange, onClose }) {
  const hidden = profile.hiddenBadges || [], given = [...profile.badges, ...hidden];
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  async function toggle(id) {
    setBusy(id); setError('');
    try { onChange(await catalogAPI(`/admin/profiles/${profile.key}/badges`, { method: 'POST', body: { badge: id, on: !given.includes(id) } })); }
    catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  return <Modal title="Значки" icon="award" size="md" lead={`Выдать или снять значок у ${profile.nickname}. Значок виден в профиле сразу; действие записывается в «Журнал».`} onClose={onClose}>
    <div className="catalog-confirm badge-editor">
      <div className="badge-editor-list">{GRANTED_BADGES.map(badgeOf).map((badge) => {
        const on = given.includes(badge.id);
        return <button key={badge.id} type="button" className={`badge-editor-item${on ? ' is-on' : ''}`} aria-pressed={on} disabled={!!busy} onClick={() => toggle(badge.id)}>
          <span className="profile-badge"><BadgeWord badge={badge}/>{badge.label}</span>
          <small>{badge.hint}</small>
          <span className="badge-editor-state">{busy === badge.id ? 'Сохраняем…' : on ? <><Icon name="check" size={15}/>{hidden.includes(badge.id) ? 'Выдан, скрыт владельцем' : 'Выдан'}</> : 'Выдать'}</span>
        </button>;
      })}</div>
      <p className="catalog-muted">{BADGES.filter((badge) => badge.likes).map((badge) => badge.label).join(' и ')} выдаются сами по сумме лайков на сетках, фонах и гайдах автора (сейчас — {profile.stats.likes}).</p>
      {error && <Notice error>{error}</Notice>}
      <div className="catalog-actions"><button type="button" className="catalog-button" onClick={onClose}>Готово</button></div>
    </div>
  </Modal>;
}
