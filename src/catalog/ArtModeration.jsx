import { useState } from 'react';
import { ART_CATEGORIES } from '../../scripts/art-document.mjs';
import { ArtPreview, DOTA_GRID } from '../ArtPreview.jsx';
import { catalogAPI } from './api.js';
import { doneNote, Queue, QueueRow, reasonNote, useQueue } from './ModerationQueue.jsx';
import { MetaFields, metaBy, ReviewLayout } from './AdminReview.jsx';
import { creatorText } from './Creator.jsx';

const TABS = [['pending', 'На проверке'], ['approved', 'В библиотеке'], ['hidden', 'Скрыты и отклонены']];
const STATUS = { pending: ['На проверке', 'wait'], approved: ['В библиотеке', 'ok'], hidden: ['Скрыт', 'bad'], rejected: ['Отклонён', 'bad'] };

// A row of the list (here and in «Входящие»).
// An art from the editor (`rows`) is rows of glyphs where they stand, not lines of text.
const size = (art) => (art.rows ? `из редактора, строк символов: ${art.rows.length}` : `строк: ${art.text.split('\n').length}`);
export const artEntry = (art, kind = '') => <QueueRow kind={kind} thumb={<ArtPreview art={art}/>} title={art.name} who={creatorText(art, 'Без подписи')} at={art.updated || art.created}
  notes={[art.status === 'pending' && ['Новая заявка'], [art.category]]}/>;

// Arts sent for the editor's library, in the admin panel.
export default function ArtModeration({ denied, onChanged }) {
  const queue = useQueue('arts', 'pending', denied, onChanged), { item } = queue;
  return <Queue queue={queue} tabs={TABS} title="Готовые арты" entry={artEntry}>
    {/* A fresh form per art and after its name, category or author were saved. */}
    {item && <ArtReview key={[item.id, item.name, item.category, item.author, item.credit, item.status].join('\n')} item={item} queue={queue}/>}
  </Queue>;
}

export function ArtReview({ item, queue: { busy, run } }) {
  // A signed-in author's art is signed by their profile: only «по мотивам» is edited (as for grids).
  const by = metaBy(item);
  const [meta, setMeta] = useState({ name: item.name, category: item.category, [by]: item[by] || '' });
  const send = (action, extra = {}) => catalogAPI(`/admin/arts/${item.id}`, { method: 'POST', body: { action, ...extra } });
  const changed = ['name', 'category', by].some((key) => meta[key] !== (item[key] || ''));
  // Approving with corrections saves them first.
  const decide = (action, reason = '') => run(async () => { if (changed && action === 'approve') await send('edit', meta); await send(action, { reason }); }, doneNote(action, meta.name));
  const [text, tone] = STATUS[item.status] || [item.status, 'neutral'];
  const actions = item.status === 'pending' ? [
    { id: 'approve', label: changed ? 'Сохранить и одобрить' : 'Одобрить', icon: 'check', tone: 'primary', key: 'a', run: () => decide('approve') },
    { id: 'reject', label: 'Отклонить', icon: 'close', key: 'r', reason: { kind: 'arts', required: true }, run: (reason) => decide('reject', reason) }
  ] : item.status === 'approved' ? [
    { id: 'hide', label: 'Скрыть из библиотеки', icon: 'eyeOff', tone: 'danger', key: 'h', reason: { confirm: 'Скрыть' }, run: (reason) => decide('hide', reason) }
  ] : [{ id: 'restore', label: 'Вернуть в библиотеку', icon: 'back', tone: 'primary', key: 'a', run: () => decide('restore') }];
  const fields = item.status === 'rejected' || item.status === 'hidden' ? null : <MetaFields title={meta.name} author={meta[by]} credit={by === 'credit'} titleMax={60}
    onTitle={(name) => setMeta({ ...meta, name })} onAuthor={(value) => setMeta({ ...meta, [by]: value })} changed={changed} busy={busy} onSave={() => run(() => send('edit', meta), doneNote('edit', meta.name))}
    extra={<label className="admin-inline"><span>Категория</span><select value={meta.category} onChange={(event) => setMeta({ ...meta, category: event.target.value })}>{ART_CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select></label>}/>;
  return <ReviewLayout badge="Готовый арт" title={item.name} fields={fields} status={{ text: text + reasonNote(item.reason), tone }} busy={busy} actions={actions}
    meta={<><span>{size(item)}</span><span>работ этого автора: {item.related}</span>{item.linked && <span>в Telegram: {creatorText(item)}, бот сообщит о решении</span>}</>}>
    <div className="art-review-preview"><ArtPreview art={item} canvas={DOTA_GRID}/></div>
  </ReviewLayout>;
}
