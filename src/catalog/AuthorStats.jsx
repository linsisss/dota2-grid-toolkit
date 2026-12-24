import { useEffect, useState } from 'react';
import { Icon, Notice } from './Common.jsx';
import { catalogAPI, CATALOG_PATH, CUSTOMIZE_PATH, GUIDES_PATH } from './api.js';
import { locale, t } from '../../scripts/i18n.mjs';

// «Статистика» of one's own profile (server/author-stats.mjs): the last 30 days as bars — downloads or likes,
// never both on one axis — and every work with its numbers, in the order of the chosen column.
const number = (value) => value.toLocaleString(locale);
const dayText = (day, format = { day: 'numeric', month: 'long' }) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, format);
// A phone has room for four numbers: without the last seven days.
const narrow = () => matchMedia('(max-width: 640px)').matches;
const COLUMNS = () =>
  [
    ['downloads', 'week', t('За 7 дней')],
    ['downloads', 'month', t('За 30 дней')],
    ['downloads', 'all', t('Всего')],
    ['likes', 'week', t('За 7 дней')],
    ['likes', 'month', t('За 30 дней')],
    ['likes', 'all', t('Всего')]
  ].filter(([, part]) => part !== 'week' || !narrow());
const LINKS = {
  grid: (item) => `${CATALOG_PATH}?id=${item.id}`,
  background: (item) => `${CUSTOMIZE_PATH}?background=${item.id}`,
  guide: (item) => `${GUIDES_PATH}?id=${item.id}`
};
const pictures = {
  grid: (item) => `/api/catalog/preview/work/${item.id}.jpg?revision=${item.revision}`,
  background: (item) => `/api/catalog/backgrounds/${item.id}/poster.jpg`
};
const MORE = 20;

function Days({ days, metric }) {
  const [at, setAt] = useState(-1),
    top = Math.max(1, ...days.map((day) => day[metric])),
    shown = days[at];
  const name = metric === 'likes' ? t('лайков') : t('скачиваний');
  return (
    <figure className="author-days" onPointerLeave={() => setAt(-1)}>
      <figcaption>
        {shown ? (
          <>
            <b>{number(shown[metric])}</b> {name} · {dayText(shown.day)}
          </>
        ) : (
          <>
            <b>{number(days.reduce((sum, day) => sum + day[metric], 0))}</b> {name} ·{' '}
            {t('за 30 дней')}
          </>
        )}
      </figcaption>
      <div
        className="author-bars"
        role="img"
        aria-label={t('По дням: от {from} до {to}', {
          from: dayText(days[0].day),
          to: dayText(days.at(-1).day)
        })}
      >
        {days.map((day, i) => (
          <span
            key={day.day}
            className={at === i ? 'is-on' : ''}
            onPointerEnter={() => setAt(i)}
            onPointerDown={() => setAt(i)}
          >
            <i style={{ height: day[metric] ? `max(3px, ${(day[metric] / top) * 100}%)` : 0 }} />
          </span>
        ))}
      </div>
      <div className="author-axis" aria-hidden="true">
        <span>{dayText(days[0].day)}</span>
        <span>{t('сегодня')}</span>
      </div>
    </figure>
  );
}

export default function AuthorStats() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [metric, setMetric] = useState('downloads'),
    [sort, setSort] = useState('downloads.month'),
    [all, setAll] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    catalogAPI('/profile/stats', { signal: c.signal }).then(setData, (problem) => {
      if (!c.signal.aborted) setError(problem.message);
    });
    return () => c.abort();
  }, []);
  if (!data) return error ? <Notice error>{error}</Notice> : <p role="status">{t('Загружаем…')}</p>;
  if (!data.items.length)
    return (
      <section className="catalog-empty creator-empty">
        <h2>{t('Пока нечего считать')}</h2>
        <p>
          {t(
            'Когда твою сетку, фон или гайд опубликуют, здесь будет видно, сколько раз работу скачали и сколько у неё лайков.'
          )}
        </p>
      </section>
    );
  const [by, span] = sort.split('.'),
    value = (item) => item[by]?.[span] ?? -1;
  const items = [...data.items].sort(
      (a, b) => value(b) - value(a) || b.likes.all - a.likes.all || b.created - a.created
    ),
    shown = all ? items : items.slice(0, MORE);
  const sum = (key, part) =>
    data.items.reduce((total, item) => total + (item[key]?.[part] || 0), 0);
  return (
    <section className="author-stats" aria-label={t('Статистика')}>
      <div className="author-head">
        <div className="catalog-tabs" role="group" aria-label={t('Что показать')}>
          <button
            type="button"
            aria-pressed={metric === 'downloads'}
            onClick={() => setMetric('downloads')}
          >
            {t('Скачивания')}
            <span className="catalog-count">{number(sum('downloads', 'all'))}</span>
          </button>
          <button
            type="button"
            aria-pressed={metric === 'likes'}
            onClick={() => setMetric('likes')}
          >
            {t('Лайки')}
            <span className="catalog-count">{number(sum('likes', 'all'))}</span>
          </button>
        </div>
        <p className="catalog-muted creator-private">
          <Icon name="lock" size={14} />
          {t('Видно только тебе')}
        </p>
      </div>
      <Days days={data.daily} metric={metric} />
      <div className="author-table">
        <table>
          <thead>
            <tr>
              <th rowSpan={2}>{t('Работа')}</th>
              <th colSpan={narrow() ? 2 : 3}>{t('Скачивания')}</th>
              <th colSpan={narrow() ? 2 : 3}>{t('Лайки')}</th>
            </tr>
            <tr>
              {COLUMNS().map(([key, part, name]) => (
                <th
                  key={`${key}.${part}`}
                  aria-sort={sort === `${key}.${part}` ? 'descending' : undefined}
                >
                  <button type="button" onClick={() => setSort(`${key}.${part}`)}>
                    {name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={`${item.kind}:${item.id}`}>
                <th scope="row">
                  <a href={LINKS[item.kind](item)}>
                    <span className="author-picture">
                      {pictures[item.kind] ? (
                        <img
                          src={pictures[item.kind](item)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <Icon name="guides" />
                      )}
                    </span>
                    <span>
                      <b>{item.title}</b>
                      <small>
                        {item.kind === 'grid'
                          ? t('Сетка')
                          : item.kind === 'background'
                            ? t('Фон')
                            : t('Гайд')}{' '}
                        · {new Date(item.created).toLocaleDateString(locale)}
                      </small>
                    </span>
                  </a>
                </th>
                {COLUMNS().map(([key, part]) => (
                  <td
                    key={`${key}.${part}`}
                    className={sort === `${key}.${part}` ? 'is-sorted' : ''}
                  >
                    {item[key] ? number(item[key][part]) : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && items.length > MORE && (
        <button type="button" className="catalog-button" onClick={() => setAll(true)}>
          {t('Показать все: {count}', { count: items.length })}
        </button>
      )}
      <p className="catalog-muted author-note">
        {t(
          'Скачивание считается один раз в день от одного человека; счёт идёт с {date}. Для гайдов считаются только лайки.',
          {
            date: dayText(data.since, { day: 'numeric', month: 'long', year: 'numeric' }).replace(
              /\s*г\.$/,
              ''
            )
          }
        )}
      </p>
    </section>
  );
}
