import { useEffect, useRef, useState } from 'react';
import { Icon, Modal, Notice } from './Common.jsx';
import { frameGeometry, frameStyle, useFraming } from './framing.js';
import { t } from '../../scripts/i18n.mjs';

// The avatar placed by hand (2026-12-26): a picked picture under a round window, dragged and zoomed. Only the square seen
// here is sent, up to 1024 px of the picture's own pixels; the server keeps 512 and 256 (server/profiles.mjs setAvatar).
// `onSave(blob)` uploads it; the window closes when it is done.
const MAX = 5, SIDE = 1024;
export const PICTURES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
export function ZoomSlider({ value, max, onChange }) {
  return <div className="frame-zoom"><Icon name="minus" size={18}/><input type="range" min="0" max="100" step="1" aria-label={t('Приближение')} value={Math.round(Math.log(value) / Math.log(max) * 100)} onChange={(event) => onChange(max ** (event.target.value / 100))}/><Icon name="plus" size={18}/></div>;
}
export default function AvatarCrop({ file, onSave, onClose }) {
  const [url, setUrl] = useState(''), [natural, setNatural] = useState(null), [frame, setFrame] = useState({ x: 50, y: 50, zoom: 1 }), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const box = useRef(null), picture = useRef(null), framing = useFraming({ box, natural, value: frame, onChange: setFrame, max: MAX });
  useEffect(() => { const made = URL.createObjectURL(file); setUrl(made); return () => URL.revokeObjectURL(made); }, [file]);
  async function save() {
    setBusy(true); setError('');
    try {
      const area = box.current.getBoundingClientRect(), { scale, overX, overY } = frameGeometry(area, natural, frame.zoom), side = area.width / scale, size = Math.max(64, Math.min(SIDE, Math.round(side)));
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high';
      context.drawImage(picture.current, overX * frame.x / 100 / scale, overY * frame.y / 100 / scale, side, side, 0, 0, size, size);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', .96));
      if (!blob) throw new Error(t('Не удалось подготовить картинку. Попробуй другую.'));
      await onSave(blob); onClose();
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return <Modal title={t('Аватарка')} icon="user" size="avatar" onClose={onClose}><div className="avatar-crop">
    <div className="avatar-crop-stage" ref={box} tabIndex={0} role="group" aria-label={t('Картинка: двигай стрелками, приближай знаками + и −')} {...framing.props}>
      {url && <img ref={picture} src={url} alt="" draggable={false} style={frameStyle(frame)} onLoad={(event) => setNatural({ width: event.target.naturalWidth, height: event.target.naturalHeight })} onError={() => setError(t('Это не картинка PNG, JPEG, WebP или GIF.'))}/>}<i aria-hidden="true"/></div>
    <ZoomSlider value={frame.zoom} max={MAX} onChange={framing.zoomTo}/>
    {error && <Notice error>{error}</Notice>}
    <div className="catalog-actions"><button type="button" className="catalog-button" onClick={onClose}>{t('Отмена')}</button><button type="button" className="catalog-button primary" disabled={!natural || busy} onClick={save}>{busy ? t('Сохраняем…') : t('Сохранить')}</button></div>
  </div></Modal>;
}
