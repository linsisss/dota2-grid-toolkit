import { useEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';
import { Icon, Modal, Notice } from './Common.jsx';
import { AdminHead, keep, recall, RowsSkeleton, Switch, useToast } from './AdminParts.jsx';
import { Card, Columns, dateOf, DaysTable, number, percent, SERIES, Spark, Table, Tile } from './analytics/charts.jsx';
import { DEVICE_LABELS, PLACE_LABELS, label } from './analytics/labels.js';
import { useReport } from './analytics/use-report.js';
import './analytics/analytics.css';

// «Реклама» (server/site-spot.mjs, asked for on 2026-10-04), admins only. Several banners since 2026-12-26 («сделай
// настройку рекламы нормальную, а не 1 баннер»): each with a picture, a link, its pages and its days; those that
// share a page take turns. The list is the filter of the numbers under it: a click on a banner shows its own, «Все
// баннеры» the advertising as a whole. One period for both. Switches save at once, a banner's window with
// its button; every change goes into «Журнал».
const PLACES = [['landing', 'home', './'], ['grids', 'grid', './workshop'], ['backgrounds', 'image', './workshop?backgrounds'], ['guides', 'guideBook', './guides']];
const PERIODS = [[7, '7 дней'], [30, '30 дней'], [90, '90 дней'], [365, 'Год']];
const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const ctr = (row) => (row.views ? row.clicks / row.views : 0);
const rate = (n) => percent(n, 2);
const plural = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many}`;
const messageOf = (problem) => problem.message;

function stateOf(item, on) {
  if (item.state === 'off') return ['Выключен', ''];
  if (item.state === 'none') return ['Не выбраны страницы', 'wait'];
  if (item.state === 'soon') return [`Начнётся ${day(item.from)}`, 'wait'];
  if (item.state === 'over') return [`Закончился ${day(item.to)}`, ''];
  return on ? [item.to ? `Идёт до ${day(item.to)}` : 'Показывается', 'ok'] : ['Ждёт включения рекламы', 'wait'];
}

export default function AdminSpot({ denied }) {
  const say = useToast(), [spot, setSpot] = useState(() => recall('spot')), [error, setError] = useState(''), [busy, setBusy] = useState(''), [open, setOpen] = useState(null);
  const [days, setDays] = useState(() => { const value = Number(new URLSearchParams(location.search).get('days')); return PERIODS.some(([id]) => id === value) ? value : 30; }), [chosen, setChosen] = useState(0), [tick, setTick] = useState(0);
  const { data: stats, error: lost, busy: counting } = useReport(`/admin/spot/stats?${new URLSearchParams({ days, ...(chosen ? { item: chosen } : {}) })}&_=${tick}`, denied);
  const take = (value) => setSpot(keep('spot', value));
  useEffect(() => { catalogAPI('/admin/spot').then(take, (problem) => { denied(problem); setError(messageOf(problem)); }); }, []);
  const run = async (what, request, note) => {
    setBusy(what); setError('');
    try { const value = await request(); take(value); if (note) say(...[note].flat()); return value; } catch (problem) { denied(problem); setError(messageOf(problem)); return null; } finally { setBusy(''); }
  };
  const patch = (body, note) => run('site', () => catalogAPI('/admin/spot', { method: 'PATCH', body }), note);
  const patchItem = (id, body, note) => run(`item:${id}`, () => catalogAPI(`/admin/spot/items/${id}`, { method: 'PATCH', body }), note);
  const remove = async (item) => {
    setOpen(null);
    const gone = await patchItem(item.id, { removed: true }, [`${nameOf(item)} удалён`, { action: { label: 'Вернуть', run: () => patchItem(item.id, { removed: false }, `${nameOf(item)} возвращён`).then(() => setTick((x) => x + 1)) } }]);
    if (gone) { if (chosen === item.id) setChosen(0); setTick((x) => x + 1); }
  };
  const period = (value) => { const url = new URL(location.href); if (value === 30) url.searchParams.delete('days'); else url.searchParams.set('days', value); history.replaceState(history.state, '', url); setDays(value); };
  if (!spot) return <section className="admin-page"><AdminHead title="Реклама"/>{error ? <Notice error>{error}</Notice> : <RowsSkeleton rows={4} tiles={4}/>}</section>;
  const isMenu = (item) => item.kind === 'menu', banners = spot.items.filter((item) => !isMenu(item)), live = banners.filter((item) => item.state === 'live'), lines = spot.items.filter((item) => isMenu(item) && item.state === 'live');
  const nameOf = (item) => (isMenu(item) ? `Пункт меню «${item.name}»` : `Баннер «${item.name}»`);
  const counts = new Map((stats?.items || []).map((item) => [item.id, item])), gone = (stats?.items || []).filter((item) => item.removed);
  const whole = (stats?.items || []).reduce((sum, item) => ({ views: sum.views + item.views, clicks: sum.clicks + item.clicks }), { views: 0, clicks: 0 });
  const wholeDaily = stats ? stats.days.map((_, i) => stats.items.reduce((sum, item) => sum + item.daily.clicks[i], 0)) : null;
  const hint = !spot.items.length ? 'Баннеров пока нет' : !spot.on ? `Скрыта на всём сайте. ${plural(spot.items.length, 'место', 'места', 'мест')} в списке` : live.length || lines.length ? `На сайте ${[live.length && plural(live.length, 'баннер', 'баннера', 'баннеров'), lines.length && (lines.length > 1 ? plural(lines.length, 'пункт меню', 'пункта меню', 'пунктов меню') : 'пункт меню')].filter(Boolean).join(' и ')}` : 'Включена, но показывать пока нечего';
  const choose = (id) => setChosen(chosen === id ? 0 : id);
  return <section className="admin-page admin-spot">
    <AdminHead title="Реклама" hint={hint}>
      <Switch className="is-boxed" on={spot.on} disabled={busy === 'site'} label={spot.on ? 'Реклама включена' : 'Реклама выключена'} onChange={() => patch({ on: !spot.on }, spot.on ? 'Реклама скрыта на всём сайте' : 'Реклама включена')}/>
      <button type="button" className="catalog-button" onClick={() => setOpen({ kind: 'menu' })}><Icon name="plus"/>Пункт в меню</button>
      <button type="button" className="catalog-button primary" onClick={() => setOpen({})}><Icon name="plus"/>Добавить баннер</button></AdminHead>
    {error && <Notice error>{error}</Notice>}
    {!spot.items.length && !gone.length ? <section className="catalog-empty admin-empty"><Icon name="image"/><h2>Добавь первый баннер</h2><p>Картинка, ссылка и страницы, на которых он стоит. Потом здесь появятся показы и клики.</p>
      <button type="button" className="catalog-button primary" onClick={() => setOpen({})}><Icon name="plus"/>Добавить баннер</button></section> : <>
    <div className="admin-spot-bar">
      <div className="an-segment" role="radiogroup" aria-label="Период">{PERIODS.map(([id, title]) => <button key={id} type="button" role="radio" aria-checked={days === id} onClick={() => period(id)}>{title}</button>)}</div>
      <p>Нажми на строку, чтобы увидеть только её цифры</p>
    </div>
    <div className={`admin-spot-list${counting ? ' is-counting' : ''}`}>
      <div className="admin-spot-row is-names" aria-hidden="true"><span/><span/><span>Показы</span><span>Клики</span><span>CTR</span><span>Клики по дням</span><span/></div>
      <div className={`admin-spot-row is-whole${chosen ? '' : ' is-chosen'}`} onClick={() => setChosen(0)}>
        <span className="admin-spot-thumb"><Icon name="layers" size={22}/></span>
        <span className="admin-spot-name"><button type="button" aria-pressed={!chosen}>Вся реклама</button></span><Numbers row={stats && whole} daily={wholeDaily}/><span/></div>
      {spot.items.map((item) => { const [text, tone] = stateOf(item, spot.on), row = counts.get(item.id);
        return <div key={item.id} className={`admin-spot-row${chosen === item.id ? ' is-chosen' : ''}${item.state === 'live' && spot.on ? '' : ' is-resting'}`} onClick={() => choose(item.id)}>
          {isMenu(item) ? <span className="admin-spot-thumb is-line"><MenuLine icon={item.icon} name={item.name}/></span> : <span className="admin-spot-thumb"><img src={item.small} alt="" loading="lazy" decoding="async"/></span>}
          <span className="admin-spot-name"><button type="button" aria-pressed={chosen === item.id}>{item.name}</button>
            <span className="admin-spot-facts"><span className={`admin-status is-${tone || 'neutral'}`}>{text}</span>{item.places.length > 0 && <small>{isMenu(item) ? 'пункт в меню слева' : item.places.length === PLACES.length ? 'на всех страницах' : item.places.map((id) => PLACE_LABELS[id]).join(', ')}</small>}</span></span>
          <Numbers row={stats && (row || { views: 0, clicks: 0 })} daily={row?.daily.clicks}/>
          <span className="admin-spot-tools" onClick={(event) => event.stopPropagation()}>
            <Switch on={item.on} disabled={busy === `item:${item.id}`} title={item.on ? 'Выключить' : 'Включить'} label={<span className="is-hidden">{item.name}</span>} onChange={() => patchItem(item.id, { on: !item.on }, `«${item.name}» ${item.on ? 'выключен' : 'включён'}`)}/>
            <button type="button" className="catalog-icon" title="Изменить" aria-label={`Изменить «${item.name}»`} onClick={() => setOpen(item)}><Icon name="edit"/></button></span>
        </div>; })}
      {gone.map((item) => <div key={item.id} className={`admin-spot-row is-resting is-gone${chosen === item.id ? ' is-chosen' : ''}`} onClick={() => choose(item.id)}>
        <span className="admin-spot-thumb"><Icon name="trash" size={18}/></span><span className="admin-spot-name"><button type="button" aria-pressed={chosen === item.id}>{item.name}</button><span className="admin-spot-facts"><span className="admin-status">Удалён</span></span></span>
        <Numbers row={item} daily={item.daily.clicks}/><span className="admin-spot-tools" onClick={(event) => event.stopPropagation()}><button type="button" className="catalog-button" onClick={() => patchItem(item.id, { removed: false }, `${nameOf(item)} возвращён`).then(() => setTick((x) => x + 1))}>Вернуть</button></span></div>)}
    </div>
    {lost && !stats ? <Notice error>{lost}</Notice> : !stats ? <RowsSkeleton tiles={4} rows={2}/>
      : <Statistics stats={stats} busy={counting} title={chosen ? counts.get(chosen)?.name || '' : 'Вся реклама'} spot={spot} chosen={chosen}/>}
    <Contact key={spot.contact} value={spot.contact} busy={busy === 'site'} onSave={(contact) => patch({ contact }, contact ? 'Ссылка сохранена' : 'Надпись убрана')}/></>}
    {open?.kind === 'menu' && <Line item={open.id ? open : null} limits={spot.limits} icons={spot.icons} denied={denied} onClose={() => setOpen(null)} onSaved={(value, note) => { take(value); setTick((x) => x + 1); say(note); }} onRemove={remove}/>}
    {open && open.kind !== 'menu' && <Banner item={open.id ? open : null} limits={spot.limits} denied={denied} onClose={() => setOpen(null)} onSaved={(value, note) => { take(value); setTick((x) => x + 1); say(note); }} onRemove={remove}/>}
  </section>;
}

function Numbers({ row, daily }) {
  if (!row) return <><span className="admin-spot-num"/><span className="admin-spot-num"/><span className="admin-spot-num"/><span/></>;
  return <><span className="admin-spot-num" data-name="Показы">{number(row.views)}</span><span className="admin-spot-num" data-name="Клики">{number(row.clicks)}</span><span className="admin-spot-num" data-name="CTR">{row.views ? rate(ctr(row)) : '—'}</span>
    <span className="admin-spot-spark">{daily?.some(Boolean) ? <Spark values={daily} color="#c4b5ed"/> : null}</span></>;
}

function Statistics({ stats, busy, title, spot, chosen }) {
  const { now, before, series, days } = stats, rows = (list, names) => list.map((row) => ({ ...row, label: label(names, row.key), ctr: ctr(row) }));
  const columns = (name) => [{ key: 'label', label: name }, { key: 'views', label: 'Показы', num: true }, { key: 'clicks', label: 'Клики', num: true }, { key: 'ctr', label: 'CTR', num: true, format: rate }];
  const standing = (place) => (spot.on ? spot.items.filter((item) => item.state === 'live' && item.places.includes(place)) : []);
  const table = (key, name, values) => <DaysTable days={days} series={[{ key, label: name, values }]} name={`spot-${key}`}/>;
  return <div className={`an-body admin-spot-stats${busy ? ' is-busy' : ''}`} aria-busy={busy}>
    <h2>{title}<small>{dateOf(stats.from)} – {dateOf(stats.to)}{before.views ? `, проценты к ${dateOf(stats.prevFrom)} – ${dateOf(stats.prevTo)}` : ''}</small></h2>
    <div className="an-tiles">
      <Tile label="Показы" value={now.views} before={before.views} hint="Место видно хотя бы наполовину, раз за сессию на странице"/>
      <Tile label="Клики по рекламе" value={now.clicks} before={before.clicks}/>
      <Tile label="CTR" value={ctr(now)} before={ctr(before)} format={rate} hint="Клики, делённые на показы"/>
      <Tile label="Клики по «Здесь может быть ваша реклама»" value={now.offers} before={before.offers}/>
    </div>
    <div className="an-grid">
      <Card title="Показы по дням" table={table('views', 'Показы', series.views)}><Columns days={days} values={series.views} label="показов"/></Card>
      <Card title="Клики по дням" table={table('clicks', 'Клики', series.clicks)}><Columns days={days} values={series.clicks} label="кликов" color={SERIES[1]}/></Card>
      <Card title="По страницам"><Table name="spot-places" columns={columns('Страница')} rows={rows(stats.places, PLACE_LABELS)} empty="Показов не было"/></Card>
      <Card title="По устройствам"><Table name="spot-devices" columns={columns('Устройство')} rows={rows(stats.devices, DEVICE_LABELS)} empty="Показов не было"/></Card>
      {!chosen && <Card wide title="Что стоит сейчас" hint="несколько баннеров на одной странице показываются по очереди"><div className="admin-spot-now">{[...PLACES, ['menu', 'labelsShow', './workshop']].map(([id, icon, href]) => { const list = standing(id);
        return <a key={id} href={href} target="_blank" rel="noreferrer"><Icon name={icon}/><span><b>{PLACE_LABELS[id]}</b><small>{list.length ? list.map((item) => item.name).join(', ') : 'пусто'}</small></span><Icon name="external" size={15}/></a>; })}</div></Card>}
    </div>
  </div>;
}

// How the line looks in the site's menu.
function MenuLine({ icon, name, on = false }) {
  return <span className={`admin-spot-line${on ? ' is-big' : ''}`}><Icon name={icon}/><span><b>{name || 'Текст пункта'}</b><small>Реклама</small></span></span>;
}

// Where «Здесь может быть ваша реклама» under every banner leads.
function Contact({ value, busy, onSave }) {
  const [text, setText] = useState(value);
  return <form className="admin-panel admin-spot-contact" onSubmit={(event) => { event.preventDefault(); onSave(text.trim()); }}>
    <label><b>Куда ведёт «Здесь может быть ваша реклама»</b><small>Надпись под каждым баннером. Пустое поле убирает её.</small><input type="url" value={text} placeholder="https://" maxLength={500} onChange={(event) => setText(event.target.value)}/></label>
    <button className="catalog-button" disabled={busy || text.trim() === value}>Сохранить</button></form>;
}

// One banner: the picture (picked or dropped, checked before it is sent), its name in the panel, the link, the pages, the days.
function Banner({ item, limits, denied, onClose, onSaved, onRemove }) {
  const [form, setForm] = useState(() => ({ name: item?.name || '', href: item?.href || '', alt: item?.alt || '', places: item?.places || PLACES.map(([id]) => id), from: item?.from || '', to: item?.to || '' }));
  const [dated, setDated] = useState(!!(item?.from || item?.to)), [picked, setPicked] = useState(null), [over, setOver] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const file = useRef(null), made = useRef(item?.id || null), sent = useRef(!!item);
  const set = (change) => setForm((now) => ({ ...now, ...change }));
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);
  const pick = (chosen) => {
    if (!chosen) return;
    if (chosen.size > limits.bytes) return setError('Картинка больше 8 МБ.');
    const url = URL.createObjectURL(chosen), image = new Image();
    image.onerror = () => { URL.revokeObjectURL(url); setError('Это не картинка PNG, JPEG, WebP или GIF.'); };
    image.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = image, ratio = w / h;
      if (w < limits.minWidth || ratio < limits.minRatio || ratio > limits.maxRatio) { URL.revokeObjectURL(url); return setError(w < limits.minWidth ? `Картинка ${w} × ${h}: нужна от ${limits.minWidth} px в ширину.` : `Картинка ${w} × ${h} не подходит по форме: нужна широкая, лучше 1920 × 800.`); }
      setError(''); sent.current = false; setPicked({ file: chosen, url, w, h });
      setForm((now) => ({ ...now, name: now.name || chosen.name.replace(/\.[^.]+$/, '').slice(0, limits.name) }));
    };
    image.src = url;
  };
  const save = async (close) => {
    if (!item && !picked) return setError('Сначала выбери картинку.');
    if (dated && !form.from && !form.to) return setError('Укажи хотя бы одну дату или выбери «Без срока».');
    setBusy(true); setError('');
    try {
      // The picture first; after a mistake in the fields it is not sent again.
      if (picked && !sent.current) {
        const raw = new Uint8Array(await picked.file.arrayBuffer());
        if (made.current) await catalogAPI(`/admin/spot/items/${made.current}/picture`, { method: 'PUT', raw });
        else made.current = (await catalogAPI(`/admin/spot/items?name=${encodeURIComponent(form.name)}`, { method: 'POST', raw })).added;
        sent.current = true;
      }
      const value = await catalogAPI(`/admin/spot/items/${made.current}`, { method: 'PATCH', body: { ...form, ...(dated ? {} : { from: '', to: '' }), ...(item ? {} : { on: true }) } });
      onSaved(value, item ? `Баннер «${form.name}» сохранён` : `Баннер «${form.name}» добавлен`); close();
    } catch (problem) { denied(problem); setError(messageOf(problem)); } finally { setBusy(false); }
  };
  const art = picked || (item && { url: item.image, w: item.width, h: item.height });
  const drop = { onDragOver: (event) => { event.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false), onDrop: (event) => { event.preventDefault(); setOver(false); pick(event.dataTransfer.files[0]); } };
  return <Modal size="md" icon="image" title={item ? 'Баннер' : 'Новый баннер'} onClose={onClose}>{(close) => <form className="admin-spot-form" onSubmit={(event) => { event.preventDefault(); save(close); }}>
    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ display: 'none' }} onChange={(event) => { pick(event.target.files[0]); event.target.value = ''; }}/>
    <button type="button" className={`admin-spot-drop${art ? ' has-art' : ''}${over ? ' is-over' : ''}`} {...drop} onClick={() => file.current.click()}>
      {art ? <><img src={art.url} alt=""/><span className="admin-spot-replace"><Icon name="replace" size={16}/>Заменить</span></>
        : <><Icon name="upload" size={26}/><b>Перетащи картинку или нажми, чтобы выбрать</b><small>Лучше всего 1920 × 800. PNG, JPEG или WebP до 8 МБ, от 960 px в ширину</small></>}</button>
    <div className="admin-spot-fields">
      <label>Название<input value={form.name} required maxLength={limits.name} placeholder="Видно только в админке" onChange={(event) => set({ name: event.target.value })}/></label>
      <label>Куда ведёт<input type="url" value={form.href} maxLength={limits.url} placeholder="https://" onChange={(event) => set({ href: event.target.value })}/></label>
      <label className="is-wide">Что на картинке<input value={form.alt} maxLength={limits.alt} placeholder="Для тех, кто слушает страницу: «Хостинг и домены»" onChange={(event) => set({ alt: event.target.value })}/></label>
    </div>
    <fieldset><legend>Где показывать</legend><div className="admin-spot-places">{PLACES.map(([id, icon]) => { const on = form.places.includes(id);
      return <button key={id} type="button" aria-pressed={on} onClick={() => set({ places: on ? form.places.filter((place) => place !== id) : [...form.places, id] })}><Icon name={on ? 'check' : icon} size={18}/>{PLACE_LABELS[id].replace(/^Мастерская: ./, (text) => text.at(-1).toUpperCase())}</button>; })}</div></fieldset>
    <Term dated={dated} setDated={setDated} form={form} set={set}/>
    {error && <Notice error>{error}</Notice>}
    <footer>{item && <button type="button" className="catalog-button is-danger" disabled={busy} onClick={() => onRemove(item)}><Icon name="trash"/>Удалить</button>}
      <button type="button" className="catalog-button" onClick={close}>Отмена</button><button className="catalog-button primary" disabled={busy}>{busy ? 'Сохраняем…' : item ? 'Сохранить' : 'Добавить'}</button></footer>
  </form>}</Modal>;
}

// Always, or from one day to another.
function Term({ dated, setDated, form, set }) {
  return <fieldset><legend>Сколько показывать</legend><div className="admin-spot-term"><div className="an-segment" role="radiogroup" aria-label="Срок">
    <button type="button" role="radio" aria-checked={!dated} onClick={() => setDated(false)}>Без срока</button><button type="button" role="radio" aria-checked={dated} onClick={() => setDated(true)}>По датам</button></div>
    {dated && <span className="admin-spot-dates"><label>с<input type="date" aria-label="Первый день" value={form.from} max={form.to || undefined} onChange={(event) => set({ from: event.target.value })}/></label>
      <label>по<input type="date" aria-label="Последний день" value={form.to} min={form.from || undefined} onChange={(event) => set({ to: event.target.value })}/></label></span>}</div></fieldset>;
}

// A line of the menu under «Гайды»: the icon, the text, a short one for the narrow menu, the link, the days; how it will look on top.
function Line({ item, limits, icons, denied, onClose, onSaved, onRemove }) {
  const [form, setForm] = useState(() => ({ name: item?.name || '', short: item?.short || '', icon: item?.icon || icons[0], href: item?.href || '', from: item?.from || '', to: item?.to || '' }));
  const [dated, setDated] = useState(!!(item?.from || item?.to)), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const set = (change) => setForm((now) => ({ ...now, ...change })), short = form.short.trim() || form.name.trim().slice(0, limits.short) || 'Коротко';
  const save = async (close) => {
    if (dated && !form.from && !form.to) return setError('Укажи хотя бы одну дату или выбери «Без срока».');
    setBusy(true); setError('');
    try {
      const body = { ...form, ...(dated ? {} : { from: '', to: '' }) };
      const value = await catalogAPI(item ? `/admin/spot/items/${item.id}` : '/admin/spot/menu', { method: item ? 'PATCH' : 'POST', body });
      onSaved(value, item ? `Пункт меню «${form.name}» сохранён` : `Пункт меню «${form.name}» добавлен`); close();
    } catch (problem) { denied(problem); setError(messageOf(problem)); setBusy(false); }
  };
  return <Modal size="md" icon="labelsShow" title={item ? 'Пункт в меню' : 'Новый пункт в меню'} onClose={onClose}>{(close) => <form className="admin-spot-form" onSubmit={(event) => { event.preventDefault(); save(close); }}>
    <div className="admin-spot-looks">
      <figure><MenuLine icon={form.icon} name={form.name} on/><figcaption>Меню на компьютере, под «Гайдами»</figcaption></figure>
      <figure><span className="admin-spot-line is-narrow"><Icon name={form.icon}/><b>{short}</b><small>Реклама</small></span><figcaption>Узкое меню</figcaption></figure>
      <figure><span className="admin-spot-line is-phone"><Icon name={form.icon}/><small>Реклама</small></span><figcaption>Телефон</figcaption></figure>
    </div>
    <div className="admin-spot-fields">
      <label>Текст, до {limits.menu} знаков<input value={form.name} required maxLength={limits.menu} placeholder="Пополнение Steam" onChange={(event) => set({ name: event.target.value })}/></label>
      <label>Коротко, до {limits.short} знаков<input value={form.short} maxLength={limits.short} placeholder="Steam" onChange={(event) => set({ short: event.target.value })}/></label>
      <label className="is-wide">Куда ведёт<input type="url" value={form.href} required maxLength={limits.url} placeholder="https://" onChange={(event) => set({ href: event.target.value })}/></label>
    </div>
    <fieldset><legend>Иконка</legend><div className="admin-spot-icons" role="radiogroup" aria-label="Иконка">{icons.map((name, at) => <button key={name} type="button" role="radio" aria-checked={form.icon === name} aria-label={`Иконка ${at + 1}`} onClick={() => set({ icon: name })}><Icon name={name}/></button>)}</div></fieldset>
    <Term dated={dated} setDated={setDated} form={form} set={set}/>
    {error && <Notice error>{error}</Notice>}
    <footer>{item && <button type="button" className="catalog-button is-danger" disabled={busy} onClick={() => onRemove(item)}><Icon name="trash"/>Удалить</button>}
      <button type="button" className="catalog-button" onClick={close}>Отмена</button><button className="catalog-button primary" disabled={busy}>{busy ? 'Сохраняем…' : item ? 'Сохранить' : 'Добавить'}</button></footer>
  </form>}</Modal>;
}
