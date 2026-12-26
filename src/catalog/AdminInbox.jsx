import { useContext, useEffect, useRef, useState } from 'react';
import { catalogAPI } from './api.js';
import { Icon } from './Common.jsx';
import { Arrivals, QueueFrame, QueueList, QueueSkeleton, ReviewSkeleton } from './ModerationQueue.jsx';
import { keep, recall, useToast } from './AdminParts.jsx';
import { WorkReview, workEntry } from './Moderation.jsx';
import { ArtReview, artEntry } from './ArtModeration.jsx';
import { BackgroundReview, backgroundEntry } from './BackgroundModeration.jsx';
import { GuideReview, guideEntry } from './GuideModeration.jsx';
import { WidgetReview, widgetEntry } from './WidgetModeration.jsx';

// «Входящие» (asked for on 2026-10-02 as part of a quicker admin panel): everything that waits for a
// decision — new grids, arts, backgrounds, widgets and guides, their updates, and reports — in one list,
// oldest first, each reviewed as in its own section. A decision moves to the next one.
const SOURCES = [['works', 'pending'], ['works', 'reports'], ['arts', 'pending'], ['backgrounds', 'pending'], ['backgrounds', 'reports'], ['widgets', 'pending'], ['guides', 'pending'], ['guides', 'reports']];
const KINDS = {
  works: { label: 'Сетка', entry: workEntry, Review: WorkReview },
  arts: { label: 'Арт', entry: artEntry, Review: ArtReview },
  backgrounds: { label: 'Фон', entry: backgroundEntry, Review: BackgroundReview },
  widgets: { label: 'Виджет', entry: widgetEntry, Review: WidgetReview },
  guides: { label: 'Гайд', entry: guideEntry, Review: GuideReview }
};
const SHOWS = [['all', 'Всё'], ['pending', 'На проверке'], ['reports', 'Жалобы']];

export default function AdminInbox({ denied, onChanged }) {
  const arrivals = useContext(Arrivals), say = useToast();
  const [entries, setEntries] = useState(() => recall('inbox')), [selected, setSelected] = useState(() => entries?.[0]?.key ?? null), [show, setShow] = useState('all');
  const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const position = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(SOURCES.map(([kind, filter]) => catalogAPI(`/admin/${kind}?filter=${filter}`, { signal: controller.signal })
      .then((data) => data.items.map((item) => ({ key: `${kind}:${filter}:${item.id}`, kind, filter, item, at: item.updated || item.created || 0 })))))
      .then((lists) => {
        const all = lists.flat().sort((a, b) => a.at - b.at);
        setEntries(keep('inbox', all));
        setSelected((current) => (all.some((entry) => entry.key === current) ? current : all[Math.min(position.current, all.length - 1)]?.key ?? null));
      }, (problem) => { if (controller.signal.aborted) return; denied(problem); setError(problem.message); });
    return () => controller.abort();
  }, [refresh, arrivals]);
  const visible = entries?.filter((entry) => show === 'all' || entry.filter === show) || [];
  useEffect(() => { position.current = Math.max(0, visible.findIndex((entry) => entry.key === selected)); }, [selected, entries, show]);
  async function run(request, note = 'Готово') {
    setBusy(true); setError('');
    try { await request(); setRefresh((x) => x + 1); say(note); onChanged(); } catch (problem) { denied(problem); setError(problem.message); } finally { setBusy(false); }
  }
  const counts = { all: entries?.length || 0, pending: entries?.filter((entry) => entry.filter === 'pending').length || 0, reports: entries?.filter((entry) => entry.filter === 'reports').length || 0 };
  const current = visible.find((entry) => entry.key === selected) || null;
  const kind = current && KINDS[current.kind];
  return <QueueFrame title="Входящие" tabs={SHOWS.map(([value, name]) => [value, name, counts[value]])} active={show} onTab={setShow} error={error}
    list={!entries ? !error && <QueueSkeleton/> : visible.length > 0 && <QueueList items={visible} selected={selected} onSelect={setSelected} label="Входящие" keyOf={(entry) => entry.key} entry={(entry) => KINDS[entry.kind].entry(entry.item, KINDS[entry.kind].label)}/>}>
    {!entries ? !error && <ReviewSkeleton label="Собираем входящие"/> : !visible.length ? <section className="catalog-empty admin-empty"><Icon name="check"/><h2>Всё разобрано</h2>
      <p>Новые заявки и жалобы появятся здесь и в топике модерации в Telegram.</p></section>
      : current && <kind.Review key={`${current.key}:${JSON.stringify([current.item.status, current.item.title, current.item.reports?.length, current.item.updated])}`} item={current.item} queue={{ busy, run }}/>}
  </QueueFrame>;
}
