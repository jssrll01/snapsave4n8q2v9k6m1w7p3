import * as R from 'react';
import * as H from 'htm';
export const React = R.default && R.default.createElement ? R.default : R;
export const { useState, useEffect, useRef, useCallback, useMemo, useLayoutEffect } = React;
export const html = (H.default || H).bind(React.createElement);
export const cx = (...a) => a.filter(Boolean).join(' ');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const P = {
  camera: 'M4 8h3l1.6-2.4h6.8L17 8h3v11H4z M12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
  arrow: 'M5 12h14M13 6l6 6-6 6', back: 'M19 12H5M11 6l-6 6 6 6',
  flip: 'M4 12a8 8 0 0113.5-5.8L20 8M20 4v4h-4M20 12a8 8 0 01-13.5 5.8L4 16M4 20v-4h4',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', retry: 'M20 12a8 8 0 11-2.6-5.9M20 4v5h-5',
  copy: 'M9 9h10v11H9z M5 15V4h10', cloud: 'M7 18a4 4 0 01-.5-8A5.5 5.5 0 0117 9a4.5 4.5 0 01.5 9z',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'
};
export const Icon = ({ n, size = 22, sw = 1.8 }) => html`<svg className="ico" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth=${sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${P[n]} /></svg>`;

export function Button({ variant = 'primary', icon, children, onClick, disabled, className, type = 'button', label, ...rest }) {
  const ref = useRef();
  const press = e => {
    const b = ref.current;
    if (!b || disabled || reduced()) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(s);
    setTimeout(() => s.remove(), 650);
  };
  return html`<button ref=${ref} type=${type} className=${cx('btn', 'btn-' + variant, !children && 'btn-icon', className)} disabled=${disabled} aria-label=${label} onPointerDown=${press} onClick=${onClick} ...${rest}>
    ${icon && html`<${Icon} n=${icon} size=${18} />`}${children && html`<span className="btn-label">${children}</span>`}</button>`;
}

const bus = new EventTarget();
export const toast = (msg, type = 'info', ms = 3200, action) => bus.dispatchEvent(new CustomEvent('toast', { detail: { msg, type, ms, action, id: Math.random() } }));
export function ToastHost() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const f = e => {
      const t = e.detail;
      setList(a => [...a.slice(-2), t]);
      setTimeout(() => setList(a => a.filter(x => x.id !== t.id)), t.ms);
    };
    bus.addEventListener('toast', f);
    return () => bus.removeEventListener('toast', f);
  }, []);
  return html`<div className="toasts" role="status" aria-live="polite">${list.map(t => html`<div key=${t.id} className=${'toast toast-' + t.type}><span>${t.msg}</span>${t.action && html`<button className="toast-act" onClick=${t.action.fn}>${t.action.label}</button>`}</div>`)}</div>`;
}

export const Dots = ({ n, i }) => html`<div className="dots" role="progressbar" aria-valuemin="1" aria-valuemax=${n} aria-valuenow=${i + 1} aria-label=${'Step ' + (i + 1) + ' of ' + n}>${Array.from({ length: n }, (_, k) => html`<span key=${k} className=${cx('dot', k === i && 'on', k < i && 'done')} />`)}</div>`;
export const Skeleton = ({ w = '100%', h = 16, r }) => html`<div className="skeleton" style=${{ width: w, height: h, borderRadius: r }} />`;

let deferred = null;
const ib = new EventTarget();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; ib.dispatchEvent(new Event('c')); });
addEventListener('appinstalled', () => { deferred = null; ib.dispatchEvent(new Event('c')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
export function InstallButton({ variant = 'soft' }) {
  const [, f] = useState(0);
  useEffect(() => { const h = () => f(x => x + 1); ib.addEventListener('c', h); return () => ib.removeEventListener('c', h); }, []);
  if (standalone()) return null;
  const go = async () => {
    if (!deferred) return toast('Use your browser menu: "Install app" or "Add to Home Screen".');
    deferred.prompt(); await deferred.userChoice; deferred = null; f(x => x + 1);
  };
  return html`<${Button} variant=${variant} icon="download" onClick=${go}>Install app<//>`;
}
