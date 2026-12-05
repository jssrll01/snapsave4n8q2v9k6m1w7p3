// Studio: edit, preview (same pipeline as export), save to Drive, discard. Photos stay in memory only.
import { html, useState, useEffect, useRef, cx, sleep, reduced, Icon, Button, toast } from './ui.js';
import { register } from './router.js';
import * as store from './store.js';
import { enqueueUpload } from './saving.js';
import * as ed from './editor.js';

const TABS = [['a', 'Adjust'], ['c', 'Color'], ['x', 'Crop'], ['e', 'Export']], PREV = 800;
const Chip = ({ on, children, ...r }) => html`<button type="button" className=${cx('chip', on && 'on')} aria-pressed=${!!on} ...${r}>${children}</button>`;
const Switch = ({ label, on, set }) => html`<div className="row"><b className="grow">${label}</b><button type="button" className="sw" role="switch" aria-checked=${on} aria-label=${label} onClick=${set}><i /></button></div>`;

function Slider({ label, min, max, v, def = 0, on }) {
  const pc = x => (x - min) / (max - min) * 100, base = Math.min(Math.max(0, min), max), set = v !== def;
  return html`<div className=${cx('sl', set && 'set')}>
    <div className="sl-h"><span>${label}</span><span className="sl-v">${v}</span>
      <button type="button" className="sl-r" tabIndex=${set ? 0 : -1} aria-label=${'Reset ' + label} onClick=${() => on(def)}><${Icon} n="retry" size=${14} /></button></div>
    <input type="range" min=${min} max=${max} step="1" value=${v} aria-label=${label} onChange=${e => on(+e.target.value)}
      style=${{ '--lo': pc(Math.min(v, base)) + '%', '--hi': pc(Math.max(v, base)) + '%' }} />
  </div>`;
}

function Studio({ navigate }) {
  const [photos, setPhotos] = useState(store.getPhotos());
  const [sel, setSel] = useState(() => { const a = store.getPhotos(); return a.length ? a[a.length - 1].id : 0; });
  const [p, setP] = useState(ed.DEF), [src, setSrc] = useState(null), [tab, setTab] = useState('a');
  const [fmt, setFmt] = useState('jpeg'), [quality, setQ] = useState(92), [busy, setBusy] = useState('');
  const [fx, setFx] = useState(null), [crumple, setCrumple] = useState(false);
  const cv = useRef(), srcRef = useRef(null), raf = useRef(0), params = useRef({}), idx = useRef(0), curId = useRef(0);
  const cur = photos.find(x => x.id === sel) || null;
  curId.current = cur ? cur.id : 0;

  useEffect(() => store.onPhotos(setPhotos), []);
  useEffect(() => {
    if (!photos.length) { navigate('camera'); return; }
    const i = photos.findIndex(x => x.id === sel);
    if (i >= 0) idx.current = i; else setSel(photos[Math.min(idx.current, photos.length - 1)].id);
  }, [photos, sel]);

  // Decode the selected photo once; edits are remembered per photo until it is saved or discarded.
  useEffect(() => {
    const old = srcRef.current; srcRef.current = null; setSrc(null); if (old) old.close();
    if (!cur || !cur.blob) return;
    setP(params.current[cur.id] || ed.DEF);
    let dead = false;
    ed.load(cur.blob).then(s => { if (dead) s.close(); else { srcRef.current = s; setSrc(s); } })
      .catch(() => { if (!dead) toast('Could not open this photo.', 'err'); });
    return () => { dead = true; };
  }, [sel]);

  // Live preview = the exact export pipeline at a smaller size, coalesced to one render per frame.
  useEffect(() => {
    if (!src) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const c = ed.render(src, p, PREV), t = cv.current;
      if (!t) return ed.release(c);
      t.width = c.width; t.height = c.height; t.getContext('2d').drawImage(c, 0, 0); ed.release(c);
    });
  }, [src, p]);

  // Free decoded bitmap, proxy canvas and preview canvas when leaving.
  useEffect(() => {
    const c = cv.current;
    return () => { cancelAnimationFrame(raf.current); if (srcRef.current) srcRef.current.close(); srcRef.current = null; ed.release(c); params.current = {}; };
  }, []);

  const upd = patch => setP(o => { const n = { ...o, ...patch }; if (curId.current) params.current[curId.current] = n; return n; });
  const type = fmt === 'png' ? 'image/png' : 'image/jpeg';

  const save = async () => {
    if (busy || !src || !cur) return;
    setBusy('save');
    const id = cur.id, q = reduced() ? 0.01 : 1;
    try {
      const name = ed.fileName(type);
      const blob = await ed.toBlob(src, p, { type, quality: quality / 100, maxSide: 6000 });
      enqueueUpload(blob, name, { onFail: () => toast('Upload failed. Use Retry in the upload sheet.', 'err', 4500) });
      setFx({ url: cur.url, phase: 'fly' }); await sleep(1000 * q);
      setFx(f => f && { ...f, phase: 'ok' }); await sleep(900 * q);
      delete params.current[id]; setFx(null); store.removePhoto(id); // frees the URL and the original blob
    } catch (e) { toast('Could not render the photo. Try again.', 'err'); setFx(null); }
    setBusy('');
  };
  const discard = async () => {
    if (busy || !cur) return;
    setBusy('del'); setCrumple(true);
    await sleep(reduced() ? 0 : 560);
    const id = cur.id; delete params.current[id]; setCrumple(false); store.removePhoto(id); setBusy('');
  };

  const sliders = g => ed.SLIDERS.filter(d => d[4] === g).map(d => html`<${Slider} key=${d[0]} label=${d[1]} min=${d[2]} max=${d[3]} v=${p[d[0]]} on=${v => upd({ [d[0]]: v })} />`);
  const body = {
    a: () => html`${sliders('a')}<${Button} variant="soft" icon="retry" onClick=${() => upd(ed.applyLook(p, {}))}>Reset all adjustments<//>`,
    c: () => html`<p className="st-grp">Pro looks</p>
      <div className="st-row">${ed.LOOKS.map(([n, l]) => html`<${Chip} key=${n} on=${ed.same(p, ed.applyLook(p, l))} onClick=${() => upd(ed.applyLook(p, l))}>${n}<//>`)}</div>
      <${Switch} label="Black and white" on=${p.bw} set=${() => upd({ bw: !p.bw })} />
      <p className="st-grp">Fine tune</p>${sliders('c')}`,
    x: () => html`<p className="st-grp">Ratio</p>
      <div className="st-row">${ed.RATIOS.map(([l]) => html`<${Chip} key=${l} on=${p.ratio === l} onClick=${() => upd({ ratio: l })}>${l}<//>`)}</div>
      <p className="st-note">Crops are centered on the photo.</p>
      <p className="st-grp">Orientation</p>
      <div className="st-row"><${Button} variant="soft" icon="retry" onClick=${() => upd({ rot: (p.rot + 1) % 4, ratio: ed.turnRatio(p.ratio) })}>Rotate 90°<//>
        <${Button} variant=${p.flip ? 'primary' : 'soft'} icon="flip" onClick=${() => upd({ flip: !p.flip })}>Flip horizontal<//></div>
      <p className="st-grp">Frame at export</p>
      <div className="st-row">${[['none', 'None'], ['polaroid', 'Polaroid']].map(([v, l]) => html`<${Chip} key=${v} on=${p.frame === v} onClick=${() => upd({ frame: v })}>${l}<//>`)}</div>`,
    e: () => html`<p className="st-grp">Format</p>
      <div className="st-row">${[['jpeg', 'JPEG'], ['png', 'PNG']].map(([v, l]) => html`<${Chip} key=${v} on=${fmt === v} onClick=${() => setFmt(v)}>${l}<//>`)}</div>
      ${fmt === 'jpeg' && html`<${Slider} label="Quality" min=${50} max=${100} def=${92} v=${quality} on=${setQ} />`}
      <p className="st-note">File name: ${ed.fileName(type)}</p>
      <p className="st-note">Exports up to 6000 px on the long edge. PNG files are larger.</p>`
  }[tab];

  const n = photos.length;
  return html`<main className="st">
    <header className="st-top"><${Button} variant="ghost" icon="back" label="Back to camera" onClick=${() => navigate('camera')} />
      <h1 className="st-title">Studio<small>${Math.min(idx.current + 1, n)} of ${n}</small></h1></header>
    <section className="st-stage" aria-label="Photo preview"><div className=${cx('st-view', crumple && 'crumple')}>
      <canvas ref=${cv} className="st-canvas" role="img" aria-label="Edited photo preview" style=${{ visibility: src ? 'visible' : 'hidden' }} />
      ${!src && html`<div className="skeleton st-skel" />`}</div></section>
    <nav className="st-strip" aria-label="Captured photos">${photos.map((x, i) => html`<button key=${x.id} type="button" className=${cx('st-th', x.id === sel && 'on')}
      aria-label=${`Photo ${i + 1} of ${n}`} aria-current=${x.id === sel ? 'true' : undefined} onClick=${() => !busy && setSel(x.id)}><img src=${x.url} alt="" /></button>`)}</nav>
    <section className="st-panel card">
      <div className="st-tabs" role="tablist">${TABS.map(([k, l]) => html`<button key=${k} type="button" role="tab" aria-selected=${tab === k} className=${cx('st-tab', tab === k && 'on')} onClick=${() => setTab(k)}>${l}</button>`)}</div>
      <div key=${tab} className="st-body" role="tabpanel">${body()}</div>
    </section>
    <div className="st-bar">
      <${Button} variant="danger" icon="trash" disabled=${!!busy || !cur} onClick=${discard}>Discard<//>
      <${Button} icon="cloud" disabled=${!!busy || !src} onClick=${save}>${busy === 'save' ? html`<span className="spin" />` : 'Save to Drive'}<//>
    </div>
    ${fx && html`<div className="fx" role="status" aria-live="polite"><div className="fx-cloud"><${Icon} n="cloud" size=${32} /></div>
      ${fx.phase === 'fly' ? html`<div className="fx-pol"><img src=${fx.url} alt="" /></div>`
        : html`<div className="fx-ok"><svg className="ok-draw" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" /><path d="M24 41l11 11 21-23" /></svg><p>Sending to Drive</p></div>`}</div>`}
  </main>`;
}
register('studio', Studio);
