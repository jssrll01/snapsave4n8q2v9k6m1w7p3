// Upload queue + saving bar (slim top bar + bottom sheet). Blobs are released as soon as they are saved.
import { html, useState, useEffect, useRef, cx, Icon, Button, toast } from './ui.js';
import { registerOverlay } from './router.js';
import * as store from './store.js';
import * as drive from './drive.js';

let items = [], uid = 0, running = false;
const subs = new Set();
const emit = () => subs.forEach(f => f(items));
const patch = (id, p) => { items = items.map(i => (i.id === id ? { ...i, ...p } : i)); emit(); };
export const getUploads = () => items;
export const onUploads = f => (subs.add(f), () => subs.delete(f));
export function enqueueUpload(blob, name, cb = {}) {
  const id = ++uid;
  items = [...items, { id, name, size: blob.size, blob, state: 'queued', pct: 0, speed: 0, error: '', cb }];
  emit(); pump(); return id;
}
export const retryUpload = id => { patch(id, { state: 'queued', error: '' }); pump(); };
export const dismissUpload = id => { items = items.filter(i => i.id !== id); emit(); };
async function pump() {
  if (running) return;
  running = true;
  for (let it; (it = items.find(i => i.state === 'queued'));) {
    patch(it.id, { state: 'preparing', pct: 0, error: '' });
    try {
      if (!store.isSetupComplete()) throw new drive.DriveError('config');
      await drive.ensureToken();
      const t0 = performance.now();
      patch(it.id, { state: 'uploading' });
      await drive.uploadBlob(it.blob, it.name, (l, tot) => { const s = (performance.now() - t0) / 1000; patch(it.id, { pct: Math.min(99, Math.round(l / tot * 100)), speed: s > .2 ? l / s : 0 }); });
      patch(it.id, { state: 'saved', pct: 100, blob: null, speed: 0 });
      toast('Saved to Drive ✓', 'ok', 1800);
      if (it.cb.onDone) it.cb.onDone();
      setTimeout(() => dismissUpload(it.id), 3200);
    } catch (e) {
      patch(it.id, { state: 'failed', error: drive.friendly(e) });
      if (it.cb.onFail) it.cb.onFail(e);
    }
  }
  running = false;
}
const fmt = b => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB/s' : Math.max(1, Math.round(b / 1024)) + ' KB/s');
const Row = ({ i }) => {
  const lab = { queued: 'Waiting…', preparing: 'Preparing…', uploading: `Uploading · ${i.pct}%` + (i.speed ? ' · ' + fmt(i.speed) : ''), saved: 'Saved ✓', failed: 'Failed ↻ · ' + i.error }[i.state];
  return html`<div className=${cx('sv-row', 'is-' + i.state)}>
    <div className="sv-ico"><${Icon} n=${i.state === 'saved' ? 'check' : 'cloud'} size=${20} /></div>
    <div className="sv-main"><div className="sv-name">${i.name}</div><div className="sv-meta">${lab}</div>
      <div className="sv-track"><i style=${{ transform: `scaleX(${i.pct / 100})` }} /></div></div>
    ${i.state === 'failed' && html`<${Button} variant="soft" icon="retry" label="Retry upload" onClick=${() => retryUpload(i.id)}>Retry<//>`}
    ${i.state === 'failed' && html`<${Button} variant="ghost" icon="x" label="Dismiss" onClick=${() => dismissUpload(i.id)} />`}
  </div>`;
};
function SavingBar() {
  const [list, setList] = useState(items), last = useRef(list);
  useEffect(() => onUploads(setList), []);
  if (list.length) last.current = list;
  const open = list.length > 0, busy = list.some(i => ['queued', 'preparing', 'uploading'].includes(i.state));
  const avg = open ? list.reduce((a, i) => a + i.pct, 0) / list.length / 100 : 0;
  const cur = last.current, lead = cur.find(i => i.state === 'failed') || cur.find(i => ['queued', 'preparing', 'uploading'].includes(i.state)) || cur[0], more = cur.length - 1;
  useEffect(() => { document.body.classList.toggle('sv-open', open); }, [open]);
  return html`<div className="sv">
    <div className=${cx('sv-top', busy && 'on')} aria-hidden="true"><i style=${{ transform: `scaleX(${avg})` }} /></div>
    <section className=${cx('sv-sheet', open && 'open')} role="status" aria-live="polite" aria-label="Uploads">${lead && html`<${Row} key=${lead.id} i=${lead} />`}${more > 0 && html`<div className="sv-more">+${more} more in the queue</div>`}</section>
  </div>`;
}
registerOverlay(SavingBar);

/* sc-guard */
const stop = e => e.preventDefault();
const typing = t => !!(t && t.closest && t.closest('input,textarea,[contenteditable="true"]'));
const hard = { capture: true, passive: false };
['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, stop, hard));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, hard);
window.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, hard);
['contextmenu', 'selectstart', 'dragstart'].forEach(n => document.addEventListener(n, e => {
  const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
  if (!typing(t)) e.preventDefault();
}, true));
window.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  const fkey = /^F([1-9]|1[0-2])$/.test(e.key);
  const dev = mod && (e.shiftKey || e.altKey) && ['KeyI', 'KeyJ', 'KeyC', 'KeyK'].includes(e.code);
  const src = mod && e.code === 'KeyU';
  const zoom = mod && ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0'].includes(e.code);
  if (fkey || dev || src || zoom) { e.preventDefault(); e.stopPropagation(); }
}, true);
