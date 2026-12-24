import { useEffect, useRef, useState } from 'react';
import {
  CATALOG_LIMITS,
  CATALOG_TAGS,
  normalizeCatalogGrid
} from '../../scripts/catalog-document.mjs';
import { t, translateMessage } from '../../scripts/i18n.mjs';
import { track } from '../site-stats.js';
import GridPreview from './GridPreview.jsx';
import { Captcha, Icon, Modal, Notice, rich, useCatalogConfig } from './Common.jsx';
import { catalogAPI, CATALOG_PATH, RULES_PATH } from './api.js';
import { useAccount } from './Account.jsx';

// «Загрузить пачкой» (2026-12-24, asked for by the authors who publish dozens of grids): several JSON files, or
// one with many grids inside, become a list — each grid with its preview, name, tags and a tick — and go to
// moderation one after another. The check for people is passed once (server/work-batches.mjs); every grid is
// its own submission, so one refused (a duplicate, a mistake in the file) does not stop the others.
const random = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
async function gridsOf(file) {
  if (file.size > 20_000_000) throw new Error(t('Файл больше 20 МБ.'));
  let json;
  try {
    json = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(t('Это не файл сетки Dota.'));
  }
  if (json?.version !== 3 || !Array.isArray(json.configs) || !json.configs.length)
    throw new Error(t('Это не файл сетки Dota.'));
  return json.configs.map((config, index) => {
    const name =
      String(config?.config_name || file.name.replace(/\.json$/i, ''))
        .trim()
        .slice(0, 80) || t('Сетка {n}', { n: index + 1 });
    const row = {
      key: crypto.randomUUID(),
      token: random(),
      title: name,
      tags: null,
      on: true,
      state: '',
      error: '',
      duplicate: ''
    };
    try {
      return { ...row, ...normalizeCatalogGrid({ version: 3, configs: [config] }) };
    } catch (error) {
      return { ...row, on: false, grid: null, error: translateMessage(error.message) };
    }
  });
}

function Tags({ value, onChange, disabled }) {
  return (
    <div className="catalog-tags">
      {CATALOG_TAGS.map((tag) => (
        <button
          type="button"
          key={tag}
          aria-pressed={value.includes(tag)}
          disabled={disabled || (!value.includes(tag) && value.length === 3)}
          onClick={() =>
            onChange(value.includes(tag) ? value.filter((one) => one !== tag) : [...value, tag])
          }
        >
          {t(tag)}
        </button>
      ))}
    </div>
  );
}

export default function BatchUpload({ onClose }) {
  const auth = useAccount(),
    { config, error: configError } = useCatalogConfig();
  const [rows, setRows] = useState([]),
    [common, setCommon] = useState([]),
    [open, setOpen] = useState(''),
    [allowance, setAllowance] = useState(null);
  const [captcha, setCaptcha] = useState(''),
    [reset, setReset] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [over, setOver] = useState(false);
  const stop = useRef(false),
    input = useRef(null);
  const load = () => catalogAPI('/works/batch').then(setAllowance, () => {});
  useEffect(() => {
    load();
    return () => {
      stop.current = true;
    };
  }, []);
  const patch = (key, value) =>
    setRows((list) => list.map((row) => (row.key === key ? { ...row, ...value } : row)));
  const chosen = rows.filter((row) => row.on && row.grid && row.state !== 'sent'),
    sent = rows.filter((row) => row.state === 'sent').length;
  const left = allowance ? allowance.left : CATALOG_LIMITS.accountDaily,
    count = Math.min(chosen.length, left),
    unnamed = chosen.some((row) => !row.title.trim());

  async function add(files) {
    setError('');
    const problems = [],
      found = [];
    for (const file of files)
      try {
        found.push(...(await gridsOf(file)));
      } catch (problem) {
        problems.push(`${file.name}: ${problem.message}`);
      }
    setRows((list) => [...list, ...found].slice(0, CATALOG_LIMITS.batch));
    if (rows.length + found.length > CATALOG_LIMITS.batch)
      problems.push(
        t('За раз — до {count} сеток, остальные не добавлены.', { count: CATALOG_LIMITS.batch })
      );
    if (problems.length) setError(problems.join(' '));
  }
  async function send() {
    const queue = chosen.slice(0, count);
    setBusy(true);
    setError('');
    stop.current = false;
    let done = 0;
    try {
      const { ticket } = await catalogAPI('/works/batch', {
        method: 'POST',
        body: { captcha, count: queue.length }
      });
      for (const row of queue) {
        if (stop.current) break;
        patch(row.key, { state: 'sending', error: '', duplicate: '' });
        try {
          await catalogAPI('/works', {
            method: 'POST',
            body: {
              title: row.title,
              credit: '',
              tags: row.tags || common,
              grid: row.grid,
              batch: ticket,
              requestId: row.key,
              managementToken: row.token
            },
            signal: AbortSignal.timeout(60000)
          });
          done++;
          patch(row.key, { state: 'sent' });
        } catch (problem) {
          patch(row.key, {
            state: 'failed',
            error: problem.message,
            duplicate: problem.duplicateId || ''
          });
          // The day's limit, a pause or a restriction stops the rest too: they would get the same answer.
          if ([403, 429, 503].includes(problem.status)) {
            setError(problem.message);
            break;
          }
        }
      }
    } catch (problem) {
      setError(problem.message);
    }
    if (done) track('workshop.batch', { count: done });
    setBusy(false);
    setReset((value) => value + 1);
    load();
  }

  return (
    <Modal
      title={t('Загрузить пачкой')}
      icon="workshop"
      size="lg"
      onClose={onClose}
      lead={t(
        'Несколько файлов или один со всеми сетками — каждая уйдёт на проверку отдельной работой.'
      )}
    >
      <div className="batch">
        <div className="batch-list">
          <button
            type="button"
            className={`batch-drop${over ? ' is-over' : ''}${rows.length ? ' is-small' : ''}`}
            disabled={busy}
            onClick={() => input.current.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              if (!busy) add([...event.dataTransfer.files]);
            }}
          >
            <Icon name="plus" />
            <span>
              <b>{rows.length ? t('Добавить ещё файлы') : t('Выбери файлы сеток')}</b>
              {!rows.length && (
                <small>
                  {t(
                    'hero_grid_config.json или файлы, скачанные из редактора. Можно перетащить сюда.'
                  )}
                </small>
              )}
            </span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            multiple
            className="catalog-file"
            onChange={(event) => {
              add([...event.target.files]);
              event.target.value = '';
            }}
          />
          {rows.length > 0 && (
            <ul className="batch-rows">
              {rows.map((row) => (
                <li
                  key={row.key}
                  className={`${row.on ? '' : 'is-off'}${row.state ? ` is-${row.state}` : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={row.on}
                    disabled={busy || !row.grid || row.state === 'sent'}
                    onChange={(event) => patch(row.key, { on: event.target.checked })}
                    aria-label={t('Отправить «{title}»', { title: row.title })}
                  />
                  <span className="batch-preview">
                    {row.grid ? (
                      <GridPreview grid={row.grid} title={row.title} />
                    ) : (
                      <Icon name="alert" />
                    )}
                  </span>
                  <div className="batch-fields">
                    <input
                      type="text"
                      value={row.title}
                      maxLength={80}
                      disabled={busy || row.state === 'sent'}
                      onChange={(event) => patch(row.key, { title: event.target.value })}
                      aria-label={t('Название')}
                    />
                    <small>
                      {row.state === 'sent' ? (
                        t('На проверке')
                      ) : row.state === 'sending' ? (
                        t('Отправляем…')
                      ) : row.error ? (
                        <span className="batch-error">
                          {row.error}
                          {row.duplicate && (
                            <>
                              {' '}
                              <a
                                href={`${CATALOG_PATH}?id=${row.duplicate}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {t('Открыть сетку')}
                              </a>
                            </>
                          )}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="catalog-link"
                          disabled={busy}
                          onClick={() => setOpen(open === row.key ? '' : row.key)}
                        >
                          {(row.tags || common).length
                            ? (row.tags || common).map((tag) => t(tag)).join(', ')
                            : t('Без тегов')}
                        </button>
                      )}
                    </small>
                    {open === row.key && row.state !== 'sent' && (
                      <Tags
                        value={row.tags || common}
                        disabled={busy}
                        onChange={(tags) => patch(row.key, { tags })}
                      />
                    )}
                  </div>
                  {row.state === 'sent' ? (
                    <Icon name="check" />
                  ) : (
                    <button
                      type="button"
                      className="catalog-icon"
                      disabled={busy}
                      aria-label={t('Убрать «{title}» из списка', { title: row.title })}
                      onClick={() => setRows((list) => list.filter((one) => one.key !== row.key))}
                    >
                      <Icon name="close" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="catalog-form-fields batch-side">
          <fieldset>
            <legend>
              {t('Теги для всех')} <span className="catalog-muted">{t('до трёх')}</span>
            </legend>
            <Tags value={common} onChange={setCommon} disabled={busy} />
          </fieldset>
          <p className="catalog-muted">
            {t('Теги отдельной сетки меняются в списке.')}{' '}
            {auth.user?.nickname ? t('Подпись у всех — {name}.', { name: auth.user.nickname }) : ''}
          </p>
          {allowance?.limit && (
            <p className="batch-limit">
              <span>{t('Сегодня можно отправить ещё')}</span>
              <b>{t('{left} из {limit}', { left: allowance.left, limit: allowance.limit })}</b>
            </p>
          )}
          {chosen.length > left && (
            <Notice>
              {t('Отправятся первые {count}: остальные — когда лимит за сутки освободится.', {
                count
              })}
            </Notice>
          )}
          <p className="catalog-muted">
            {rich(t('Отправляя сетки, ты принимаешь {rules}.'), {
              rules: (
                <a
                  className="catalog-inline-link"
                  href={RULES_PATH}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('правила мастерской')}
                </a>
              )
            })}
          </p>
          {(chosen.length > 0 || busy) && (
            <Captcha config={config} onToken={setCaptcha} reset={reset} hideSuccess />
          )}
          {(error || configError) && <Notice error>{error || configError}</Notice>}
          {config?.paused && <Notice>{t('Приём временно приостановлен. Попробуй позже.')}</Notice>}
          {sent > 0 && !busy && (
            <Notice>
              {t('Отправлено на проверку: {count}. После одобрения сетки появятся в мастерской.', {
                count: sent
              })}{' '}
              <a href={`${CATALOG_PATH}?mine=1`}>{t('Мои публикации')}</a>
            </Notice>
          )}
          {busy ? (
            <button
              type="button"
              className="catalog-button"
              onClick={() => {
                stop.current = true;
              }}
            >
              {t('Остановить')}
            </button>
          ) : (
            <button
              type="button"
              className="catalog-button primary"
              disabled={!count || unnamed || !captcha || !config || config.paused}
              onClick={send}
            >
              {count ? t('Отправить на проверку: {count}', { count }) : t('Отправить на проверку')}
              <Icon name="arrow" />
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
