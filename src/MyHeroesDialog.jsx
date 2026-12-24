import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { catalogAPI } from './catalog/api.js';
import {
  META_POSITIONS,
  META_SIZES,
  MY_CAPTIONS,
  MY_PERIODS,
  myHeroes
} from '../scripts/hero-meta.mjs';
import { Icon } from './Icon.jsx';
import { locale, t, translateMessage } from '../scripts/i18n.mjs';
import { KNOWN_HEROES, MetaRow, Section, Shimmer, Switch } from './MetaDialog.jsx';

// «Мои герои» (2026-12-24): a grid of the heroes a person plays, by position, from their Steam profile —
// matches and win rate under each, as STRATZ counts them (server/my-heroes.mjs). The meta grid's window and
// layout (MetaDialog.jsx, core addMetaConfig); a position never played has no group.
const KEPT = 'gridstudio.my-heroes';
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEPT)) || {};
  } catch {
    return {};
  }
};
const keep = (value) => {
  try {
    localStorage.setItem(KEPT, JSON.stringify(value));
  } catch {
    /* Asked again next time. */
  }
};
const PERIOD_NAMES = () => ({ quarter: t('3 месяца'), year: t('Год'), all: t('Всё время') });
// Whole per cents: a few matches give no tenths, and «100,0» would run into the next hero’s number.
const winText = (hero) => String(Math.round(hero.winRate * 100));
const lines = (hero) => [hero.matches.toLocaleString(locale), winText(hero)];

export function MyHeroesDialog({ editor }) {
  const dialog = useRef(null),
    field = useRef(null),
    last = useRef(0);
  const [profile, setProfile] = useState(() => String(read().profile || '')),
    [period, setPeriod] = useState(() =>
      MY_PERIODS.includes(read().period) ? read().period : 'year'
    );
  const [order, setOrder] = useState('matches'),
    [size, setSize] = useState(10),
    [data, setData] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useLayoutEffect(() => {
    const trigger = document.activeElement,
      node = dialog.current;
    node.showModal();
    field.current?.focus();
    return () => {
      node.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  const load = async (next = period) => {
    const value = profile.trim(),
      id = ++last.current;
    if (!value) return;
    setBusy(true);
    setError('');
    try {
      const found = await catalogAPI('/heroes/mine', {
        method: 'POST',
        body: { profile: value, period: next },
        signal: AbortSignal.timeout(30000)
      });
      if (id !== last.current) return;
      setData(found);
      keep({ profile: value, period: next });
    } catch (problem) {
      if (id === last.current) {
        setData(null);
        setError(translateMessage(problem.message) || t('STRATZ не отвечает. Попробуй позже.'));
      }
    } finally {
      if (id === last.current) setBusy(false);
    }
  };
  // The profile of the last time is asked for at once.
  useEffect(() => {
    if (profile) load();
    return () => {
      last.current++;
    };
  }, []);
  const groups = useMemo(
    () =>
      data && data.positions.map((rows) => myHeroes(rows, { order, size, known: KNOWN_HEROES })),
    [data, order, size]
  );
  const total = groups ? groups.reduce((sum, rows) => sum + rows.length, 0) : 0;
  const close = () => editor.closeMeta();
  function apply() {
    editor.addMetaGrid(
      t('Мои герои'),
      t('МОИ ГЕРОИ'),
      groups.map((rows) => rows.map((hero) => hero.id)),
      {
        labels: groups.map((rows) => rows.map(lines)),
        captions: MY_CAPTIONS,
        compact: true,
        legend: [`STRATZ · ${PERIOD_NAMES()[data.period].toUpperCase()}`],
        done: t('Сетка твоих героев добавлена в файл')
      }
    );
  }
  return (
    <dialog
      className="meta-dialog"
      ref={dialog}
      aria-labelledby="mineTitle"
      aria-describedby="mineLead"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header className="meta-header">
        <span className="meta-header-icon" aria-hidden="true">
          <Icon name="user" />
        </span>
        <div>
          <h2 id="mineTitle">{t('Сетка из моих героев')}</h2>
          <p id="mineLead">
            {t(
              'Герои, на которых ты играешь, по позициям: под каждым — сколько матчей и какой винрейт. Сетка добавится в файл отдельной, остальные не изменятся.'
            )}
          </p>
        </div>
        <button className="icon-button" aria-label={t('Закрыть')} onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="meta-body">
        <Section label={t('Профиль Steam')}>
          <form
            className="mine-profile"
            onSubmit={(event) => {
              event.preventDefault();
              load();
            }}
          >
            <input
              ref={field}
              value={profile}
              maxLength={256}
              onChange={(event) => setProfile(event.target.value)}
              aria-label={t('Ссылка на профиль Steam или код друга')}
              placeholder="steamcommunity.com/id/…"
              autoComplete="off"
              spellCheck="false"
            />
            <button className="button secondary" disabled={busy || !profile.trim()}>
              {busy ? t('Ищем…') : t('Показать героев')}
            </button>
          </form>
          <p className="mine-hint">
            {t('Ссылка на профиль или код друга из Dota. Входить в Steam не нужно.')}
          </p>
        </Section>
        {(data || busy || error) && (
          <Section
            label={t('Так будет в сетке')}
            aside={
              data && (
                <span className="mine-switches">
                  <Switch
                    label={t('За какое время')}
                    value={period}
                    options={MY_PERIODS.map((id) => [id, PERIOD_NAMES()[id]])}
                    onChange={(value) => {
                      setPeriod(value);
                      load(value);
                    }}
                  />
                  <Switch
                    label={t('Порядок героев')}
                    value={order}
                    options={[
                      ['matches', t('По матчам')],
                      ['wins', t('По винрейту')]
                    ]}
                    onChange={setOrder}
                  />
                  <Switch
                    label={t('Героев в группе')}
                    value={size}
                    options={META_SIZES.map((value) => [value, value])}
                    onChange={setSize}
                  />
                </span>
              )
            }
          >
            <div
              className="meta-preview"
              key={`${data?.accountId}:${data?.period}:${order}:${size}:${busy}`}
            >
              {error ? (
                <p className="meta-error" role="alert">
                  <Icon name="alert" />
                  {error}
                </p>
              ) : busy ? (
                <Shimmer rows={2} />
              ) : !total ? (
                <p className="meta-note" role="status">
                  {data.open
                    ? t('За это время матчей не нашлось. Попробуй период побольше.')
                    : t(
                        'История матчей закрыта, поэтому STRATZ её не видит. В Dota: «Настройки» → «Сообщество» → «Общедоступная история матчей», через некоторое время матчи появятся.'
                      )}
                </p>
              ) : (
                <>
                  {!data.open && (
                    <p className="meta-note" role="status">
                      {t(
                        'История матчей закрыта: видна только часть старых матчей. Открыть её можно в Dota: «Настройки» → «Сообщество» → «Общедоступная история матчей».'
                      )}
                    </p>
                  )}
                  {groups.map(
                    (rows, i) =>
                      rows.length > 0 && (
                        <MetaRow
                          key={i}
                          title={t(META_POSITIONS[i])}
                          captions={MY_CAPTIONS}
                          heroes={rows.map((hero) => ({
                            id: hero.id,
                            lines: lines(hero),
                            title: t('матчей: {count}, винрейт {win}%', {
                              count: hero.matches,
                              win: winText(hero)
                            })
                          }))}
                        />
                      )
                  )}
                  {order === 'wins' && (
                    <p className="mine-hint">
                      {t('По винрейту — среди героев, на которых сыграно от 5 матчей.')}
                    </p>
                  )}
                </>
              )}
            </div>
          </Section>
        )}
      </div>
      <footer className="meta-footer">
        <p className="meta-source">
          <a href="https://stratz.com" target="_blank" rel="noreferrer">
            Powered by STRATZ
          </a>
          <span> </span>
        </p>
        <button className="button secondary" onClick={close}>
          {t('Отмена')}
        </button>
        <button className="button primary" disabled={busy || !total} onClick={apply}>
          {t('Создать сетку')}
        </button>
      </footer>
    </dialog>
  );
}
