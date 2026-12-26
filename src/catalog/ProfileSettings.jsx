import { useEffect, useRef, useState } from 'react';
import { Icon, Modal, Notice } from './Common.jsx';
import { catalogAPI } from './api.js';
import AvatarCrop, { PICTURES } from './AvatarCrop.jsx';
import { NOTIFICATIONS } from '../../scripts/profile-notifications.mjs';
import { isNewYear, setLights } from '../../scripts/season.mjs';
import { useLights } from '../season/SeasonSwitch.jsx';
import LanguageSwitch from '../LanguageSwitch.jsx';
import { locale, t } from '../../scripts/i18n.mjs';
import './settings.css';

// «Настройки» (redone on 2026-12-26: one long form before): three sections in the window, a menu at their left.
// «Профиль» — the avatar (a pattern, the Telegram photo or a picture of one's own), the nickname (once a week) and
// whether the Telegram @username shows; «Сообщения бота» (scripts/profile-notifications.mjs); «Сайт» — the language
// and the New Year lights. Everything is saved at once, only the nickname has a button. The lines about oneself are
// changed on the profile itself (CreatorProfile.jsx Bio). `onSaved`: the account is read again for the header.
const SECTIONS = [['profile', 'user', 'Профиль'], ['messages', 'bell', 'Сообщения бота'], ['site', 'monitor', 'Сайт']];
function Toggle({ on, onChange, disabled = false, label, hint }) {
  return <button type="button" role="switch" aria-checked={on} className="set-row set-toggle" disabled={disabled} onClick={() => onChange(!on)}>
    <span><b>{label}</b>{hint && <small>{hint}</small>}</span><i aria-hidden="true"/></button>;
}
export default function ProfileSettings({ onClose, onSaved }) {
  const [profile, setProfile] = useState(null), [nickname, setNickname] = useState(''), [section, setSection] = useState('profile'), [error, setError] = useState(''), [busy, setBusy] = useState(''), [done, setDone] = useState(false);
  const file = useRef(null), lights = useLights();
  useEffect(() => { catalogAPI('/profile').then((value) => { setProfile(value); setNickname(value.nickname); }, (e) => setError(e.message)); }, []);
  // `what` is the control being saved; `shown` — how it looks meanwhile (put back if the server refuses).
  async function save(what, request, shown = null) {
    const before = profile;
    setBusy(what); setError(''); setDone(false);
    if (shown) setProfile({ ...profile, ...shown });
    try { const value = await request(); setProfile(value); if (what === 'nickname') { setNickname(value.nickname); setDone(true); } onSaved?.(); return true; }
    catch (e) { setProfile(before); setError(e.message); return false; } finally { setBusy(''); }
  }
  const patch = (what, body, shown = body) => save(what, () => catalogAPI('/profile', { method: 'PATCH', body }), shown);
  const avatar = (mode) => save('avatar', () => catalogAPI('/profile/avatar', { method: 'POST', body: { mode } }), { avatarMode: mode });
  const [picked, setPicked] = useState(null);
  const upload = async (blob) => { const value = await catalogAPI('/profile/avatar', { method: 'PUT', raw: blob }); setProfile(value); onSaved?.(); };
  const locked = profile?.nicknameAt > Date.now(), renamed = profile && nickname !== profile.nickname;
  const sections = {
    profile: () => <>
      <div className="set-avatar">
        <button type="button" className={`set-avatar-face${busy === 'avatar' ? ' is-busy' : ''}`} disabled={!!busy} onClick={() => file.current?.click()} aria-label={t('Загрузить свою картинку')} title={t('Загрузить свою картинку')}>
          <img src={profile.avatar} alt="" width="88" height="88"/><span aria-hidden="true"><Icon name={busy === 'avatar' ? 'loader' : 'camera'} size={24}/></span></button>
        <div><b id="setAvatar">{t('Аватарка')}</b>
          <div className="set-choice" role="group" aria-labelledby="setAvatar">
            <button type="button" aria-pressed={profile.avatarMode === 'custom'} disabled={!!busy} onClick={() => file.current?.click()}>{t('Своя картинка')}</button>
            <button type="button" aria-pressed={profile.avatarMode === 'telegram'} disabled={!!busy || !profile.telegramPhoto} onClick={() => avatar('telegram')}>{t('Фото из Telegram')}</button>
            <button type="button" aria-pressed={profile.avatarMode === 'pattern'} disabled={!!busy} onClick={() => avatar('pattern')}>{t('Узор')}</button></div>
          {!profile.telegramPhoto && <small>{t('В Telegram нет фото профиля, или оно скрыто от бота.')}</small>}</div>
        <input ref={file} type="file" accept={PICTURES} className="catalog-file" onChange={(event) => { setPicked(event.target.files[0] || null); event.target.value = ''; }}/>
        {picked && <AvatarCrop file={picked} onClose={() => setPicked(null)} onSave={upload}/>}
      </div>
      <form className="set-nick" onSubmit={(event) => { event.preventDefault(); if (renamed) patch('nickname', { nickname }, null); }}>
        <label htmlFor="setNickname">{t('Ник')}</label>
        <div><input id="setNickname" value={nickname} maxLength={20} disabled={locked} autoComplete="off" spellCheck={false} aria-describedby="setNicknameHint" onChange={(event) => { setDone(false); setNickname(event.target.value.replace(/\s/g, '')); }}/>
          {!locked && <button className="catalog-button primary" disabled={!renamed || !!busy}>{busy === 'nickname' ? t('Сохраняем…') : t('Сохранить')}</button>}</div>
        <small id="setNicknameHint" className={done ? 'is-done' : undefined}>{done && <Icon name="check" size={15}/>}{done ? t('Ник сохранён.') : locked ? t('Ник можно менять раз в неделю. Следующая смена — {date}.', { date: new Date(profile.nicknameAt).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) })
          : t('3–20 символов: буквы, цифры, _ . -. Менять ник можно раз в неделю.')}</small>
      </form>
      <Toggle on={!!profile.telegram && !!profile.username} disabled={!profile.username || busy === 'telegram'} onChange={(telegram) => patch('telegram', { telegram })}
        label={t('Показывать Telegram в профиле')} hint={profile.username ? `@${profile.username}` : t('В Telegram не задано имя пользователя.')}/>
    </>,
    messages: () => <><p className="set-lead">{t('Бот пишет в Telegram только об этом.')}</p>{NOTIFICATIONS.map((kind) => <Toggle key={kind.id} on={profile.notifications?.[kind.id] !== false} disabled={busy === kind.id}
      onChange={(on) => patch(kind.id, { notifications: { [kind.id]: on } }, { notifications: { ...profile.notifications, [kind.id]: on } })} label={t(kind.label)} hint={t(kind.hint)}/>)}</>,
    site: () => <>
      <div className="set-row"><span><b>{t('Язык')}</b></span><LanguageSwitch/></div>
      {isNewYear() && <Toggle on={lights} onChange={setLights} label={t('Новогодние огни')} hint={t('Гирлянда и снег на страницах сайта.')}/>}
    </>
  };
  return <Modal title={t('Настройки')} icon="settings" size="settings" onClose={onClose}>
    <div className="set-body">
      <nav className="set-nav" aria-label={t('Разделы настроек')}>{SECTIONS.map(([id, icon, label]) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => { setSection(id); setError(''); }}><Icon name={icon}/><span>{t(label)}</span></button>)}</nav>
      <section className="set-main" key={section} aria-busy={!profile && !error}>
        {error && <Notice error>{error}</Notice>}
        {profile ? sections[section]() : !error && [0, 1, 2].map((i) => <span key={i} className="skeleton set-skeleton"/>)}
      </section>
    </div>
  </Modal>;
}
