import { html, useState, useEffect, cx, Button } from './ui.js';
import { isSetupComplete, getPhotos } from './store.js';

export const ORDER = ['welcome', 'setup', 'camera', 'studio', 'settings'];
const screens = {};
export const overlays = [];
export const register = (name, Comp) => { screens[name] = Comp; };
export const registerOverlay = Comp => { overlays.push(Comp); };
export const navigate = (name, replace) => {
  const h = '#/' + name;
  if (location.hash === h) return;
  replace ? location.replace(h) : (location.hash = h);
};
export function resolve() {
  let n = location.hash.replace(/^#\/?/, '').split('?')[0];
  if (!ORDER.includes(n)) n = isSetupComplete() ? 'camera' : 'welcome';
  if ((n === 'camera' || n === 'studio') && !isSetupComplete()) n = 'setup'; // setup guard
  if (n === 'studio' && !getPhotos().length) n = 'camera';
  return n;
}
const Fallback = ({ name, navigate }) => html`<main className="screen center"><div className="card pad stack"><h2 className="h2">Coming up</h2><p className="muted">The ${name} screen arrives in a later paste.</p><${Button} variant="ghost" icon="back" onClick=${() => navigate('welcome')}>Back<//></div></main>`;

export function Router() {
  const [st, setSt] = useState(() => ({ cur: resolve(), prev: null, dir: 1 }));
  useEffect(() => {
    const on = () => {
      const n = resolve();
      if ('#/' + n !== location.hash) history.replaceState(null, '', '#/' + n);
      setSt(s => (s.cur === n ? s : { cur: n, prev: s.cur, dir: ORDER.indexOf(n) >= ORDER.indexOf(s.cur) ? 1 : -1 }));
    };
    addEventListener('hashchange', on);
    on();
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    if (!st.prev) return;
    const t = setTimeout(() => setSt(s => ({ ...s, prev: null })), 340);
    return () => clearTimeout(t);
  }, [st.cur, st.prev]);
  const page = (n, c) => {
    const C = screens[n] || Fallback;
    return html`<div key=${n} className=${cx('page', c)} aria-hidden=${c === 'page-exit' ? 'true' : undefined}><${C} name=${n} navigate=${navigate} /></div>`;
  };
  const kids = [st.prev && page(st.prev, 'page-exit'), page(st.cur, st.prev ? 'page-enter' : '')].filter(Boolean);
  return html`<div className="router" data-dir=${st.dir}>${kids}</div>`;
}
