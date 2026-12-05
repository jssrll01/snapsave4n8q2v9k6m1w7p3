// Native camera: no filters, no effects. Photos exist only as in-memory Blobs (store.addPhoto) until uploaded.
import { html, useState, useEffect, useRef, cx, sleep, reduced, Button, Icon, toast } from './ui.js';
import { register } from './router.js';
import * as store from './store.js';

const RATIOS = [['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16], ['3:2', 1.5], ['Free', 0]];
const GRIDS = [['off', 'Off'], ['1x1', '1×1'], ['2x2', '2×2'], ['3x3', '3×3'], ['4x4', '4×4'], ['golden', 'Golden'], ['custom', 'Custom']];
const TIMERS = [0, 3, 10], PHI = 38.2, EASE = 'cubic-bezier(.22,.8,.3,1)';
const ICO = { sound: 'M4 10v4h3.5L12 18V6L7.5 10z M16 9a4 4 0 010 6 M18.5 6.5a8 8 0 010 11', mute: 'M4 10v4h3.5L12 18V6L7.5 10z M16 9.5l5 5M21 9.5l-5 5', more: 'M5 12h.01M12 12h.01M19 12h.01' };
const Ic = ({ n }) => html`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICO[n]} /></svg>`;

let ac;
function click(on) { // short mechanical shutter click (Web Audio)
  if (!on) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    [0, 0.07].forEach((d, k) => {
      const n = (ac.sampleRate * 0.05) | 0, b = ac.createBuffer(1, n, ac.sampleRate), c = b.getChannelData(0);
      for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = k ? 1500 : 2600; g.gain.value = 0.7;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(ac.currentTime + d);
    });
  } catch (e) {}
}
const errMsg = e => {
  const n = (e && e.name) || '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera permission was denied. Allow camera access for this site in your browser settings, then retry.';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'No camera was found on this device.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'The camera is busy in another app. Close it and retry.';
  return 'Could not start the camera. Please retry.';
};

const Chip = ({ on, children, ...r }) => html`<button type="button" className=${cx('chip', on && 'on')} aria-pressed=${!!on} ...${r}>${children}</button>`;
const Step = ({ label, v, on }) => html`<div className="step"><span>${label}</span><${Chip} aria-label=${'Fewer ' + label} onClick=${() => on(Math.max(1, v - 1))}>−<//><b>${v}</b><${Chip} aria-label=${'More ' + label} onClick=${() => on(Math.min(12, v + 1))}>+<//></div>`;

function Grid({ s }) {
  if (s.grid === 'off') return null;
  const L = [], v = x => L.push([x, 0, x, 100]), h = y => L.push([0, y, 100, y]);
  let one = false, key = s.grid;
  if (s.grid === 'golden') [PHI, 100 - PHI].forEach(p => { v(p); h(p); });
  else {
    const [c, r] = s.grid === 'custom' ? [s.gridCols, s.gridRows] : s.grid.split('x').map(Number);
    key += c + 'x' + r;
    if (c === 1 && r === 1) { one = true; L.push([50, 44, 50, 56], [44, 50, 56, 50]); }
    else { for (let i = 1; i < c; i++) v(100 * i / c); for (let i = 1; i < r; i++) h(100 * i / r); }
  }
  return html`<svg key=${key} className="grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style=${{ stroke: s.gridColor, opacity: s.gridOpacity }}>
    ${one && html`<rect x="4" y="4" width="92" height="92" rx="1" />`}
    ${L.map((l, i) => html`<line key=${i} x1=${l[0]} y1=${l[1]} x2=${l[2]} y2=${l[3]} style=${{ animationDelay: i * 25 + 'ms' }} />`)}</svg>`;
}
// Six-blade iris: half-planes rotated 60° apart close to a point, then reopen.
const Iris = ({ k }) => !k ? null : html`<svg key=${k} className="iris" viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  ${[0, 1, 2, 3, 4, 5].map(i => html`<g key=${i} transform=${'rotate(' + i * 60 + ')'}><rect className="blade" x="-300" y="-300" width="600" height="300" /></g>`)}</svg>`;

// Polaroid: slides out of the slot, develops blurry -> sharp (~2s), then flies into the thumbnail stack.
function Polaroid({ p, onDone }) {
  const ref = useRef(), img = useRef();
  useEffect(() => {
    let dead = false; const el = ref.current, q = reduced() ? 0.01 : 1;
    (async () => {
      await el.animate([{ transform: 'translate(-50%,-110%) rotate(0deg)' }, { transform: 'translate(-50%,0) rotate(-3deg)' }], { duration: 650 * q, easing: EASE, fill: 'forwards' }).finished;
      img.current.animate([{ filter: 'blur(14px) saturate(0) brightness(1.7)', opacity: 0.35 }, { filter: 'blur(0) saturate(1) brightness(1)', opacity: 1 }], { duration: 2000 * q, easing: 'ease-out', fill: 'forwards' });
      await sleep(2100 * q); if (dead) return;
      const t = document.querySelector('.stk'), c = el.getBoundingClientRect();
      if (t) {
        const r = t.getBoundingClientRect(), dx = r.left + r.width / 2 - (c.left + c.width / 2), dy = r.top + r.height / 2 - (c.top + c.height / 2);
        await el.animate([{ transform: 'translate(-50%,0) rotate(-3deg)' }, { transform: `translate(calc(-50% + ${dx}px),${dy}px) scale(${r.width / c.width}) rotate(6deg)` }], { duration: 600 * q, easing: EASE, fill: 'forwards' }).finished;
      }
      if (!dead) onDone(p.id);
    })().catch(() => onDone(p.id));
    return () => { dead = true; };
  }, []);
  return html`<figure ref=${ref} className="pol" aria-hidden="true"><img ref=${img} src=${p.url} alt="" /></figure>`;
}

function Tray({ k, s, navigate }) {
  const set = store.set;
  if (k === 'ratio') return html`<div className="tray cam-ui" role="group" aria-label="Aspect ratio"><div className="chips2">${RATIOS.map(([l]) => html`<${Chip} key=${l} on=${s.ratio === l} onClick=${() => set({ ratio: l })}>${l}<//>`)}</div></div>`;
  if (k === 'timer') return html`<div className="tray cam-ui" role="group" aria-label="Timer"><div className="chips2">${TIMERS.map(t => html`<${Chip} key=${t} on=${s.timer === t} onClick=${() => set({ timer: t })}>${t ? t + 's' : 'Off'}<//>`)}</div></div>`;
  if (k === 'grid') return html`<div className="tray cam-ui" role="group" aria-label="Grid"><div className="chips2">${GRIDS.map(([v, l]) => html`<${Chip} key=${v} on=${s.grid === v} onClick=${() => set({ grid: v })}>${l}<//>`)}</div>
    ${s.grid === 'custom' && html`<div className="chips2"><${Step} label="Rows" v=${s.gridRows} on=${n => set({ gridRows: n })} /><${Step} label="Cols" v=${s.gridCols} on=${n => set({ gridCols: n })} /></div>`}
    ${s.grid !== 'off' && html`<div className="row small"><span>Color</span><input type="color" value=${s.gridColor} aria-label="Grid color" onChange=${e => set({ gridColor: e.target.value })} />
      <span>Opacity</span><input className="grow" type="range" min="0.1" max="1" step="0.05" value=${s.gridOpacity} aria-label="Grid line opacity" onChange=${e => set({ gridOpacity: +e.target.value })} /></div>`}</div>`;
  return html`<div className="tray cam-ui"><div className="row"><div className="grow"><b>Save selfies mirrored</b><div className="small muted">Off keeps the true orientation.</div></div>
    <button type="button" className="sw" role="switch" aria-checked=${s.mirrorSave} aria-label="Save selfies mirrored" onClick=${() => set({ mirrorSave: !s.mirrorSave })}><i /></button></div>
    <${Button} variant="soft" icon="sliders" onClick=${() => navigate('settings')}>Settings<//></div>`;
}

function Camera({ navigate }) {
  const [s, setS] = useState(store.get()), [photos, setPhotos] = useState(store.getPhotos());
  const [err, setErr] = useState(''), [ready, setReady] = useState(false), [front, setFront] = useState(false), [tray, setTray] = useState('');
  const [frame, setFrame] = useState({ x: 0, y: 0, w: 0, h: 0 }), [flip, setFlip] = useState(''), [count, setCount] = useState(0);
  const [shot, setShot] = useState(0), [pols, setPols] = useState([]), [focus, setFocus] = useState(null), [busy, setBusy] = useState(false);
  const stage = useRef(), top = useRef(), bot = useRef(), vid = useRef(), stream = useRef(), cd = useRef(), dead = useRef(false);
  const L = useRef(); L.current = { s, frame, front };
  useEffect(() => store.subscribe(setS), []);
  useEffect(() => store.onPhotos(setPhotos), []);

  const stop = () => { const m = stream.current; if (m) m.getTracks().forEach(t => t.stop()); stream.current = null; if (vid.current) vid.current.srcObject = null; };
  const start = async facing => {
    stop(); setErr(''); setReady(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return setErr('The camera needs HTTPS or localhost. Open the app from a secure address.');
    const tries = [{ facingMode: { ideal: facing }, width: { ideal: 4096 }, height: { ideal: 2160 } }, { facingMode: { ideal: facing } }, true];
    let last, ok = false;
    for (const v of tries) {
      try {
        const m = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
        stream.current = m; if (dead.current) return stop();
        const fm = m.getVideoTracks()[0].getSettings().facingMode;
        setFront(fm ? fm === 'user' : facing === 'user' || !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
        vid.current.srcObject = m; await vid.current.play().catch(() => {});
        ok = true; break;
      } catch (e) { last = e; if (/NotAllowed|Security|NotFound|DevicesNotFound/.test(e.name)) break; }
    }
    if (dead.current) return;
    ok ? (setReady(true), layout()) : setErr(errMsg(last));
  };
  const layout = () => {
    const st = stage.current; if (!st || !top.current) return;
    const W = st.clientWidth, H = st.clientHeight, r = (RATIOS.find(x => x[0] === store.get('ratio')) || [0, 0])[1];
    if (!r) return setFrame({ x: 0, y: 0, w: W, h: H });
    const o = st.getBoundingClientRect().top, t = top.current.getBoundingClientRect().bottom - o + 8, b = bot.current.getBoundingClientRect().top - o - 8;
    const aw = W - 16, ah = Math.max(60, b - t); let w = aw, h = w / r; if (h > ah) { h = ah; w = h * r; }
    setFrame({ x: (W - w) / 2, y: t + (ah - h) / 2, w, h });
  };
  useEffect(layout, [s.ratio]);
  useEffect(() => {
    const ro = new ResizeObserver(layout); ro.observe(stage.current);
    const vis = () => document.hidden ? stop() : (!stream.current && start(store.get('facing')));
    document.addEventListener('visibilitychange', vis); start(store.get('facing'));
    return () => { dead.current = true; ro.disconnect(); document.removeEventListener('visibilitychange', vis); clearInterval(cd.current); stop(); };
  }, []);

  // Map the on-screen crop frame back to source video pixels (preview is object-fit: cover).
  const grab = async () => {
    const v = vid.current, { s, frame: f, front } = L.current, W = stage.current.clientWidth, H = stage.current.clientHeight, vw = v.videoWidth, vh = v.videoHeight;
    const k = Math.max(W / vw, H / vh), ox = (W - vw * k) / 2, oy = (H - vh * k) / 2, fx = front ? W - f.x - f.w : f.x;
    const sx = Math.max(0, (fx - ox) / k), sy = Math.max(0, (f.y - oy) / k), sw = Math.min(vw - sx, f.w / k), sh = Math.min(vh - sy, f.h / k);
    const sc = Math.min(1, 6000 / Math.max(sw, sh)), cw = Math.round(sw * sc), ch = Math.round(sh * sc);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d'); if (front && s.mirrorSave) { x.translate(cw, 0); x.scale(-1, 1); }
    x.drawImage(v, sx, sy, sw, sh, 0, 0, cw, ch);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.97));
    c.width = c.height = 0; // release the canvas
    return { blob, w: cw, h: ch };
  };
  const shoot = async () => {
    if (busy || !ready) return;
    setBusy(true); setShot(n => n + 1); click(!L.current.s.mute);
    try {
      const g = await grab(); if (!g.blob) throw new Error('empty');
      const { front, s } = L.current;
      const p = store.addPhoto({ ...g, url: URL.createObjectURL(g.blob), facing: front ? 'user' : 'environment', mirrored: front && s.mirrorSave, ratio: s.ratio });
      setPols(a => [...a, p]); if (navigator.vibrate) navigator.vibrate(15);
    } catch (e) { toast('Could not capture the photo. Try again.', 'err'); }
    setBusy(false);
  };
  const press = () => {
    if (count) { clearInterval(cd.current); return setCount(0); }
    if (!s.timer) return shoot();
    let n = s.timer; setCount(n);
    cd.current = setInterval(() => { n -= 1; setCount(n); if (n <= 0) { clearInterval(cd.current); shoot(); } }, 1000);
  };
  const doFlip = async () => {
    if (busy || flip) return;
    const next = s.facing === 'user' ? 'environment' : 'user', q = reduced() ? 0 : 1;
    store.set({ facing: next }); setFlip('out'); await sleep(180 * q); await start(next); setFlip('in'); await sleep(240 * q); setFlip('');
  };
  const tap = e => { // tap-to-focus feedback (+ real focus where the camera supports it)
    if (e.target.closest('.cam-ui') || !ready) return;
    const r = stage.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    setFocus({ x, y, id: Date.now() });
    try {
      const t = stream.current.getVideoTracks()[0], c = t.getCapabilities ? t.getCapabilities() : {};
      if (c.focusMode && c.focusMode.includes('single-shot') && !L.current.front) t.applyConstraints({ advanced: [{ focusMode: 'single-shot', pointsOfInterest: [{ x: x / r.width, y: y / r.height }] }] }).catch(() => {});
    } catch (_) {}
  };
  const tg = k => () => setTray(t => (t === k ? '' : k));
  const rest = photos.filter(p => !pols.some(x => x.id === p.id)).slice(-3);
  const gl = (GRIDS.find(g => g[0] === s.grid) || GRIDS[0])[1];

  return html`<div className="cam" ref=${stage} onPointerDown=${tap}>
    <div className=${cx('vid-wrap', flip && 'flip-' + flip)}><video ref=${vid} className=${cx('vid', front && 'mirror')} playsInline muted autoPlay /></div>
    ${!ready && !err && html`<div className="skeleton cam-skel" />`}
    <div className="frame" style=${{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}><${Grid} s=${s} /></div>
    ${count > 0 && html`<div key=${count} className="cd" aria-live="assertive">${count}</div>`}
    ${focus && html`<i key=${focus.id} className="focus" style=${{ left: focus.x, top: focus.y }} />`}
    ${shot > 0 && html`<div key=${'f' + shot} className="flash" />`}<${Iris} k=${shot} />
    <header ref=${top} className="cam-top cam-ui">
      <button type="button" className=${cx('pill', tray === 'ratio' && 'on')} onClick=${tg('ratio')} aria-label=${'Aspect ratio ' + s.ratio}><small>RATIO</small>${s.ratio}</button>
      <button type="button" className=${cx('pill', tray === 'grid' && 'on')} onClick=${tg('grid')} aria-label=${'Grid ' + gl}><small>GRID</small>${gl}</button>
      <button type="button" className=${cx('pill', tray === 'timer' && 'on')} onClick=${tg('timer')} aria-label=${'Timer ' + (s.timer || 'off')}><small>TIMER</small>${s.timer ? s.timer + 's' : 'Off'}</button>
      <button type="button" className="rb" onClick=${() => store.set({ mute: !s.mute })} aria-label=${s.mute ? 'Unmute shutter sound' : 'Mute shutter sound'} aria-pressed=${s.mute}><${Ic} n=${s.mute ? 'mute' : 'sound'} /></button>
      <button type="button" className=${cx('rb', tray === 'more' && 'on')} onClick=${tg('more')} aria-label="More options"><${Ic} n="more" /></button>
    </header>
    ${pols.length > 0 && html`<div className="slot" /><div className="pol-clip">${pols.map(p => html`<${Polaroid} key=${p.id} p=${p} onDone=${id => setPols(a => a.filter(x => x.id !== id))} />`)}</div>`}
    <div className="cam-bot cam-ui">
      ${tray && html`<${Tray} key=${tray} k=${tray} s=${s} navigate=${navigate} />`}
      <div ref=${bot} className="bar-row">
        <button type="button" className=${cx('stk', photos.length && 'has')} aria-label=${photos.length ? `Open studio, ${photos.length} photo${photos.length > 1 ? 's' : ''}` : 'No photos yet'} onClick=${() => photos.length && navigate('studio')}>
          ${rest.map((p, i) => html`<img key=${p.id} className="stk-i" src=${p.url} alt="" style=${{ '--r': ((i * 7) % 15) - 6 + 'deg', zIndex: i }} />`)}
          ${photos.length > 0 && html`<b className="stk-n">${photos.length}</b>`}</button>
        <button type="button" className=${cx('shutter', count && 'cancel')} disabled=${!ready} aria-label=${count ? 'Cancel timer' : 'Take photo'} onClick=${press}><i /></button>
        <button type="button" className="rb" aria-label="Switch camera" onClick=${doFlip}><${Icon} n="flip" /></button>
      </div>
    </div>
    ${err && html`<div className="cam-err cam-ui" role="alert"><p>${err}</p><${Button} icon="retry" onClick=${() => start(store.get('facing'))}>Retry<//><${Button} variant="ghost" onClick=${() => navigate('settings')}>Settings<//></div>`}
  </div>`;
}
register('camera', Camera);
